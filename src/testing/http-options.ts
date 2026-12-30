import type { SecretHeader } from '../backend/types.js';
import { hostError } from './host-error.js';
import { goesTo, hostNames, hostOf, type NetworkGrant } from './network.js';

// What Shoehorn's ctx.http.request makes of its arguments, with the same messages. The platform's
// half is internal/addons/http_options.go and host_http.go.

/** Headers an addon may not set. */
const FORBIDDEN_HEADERS = new Set([
  'host', 'transfer-encoding', 'content-length', 'connection', 'upgrade', 'proxy-authorization',
  'proxy-connection', 'te',
]);

/** A request's options as Shoehorn reads them. */
export interface ReadOptions {
  /** Empty without one. */
  body: string;
  /** As the addon named them, with every value as text. */
  headers: Record<string, string>;
  /** As the addon named them. */
  secretHeaders: Record<string, SecretHeader>;
  /** The option names Shoehorn doesn't know. */
  unknown: string[];
}

function kind(v: unknown): string {
  if (v === null) return 'null';
  if (typeof v === 'number' && !Number.isFinite(v)) return String(v);
  if (typeof v !== 'object') return typeof v;
  const tag = Object.prototype.toString.call(v).slice(8, -1);
  return tag === 'Object' || tag === 'Array' ? tag.toLowerCase() : tag;
}

function refuse(what: string, want: string, v: unknown): never {
  throw hostError('VALIDATION', `ctx.http.request: ${what} has to be ${want}, got ${kind(v)}`);
}

function readBody(v: unknown): string {
  if (typeof v === 'string') return v;
  const hint = ['object', 'array'].includes(kind(v)) ? '. Use JSON.stringify() to send JSON' : '';
  throw hostError('VALIDATION', `ctx.http.request: options.body has to be a string, got ${kind(v)}${hint}`);
}

function readHeaders(v: unknown): Record<string, string> {
  if (kind(v) !== 'object') refuse('options.headers', 'a plain object', v);
  const headers: Record<string, string> = {};
  for (const [name, value] of Object.entries(v as Record<string, unknown>)) {
    if (value === undefined) continue;
    if (!['string', 'number', 'boolean'].includes(kind(value))) refuse(`header ${name}`, 'a string, number or boolean', value);
    headers[name] = String(value);
  }
  return headers;
}

function readSecretHeader(where: string, v: unknown): SecretHeader {
  if (kind(v) !== 'object') refuse(where, 'a plain object', v);
  const read: Partial<Record<string, string>> = {};
  for (const [field, value] of Object.entries(v as Record<string, unknown>)) {
    if (!['secret', 'prefix', 'username'].includes(field)) {
      throw hostError('VALIDATION', `ctx.http.request: ${where} takes secret, prefix and username, not ${field}`);
    }
    if (value === undefined) continue;
    if (typeof value !== 'string') refuse(`${where}.${field}`, 'a string', value);
    read[field] = value;
  }
  const { secret, prefix, username } = read;
  if (!secret) throw hostError('VALIDATION', `ctx.http.request: ${where}.secret has to name a secret`);
  if (username === undefined) return { secret, prefix };
  if (prefix !== undefined) throw hostError('VALIDATION', `ctx.http.request: ${where} takes prefix or username, not both`);
  return { secret, username };
}

function readSecretHeaders(v: unknown): Record<string, SecretHeader> {
  if (kind(v) !== 'object') refuse('options.secretHeaders', 'a plain object', v);
  const read: Record<string, SecretHeader> = {};
  for (const [name, value] of Object.entries(v as Record<string, unknown>)) {
    if (value !== undefined) read[name] = readSecretHeader(`secretHeaders.${name}`, value);
  }
  return read;
}

/** Whether a header's name says it holds a credential. Servers repeat others in their answers. */
function holdsCredential(name: string): boolean {
  return /auth|token|key|secret|pass|cookie|session|credential/i.test(name) && !/idempotency|csrf|xsrf|sec-/i.test(name);
}

/** Text as Base64 of its UTF-8 bytes. */
function base64(text: string): string {
  return btoa(Array.from(new TextEncoder().encode(text), byte => String.fromCharCode(byte)).join(''));
}

/**
 * Checks the secret headers of a request and fills them in, as Shoehorn does. `hosts` holds the
 * secrets that name hosts, and `secrets` the values.
 */
export function fillSecretHeaders(
  read: ReadOptions,
  url: string,
  hosts: Map<string, NetworkGrant[]>,
  secrets: Map<string, string>,
): Record<string, string> {
  const wanted = Object.entries(read.secretHeaders).sort(([a], [b]) => (a < b ? -1 : 1));
  const names = new Set(Object.keys(read.headers).map(name => name.toLowerCase()));
  for (const [name, { secret, prefix, username }] of wanted) {
    checkHeaders({ [name]: prefix ?? '' });
    if (!holdsCredential(name)) {
      throw hostError(
        'VALIDATION',
        `ctx.http.request: header ${name} can't hold a secret: its name has to say so, as in Authorization, X-Api-Key or PRIVATE-TOKEN`,
      );
    }
    if (names.has(name.toLowerCase())) throw hostError('VALIDATION', `ctx.http.request: header ${name} is set twice`);
    names.add(name.toLowerCase());
    if (username?.includes(':')) {
      throw hostError('VALIDATION', `ctx.http.request: secretHeaders.${name}.username can't hold a colon`);
    }
    const allowed = hosts.get(secret);
    if (allowed === undefined) {
      throw hostError(
        'PERMISSION_DENIED',
        `secret ${JSON.stringify(secret)} has no hosts in the manifest: secretHeaders needs addon.config.<key>.hosts`,
      );
    }
    if (!goesTo(allowed, url)) {
      throw hostError(
        'PERMISSION_DENIED',
        `secret ${JSON.stringify(secret)} can't go to ${hostOf(url)}: its hosts in the manifest are ${hostNames(allowed)}`,
      );
    }
  }
  const filled: Record<string, string> = {};
  for (const [name, { secret, prefix, username }] of wanted) {
    const value = secrets.get(secret);
    if (value === undefined) throw hostError('NOT_FOUND', `secret ${JSON.stringify(secret)} isn't set`);
    filled[name] = username === undefined ? `${prefix ?? ''}${value}` : `Basic ${base64(`${username}:${value}`)}`;
  }
  checkHeaders(filled);
  return filled;
}

/**
 * The first thing `ctx.http.request` does: it checks the types of what it was given. Throws what
 * Shoehorn throws, and nothing has been sent or counted then.
 */
export function readHttpRequest(method: unknown, url: unknown, options: unknown): ReadOptions {
  if (typeof method !== 'string') refuse('method', 'a string', method);
  if (typeof url !== 'string') refuse('url', 'a string', url);
  if (url.includes('\u0000')) throw hostError('VALIDATION', "ctx.http.request: url can't hold U+0000");
  const read: ReadOptions = { body: '', headers: {}, secretHeaders: {}, unknown: [] };
  if (options === undefined || options === null) return read;
  if (kind(options) !== 'object') refuse('options', 'a plain object', options);

  for (const [name, value] of Object.entries(options as Record<string, unknown>)) {
    const field = name.toLowerCase();
    if (!['body', 'headers', 'secretheaders', 'timeout'].includes(field)) read.unknown.push(name);
    else if (value === undefined || value === null) continue;
    else if (field === 'body') read.body = readBody(value);
    else if (field === 'headers') read.headers = readHeaders(value);
    else if (field === 'secretheaders') read.secretHeaders = readSecretHeaders(value);
    else if (typeof value !== 'number') refuse('options.timeout', 'a number of seconds', value);
  }
  return read;
}

/** Refuses the headers an addon may not set, and names and values HTTP doesn't allow. It never quotes a value. */
export function checkHeaders(headers: Record<string, string>): void {
  for (const [name, value] of Object.entries(headers)) {
    if (FORBIDDEN_HEADERS.has(name.trim().toLowerCase())) {
      throw hostError('VALIDATION', `header ${JSON.stringify(name)} is forbidden in addon HTTP requests`);
    }
    if (!/^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(name)) throw hostError('VALIDATION', `${JSON.stringify(name)} isn't a valid header name`);
    if (/[\u0000-\u0008\u000a-\u001f\u007f]/.test(value)) {
      throw hostError('VALIDATION', `the value of header ${name} holds a character HTTP doesn't allow`);
    }
  }
}

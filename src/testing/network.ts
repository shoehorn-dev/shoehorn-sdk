import { hostError } from './host-error.js';

// How Shoehorn decides which URLs an addon may call. The platform's half is internal/addonnet.

const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'];

/** One entry of `permissions.network`: where the addon may go, and with which methods. */
export interface NetworkGrant {
  host: string;
  /** Empty means 443. */
  port: string;
  /** `/*`, `/api/*` or an exact path. */
  path: string;
  /** In the order GET, POST, PUT, PATCH, DELETE. `null` means all of them. */
  methods: string[] | null;
}

interface Target {
  scheme: string;
  host: string;
  port: string;
  path: string;
  hasUser: boolean;
  /** The URL without its query and fragment, for messages. */
  display: string;
  origin: string;
}

function readUrl(raw: string): Target {
  const scheme = /^([A-Za-z][A-Za-z0-9+.-]*):/.exec(raw);
  const rest = scheme ? raw.slice(scheme[0].length) : raw;
  const end = rest.search(/[?#]/);
  const beforeQuery = end < 0 ? rest : rest.slice(0, end);
  let authority = '';
  let path = beforeQuery;
  if (beforeQuery.startsWith('//')) {
    const slash = beforeQuery.indexOf('/', 2);
    authority = slash < 0 ? beforeQuery.slice(2) : beforeQuery.slice(2, slash);
    path = slash < 0 ? '' : beforeQuery.slice(slash);
  }
  const at = authority.lastIndexOf('@');
  const hostPort = authority.slice(at + 1);
  const port = /:(\d*)$/.exec(hostPort);
  const name = scheme ? scheme[1].toLowerCase() : '';
  return {
    scheme: name,
    host: (port ? hostPort.slice(0, port.index) : hostPort).toLowerCase(),
    port: port ? port[1] : '',
    path,
    hasUser: at !== -1,
    display: (scheme ? `${name}:` : '') + beforeQuery,
    origin: `${name}://${hostPort}`,
  };
}

// What a host is written with, as Go reads one: an IPv6 address in brackets, or a name.
const HOST = /^(?:\[[0-9a-f:.]+\]|(?:[a-z0-9\-_.~!$&'()*+,;=<>"\u0080-\u{10ffff}]|%25|%[89a-f][0-9a-f])+)$/u;
const BAD_ESCAPE = /%(?![0-9A-Fa-f]{2})/;

/**
 * A link to a web page, as Shoehorn reads the `url` of a document: whether it names a user, `null`
 * when it isn't a web address, and `'bad escape'` when a `%` in it doesn't start one.
 */
export function readPageLink(raw: string): { hasUser: boolean; link: string } | 'bad escape' | null {
  const url = readUrl(raw);
  const hash = raw.indexOf('#');
  const badHost = url.host.includes('%') && !HOST.test(url.host);
  if (badHost || BAD_ESCAPE.test(url.path) || (hash !== -1 && BAD_ESCAPE.test(raw.slice(hash)))) return 'bad escape';
  if ((url.scheme !== 'https' && url.scheme !== 'http') || !HOST.test(url.host)) return null;
  return { hasUser: url.hasUser, link: url.scheme + raw.slice(url.scheme.length) };
}

/** Why Shoehorn can't read a URL, or `null` when it can. */
function unreadable(raw: string): string | null {
  const url = raw.split('#', 1)[0];
  const parse = `invalid URL: parse ${JSON.stringify(url)}: `;
  if (/[\u0000-\u001f\u007f]/.test(url)) return `${parse}net/url: invalid control character in URL`;
  const escape = /%(?![0-9A-Fa-f]{2}).{0,2}/.exec(readUrl(url).path);
  return escape ? `${parse}invalid URL escape ${JSON.stringify(escape[0])}` : null;
}

/** Escapes read. Bytes that aren't text don't keep the rest from being read. */
function unescaped(text: string): string {
  return text.replace(/(?:%[0-9A-Fa-f]{2})+/g, run =>
    new TextDecoder('utf-8', { ignoreBOM: true }).decode(Uint8Array.from(run.slice(1).split('%'), hex => parseInt(hex, 16))),
  );
}

/** The path with escapes read and `.` and `..` resolved, which is what a pattern is held against. */
function cleanPath(path: string): string {
  const parts: string[] = [];
  for (const part of unescaped(path).split('/')) {
    if (part === '..') parts.pop();
    else if (part !== '' && part !== '.') parts.push(part);
  }
  return `/${parts.join('/')}`;
}

/**
 * A path with a `..` that servers resolve differently: next to a doubled slash, an escaped one, a
 * backslash or a `;`. The request is sent as it was written, so no pattern with a path allows it.
 */
function stepsBackUnclearly(path: string): boolean {
  const text = unescaped(path);
  if (!/\/\/|[\\;]/.test(text) && !/%2f/i.test(path)) return false;
  return text.split(/[/\\]/).some(part => part.split(';', 1)[0] === '..');
}

function matches(grant: NetworkGrant, target: Target): boolean {
  if (target.scheme !== 'https') return false;
  if (grant.host.startsWith('*.')) {
    if (!target.host.endsWith(grant.host.slice(1))) return false;
  } else if (target.host !== grant.host) {
    return false;
  }
  if ((grant.port || '443') !== (target.port || '443')) return false;
  if (grant.path === '/*') return true;
  if (stepsBackUnclearly(target.path)) return false;
  const path = cleanPath(target.path);
  if (grant.path.endsWith('/*')) {
    const prefix = grant.path.slice(0, -2);
    return path === prefix || path.startsWith(`${prefix}/`);
  }
  return path === cleanPath(grant.path);
}

/** The methods every matching grant allows together, `null` for all, and whether any matched. */
function methodsFor(grants: NetworkGrant[], target: Target): { matched: boolean; allowed: string[] | null } {
  const allowed = new Set<string>();
  let matched = false;
  for (const grant of grants) {
    if (!matches(grant, target)) continue;
    if (grant.methods === null) return { matched: true, allowed: null };
    matched = true;
    for (const method of grant.methods) allowed.add(method);
  }
  return { matched, allowed: METHODS.filter(method => allowed.has(method)) };
}

function isText(value: unknown): value is string {
  return typeof value === 'string';
}

/**
 * Reads `permissions.network`: URL strings, or `{ url, methods }` objects. Entries for the same
 * pattern count together. An entry Shoehorn drops when it loads the addon (anything that isn't
 * `https://`) is dropped here too.
 */
export function parseGrants(network: unknown): NetworkGrant[] {
  const byPattern = new Map<string, { all: boolean; methods: Set<string> }>();
  for (const entry of Array.isArray(network) ? network : []) {
    const fields = (entry ?? {}) as { url?: unknown; methods?: unknown };
    const url = isText(entry) ? entry : fields.url;
    if (!isText(url) || url.trim() === '') continue;
    const listed = isText(entry) || !Array.isArray(fields.methods) ? [] : fields.methods;
    const methods = listed.filter(isText).map(method => method.trim().toUpperCase()).filter(method => method !== '');
    const merged = byPattern.get(url.trim()) ?? { all: false, methods: new Set<string>() };
    if (methods.length === 0) merged.all = true;
    for (const method of methods) merged.methods.add(method);
    byPattern.set(url.trim(), merged);
  }

  const grants: NetworkGrant[] = [];
  for (const [pattern, merged] of byPattern) {
    const target = readUrl(pattern);
    if (target.scheme !== 'https' || target.host === '' || target.hasUser) continue;
    const methods = METHODS.filter(method => merged.methods.has(method));
    grants.push({
      host: target.host,
      port: target.port,
      path: target.path === '' ? '/*' : target.path,
      methods: merged.all || methods.length === METHODS.length ? null : methods,
    });
  }
  return grants;
}

/**
 * Whether a text is a host as a secret's `hosts` takes it: a name, with a port or a wildcard first
 * label if need be. Shoehorn also refuses a wildcard under any domain where anyone can get a site,
 * such as `*.co.uk`. The mock has no list of those and refuses `*.com` and the like only.
 */
export function isHost(text: string): boolean {
  return (
    /^(\*\.)?[a-z0-9_-]+(\.[a-z0-9_-]+)*(:\d+)?$/i.test(text) && !/^[\d.]+(:\d+)?$/.test(text) && !/^\*\.[^.]+$/.test(text)
  );
}

/** Whether a grant and a secret's host have a host in common. */
export function leadsTo(grant: NetworkGrant, host: NetworkGrant): boolean {
  const covers = (a: string, b: string): boolean => a === b || (a.startsWith('*.') && b.replace(/^\*/, '').endsWith(a.slice(1)));
  return (grant.port || '443') === (host.port || '443') && (covers(grant.host, host.host) || covers(host.host, grant.host));
}

/** Reads the `hosts` of a secret field: host names, each with an optional port or a wildcard first label. */
export function parseHosts(hosts: string[]): NetworkGrant[] {
  return hosts.flatMap(host => parseGrants([`https://${host}/*`]));
}

/** The hosts as Shoehorn names them in a message. */
export function hostNames(hosts: NetworkGrant[]): string {
  return hosts.map(({ host, port }) => (port === '' ? host : `${host}:${port}`)).join(', ');
}

/** Whether a request to the URL goes to one of a secret's hosts. */
export function goesTo(hosts: NetworkGrant[], url: string): boolean {
  const target = readUrl(url);
  return !target.hasUser && hosts.some(host => matches(host, target));
}

/** The host of a URL with its port, as it was written. */
export function hostOf(url: string): string {
  return readUrl(url).origin.replace(/^[^:]*:\/\//, '');
}

/** Refuses a request the addon's `permissions.network` doesn't allow. */
export function checkRequest(grants: NetworkGrant[], method: string, url: string): void {
  const reason = unreadable(url);
  if (reason !== null) throw hostError('VALIDATION', `http request blocked: invalid request URL: ${reason}`);
  const target = readUrl(url);
  if (/[^\u0000-\u007f]/.test(target.host)) {
    throw hostError('VALIDATION', 'http request blocked: invalid request URL: non-ASCII character in hostname');
  }
  if (target.hasUser) {
    throw hostError('VALIDATION', "http request blocked: invalid request URL: a URL can't carry a user name or password");
  }
  const { matched, allowed } = methodsFor(grants, target);
  if (!matched) {
    throw hostError('PERMISSION_DENIED', `http request blocked: ${method} ${target.display} isn't allowed by this addon's permissions.network`);
  }
  if (allowed !== null && !allowed.includes(method)) {
    throw hostError(
      'PERMISSION_DENIED',
      `http request blocked: ${method} ${target.display} isn't allowed: this addon's permissions.network allows only ${allowed.join(', ')} there`,
    );
  }
}

/** Refuses a redirect hop the addon's `permissions.network` doesn't allow, with the hop's own method. */
export function checkRedirect(grants: NetworkGrant[], method: string, url: string): void {
  const target = readUrl(url);
  const refused = /[^\u0000-\u007f]/.test(target.host) || target.hasUser;
  const { matched, allowed } = refused ? { matched: false, allowed: null } : methodsFor(grants, target);
  if (!matched) throw hostError('PERMISSION_DENIED', `redirect to ${target.origin} blocked: it isn't in this addon's permissions.network`);
  if (allowed !== null && !allowed.includes(method)) {
    throw hostError('PERMISSION_DENIED', `redirect to ${target.origin} blocked: this addon's permissions.network doesn't allow ${method} there`);
  }
}

/** Whether a redirect from one URL to another stays with the same host or goes to one of its subdomains. */
export function staysWithHost(from: string, to: string): boolean {
  const first = readUrl(from).host;
  const next = readUrl(to).host;
  return next === first || next.endsWith(`.${first}`);
}

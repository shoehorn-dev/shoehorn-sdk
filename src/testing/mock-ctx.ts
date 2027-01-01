/**
 * Testing utilities for Shoehorn addons.
 *
 * Provides a mock {@link AddonContext} that answers as Shoehorn's runtime does and captures what
 * the addon did (logging, HTTP requests, entity writes, state) for assertions in unit tests.
 * Shoehorn's conformance suite (`conformance/` in this repository) holds it to the runtime.
 *
 * @example
 * ```ts
 * import { createMockCtx } from '@shoehorn-dev/addon-sdk/testing';
 * import manifest from '../manifest.json';
 *
 * const { ctx, logs, httpRequests } = createMockCtx({
 *   manifest,
 *   config: { apiUrl: 'https://example.com' },
 *   secrets: { apiKey: 'test-key' },
 * });
 *
 * // Call your addon logic with the mock ctx, then assert:
 * expect(logs).toContainEqual({ level: 'info', message: 'sync started' });
 * ```
 *
 * @module
 */

import { AsyncLocalStorage } from 'node:async_hooks';
import type {
  AddonContext,
  AddonDocInput,
  AddonEntity,
  AddonEntityInput,
  EntityBatchResult,
  EntityListFilter,
  OwnEntityPage,
  HttpRequestOptions,
  HttpResponse,
  ReadRequest,
} from '../backend/types.js';
import { checkEntity, sameFields, visibleFields, type EntityFields } from './entity-rules.js';
import type { AddonError } from '../backend/errors.js';
import { LIMITS } from '../backend/limits.js';
import { readEntityArg, readFilterArg, readOwnPageArg, readTextArg, viaJson } from './arg-types.js';
import { hostError } from './host-error.js';
import { checkHeaders, fillSecretHeaders, readHttpRequest } from './http-options.js';
import { readManifest } from './manifest-rules.js';
import { type CapturedDocOp, mockDocs } from './mock-docs.js';
import { checkRedirect, checkRequest, goesTo, hostNames, staysWithHost, type NetworkGrant } from './network.js';
import { checkQuestion, readAnswer } from './reads.js';
import { needsNewerShoehorn, SHOEHORN_VERSION, validMinimum } from './shoehorn-version.js';
import { byCharacter, byteLength, cutText } from './text.js';

// ---------------------------------------------------------------------------
// Captured operation types
// ---------------------------------------------------------------------------

/**
 * A captured line of the addon's log: one per `ctx.log.*()` call, and one per warning Shoehorn
 * writes there itself (an option it ignored, a secret the manifest doesn't declare).
 *
 * The message is text, as Shoehorn stores it: a value that isn't a string is written as one, and
 * a message over 4096 bytes is cut. The optional {@link fields} are what Shoehorn keeps of the
 * second argument, which is what `shoehorn addon logs` shows: as JSON holds them, the first 20 by
 * name, and a long value cut. `LIMITS` has the numbers.
 *
 * @example
 * ```ts
 * ctx.log.info('user synced', { userId: '42', count: 5 });
 * // logs[0] => { level: 'info', message: 'user synced', fields: { userId: '42', count: 5 } }
 * ```
 */
export interface CapturedLog {
  /** The severity level of the log call. */
  level: 'info' | 'warn' | 'error' | 'debug';
  /** The log message. */
  message: string;
  /** The fields the line keeps of the second argument. Left out when it keeps none. */
  fields?: Record<string, unknown>;
  /**
   * `true` when something was passed as fields and isn't kept: what JSON can't hold, such as an
   * object that holds itself, and what is no object, such as text or a list.
   */
  fieldsLeftOut?: true;
}

/** A request as Shoehorn sends it. */
export interface SentHttpRequest {
  /** In upper case. */
  method: string;
  url: string;
  /** By lower-cased name, every value as text. A header set to `undefined` isn't here. */
  headers: Record<string, string>;
  /** Empty without one. */
  body: string;
}

/**
 * A request that went out through `ctx.http.request()`, or a redirect it followed.
 *
 * A call Shoehorn refuses (a URL the manifest doesn't list, an option it can't use) sends nothing
 * and isn't captured.
 */
export interface CapturedHttpRequest {
  /** The HTTP method, as the addon passed it. For a redirect, the method of that hop. */
  method: string;
  /** The fully-qualified request URL. */
  url: string;
  /** The options the addon passed. Missing for a redirect hop. */
  options?: HttpRequestOptions;
  /** What Shoehorn sends for it. */
  sent: SentHttpRequest;
}

/**
 * A captured entity store operation made via `ctx.entities.*()`.
 *
 * The {@link args} value varies by operation:
 * - `get` / `delete` — the entity `serviceId` string.
 * - `list` — the {@link EntityListFilter} (or `undefined` if none).
 * - `listMine` — the {@link OwnEntityPage} (or `undefined` if none).
 * - `upsert` — the entity object (without `createdAt` / `updatedAt`).
 * - `upsertMany` — the array of entities.
 */
export interface CapturedEntityOp {
  /** The type of entity operation performed. */
  op: 'get' | 'list' | 'listMine' | 'upsert' | 'upsertMany' | 'delete';
  /** The arguments passed to the operation (shape depends on {@link op}). */
  args: unknown;
}

/** A captured `ctx.state` operation. */
export interface CapturedStateOp {
  /** The type of state operation performed. An `update` shows as the `get` and the `set` it does. */
  op: 'get' | 'set' | 'delete';
  /** The key. */
  key: string;
  /** The value (for `set` operations). */
  value?: unknown;
}

// The limits are Shoehorn's own (LIMITS), so a test fails where production would. MAX_WARNINGS is
// how many of its own warnings Shoehorn writes to an addon's log.
const MAX_WARNINGS = 20;
// How often ctx.state.update starts again when the key was changed meanwhile.
const STATE_UPDATE_TRIES = 10;

const HTTP_METHODS = new Set(['GET', 'POST', 'PUT', 'PATCH', 'DELETE']);
const REDIRECTS = new Set([301, 302, 303, 307, 308]);
/** What Shoehorn says about a request that went out and failed. */
const HTTP_FAILURES = {
  connection: 'http request failed',
  timeout: 'request timed out',
  dns: 'dns resolution failed',
} as const;
/** Response headers Shoehorn keeps back from addon code. */
const KEPT_BACK = new Set(['set-cookie', 'www-authenticate', 'proxy-authenticate', 'server', 'x-powered-by']);
/** Request headers that don't follow a redirect to another host. */
const STAY_WITH_HOST = ['authorization', 'www-authenticate', 'cookie', 'cookie2', 'proxy-authorization', 'proxy-authenticate'];
/** Request headers that go when a redirect drops the body. */
const BODY_HEADERS = ['content-encoding', 'content-language', 'content-location', 'content-type'];

/** What Shoehorn logs in place of a message that String() throws on, such as an object without a prototype. */
const UNSHOWN_MESSAGE = "[a message that can't be shown as text]";

// A message as Shoehorn stores it: text, and at most 4096 bytes, cut between characters. Logging
// never throws, so a message that can't be made text is replaced.
function logText(value: unknown): string {
  let text: string;
  try {
    text = String(value);
  } catch {
    return UNSHOWN_MESSAGE;
  }
  return cutText(text, LIMITS.logMessageBytes);
}

/** How many entities a page has when the addon asked for `asked`. */
function pageSize(asked: number | undefined): number {
  return Math.min(asked !== undefined && asked > 0 ? asked : LIMITS.entityListDefault, LIMITS.entityListMax);
}

// What a line keeps of the fields it was given, as Shoehorn keeps them in the addon's log: as
// JSON holds them, names over the limit dropped, the first LIMITS.logFields by name, a value over
// its limit as cut text, and no more than LIMITS.logFieldsBytes in all. Fields JSON can't hold (a
// cycle, a BigInt, a function) are left out, and so is anything that is no object (text, a
// number, a list): the line says that something was passed. An Error keeps its message and its
// code, which aren't enumerable and would be written as {}.
function keptLogFields(passed: unknown): Pick<CapturedLog, 'fields' | 'fieldsLeftOut'> {
  let read: unknown;
  try {
    if (passed instanceof Error) passed = { message: String(passed.message), code: (passed as { code?: unknown }).code };
    const written: unknown = JSON.stringify(passed || {});
    if (typeof written !== 'string') return { fieldsLeftOut: true };
    read = JSON.parse(written);
  } catch {
    return { fieldsLeftOut: true };
  }
  if (read === null || typeof read !== 'object' || Array.isArray(read)) return { fieldsLeftOut: true };
  const values = read as Record<string, unknown>;
  const names = Object.keys(values)
    .filter(name => byteLength(name) <= LIMITS.logFieldKeyBytes)
    .sort(byCharacter);

  const kept: Record<string, unknown> = {};
  let count = 0;
  let size = 0;
  for (const name of names) {
    if (count >= LIMITS.logFields) break;
    let value = values[name];
    const written = JSON.stringify(value);
    if (byteLength(written) > LIMITS.logFieldValueBytes) {
      value = cutText(typeof value === 'string' ? value : written, LIMITS.logFieldValueBytes);
      size += byteLength(value as string);
    } else {
      size += byteLength(written);
    }
    if (size > LIMITS.logFieldsBytes) break;
    // Defined, not assigned: a field called __proto__ is a field.
    Object.defineProperty(kept, name, { value, enumerable: true, writable: true, configurable: true });
    count += 1;
  }
  return count > 0 ? { fields: kept } : {};
}

// The bytes a server would send for a registered body.
function bodyBytes(body: unknown): number {
  if (body === undefined) return 0;
  if (typeof body === 'string') return byteLength(body);
  try {
    return byteLength(JSON.stringify(body) ?? '');
  } catch {
    return 0;
  }
}

// Names are lower-cased, and the ones Shoehorn keeps back are gone. The spelling from before
// 0.8.0 (Retry-After) answers too, unlisted.
function responseHeaders(headers: Record<string, string> = {}): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [name, value] of Object.entries(headers)) {
    if (!KEPT_BACK.has(name.toLowerCase())) out[name.toLowerCase()] = value;
  }
  for (const name of Object.keys(out)) {
    const before = name.replace(/(^|-)[a-z]/g, c => c.toUpperCase());
    if (before !== name) {
      Object.defineProperty(out, before, { value: out[name], enumerable: false, writable: true, configurable: true });
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Options
// ---------------------------------------------------------------------------

/**
 * A catalog entity to start a test with. One whose `serviceId` starts with the addon's slug and a
 * colon is the addon's own, as if an earlier sync wrote it. Any other belongs to someone else: the
 * addon reads it and can't change or delete it.
 */
export type MockEntity = Omit<AddonEntity, 'createdAt' | 'updatedAt'> &
  Partial<Pick<AddonEntity, 'createdAt' | 'updatedAt'>> & {
    /**
     * Set to `false` for an entity whose id starts with the addon's slug and still isn't the
     * addon's: another writer got to the id first. Shoehorn refuses to change or delete it.
     */
    own?: boolean;
  };

/**
 * Configuration options for {@link createMockCtx}. Only the manifest is required.
 */
export interface MockCtxOptions {
  /**
   * The addon's manifest: `manifest.json`, parsed. The mock takes the addon's slug, version and
   * tier from it, and applies what it declares as Shoehorn does: the `permissions.shoehorn`
   * scopes, the `permissions.network` URLs and methods, and the config fields of type `secret`.
   * What the manifest doesn't ask for, the addon doesn't get.
   */
  manifest: object;
  /**
   * The installation's config, as an admin saved it. The addon reads every value as text: `50`
   * comes back as `"50"`. A field the manifest declares as a secret isn't in config.
   */
  config?: Record<string, unknown>;
  /** Secret key-value pairs returned by `ctx.secrets.get()`. Defaults to `{}`. */
  secrets?: Record<string, string>;
  /** The catalog the addon finds: its own entities from earlier runs, and everyone else's. */
  entities?: MockEntity[];
  /**
   * Slugs of the teams that exist. With the `entities:own` scope, an entity the addon writes is
   * owned by the team its `owner` names; any other owner is a label. Defaults to no teams.
   */
  teams?: string[];
  /** The documents the addon wrote in earlier runs. Defaults to none. */
  docs?: AddonDocInput[];
  /** What `ctx.state` holds from earlier runs. Defaults to `{}`. */
  state?: Record<string, unknown>;
  /**
   * The Shoehorn the mock is: what `ctx.shoehorn.version` answers, and what the manifest's
   * `minShoehornVersion` is held against. Defaults to {@link SHOEHORN_VERSION}, the release this
   * SDK describes. Set it to run the branches your code has for another version.
   */
  shoehornVersion?: string;
}

// ---------------------------------------------------------------------------
// Result
// ---------------------------------------------------------------------------

/**
 * The return value of {@link createMockCtx}.
 *
 * Contains the mock {@link AddonContext} along with captured operation arrays
 * and helpers for registering mock HTTP responses and resetting state.
 */
export interface MockCtxResult {
  /** The mock `ctx` object. Pass to your addon functions or assign to `globalThis.ctx`. */
  ctx: AddonContext;
  /** The addon's log, in order. Cleared by {@link reset}. */
  logs: CapturedLog[];
  /** Every request that went out, in order. Cleared by {@link reset}. */
  httpRequests: CapturedHttpRequest[];
  /** All entity operations captured in order. Cleared by {@link reset}. */
  entityOps: CapturedEntityOp[];
  /** All `ctx.state` operations captured in order. Cleared by {@link reset}. */
  stateOps: CapturedStateOp[];
  /** All `ctx.docs` operations captured in order. Cleared by {@link reset}. */
  docOps: CapturedDocOp[];
  /**
   * What the mock catalog holds now, by `serviceId`: the entities the test started with and what
   * the addon wrote. For the test's own checks, so it needs no scope in the manifest. The
   * entities are copies.
   */
  storedEntities(): AddonEntity[];
  /**
   * The documents the addon has now, by `id`, as Shoehorn stored them: the ones the test started
   * with and what the addon wrote. A field without a value is left out. The documents are copies.
   */
  storedDocs(): AddonDocInput[];
  /**
   * Register what the other end answers.
   *
   * When a request goes out, error matchers are checked **first**, then response matchers in
   * registration order. The first match wins. A request nothing matches throws: the mock never
   * makes up an answer.
   *
   * The answer reaches the addon as Shoehorn would hand it over. A `body` given as text is
   * parsed when it is JSON. Header names are lower-cased, and `Set-Cookie`, `Server` and the
   * other headers Shoehorn keeps back are left out. A redirect status with a `Location` header
   * is followed, to the answer registered for where it leads. A body over
   * `LIMITS.httpResponseBytes` makes the request throw `RESPONSE_TOO_LARGE`, as in Shoehorn.
   *
   * @param matcher - Predicate receiving the method, in upper case, and the URL.
   * @param response - The {@link HttpResponse} to answer with when the matcher hits, or a
   *   function that makes one from the request. Use a function for an API with pages, or one
   *   whose answer changes between calls.
   *
   * @example
   * ```ts
   * mockHttpResponse(
   *   (method, url) => method === 'GET' && url.includes('/users'),
   *   { status: 200, body: [{ id: '1' }], headers: {} },
   * );
   * mockHttpResponse(
   *   (_method, url) => url.includes('/projects'),
   *   request => ({ status: 200, body: pages[new URL(request.url).searchParams.get('page') ?? '1'], headers: {} }),
   * );
   * ```
   */
  mockHttpResponse(
    matcher: (method: string, url: string) => boolean,
    response: HttpResponse | ((request: SentHttpRequest) => HttpResponse),
  ): void;
  /**
   * Register a mock HTTP error matcher.
   *
   * Error matchers are checked **before** response matchers. The first match
   * wins and causes `ctx.http.request()` to throw the given error. The request
   * is still recorded in {@link httpRequests} before the error is thrown.
   *
   * @param matcher - Predicate receiving the method, in upper case, and the URL.
   * @param error - The `Error` instance to throw when the matcher hits.
   *
   * @example
   * ```ts
   * mockHttpError(
   *   (method, url) => url.includes('/flaky-endpoint'),
   *   new Error('request timed out'),
   * );
   * ```
   */
  mockHttpError(
    matcher: (method: string, url: string) => boolean,
    error: Error,
  ): void;
  /**
   * Make a request fail on the way, as it can in production. `ctx.http.request()` throws what
   * Shoehorn throws then: an error with the code `UPSTREAM` and Shoehorn's message for that kind
   * of failure. Use it to test what your addon does when the API doesn't answer.
   *
   * Like an error matcher, it is checked before the response matchers, and the request is
   * recorded in {@link httpRequests} first.
   *
   * @param matcher - Predicate receiving the method, in upper case, and the URL.
   * @param kind - What goes wrong: the connection (the default), a timeout, or a host name
   *   without an address.
   *
   * @example
   * ```ts
   * mockHttpFailure((method, url) => url.includes('/items'), 'timeout');
   * // ctx.http.request(...) now throws { code: 'UPSTREAM', message: 'request timed out' }
   * ```
   */
  mockHttpFailure(
    matcher: (method: string, url: string) => boolean,
    kind?: 'connection' | 'timeout' | 'dns',
  ): void;
  /**
   * Ask the addon one of its reads, as Shoehorn does for a person or an AI agent. The question is
   * held against `addon.reads` in the manifest first. While your `handleRead` answers, `ctx` only
   * reads: a call that writes, or sends anything but a `GET`, throws `PERMISSION_DENIED`.
   *
   * @param handler - Your `handleRead`. It uses `ctx` from `globalThis`, so assign that first.
   * @param name - The read, as the manifest names it.
   * @param params - Its parameters, every value as text.
   * @returns The answer as whoever asked gets it: through JSON, and `null` for nothing.
   * @throws What `handleRead` threw. And, with the `code` Shoehorn answers with: `ADDON_NO_READ`
   *   for a read the manifest doesn't name, `INVALID_INPUT` for wrong parameters, `ADDON_502` and the
   *   `reason` `too_large` for an answer over `LIMITS.readAnswerBytes`.
   *
   * @example
   * ```ts
   * globalThis.ctx = mock.ctx;
   * expect(await mock.ask(handleRead, 'open-issues', { project: 'PAY' })).toEqual([{ key: 'PAY-1' }]);
   * await expect(mock.ask(handleRead, 'open-issues')).rejects.toThrow('the parameter "project" is required');
   * ```
   */
  ask(handler: (read: ReadRequest) => unknown, name: string, params?: Record<string, string>): Promise<unknown>;
  /**
   * Clear all captured operations (logs, HTTP requests, entity ops, state ops, doc ops).
   *
   * This does **not** remove registered HTTP response/error matchers,
   * nor does it reset the entity, document and state stores or config/secrets. Useful for
   * isolating assertions between sequential calls in a single test.
   */
  reset(): void;
  /** Clear everything: captures, matchers, and all stores. */
  resetAll(): void;
}

// ---------------------------------------------------------------------------
// Implementation
// ---------------------------------------------------------------------------

interface StoredEntity {
  fields: EntityFields;
  createdAt: string;
  updatedAt: string;
  /** Written by this addon. Anything else is read-only to it. */
  own: boolean;
}

/**
 * Create a mock {@link AddonContext} for testing addon backend logic.
 *
 * The context answers as Shoehorn's runtime does, with the same error messages:
 * - **Permissions** — a call the {@link MockCtxOptions.manifest} doesn't allow throws: a missing
 *   scope, a URL or method outside `permissions.network`.
 * - **Logging** — `ctx.log.*()` calls are captured in {@link MockCtxResult.logs}, with
 *   Shoehorn's own warnings among them. Fields JSON can't hold are left out, as Shoehorn does.
 * - **HTTP** — `ctx.http.request()` checks its options, records what goes out and answers from
 *   the registered error matchers (checked first), then the response matchers.
 * - **Entities** — an in-memory catalog with Shoehorn's rules for what an addon may write, and
 *   for whose entities it may change.
 * - **Documents** — what the addon wrote, with Shoehorn's rules and room for a document.
 * - **Config / Secrets** — key-value lookups returning `''` for unknown keys.
 * - **State** — an in-memory store seeded from options, with the same limits as Shoehorn.
 *
 * It doesn't reproduce the time limit, the memory limit, rate limits or the network.
 *
 * @param options - The addon's manifest, and what the test starts with.
 * @returns A {@link MockCtxResult} containing the mock context and inspection helpers.
 * @throws Without a manifest, or with one that has no `metadata.slug`.
 *
 * @example
 * ```ts
 * const { ctx, logs, httpRequests, mockHttpResponse, mockHttpError, reset } = createMockCtx({
 *   manifest,
 *   config: { baseUrl: 'https://api.example.com' },
 *   secrets: { token: 's3cret' },
 *   entities: [{ serviceId: 'payments-api', name: 'Payments API', type: 'service', owner: 'team-a' }],
 * });
 *
 * // Register what the API answers
 * mockHttpResponse(
 *   (m, u) => m === 'GET' && u.includes('/health'),
 *   { status: 200, body: { ok: true }, headers: {} },
 * );
 *
 * // Run your addon logic, then look at what it did
 * expect(logs).toHaveLength(1);
 * expect(httpRequests[0].sent.method).toBe('GET');
 *
 * // Reset captured arrays between test phases
 * reset();
 * expect(logs).toHaveLength(0);
 * ```
 */
export function createMockCtx(options: MockCtxOptions): MockCtxResult {
  const manifest: unknown = (options as MockCtxOptions | undefined)?.manifest;
  if (manifest === undefined || manifest === null || typeof manifest !== 'object') {
    throw new Error(
      "createMockCtx needs your addon's manifest. Pass { manifest }, with manifest.json parsed: the mock takes the addon's slug and its permissions from it.",
    );
  }
  const rules = readManifest(manifest);
  if (rules.slug === undefined) throw new Error('createMockCtx: the manifest has no metadata.slug.');
  // A Shoehorn that is too old for the addon doesn't load it, so there is nothing to test against.
  const shoehornVersion = options.shoehornVersion ?? SHOEHORN_VERSION;
  const minimum = rules.minShoehornVersion;
  if (minimum !== undefined) {
    if (typeof minimum !== 'string' || !validMinimum(minimum)) {
      throw new Error(
        `createMockCtx: metadata.minShoehornVersion has to be three numbers, as in 0.8.0 (got ${JSON.stringify(minimum)}).`,
      );
    }
    if (needsNewerShoehorn(minimum, shoehornVersion)) {
      throw new Error(
        `createMockCtx: the manifest needs Shoehorn ${minimum} or later, and this mock is ${shoehornVersion}. ` +
          'Update @shoehorn-dev/addon-sdk, or pass shoehornVersion to test against a newer Shoehorn.',
      );
    }
  }
  const addonMeta = { id: rules.slug, version: rules.version ?? '', tier: rules.tier ?? '' };
  const allowed = (...scopes: string[]): boolean => scopes.some(scope => rules.scopes.has(scope));
  const readsEntities = allowed('entities:read', 'entities:admin');
  const writesEntities = allowed('entities:write', 'entities:admin');
  const teams = new Set(allowed('entities:own') ? (options.teams ?? []) : []);
  const readsSecrets = allowed('secrets:read', 'secrets:admin');

  // -- Stores --
  // Config as the addon reads it: text, and without the fields that are secrets.
  const config = new Map<string, string>();
  for (const [key, value] of Object.entries(options.config ?? {})) {
    if (value === null || value === undefined || rules.secretKeys.has(key)) continue;
    config.set(key, typeof value === 'string' ? value : JSON.stringify(value));
  }
  const secrets = new Map<string, string>(Object.entries(options.secrets ?? {}));
  const entities = new Map<string, StoredEntity>();
  for (const seed of options.entities ?? []) {
    const now = new Date().toISOString();
    entities.set(seed.serviceId, {
      fields: visibleFields(seed),
      createdAt: seed.createdAt ?? now,
      updatedAt: seed.updatedAt ?? now,
      own: seed.own ?? seed.serviceId.startsWith(`${addonMeta.id}:`),
    });
  }
  // JSON text, as Shoehorn stores it: a value read back is a copy.
  const stateStore = new Map<string, string>(
    Object.entries(options.state ?? {}).map(([k, v]) => [k, JSON.stringify(v)]),
  );

  // -- Capture arrays --
  const logs: CapturedLog[] = [];
  const httpRequests: CapturedHttpRequest[] = [];
  const entityOps: CapturedEntityOp[] = [];
  const stateOps: CapturedStateOp[] = [];

  // -- Matchers --
  const httpMatchers: Array<{
    matcher: (method: string, url: string) => boolean;
    response: HttpResponse | ((request: SentHttpRequest) => HttpResponse);
  }> = [];
  const httpErrorMatchers: Array<{
    matcher: (method: string, url: string) => boolean;
    error: Error;
  }> = [];

  function logFn(level: CapturedLog['level']) {
    return (m: string, fields?: Record<string, unknown>) => {
      // Fields JSON can't hold are left out, as in Shoehorn. The line is logged either way.
      logs.push({ level, message: logText(m), ...keptLogFields(fields) });
    };
  }

  // Shoehorn's own warnings in the addon's log: once per name, and for at most 20 names, until reset().
  function warnOnce(): (name: string, message: string) => void {
    const said = new Set<string>();
    warnings.push(said);
    return (name, message) => {
      if (said.has(name) || said.size >= MAX_WARNINGS) return;
      said.add(name);
      logs.push({ level: 'warn', message });
    };
  }
  const warnings: Array<Set<string>> = [];
  const warnUnknownOption = warnOnce();
  const warnUndeclaredSecret = warnOnce();

  // -- HTTP --

  // What the addon gets for an answer: a text body is parsed when it is JSON, as Shoehorn does
  // with what a server sent. An answer over the size limit throws, and nothing of it arrives.
  function answerOf<T>(response: HttpResponse): HttpResponse<T> {
    const size = bodyBytes(response.body);
    if (size > LIMITS.httpResponseBytes) {
      throw hostError('RESPONSE_TOO_LARGE', `response body size ${size} exceeds maximum ${LIMITS.httpResponseBytes} bytes`);
    }
    let body: unknown = response.body;
    if (body === undefined) body = '';
    else if (typeof body !== 'string') body = structuredClone(body);
    else {
      try {
        body = JSON.parse(body);
      } catch {
        // Not JSON: text.
      }
    }
    return { status: response.status, body: body as T, headers: responseHeaders(response.headers) };
  }

  // Sends a request and follows its redirects, each to the answer registered for where it leads.
  // `tied` has the hosts of each header that holds a secret: a redirect elsewhere goes without it.
  function send<T>(
    first: SentHttpRequest,
    tied: Map<string, NetworkGrant[]>,
    method: string,
    options?: HttpRequestOptions,
  ): HttpResponse<T> {
    let hop = first;
    // Both hold for the rest of the chain once they are set, as in the client Shoehorn uses.
    let leftTheHost = false;
    let droppedBody = false;
    for (let followed = 0; ; followed += 1) {
      httpRequests.push({
        method: followed === 0 ? method : hop.method,
        url: hop.url,
        ...(followed === 0 && options !== undefined ? { options } : {}),
        sent: hop,
      });
      for (const entry of httpErrorMatchers) {
        if (entry.matcher(hop.method, hop.url)) throw entry.error;
      }
      const request = hop;
      const match = httpMatchers.find(entry => entry.matcher(request.method, request.url));
      if (match === undefined) {
        throw new Error(
          `createMockCtx: no answer is registered for ${hop.method} ${hop.url}. Register one with mockHttpResponse().`,
        );
      }

      const response = typeof match.response === 'function'
        ? match.response({ ...request, headers: { ...request.headers } })
        : match.response;
      const location = Object.entries(response.headers ?? {}).find(([name]) => name.toLowerCase() === 'location');
      if (!REDIRECTS.has(response.status) || location === undefined) return answerOf<T>(response);
      // The client's own rule comes before the manifest's: five requests at most, and never to plain HTTP.
      if (followed + 1 >= LIMITS.httpRequestsPerCall) throw hostError('UPSTREAM', 'too many redirects or redirect blocked');

      // 307 and 308 repeat the request. The others drop the body and turn anything but a GET into a GET.
      const repeats = response.status === 307 || response.status === 308;
      droppedBody ||= !repeats;
      const next: SentHttpRequest = {
        method: repeats || hop.method === 'GET' ? hop.method : 'GET',
        url: new URL(location[1], hop.url).toString(),
        headers: { ...first.headers },
        body: droppedBody ? '' : first.body,
      };
      if (!next.url.startsWith('https:')) throw hostError('PERMISSION_DENIED', 'request blocked by security policy');
      checkRedirect(rules.grants, next.method, next.url);
      leftTheHost ||= !staysWithHost(first.url, next.url);
      for (const name of [...(leftTheHost ? STAY_WITH_HOST : []), ...(droppedBody ? BODY_HEADERS : [])]) {
        delete next.headers[name];
      }
      for (const [name, hosts] of tied) {
        if (!goesTo(hosts, next.url)) delete next.headers[name];
      }
      hop = next;
    }
  }

  // -- Reads --

  // Set in all that a handleRead starts, also what it doesn't wait for. ctx only reads there.
  const answering = new AsyncLocalStorage<true>();

  function beforeWrite(call: string): void {
    if (!answering.getStore()) return;
    throw hostError('PERMISSION_DENIED', `${call} failed: an addon can only read while handleRead answers. Write in your sync function`);
  }

  // -- Entities --

  function answerEntity(stored: StoredEntity): AddonEntity {
    return { ...structuredClone(stored.fields), createdAt: stored.createdAt, updatedAt: stored.updatedAt };
  }

  function needs(has: boolean, scope: string): void {
    if (!has) throw hostError('PERMISSION_DENIED', `addon does not have ${scope} permission`);
  }

  function store(fields: EntityFields): { entity: AddonEntity; status: 'created' | 'updated' | 'unchanged' } {
    const existing = entities.get(fields.serviceId);
    if (existing !== undefined && !existing.own) {
      throw hostError(
        'PERMISSION_DENIED',
        `upsert entity failed: entity ${JSON.stringify(fields.serviceId)} already exists from a different source and cannot be modified by this addon`,
      );
    }
    const now = new Date().toISOString();
    if (existing === undefined) {
      const created: StoredEntity = { fields, createdAt: now, updatedAt: now, own: true };
      entities.set(fields.serviceId, created);
      return { entity: answerEntity(created), status: 'created' };
    }
    if (sameFields(existing.fields, fields)) return { entity: answerEntity(existing), status: 'unchanged' };
    existing.fields = fields;
    existing.updatedAt = now;
    return { entity: answerEntity(existing), status: 'updated' };
  }

  // -- Documents --

  const docs = mockDocs(options.docs ?? [], () => needs(allowed('docs:write'), 'docs:write'), beforeWrite);

  // -- Secrets and state --

  function checkSecretKey(key: string): void {
    if (key === '') throw hostError('VALIDATION', 'secret key is required');
    if (byteLength(key) > LIMITS.secretKeyBytes) {
      throw hostError('VALIDATION', `secret key exceeds maximum length of ${LIMITS.secretKeyBytes}`);
    }
    if (/[\u0000-\u001f\u007f/\\]|\.\./.test(key)) throw hostError('VALIDATION', 'secret key contains invalid characters');
  }

  function stateJSON(key: string, value: unknown, call: 'set' | 'update'): string {
    let json: string | undefined;
    try {
      json = JSON.stringify(value) as string | undefined;
    } catch {
      throw hostError('VALIDATION', `ctx.state.${call}: the value can't be written as JSON`);
    }
    if (json === undefined) {
      throw hostError('VALIDATION', `ctx.state: the value of ${JSON.stringify(key)} can't be stored as JSON`);
    }
    const bytes = byteLength(json);
    if (bytes > LIMITS.stateValueBytes) {
      throw hostError(
        'VALIDATION',
        `ctx.state: the value of ${JSON.stringify(key)} is ${bytes} bytes as JSON, and ${LIMITS.stateValueBytes} is the most`,
      );
    }
    return json;
  }

  function storeState(call: 'set' | 'update', key: string, value: unknown, json: string): void {
    beforeWrite(`ctx.state.${call}`);
    if (!stateStore.has(key) && stateStore.size >= LIMITS.stateKeys) {
      throw hostError(
        'VALIDATION',
        `ctx.state: ${JSON.stringify(key)} would be one key too many, and ${LIMITS.stateKeys} is the most`,
      );
    }
    stateOps.push({ op: 'set', key, value });
    stateStore.set(key, json);
  }

  function checkStateKey(key: unknown): asserts key is string {
    if (key === undefined || key === null || key === '') throw hostError('VALIDATION', 'ctx.state: a key is required');
    if (typeof key !== 'string') throw hostError('VALIDATION', 'ctx.state: the key has to be a string');
    if ([...key].length > LIMITS.stateKeyLength) {
      throw hostError('VALIDATION', `ctx.state: a key has at most ${LIMITS.stateKeyLength} characters`);
    }
    if (/\p{Cc}/u.test(key)) throw hostError('VALIDATION', "ctx.state: a key can't hold control characters");
  }

  const ctx: AddonContext = {
    log: {
      info: logFn('info'),
      warn: logFn('warn'),
      error: logFn('error'),
      debug: logFn('debug'),
    },

    config: {
      get: (k: string) => config.get(String(k)) ?? '',
    },

    /**
     * Mock implementation of {@link AddonContext['http']['request']}.
     *
     * In Shoehorn's order: the types of the arguments, the method, the manifest's
     * `permissions.network`, the size of the body, the headers, the secret headers. A call that fails one of them
     * throws and sends nothing. What goes out is appended to {@link httpRequests} before any
     * matcher is evaluated, so a request is captured even when an error matcher throws.
     *
     * @throws {*} When Shoehorn would refuse the call, or an HTTP error matcher matches the request.
     */
    http: {
      request: <T = unknown>(method: string, url: string, opts?: HttpRequestOptions): HttpResponse<T> => {
        const read = readHttpRequest(method, url, opts);
        const sentMethod = method.toUpperCase();
        if (!HTTP_METHODS.has(sentMethod)) throw hostError('VALIDATION', `unsupported HTTP method: ${sentMethod}`);
        if (answering.getStore() && sentMethod !== 'GET') {
          throw hostError('PERMISSION_DENIED', `ctx.http.request: an addon can't send ${sentMethod} while handleRead answers. It can send GET`);
        }
        checkRequest(rules.grants, sentMethod, url);
        for (const name of read.unknown) {
          warnUnknownOption(name, `ctx.http.request ignored the option ${JSON.stringify(name)}. It takes body, headers, secretHeaders and timeout`);
        }
        const size = byteLength(read.body);
        if (size > LIMITS.httpRequestBytes) {
          throw hostError('VALIDATION', `request body size ${size} exceeds maximum ${LIMITS.httpRequestBytes} bytes`);
        }
        checkHeaders(read.headers);

        const headers: Record<string, string> = {};
        const filled = fillSecretHeaders(read, url, rules.secretHosts, secrets);
        for (const [name, value] of Object.entries({ ...read.headers, ...filled })) headers[name.toLowerCase()] = value;
        const tied = new Map<string, NetworkGrant[]>();
        for (const [name, { secret }] of Object.entries(read.secretHeaders)) {
          tied.set(name.toLowerCase(), rules.secretHosts.get(secret) ?? []);
        }
        return send<T>({ method: sentMethod, url, headers, body: read.body }, tied, method, opts);
      },
    },

    entities: {
      // In Shoehorn's order for each call: the scope, the types of the arguments, then the rules.
      get: (id: string) => {
        entityOps.push({ op: 'get', args: id });
        needs(readsEntities, 'entities:read');
        const key = readTextArg('ctx.entities.get', 'id', id);
        if (key === '') throw hostError('VALIDATION', 'entity id is required for get');
        const found = entities.get(key);
        return { entity: found === undefined ? null : answerEntity(found) };
      },
      list: (filter?: EntityListFilter) => {
        entityOps.push({ op: 'list', args: filter });
        needs(readsEntities, 'entities:read');
        const by = readFilterArg('ctx.entities.list', filter);
        // An owner this addon wrote counts when it is a team and the addon has entities:own.
        const found = [...entities.values()]
          .filter(e => !by.type || e.fields.type === by.type)
          .filter(e => !by.lifecycle || e.fields.lifecycle === by.lifecycle)
          .filter(e => !by.owner || (e.fields.owner === by.owner && (!e.own || teams.has(by.owner))))
          // By name, and by id where names are the same: the order paging relies on.
          .sort((a, b) => {
            if (a.fields.name !== b.fields.name) return a.fields.name < b.fields.name ? -1 : 1;
            return a.fields.serviceId < b.fields.serviceId ? -1 : a.fields.serviceId > b.fields.serviceId ? 1 : 0;
          });
        const limit = pageSize(by.limit);
        const offset = by.offset !== undefined && by.offset > 0 ? by.offset : 0;
        return { entities: found.slice(offset, offset + limit).map(answerEntity), total: found.length };
      },
      listMine: (page?: OwnEntityPage) => {
        entityOps.push({ op: 'listMine', args: page });
        needs(readsEntities, 'entities:read');
        const { after = '', limit } = readOwnPageArg('ctx.entities.listMine', page);
        const found = [...entities.values()]
          .filter(e => e.own && e.fields.serviceId > after)
          .sort((a, b) => (a.fields.serviceId < b.fields.serviceId ? -1 : 1));
        const shown = found.slice(0, pageSize(limit));
        return { entities: shown.map(answerEntity), next: found.length > shown.length ? shown.at(-1)!.fields.serviceId : null };
      },
      upsert: (entity: AddonEntityInput) => {
        entityOps.push({ op: 'upsert', args: entity });
        needs(writesEntities, 'entities:write');
        const sent = viaJson('ctx.entities.upsert', 'the entity', entity);
        if (sent === undefined || sent === null) throw hostError('VALIDATION', 'entity data is required for upsert');
        const fields = checkEntity(readEntityArg('ctx.entities.upsert', sent), addonMeta.id);
        beforeWrite('upsert entity');
        return store(fields);
      },
      upsertMany: (batch: AddonEntityInput[]): EntityBatchResult => {
        entityOps.push({ op: 'upsertMany', args: batch });
        needs(writesEntities, 'entities:write');
        const sent = viaJson('ctx.entities.upsertMany', 'the entities', batch);
        if (!Array.isArray(sent)) throw hostError('VALIDATION', 'upsertMany takes an array of entities');
        if (sent.length > LIMITS.entityBatch) {
          throw hostError('VALIDATION', `upsertMany takes at most ${LIMITS.entityBatch} entities, and got ${sent.length}`);
        }
        const result: EntityBatchResult = { created: 0, updated: 0, unchanged: 0, failed: [] };
        const seen = new Set<string>();
        const valid: Array<{ index: number; fields: EntityFields }> = [];
        const refuse = (index: number, serviceId: string, e: unknown): void => {
          // Every refusal carries the code a thrown error would.
          const { code, message } = e as AddonError;
          result.failed.push({ index, serviceId, code, error: message });
        };
        sent.forEach((item, index) => {
          // What was read of the id before a wrong type stopped the reading is what the refusal names.
          const read = { serviceId: '' };
          try {
            const fields = checkEntity(readEntityArg('ctx.entities.upsertMany', item, read), addonMeta.id);
            if (seen.has(read.serviceId)) {
              throw hostError('VALIDATION', 'an earlier entity in this call has the same serviceId');
            }
            seen.add(read.serviceId);
            valid.push({ index, fields });
          } catch (e) {
            refuse(index, read.serviceId, e);
          }
        });
        if (valid.length > 0) beforeWrite('upsert entities');
        for (const { index, fields } of valid) {
          try {
            result[store(fields).status] += 1;
          } catch (e) {
            refuse(index, fields.serviceId, e);
          }
        }
        result.failed.sort((a, b) => a.index - b.index);
        return result;
      },
      delete: (id: string) => {
        entityOps.push({ op: 'delete', args: id });
        needs(writesEntities, 'entities:write');
        const key = readTextArg('ctx.entities.delete', 'id', id);
        if (key === '') throw hostError('VALIDATION', 'entity id is required for delete');
        beforeWrite('delete entity');
        const found = entities.get(key);
        if (found === undefined) throw hostError('NOT_FOUND', `delete entity failed: entity not found: ${key}`);
        if (!found.own) {
          throw hostError(
            'PERMISSION_DENIED',
            `delete entity failed: entity ${JSON.stringify(key)} is not owned by this addon and cannot be deleted`,
          );
        }
        entities.delete(key);
        return { status: 'deleted' };
      },
    },

    docs: docs.api,

    state: {
      get: <T = unknown>(key: string): T | null => {
        checkStateKey(key);
        stateOps.push({ op: 'get', key });
        const stored = stateStore.get(key);
        return stored === undefined ? null : (JSON.parse(stored) as T);
      },
      set: (key: string, value: unknown): void => {
        checkStateKey(key);
        storeState('set', key, value, stateJSON(key, value, 'set'));
      },
      update: <T = unknown>(key: string, change: (value: T | null) => T | undefined): T | undefined => {
        if (typeof change !== 'function') {
          throw hostError('VALIDATION', 'ctx.state.update: the second argument has to be a function');
        }
        for (let tries = 0; tries < STATE_UPDATE_TRIES; tries += 1) {
          const was = ctx.state.get<T>(key);
          const stored = stateStore.get(key);
          const next = change(was);
          if (next === undefined) return undefined;
          if (next !== null && typeof (next as { then?: unknown }).then === 'function') {
            throw hostError('VALIDATION', "ctx.state.update: the function can't be async");
          }
          const json = stateJSON(key, next, 'update');
          if (stateStore.get(key) !== stored) continue;
          storeState('update', key, next, json);
          return next;
        }
        throw hostError('CONFLICT', `ctx.state.update: other runs kept changing ${JSON.stringify(key)}`);
      },
      delete: (key: string): void => {
        checkStateKey(key);
        beforeWrite('ctx.state.delete');
        stateOps.push({ op: 'delete', key });
        stateStore.delete(key);
      },
    },

    secrets: {
      get: (key: string) => {
        needs(readsSecrets, 'secrets:read');
        const name = readTextArg('ctx.secrets.get', 'key', key);
        checkSecretKey(name);
        const hosts = rules.secretHosts.get(name);
        if (hosts !== undefined) {
          throw hostError(
            'PERMISSION_DENIED',
            `secret ${JSON.stringify(name)} can't be read: Shoehorn sends it to ${hostNames(hosts)} itself. ` +
              'Name it in the secretHeaders option of ctx.http.request',
          );
        }
        const sender = rules.secretWebhooks.get(name);
        if (sender !== undefined) {
          throw hostError('PERMISSION_DENIED', `secret ${JSON.stringify(name)} can't be read: Shoehorn checks ${sender} webhooks with it itself`);
        }
        if (!rules.secretKeys.has(name)) {
          warnUndeclaredSecret(name, `secret ${JSON.stringify(name)} isn't declared in the manifest. Add it to addon.config with type "secret"`);
        }
        return secrets.get(name) ?? '';
      },
      list: () => {
        needs(readsSecrets, 'secrets:read');
        return [...secrets.keys()].sort();
      },
    },

    addon: addonMeta,
    shoehorn: { version: shoehornVersion },
  };

  function clearCaptures(): void {
    logs.length = 0;
    httpRequests.length = 0;
    entityOps.length = 0;
    stateOps.length = 0;
    docs.ops.length = 0;
    for (const said of warnings) said.clear();
  }

  return {
    ctx,
    logs,
    httpRequests,
    entityOps,
    stateOps,
    docOps: docs.ops,
    storedDocs: docs.stored,
    storedEntities(): AddonEntity[] {
      return [...entities.values()]
        .map(answerEntity)
        .sort((a, b) => (a.serviceId < b.serviceId ? -1 : a.serviceId > b.serviceId ? 1 : 0));
    },
    mockHttpResponse(
      matcher: (method: string, url: string) => boolean,
      response: HttpResponse | ((request: SentHttpRequest) => HttpResponse),
    ): void {
      httpMatchers.push({ matcher, response });
    },
    mockHttpError(
      matcher: (method: string, url: string) => boolean,
      error: Error,
    ): void {
      httpErrorMatchers.push({ matcher, error });
    },
    mockHttpFailure(
      matcher: (method: string, url: string) => boolean,
      kind: 'connection' | 'timeout' | 'dns' = 'connection',
    ): void {
      httpErrorMatchers.push({ matcher, error: hostError('UPSTREAM', HTTP_FAILURES[kind]) });
    },
    async ask(handler: (read: ReadRequest) => unknown, name: string, params: Record<string, string> = {}): Promise<unknown> {
      if (typeof handler !== 'function') throw new Error('mock.ask needs your handleRead as its first argument.');
      checkQuestion(rules.reads, name, params);
      return readAnswer(await answering.run(true, () => handler({ name, params: { ...params } })));
    },
    reset(): void {
      clearCaptures();
    },
    /** Clear everything: captures, matchers, and all stores. */
    resetAll(): void {
      clearCaptures();
      httpMatchers.length = 0;
      httpErrorMatchers.length = 0;
      entities.clear();
      docs.clear();
      config.clear();
      secrets.clear();
      stateStore.clear();
    },
  };
}

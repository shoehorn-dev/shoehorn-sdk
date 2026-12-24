/**
 * Testing utilities for Shoehorn addons.
 *
 * Provides a mock {@link AddonContext} object that captures all operations
 * (logging, HTTP requests, entity CRUD, cache, events, db, search, kv,
 * notifications) for assertion in unit tests.
 * Use this to test addon backend logic without publishing or running in the VM.
 *
 * @example
 * ```ts
 * import { createMockCtx } from '@shoehorn-dev/addon-sdk/testing';
 *
 * const { ctx, logs, httpRequests } = createMockCtx({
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

import type {
  AddonContext,
  AddonEntity,
  EntityBatchResult,
  AddonEvent,
  DbQueryResult,
  EntityListFilter,
  EventHandler,
  HttpRequestOptions,
  HttpResponse,
  NotificationOptions,
  SearchOptions,
  SearchResult,
} from '../backend/types.js';

// ---------------------------------------------------------------------------
// Captured operation types
// ---------------------------------------------------------------------------

/**
 * A captured log entry emitted by `ctx.log.*()` calls.
 *
 * Each call to `ctx.log.info()`, `ctx.log.warn()`, etc. produces one entry.
 * The optional {@link fields} property captures structured logging data passed
 * as the second argument to any log method.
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
  /** The log message string. */
  message: string;
  /** Optional structured fields passed as the second argument to the log method. */
  fields?: Record<string, unknown>;
}

/**
 * A captured outbound HTTP request made via `ctx.http.request()`.
 *
 * Every call to `ctx.http.request()` is recorded regardless of whether a
 * mock response or error matcher is registered.
 */
export interface CapturedHttpRequest {
  /** The HTTP method (e.g. `'GET'`, `'POST'`). */
  method: string;
  /** The fully-qualified request URL. */
  url: string;
  /** Optional request options including headers, body, and query parameters. */
  options?: HttpRequestOptions;
}

/**
 * A captured entity store operation made via `ctx.entities.*()`.
 *
 * The {@link args} value varies by operation:
 * - `get` / `delete` — the entity `serviceId` string.
 * - `list` — the {@link EntityListFilter} (or `undefined` if none).
 * - `upsert` — the entity object (without `createdAt` / `updatedAt`).
 * - `upsertMany` — the array of entities.
 */
export interface CapturedEntityOp {
  /** The type of entity operation performed. */
  op: 'get' | 'list' | 'upsert' | 'upsertMany' | 'delete';
  /** The arguments passed to the operation (shape depends on {@link op}). */
  args: unknown;
}

// Shoehorn's own limits, so a test fails where production would.
const MAX_ENTITY_BATCH = 100;
const MAX_STATE_KEYS = 100;
const MAX_STATE_KEY_LENGTH = 128;
const MAX_STATE_VALUE_BYTES = 64 * 1024;

/** A captured `ctx.state` operation. */
export interface CapturedStateOp {
  /** The type of state operation performed. */
  op: 'get' | 'set' | 'delete';
  /** The key. */
  key: string;
  /** The value (for `set` operations). */
  value?: unknown;
}

/** A captured cache operation made via `ctx.cache.*()`. */
export interface CapturedCacheOp {
  /** The type of cache operation performed. */
  op: 'get' | 'set' | 'delete' | 'has';
  /** The cache key. */
  key: string;
  /** The value (for `set` operations). */
  value?: unknown;
  /** The TTL in seconds (for `set` operations). */
  ttl?: number;
}

/** A captured event bus operation made via `ctx.events.*()`. */
export interface CapturedEventOp {
  /** The type of event operation performed. */
  op: 'publish' | 'subscribe';
  /** The topic name. */
  topic: string;
  /** The event payload (for `publish` operations). */
  payload?: unknown;
  /** The partition key (for `publish` operations). */
  key?: string;
}

/** A captured database query made via `ctx.db.query()`. */
export interface CapturedDbOp {
  /** The SQL query string. */
  sql: string;
  /** The parameter values bound to placeholders. */
  params?: unknown[];
}

/** A captured search operation made via `ctx.search.search()`. */
export interface CapturedSearchOp {
  /** The index name searched. */
  index: string;
  /** The search query string. */
  query: string;
  /** The search options passed. */
  options?: SearchOptions;
}

/** A captured KV store operation made via `ctx.kv.*()`. */
export interface CapturedKvOp {
  /** The type of KV operation performed. */
  op: 'get' | 'set' | 'delete' | 'list' | 'has';
  /** The storage key (not present for `list`). */
  key?: string;
  /** The prefix filter (for `list` operations). */
  prefix?: string;
  /** The value (for `set` operations). */
  value?: unknown;
}

/** A captured notification operation made via `ctx.notifications.*()`. */
export interface CapturedNotificationOp {
  /** The type of notification operation performed. */
  op: 'send' | 'broadcast';
  /** The recipient user ID (for `send` operations). */
  userId?: string;
  /** The notification title. */
  title: string;
  /** The notification body text. */
  body: string;
  /** The notification options. */
  options?: NotificationOptions;
}

// ---------------------------------------------------------------------------
// Options
// ---------------------------------------------------------------------------

/**
 * Configuration options for {@link createMockCtx}.
 *
 * All properties are optional. Unspecified values use sensible defaults
 * (empty config/secrets, no entities, addon id `'test-addon'`).
 */
export interface MockCtxOptions {
  /** Config key-value pairs returned by `ctx.config.get()`. Defaults to `{}`. */
  config?: Record<string, string>;
  /**
   * Addon metadata overrides surfaced via `ctx.addon`.
   * Defaults to `{ id: 'test-addon', version: '0.0.1', tier: 'scripted' }`.
   */
  addon?: { id?: string; version?: string; tier?: string };
  /** Secret key-value pairs returned by `ctx.secrets.get()`. Defaults to `{}`. */
  secrets?: Record<string, string>;
  /**
   * Seed entities for the in-memory entity store.
   * These are used by `ctx.entities.get()`, `list()`, `upsert()`, `upsertMany()` and `delete()`.
   * The array is mutated in place by upsert/delete operations.
   */
  entities?: AddonEntity[];
  /** What `ctx.state` holds from earlier runs. Defaults to `{}`. */
  state?: Record<string, unknown>;
  /** Seed data for the in-memory cache store. Defaults to `{}`. */
  cache?: Record<string, unknown>;
  /** Seed data for the in-memory KV store. Defaults to `{}`. */
  kv?: Record<string, unknown>;
  /**
   * Which optional adapters to include on the mock context.
   *
   * In production, adapters like `cache`, `events`, `db`, `search`, `kv`, and
   * `notifications` are only present when the addon declares the corresponding
   * permission scope in its manifest. By default the mock includes all adapters
   * for convenience. Pass a subset to simulate a restricted permission context
   * and test that your addon handles missing adapters correctly.
   *
   * @default ['cache', 'events', 'db', 'search', 'kv', 'notifications']
   *
   * @example
   * ```ts
   * // Only cache and kv available -- ctx.db, ctx.events etc. will be undefined
   * const { ctx } = createMockCtx({ adapters: ['cache', 'kv'] });
   * ```
   */
  adapters?: Array<'cache' | 'events' | 'db' | 'search' | 'kv' | 'notifications'>;
}

// ---------------------------------------------------------------------------
// Result
// ---------------------------------------------------------------------------

/**
 * The return value of {@link createMockCtx}.
 *
 * Contains the mock {@link AddonContext} along with captured operation arrays
 * and helpers for registering mock HTTP/DB/search responses and resetting state.
 */
export interface MockCtxResult {
  /** The mock `ctx` object. Pass to your addon functions or assign to `globalThis.ctx`. */
  ctx: AddonContext;
  /** All log calls captured in order. Cleared by {@link reset}. */
  logs: CapturedLog[];
  /** All HTTP requests captured in order. Cleared by {@link reset}. */
  httpRequests: CapturedHttpRequest[];
  /** All entity operations captured in order. Cleared by {@link reset}. */
  entityOps: CapturedEntityOp[];
  /** All `ctx.state` operations captured in order. Cleared by {@link reset}. */
  stateOps: CapturedStateOp[];
  /** All cache operations captured in order. Cleared by {@link reset}. */
  cacheOps: CapturedCacheOp[];
  /** All event bus operations captured in order. Cleared by {@link reset}. */
  eventOps: CapturedEventOp[];
  /** All database queries captured in order. Cleared by {@link reset}. */
  dbOps: CapturedDbOp[];
  /** All search operations captured in order. Cleared by {@link reset}. */
  searchOps: CapturedSearchOp[];
  /** All KV store operations captured in order. Cleared by {@link reset}. */
  kvOps: CapturedKvOp[];
  /** All notification operations captured in order. Cleared by {@link reset}. */
  notificationOps: CapturedNotificationOp[];
  /**
   * Register a mock HTTP response matcher.
   *
   * When `ctx.http.request()` is called, error matchers are checked **first**,
   * then response matchers are checked in registration order. The first match
   * wins. If no matcher matches, a default `{ status: 200, body: {}, headers: {} }`
   * response is returned.
   *
   * @param matcher - Predicate receiving the HTTP method and URL. Return `true` to match.
   * @param response - The {@link HttpResponse} to return when the matcher hits.
   *
   * @example
   * ```ts
   * mockHttpResponse(
   *   (method, url) => method === 'GET' && url.includes('/users'),
   *   { status: 200, body: [{ id: '1' }], headers: {} },
   * );
   * ```
   */
  mockHttpResponse(
    matcher: (method: string, url: string) => boolean,
    response: HttpResponse,
  ): void;
  /**
   * Register a mock HTTP error matcher.
   *
   * Error matchers are checked **before** response matchers. The first match
   * wins and causes `ctx.http.request()` to throw the given error. The request
   * is still recorded in {@link httpRequests} before the error is thrown.
   *
   * @param matcher - Predicate receiving the HTTP method and URL. Return `true` to match.
   * @param error - The `Error` instance to throw when the matcher hits.
   *
   * @example
   * ```ts
   * mockHttpError(
   *   (method, url) => url.includes('/flaky-endpoint'),
   *   new Error('network timeout'),
   * );
   * ```
   */
  mockHttpError(
    matcher: (method: string, url: string) => boolean,
    error: Error,
  ): void;
  /**
   * Register a mock database query result matcher.
   *
   * Matchers are checked in registration order. The first match wins. If no
   * matcher matches, a default `{ rows: [], rowCount: 0 }` result is returned.
   *
   * @param matcher - Predicate receiving the SQL string. Return `true` to match.
   * @param result - The {@link DbQueryResult} to return when the matcher hits.
   */
  mockDbResult(
    matcher: (sql: string) => boolean,
    result: DbQueryResult,
  ): void;
  /**
   * Register a mock search result matcher.
   *
   * Matchers are checked in registration order. The first match wins. If no
   * matcher matches, a default `{ hits: [], totalHits: 0, query }` result is returned.
   *
   * @param matcher - Predicate receiving the index name and query string. Return `true` to match.
   * @param result - The {@link SearchResult} to return when the matcher hits.
   */
  mockSearchResult(
    matcher: (index: string, query: string) => boolean,
    result: SearchResult,
  ): void;
  /**
   * Clear all captured operations (logs, HTTP requests, entity ops, state ops, cache ops,
   * event ops, db ops, search ops, kv ops, notification ops).
   *
   * This does **not** remove registered HTTP/DB/search response/error matchers,
   * nor does it reset the entity/state/cache/kv stores or config/secrets. Useful for
   * isolating assertions between sequential calls in a single test.
   */
  reset(): void;
  /** Clear everything: captures, matchers, and all stores. */
  resetAll(): void;
}

// ---------------------------------------------------------------------------
// Implementation
// ---------------------------------------------------------------------------

/**
 * Create a mock {@link AddonContext} for testing addon backend logic.
 *
 * The returned context faithfully simulates the runtime `ctx` API:
 * - **Logging** — `ctx.log.*()` calls accept an optional structured `fields`
 *   argument and are captured in {@link MockCtxResult.logs}.
 * - **HTTP** — `ctx.http.request()` records every call and resolves against
 *   registered error matchers (checked first) then response matchers.
 * - **Entities** — backed by a mutable in-memory array. `upsert` preserves
 *   the original `createdAt` timestamp when updating an existing entity.
 * - **Config / Secrets** — simple key-value lookups returning `''` for
 *   unknown keys, matching production behaviour.
 * - **Cache** — in-memory `Map` seeded from options. TTL is not enforced in mock.
 * - **Events** — captures publish/subscribe calls. Subscribe handlers can be
 *   triggered manually via the captured event ops.
 * - **DB** — returns results from registered matchers, or empty result set.
 * - **Search** — returns results from registered matchers, or empty result set.
 * - **KV** — in-memory `Map` seeded from options. Persistent across calls.
 * - **Notifications** — captures send/broadcast calls.
 *
 * By default all optional adapters are injected. Pass the `adapters` option to
 * simulate a restricted permission context where some adapters are `undefined`.
 *
 * @param options - Optional seed data and metadata overrides.
 * @returns A {@link MockCtxResult} containing the mock context and inspection helpers.
 *
 * @example
 * ```ts
 * const { ctx, logs, httpRequests, entityOps, mockHttpResponse, mockHttpError, reset } =
 *   createMockCtx({
 *     config: { baseUrl: 'https://api.example.com' },
 *     secrets: { token: 's3cret' },
 *     entities: [{ serviceId: 'svc-1', type: 'service', lifecycle: 'production',
 *                  owner: 'team-a', createdAt: '2025-01-01T00:00:00Z',
 *                  updatedAt: '2025-01-01T00:00:00Z' }],
 *   });
 *
 * // Register a mock response
 * mockHttpResponse(
 *   (m, u) => m === 'GET' && u.includes('/health'),
 *   { status: 200, body: { ok: true }, headers: {} },
 * );
 *
 * // Register a mock error (checked before response matchers)
 * mockHttpError(
 *   (m, u) => u.includes('/fail'),
 *   new Error('boom'),
 * );
 *
 * // Run your addon logic, then inspect captured operations
 * expect(logs).toHaveLength(1);
 * expect(httpRequests[0].method).toBe('GET');
 *
 * // Reset captured arrays between test phases
 * reset();
 * expect(logs).toHaveLength(0);
 * ```
 */
export function createMockCtx(options?: MockCtxOptions): MockCtxResult {
  let config: Record<string, string> =
    options?.config != null && typeof options.config === 'object' ? { ...options.config } : {};
  let secrets: Record<string, string> =
    options?.secrets != null && typeof options.secrets === 'object' ? { ...options.secrets } : {};
  const entities = [...(options?.entities ?? [])];
  const addonMeta = {
    id: options?.addon?.id ?? 'test-addon',
    version: options?.addon?.version ?? '0.0.1',
    tier: options?.addon?.tier ?? 'scripted',
  };

  const allAdapters = ['cache', 'events', 'db', 'search', 'kv', 'notifications'] as const;
  const enabledAdapters = new Set(options?.adapters ?? allAdapters);

  // -- Capture arrays --
  const logs: CapturedLog[] = [];
  const httpRequests: CapturedHttpRequest[] = [];
  const entityOps: CapturedEntityOp[] = [];
  const stateOps: CapturedStateOp[] = [];
  const cacheOps: CapturedCacheOp[] = [];
  const eventOps: CapturedEventOp[] = [];
  const dbOps: CapturedDbOp[] = [];
  const searchOps: CapturedSearchOp[] = [];
  const kvOps: CapturedKvOp[] = [];
  const notificationOps: CapturedNotificationOp[] = [];

  // -- In-memory stores --
  // JSON text, as Shoehorn stores it: a value read back is a copy.
  const stateStore = new Map<string, string>(
    Object.entries(options?.state ?? {}).map(([k, v]) => [k, JSON.stringify(v)]),
  );
  const cacheStore = new Map<string, unknown>(
    Object.entries(options?.cache ?? {}),
  );
  const kvStore = new Map<string, unknown>(
    Object.entries(options?.kv ?? {}),
  );

  // -- Matchers --
  const httpMatchers: Array<{
    matcher: (method: string, url: string) => boolean;
    response: HttpResponse;
  }> = [];
  const httpErrorMatchers: Array<{
    matcher: (method: string, url: string) => boolean;
    error: Error;
  }> = [];
  const dbMatchers: Array<{
    matcher: (sql: string) => boolean;
    result: DbQueryResult;
  }> = [];
  const searchMatchers: Array<{
    matcher: (index: string, query: string) => boolean;
    result: SearchResult;
  }> = [];

  function logFn(level: CapturedLog['level']) {
    return (m: string, fields?: Record<string, unknown>) => {
      const entry: CapturedLog = { level, message: m };
      if (fields !== undefined) entry.fields = fields;
      logs.push(entry);
    };
  }

  type EntityInput = Omit<AddonEntity, 'createdAt' | 'updatedAt'>;

  function storeEntity(entity: EntityInput): { entity: AddonEntity; status: 'created' | 'updated' } {
    const requiredFields: (keyof EntityInput)[] = ['serviceId', 'name', 'type'];
    for (const field of requiredFields) {
      if (!entity[field]) {
        throw new Error(`Invalid entity for upsert: missing or empty required field "${String(field)}"`);
      }
    }
    const now = new Date().toISOString();
    const idx = entities.findIndex(e => e.serviceId === entity.serviceId);
    const isUpdate = idx >= 0;
    const createdAt = isUpdate ? entities[idx].createdAt : now;
    const full: AddonEntity = { ...entity, createdAt, updatedAt: now } as AddonEntity;
    if (isUpdate) {
      entities[idx] = full;
    } else {
      entities.push(full);
    }
    return { entity: structuredClone(full), status: isUpdate ? 'updated' : 'created' };
  }

  // The fields Shoehorn compares to tell an unchanged entity from a changed one. An empty value
  // and a missing one are the same to it.
  function comparable(e: EntityInput): string {
    return JSON.stringify([
      e.name, e.type, e.tier || '', e.lifecycle || '', e.description || '', e.owner || '',
      e.tags ?? [], (e.links ?? []).map(l => [l.name, l.url, l.icon || '']),
    ]);
  }

  function checkStateKey(key: unknown): void {
    if (typeof key !== 'string') throw new Error('ctx.state: the key has to be a string');
    if (key === '') throw new Error('ctx.state: a key is required');
    if ([...key].length > MAX_STATE_KEY_LENGTH) {
      throw new Error(`ctx.state: a key has at most ${MAX_STATE_KEY_LENGTH} characters`);
    }
  }

  const ctx: AddonContext = {
    log: {
      info: logFn('info'),
      warn: logFn('warn'),
      error: logFn('error'),
      debug: logFn('debug'),
    },

    config: {
      get: (k: string) => config[k] ?? '',
    },

    /**
     * Mock implementation of {@link AddonContext['http']['request']}.
     *
     * Every invocation is appended to {@link httpRequests} before any
     * matcher is evaluated, so requests are always captured even when an
     * error is thrown.
     *
     * If a previously registered error matcher (via {@link mockHttpError}
     * or similar helper) matches the given HTTP method and URL, this
     * method will throw the configured error instead of returning a
     * response.
     *
     * @throws {*} When an HTTP error matcher matches the request.
     */
    http: {
      request: <T = unknown>(method: string, url: string, opts?: HttpRequestOptions): HttpResponse<T> => {
        httpRequests.push({ method, url, options: opts });
        // Check error matchers first
        for (const entry of httpErrorMatchers) {
          if (entry.matcher(method, url)) {
            throw entry.error;
          }
        }
        for (const entry of httpMatchers) {
          if (entry.matcher(method, url)) {
            return structuredClone(entry.response) as HttpResponse<T>;
          }
        }
        return { status: 200, body: {} as T, headers: {} };
      },
    },

    entities: {
      get: (id: string) => {
        entityOps.push({ op: 'get', args: id });
        const found = entities.find(e => e.serviceId === id);
        if (!found) throw new Error(`Entity not found: ${id}`);
        return { entity: structuredClone(found) };
      },
      list: (filter?: EntityListFilter) => {
        entityOps.push({ op: 'list', args: filter });
        let result: AddonEntity[] = entities;
        if (filter?.type) result = result.filter(e => e.type === filter.type);
        if (filter?.lifecycle) result = result.filter(e => e.lifecycle === filter.lifecycle);
        if (filter?.owner) result = result.filter(e => e.owner === filter.owner);
        const total = result.length;
        const offset = filter?.offset ?? 0;
        const limit = filter?.limit ?? 50;
        result = result.slice(offset, offset + limit);
        return { entities: structuredClone(result), total };
      },
      upsert: (entity: Omit<AddonEntity, 'createdAt' | 'updatedAt'>) => {
        entityOps.push({ op: 'upsert', args: entity });
        return storeEntity(entity);
      },
      upsertMany: (batch: EntityInput[]): EntityBatchResult => {
        entityOps.push({ op: 'upsertMany', args: batch });
        if (!Array.isArray(batch)) throw new Error('upsertMany takes an array of entities');
        if (batch.length > MAX_ENTITY_BATCH) {
          throw new Error(`upsertMany takes at most ${MAX_ENTITY_BATCH} entities, and got ${batch.length}`);
        }
        const result: EntityBatchResult = { created: 0, updated: 0, unchanged: 0, failed: [] };
        const seen = new Set<string>();
        batch.forEach((entity, index) => {
          const serviceId = entity?.serviceId ?? '';
          try {
            if (serviceId && seen.has(serviceId)) {
              throw new Error('an earlier entity in this call has the same serviceId');
            }
            const stored = entities.find(e => e.serviceId === serviceId);
            if (stored && entity.name && entity.type && comparable(stored) === comparable(entity)) {
              result.unchanged += 1;
            } else {
              result[storeEntity(entity ?? ({} as EntityInput)).status] += 1;
            }
            seen.add(serviceId);
          } catch (e) {
            result.failed.push({ index, serviceId, error: (e as Error).message });
          }
        });
        return result;
      },
      delete: (id: string) => {
        entityOps.push({ op: 'delete', args: id });
        const idx = entities.findIndex(e => e.serviceId === id);
        if (idx < 0) throw new Error(`Entity not found: ${id}`);
        entities.splice(idx, 1);
        return { status: 'deleted' };
      },
    },

    state: {
      get: <T = unknown>(key: string): T | null => {
        checkStateKey(key);
        stateOps.push({ op: 'get', key });
        const stored = stateStore.get(key);
        return stored === undefined ? null : (JSON.parse(stored) as T);
      },
      set: (key: string, value: unknown): void => {
        checkStateKey(key);
        const json = JSON.stringify(value) as string | undefined;
        if (json === undefined) throw new Error(`ctx.state: the value of "${key}" can't be stored as JSON`);
        const bytes = new TextEncoder().encode(json).length;
        if (bytes > MAX_STATE_VALUE_BYTES) {
          throw new Error(`ctx.state: the value of "${key}" is ${bytes} bytes as JSON, and ${MAX_STATE_VALUE_BYTES} is the most`);
        }
        if (!stateStore.has(key) && stateStore.size >= MAX_STATE_KEYS) {
          throw new Error(`ctx.state: "${key}" would be one key too many, and ${MAX_STATE_KEYS} is the most`);
        }
        stateOps.push({ op: 'set', key, value });
        stateStore.set(key, json);
      },
      delete: (key: string): void => {
        checkStateKey(key);
        stateOps.push({ op: 'delete', key });
        stateStore.delete(key);
      },
    },

    secrets: {
      get: (key: string) => secrets[key] ?? '',
      list: () => Object.keys(secrets),
    },

    addon: addonMeta,

    // -- Optional adapter mocks (gated by `adapters` option) --

    ...(enabledAdapters.has('cache') ? { cache: {
      get: <T = unknown>(key: string): T | null => {
        cacheOps.push({ op: 'get', key });
        return cacheStore.has(key) ? (cacheStore.get(key) as T) : null;
      },
      set: (key: string, value: unknown, ttlSeconds?: number): void => {
        const entry: CapturedCacheOp = { op: 'set', key, value };
        if (ttlSeconds !== undefined) entry.ttl = ttlSeconds;
        cacheOps.push(entry);
        cacheStore.set(key, value);
      },
      delete: (key: string): void => {
        cacheOps.push({ op: 'delete', key });
        cacheStore.delete(key);
      },
      has: (key: string): boolean => {
        cacheOps.push({ op: 'has', key });
        return cacheStore.has(key);
      },
    } } : {}),

    ...(enabledAdapters.has('events') ? { events: {
      publish: (topic: string, payload: unknown, key?: string): void => {
        const entry: CapturedEventOp = { op: 'publish', topic, payload };
        if (key !== undefined) entry.key = key;
        eventOps.push(entry);
      },
      subscribe: (topic: string, _handler: EventHandler): void => {
        eventOps.push({ op: 'subscribe', topic });
      },
    } } : {}),

    ...(enabledAdapters.has('db') ? { db: {
      query: (sql: string, params?: unknown[]): DbQueryResult => {
        const entry: CapturedDbOp = { sql };
        if (params !== undefined) entry.params = params;
        dbOps.push(entry);
        for (const m of dbMatchers) {
          if (m.matcher(sql)) {
            return m.result;
          }
        }
        return { rows: [], rowCount: 0 };
      },
    } } : {}),

    ...(enabledAdapters.has('search') ? { search: {
      search: (index: string, query: string, searchOptions?: SearchOptions): SearchResult => {
        const entry: CapturedSearchOp = { index, query };
        if (searchOptions !== undefined) entry.options = searchOptions;
        searchOps.push(entry);
        for (const m of searchMatchers) {
          if (m.matcher(index, query)) {
            return m.result;
          }
        }
        return { hits: [], totalHits: 0, query };
      },
    } } : {}),

    ...(enabledAdapters.has('kv') ? { kv: {
      get: <T = unknown>(key: string): T | null => {
        kvOps.push({ op: 'get', key });
        return kvStore.has(key) ? (kvStore.get(key) as T) : null;
      },
      set: (key: string, value: unknown): void => {
        kvOps.push({ op: 'set', key, value });
        kvStore.set(key, value);
      },
      delete: (key: string): void => {
        kvOps.push({ op: 'delete', key });
        kvStore.delete(key);
      },
      list: (prefix?: string): string[] => {
        const entry: CapturedKvOp = { op: 'list' };
        if (prefix !== undefined) entry.prefix = prefix;
        kvOps.push(entry);
        const keys = Array.from(kvStore.keys());
        return prefix ? keys.filter(k => k.startsWith(prefix)) : keys;
      },
      has: (key: string): boolean => {
        kvOps.push({ op: 'has', key });
        return kvStore.has(key);
      },
    } } : {}),

    ...(enabledAdapters.has('notifications') ? { notifications: {
      send: (userId: string, title: string, body: string, notifOptions?: NotificationOptions): void => {
        const entry: CapturedNotificationOp = { op: 'send', userId, title, body };
        if (notifOptions !== undefined) entry.options = notifOptions;
        notificationOps.push(entry);
      },
      broadcast: (title: string, body: string, notifOptions?: NotificationOptions): void => {
        const entry: CapturedNotificationOp = { op: 'broadcast', title, body };
        if (notifOptions !== undefined) entry.options = notifOptions;
        notificationOps.push(entry);
      },
    } } : {}),
  };

  return {
    ctx,
    logs,
    httpRequests,
    entityOps,
    stateOps,
    cacheOps,
    eventOps,
    dbOps,
    searchOps,
    kvOps,
    notificationOps,
    mockHttpResponse(
      matcher: (method: string, url: string) => boolean,
      response: HttpResponse,
    ): void {
      httpMatchers.push({ matcher, response });
    },
    mockHttpError(
      matcher: (method: string, url: string) => boolean,
      error: Error,
    ): void {
      httpErrorMatchers.push({ matcher, error });
    },
    mockDbResult(
      matcher: (sql: string) => boolean,
      result: DbQueryResult,
    ): void {
      dbMatchers.push({ matcher, result });
    },
    mockSearchResult(
      matcher: (index: string, query: string) => boolean,
      result: SearchResult,
    ): void {
      searchMatchers.push({ matcher, result });
    },
    reset(): void {
      logs.length = 0;
      httpRequests.length = 0;
      entityOps.length = 0;
      stateOps.length = 0;
      cacheOps.length = 0;
      eventOps.length = 0;
      dbOps.length = 0;
      searchOps.length = 0;
      kvOps.length = 0;
      notificationOps.length = 0;
    },
    /** Clear everything: captures, matchers, and all stores. */
    resetAll(): void {
      logs.length = 0;
      httpRequests.length = 0;
      entityOps.length = 0;
      stateOps.length = 0;
      cacheOps.length = 0;
      eventOps.length = 0;
      dbOps.length = 0;
      searchOps.length = 0;
      kvOps.length = 0;
      notificationOps.length = 0;
      httpMatchers.length = 0;
      httpErrorMatchers.length = 0;
      dbMatchers.length = 0;
      searchMatchers.length = 0;
      entities.length = 0;
      config = {};
      secrets = {};
      stateStore.clear();
      cacheStore.clear();
      kvStore.clear();
    },
  };
}

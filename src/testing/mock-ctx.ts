/**
 * Testing utilities for Shoehorn addons.
 *
 * Provides a mock {@link AddonContext} object that captures all operations
 * (logging, HTTP requests, entity CRUD) for assertion in unit tests.
 * Use this to test addon backend logic without publishing or running in the VM.
 *
 * @example
 * ```ts
 * import { createMockCtx } from '@anthropic/shoehorn-sdk/testing';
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
  EntityListFilter,
  HttpRequestOptions,
  HttpResponse,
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
 */
export interface CapturedEntityOp {
  /** The type of entity operation performed. */
  op: 'get' | 'list' | 'upsert' | 'delete';
  /** The arguments passed to the operation (shape depends on {@link op}). */
  args: unknown;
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
   * These are used by `ctx.entities.get()`, `list()`, `upsert()`, and `delete()`.
   * The array is mutated in place by upsert/delete operations.
   */
  entities?: AddonEntity[];
}

// ---------------------------------------------------------------------------
// Result
// ---------------------------------------------------------------------------

/**
 * The return value of {@link createMockCtx}.
 *
 * Contains the mock {@link AddonContext} along with captured operation arrays
 * and helpers for registering mock HTTP responses/errors and resetting state.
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
   * Clear all captured {@link logs}, {@link httpRequests}, and {@link entityOps}.
   *
   * This does **not** remove registered HTTP response/error matchers, nor does
   * it reset the entity store or config/secrets. Useful for isolating
   * assertions between sequential calls in a single test.
   */
  reset(): void;
  /** Clear everything: captures, HTTP matchers, and entity store. */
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
  const config = options?.config ?? {};
  const secrets = options?.secrets ?? {};
  const entities = options?.entities ?? [];
  const addonMeta = {
    id: options?.addon?.id ?? 'test-addon',
    version: options?.addon?.version ?? '0.0.1',
    tier: options?.addon?.tier ?? 'scripted',
  };

  const logs: CapturedLog[] = [];
  const httpRequests: CapturedHttpRequest[] = [];
  const entityOps: CapturedEntityOp[] = [];
  const httpMatchers: Array<{
    matcher: (method: string, url: string) => boolean;
    response: HttpResponse;
  }> = [];
  const httpErrorMatchers: Array<{
    matcher: (method: string, url: string) => boolean;
    error: Error;
  }> = [];

  function logFn(level: CapturedLog['level']) {
    return (m: string, fields?: Record<string, unknown>) => {
      const entry: CapturedLog = { level, message: m };
      if (fields !== undefined) entry.fields = fields;
      logs.push(entry);
    };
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
            return entry.response as HttpResponse<T>;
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
        return { entity: found };
      },
      list: (filter?: EntityListFilter) => {
        entityOps.push({ op: 'list', args: filter });
        let result = [...entities];
        if (filter?.type) result = result.filter(e => e.type === filter.type);
        if (filter?.lifecycle) result = result.filter(e => e.lifecycle === filter.lifecycle);
        if (filter?.owner) result = result.filter(e => e.owner === filter.owner);
        const total = result.length;
        const offset = filter?.offset ?? 0;
        const limit = filter?.limit ?? 50;
        result = result.slice(offset, offset + limit);
        return { entities: result, total };
      },
      upsert: (entity: Omit<AddonEntity, 'createdAt' | 'updatedAt'>) => {
        entityOps.push({ op: 'upsert', args: entity });
        const now = new Date().toISOString();
        const idx = entities.findIndex(e => e.serviceId === entity.serviceId);
        const createdAt = idx >= 0 ? entities[idx].createdAt : now;
        const full: AddonEntity = { ...entity, createdAt, updatedAt: now } as AddonEntity;
        if (idx >= 0) {
          entities[idx] = full;
        } else {
          entities.push(full);
        }
        return { entity: full, status: 'ok' };
      },
      delete: (id: string) => {
        entityOps.push({ op: 'delete', args: id });
        const idx = entities.findIndex(e => e.serviceId === id);
        if (idx >= 0) entities.splice(idx, 1);
        return { status: 'ok' };
      },
    },

    secrets: {
      get: (key: string) => secrets[key] ?? '',
      list: () => Object.keys(secrets),
    },

    addon: addonMeta,
  };

  return {
    ctx,
    logs,
    httpRequests,
    entityOps,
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
    /** Clear captured logs, HTTP requests, and entity operations. Does not remove HTTP matchers or entity store data. */
    reset(): void {
      logs.length = 0;
      httpRequests.length = 0;
      entityOps.length = 0;
    },
    /** Clear everything: captures, HTTP matchers, and entity store. */
    resetAll(): void {
      logs.length = 0;
      httpRequests.length = 0;
      entityOps.length = 0;
      httpMatchers.length = 0;
      httpErrorMatchers.length = 0;
      entities.length = 0;
    },
  };
}

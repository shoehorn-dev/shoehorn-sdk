/**
 * Testing utilities for Shoehorn addons.
 *
 * Provides a mock `ctx` object that captures all operations for assertion.
 * Use this to unit test addon backend logic without publishing or running in the VM.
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

export interface CapturedLog {
  level: 'info' | 'warn' | 'error' | 'debug';
  message: string;
}

export interface CapturedHttpRequest {
  method: string;
  url: string;
  options?: HttpRequestOptions;
}

export interface CapturedEntityOp {
  op: 'get' | 'list' | 'upsert' | 'delete';
  args: unknown;
}

// ---------------------------------------------------------------------------
// Options
// ---------------------------------------------------------------------------

export interface MockCtxOptions {
  /** Config key-value pairs returned by ctx.config.get(). */
  config?: Record<string, string>;
  /** Addon metadata overrides. */
  addon?: { id?: string; version?: string; tier?: string };
  /** Secrets available via ctx.secrets.get(). */
  secrets?: Record<string, string>;
  /** Entities returned by ctx.entities.get() / list(). */
  entities?: AddonEntity[];
}

// ---------------------------------------------------------------------------
// Result
// ---------------------------------------------------------------------------

export interface MockCtxResult {
  /** The mock ctx object - assign to globalThis.ctx or pass to your functions. */
  ctx: AddonContext;
  /** All log calls captured in order. */
  logs: CapturedLog[];
  /** All HTTP requests captured in order. */
  httpRequests: CapturedHttpRequest[];
  /** All entity operations captured in order. */
  entityOps: CapturedEntityOp[];
  /**
   * Register a mock HTTP response matcher.
   * When ctx.http.request is called, matchers are checked in order.
   * First match wins. If no matcher matches, returns { status: 200, body: {}, headers: {} }.
   */
  mockHttpResponse(
    matcher: (method: string, url: string) => boolean,
    response: HttpResponse,
  ): void;
}

// ---------------------------------------------------------------------------
// Implementation
// ---------------------------------------------------------------------------

/** Create a mock ctx for testing addon backend logic. */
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

  const ctx: AddonContext = {
    log: {
      info: (m: string) => { logs.push({ level: 'info', message: m }); },
      warn: (m: string) => { logs.push({ level: 'warn', message: m }); },
      error: (m: string) => { logs.push({ level: 'error', message: m }); },
      debug: (m: string) => { logs.push({ level: 'debug', message: m }); },
    },

    config: {
      get: (k: string) => config[k] ?? '',
    },

    http: {
      request: <T = unknown>(method: string, url: string, opts?: HttpRequestOptions): HttpResponse<T> => {
        httpRequests.push({ method, url, options: opts });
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
        const full: AddonEntity = { ...entity, createdAt: now, updatedAt: now } as AddonEntity;
        const idx = entities.findIndex(e => e.serviceId === entity.serviceId);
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
  };
}

/**
 * Backend types for Shoehorn addons running in the QuickJS sandbox.
 *
 * These types describe the `ctx` global available to addon backend code.
 * The QuickJS sandbox is hosted by a Go 1.26.1 process; all host-bridge
 * calls (HTTP, entity CRUD, logging, etc.) are **synchronous** from the
 * addon's perspective because the QuickJS host bridge blocks until the
 * Go side returns.
 *
 * Source of truth: `shoehorn/internal/addons/host_bridge.go` (`injectHostCtx`)
 *
 * @packageDocumentation
 */

// ---------------------------------------------------------------------------
// Entity types
// ---------------------------------------------------------------------------

/**
 * Entity types accepted by the platform.
 *
 * Used to classify catalog entries. The value is stored as-is in the
 * catalog and is case-sensitive.
 *
 * The set is open. Kubernetes-imported entities use the lowercased k8s kind
 * (e.g. `deployment`, `statefulset`), and CRD-derived kinds follow the same
 * pattern. The platform validates the shape (`^[a-z][a-z0-9-]{0,31}$`) but
 * does not restrict the value to a fixed list. Known literals autocomplete;
 * any platform-validated string is also accepted.
 */
export type EntityType =
  | 'service'
  | 'library'
  | 'website'
  | 'api'
  | 'resource'
  | 'team'
  | 'component'
  | 'system'
  | 'deployment'
  | 'statefulset'
  | 'daemonset'
  | 'cronjob'
  | 'ingress'
  | 'pod'
  | (string & {});

/**
 * The entity types an addon can write. Shoehorn refuses any other, `team` included: teams come
 * from the identity provider or the admin pages.
 */
export type WritableEntityType = 'service' | 'library' | 'website' | 'api' | 'resource' | 'component' | 'system';

/**
 * Entity representation exposed to addons (subset of the full `CatalogEntity`
 * on the Go side).
 *
 * Timestamps (`createdAt`, `updatedAt`) are ISO-8601 strings set by the
 * platform and are read-only from the addon's perspective.
 */
export interface AddonEntity {
  /**
   * Unique service identifier, the primary key for CRUD operations. From
   * Shoehorn 0.8.0 an id your addon writes starts with its slug and a colon
   * (`my-addon:item-1`): lowercase letters, digits, hyphens and colons, at most
   * 200 characters.
   */
  serviceId: string;
  /** Human-readable display name. */
  name: string;
  /**
   * Classification of this entity.
   *
   * Entities read from the catalog can hold any {@link EntityType} value. An addon writes one of
   * {@link WritableEntityType}.
   */
  type: EntityType;
  /** Optional service criticality: `"critical" | "high" | "medium" | "low"` (legacy metal aliases platinum/gold/silver/bronze still accepted). */
  tier?: string;
  /** Lifecycle stage (e.g. `"production"`, `"experimental"`, `"deprecated"`). */
  lifecycle?: string;
  /** Free-text description of the entity. */
  description?: string;
  /** Owning team or individual identifier. */
  owner?: string;
  /** Arbitrary tags for discovery and filtering. */
  tags?: string[];
  /** External or internal links associated with this entity. */
  links?: EntityLink[];
  /** ISO-8601 creation timestamp (read-only, set by platform). */
  createdAt: string;
  /** ISO-8601 last-updated timestamp (read-only, set by platform). */
  updatedAt: string;
}

/** An entity as an addon writes it: Shoehorn sets the timestamps. */
export type AddonEntityInput = Omit<AddonEntity, 'type' | 'createdAt' | 'updatedAt'> & {
  /** Classification of this entity. */
  type: WritableEntityType;
};

/**
 * A link attached to an entity.
 *
 * @example
 * ```ts
 * const link: EntityLink = {
 *   name: "Runbook",
 *   url: "https://wiki.example.com/runbook",
 *   icon: "book",
 * };
 * ```
 */
export interface EntityLink {
  /** Display label for the link. */
  name: string;
  /** Fully-qualified URL. */
  url: string;
  /** Optional icon identifier (platform-specific icon set). */
  icon?: string;
}

/**
 * Filter options for listing entities via {@link AddonEntities.list}.
 *
 * All fields are optional. When omitted the platform applies its own defaults.
 *
 * @example
 * ```ts
 * const result = ctx.entities.list({ type: "service", limit: 50 });
 * ```
 */
export interface EntityListFilter {
  /**
   * Filter by entity type.
   *
   * Accepts any {@link EntityType} value, including k8s kinds and CRD-derived types.
   */
  type?: EntityType;
  /** Filter by lifecycle stage (exact match). */
  lifecycle?: string;
  /** Filter by owner identifier (exact match). */
  owner?: string;
  /** Maximum number of entities to return. */
  limit?: number;
  /** Number of entities to skip (for pagination). */
  offset?: number;
}

/**
 * Paginated result returned by {@link AddonEntities.list}.
 */
export interface EntityListResult {
  /** The page of entities matching the filter. */
  entities: AddonEntity[];
  /** Total number of matching entities (ignoring `limit`/`offset`). */
  total: number;
}

// ---------------------------------------------------------------------------
// HTTP types
// ---------------------------------------------------------------------------

/**
 * Options for {@link AddonHttp.request}.
 *
 * @example
 * ```ts
 * const opts: HttpRequestOptions = {
 *   body: JSON.stringify({ key: "value" }),
 *   headers: { "Content-Type": "application/json" },
 *   timeout: 10,
 * };
 * ```
 */
export interface HttpRequestOptions {
  /** Request body as a string. Callers should `JSON.stringify()` objects. */
  body?: string;
  /** HTTP headers to include in the request. */
  headers?: Record<string, string>;
  /**
   * Request timeout in seconds.
   *
   * The Go host enforces a hard ceiling of **30 seconds**; values above 30
   * are clamped silently.
   */
  timeout?: number;
}

/**
 * Response returned by {@link AddonHttp.request}.
 *
 * The `body` is automatically JSON-parsed by the host bridge when the
 * response `Content-Type` is `application/json`; otherwise it is a raw string.
 *
 * @typeParam T - Expected shape of the response body (defaults to `unknown`).
 */
export interface HttpResponse<T = unknown> {
  /** HTTP status code (e.g. `200`, `404`). */
  status: number;
  /** Parsed response body. */
  body: T;
  /**
   * Response headers by lower-cased name, as in `headers["retry-after"]`. Before Shoehorn 0.8.0
   * the names came as `Retry-After`; that spelling still answers, but isn't listed.
   */
  headers: Record<string, string>;
}

// ---------------------------------------------------------------------------
// ctx sub-objects
// ---------------------------------------------------------------------------

/**
 * Structured logger available as `ctx.log`.
 *
 * Backed by the Go 1.26.1 host bridge's `slog`-based logger. Each method
 * accepts an optional `fields` parameter for structured key-value data that
 * is merged into the log entry.
 *
 * @example
 * ```ts
 * ctx.log.info("sync complete", { itemsSynced: 42, source: "github" });
 * ctx.log.error("request failed", { url, status: resp.status });
 * ```
 */
export interface AddonLogger {
  /**
   * Log an informational message.
   * @param message - Human-readable log message.
   * @param fields  - Optional structured key-value pairs attached to the log entry.
   */
  info(message: string, fields?: Record<string, unknown>): void;
  /**
   * Log a warning.
   * @param message - Human-readable log message.
   * @param fields  - Optional structured key-value pairs attached to the log entry.
   */
  warn(message: string, fields?: Record<string, unknown>): void;
  /**
   * Log an error.
   * @param message - Human-readable log message.
   * @param fields  - Optional structured key-value pairs attached to the log entry.
   */
  error(message: string, fields?: Record<string, unknown>): void;
  /**
   * Log a debug-level message. Only emitted when the addon's log level
   * is set to `debug` in the platform configuration.
   * @param message - Human-readable log message.
   * @param fields  - Optional structured key-value pairs attached to the log entry.
   */
  debug(message: string, fields?: Record<string, unknown>): void;
}

/**
 * Configuration access available as `ctx.config`.
 *
 * Values are set per-addon in the Shoehorn platform UI and passed through the
 * host bridge as plain strings.
 */
export interface AddonConfig {
  /**
   * Retrieve a configuration value by key.
   *
   * @param key - Configuration key as declared in the addon manifest.
   * @returns The configuration value, or an empty string (`""`) if not set.
   *
   * @example
   * ```ts
   * const apiUrl = ctx.config.get("api_url");
   * ```
   */
  get(key: string): string;
}

/**
 * HTTP client available as `ctx.http`.
 *
 * Requires `addon.permissions.network` in the manifest. A request, and every
 * redirect it follows, must match one of its patterns with a method listed
 * for it; anything else is rejected by the host bridge.
 *
 * **Important:** All calls are synchronous by design. The QuickJS host bridge
 * blocks the JavaScript thread until the Go HTTP client returns a response
 * (or the timeout expires).
 */
export interface AddonHttp {
  /**
   * Make a synchronous HTTP request.
   *
   * Only URLs and methods in the manifest's `permissions.network` are
   * permitted, redirects included. The call blocks until the Go host completes
   * the request.
   *
   * @typeParam T - Expected shape of the JSON response body.
   * @param method  - HTTP method (e.g. `"GET"`, `"POST"`, `"PUT"`, `"DELETE"`).
   * @param url     - Fully-qualified URL to request.
   * @param options - Optional request body, headers, and timeout.
   * @returns The HTTP response including status, parsed body, and headers.
   * @throws Will throw if the URL or method isn't in the manifest's
   *         `permissions.network`, if a redirect leads somewhere it isn't, or if
   *         the request exceeds the timeout.
   *
   * @example
   * ```ts
   * const resp = ctx.http.request<{ items: string[] }>("GET", "https://api.example.com/items", {
   *   headers: { Authorization: `Bearer ${ctx.secrets.get("api_token")}` },
   *   timeout: 10,
   * });
   * ctx.log.info("fetched items", { count: resp.body.items.length });
   * ```
   */
  request<T = unknown>(method: string, url: string, options?: HttpRequestOptions): HttpResponse<T>;
}

/**
 * Entity CRUD interface available as `ctx.entities`.
 *
 * Requires the `entities` permission scope to be declared in the addon manifest.
 */
export interface AddonEntities {
  /**
   * Retrieve a single entity by its service ID.
   *
   * @param id - The unique `serviceId` of the entity.
   * @returns The entity, or `null` when there is none with that id. Before Shoehorn 0.8.0 a
   *          missing entity came back as `undefined`, so test it with `if (!entity)`.
   *
   * @example
   * ```ts
   * const { entity } = ctx.entities.get("payments-service");
   * if (entity) ctx.log.info("found entity", { name: entity.name, type: entity.type });
   * ```
   */
  get(id: string): { entity: AddonEntity | null };

  /**
   * List entities with optional filters and pagination.
   *
   * @param filter - Optional filter criteria (type, lifecycle, owner, pagination).
   * @returns A paginated {@link EntityListResult} with matching entities and total count.
   *
   * @example
   * ```ts
   * const { entities, total } = ctx.entities.list({ type: "service", limit: 20 });
   * ctx.log.info(`found ${total} services`);
   * ```
   */
  list(filter?: EntityListFilter): EntityListResult;

  /**
   * Create a new entity or update an existing one (matched by `serviceId`).
   *
   * Timestamp fields (`createdAt`, `updatedAt`) are managed by the platform
   * and must not be provided.
   *
   * @param entity - Entity data without platform-managed timestamps.
   * @returns The stored entity and what became of it. `unchanged` means it already had these
   *          values and nothing was written. Before Shoehorn 0.8.0 the status was always `"ok"`.
   *
   * @example
   * ```ts
   * const { entity, status } = ctx.entities.upsert({
   *   serviceId: "my-addon:payments",
   *   name: "Payments Service",
   *   type: "service",
   *   owner: "platform-team",
   * });
   * ctx.log.info(`entity ${status}`, { serviceId: entity.serviceId });
   * ```
   */
  upsert(entity: AddonEntityInput): { entity: AddonEntity; status: 'created' | 'updated' | 'unchanged' };

  /**
   * Create or update up to 100 entities in one call (Shoehorn 0.8.0 and later).
   *
   * An entity that can't be written doesn't stop the others: it's listed in `failed` with its
   * place in the array and the reason. Entities that already have these values are left alone.
   *
   * @param entities - At most 100 entities, each `serviceId` once.
   * @throws When nothing could be written, for example without `entities:write` or with more than 100.
   *
   * @example
   * ```ts
   * const { created, updated, failed } = ctx.entities.upsertMany(batch);
   * for (const f of failed) ctx.log.warn("entity refused", { id: f.serviceId, reason: f.error });
   * ```
   */
  upsertMany(entities: AddonEntityInput[]): EntityBatchResult;

  /**
   * Delete an entity by its service ID.
   *
   * @param id - The unique `serviceId` of the entity to delete.
   * @returns The status `"deleted"`. Before Shoehorn 0.8.0 it was `"ok"`.
   * @throws Will throw if the entity does not exist.
   *
   * @example
   * ```ts
   * const { status } = ctx.entities.delete("legacy-service");
   * ctx.log.info("entity removed", { status });
   * ```
   */
  delete(id: string): { status: 'deleted' };
}

/**
 * Secret storage available as `ctx.secrets`.
 *
 * Secrets are configured in the platform UI and injected read-only into the
 * addon sandbox. Addons cannot create or modify secrets at runtime.
 */
export interface AddonSecrets {
  /**
   * Retrieve a secret value by key.
   *
   * Declare the key in the manifest's `addon.config` with `"type": "secret"`. From Shoehorn 0.8.0,
   * reading a key the manifest doesn't declare puts a warning in the addon's log.
   *
   * @param key - The secret key as declared in the manifest.
   * @returns The secret value, or an empty string (`""`) if it isn't set.
   * @throws Without the `secrets:read` scope, and for a key that is empty, is longer than 128
   *         characters or holds a slash, `..` or a control character.
   *
   * @example
   * ```ts
   * const token = ctx.secrets.get("github_token");
   * ```
   */
  get(key: string): string;

  /**
   * List the names of all available secrets (values are not returned).
   *
   * Useful for diagnostics or conditional logic based on which secrets have
   * been configured.
   *
   * @returns An array of secret key names.
   *
   * @example
   * ```ts
   * const keys = ctx.secrets.list();
   * ctx.log.debug("available secrets", { keys });
   * ```
   */
  list(): string[];
}

/**
 * Addon metadata available as `ctx.addon`.
 *
 * Provides read-only information about the currently executing addon.
 */
export interface AddonMetadata {
  /** Unique addon identifier (matches the manifest `id` field). */
  id: string;
  /** `metadata.version` from the manifest. Empty before Shoehorn 0.8.0. */
  version: string;
  /** `addon.tier` from the manifest, as in `"scripted"`. Empty before Shoehorn 0.8.0. */
  tier: string;
}

// ---------------------------------------------------------------------------
// Batch and state types
// ---------------------------------------------------------------------------

/**
 * What {@link AddonEntities.upsertMany} did with a batch.
 */
export interface EntityBatchResult {
  /** Entities that are new. */
  created: number;
  /** Entities with at least one changed value. */
  updated: number;
  /** Entities that already had these values. */
  unchanged: number;
  /** Entities that weren't written, in the order you passed them. */
  failed: EntityBatchFailure[];
}

/** One entity {@link AddonEntities.upsertMany} didn't write. */
export interface EntityBatchFailure {
  /** Its place in the array you passed, from 0. */
  index: number;
  /** Its `serviceId`, or an empty string when it had none. */
  serviceId: string;
  /** Why it wasn't written. */
  error: string;
}

/**
 * What the addon remembers between runs, such as how far a sync got (Shoehorn 0.8.0 and later).
 *
 * Needs no permission. Holds up to 100 keys of up to 128 characters, each with up to 64 KB of
 * JSON. The values survive a new version, a config change and a restart, and are deleted when
 * the addon is uninstalled. They aren't encrypted, so keep credentials in secrets.
 *
 * @example
 * ```ts
 * const page = ctx.state.get<number>("next-page") ?? 0;
 * // ... sync one page ...
 * ctx.state.set("next-page", page + 1);
 * ```
 */
export interface AddonState {
  /** The stored value, or `null` when the key isn't set. */
  get<T = unknown>(key: string): T | null;
  /**
   * Store a JSON value under a key.
   * @throws When the value isn't JSON or is over 64 KB, or for a new key when there are 100 already.
   */
  set(key: string, value: unknown): void;
  /** Remove a key. Does nothing when it isn't set. */
  delete(key: string): void;
}

// ---------------------------------------------------------------------------
// The ctx global
// ---------------------------------------------------------------------------

/**
 * The global `ctx` object injected by the Shoehorn runtime into every addon
 * QuickJS VM.
 *
 * This is the primary interface between addon JavaScript code and the host
 * Go 1.26.1 process. All method calls on sub-objects are synchronous
 * host-bridge invocations.
 *
 * @example
 * ```ts
 * // Available as a global — no import needed in addon code.
 * ctx.log.info("addon started", { version: ctx.addon.version });
 * const token = ctx.secrets.get("api_token");
 * const resp = ctx.http.request("GET", "https://api.example.com/data", {
 *   headers: { Authorization: `Bearer ${token}` },
 * });
 * ```
 */
export interface AddonContext {
  /** Structured logger backed by the Go host's `slog` logger. */
  log: AddonLogger;
  /** Key-value configuration access. */
  config: AddonConfig;
  /** Synchronous HTTP client, limited to the manifest's `permissions.network`. */
  http: AddonHttp;
  /** Entity CRUD operations (requires `entities` permission scope). */
  entities: AddonEntities;
  /** Read-only secret storage. */
  secrets: AddonSecrets;
  /** What the addon remembers between runs. */
  state: AddonState;
  /** Metadata about the currently executing addon. */
  addon: AddonMetadata;
}

// ---------------------------------------------------------------------------
// Route handler types
// ---------------------------------------------------------------------------

/**
 * Incoming request passed to addon route handlers.
 *
 * The Shoehorn platform deserializes the inbound HTTP request and provides
 * this simplified view to the addon's handler function.
 */
export interface RouteRequest {
  /** HTTP method (e.g. `"GET"`, `"POST"`). */
  method: string;
  /** Request path relative to the addon's route mount point. */
  path: string;
  /**
   * Parsed query-string parameters, empty without any. Before Shoehorn 0.8.0 it was missing then.
   */
  query: Record<string, string>;
  /**
   * Request headers, keys lower-cased. From Shoehorn 0.8.0 only `accept`,
   * `accept-language`, `content-type`, `user-agent`, `x-request-id` and
   * `x-addon-*` reach the addon.
   */
  headers: Record<string, string>;
  /** Raw request body, if present. */
  body?: string;
}

/**
 * Response object returned by addon route handlers.
 *
 * The platform serializes this into an HTTP response sent back to the caller.
 *
 * @example
 * ```ts
 * function handler(req: RouteRequest): RouteResponse {
 *   return {
 *     status: 200,
 *     headers: { "X-Addon-Page": "2" },
 *     body: { ok: true },
 *   };
 * }
 * ```
 */
export interface RouteResponse {
  /** HTTP status code to return. */
  status: number;
  /**
   * Optional response headers. From Shoehorn 0.8.0 only `Retry-After`,
   * `Content-Language` and `X-Addon-*` names are kept (up to 20), and the
   * answer is always JSON with `Cache-Control: no-store`.
   */
  headers?: Record<string, string>;
  /** Response body. Objects are JSON-serialized by the platform automatically. */
  body: unknown;
}

/**
 * Result returned by addon sync functions (scheduled or manually triggered).
 *
 * From Shoehorn 0.8.0 every sync is kept with its outcome. It has failed when the
 * function throws, runs out of time, or returns `success: false`. Five scheduled
 * syncs in a row that throw or run out of time switch the addon off; a returned
 * `success: false` never does, so return it when the other system is down.
 *
 * @example
 * ```ts
 * function sync(): SyncResult {
 *   // ... perform sync logic ...
 *   return { success: true, message: "synced 42 items", itemsSynced: 42 };
 * }
 * ```
 */
export interface SyncResult {
  /** Whether the sync completed without fatal errors. `false` marks the run as failed. */
  success: boolean;
  /** Summary of the outcome. On a failed sync it's shown as the addon's last error. */
  message?: string;
  /** Number of items successfully synced (for observability). */
  itemsSynced?: number;
  /** Non-fatal errors met during the sync. They don't make the run a failed one. */
  errors?: string[];
}

// ---------------------------------------------------------------------------
// Ambient declarations
// ---------------------------------------------------------------------------

declare global {
  /**
   * The Shoehorn addon context, injected into the global scope by the
   * QuickJS runtime. Available in all addon backend code without an import.
   *
   * @see {@link AddonContext}
   */
  const ctx: AddonContext;

  /**
   * Base64 of a string's UTF-8 bytes. A browser's `btoa` encodes Latin-1 and refuses other
   * characters, so the two differ as soon as the text isn't ASCII.
   */
  function btoa(s: string): string;

  /**
   * The text in a Base64 string, the inverse of {@link btoa}. Needs Shoehorn 0.8.0.
   *
   * @throws When `s` isn't Base64, or the bytes in it aren't UTF-8 text.
   */
  function atob(s: string): string;

  /**
   * Run `handler` after `ms` milliseconds. Timers run only while your handler does: await them, or
   * they are dropped when it finishes.
   */
  function setTimeout(handler: (...args: any[]) => void, ms?: number, ...args: any[]): number;
  /** Run `handler` every `ms` milliseconds while your handler runs. */
  function setInterval(handler: (...args: any[]) => void, ms?: number, ...args: any[]): number;
  /** Cancel a timer from {@link setTimeout}. */
  function clearTimeout(id: number | undefined): void;
  /** Cancel a timer from {@link setInterval}. */
  function clearInterval(id: number | undefined): void;

  interface Console {
    /** Writes a line to the addon's log at `info`. The sandbox has no other console method. */
    log(...data: any[]): void;
  }
  var console: Console;
}

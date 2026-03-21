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
 * Valid entity types accepted by the platform.
 *
 * Used to classify catalog entries. The value is stored as-is in the
 * catalog and is case-sensitive.
 */
export type EntityType =
  | 'service'
  | 'library'
  | 'website'
  | 'api'
  | 'resource'
  | 'team'
  | 'component'
  | 'system';

/**
 * Entity representation exposed to addons (subset of the full `CatalogEntity`
 * on the Go side).
 *
 * Timestamps (`createdAt`, `updatedAt`) are ISO-8601 strings set by the
 * platform and are read-only from the addon's perspective.
 */
export interface AddonEntity {
  /** Unique service identifier. Used as the primary key for CRUD operations. */
  serviceId: string;
  /** Human-readable display name. */
  name: string;
  /**
   * Classification of this entity.
   *
   * Restricted to the {@link EntityType} union — arbitrary strings are rejected
   * by the platform.
   */
  type: EntityType;
  /** Optional criticality tier (e.g. `"tier_1"`, `"tier_2"`). */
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
   * Accepts an {@link EntityType} value (not an arbitrary string).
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
  /** Response headers (keys are lower-cased by the Go host). */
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
 * Requires `network_access` to be declared in the addon manifest; requests to
 * URLs not matching the manifest allowlist are rejected by the host bridge.
 *
 * **Important:** All calls are synchronous by design. The QuickJS host bridge
 * blocks the JavaScript thread until the Go HTTP client returns a response
 * (or the timeout expires).
 */
export interface AddonHttp {
  /**
   * Make a synchronous HTTP request.
   *
   * Only URLs matching the `network_access` allowlist in the addon manifest
   * are permitted. The call blocks until the Go host completes the request.
   *
   * @typeParam T - Expected shape of the JSON response body.
   * @param method  - HTTP method (e.g. `"GET"`, `"POST"`, `"PUT"`, `"DELETE"`).
   * @param url     - Fully-qualified URL to request.
   * @param options - Optional request body, headers, and timeout.
   * @returns The HTTP response including status, parsed body, and headers.
   * @throws Will throw if the URL is not in the manifest's `network_access` list
   *         or if the request exceeds the timeout.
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
   * @returns An object wrapping the matched {@link AddonEntity}.
   * @throws Will throw if the entity does not exist.
   *
   * @example
   * ```ts
   * const { entity } = ctx.entities.get("payments-service");
   * ctx.log.info("found entity", { name: entity.name, type: entity.type });
   * ```
   */
  get(id: string): { entity: AddonEntity };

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
   * @returns The persisted entity and a status string (`"created"` or `"updated"`).
   *
   * @example
   * ```ts
   * const { entity, status } = ctx.entities.upsert({
   *   serviceId: "payments-service",
   *   name: "Payments Service",
   *   type: "service",
   *   owner: "platform-team",
   * });
   * ctx.log.info(`entity ${status}`, { serviceId: entity.serviceId });
   * ```
   */
  upsert(entity: Omit<AddonEntity, 'createdAt' | 'updatedAt'>): { entity: AddonEntity; status: string };

  /**
   * Delete an entity by its service ID.
   *
   * @param id - The unique `serviceId` of the entity to delete.
   * @returns An object with a status string (e.g. `"deleted"`).
   * @throws Will throw if the entity does not exist.
   *
   * @example
   * ```ts
   * const { status } = ctx.entities.delete("legacy-service");
   * ctx.log.info("entity removed", { status });
   * ```
   */
  delete(id: string): { status: string };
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
   * @param key - The secret key as configured in the platform.
   * @returns The secret value, or an empty string (`""`) if not found.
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
  /** Semver version of the addon as declared in the manifest. */
  version: string;
  /** Platform tier the addon is running under (e.g. `"free"`, `"pro"`). */
  tier: string;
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
  /** Synchronous HTTP client (subject to manifest `network_access` allowlist). */
  http: AddonHttp;
  /** Entity CRUD operations (requires `entities` permission scope). */
  entities: AddonEntities;
  /** Read-only secret storage. */
  secrets: AddonSecrets;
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
  /** Parsed query-string parameters. */
  query: Record<string, string>;
  /** Request headers (keys are lower-cased). */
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
 *     headers: { "Content-Type": "application/json" },
 *     body: { ok: true },
 *   };
 * }
 * ```
 */
export interface RouteResponse {
  /** HTTP status code to return. */
  status: number;
  /** Optional response headers. */
  headers?: Record<string, string>;
  /** Response body. Objects are JSON-serialized by the platform automatically. */
  body: unknown;
}

/**
 * Result returned by addon sync functions (scheduled or manually triggered).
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
  /** Whether the sync completed without fatal errors. */
  success: boolean;
  /** Optional human-readable summary of the sync outcome. */
  message?: string;
  /** Number of items successfully synced (for observability). */
  itemsSynced?: number;
  /** List of non-fatal error messages encountered during the sync. */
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
   * Base64-encode a string.
   *
   * Provided by the Shoehorn runtime polyfill (not part of standard QuickJS).
   *
   * @param s - The string to encode.
   * @returns The Base64-encoded representation.
   */
  function btoa(s: string): string;
}

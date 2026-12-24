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
   * Entities read from the catalog can hold any {@link EntityType} value.
   * An addon writes `service`, `library`, `website`, `api`, `resource`,
   * `component` or `system`; from Shoehorn 0.8.0 `team` is refused, as teams
   * come from the identity provider or the admin pages.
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
  upsert(entity: Omit<AddonEntity, 'createdAt' | 'updatedAt'>): { entity: AddonEntity; status: 'created' | 'updated' };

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
  upsertMany(entities: Omit<AddonEntity, 'createdAt' | 'updatedAt'>[]): EntityBatchResult;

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
// Cache types
// ---------------------------------------------------------------------------

/**
 * Ephemeral key-value cache available as `ctx.cache`.
 *
 * Backed by Valkey/Redis on the Go host. Keys are automatically namespaced
 * by addon ID — addons cannot read or write other addons' cache entries.
 *
 * Requires the `cache` permission scope (`cache:read`, `cache:write`) to be
 * declared in the addon manifest.
 *
 * @example
 * ```ts
 * // Cache an API response for 5 minutes
 * const cached = ctx.cache.get<MyData>("api-result");
 * if (!cached) {
 *   const resp = ctx.http.request<MyData>("GET", "https://api.example.com/data");
 *   ctx.cache.set("api-result", resp.body, 300);
 * }
 * ```
 */
export interface AddonCache {
  /**
   * Retrieve a cached value by key.
   *
   * @typeParam T - Expected shape of the cached value.
   * @param key - Cache key.
   * @returns The cached value, or `null` if the key does not exist or has expired.
   */
  get<T = unknown>(key: string): T | null;

  /**
   * Store a value in the cache.
   *
   * @param key - Cache key.
   * @param value - Value to cache (must be JSON-serializable).
   * @param ttlSeconds - Time-to-live in seconds. If omitted, the platform
   *   default TTL applies (typically 1 hour).
   */
  set(key: string, value: unknown, ttlSeconds?: number): void;

  /**
   * Remove a key from the cache.
   *
   * @param key - Cache key to delete. No-op if the key does not exist.
   */
  delete(key: string): void;

  /**
   * Check whether a key exists in the cache.
   *
   * @param key - Cache key.
   * @returns `true` if the key exists and has not expired.
   */
  has(key: string): boolean;
}

// ---------------------------------------------------------------------------
// Event types
// ---------------------------------------------------------------------------

/**
 * An event received from or published to the platform event bus.
 */
export interface AddonEvent {
  /** Topic the event was published to. */
  topic: string;
  /** Optional partition key for ordered delivery. */
  key?: string;
  /** Event payload (JSON-serializable). */
  payload: unknown;
  /** ISO-8601 timestamp when the event was produced. */
  timestamp: string;
}

/**
 * Handler function invoked when an event is received on a subscribed topic.
 *
 * Registered via {@link AddonEvents.subscribe}. The Go host invokes registered
 * handlers during sync runs or route handling when events are pending.
 */
export type EventHandler = (event: AddonEvent) => void;

/**
 * Platform event bus available as `ctx.events`.
 *
 * Backed by Redpanda/Kafka on the Go host. Addons can publish events for
 * other services to consume and subscribe to topics to react to platform
 * events (e.g. entity changes, deployments).
 *
 * Requires the `events` permission scope (`events:publish`, `events:subscribe`)
 * to be declared in the addon manifest.
 *
 * @example
 * ```ts
 * // Publish a deployment event
 * ctx.events.publish("deployments", { service: "api", version: "1.2.3" });
 *
 * // Subscribe to entity change events
 * ctx.events.subscribe("entity.updated", (event) => {
 *   ctx.log.info("entity changed", { payload: event.payload });
 * });
 * ```
 */
export interface AddonEvents {
  /**
   * Publish an event to a topic.
   *
   * @param topic - Topic name.
   * @param payload - Event payload (must be JSON-serializable).
   * @param key - Optional partition key for ordered delivery within a key.
   */
  publish(topic: string, payload: unknown, key?: string): void;

  /**
   * Subscribe to events on a topic.
   *
   * In the synchronous QuickJS sandbox, the Go host buffers events and
   * delivers them to registered handlers during sync runs or route handling.
   *
   * @param topic - Topic name to subscribe to.
   * @param handler - Callback invoked for each event received.
   */
  subscribe(topic: string, handler: EventHandler): void;
}

// ---------------------------------------------------------------------------
// Database types
// ---------------------------------------------------------------------------

/**
 * Result returned by {@link AddonDb.query}.
 */
export interface DbQueryResult {
  /** Array of row objects with column names as keys. */
  rows: Record<string, unknown>[];
  /** Number of rows returned. */
  rowCount: number;
}

/**
 * Read-only database access available as `ctx.db`.
 *
 * Backed by PostgreSQL on the Go host. All queries are tenant-scoped and
 * read-only — the host enforces query timeouts and blocks DDL/DML statements.
 * Use parameterized queries to prevent SQL injection.
 *
 * Requires the `db:read` permission scope to be declared in the addon manifest.
 *
 * @example
 * ```ts
 * const result = ctx.db.query(
 *   "SELECT id, name FROM services WHERE owner = $1 LIMIT $2",
 *   ["platform-team", 10]
 * );
 * ctx.log.info(`found ${result.rowCount} services`);
 * for (const row of result.rows) {
 *   ctx.log.info("service", { id: row.id, name: row.name });
 * }
 * ```
 */
export interface AddonDb {
  /**
   * Execute a read-only SQL query with optional parameterized values.
   *
   * @param sql - SQL query string. Use `$1`, `$2`, etc. for parameter placeholders.
   * @param params - Optional array of parameter values bound to placeholders.
   * @returns A {@link DbQueryResult} containing the matched rows and row count.
   * @throws Will throw if the query is not read-only, times out, or contains
   *   syntax errors.
   */
  query(sql: string, params?: unknown[]): DbQueryResult;
}

// ---------------------------------------------------------------------------
// Search types
// ---------------------------------------------------------------------------

/**
 * A single search hit returned by {@link AddonSearch.search}.
 */
export interface SearchHit {
  /** Unique identifier of the matched document. */
  id: string;
  /** Relevance score (higher is more relevant). */
  score: number;
  /** Document fields included in the search response. */
  fields: Record<string, unknown>;
}

/**
 * Result returned by {@link AddonSearch.search}.
 */
export interface SearchResult {
  /** Array of matching documents ordered by relevance. */
  hits: SearchHit[];
  /** Total number of matching documents (ignoring `limit`/`offset`). */
  totalHits: number;
  /** The original query string. */
  query: string;
}

/**
 * Options for {@link AddonSearch.search}.
 */
export interface SearchOptions {
  /** Maximum number of hits to return. */
  limit?: number;
  /** Number of hits to skip (for pagination). */
  offset?: number;
  /** Filter expression (Meilisearch filter syntax). */
  filter?: string;
  /** Sort expressions (e.g. `["name:asc", "updatedAt:desc"]`). */
  sort?: string[];
}

/**
 * Full-text search available as `ctx.search`.
 *
 * Backed by Meilisearch on the Go host. Searches are scoped to the tenant's
 * indexes. Use this to power search-over-catalog UX in addon widgets.
 *
 * Requires the `search:read` permission scope to be declared in the addon manifest.
 *
 * @example
 * ```ts
 * const result = ctx.search.search("entities", "payment", {
 *   filter: "type = 'service'",
 *   limit: 20,
 * });
 * ctx.log.info(`found ${result.totalHits} matches`);
 * ```
 */
export interface AddonSearch {
  /**
   * Search an index with a query string and optional filters.
   *
   * @param index - Name of the Meilisearch index to search.
   * @param query - Full-text search query.
   * @param options - Optional search parameters (limit, offset, filter, sort).
   * @returns A {@link SearchResult} containing matching hits and total count.
   */
  search(index: string, query: string, options?: SearchOptions): SearchResult;
}

// ---------------------------------------------------------------------------
// Key-value store types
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

/**
 * Persistent key-value store available as `ctx.kv`.
 *
 * Backed by PostgreSQL JSONB on the Go host. Unlike {@link AddonCache}, data
 * in the KV store persists across addon runs with no TTL. Keys are automatically
 * namespaced by addon ID.
 *
 * Use this to store sync cursors, last-run timestamps, per-entity addon data,
 * or any state that must survive across invocations.
 *
 * Requires the `kv` permission scope (`kv:read`, `kv:write`) to be declared
 * in the addon manifest.
 *
 * @example
 * ```ts
 * // Store and retrieve a sync cursor
 * const cursor = ctx.kv.get<string>("sync-cursor") ?? "0";
 * // ... perform sync from cursor ...
 * ctx.kv.set("sync-cursor", newCursor);
 * ```
 */
export interface AddonKv {
  /**
   * Retrieve a stored value by key.
   *
   * @typeParam T - Expected shape of the stored value.
   * @param key - Storage key.
   * @returns The stored value, or `null` if the key does not exist.
   */
  get<T = unknown>(key: string): T | null;

  /**
   * Store a value persistently.
   *
   * @param key - Storage key.
   * @param value - Value to store (must be JSON-serializable).
   */
  set(key: string, value: unknown): void;

  /**
   * Remove a key from the store.
   *
   * @param key - Storage key to delete. No-op if the key does not exist.
   */
  delete(key: string): void;

  /**
   * List stored key names, optionally filtered by prefix.
   *
   * @param prefix - If provided, only keys starting with this prefix are returned.
   * @returns An array of matching key names.
   */
  list(prefix?: string): string[];

  /**
   * Check whether a key exists in the store.
   *
   * @param key - Storage key.
   * @returns `true` if the key exists.
   */
  has(key: string): boolean;
}

// ---------------------------------------------------------------------------
// Notification types
// ---------------------------------------------------------------------------

/** Severity level for platform notifications. */
export type NotificationLevel = 'info' | 'warning' | 'error';

/**
 * Options for {@link AddonNotifications.send} and {@link AddonNotifications.broadcast}.
 */
export interface NotificationOptions {
  /** Notification severity. Defaults to `'info'`. */
  level?: NotificationLevel;
  /** Deep link URL within the platform (opens when the notification is clicked). */
  url?: string;
  /** Associate the notification with a specific entity by its service ID. */
  entityId?: string;
}

/**
 * Platform notification sender available as `ctx.notifications`.
 *
 * Send in-app notifications to specific users or broadcast to all team members.
 * The Go host handles delivery (in-app notification center, email digest, etc.).
 *
 * Requires the `notifications:send` permission scope to be declared in the
 * addon manifest.
 *
 * @example
 * ```ts
 * // Alert a specific user about an SLA breach
 * ctx.notifications.send("user-123", "SLA Breach", "Response time exceeded 500ms", {
 *   level: "warning",
 *   entityId: "payments-service",
 *   url: "/services/payments-service",
 * });
 *
 * // Broadcast a deployment notification to the team
 * ctx.notifications.broadcast("Deployment Complete", "API v2.1.0 is now live");
 * ```
 */
export interface AddonNotifications {
  /**
   * Send a notification to a specific platform user.
   *
   * @param userId - Platform user ID of the recipient.
   * @param title - Notification title (short, one line).
   * @param body - Notification body text.
   * @param options - Optional severity level, deep link, and entity association.
   */
  send(userId: string, title: string, body: string, options?: NotificationOptions): void;

  /**
   * Broadcast a notification to all members of the current team.
   *
   * @param title - Notification title (short, one line).
   * @param body - Notification body text.
   * @param options - Optional severity level, deep link, and entity association.
   */
  broadcast(title: string, body: string, options?: NotificationOptions): void;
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

  // -- Optional adapters (permission-gated, injected by host when declared in manifest) --

  /** Ephemeral key-value cache backed by Valkey/Redis (requires `cache` permission scope). */
  cache?: AddonCache;
  /** Platform event bus backed by Redpanda/Kafka (requires `events` permission scope). */
  events?: AddonEvents;
  /** Read-only PostgreSQL access, tenant-scoped (requires `db:read` permission scope). */
  db?: AddonDb;
  /** Full-text search via Meilisearch (requires `search:read` permission scope). */
  search?: AddonSearch;
  /** Persistent key-value store backed by PostgreSQL JSONB (requires `kv` permission scope). */
  kv?: AddonKv;
  /** Platform notification sender (requires `notifications:send` permission scope). */
  notifications?: AddonNotifications;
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
   * Base64-encode a string.
   *
   * Provided by the Shoehorn runtime polyfill (not part of standard QuickJS).
   *
   * @param s - The string to encode.
   * @returns The Base64-encoded representation.
   */
  function btoa(s: string): string;

  /**
   * Base64-decode a string.
   *
   * Provided by the Shoehorn runtime polyfill (not part of standard QuickJS).
   *
   * @param s - The Base64-encoded string to decode.
   * @returns The decoded string.
   */
  function atob(s: string): string;
}

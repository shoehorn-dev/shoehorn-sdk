/**
 * Backend types for Shoehorn addons running in the QuickJS sandbox.
 *
 * These types describe the `ctx` global available to addon backend code.
 * The sandbox runs inside Shoehorn. Every `ctx` call (HTTP, entities,
 * logging and the rest) is **synchronous** from the addon's side: it
 * returns when Shoehorn has the answer.
 *
 * Source of truth: `shoehorn/internal/addons/host_bridge.go` (`injectHostCtx`)
 *
 * @packageDocumentation
 */

import type { AddonErrorCode } from './errors.js';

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
  /**
   * Owning team or individual identifier. On an entity an addon writes, a team's slug makes that
   * team the owner when the manifest asks for `entities:own`. Any other owner is a label:
   * Shoehorn stores it and doesn't list the entity under it.
   */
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
 * An entity as an addon writes it: Shoehorn sets the timestamps.
 *
 * Limits: `serviceId` up to 200 characters, `name` up to 255 bytes, `description` up to 4,096 bytes,
 * `tier` and `lifecycle` up to 50 characters, and at most 50 tags and 20 links. `LIMITS` has every
 * number.
 */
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
 * Limits: `limit` is 50 when you leave it out and 100 at most. A larger one is lowered, without
 * an error. Ask for the next page with `offset`.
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
  /**
   * Filter by owner identifier (exact match). An owner an addon wrote matches only when it owns
   * the entity: see `owner` on {@link AddonEntity}.
   */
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

/** Which page {@link AddonEntities.listMine} answers. */
export interface OwnEntityPage {
  /** Entities with a `serviceId` after this one. Pass the `next` of the page before. */
  after?: string;
  /** Maximum number of entities to return: 50 unless you say otherwise, and at most 100. */
  limit?: number;
}

/** One page of the entities your addon wrote, returned by {@link AddonEntities.listMine}. */
export interface OwnEntityListResult {
  /** The page, in the order of `serviceId`. */
  entities: AddonEntity[];
  /** The `after` of the next page, or `null` when this is the last one. */
  next: string | null;
}

// ---------------------------------------------------------------------------
// HTTP types
// ---------------------------------------------------------------------------

/**
 * Options for {@link AddonHttp.request}.
 *
 * Limits: `timeout` is in seconds, 30 at most and 30 when you leave it out. A longer one is
 * lowered to 30 and the request still goes out. A `body` can be 5 MB. A larger one throws
 * `VALIDATION` and nothing is sent.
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
  /** Request body as a string. An object throws: pass it through `JSON.stringify()` first. */
  body?: string;
  /**
   * Request headers. Numbers and booleans are sent as text, and a header set to `undefined` is left
   * out. Any other value throws, `null` included.
   */
  headers?: Record<string, string | number | boolean | undefined>;
  /**
   * Headers that hold a secret, by header name. Shoehorn fills in the value, and your code never
   * sees it. The secret's field in the manifest has to name the request's host in `hosts`, and
   * the header's name has to say it holds a credential, as `Authorization` and `X-Api-Key` do. A
   * redirect to a host that isn't there goes without the header. From Shoehorn 0.8.0; an older one
   * ignores the option.
   *
   * @example
   * ```ts
   * ctx.http.request("GET", "https://api.example.com/items", {
   *   secretHeaders: { Authorization: { secret: "api_token", prefix: "Bearer " } },
   * });
   * ```
   */
  secretHeaders?: Record<string, SecretHeader | undefined>;
  /**
   * Request timeout in seconds, fractions included. The default and the most is 30, and 0 or less
   * means the default. The run's own time limit can end the request sooner.
   */
  timeout?: number;
}

/** A header whose value is a secret, for {@link HttpRequestOptions.secretHeaders}. */
export type SecretHeader =
  | {
      /** The secret's key in the manifest's `addon.config`. */
      secret: string;
      /** Text before the value, such as `"Bearer "`. */
      prefix?: string;
      username?: undefined;
    }
  | {
      /** The secret's key in the manifest's `addon.config`. */
      secret: string;
      /** Sends basic authentication with this user name and the secret as the password. */
      username: string;
      prefix?: undefined;
    };

/**
 * Response returned by {@link AddonHttp.request}.
 *
 * The `body` is parsed whenever it is valid JSON, whatever the response's `Content-Type` says:
 * a `text/plain` answer of `12345` arrives as a number. Anything else arrives as a string.
 *
 * Limits: a body over 1 MB makes the request throw `RESPONSE_TOO_LARGE`. So does a smaller one
 * that doesn't fit in the run's memory once it is parsed, which a body of many small objects can
 * do. It isn't cut, and the same request throws again every time. When a page of results can be
 * that large, catch the code and ask for fewer at a time.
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
 * Each method takes an optional `fields` object that is kept with the line: in the addon's own
 * log, which `shoehorn addon logs` shows, and in Shoehorn's log.
 *
 * Limits: a run can write 1,000 lines and 1 MB of log, and what comes after is dropped with one
 * warning that says how many. A message is cut at 4,096 bytes. A line keeps up to 20 fields.
 * Logging never throws: fields that can't be written as JSON, such as an object that holds itself
 * or a BigInt, are left out, and the line is logged without them. So is anything that isn't an
 * object, such as text or a list; the addon's log marks such a line. An `Error` passed as the
 * fields keeps its `message` and `code`. `console.log` lines count toward the same limits.
 * `LIMITS` has every number.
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
   * Log a debug-level message. It is always in the addon's own log. Shoehorn's log has it only
   * when Shoehorn itself logs at debug level.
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
 *
 * Limits: 120 requests a minute unless the manifest's `limits.httpPerMinute` asks for more. A
 * request over the pace waits for its turn, and throws `RATE_LIMITED` only when that would come
 * after the run's time limit. One call follows up to 4 redirects. `LIMITS` has every number.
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
   *         the request exceeds the timeout. From Shoehorn 0.8.0 also for an
   *         option it can't use, and then nothing is sent. Before, the request
   *         went out without its body and headers.
   *
   * @example
   * ```ts
   * const resp = ctx.http.request<{ items: string[] }>("GET", "https://api.example.com/items", {
   *   secretHeaders: { Authorization: { secret: "api_token", prefix: "Bearer " } },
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
 *
 * Limits: 1,200 calls a minute, where a call over the pace waits for its turn. `upsertMany` takes
 * 100 entities and counts one call for each entity it creates or changes. `LIMITS` has every
 * number.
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
   * List the entities your addon wrote, and nobody else's (Shoehorn 0.8.0 and later).
   *
   * Pages follow the order of `serviceId`, so nothing that is written or deleted while you go
   * through them moves the rest. Use it to clean up what is gone from your source.
   *
   * @example
   * ```ts
   * let after: string | undefined;
   * do {
   *   const page = ctx.entities.listMine({ after, limit: 100 });
   *   for (const entity of page.entities) {
   *     if (!seen.has(entity.serviceId)) ctx.entities.delete(entity.serviceId);
   *   }
   *   after = page.next ?? undefined;
   * } while (after !== undefined);
   * ```
   */
  listMine(page?: OwnEntityPage): OwnEntityListResult;

  /**
   * Create a new entity or update an existing one (matched by `serviceId`).
   *
   * The whole entity is saved: a field you leave out is cleared. A field Shoehorn doesn't know
   * throws `VALIDATION`.
   *
   * Shoehorn sets `createdAt` and `updatedAt`. What you pass for them is ignored, so you can
   * start from what `get` answered.
   *
   * @param entity - The entity to store.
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
   * When Shoehorn itself fails partway, the entities it didn't get to are listed with the code
   * `INTERNAL`. Sending them again is safe.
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
 * Documents an addon writes, available as `ctx.docs` (Shoehorn 0.8.0 and later).
 *
 * People find them in search and on the entities and teams they name, and an agent reads them over
 * MCP. Uninstalling the addon deletes them.
 *
 * **Everyone who can sign in to Shoehorn can read what you write.** Shoehorn doesn't know who may
 * open the page at its source, so write only what everyone may read.
 *
 * Requires the `docs:write` permission scope. An addon doesn't see documents others wrote.
 *
 * Limits: 100 documents and 2 MB of text a call. An addon keeps up to 5,000 documents and 100 MB
 * of text. Each document that is created or changed counts as one of the 1,200 calls a minute
 * `ctx.docs` shares with `ctx.entities`. `LIMITS` has every number.
 */
export interface AddonDocs {
  /**
   * Create or update up to 100 documents in one call, matched by `id`.
   *
   * The whole document is saved: a field you leave out is cleared. A document that can't be written
   * doesn't stop the others: it's listed in `failed` with its place in the array and the reason.
   * Documents that already have these values are left alone.
   *
   * A page can be found shortly after the call, usually within a few seconds. Someone who repeats a
   * search they just ran can get the answer from before for up to 30 seconds.
   *
   * @param documents - At most 100 documents, each `id` once.
   * @throws When nothing was written, for example without `docs:write`, with more than 100
   *         documents or with more than 2 MB of text.
   *
   * @example
   * ```ts
   * const { failed } = ctx.docs.upsertMany(pages.map(page => ({
   *   id: page.id,
   *   title: page.title,
   *   body: page.markdown,
   *   url: page.link,
   *   updatedAt: page.changed,
   *   entities: ["payments-api"],
   * })));
   * for (const f of failed) ctx.log.warn("page refused", { id: f.id, reason: f.error });
   * ```
   */
  upsertMany(documents: AddonDocInput[]): DocBatchResult;

  /**
   * List the documents your addon wrote, without their text.
   *
   * Compare `updatedAt` to skip a page that didn't change before you fetch it, and `id` to delete
   * what is gone from your source. Pages follow the order of `id`, so nothing that is written or
   * deleted while you go through them moves the rest.
   *
   * @example
   * ```ts
   * let after: string | undefined;
   * do {
   *   const page = ctx.docs.listMine({ after, limit: 100 });
   *   for (const doc of page.documents) {
   *     if (!seen.has(doc.id)) ctx.docs.delete(doc.id);
   *   }
   *   after = page.next ?? undefined;
   * } while (after !== undefined);
   * ```
   */
  listMine(page?: OwnDocPage): OwnDocListResult;

  /**
   * Delete a document your addon wrote. It goes from search too.
   *
   * @param id - The `id` you wrote it with.
   * @throws `NOT_FOUND` when your addon has no such document.
   */
  delete(id: string): { status: 'deleted' };
}

/**
 * Secret storage available as `ctx.secrets`.
 *
 * The people who manage the addon set its secrets in Shoehorn. A read fetches the value from
 * Shoehorn, so a run sees a secret that was just changed. An addon can't create or change one.
 *
 * Limits: a key is up to 128 bytes, with no slash, backslash or two dots in a row. From Shoehorn
 * 0.8.0 an addon gets 1,200 reads a minute, 200 of them at once: read a secret once in a run and
 * keep it in a variable.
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
   * A secret whose field names `hosts` can't be read: name it in
   * {@link HttpRequestOptions.secretHeaders}, and Shoehorn sends it.
   *
   * @throws Without the `secrets:read` scope, for a secret with `hosts`, and for a key that is empty, is longer than 128
   *         bytes or holds a slash, `..` or a control character.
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
  /** The addon's slug: `metadata.slug` in the manifest. */
  id: string;
  /** `metadata.version` from the manifest. Empty before Shoehorn 0.8.0. */
  version: string;
  /** `addon.tier` from the manifest, as in `"scripted"`. Empty before Shoehorn 0.8.0. */
  tier: string;
}

/**
 * The Shoehorn that runs the addon, as `ctx.shoehorn`. From Shoehorn 0.8.0; an older one has no
 * `ctx.shoehorn`.
 */
export interface ShoehornInfo {
  /**
   * Its version, as in `0.8.1`. Where you can, check for the feature you need instead of
   * comparing versions. To keep an addon off a Shoehorn that is too old for it, name the oldest
   * one in the manifest's `minShoehornVersion`.
   */
  version: string;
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
  /** What kind of refusal it is: the code an error thrown by `upsert()` would carry. */
  code: AddonErrorCode;
  /** Why it wasn't written, for people. Compare `code`, not this text. */
  error: string;
}

// ---------------------------------------------------------------------------
// Document types
// ---------------------------------------------------------------------------

/**
 * A document as an addon writes it with {@link AddonDocs.upsertMany}: a page of a wiki, a runbook,
 * a README.
 *
 * Limits: `body` up to 256 KB, `id` and `title` 255 characters, `url` 2,048, and 50 names each in
 * `entities`, `teams` and `tags`. A document over one is refused, never cut. `LIMITS` has every
 * number.
 */
export interface AddonDocInput {
  /**
   * The page's id where it comes from. It has to be unique within your addon only, so it takes no
   * prefix.
   */
  id: string;
  /** The title people see in search. */
  title: string;
  /**
   * The text, as Markdown. Search looks through it and an agent reads it. Convert a page that
   * comes as HTML first. An empty page is `""`.
   */
  body: string;
  /**
   * Where people read the page: `https://` or `http://`, without a user name or password. A
   * search result opens it.
   */
  url: string;
  /**
   * When the page last changed at its source, as `new Date(value).toISOString()` writes it.
   * Without it, or with a time still to come, search orders the page by when Shoehorn stored it.
   */
  updatedAt?: string;
  /**
   * What kind of document it is, such as `"runbook"` or `"adr"`. People filter on it. Letters a
   * to z, digits, dots, slashes, hyphens and underscores, not starting with an underscore. It is
   * stored in lower case.
   */
  category?: string;
  /** Ids of the catalog entities the page is about. It shows on their Docs tab. */
  entities?: string[];
  /** Slugs of the teams the page is about. It shows on their Docs tab. */
  teams?: string[];
  /** Tags to find it by. */
  tags?: string[];
}

/** What {@link AddonDocs.upsertMany} did with a batch. */
export interface DocBatchResult {
  /** Documents that are new. */
  created: number;
  /** Documents with at least one changed value. */
  updated: number;
  /** Documents that already had these values. */
  unchanged: number;
  /** Documents that weren't written, in the order you passed them. */
  failed: DocBatchFailure[];
}

/** One document {@link AddonDocs.upsertMany} didn't write. */
export interface DocBatchFailure {
  /** Its place in the array you passed, from 0. */
  index: number;
  /** Its `id`, or an empty string when it had none. */
  id: string;
  /** What kind of refusal it is. */
  code: AddonErrorCode;
  /** Why it wasn't written, for people. Compare `code`, not this text. */
  error: string;
}

/** Which page {@link AddonDocs.listMine} answers. */
export interface OwnDocPage {
  /** Documents with an `id` after this one. Pass the `next` of the page before. */
  after?: string;
  /** Maximum number of documents to return: 50 unless you say otherwise, and at most 100. */
  limit?: number;
}

/** A document your addon wrote, as {@link AddonDocs.listMine} lists it: without its text. */
export interface OwnDoc {
  /** The page's id where it comes from. */
  id: string;
  /** Its title. */
  title: string;
  /** Where people read it. */
  url: string;
  /** The `updatedAt` you wrote, in UTC and in milliseconds, or `null` when you gave none. */
  updatedAt: string | null;
}

/** One page of the documents your addon wrote, returned by {@link AddonDocs.listMine}. */
export interface OwnDocListResult {
  /** The page, in the order of `id`. */
  documents: OwnDoc[];
  /** The `after` of the next page, or `null` when this is the last one. */
  next: string | null;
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
  /**
   * Change a value without losing what another run writes at the same moment, such as a webhook
   * that adds to a list a sync is writing. `change` gets the stored value, or `null`, and returns
   * the new one. It runs again when the key was changed meanwhile, so it shouldn't do anything
   * else. Return `undefined` to leave the key as it is.
   *
   * @returns What `change` returned last.
   * @throws When `change` throws or is async, when the value can't be stored, or with the code
   *   `CONFLICT` when other runs changed the key ten times in a row.
   *
   * @example
   * ```ts
   * ctx.state.update<string[]>("queue", ids => [...(ids ?? []), issue.id]);
   * ```
   */
  update<T = unknown>(key: string, change: (value: T | null) => T | undefined): T | undefined;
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
 * This is the interface between addon code and Shoehorn. Every method call on
 * its sub-objects is synchronous.
 *
 * @example
 * ```ts
 * // Available as a global — no import needed in addon code.
 * ctx.log.info("addon started", { version: ctx.addon.version });
 * const resp = ctx.http.request("GET", "https://api.example.com/data", {
 *   secretHeaders: { Authorization: { secret: "api_token", prefix: "Bearer " } },
 * });
 * ```
 */
export interface AddonContext {
  /** The addon's logger. */
  log: AddonLogger;
  /** Key-value configuration access. */
  config: AddonConfig;
  /** Synchronous HTTP client, limited to the manifest's `permissions.network`. */
  http: AddonHttp;
  /** Entity CRUD operations (requires `entities` permission scope). */
  entities: AddonEntities;
  /** Documents for search and agents (requires the `docs:write` scope). From Shoehorn 0.8.0. */
  docs: AddonDocs;
  /** Read-only secret storage. */
  secrets: AddonSecrets;
  /** What the addon remembers between runs. */
  state: AddonState;
  /** Metadata about the currently executing addon. */
  addon: AddonMetadata;
  /** The Shoehorn that runs the addon. From Shoehorn 0.8.0. */
  shoehorn: ShoehornInfo;
}

// ---------------------------------------------------------------------------
// Route handler types
// ---------------------------------------------------------------------------

/**
 * Incoming request passed to addon route handlers.
 *
 * The Shoehorn platform deserializes the inbound HTTP request and provides
 * this simplified view to the addon's handler function.
 *
 * Limits: a call's body can be 1 MB. A larger one answers `413` and the handler doesn't run. The
 * handler has 5 seconds unless the manifest's `limits.routeSeconds` asks for more.
 */
export interface RouteRequest {
  /** HTTP method (e.g. `"GET"`, `"POST"`). */
  method: string;
  /** Request path relative to the addon's route mount point. */
  path: string;
  /**
   * Parsed query-string parameters, empty without any. The first value counts when a parameter is
   * repeated. Before Shoehorn 0.8.0 it was missing then.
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
 * Limits: an answer keeps up to 20 headers, and only `Retry-After`, `Content-Language` and names
 * that start with `X-Addon-`. The body has no limit of its own: it has to fit in the run's memory.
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
  /** Response body. Objects are sent as JSON. Leave it out for an answer without one, such as a 204. */
  body?: unknown;
}

// ---------------------------------------------------------------------------
// Webhook handler types
// ---------------------------------------------------------------------------

/**
 * A service whose webhooks Shoehorn can check: the values of `addon.config.<key>.webhook`.
 * `standard` is for services that follow Standard Webhooks.
 */
export type WebhookSender = 'github' | 'gitlab' | 'standard' | 'stripe';

/**
 * A webhook delivery, passed to the addon's `handleWebhook`.
 *
 * A sender delivers with `POST /api/v1/webhooks/addons/{slug}` and a Shoehorn key that may call
 * the addon's routes. A service that signs its webhooks delivers to `/signed` below that instead,
 * without a key: name it as `webhook` on a secret in `addon.config`, and Shoehorn checks the
 * signature before the handler runs. Signature headers never reach the addon.
 *
 * A sender can deliver the same webhook twice, so the handler has to stand that.
 *
 * Limits: a delivery's body can be 1 MB. A larger one answers `413` and the handler doesn't run.
 * The handler has the time a route has.
 *
 * @example
 * ```ts
 * function handleWebhook(req: WebhookRequest): WebhookResponse | void {
 *   if (req.event !== "issue.updated" || req.body === undefined) return; // answers 204
 *   const issue = JSON.parse(req.body) as { id: string };
 *   ctx.state.set("changed:" + issue.id, true);
 *   return { status: 202, body: { queued: issue.id } };
 * }
 * ```
 */
export interface WebhookRequest {
  /**
   * What happened, in the sender's words: `X-GitHub-Event` for GitHub, `X-Gitlab-Event` for GitLab.
   * `""` for Stripe and Standard Webhooks, which name it in the body. For a delivery with a Shoehorn
   * key it is the `X-Webhook-Event` header, and `""` without one.
   */
  event: string;
  /**
   * Who signed the delivery. Set only when Shoehorn checked the signature, and missing for one that
   * came with a Shoehorn key.
   */
  sender?: WebhookSender;
  /** The sender's id for a signed delivery. Missing when it gave none. It isn't always signed. */
  id?: string;
  /**
   * Request headers, keys lower-cased. Only `accept`, `accept-language`, `content-type`,
   * `user-agent`, `x-request-id`, `x-addon-*` and `x-webhook-event` reach the addon.
   */
  headers: Record<string, string>;
  /**
   * The delivery's body as the sender wrote it: text, never parsed. Missing when the delivery had
   * no body.
   */
  body?: string;
}

/**
 * What `handleWebhook` answers the sender. A handler that returns nothing answers `204`.
 *
 * Unlike a route's answer, a webhook's keeps no headers of the addon's.
 */
export interface WebhookResponse {
  /**
   * HTTP status the sender gets. A redirect (3xx), an informational status (1xx) or a number that
   * isn't a status answers `200`.
   */
  status: number;
  /** The answer's body, sent as JSON. */
  body?: unknown;
}

/**
 * A question to the addon, passed to its `handleRead`.
 *
 * The manifest names the questions under `addon.reads`, each with a description and its parameters.
 * People ask with `shoehorn addon read`, scripts with `GET /api/v1/marketplace/{slug}/reads/{name}`,
 * and AI agents over MCP. Shoehorn checks the name and the parameters first, so the handler only
 * sees what the manifest names. What it returns is the answer, as JSON.
 *
 * While it answers, `ctx` only reads: a call that writes, or sends anything but a `GET`, throws
 * `PERMISSION_DENIED`. It can't tell who asks, and answers with the addon's own credentials.
 *
 * Limits: an answer can be 64 KB as JSON, and a parameter 1,024 bytes. The handler has the time a
 * route has.
 *
 * Needs Shoehorn 0.8.0.
 *
 * @example
 * ```ts
 * function handleRead({ name, params }: ReadRequest): unknown {
 *   if (name === "open-issues") return openIssues(params.project);
 *   return null;
 * }
 * ```
 */
export interface ReadRequest {
  /** The read that is asked, as the manifest names it. */
  name: string;
  /** The parameters by name, every value as text. An optional one that wasn't given is missing. */
  params: Record<string, string>;
}

/**
 * Result returned by addon sync functions (scheduled or manually triggered).
 *
 * From Shoehorn 0.8.0 every sync is kept with its outcome. A sync gets 30 seconds. It has
 * failed when the function throws, runs out of time, or returns `success: false`. 5 scheduled
 * syncs in a row that throw, run out of time or crash the engine switch the addon off. A
 * returned `success: false` never does: return it when the other system is down. A sync that
 * lets an `INTERNAL` error through doesn't count either: that failure is Shoehorn's.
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

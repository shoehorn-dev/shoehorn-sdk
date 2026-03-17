/**
 * Backend types for Shoehorn addons running in the QuickJS sandbox.
 *
 * Source of truth: shoehorn/internal/addons/host_bridge.go (injectHostCtx)
 * These types describe the `ctx` global available to addon backend code.
 */

// ---------------------------------------------------------------------------
// Entity types
// ---------------------------------------------------------------------------

/** Valid entity types accepted by the platform. */
export type EntityType =
  | 'service'
  | 'library'
  | 'website'
  | 'api'
  | 'resource'
  | 'team'
  | 'component'
  | 'system';

/** Entity representation exposed to addons (subset of full CatalogEntity). */
export interface AddonEntity {
  serviceId: string;
  name: string;
  type: EntityType;
  tier?: string;
  lifecycle?: string;
  description?: string;
  owner?: string;
  tags?: string[];
  links?: EntityLink[];
  createdAt: string;
  updatedAt: string;
}

/** A link attached to an entity. */
export interface EntityLink {
  name: string;
  url: string;
  icon?: string;
}

/** Filter options for listing entities. */
export interface EntityListFilter {
  type?: string;
  lifecycle?: string;
  owner?: string;
  limit?: number;
  offset?: number;
}

/** Result from ctx.entities.list(). */
export interface EntityListResult {
  entities: AddonEntity[];
  total: number;
}

// ---------------------------------------------------------------------------
// HTTP types
// ---------------------------------------------------------------------------

/** Options for ctx.http.request(). */
export interface HttpRequestOptions {
  body?: string;
  headers?: Record<string, string>;
  /** Timeout in seconds (max 30). */
  timeout?: number;
}

/** Response from ctx.http.request(). */
export interface HttpResponse<T = unknown> {
  status: number;
  body: T;
  headers: Record<string, string>;
}

// ---------------------------------------------------------------------------
// ctx sub-objects
// ---------------------------------------------------------------------------

/** Structured logger available as ctx.log. */
export interface AddonLogger {
  info(message: string): void;
  warn(message: string): void;
  error(message: string): void;
  debug(message: string): void;
}

/** Configuration access available as ctx.config. */
export interface AddonConfig {
  /** Get a config value by key. Returns "" if not set. */
  get(key: string): string;
}

/** HTTP client available as ctx.http. Requires network permissions in manifest. */
export interface AddonHttp {
  /** Make an HTTP request. Only allowed URLs from manifest network_access. */
  request<T = unknown>(method: string, url: string, options?: HttpRequestOptions): HttpResponse<T>;
}

/** Entity CRUD available as ctx.entities. Requires entities permission scope. */
export interface AddonEntities {
  /** Get a single entity by service ID. */
  get(id: string): { entity: AddonEntity };
  /** List entities with optional filters. */
  list(filter?: EntityListFilter): EntityListResult;
  /** Create or update an entity. */
  upsert(entity: Omit<AddonEntity, 'createdAt' | 'updatedAt'>): { entity: AddonEntity; status: string };
  /** Delete an entity by service ID. */
  delete(id: string): { status: string };
}

/** Secret storage available as ctx.secrets. Read-only from addon perspective. */
export interface AddonSecrets {
  /** Get a secret value by key. Returns "" if not found. */
  get(key: string): string;
  /** List available secret key names (not values). */
  list(): string[];
}

/** Addon metadata available as ctx.addon. */
export interface AddonMetadata {
  id: string;
  version: string;
  tier: string;
}

// ---------------------------------------------------------------------------
// The ctx global
// ---------------------------------------------------------------------------

/** The global `ctx` object injected by the Shoehorn runtime into addon QuickJS VMs. */
export interface AddonContext {
  log: AddonLogger;
  config: AddonConfig;
  http: AddonHttp;
  entities: AddonEntities;
  secrets: AddonSecrets;
  addon: AddonMetadata;
}

// ---------------------------------------------------------------------------
// Route handler types
// ---------------------------------------------------------------------------

/** Incoming request for addon route handlers. */
export interface RouteRequest {
  method: string;
  path: string;
  query: Record<string, string>;
  headers: Record<string, string>;
  body?: string;
}

/** Response from addon route handlers. */
export interface RouteResponse {
  status: number;
  headers?: Record<string, string>;
  body: unknown;
}

/** Result from addon sync functions. */
export interface SyncResult {
  success: boolean;
  message?: string;
  itemsSynced?: number;
  errors?: string[];
}

// ---------------------------------------------------------------------------
// Ambient declarations
// ---------------------------------------------------------------------------

declare global {
  /** The Shoehorn addon context, injected by the runtime. */
  const ctx: AddonContext;
  /** Base64 encode a string (provided by runtime polyfill). */
  function btoa(s: string): string;
}

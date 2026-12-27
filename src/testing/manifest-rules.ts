import { parseGrants, type NetworkGrant } from './network.js';

/** What the mock takes from an addon's manifest. */
export interface AddonRules {
  slug?: string;
  version?: string;
  tier?: string;
  /** `permissions.shoehorn`. */
  scopes: Set<string>;
  /** `permissions.network`. */
  grants: NetworkGrant[];
  /** The config fields of type `secret`. */
  secretKeys: Set<string>;
  /** `metadata.minShoehornVersion` as it is written, `undefined` when the manifest names none. */
  minShoehornVersion: unknown;
}

type Dict = Record<string, unknown>;

function dict(value: unknown): Dict {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? (value as Dict) : {};
}

function text(value: unknown): string | undefined {
  return typeof value === 'string' && value !== '' ? value : undefined;
}

function isText(value: unknown): value is string {
  return typeof value === 'string';
}

/** Reads a manifest as an author writes it (`manifest.json`, parsed). What it doesn't declare, the addon doesn't get. */
export function readManifest(manifest: object): AddonRules {
  const metadata = dict(dict(manifest).metadata);
  const addon = dict(dict(manifest).addon);
  const permissions = dict(addon.permissions);
  const scopes = (Array.isArray(permissions.shoehorn) ? permissions.shoehorn : []).filter(isText).map(scope => scope.trim());
  const secretKeys = Object.entries(dict(addon.config))
    .filter(([, field]) => dict(field).type === 'secret')
    .map(([key]) => key);
  return {
    slug: text(metadata.slug),
    version: text(metadata.version),
    tier: text(addon.tier),
    scopes: new Set(scopes),
    grants: parseGrants(permissions.network),
    secretKeys: new Set(secretKeys),
    // null and an empty text are "not set", as Shoehorn reads them.
    minShoehornVersion:
      metadata.minShoehornVersion === null || metadata.minShoehornVersion === '' ? undefined : metadata.minShoehornVersion,
  };
}

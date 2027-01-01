import type { WebhookSender } from '../backend/types.js';
import { type ReadRules, readReads } from './reads.js';
import { hostNames, isHost, leadsTo, type NetworkGrant, parseGrants, parseHosts } from './network.js';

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
  /** The hosts of the secrets that name them. Addon code can't read those. */
  secretHosts: Map<string, NetworkGrant[]>;
  /** The secrets that check webhooks, with the sender. Addon code can't read those either. */
  secretWebhooks: Map<string, WebhookSender>;
  /** `addon.reads`: what the addon can be asked. */
  reads: ReadRules;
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

/** What Shoehorn takes for the name of a config field. */
const configKey = /^[A-Za-z0-9_][A-Za-z0-9_.-]{0,127}$/;

/** Shoehorn refuses hosts it can't read, so the mock does too: the secret would read as one without. */
function readHosts(key: string, hosts: unknown, network: NetworkGrant[]): NetworkGrant[] {
  const usable = Array.isArray(hosts) && hosts.length > 0 && hosts.every(host => isText(host) && isHost(host));
  if (!usable) {
    throw new Error(
      `createMockCtx: addon.config.${key}.hosts has to list hosts, such as api.example.com or *.example.com (got ${JSON.stringify(hosts)}).`,
    );
  }
  const read = parseHosts(hosts as string[]);
  const outside = read.filter(host => !network.some(grant => leadsTo(grant, host)));
  if (outside.length > 0) {
    throw new Error(
      `createMockCtx: addon.config.${key}.hosts names ${hostNames(outside)}, which addon.permissions.network doesn't allow.`,
    );
  }
  return read;
}

const senders: Record<WebhookSender, true> = { github: true, gitlab: true, standard: true, stripe: true };

/** An unknown sender is refused, as Shoehorn does: the secret would read as a plain one. */
function readSender(key: string, sender: unknown): WebhookSender {
  if (!isText(sender) || !Object.hasOwn(senders, sender)) {
    throw new Error(
      `createMockCtx: addon.config.${key}.webhook has to be one of ${Object.keys(senders).join(', ')} (got ${JSON.stringify(sender)}).`,
    );
  }
  return sender as WebhookSender;
}

/** Reads a manifest as an author writes it (`manifest.json`, parsed). What it doesn't declare, the addon doesn't get. */
export function readManifest(manifest: object): AddonRules {
  const metadata = dict(dict(manifest).metadata);
  const addon = dict(dict(manifest).addon);
  const permissions = dict(addon.permissions);
  const scopes = (Array.isArray(permissions.shoehorn) ? permissions.shoehorn : []).filter(isText).map(scope => scope.trim());
  const secretFields = Object.entries(dict(addon.config)).filter(([, field]) => dict(field).type === 'secret');
  const secretKeys = secretFields.map(([key]) => key);
  const grants = parseGrants(permissions.network);
  for (const [key, field] of Object.entries(dict(addon.config))) {
    if (!configKey.test(key)) {
      throw new Error(
        `createMockCtx: addon.config has a field named ${JSON.stringify(key)}. A name is 1 to 128 letters (a to z), digits, dots, hyphens and underscores, and starts with a letter, a digit or an underscore.`,
      );
    }
    const { type, hosts } = dict(field);
    if (type !== 'secret' && hosts !== undefined && hosts !== null) {
      throw new Error(`createMockCtx: addon.config.${key}.hosts is only for a secret.`);
    }
  }
  for (const [key, field] of Object.entries(dict(addon.config))) {
    const { type, webhook, hosts } = dict(field);
    if (webhook === undefined || webhook === null) continue;
    const wrong =
      type !== 'secret' ? 'is only for a secret'
      : hosts !== undefined && hosts !== null ? "can't go with hosts. Use two secrets"
      : addon.tier === 'declarative' ? 'needs code to call: a declarative addon has none'
      : undefined;
    if (wrong !== undefined) throw new Error(`createMockCtx: addon.config.${key}.webhook ${wrong}.`);
  }
  const secretHosts = secretFields.flatMap(([key, field]): Array<[string, NetworkGrant[]]> => {
    const { hosts } = dict(field);
    return hosts === undefined || hosts === null ? [] : [[key, readHosts(key, hosts, grants)]];
  });
  const secretWebhooks = secretFields.flatMap(([key, field]): Array<[string, WebhookSender]> => {
    const { webhook } = dict(field);
    return webhook === undefined || webhook === null ? [] : [[key, readSender(key, webhook)]];
  });
  const reads = readReads(addon.reads);
  if (reads.size > 0 && addon.tier === 'declarative') {
    throw new Error('createMockCtx: addon.reads needs code to answer: a declarative addon has none.');
  }
  return {
    reads,
    slug: text(metadata.slug),
    version: text(metadata.version),
    tier: text(addon.tier),
    scopes: new Set(scopes),
    grants,
    secretKeys: new Set(secretKeys),
    secretHosts: new Map(secretHosts),
    secretWebhooks: new Map(secretWebhooks),
    // null and an empty text are "not set", as Shoehorn reads them.
    minShoehornVersion:
      metadata.minShoehornVersion === null || metadata.minShoehornVersion === '' ? undefined : metadata.minShoehornVersion,
  };
}

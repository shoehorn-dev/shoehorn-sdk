import type { AddonEntityInput, EntityLink, EntityListFilter } from '../backend/types.js';
import { hostError } from './host-error.js';

// What Shoehorn does with the arguments of a ctx call: they cross to the host as JSON, and the
// host reads them with messages of its own for a wrong type (internal/addons/host_args.go in the
// platform). A value JSON drops, such as undefined or a function, counts as not given.

export type Json = null | boolean | number | string | Json[] | { [key: string]: Json };

/** The value as it arrives at the host: through JSON. Throws when JSON can't hold it. */
export function viaJson(call: string, what: string, value: unknown): Json | undefined {
  let text: string | undefined;
  try {
    text = JSON.stringify(value) as string | undefined;
  } catch {
    throw hostError('VALIDATION', `${call}: ${what} can't be written as JSON`);
  }
  return text === undefined ? undefined : (JSON.parse(text) as Json);
}

function missing(value: Json | undefined): value is null | undefined {
  return value === undefined || value === null;
}

function kindOf(value: Json | undefined): string {
  if (value === undefined) return 'undefined';
  if (value === null) return 'null';
  return Array.isArray(value) ? 'array' : typeof value;
}

function wrongType(call: string, what: string, want: string, value: Json | undefined): Error {
  return hostError('VALIDATION', `${call}: ${what} has to be ${want}, got ${kindOf(value)}`);
}

/** An argument that has to be a string. A missing one is `''`. */
export function textArg(call: string, what: string, value: Json | undefined): string {
  if (missing(value)) return '';
  if (typeof value !== 'string') throw wrongType(call, what, 'a string', value);
  return value;
}

const MAX_INT = 9223372036854775807n;

/** An argument that has to be a whole number. A missing one is `0`. */
export function wholeNumberArg(call: string, what: string, value: Json | undefined): number {
  if (missing(value)) return 0;
  if (typeof value !== 'number') throw wrongType(call, what, 'a whole number', value);
  const written = JSON.stringify(value);
  // Shoehorn counts with 64 bits: a fraction, an exponent or a number past that isn't one.
  const whole = /^-?\d+$/.test(written) && BigInt(written) <= MAX_INT && BigInt(written) >= -MAX_INT - 1n;
  if (!whole) throw hostError('VALIDATION', `${call}: ${what} has to be a whole number, got ${written.slice(0, 32)}`);
  return value;
}

export function objectArg(call: string, what: string, value: Json | undefined): { [key: string]: Json } | undefined {
  if (missing(value)) return undefined;
  if (typeof value !== 'object' || Array.isArray(value)) throw wrongType(call, what, 'an object', value);
  return value;
}

export function textListArg(call: string, what: string, value: Json | undefined): string[] | undefined {
  const want = 'an array of strings';
  if (missing(value)) return undefined;
  if (!Array.isArray(value)) throw wrongType(call, what, want, value);
  return value.map(item => {
    if (typeof item !== 'string') throw wrongType(call, what, want, item);
    return item;
  });
}

function linksArg(call: string, value: Json | undefined): EntityLink[] | undefined {
  const want = 'an array of objects';
  if (missing(value)) return undefined;
  if (!Array.isArray(value)) throw wrongType(call, 'links', want, value);
  return value.map(item => {
    if (item === null || typeof item !== 'object' || Array.isArray(item)) throw wrongType(call, 'links', want, item);
    const link: EntityLink = {
      name: textArg(call, "a link's name", item.name),
      url: textArg(call, "a link's url", item.url),
    };
    const icon = textArg(call, "a link's icon", item.icon);
    if (icon !== '') link.icon = icon;
    onlyFields(call, 'a link', item, LINK_FIELDS);
    return link;
  });
}

/** The fields of an entity whose types the host checks, in its order. */
const ENTITY_TEXT_FIELDS = ['serviceId', 'name', 'type', 'tier', 'lifecycle', 'description', 'owner'] as const;
const ENTITY_FIELDS = [...ENTITY_TEXT_FIELDS, 'tags', 'links'];
const ENTITY_SET_BY_THE_HOST = ['createdAt', 'updatedAt'];
const LINK_FIELDS = ['name', 'url', 'icon'];
const OWN_PAGE_FIELDS = ['after', 'limit'];
const FILTER_FIELDS = ['type', 'lifecycle', 'owner', 'limit', 'offset'];

/** How much of an unknown field's name a message shows, in characters. */
const MAX_FIELD_SHOWN = 64;

/** Refuses a field nobody reads. Of several it names the first by name, as the host does. */
export function onlyFields(call: string, what: string, fields: { [key: string]: Json }, known: string[], skipped: string[] = []): void {
  const [first] = Object.keys(fields).filter(name => !known.includes(name) && !skipped.includes(name)).sort();
  if (first === undefined) return;
  const shown = [...first].slice(0, MAX_FIELD_SHOWN).join('');
  const takes = `${known.slice(0, -1).join(', ')} and ${known.at(-1)!}`;
  throw hostError('VALIDATION', `${call}: ${what} has no field "${shown}". It takes ${takes}`);
}

/**
 * The entity an addon wants written, as the host reads it. Its timestamps are Shoehorn's to set
 * and are skipped, whatever they hold. `partial` is what was read before a wrong type stopped it.
 */
export function readEntityArg(call: string, value: unknown, partial?: { serviceId: string }): AddonEntityInput {
  const fields = objectArg(call, 'the entity', viaJson(call, 'the entity', value)) ?? {};
  const entity: Record<string, unknown> = {};
  for (const name of ENTITY_TEXT_FIELDS) {
    entity[name] = textArg(call, name, fields[name]);
    if (name === 'serviceId' && partial !== undefined) partial.serviceId = entity[name] as string;
  }
  const tags = textListArg(call, 'tags', fields.tags);
  if (tags !== undefined) entity.tags = tags;
  const links = linksArg(call, fields.links);
  if (links !== undefined) entity.links = links;
  onlyFields(call, 'an entity', fields, ENTITY_FIELDS, ENTITY_SET_BY_THE_HOST);
  return entity as unknown as AddonEntityInput;
}

/** The filter of `ctx.entities.list`, as the host reads it. */
export function readFilterArg(call: string, value: unknown): EntityListFilter {
  // The wrapper sends `filter || {}`, so only what JavaScript takes for false is the default.
  const sent = viaJson(call, 'the filter', value ? value : {});
  const fields = objectArg(call, 'the filter', sent) ?? {};
  const filter = {
    type: textArg(call, 'type', fields.type),
    lifecycle: textArg(call, 'lifecycle', fields.lifecycle),
    owner: textArg(call, 'owner', fields.owner),
    limit: wholeNumberArg(call, 'limit', fields.limit),
    offset: wholeNumberArg(call, 'offset', fields.offset),
  };
  onlyFields(call, 'the filter', fields, FILTER_FIELDS);
  return filter;
}

/** Which page of its own entities, or documents, an addon asks for. */
export function readOwnPageArg(call: string, value: unknown): { after?: string; limit?: number } {
  const page = objectArg(call, 'the page', viaJson(call, 'the page', value ? value : {})) ?? {};
  const read = { after: textArg(call, 'after', page.after), limit: wholeNumberArg(call, 'limit', page.limit) };
  if (read.after.includes('\u0000')) throw hostError('VALIDATION', `${call}: after can't hold control characters`);
  onlyFields(call, 'the page', page, OWN_PAGE_FIELDS);
  return read;
}

/** An id or a key: a string argument that crosses as JSON. */
export function readTextArg(call: string, what: string, value: unknown): string {
  return textArg(call, what, viaJson(call, what, value));
}

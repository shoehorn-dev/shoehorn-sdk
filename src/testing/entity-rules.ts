import type { AddonEntity, AddonEntityInput, EntityLink } from '../backend/types.js';
import { LIMITS } from '../backend/limits.js';
import { hostError } from './host-error.js';

// The rules Shoehorn holds an addon's entity to. The platform's half is validateAddonEntity in
// internal/addons/host_entities.go, with the same messages.

const WRITABLE_TYPES = new Set(['service', 'library', 'website', 'api', 'resource', 'component', 'system']);
const utf8 = new TextEncoder();

function bytes(value: string): number {
  return utf8.encode(value).length;
}

function characters(value: string): number {
  return [...value].length;
}

function quoted(value: string): string {
  return JSON.stringify(value);
}

function str(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

/** An entity's own fields, as an addon may write them. Empty ones are left out. */
export type EntityFields = Omit<AddonEntity, 'createdAt' | 'updatedAt'>;

function checkId(id: string, slug: string): void {
  if (id === '') throw hostError('VALIDATION', 'entity serviceId is required');
  if (bytes(id) > LIMITS.entityIdLength) throw hostError('VALIDATION', `entity serviceId is longer than ${LIMITS.entityIdLength} characters`);
  if (!/^[a-z0-9:-]*$/.test(id)) {
    throw hostError('VALIDATION', `entity serviceId ${quoted(id)} can only hold lowercase letters, digits, hyphens and colons`);
  }
  const prefix = `${slug}:`;
  if (!id.startsWith(prefix) || id.length === prefix.length) {
    throw hostError('VALIDATION', `entity serviceId ${quoted(id)} must start with ${quoted(prefix)}, as in ${quoted(`${prefix}item-1`)}`);
  }
}

/**
 * Checks what an addon passes to `upsert` and returns the entity Shoehorn would store: the type in
 * lower case, tags trimmed, empty fields left out. Throws what Shoehorn throws.
 */
export function checkEntity(input: AddonEntityInput | null | undefined, slug: string): EntityFields {
  const entity = (input ?? {}) as Partial<Record<keyof AddonEntityInput, unknown>>;
  const id = str(entity.serviceId);
  const name = str(entity.name);
  const type = str(entity.type);
  const description = str(entity.description);
  const labels = { tier: str(entity.tier), lifecycle: str(entity.lifecycle), owner: str(entity.owner) };
  const tags = (Array.isArray(entity.tags) ? entity.tags : []).map(str);
  const links = (Array.isArray(entity.links) ? entity.links : []).map(link => {
    const fields = (link ?? {}) as Partial<EntityLink>;
    return { name: str(fields.name), url: str(fields.url), icon: str(fields.icon) };
  });

  checkId(id, slug);
  if (name === '') throw hostError('VALIDATION', 'entity name is required');
  if (bytes(name) > LIMITS.entityNameBytes) throw hostError('VALIDATION', `entity name exceeds maximum length of ${LIMITS.entityNameBytes}`);
  if (type === '') throw hostError('VALIDATION', 'entity type is required');
  if (type.toLowerCase() === 'team') {
    throw hostError('VALIDATION', "addons can't write team entities; teams come from your identity provider or Admin > People & Access > Teams");
  }
  if (!WRITABLE_TYPES.has(type.toLowerCase())) throw hostError('VALIDATION', `invalid entity type: ${quoted(type)}`);
  if (bytes(description) > LIMITS.entityDescriptionBytes) {
    throw hostError('VALIDATION', `entity description exceeds maximum length of ${LIMITS.entityDescriptionBytes}`);
  }
  const longest = [['tier', LIMITS.entityLabelLength], ['lifecycle', LIMITS.entityLabelLength], ['owner', LIMITS.entityOwnerLength]] as const;
  for (const [field, most] of longest) {
    if (characters(labels[field]) > most) throw hostError('VALIDATION', `entity ${field} exceeds maximum length of ${most}`);
  }
  const texts = [name, labels.tier, labels.lifecycle, description, labels.owner, ...tags];
  for (const link of links) texts.push(link.name, link.url, link.icon);
  if (texts.some(value => value.includes('\u0000'))) throw hostError('VALIDATION', "entity text can't hold the character U+0000");

  if (tags.length > LIMITS.entityTags) throw hostError('VALIDATION', `entity cannot have more than ${LIMITS.entityTags} tags`);
  const trimmed = tags.map((tag, i) => {
    if (tag.trim() === '') throw hostError('VALIDATION', `entity tag[${i}] cannot be empty or whitespace-only`);
    if (tag.includes(',')) throw hostError('VALIDATION', `entity tag[${i}] cannot contain a comma: ${quoted(tag)}`);
    return tag.trim();
  });
  if (links.length > LIMITS.entityLinks) throw hostError('VALIDATION', `entity cannot have more than ${LIMITS.entityLinks} links`);
  links.forEach((link, i) => {
    if (link.url !== '' && !link.url.startsWith('https://') && !link.url.startsWith('http://')) {
      throw hostError('VALIDATION', `entity link[${i}] URL must use http or https scheme`);
    }
  });

  return visibleFields({ serviceId: id, name, type: type.toLowerCase(), ...labels, description, tags: trimmed, links });
}

/** An entity as `ctx.entities` answers it: the fields that hold something, and no others. */
export function visibleFields(entity: Partial<EntityFields> & { serviceId: string; name: string; type: string }): EntityFields {
  const out: EntityFields = { serviceId: entity.serviceId, name: entity.name, type: entity.type };
  if (entity.tier) out.tier = entity.tier;
  if (entity.lifecycle) out.lifecycle = entity.lifecycle;
  if (entity.description) out.description = entity.description;
  if (entity.owner) out.owner = entity.owner;
  if (entity.tags && entity.tags.length !== 0) out.tags = [...entity.tags];
  if (entity.links && entity.links.length !== 0) {
    out.links = entity.links.map(link =>
      link.icon ? { name: link.name, url: link.url, icon: link.icon } : { name: link.name, url: link.url },
    );
  }
  return out;
}

function comparable(entity: EntityFields): unknown[] {
  const links = (entity.links ?? []).map(link => [link.name, link.url, link.icon ?? '']);
  return [
    entity.name,
    entity.type,
    entity.tier ?? '',
    entity.lifecycle ?? '',
    entity.description ?? '',
    entity.owner ?? '',
    entity.tags ?? [],
    links,
  ];
}

/** Whether two entities hold the same values in every field an addon writes. */
export function sameFields(a: EntityFields, b: EntityFields): boolean {
  return JSON.stringify(comparable(a)) === JSON.stringify(comparable(b));
}

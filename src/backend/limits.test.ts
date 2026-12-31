// @vitest-environment node
//
// LIMITS is Shoehorn's own list of addon limits (conformance/limits.json, which Shoehorn's tests
// hold to its code). A number that changes there has to change here, and in the JSDoc that names
// it.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { limitsSource } from '../../scripts/limits-source.mjs';
import { createMockCtx } from '../testing/index.js';
import { isAddonError } from './errors.js';
import { LIMITS } from './limits.js';

const here = dirname(fileURLToPath(import.meta.url));
const read = (...path: string[]): string => readFileSync(join(here, ...path), 'utf8');

interface Stated {
  id: string;
  value: number;
}
const suite = JSON.parse(read('..', '..', 'conformance', 'limits.json')) as { limits: Stated[] };
const stated = suite.limits;

describe('LIMITS', () => {
  it("is Shoehorn's list, value for value", () => {
    expect(LIMITS).toEqual(Object.fromEntries(stated.map((l) => [l.id, l.value])));
  });

  it('is the file the pull writes, comments and all', () => {
    expect(read('limits.ts').replaceAll('\r\n', '\n'), 'run `npm run conformance:pull`').toBe(limitsSource(suite));
  });

  it('documents every value where it is declared', () => {
    const source = read('limits.ts');
    for (const { id } of stated) {
      expect(source, `${id} has no JSDoc`).toMatch(new RegExp(`\\*/\\s*\\n\\s*${id}:`));
    }
  });

  // The types say the limits in words, so an editor shows them on hover. Each phrase is built from
  // LIMITS: change a value and the phrase that still has the old one fails here.
  it.each([
    ['AddonHttp', `${LIMITS.httpPerMinute} requests a minute`],
    ['AddonHttp', `${LIMITS.httpRequestsPerCall - 1} redirects`],
    ['HttpRequestOptions', `${LIMITS.httpRequestSeconds} at most`],
    ['HttpRequestOptions', `${LIMITS.httpRequestBytes / 1048576} MB`],
    ['HttpResponse', `${LIMITS.httpResponseBytes / 1048576} MB`],
    ['AddonEntities', `${LIMITS.entitiesPerMinute.toLocaleString('en-US')} calls a minute`],
    ['AddonEntities', `${LIMITS.entityBatch} entities`],
    ['EntityListFilter', `${LIMITS.entityListDefault} `],
    ['EntityListFilter', `${LIMITS.entityListMax} at most`],
    ['AddonEntityInput', `${LIMITS.entityIdLength} characters`],
    ['AddonEntityInput', `${LIMITS.entityNameBytes} bytes`],
    ['AddonEntityInput', `${LIMITS.entityDescriptionBytes.toLocaleString('en-US')} bytes`],
    ['AddonEntityInput', `${LIMITS.entityTags} tags`],
    ['AddonEntityInput', `${LIMITS.entityLinks} links`],
    ['AddonDocs', `${LIMITS.docBatch} documents and ${LIMITS.docBatchBytes / 1048576} MB of text a call`],
    ['AddonDocs', `up to ${LIMITS.docsPerInstallation.toLocaleString('en-US')} documents and ${LIMITS.docsTextMb} MB of text`],
    ['AddonDocs', `${LIMITS.entitiesPerMinute.toLocaleString('en-US')} calls a minute`],
    ['AddonDocInput', `up to ${LIMITS.docBodyBytes / 1024} KB`],
    ['AddonDocInput', '`id` and `title` ' + `${LIMITS.docTitleLength} characters`],
    ['AddonDocInput', `\`url\` ${LIMITS.docUrlLength.toLocaleString('en-US')}`],
    ['AddonDocInput', `${LIMITS.docNames} names each`],
    ['OwnDocPage', `${LIMITS.docListDefault} unless you say otherwise, and at most ${LIMITS.docListMax}`],
    ['AddonState', `${LIMITS.stateKeys} keys`],
    ['AddonState', `${LIMITS.stateKeyLength} characters`],
    ['AddonState', `${LIMITS.stateValueBytes / 1024} KB`],
    ['AddonSecrets', `${LIMITS.secretKeyBytes} bytes`],
    ['AddonSecrets', `${LIMITS.secretsPerMinute.toLocaleString('en-US')} reads a minute`],
    ['AddonLogger', `${LIMITS.logLinesPerRun.toLocaleString('en-US')} lines`],
    ['AddonLogger', `${LIMITS.logMessageBytes.toLocaleString('en-US')} bytes`],
    ['AddonLogger', `${LIMITS.logFields} fields`],
    ['RouteRequest', `${LIMITS.routeBodyBytes / 1048576} MB`],
    ['RouteResponse', `${LIMITS.routeAnswerHeaders} headers`],
    ['WebhookRequest', `${LIMITS.webhookBodyBytes / 1048576} MB`],
    ['SyncResult', `${LIMITS.syncSeconds} seconds`],
    ['SyncResult', `${LIMITS.failedSyncsToSwitchOff} scheduled syncs`],
  ])('the JSDoc of %s says "%s"', (name, phrase) => {
    const types = read('types.ts');
    const at = types.search(new RegExp(`export (interface|type) ${name}\\b`));
    expect(at, `${name} isn't in types.ts`).toBeGreaterThan(-1);
    // The comment right above the declaration, and the body up to the next exported declaration.
    const before = types.lastIndexOf('/**', at);
    const next = types.indexOf('\nexport ', at + 1);
    // A phrase may run over a line of the comment: read the comment as one line of text.
    const text = types.slice(before, next === -1 ? undefined : next).replace(/\r?\n\s*\*\s?/g, ' ');
    expect(text).toContain(phrase);
  });
});

describe('the mock holds a test to LIMITS', () => {
  const manifest = {
    schemaVersion: 1,
    kind: 'addon',
    metadata: { slug: 'limits', name: 'Limits', version: '1.0.0', description: 'd', author: { name: 'a' }, category: 'integrations', tier: 'free' },
    addon: { tier: 'scripted', permissions: { shoehorn: ['entities:read', 'entities:write', 'secrets:read'] } },
  };
  const validation = (run: () => unknown): void => {
    try {
      run();
    } catch (e) {
      expect(isAddonError(e) && e.code).toBe('VALIDATION');
      return;
    }
    throw new Error('it should have thrown');
  };

  it('state: as many keys as LIMITS.stateKeys, and not one more', () => {
    const { ctx } = createMockCtx({ manifest });
    for (let i = 0; i < LIMITS.stateKeys; i++) ctx.state.set(`k${i}`, i);
    validation(() => ctx.state.set('one-more', 1));
    ctx.state.set('k0', 'written over');
  });

  it('state: a value of LIMITS.stateValueBytes as JSON, and not a byte more', () => {
    const { ctx } = createMockCtx({ manifest });
    ctx.state.set('fits', 'x'.repeat(LIMITS.stateValueBytes - 2));
    validation(() => ctx.state.set('over', 'x'.repeat(LIMITS.stateValueBytes - 1)));
  });

  it('state: a key of LIMITS.stateKeyLength characters, and not one more', () => {
    const { ctx } = createMockCtx({ manifest });
    ctx.state.set('k'.repeat(LIMITS.stateKeyLength), 1);
    validation(() => ctx.state.set('k'.repeat(LIMITS.stateKeyLength + 1), 1));
  });

  it('entities: LIMITS.entityBatch in one upsertMany, and not one more', () => {
    const { ctx } = createMockCtx({ manifest });
    const many = (n: number) => Array.from({ length: n }, (_, i) => ({ serviceId: `limits:e${i}`, name: `E${i}`, type: 'service' as const }));
    expect(ctx.entities.upsertMany(many(LIMITS.entityBatch)).created).toBe(LIMITS.entityBatch);
    validation(() => ctx.entities.upsertMany(many(LIMITS.entityBatch + 1)));
  });

  it('entities: list gives LIMITS.entityListDefault, and LIMITS.entityListMax when asked for more', () => {
    const { ctx } = createMockCtx({ manifest });
    for (let from = 0; from < 120; from += LIMITS.entityBatch) {
      ctx.entities.upsertMany(Array.from({ length: Math.min(LIMITS.entityBatch, 120 - from) }, (_, i) => ({ serviceId: `limits:e${from + i}`, name: `E${from + i}`, type: 'service' as const })));
    }
    expect(ctx.entities.list().entities).toHaveLength(LIMITS.entityListDefault);
    expect(ctx.entities.list({ limit: 500 }).entities).toHaveLength(LIMITS.entityListMax);
  });

  it('entities: names, tags and links as long and as many as LIMITS says', () => {
    const { ctx } = createMockCtx({ manifest });
    const entity = { serviceId: 'limits:one', name: 'n'.repeat(LIMITS.entityNameBytes), type: 'service' as const };
    ctx.entities.upsert({ ...entity, tags: Array.from({ length: LIMITS.entityTags }, (_, i) => `t${i}`) });
    validation(() => ctx.entities.upsert({ ...entity, name: 'n'.repeat(LIMITS.entityNameBytes + 1) }));
    validation(() => ctx.entities.upsert({ ...entity, tags: Array.from({ length: LIMITS.entityTags + 1 }, (_, i) => `t${i}`) }));
    validation(() => ctx.entities.upsert({ ...entity, links: Array.from({ length: LIMITS.entityLinks + 1 }, (_, i) => ({ name: `l${i}`, url: 'https://example.com' })) }));
  });

  it('secrets: a key of LIMITS.secretKeyBytes, and not a byte more', () => {
    const { ctx } = createMockCtx({ manifest });
    expect(ctx.secrets.get('k'.repeat(LIMITS.secretKeyBytes))).toBe('');
    validation(() => ctx.secrets.get('k'.repeat(LIMITS.secretKeyBytes + 1)));
  });

  it('log: a message is cut at LIMITS.logMessageBytes', () => {
    const { ctx, logs } = createMockCtx({ manifest });
    ctx.log.info('m'.repeat(LIMITS.logMessageBytes + 100));
    const [line] = logs;
    expect(line?.message.startsWith('m'.repeat(LIMITS.logMessageBytes))).toBe(true);
    expect(line?.message).not.toContain('m'.repeat(LIMITS.logMessageBytes + 1));
  });
});

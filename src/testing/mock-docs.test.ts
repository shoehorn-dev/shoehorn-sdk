// ctx.docs in the mock: what the conformance suite can't show, because it is the test's side of it
// or takes thousands of documents. Which documents are refused, and why, is in conformance/scenarios/docs.
import { describe, expect, it } from 'vitest';
import type { AddonDocInput } from '../backend/types.js';
import { LIMITS } from '../backend/limits.js';
import { createMockCtx, type MockCtxOptions } from './index.js';

const manifest = { metadata: { slug: 'wiki' }, addon: { permissions: { shoehorn: ['docs:write'] } } };
const mock = (options: Partial<MockCtxOptions> = {}) => createMockCtx({ manifest, ...options });

function doc(id: string, more: Partial<AddonDocInput> = {}): AddonDocInput {
  return { id, title: `Page ${id}`, body: 'text', url: `https://wiki.example.com/${id}`, ...more };
}

describe('ctx.docs in the mock', () => {
  it('starts with the documents of earlier runs', () => {
    const { ctx, storedDocs } = mock({ docs: [doc('b', { updatedAt: '2026-12-30T10:00:00Z' }), doc('a')] });
    expect(ctx.docs.listMine()).toEqual({
      documents: [
        { id: 'a', title: 'Page a', url: 'https://wiki.example.com/a', updatedAt: null },
        { id: 'b', title: 'Page b', url: 'https://wiki.example.com/b', updatedAt: '2026-12-30T10:00:00.000Z' },
      ],
      next: null,
    });
    expect(ctx.docs.upsertMany([doc('a')]).unchanged).toBe(1);
    ctx.docs.delete('b');
    expect(storedDocs().map(d => d.id)).toEqual(['a']);
  });

  it('refuses to start with a document an addon can not have written', () => {
    expect(() => mock({ docs: [doc('a'), doc('b', { url: 'wiki/b' })] })).toThrow(
      "createMockCtx: docs[1] isn't a document an addon can have written: ctx.docs.upsertMany: url has to start with https:// or http:// and a host",
    );
  });

  it('shows what is stored: values as Shoehorn keeps them, and only the fields that have one', () => {
    const { ctx, storedDocs } = mock();
    ctx.docs.upsertMany([
      doc('1', { title: ' Night shifts ', updatedAt: '2026-12-30T10:00:00+02:00', category: 'Runbook', entities: ['payments-api', ' payments-api '], teams: [], tags: ['oncall'] }),
      doc('2', { category: '' }),
    ]);
    expect(storedDocs()).toEqual([
      {
        id: '1', title: 'Night shifts', body: 'text', url: 'https://wiki.example.com/1',
        updatedAt: '2026-12-30T08:00:00.000Z', category: 'runbook', entities: ['payments-api'], tags: ['oncall'],
      },
      { id: '2', title: 'Page 2', body: 'text', url: 'https://wiki.example.com/2' },
    ]);
  });

  it('hands out copies, and keeps none of what the addon passed', () => {
    const { ctx, storedDocs } = mock();
    const sent = doc('1', { tags: ['a'] });
    ctx.docs.upsertMany([sent]);
    sent.tags!.push('b');
    storedDocs()[0].tags!.push('c');
    expect(storedDocs()[0].tags).toEqual(['a']);
  });

  it('sees a change smaller than a millisecond, as Shoehorn does', () => {
    const { ctx } = mock({ docs: [doc('1', { updatedAt: '2026-12-30T10:00:00.1234Z' })] });
    expect(ctx.docs.upsertMany([doc('1', { updatedAt: '2026-12-30T10:00:00.12340Z' })]).unchanged).toBe(1);
    expect(ctx.docs.upsertMany([doc('1', { updatedAt: '2026-12-30T10:00:00.1235Z' })]).updated).toBe(1);
  });

  it('captures every call, also one that is refused, until reset()', () => {
    const { ctx, docOps, reset, storedDocs } = mock();
    const batch = [doc('1')];
    ctx.docs.upsertMany(batch);
    ctx.docs.listMine({ limit: 5 });
    expect(() => ctx.docs.delete('2')).toThrow('the addon has no document "2"');
    expect(docOps).toEqual([
      { op: 'upsertMany', args: batch },
      { op: 'listMine', args: { limit: 5 } },
      { op: 'delete', args: '2' },
    ]);
    reset();
    expect(docOps).toEqual([]);
    expect(storedDocs()).toHaveLength(1);
  });

  it('is empty after resetAll(), its room for text too', () => {
    const { ctx, resetAll, storedDocs } = mock({ docs: [doc('1')] });
    resetAll();
    expect(storedDocs()).toEqual([]);
    expect(ctx.docs.upsertMany([doc('1')]).created).toBe(1);
  });

  it('needs docs:write, and no scope for entities gives it', () => {
    const { ctx, docOps } = createMockCtx({
      manifest: { metadata: { slug: 'wiki' }, addon: { permissions: { shoehorn: ['entities:admin', 'entities:write'] } } },
      docs: [doc('1')],
    });
    for (const call of [() => ctx.docs.upsertMany([]), () => ctx.docs.listMine(), () => ctx.docs.delete('1')]) {
      expect(call).toThrow(expect.objectContaining({ code: 'PERMISSION_DENIED', message: 'addon does not have docs:write permission' }));
    }
    expect(docOps).toHaveLength(3);
  });

  it('keeps LIMITS.docsPerInstallation documents, and still writes over one it has', () => {
    const { ctx } = mock({ docs: Array.from({ length: LIMITS.docsPerInstallation }, (_, i) => doc(`d${i}`)) });
    const { created, updated, failed } = ctx.docs.upsertMany([doc('new'), doc('d0', { title: 'Other' })]);
    expect([created, updated]).toEqual([0, 1]);
    expect(failed).toEqual([
      { index: 0, id: 'new', code: 'VALIDATION', error: 'the addon has 5000 documents, and that is the most. Delete some first' },
    ]);
    ctx.docs.delete('d1');
    expect(ctx.docs.upsertMany([doc('new')]).created).toBe(1);
  });

  it('keeps LIMITS.docsTextMb of text, and makes room when a document shrinks or goes', () => {
    const body = 'x'.repeat(LIMITS.docBodyBytes);
    const full = (LIMITS.docsTextMb * 1048576) / LIMITS.docBodyBytes;
    const { ctx, resetAll } = mock({ docs: Array.from({ length: full }, (_, i) => doc(`d${i}`, { body })) });
    const { created, failed } = ctx.docs.upsertMany([doc('one byte', { body: 'x' }), doc('empty', { body: '' })]);
    expect(created).toBe(1);
    expect(failed).toEqual([
      {
        index: 0, id: 'one byte', code: 'VALIDATION',
        error: "the addon's documents would hold more than 100 MB of text, and that is the most. Delete some first",
      },
    ]);
    expect(ctx.docs.upsertMany([doc('d0', { body: body.slice(1) }), doc('one byte', { body: 'x' })])).toMatchObject({ created: 1, updated: 1 });
    ctx.docs.delete('d1');
    expect(ctx.docs.upsertMany([doc('more', { body })]).created).toBe(1);
    expect(ctx.docs.upsertMany([doc('too much', { body: 'x' })]).failed).toHaveLength(1);
    resetAll();
    expect(ctx.docs.upsertMany([doc('again', { body })]).created).toBe(1);
  });

  it('counts the names a document carries as text, in bytes, and gives them back', () => {
    const body = 'x'.repeat(LIMITS.docBodyBytes);
    const full = (LIMITS.docsTextMb * 1048576) / LIMITS.docBodyBytes;
    const stored = Array.from({ length: full }, (_, i) => doc(`d${i}`, { body }));
    stored[0] = doc('d0', { body: body.slice(5) });
    const { ctx } = mock({ docs: stored });
    const names = { body: '', entities: ['é'], teams: ['ab'], tags: ['c'] };
    expect(ctx.docs.upsertMany([doc('names', names), doc('no room', { body: 'x' })])).toMatchObject({
      created: 1, failed: [{ index: 1 }],
    });
    expect(ctx.docs.upsertMany([doc('names', { ...names, tags: [] }), doc('room', { body: 'x' })])).toMatchObject({
      created: 1, updated: 1, failed: [],
    });
  });

  it('answers a url with its scheme in small letters', () => {
    const { ctx } = mock();
    ctx.docs.upsertMany([doc('a', { url: 'HTTPS://Wiki.example.com/A' })]);
    expect(ctx.docs.listMine().documents[0].url).toBe('https://Wiki.example.com/A');
    expect(ctx.docs.upsertMany([doc('a', { url: 'https://Wiki.example.com/A' })]).unchanged).toBe(1);
  });

  it('counts characters and not bytes, and takes each limit itself', () => {
    const { ctx, storedDocs } = mock();
    const flags = '\u{1F3F4}'.repeat(LIMITS.docIdLength);
    const names = Array.from({ length: LIMITS.docNames }, (_, i) => 'é'.repeat(LIMITS.docNameLength - 2) + String(i).padStart(2, '0'));
    const longest = doc(flags, { title: 'é'.repeat(LIMITS.docTitleLength), category: 'c'.repeat(LIMITS.docCategoryLength), tags: names });
    expect(ctx.docs.upsertMany([longest])).toMatchObject({ created: 1, failed: [] });
    expect(storedDocs()[0].tags).toEqual(names);
    expect(ctx.docs.upsertMany([{ ...longest, title: '' }]).failed[0].id).toBe(flags);
    expect(ctx.docs.upsertMany([{ ...longest, category: `${longest.category}c` }]).failed[0].error).toContain('has at most');
  });

  it.each(['\u0130nfra', '\u212Aubernetes'])('refuses the category %s, which only has letters a to z in lower case', category => {
    expect(mock().ctx.docs.upsertMany([doc('1', { category })]).failed[0].error).toContain('letters a to z');
  });

  it('lists what was refused in the order of the call, whatever the reason', () => {
    const { ctx } = mock({ docs: Array.from({ length: LIMITS.docsPerInstallation }, (_, i) => doc(`d${i}`)) });
    const { failed } = ctx.docs.upsertMany([doc('no room'), doc('no title', { title: '' }), doc('no room either')]);
    expect(failed.map(f => f.index)).toEqual([0, 1, 2]);
  });

  it('lists LIMITS.docListDefault, and LIMITS.docListMax when asked for more', () => {
    const { ctx } = mock({ docs: Array.from({ length: 120 }, (_, i) => doc(`d${i}`)) });
    expect(ctx.docs.listMine().documents).toHaveLength(LIMITS.docListDefault);
    expect(ctx.docs.listMine({ limit: 500 }).documents).toHaveLength(LIMITS.docListMax);
  });
});

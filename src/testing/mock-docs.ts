import type { AddonError } from '../backend/errors.js';
import { LIMITS } from '../backend/limits.js';
import type { AddonDocInput, AddonDocs, DocBatchResult, OwnDocPage } from '../backend/types.js';
import { type Json, objectArg, onlyFields, readOwnPageArg, readTextArg, textArg, textListArg, viaJson } from './arg-types.js';
import { hostError } from './host-error.js';
import { readPageLink } from './network.js';
import { byCharacter, byteLength, characterCount, cutText } from './text.js';

// ctx.docs in the mock. The platform's half is internal/addons/host_docs.go, with the same rules in
// the same order and the same messages.

const UPSERT = 'ctx.docs.upsertMany';
const TEXT_FIELDS = ['id', 'title', 'body', 'url', 'updatedAt', 'category'] as const;
const NAME_FIELDS = ['entities', 'teams', 'tags'] as const;
/** How much of a wrong category or time a message shows, in bytes. */
const MAX_VALUE_SHOWN = 64;
/** What an id of the most characters takes at most, in bytes: a longer one is cut where it is shown. */
const MAX_ID_SHOWN = LIMITS.docIdLength * 4;

interface Doc {
  id: string;
  title: string;
  body: string;
  url: string;
  /** `at` is what `listMine` answers. `exact` also has what is smaller than a millisecond. */
  updatedAt: { at: string; exact: string } | null;
  category: string;
  entities: string[];
  teams: string[];
  tags: string[];
}

function refused(why: string): AddonError {
  return hostError('VALIDATION', `${UPSERT}: ${why}`);
}

/** Without the white space around it, as Go sees white space: `trim()` differs in two characters. */
function trimmed(text: string): string {
  return text.replace(/^(?:(?!\uFEFF)[\s\u0085])+|(?:(?!\uFEFF)[\s\u0085])+$/g, '');
}

function checkName(what: string, value: string, most: number, each = ''): void {
  if (characterCount(value) > most) throw refused(`${what} has at most ${most} characters${each}`);
  if (/\p{Cc}/u.test(value)) throw refused(`${what} can't hold control characters`);
}

/** The url as Shoehorn stores it: with its scheme in lower case. */
function readDocUrl(url: string): string {
  if (url === '') throw refused('a document needs the url of its page');
  checkName('url', url, LIMITS.docUrlLength);
  const link = readPageLink(url);
  if (link === 'bad escape') throw refused("url has a percent escape that can't be read. Write a percent sign as %25");
  if (link === null) throw refused('url has to start with https:// or http:// and a host');
  if (link.hasUser) throw refused("url can't carry a user name or password");
  return link.link;
}

// RFC 3339 as Go reads it: an hour may have one digit, and a comma may start the fraction.
const TIME = /^(\d{4}-\d\d-\d\d)T(\d{1,2})(:\d\d:\d\d)(?:[.,](\d+))?(?:Z|([+-])(\d\d):(\d\d))$/;
const LAST_TIME = Date.parse('9999-12-31T23:59:59Z');

function readTime(text: string): Doc['updatedAt'] {
  if (text === '') return null;
  const wrong = refused(
    'updatedAt has to be a time such as 2026-12-30T10:00:00Z, which new Date(value).toISOString() writes. ' +
      `Got ${JSON.stringify(cutText(text, MAX_VALUE_SHOWN))}`,
  );
  const read = TIME.exec(text);
  if (read === null) throw wrong;
  const [, day, hour, minutes, fraction = '', sign, zoneHours = '0', zoneMinutes = '0'] = read;
  const written = `${day}T${hour.padStart(2, '0')}${minutes}`;
  const local = new Date(`${written}Z`);
  // A day a month doesn't have becomes one of the next month in JavaScript, or no time at all.
  if (Number.isNaN(local.getTime()) || local.toISOString().slice(0, 19) !== written) throw wrong;
  if (Number(zoneHours) > 24 || Number(zoneMinutes) > 60) throw wrong;
  const east = (Number(zoneHours) * 60 + Number(zoneMinutes)) * 60_000 * (sign === '-' ? -1 : 1);
  const time = local.getTime() - east;
  if (time < 0 || time > LAST_TIME) throw wrong;
  const seconds = new Date(time).toISOString().slice(0, 19);
  return {
    at: `${seconds}.${fraction.slice(0, 3).padEnd(3, '0')}Z`,
    exact: `${seconds}.${fraction.slice(0, 9).replace(/0+$/, '')}`,
  };
}

function readCategory(category: string): string {
  if (category === '') return '';
  const name = trimmed(category);
  if (byteLength(name) > LIMITS.docCategoryLength || !/^[A-Za-z0-9./-][A-Za-z0-9._/-]*$/.test(name)) {
    throw refused(
      `category ${JSON.stringify(cutText(category, MAX_VALUE_SHOWN))} can only hold letters a to z, digits, dots, slashes, hyphens ` +
        `and underscores, can't start with an underscore, and has at most ${LIMITS.docCategoryLength} characters`,
    );
  }
  return name.toLowerCase();
}

function readNames(what: string, value: Json | undefined): string[] {
  const names = textListArg(UPSERT, what, value) ?? [];
  if (names.length > LIMITS.docNames) throw refused(`${what} has at most ${LIMITS.docNames}`);
  const kept = names.map(given => {
    const name = trimmed(given);
    if (name === '') throw refused(`${what} can't hold an empty one`);
    checkName(what, name, LIMITS.docNameLength, ' each');
    return name;
  });
  return [...new Set(kept)];
}

/** Reads and checks one document. `partial` is what was read of the id before it was refused. */
function readDoc(value: Json | undefined, partial: { id: string }): Doc {
  const fields = objectArg(UPSERT, 'the document', value) ?? {};
  const text = {} as Record<(typeof TEXT_FIELDS)[number], string>;
  for (const name of TEXT_FIELDS) {
    text[name] = textArg(UPSERT, name, fields[name]);
    if (name === 'id') partial.id = text.id;
  }
  onlyFields(UPSERT, 'a document', fields, [...TEXT_FIELDS, ...NAME_FIELDS]);
  const { id, body } = text;
  const title = trimmed(text.title);

  if (id === '') throw refused('a document needs an id');
  if (title === '') throw refused('a document needs a title');
  if (fields.body === undefined || fields.body === null) throw refused('a document needs a body. An empty one is ""');
  if ((title + body).includes('\u0000')) throw refused("a document can't hold the character U+0000");
  const size = byteLength(body);
  if (size > LIMITS.docBodyBytes) throw refused(`body is ${size} bytes, and ${LIMITS.docBodyBytes} is the most`);
  if (characterCount(title) > LIMITS.docTitleLength) throw refused(`title has at most ${LIMITS.docTitleLength} characters`);
  checkName('id', id, LIMITS.docIdLength);
  const url = readDocUrl(text.url);
  const updatedAt = readTime(text.updatedAt);
  const category = readCategory(text.category);
  const [entities, teams, tags] = NAME_FIELDS.map(name => readNames(name, fields[name]));
  return { id, title, body, url, updatedAt, category, entities, teams, tags };
}

/** What a document takes of `LIMITS.docsTextMb` and `LIMITS.docBatchBytes`: the names it holds count too. */
function textSize({ body, entities, teams, tags }: Doc): number {
  return [body, ...entities, ...teams, ...tags].reduce((bytes, text) => bytes + byteLength(text), 0);
}

function sameDoc(a: Doc, b: Doc): boolean {
  const values = (doc: Doc): string =>
    JSON.stringify([doc.title, doc.body, doc.url, doc.updatedAt?.exact, doc.category, doc.entities, doc.teams, doc.tags]);
  return values(a) === values(b);
}

/** A document as a test looks at it: the fields that hold something, and no others. */
function visible(doc: Doc): AddonDocInput {
  const shown: AddonDocInput = { id: doc.id, title: doc.title, body: doc.body, url: doc.url };
  if (doc.updatedAt !== null) shown.updatedAt = doc.updatedAt.at;
  if (doc.category !== '') shown.category = doc.category;
  for (const name of NAME_FIELDS) {
    if (doc[name].length !== 0) shown[name] = [...doc[name]];
  }
  return shown;
}

/** A captured `ctx.docs` operation. */
export interface CapturedDocOp {
  /** The type of operation performed. */
  op: 'upsertMany' | 'listMine' | 'delete';
  /** What was passed: the array of documents, the page, or the id. */
  args: unknown;
}

export interface MockDocs {
  api: AddonDocs;
  ops: CapturedDocOp[];
  stored(): AddonDocInput[];
  clear(): void;
}

/**
 * The documents of one addon, in memory. `needsScope` throws when the manifest doesn't ask for
 * `docs:write`, and `beforeWrite` while the addon answers a read.
 */
export function mockDocs(seeds: AddonDocInput[], needsScope: () => void, beforeWrite: (call: string) => void): MockDocs {
  const docs = new Map<string, Doc>();
  const ops: CapturedDocOp[] = [];
  let textBytes = 0;
  const inOrder = (): Doc[] => [...docs.values()].sort((a, b) => byCharacter(a.id, b.id));

  /** Stores a document, or throws when the addon has no room for it. */
  function save(doc: Doc): 'created' | 'updated' | 'unchanged' {
    const was = docs.get(doc.id);
    if (was !== undefined && sameDoc(was, doc)) return 'unchanged';
    const more = textSize(doc) - (was === undefined ? 0 : textSize(was));
    if (was === undefined && docs.size >= LIMITS.docsPerInstallation) {
      throw hostError('VALIDATION', `the addon has ${LIMITS.docsPerInstallation} documents, and that is the most. Delete some first`);
    }
    if (more > 0 && textBytes + more > LIMITS.docsTextMb * 1048576) {
      throw hostError(
        'VALIDATION',
        `the addon's documents would hold more than ${LIMITS.docsTextMb} MB of text, and that is the most. Delete some first`,
      );
    }
    textBytes += more;
    docs.set(doc.id, doc);
    return was === undefined ? 'created' : 'updated';
  }

  seeds.forEach((seed, i) => {
    try {
      save(readDoc(viaJson(UPSERT, 'the document', seed), { id: '' }));
    } catch (e) {
      throw new Error(`createMockCtx: docs[${i}] isn't a document an addon can have written: ${(e as Error).message}`);
    }
  });

  const api: AddonDocs = {
    upsertMany: (batch: AddonDocInput[]): DocBatchResult => {
      ops.push({ op: 'upsertMany', args: batch });
      needsScope();
      const sent = viaJson(UPSERT, 'the documents', batch);
      if (!Array.isArray(sent)) throw hostError('VALIDATION', `${UPSERT} takes an array of documents`);
      if (sent.length > LIMITS.docBatch) {
        throw hostError('VALIDATION', `${UPSERT} takes at most ${LIMITS.docBatch} documents, and got ${sent.length}`);
      }
      const result: DocBatchResult = { created: 0, updated: 0, unchanged: 0, failed: [] };
      const refuse = (index: number, id: string, e: unknown): void => {
        const { code, message } = e as AddonError;
        result.failed.push({ index, id: cutText(id, MAX_ID_SHOWN), code, error: message });
      };

      // Everything is read before anything is written: the text of the whole call has a limit.
      const valid = new Map<string, { index: number; doc: Doc }>();
      sent.forEach((item, index) => {
        const read = { id: '' };
        try {
          const doc = readDoc(item, read);
          if (valid.has(doc.id)) throw hostError('VALIDATION', 'an earlier document in this call has the same id');
          valid.set(doc.id, { index, doc });
        } catch (e) {
          refuse(index, read.id, e);
        }
      });
      const bytes = [...valid.values()].reduce((sum, { doc }) => sum + textSize(doc), 0);
      if (bytes > LIMITS.docBatchBytes) {
        throw refused(`the documents hold ${bytes} bytes of text, and ${LIMITS.docBatchBytes} is the most in one call`);
      }
      if (valid.size > 0) beforeWrite(UPSERT);
      for (const { index, doc } of valid.values()) {
        try {
          result[save(doc)] += 1;
        } catch (e) {
          refuse(index, doc.id, e);
        }
      }
      result.failed.sort((a, b) => a.index - b.index);
      return result;
    },

    listMine: (page?: OwnDocPage) => {
      ops.push({ op: 'listMine', args: page });
      needsScope();
      const { after = '', limit = 0 } = readOwnPageArg('ctx.docs.listMine', page);
      const found = inOrder().filter(doc => byCharacter(doc.id, after) > 0);
      const shown = found.slice(0, limit > 0 ? Math.min(limit, LIMITS.docListMax) : LIMITS.docListDefault);
      return {
        documents: shown.map(({ id, title, url, updatedAt }) => ({ id, title, url, updatedAt: updatedAt?.at ?? null })),
        next: found.length > shown.length ? shown.at(-1)!.id : null,
      };
    },

    delete: (id: string) => {
      const call = 'ctx.docs.delete';
      ops.push({ op: 'delete', args: id });
      needsScope();
      const key = readTextArg(call, 'id', id);
      if (key === '') throw hostError('VALIDATION', `${call}: an id is required`);
      if (key.includes('\u0000')) throw hostError('VALIDATION', `${call}: id can't hold control characters`);
      beforeWrite(call);
      const doc = docs.get(key);
      if (doc === undefined) {
        throw hostError('NOT_FOUND', `${call}: the addon has no document ${JSON.stringify(cutText(key, MAX_ID_SHOWN))}`);
      }
      textBytes -= textSize(doc);
      docs.delete(key);
      return { status: 'deleted' };
    },
  };

  return {
    api,
    ops,
    stored: () => inOrder().map(visible),
    clear() {
      docs.clear();
      textBytes = 0;
    },
  };
}

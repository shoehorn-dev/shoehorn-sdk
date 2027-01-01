import { LIMITS } from '../backend/limits.js';
import { byCharacter, byteLength, characterCount } from './text.js';

// What Shoehorn does with a question before and after handleRead (internal/addons/ask.go and
// internal/addonread in the platform), with the same codes and messages.

/** The reads of a manifest: by name, each with its parameters and whether they are required. */
export type ReadRules = Map<string, Map<string, boolean>>;

type Dict = Record<string, unknown>;

const readName = /^[a-z](?:[a-z0-9-]{0,62}[a-z0-9])?$/;
const LONGEST_NAME = 64;
const paramName = /^[A-Za-z][A-Za-z0-9_-]{0,63}$/;

function isDict(value: unknown): value is Dict {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function checkDescription(at: string, value: unknown): void {
  if (typeof value !== 'string' || value === '') throw new Error(`createMockCtx: ${at}.description is required.`);
  const length = characterCount(value);
  if (length > LIMITS.readDescriptionLength) {
    throw new Error(`createMockCtx: ${at}.description can be up to ${LIMITS.readDescriptionLength} characters (got ${length}).`);
  }
}

function entriesOf(at: string, value: unknown, most: number, what: string): Array<[string, Dict]> {
  if (value === undefined || value === null) return [];
  if (!isDict(value)) throw new Error(`createMockCtx: ${at} has to be an object.`);
  const entries = Object.entries(value).sort(([a], [b]) => byCharacter(a, b));
  if (entries.length > most) throw new Error(`createMockCtx: ${at} can hold up to ${most} ${what} (got ${entries.length}).`);
  return entries.map(([name, entry]) => [name, isDict(entry) ? entry : {}]);
}

function checkFields(at: string, value: Dict, fields: string[]): void {
  const odd = Object.keys(value).find(key => !fields.includes(key));
  if (odd !== undefined) throw new Error(`createMockCtx: ${at} has no field ${JSON.stringify(odd)}. It has: ${fields.join(', ')}.`);
}

/** Reads `addon.reads`, and throws for what Shoehorn refuses to publish. */
export function readReads(reads: unknown): ReadRules {
  const rules: ReadRules = new Map();
  for (const [name, read] of entriesOf('addon.reads', reads, LIMITS.reads, 'reads')) {
    if (!readName.test(name)) {
      throw new Error(
        `createMockCtx: addon.reads has a read named ${JSON.stringify(name)}. A name is 1 to 64 lowercase letters (a to z), digits and hyphens, starts with a letter and doesn't end with a hyphen.`,
      );
    }
    const at = `addon.reads.${name}`;
    checkFields(at, read, ['description', 'params']);
    checkDescription(at, read.description);
    const params = new Map<string, boolean>();
    for (const [param, declared] of entriesOf(`${at}.params`, read.params, LIMITS.readParams, 'parameters')) {
      if (!paramName.test(param)) {
        throw new Error(
          `createMockCtx: ${at}.params has a parameter named ${JSON.stringify(param)}. A name is 1 to 64 letters (a to z), digits, hyphens and underscores, and starts with a letter.`,
        );
      }
      const atParam = `${at}.params.${param}`;
      checkFields(atParam, declared, ['description', 'required']);
      checkDescription(atParam, declared.description);
      const required = declared.required ?? false;
      if (typeof required !== 'boolean') throw new Error(`createMockCtx: ${atParam}.required has to be true or false.`);
      params.set(param, required);
    }
    rules.set(name, params);
  }
  return rules;
}

/** What whoever asks gets in place of an answer: REST's code and message, and how the addon failed. */
function noAnswer(code: 'ADDON_NO_READ' | 'INVALID_INPUT' | 'ADDON_502', message: string, reason?: 'too_large'): Error {
  return Object.assign(new Error(message), { code }, reason === undefined ? {} : { reason });
}

/** A name as Shoehorn says it in a message: nothing bounds what somebody sends. */
function shortName(name: string): string {
  return JSON.stringify(characterCount(name) > LONGEST_NAME ? `${[...name].slice(0, LONGEST_NAME).join('')}...` : name);
}

/** Holds a question against the manifest. It throws before any of the addon's code runs. */
export function checkQuestion(reads: ReadRules, name: string, params: Record<string, string>): void {
  const known = reads.get(name);
  if (known === undefined) {
    throw noAnswer(
      'ADDON_NO_READ',
      reads.size === 0 ? 'This addon has no reads' : `This addon has no read ${shortName(name)}. It has: ${[...reads.keys()].join(', ')}`,
    );
  }
  for (const given of Object.keys(params).sort(byCharacter)) {
    if (!known.has(given)) {
      const takes = known.size === 0 ? 'It takes none' : `It takes: ${[...known.keys()].join(', ')}`;
      throw noAnswer('INVALID_INPUT', `there is no parameter ${shortName(given)}. ${takes}`);
    }
    const value: unknown = params[given];
    if (typeof value !== 'string') throw noAnswer('INVALID_INPUT', `the parameter ${JSON.stringify(given)} has to be text`);
    if (byteLength(value) > LIMITS.readParamBytes) {
      throw noAnswer('INVALID_INPUT', `the parameter ${JSON.stringify(given)} can be up to ${LIMITS.readParamBytes} bytes`);
    }
  }
  for (const [param, required] of known) {
    if (required && !(Object.hasOwn(params, param) && params[param])) throw noAnswer('INVALID_INPUT', `the parameter ${JSON.stringify(param)} is required`);
  }
}

/** An answer as whoever asked gets it: through JSON, `null` for nothing, and refused when it is too large. */
export function readAnswer(answer: unknown): unknown {
  const text = JSON.stringify(answer) as string | undefined;
  if (text === undefined) return null;
  if (byteLength(text) > LIMITS.readAnswerBytes) {
    throw noAnswer('ADDON_502', `The addon's answer is over ${LIMITS.readAnswerBytes / 1024} KB, the most a read can give`, 'too_large');
  }
  return JSON.parse(text);
}

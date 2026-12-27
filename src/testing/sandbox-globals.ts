import { hostError } from './host-error.js';

// Kept from before a test puts sandboxGlobals over them.
const { btoa: encodeBytes, atob: decodeBytes } = globalThis;

/**
 * `btoa` and `atob` as Shoehorn runs them: Base64 of a string's UTF-8 bytes. Node's own encode
 * Latin-1, so `btoa('é')` gives another answer there and `btoa('😀')` throws.
 *
 * @example
 * ```ts
 * Object.assign(globalThis, { ctx }, sandboxGlobals);
 * ```
 */
export const sandboxGlobals: { btoa(s: string): string; atob(s: string): string } = {
  btoa(s: string): string {
    // Shoehorn answers a call without an argument with an empty string.
    if (arguments.length === 0) return '';
    let bytes = '';
    for (const byte of new TextEncoder().encode(String(s))) bytes += String.fromCharCode(byte);
    return encodeBytes(bytes);
  },
  atob(s: string): string {
    let text = String(s).replace(/[ \t\n\f\r]/g, '');
    if (text.length % 4 === 0) text = text.replace(/={1,2}$/, '');
    if (text.length % 4 === 1 || !/^[A-Za-z0-9+/]*$/.test(text)) throw hostError('VALIDATION', "atob: that isn't Base64");
    const bytes = Uint8Array.from(decodeBytes(text), c => c.charCodeAt(0));
    try {
      return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
    } catch {
      throw hostError('VALIDATION', "atob: the decoded bytes aren't UTF-8 text");
    }
  },
};

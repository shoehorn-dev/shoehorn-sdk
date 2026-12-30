import { describe, expect, it } from 'vitest';
import { ErrorCode, isAddonError, type AddonErrorCode } from './index.js';

// The seven codes are what Shoehorn's runtime throws (internal/addons/host_errors.go in the
// platform), and the conformance suite holds the mock to them.

function coded(code: unknown, message = 'x'): Error {
  return Object.assign(new Error(message), { code });
}

describe('ErrorCode', () => {
  it('holds the eight codes, each under its own name', () => {
    expect(ErrorCode).toEqual({
      VALIDATION: 'VALIDATION',
      PERMISSION_DENIED: 'PERMISSION_DENIED',
      NOT_FOUND: 'NOT_FOUND',
      RATE_LIMITED: 'RATE_LIMITED',
      UPSTREAM: 'UPSTREAM',
      RESPONSE_TOO_LARGE: 'RESPONSE_TOO_LARGE',
      CONFLICT: 'CONFLICT',
      INTERNAL: 'INTERNAL',
    });
  });
});

describe('isAddonError', () => {
  it.each(Object.values(ErrorCode))('takes an Error with the code %s', code => {
    const e: unknown = coded(code);
    expect(isAddonError(e)).toBe(true);
    if (isAddonError(e)) {
      const narrowed: AddonErrorCode = e.code;
      expect(narrowed).toBe(code);
    }
  });

  // An addon is built once and runs on every later Shoehorn. A code added after its SDK was
  // bundled has to be an addon error to it too: with a closed list, `if (isAddonError(e))` handled
  // every ctx error on one Shoehorn and let the new one through as a crash on the next.
  it.each(['SOMETHING_NEW', 'QUOTA', 'TOO_MANY_2'])('takes a code a newer Shoehorn added: %s', code => {
    const e: unknown = coded(code);
    expect(isAddonError(e)).toBe(true);
    if (isAddonError(e)) {
      // The type is open: comparing with a known code and falling through to the rest both compile.
      const known: boolean = e.code === ErrorCode.UPSTREAM;
      expect(known).toBe(false);
      expect(e.code).toBe(code);
    }
  });

  it.each<[string, unknown]>([
    ['an error of your own', new Error('mine')],
    ['a code that is not text', coded(42)],
    ['a name every object has', coded('toString')],
    ['a code in another case', coded('upstream')],
    ['an empty code', coded('')],
    ['a sentence for a code', coded('NOT A CODE')],
    ['a code that starts with a digit', coded('404_NOT_FOUND')],
    ['a code it only inherits', Object.create(coded('UPSTREAM')) as Error],
    ['an object that is no Error', { code: 'UPSTREAM', message: 'x' }],
    ['text', 'UPSTREAM'],
    ['null', null],
    ['nothing', undefined],
  ])('refuses %s', (_name, value) => {
    expect(isAddonError(value)).toBe(false);
  });

  it('takes a code your own error class sets, so compare the code before you act on it', () => {
    class JiraDown extends Error {
      code = 'JIRA_DOWN';
    }
    expect(isAddonError(new JiraDown('x'))).toBe(true);
  });
});

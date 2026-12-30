/**
 * The codes on what a `ctx` call, `btoa` or `atob` throws (Shoehorn 0.8.0 and later).
 *
 * Compare the code, not the message: the message is for people and may change between versions.
 * A later Shoehorn may add codes, and an addon built today meets them without being built again.
 * Handle the codes you know and rethrow the rest.
 *
 * @example
 * ```ts
 * try {
 *   ctx.http.request("GET", url);
 * } catch (e) {
 *   if (isAddonError(e) && e.code === ErrorCode.UPSTREAM) {
 *     return { success: false, message: "the API didn't answer, trying again next run" };
 *   }
 *   throw e;
 * }
 * ```
 */
export const ErrorCode = {
  /** The call itself is wrong: a type, a value, a size, a key. Trying again never helps. */
  VALIDATION: 'VALIDATION',
  /** The manifest doesn't allow it, the entity belongs to another source, or the host is refused by whoever runs Shoehorn. */
  PERMISSION_DENIED: 'PERMISSION_DENIED',
  /** What the call names isn't there. */
  NOT_FOUND: 'NOT_FOUND',
  /** The call's turn comes after this run's time limit. Go on in the next run. */
  RATE_LIMITED: 'RATE_LIMITED',
  /** The request went out and failed: DNS, connection, timeout, too many redirects. Trying again may help. */
  UPSTREAM: 'UPSTREAM',
  /**
   * The answer came and is too large: over `LIMITS.httpResponseBytes`, or more than the run's
   * memory holds once it is parsed. The same request fails the same way every time: ask for
   * less, such as a smaller page.
   */
  RESPONSE_TOO_LARGE: 'RESPONSE_TOO_LARGE',
  /** Other runs kept changing the `ctx.state` key that `update()` changes. Nothing was written. Trying again may help. */
  CONFLICT: 'CONFLICT',
  /**
   * Shoehorn failed. Trying again may help; the cause is in Shoehorn's log. A sync that lets it
   * through doesn't count toward switching the addon off.
   */
  INTERNAL: 'INTERNAL',
} as const;

/**
 * A code on what a `ctx` call throws: one of {@link ErrorCode}, or one a later Shoehorn added. The
 * type takes any text, so a comparison with a code you know compiles and a `switch` needs a
 * `default`.
 */
export type AddonErrorCode = (typeof ErrorCode)[keyof typeof ErrorCode] | (string & {});

/**
 * What a `ctx` call throws: an `Error` with a code. `message` and `code` are its own listed
 * properties, so a logged or copied error shows both.
 */
export interface AddonError extends Error {
  code: AddonErrorCode;
}

// A code is upper-case words joined by underscores: UPSTREAM, RESPONSE_TOO_LARGE.
const CODE_SHAPE = /^[A-Z][A-Z0-9_]*$/;

/**
 * Whether `e` is an error with a code, as a `ctx` call, `btoa` and `atob` throw: an `Error` whose
 * own `code` is text in the shape of a code. A code this SDK doesn't list counts, so an addon
 * built today treats a code a later Shoehorn adds as what it is. An error your own code threw
 * gives `false`, unless you gave it a `code` of that shape yourself: compare `e.code` with the
 * codes you handle before you act on it.
 */
export function isAddonError(e: unknown): e is AddonError {
  if (!(e instanceof Error)) return false;
  if (!Object.prototype.hasOwnProperty.call(e, 'code')) return false;
  const code = (e as { code?: unknown }).code;
  return typeof code === 'string' && CODE_SHAPE.test(code);
}

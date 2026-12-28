import type { AddonError, ErrorCode } from '../backend/errors.js';

/**
 * An error as addon code gets it from Shoehorn: an `Error` whose `message` and `code` are its own,
 * listed properties, so `Object.keys(e)` and `JSON.stringify(e)` show both.
 */
export function hostError(code: (typeof ErrorCode)[keyof typeof ErrorCode], message: string): AddonError {
  // Set after the constructor, as Shoehorn's runtime does: one the constructor sets isn't listed.
  const error = new Error() as AddonError;
  error.message = message;
  error.code = code;
  return error;
}

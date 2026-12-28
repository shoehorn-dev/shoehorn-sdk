/**
 * The Shoehorn release whose `ctx` and manifest this SDK describes. The SDK's own version follows
 * it: SDK 0.8.x is for Shoehorn 0.8. The mock is a Shoehorn of this version unless a test says
 * otherwise.
 */
export const SHOEHORN_VERSION = '0.8.0';

// Three numbers of up to six digits, as Shoehorn reads a minShoehornVersion (internal/addoncompat).
const threeNumbers = /^[0-9]{1,6}\.[0-9]{1,6}\.[0-9]{1,6}$/;

/** Whether `version` can be a manifest's `minShoehornVersion`: three numbers, as in `0.8.0`. */
export function validMinimum(version: string): boolean {
  return threeNumbers.test(version);
}

function numbers(version: string): number[] | undefined {
  return threeNumbers.test(version) ? version.split('.').map(Number) : undefined;
}

/**
 * Whether an addon that needs Shoehorn `needs` can't run on Shoehorn `has`. Only the three numbers
 * count, so a release candidate is its release. A `has` that isn't a release, such as the `dev` of
 * a build from source, refuses nothing: it can't tell.
 */
export function needsNewerShoehorn(needs: string, has: string): boolean {
  const want = numbers(needs);
  const got = numbers(has.replace(/^v/, '').split(/[-+]/)[0] ?? '');
  if (want === undefined || got === undefined) return false;
  for (let i = 0; i < want.length; i++) {
    if (want[i] !== got[i]) return (want[i] as number) > (got[i] as number);
  }
  return false;
}

// What a release of this package is called on npm and on GitHub. The publish workflow runs this
// file with the release tag and appends what it prints to the step's outputs.
//
// A version without a prerelease part goes under npm's `latest`. A prerelease goes under the name
// its version carries (0.8.0-beta.1 goes under `beta`). It goes under `next` when it carries no
// name, or one that would move the tag people install from, or one npm reads as a version.
//
// The SDK's version follows Shoehorn's: `^0.8.0` is the SDK for Shoehorn 0.8, and the range that
// `shoehorn addon init` writes counts on it. A version with another major or minor than the
// Shoehorn this SDK describes isn't published.
import { existsSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const VERSION = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?$/;

/** Where the SDK says which Shoehorn it describes. */
const SHOEHORN_VERSION_FILE = 'src/testing/shoehorn-version.ts';

/**
 * @param {string} version package.json's version
 * @param {string} tag the release tag, which has to be `v` and that version
 * @param {string} [shoehornVersion] the Shoehorn this SDK describes. Given, the version has to
 *   have its major and minor.
 * @returns {{ version: string, distTag: string, prerelease: boolean }}
 */
export function releaseMeta(version, tag, shoehornVersion) {
  const parts = VERSION.exec(version);
  if (!parts) {
    throw new Error(`package.json's version ${JSON.stringify(version)} isn't a version this workflow publishes`);
  }
  if (tag !== `v${version}`) {
    throw new Error(`the tag ${JSON.stringify(tag)} isn't this package's version: package.json says ${version}, which needs the tag v${version}`);
  }
  if (shoehornVersion !== undefined) {
    const shoehorn = VERSION.exec(shoehornVersion);
    if (!shoehorn) {
      throw new Error(`${SHOEHORN_VERSION_FILE} doesn't say which Shoehorn this SDK is for: ${JSON.stringify(shoehornVersion)}`);
    }
    if (parts[1] !== shoehorn[1] || parts[2] !== shoehorn[2]) {
      throw new Error(
        `this SDK describes Shoehorn ${shoehornVersion}, so its version has to start with ${shoehorn[1]}.${shoehorn[2]}: package.json says ${version}`,
      );
    }
  }
  const pre = parts[4];
  if (pre === undefined) {
    return { version, distTag: 'latest', prerelease: false };
  }
  const name = pre.split('.')[0].toLowerCase();
  const usable = /^[a-z][a-z0-9-]*$/.test(name) && name !== 'latest' && !/^v\d/.test(name);
  return { version, distTag: usable ? name : 'next', prerelease: true };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
    // Read from the source, so the step needs no build.
    const source = existsSync(SHOEHORN_VERSION_FILE) ? readFileSync(SHOEHORN_VERSION_FILE, 'utf8') : '';
    const shoehorn = /SHOEHORN_VERSION = '([^']+)'/.exec(source)?.[1];
    if (shoehorn === undefined) {
      throw new Error(`${SHOEHORN_VERSION_FILE} doesn't say which Shoehorn this SDK is for`);
    }
    const meta = releaseMeta(pkg.version, process.argv[2] ?? '', shoehorn);
    process.stdout.write(`name=${pkg.name}\nversion=${meta.version}\ndist_tag=${meta.distTag}\nprerelease=${meta.prerelease}\n`);
  } catch (err) {
    process.stderr.write(`::error::${err instanceof Error ? err.message : String(err)}\n`);
    process.exit(1);
  }
}

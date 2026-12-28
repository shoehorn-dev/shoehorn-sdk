// What a release of this package is called on JSR and on GitHub. The publish workflow runs this
// file with the release tag and appends what it prints to the step's outputs.
//
// JSR publishes the name and version in jsr.json. The workspace tools and the CLI read
// package.json, so the two have to agree.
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
 * @returns {{ version: string, prerelease: boolean }}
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
  return { version, prerelease: parts[4] !== undefined };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
    const jsr = JSON.parse(readFileSync('jsr.json', 'utf8'));
    if (jsr.name !== pkg.name || jsr.version !== pkg.version) {
      throw new Error(`jsr.json says ${jsr.name}@${jsr.version} and package.json says ${pkg.name}@${pkg.version}: JSR would publish the first`);
    }
    // Read from the source, so the step needs no build.
    const source = existsSync(SHOEHORN_VERSION_FILE) ? readFileSync(SHOEHORN_VERSION_FILE, 'utf8') : '';
    const shoehorn = /SHOEHORN_VERSION = '([^']+)'/.exec(source)?.[1];
    if (shoehorn === undefined) {
      throw new Error(`${SHOEHORN_VERSION_FILE} doesn't say which Shoehorn this SDK is for`);
    }
    const meta = releaseMeta(pkg.version, process.argv[2] ?? '', shoehorn);
    process.stdout.write(`name=${pkg.name}\nversion=${meta.version}\nprerelease=${meta.prerelease}\n`);
  } catch (err) {
    process.stderr.write(`::error::${err instanceof Error ? err.message : String(err)}\n`);
    process.exit(1);
  }
}

// The checksum of a conformance suite folder, as its README defines it. Both the pull script and
// the conformance test use it.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/** Every file under dir, as paths with forward slashes. */
export function suiteFiles(dir, prefix = '') {
  const files = [];
  for (const entry of readdirSync(join(dir, prefix), { withFileTypes: true })) {
    const path = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) files.push(...suiteFiles(dir, path));
    else files.push(path);
  }
  return files;
}

/** What suite.lock has to hold for the files in dir. */
export function suiteLock(dir) {
  const hash = createHash('sha256');
  for (const path of suiteFiles(dir).filter(p => p !== 'suite.lock').sort()) {
    // latin1 keeps every byte, so this only turns CRLF into LF.
    const content = readFileSync(join(dir, path)).toString('latin1').replaceAll('\r\n', '\n');
    hash.update(path).update('\0').update(content, 'latin1').update('\0');
  }
  return `sha256:${hash.digest('hex')}`;
}

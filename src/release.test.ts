// @vitest-environment node
//
// The publish workflow can't be run from a developer's machine. These tests hold what can be:
// the script that reads the release, and the defects an audit found in the workflow (SDK-101). A
// manual run published whatever branch it was started on. The tag was pushed without credentials.
// The release the workflow made started the workflow again, for a version that was out already.
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { releaseMeta } from '../scripts/release-meta.mjs';
import { SHOEHORN_VERSION } from './testing/shoehorn-version.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (...path: string[]): string => readFileSync(join(root, ...path), 'utf8').replaceAll('\r\n', '\n');
const pkg = JSON.parse(read('package.json')) as { name: string; version: string };

// A workflow's text without the lines that are only a comment: a step that is commented out is
// not a step, and a search of the text would still find it.
const workflowText = (file: string): string =>
  read('.github', 'workflows', file)
    .split('\n')
    .filter(line => !/^\s*#/.test(line))
    .join('\n');

interface Step {
  name?: string;
  run?: string;
  uses?: string;
  if?: string;
  'continue-on-error'?: unknown;
  'working-directory'?: string;
}
interface Job {
  needs?: string | string[];
  steps?: Step[];
}
// A workflow as GitHub reads it.
const jobsOf = (file: string): Record<string, Job> =>
  (parse(read('.github', 'workflows', file)) as { jobs: Record<string, Job> }).jobs;

describe('releaseMeta', () => {
  // JSR has no dist-tags: it leaves every version with a prerelease part out of `latest` and out
  // of ranges by itself.
  it.each([
    ['0.8.0', false],
    ['10.20.30', false],
    ['0.8.0-beta.0', true],
    ['1.0.0-rc.2', true],
    ['0.9.0-alpha', true],
    ['1.0.0-0', true],
    ['1.0.0-latest.1', true],
  ])('%s is a prerelease: %s', (version, prerelease) => {
    expect(releaseMeta(version, `v${version}`)).toEqual({ version, prerelease });
  });

  it.each([
    ['0.8.0', '0.8.0', 'v0.8.0'],
    ['0.8.0', 'v0.8.1', 'v0.8.0'],
    ['0.8.0-beta.0', 'v0.8.0', 'v0.8.0-beta.0'],
    ['0.8.0', '', 'v0.8.0'],
    ['0.8.0', 'refs/tags/v0.8.0', 'v0.8.0'],
  ])('refuses the tag %s → %s, and says which tag the version needs', (version, tag, wanted) => {
    expect(() => releaseMeta(version, tag)).toThrow(wanted);
  });

  it.each(['', '0.8', 'v0.8.0', '0.8.0+build.1', '0.8.0-', '0.8.0-beta..1', '01.2.3', 'latest'])('refuses the version %j', (version) => {
    expect(() => releaseMeta(version, `v${version}`)).toThrow("isn't a version");
  });

  // The SDK's version follows Shoehorn's (design, W4.5): `^0.8.0` is the SDK for Shoehorn 0.8, and
  // the range `shoehorn addon init` writes counts on it. Nothing held a release to that: the
  // workflow checked only that the tag was package.json's version (CFG-7).
  it.each([
    ['0.8.0', '0.8.0'],
    ['0.8.3', '0.8.0'],
    ['0.8.0-beta.1', '0.8.0'],
    ['0.8.1', '0.8.4'],
    ['1.2.0', '1.2.7'],
  ])('publishes %s as the SDK for Shoehorn %s', (version, shoehorn) => {
    expect(releaseMeta(version, `v${version}`, shoehorn).version).toBe(version);
  });

  it.each([
    ['0.2.0-beta.0', '0.8.0', '0.8'],
    ['0.9.0', '0.8.0', '0.8'],
    ['0.7.9', '0.8.0', '0.8'],
    ['1.8.0', '0.8.0', '0.8'],
    ['0.8.0', '0.9.0', '0.9'],
  ])('refuses to publish %s as the SDK for Shoehorn %s', (version, shoehorn, wanted) => {
    expect(() => releaseMeta(version, `v${version}`, shoehorn)).toThrow(
      `this SDK describes Shoehorn ${shoehorn}, so its version has to start with ${wanted}: package.json says ${version}`,
    );
  });

  it("refuses a Shoehorn version it can't read", () => {
    expect(() => releaseMeta('0.8.0', 'v0.8.0', 'eight')).toThrow("doesn't say which Shoehorn");
  });
});

describe('scripts/release-meta.mjs, as the workflow runs it', () => {
  const script = join(root, 'scripts', 'release-meta.mjs');
  const run = (tag: string, cwd = root): { status: number | null; stdout: string; stderr: string } =>
    spawnSync(process.execPath, [script, tag], { cwd, encoding: 'utf8' });

  // A checkout with this package at a version of our choosing, for a Shoehorn of our choosing.
  const checkouts: string[] = [];
  afterAll(() => checkouts.forEach(dir => rmSync(dir, { recursive: true, force: true })));
  function checkout(version: string, shoehorn: string | null, jsr: unknown = { name: pkg.name, version }): string {
    const dir = mkdtempSync(join(tmpdir(), 'sdk-release-'));
    checkouts.push(dir);
    writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: pkg.name, version }));
    if (jsr !== null) writeFileSync(join(dir, 'jsr.json'), JSON.stringify(jsr));
    if (shoehorn !== null) {
      mkdirSync(join(dir, 'src', 'testing'), { recursive: true });
      writeFileSync(join(dir, 'src', 'testing', 'shoehorn-version.ts'), `export const SHOEHORN_VERSION = '${shoehorn}';\n`);
    }
    return dir;
  }

  it("prints the package's release as step outputs", () => {
    const result = run('v0.8.1-beta.2', checkout('0.8.1-beta.2', '0.8.0'));

    expect(result.stderr).toBe('');
    expect(result.status).toBe(0);
    expect(result.stdout.replaceAll('\r\n', '\n')).toBe(`name=${pkg.name}\nversion=0.8.1-beta.2\nprerelease=true\n`);
  });

  it("fails the step when the version isn't the Shoehorn the SDK describes", () => {
    const result = run('v0.2.0-beta.0', checkout('0.2.0-beta.0', '0.8.0'));

    expect(result.status).toBe(1);
    expect(result.stdout).toBe('');
    expect(result.stderr).toContain('::error::this SDK describes Shoehorn 0.8.0, so its version has to start with 0.8: package.json says 0.2.0-beta.0');
  });

  it("fails the step when the checkout doesn't say which Shoehorn the SDK describes", () => {
    const result = run('v0.8.0', checkout('0.8.0', null));

    expect(result.status).toBe(1);
    expect(result.stderr).toContain("::error::src/testing/shoehorn-version.ts doesn't say which Shoehorn this SDK is for");
  });

  // This checkout, as it is. It can't be published until its version follows Shoehorn's, which is
  // the owner's to set (W7.5): the day it does, this test is the one that says the step works.
  it('publishes this checkout exactly when its version is the Shoehorn it describes', () => {
    const follows = pkg.version.split('.').slice(0, 2).join('.') === SHOEHORN_VERSION.split('.').slice(0, 2).join('.');
    const result = run(`v${pkg.version}`);

    expect(result.status).toBe(follows ? 0 : 1);
    if (follows) {
      const meta = releaseMeta(pkg.version, `v${pkg.version}`, SHOEHORN_VERSION);
      expect(result.stdout.replaceAll('\r\n', '\n')).toBe(
        `name=${pkg.name}\nversion=${meta.version}\nprerelease=${meta.prerelease}\n`,
      );
    } else {
      expect(result.stderr).toContain(`this SDK describes Shoehorn ${SHOEHORN_VERSION}`);
    }
  });

  it('fails the step with an error GitHub shows when the tag is another version', () => {
    const result = run('v99.0.0', checkout('0.8.0', '0.8.0'));

    expect(result.status).toBe(1);
    expect(result.stdout).toBe('');
    expect(result.stderr).toContain('::error::');
    expect(result.stderr).toContain('v0.8.0');
  });

  // JSR publishes the version in jsr.json. Everything else here reads package.json's.
  it.each([
    ['another version', { name: pkg.name, version: '0.8.1' }],
    ['another name', { name: '@shoehorn-dev/sdk', version: '0.8.0' }],
    ['no jsr.json', null],
  ])('fails when jsr.json has %s', (_what, jsr) => {
    const result = run('v0.8.0', checkout('0.8.0', '0.8.0', jsr));

    expect(result.status).toBe(1);
    expect(result.stdout).toBe('');
    expect(result.stderr).toContain('::error::');
    expect(result.stderr).toContain('jsr.json');
  });

  it('fails without a tag', () => {
    expect(spawnSync(process.execPath, [script], { cwd: checkout('0.8.0', '0.8.0'), encoding: 'utf8' }).status).toBe(1);
  });
});

describe('.github/workflows/publish.yml', () => {
  const workflow = workflowText('publish.yml');
  // One job's text: from its key to the next job's, or to the end. Empty when there is no such job,
  // so each test says what is missing.
  // The trigger is called release too, so jobs are looked for under `jobs:` only.
  const jobs = workflow.slice(Math.max(workflow.indexOf('\njobs:\n'), 0));
  const job = (name: string): string => {
    const start = jobs.indexOf(`\n  ${name}:\n`);
    if (start === -1) return '';
    const next = jobs.slice(start + 1).search(/\n  [a-z][a-z-]*:\n/);
    return next === -1 ? jobs.slice(start) : jobs.slice(start, start + 1 + next);
  };
  const build = job('build');
  const publish = job('publish');
  const release = job('release');

  it('has three jobs: one builds, one publishes, one makes the GitHub release', () => {
    expect(jobs.match(/\n  [a-z][a-z-]*:\n/g)).toEqual(['\n  build:\n', '\n  publish:\n', '\n  release:\n']);
    expect(publish).toMatch(/\n    needs: build\n/);
    expect(release).toMatch(/\n    needs: \[build, publish\]\n/);
  });

  it('refuses a manual run that was not started on main, and says so', () => {
    expect(build).toMatch(/if: github\.event_name == 'workflow_dispatch' && github\.ref != 'refs\/heads\/main'\n\s+run: \|\n\s+echo "::error::[^\n]*main[^\n]*"\n\s+exit 1/);
    // Skipping the job would leave whoever started it with no reason.
    expect(build).not.toMatch(/^ {4}if:/m);
  });

  it('publishes only a commit that is on main, whichever way it was started', () => {
    expect(build).toContain('fetch-depth: 0');
    expect(build).toMatch(/git merge-base --is-ancestor HEAD origin\/main \|\| \{\n\s+echo "::error::[^\n]*"\n\s+exit 1/);
  });

  it('refuses a manual run whose tag is already on another commit', () => {
    expect(build).toMatch(/if: github\.event_name == 'workflow_dispatch'\n\s+env:\n\s+TAG: \$\{\{ inputs\.tag \}\}\n\s+run: \|\n\s+at="\$\(git rev-parse -q --verify "refs\/tags\/\$TAG\^\{commit\}" \|\| true\)"\n\s+if \[ -n "\$at" \] && \[ "\$at" != "\$GITHUB_SHA" \]; then\n\s+echo "::error::[^\n]*"\n\s+exit 1/);
  });

  it('publishes to JSR with the tool pinned to a version, and not to npm', () => {
    expect(publish).toMatch(/npx --yes jsr@\d+\.\d+\.\d+ publish --allow-dirty\n/);
    expect(workflow).not.toContain('npm publish');
    expect(workflow).not.toContain('registry-url');
    // Without this the package could still go to npm from somebody's machine.
    expect((JSON.parse(read('package.json')) as { private?: boolean }).private).toBe(true);
    // Types a consumer can't get would go out with a warning.
    expect(workflow).not.toContain('--allow-slow-types');
  });

  it('tries the publish on the packed files before the job that has the token', () => {
    expect(build).toMatch(/npx --yes jsr@\d+\.\d+\.\d+ publish --dry-run --allow-dirty\n/);
    const tool = (text: string): string | undefined => /jsr@(\d+\.\d+\.\d+)/.exec(text)?.[1];
    expect(tool(build)).toBe(tool(publish));
    expect(tool(workflowText('ci.yml'))).toBe(tool(publish));
  });

  it('skips a version JSR already has, and stops when JSR gives no answer', () => {
    expect(build).toContain('https://jsr.io/$NAME/${VERSION}_meta.json');
    expect(build).toContain('published: ${{ steps.jsr.outputs.published }}');
    expect(build).toMatch(/200\)[^\n]*\n(?:[^\n]*\n)*?[^\n]*published=true/);
    expect(build).toMatch(/404\)[^\n]*published=false/);
    expect(build).toMatch(/\*\)\n[^\n]*::error::[^\n]*\n\s+exit 1/);
    expect(publish).toMatch(/\n    if: needs\.build\.outputs\.published != 'true'\n/);
  });

  it('pushes nothing with git, and tags the commit it published', () => {
    expect(workflow).not.toContain('git push');
    expect(workflow).not.toContain('git tag');
    expect(workflow).not.toContain('--target main');
    expect(release).toContain('--target "$GITHUB_SHA"');
    expect(build).toContain('persist-credentials: false');
  });

  it('makes the GitHub release after the package is on JSR, and only in a manual run', () => {
    expect(release).toMatch(/\n    if: always\(\) && github\.event_name == 'workflow_dispatch' && needs\.build\.result == 'success' && \(needs\.publish\.result == 'success' \|\| needs\.publish\.result == 'skipped'\)\n/);
    expect(release).toContain('gh release create "$TAG"');
    expect(release).toContain('gh release view "$TAG"');
  });

  // SEC-4: whatever is in the dependency tree runs in the build job, at install and in the tests.
  // It must not run where JSR takes the job's token to publish with.
  it('lets only the publish job ask for a token, and runs nothing of the repository there', () => {
    expect(workflow.match(/id-token: write/g)).toHaveLength(1);
    expect(publish).toMatch(/\n    permissions:\n      id-token: write\n/);
    expect(publish).toMatch(/\n    environment: jsr-publish\n/);
    expect(build).not.toContain('environment:');
    expect(workflow).toMatch(/\npermissions:\n  contents: read\n\n/);

    expect(publish).not.toContain('actions/checkout');
    for (const runs of ['npm ci', 'npm install', 'npm test', 'npm run', 'npm pack', 'node scripts']) {
      expect(publish, runs).not.toContain(runs);
    }
    // The tarball is the one the build job tested, and its own scripts stay off too.
    expect(build).toContain('npm pack --pack-destination "$RUNNER_TEMP/package"');
    expect(build).toMatch(/uses: actions\/upload-artifact@[0-9a-f]{40} # v\d+\.\d+\.\d+\n\s+with:\n\s+name: package\n/);
    expect(publish).toMatch(/uses: actions\/download-artifact@[0-9a-f]{40} # v\d+\.\d+\.\d+\n\s+with:\n\s+name: package\n\s+path: package\n/);
  });

  it("holds the release bot's key only in the release job", () => {
    expect(release).toContain('actions/create-github-app-token@');
    expect(build).not.toContain('app-token');
    expect(publish).not.toContain('app-token');
    expect(build).not.toContain('secrets.');
    expect(publish).not.toContain('secrets.');
    // The checkout runs on GitHub's own token.
    const checkout = build.split('\n      - name: ').find((step) => step.includes('actions/checkout@'));
    expect(checkout).toBeDefined();
    expect(checkout).not.toContain('token:');
    expect(release).toMatch(/\n    permissions: \{\}\n/);
  });

  it('refuses to publish from a private repository, which the package links to', () => {
    expect(build).toMatch(/if: github\.event\.repository\.private\n\s+run: \|\n\s+echo "::error::[^\n]*public[^\n]*"\n\s+exit 1/);
  });
});

// What gates a release (W8.4): nothing is packed, and nothing reaches JSR, before the type check
// and the whole suite have run on the commit. These read the workflow as GitHub does, so a step
// that is commented out, skipped by a condition or allowed to fail doesn't count.
describe('what a workflow runs before it packs', () => {
  // The steps of a job that run a command in the repository's root, in their order.
  const rootSteps = (job: Job | undefined): Step[] =>
    (job?.steps ?? []).filter(step => typeof step.run === 'string' && step['working-directory'] === undefined);
  const indexOfRun = (steps: Step[], command: string): number => steps.findIndex(step => step.run?.trim() === command);
  const indexOfPack = (steps: Step[]): number => steps.findIndex(step => /(^|\n)\s*npm pack\b/.test(step.run ?? ''));

  it.each([
    ['publish.yml', 'build'],
    ['ci.yml', 'check'],
  ])('%s: the %s job installs, type-checks and runs the tests, in that order, and packs after them', (file, name) => {
    const steps = rootSteps(jobsOf(file)[name]);
    const install = indexOfRun(steps, 'npm ci');
    const check = indexOfRun(steps, 'npm run check');
    const test = indexOfRun(steps, 'npm test');
    const pack = indexOfPack(steps);

    expect([install, check, test, pack].every(at => at >= 0), `${file}: one of npm ci, npm run check, npm test or npm pack is missing in ${name}`).toBe(true);
    expect(install).toBeLessThan(check);
    expect(check).toBeLessThan(pack);
    expect(test).toBeLessThan(pack);
    for (const at of [install, check, test]) {
      const step = steps[at]!;
      expect(step.if, `${file}: "${step.name}" can be skipped`).toBeUndefined();
      expect(step['continue-on-error'], `${file}: "${step.name}" can fail without failing the job`).toBeUndefined();
    }
  });

  it('publish.yml: the job that publishes runs after the one that tested, and builds nothing itself', () => {
    const jobs = jobsOf('publish.yml');

    expect(jobs.publish?.needs).toBe('build');
    expect(jobs.release?.needs).toEqual(['build', 'publish']);
    const runs = (jobs.publish?.steps ?? []).map(step => step.run ?? '').join('\n');
    expect(runs).not.toMatch(/npm (ci|install|run|test|pack)\b/);
    expect(runs).toMatch(/jsr@\S+ publish /);
  });
});

describe('the workflows', () => {
  const files = ['ci.yml', 'publish.yml'];

  it.each(files)('%s pins every action to a commit, with its version beside it', (file) => {
    const uses = read('.github', 'workflows', file).split('\n').filter((line) => /^\s*-?\s*uses:/.test(line));

    expect(uses.length).toBeGreaterThan(0);
    for (const line of uses) {
      expect(line.trim(), file).toMatch(/uses: [\w.-]+\/[\w./-]+@[0-9a-f]{40} # v\d+\.\d+\.\d+$/);
    }
  });

  it('ci.yml builds the example against this SDK, not a released one, and runs its tests', () => {
    const ci = workflowText('ci.yml');

    // The example has no lock file and asks for a version of the SDK this commit may not be.
    expect(ci).not.toMatch(/working-directory: examples\/jira-sync\n\s+run: npm ci/);
    expect(ci).toContain('npm pack --pack-destination "$RUNNER_TEMP"');
    expect(ci).toMatch(/working-directory: examples\/jira-sync\n\s+run: npm install --no-save --no-audit --no-fund "\$RUNNER_TEMP"\/shoehorn-dev-addon-sdk-\*\.tgz/);
    expect(ci).toMatch(/working-directory: examples\/jira-sync\n\s+run: npm test/);
  });
});

// A version can be on JSR without a release, when the job that makes it failed. Making it from a
// later run would tie the release to whatever commit that run has (P-QA-8).
describe('publish.yml: the release step', () => {
  const script = jobsOf('publish.yml').release?.steps?.find(step => step.name === 'Create the GitHub release')?.run ?? '';
  const made = mkdtempSync(join(tmpdir(), 'release-step-'));
  afterAll(() => rmSync(made, { recursive: true, force: true }));

  // gh is a function here: it answers whether the release is there, and says when it makes one.
  const release = (published: string, there: boolean): { status: number | null; out: string } => {
    const file = join(made, 'step.sh');
    writeFileSync(file, `gh() { if [ "$2" = view ]; then return ${there ? 0 : 1}; fi; echo "made $3"; }\n${script}`);
    const result = spawnSync('bash', ['-e', 'step.sh'], {
      cwd: made,
      encoding: 'utf8',
      env: { ...process.env, TAG: 'v0.8.0', PUBLISHED: published, PRERELEASE: 'false', GITHUB_REPOSITORY: 'o/r', GITHUB_SHA: 'abc' },
    });
    return { status: result.status, out: result.stdout + result.stderr };
  };

  it.each([
    ['this run published it', 'success', false, 0, 'made v0.8.0'],
    ['an earlier run did', 'skipped', false, 1, '::error::v0.8.0 is on JSR and has no release'],
    ['the release is there', 'skipped', true, 0, 'is there already'],
  ])('%s', (_, published, there, status, says) => {
    const result = release(published, there);
    expect(result.out).toContain(says);
    expect(result.status).toBe(status);
  });
});

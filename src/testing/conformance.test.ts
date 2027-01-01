// @vitest-environment node
//
// The conformance suite: scenarios that Shoehorn's addon runtime and this mock both have to answer
// the same way. conformance/ is a copy of the suite Shoehorn records from its real runtime
// (conformance/README.md); `npm run conformance:pull` refreshes it. A scenario the mock can't
// meet is listed in conformance-gaps.json with the reason, and fails here once it passes.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { suiteFiles, suiteLock } from '../../scripts/conformance-lock.mjs';
import { createMockCtx } from './mock-ctx.js';
import { sandboxGlobals } from './sandbox-globals.js';
import { SHOEHORN_VERSION } from './shoehorn-version.js';

const here = dirname(fileURLToPath(import.meta.url));
const suite = join(here, '..', '..', 'conformance');
const read = (path: string): string => readFileSync(join(suite, path), 'utf8');

type Json = null | boolean | number | string | Json[] | { [key: string]: Json };

interface Setup {
  manifest: { [key: string]: Json };
  config?: { [key: string]: Json };
  secrets?: Record<string, string>;
  catalog?: Array<{ [key: string]: Json }>;
  teams?: string[];
  state?: Record<string, Json>;
  http?: Array<{
    method: string;
    url: string;
    status?: number;
    headers?: Record<string, string>;
    body?: string;
    /** A body of that many bytes, every one an `x`, in place of `body`. */
    bodyBytes?: number;
    fails?: 'timeout' | 'dns' | 'connection';
  }>;
  stores?: boolean;
  /** Asks the scenario as a read: it is `scenario(read)` then, and runs in `mock.ask`. */
  read?: { name: string; params?: Record<string, string> };
  /** The Shoehorn both runs say they are. */
  shoehornVersion?: string;
}

interface Scenario {
  name: string;
  code: string;
  setup: Setup;
  expected: Json;
}

// JSON merge patch, RFC 7396: objects merge, anything else replaces, null removes.
function mergePatch(target: Json, patch: Json): Json {
  if (patch === null || typeof patch !== 'object' || Array.isArray(patch)) return patch;
  const merged: { [key: string]: Json } =
    target !== null && typeof target === 'object' && !Array.isArray(target) ? { ...target } : {};
  for (const [key, value] of Object.entries(patch)) {
    if (value === null) delete merged[key];
    else merged[key] = mergePatch(merged[key] ?? null, value);
  }
  return merged;
}

function loadScenarios(): Scenario[] {
  const defaults = JSON.parse(read('defaults.json')) as Json;
  return suiteFiles(suite)
    .filter((path: string) => path.startsWith('scenarios/') && path.endsWith('.js'))
    .sort()
    .map((path: string) => {
      const base = path.slice(0, -'.js'.length);
      const setup = existsSync(join(suite, `${base}.setup.json`))
        ? mergePatch(defaults, JSON.parse(read(`${base}.setup.json`)) as Json)
        : defaults;
      return {
        name: base.slice('scenarios/'.length),
        code: read(path).replaceAll('\r\n', '\n'),
        setup: setup as unknown as Setup,
        expected: JSON.parse(read(`${base}.expected.json`)) as Json,
      };
    });
}

// How a scenario records an error it caught, and how a run records one it didn't: the code, then
// the message. The same function as in Shoehorn's own runner (internal/addonconformance/outcome.go).
function failure(e: unknown): string {
  const thrown = e as { code?: unknown; message?: unknown } | null | undefined;
  const has = thrown !== null && thrown !== undefined;
  return `${has && typeof thrown.code === 'string' ? thrown.code : 'no code'}: ${has && typeof thrown.message === 'string' ? thrown.message : String(e)}`;
}

// One run of a scenario against the mock, as the document an expected file holds. The code runs
// the way an addon's tests do: in this process, with the mock as ctx and the SDK's sandbox globals.
async function run(scenario: Scenario): Promise<Json> {
  const { manifest, config, secrets, catalog, teams, state, http, read, shoehornVersion } = scenario.setup;
  // A setup's catalog holds what exists and isn't the addon's, whatever its id starts with.
  const entities = (catalog ?? []).map(entity => ({ ...entity, own: false }));
  const mock = createMockCtx({ manifest, config, secrets, entities, teams, state, shoehornVersion } as never);
  for (const answer of http ?? []) {
    const matches = (method: string, url: string): boolean => method === answer.method && url === answer.url;
    if (answer.fails !== undefined) mock.mockHttpFailure(matches, answer.fails);
    else {
      const body = answer.bodyBytes === undefined ? (answer.body ?? '') : 'x'.repeat(answer.bodyBytes);
      mock.mockHttpResponse(matches, { status: answer.status ?? 200, headers: answer.headers ?? {}, body });
    }
  }

  let outcome: Record<string, unknown> = {};
  // What a handler answers with, as Shoehorn's runner wraps it.
  const answered = async (run: () => unknown): Promise<Record<string, unknown>> => {
    try {
      return { result: await run() };
    } catch (e) {
      return { threw: failure(e) };
    }
  };
  const load = (): ((asked?: unknown) => unknown) =>
    new Function('ctx', 'btoa', 'atob', 'failure', `${scenario.code}\nreturn scenario;`)(
      mock.ctx,
      sandboxGlobals.btoa,
      sandboxGlobals.atob,
      failure,
    ) as (asked?: unknown) => unknown;
  if (read === undefined) outcome = await answered(() => load()());
  else {
    try {
      outcome = (await mock.ask(asked => answered(() => load()(asked)), read.name, read.params)) as Record<string, unknown>;
    } catch (e) {
      outcome.refused = failure(e);
    }
  }
  // A line that kept fields has them as its third entry, and one whose fields couldn't be written
  // has null there.
  outcome.logs = mock.logs.map(line => {
    if (line.fieldsLeftOut) return [line.level, line.message, null];
    return line.fields ? [line.level, line.message, line.fields] : [line.level, line.message];
  });
  outcome.requests = mock.httpRequests.map(request => (request as unknown as { sent: unknown }).sent);
  return JSON.parse(JSON.stringify(outcome)) as Json;
}

const scenarios = loadScenarios();
const gaps = JSON.parse(readFileSync(join(here, 'conformance-gaps.json'), 'utf8')) as Record<string, string>;

// The one gap that depends on where a test runs: the sandbox's clock is in UTC, and a test's is in
// the zone of its machine. It is checked in both, so this file passes wherever it runs. CI runs in
// UTC, where the scenario would pass and a listed gap must not.
const zoneGap = 'globals/dates';
const ZONE_THAT_IS_NOT_UTC = 'Asia/Kolkata';

// Runs fn with the process in a time zone, then puts the zone back. Node reads TZ again when it is
// set. A process that had no TZ gets the name of the zone it was in.
async function inZone<T>(zone: string, fn: () => Promise<T>): Promise<T> {
  const before = process.env.TZ ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  process.env.TZ = zone;
  try {
    return await fn();
  } finally {
    process.env.TZ = before;
  }
}

describe('the conformance suite', () => {
  it('is the whole copy: suite.lock matches the files', () => {
    expect(suiteLock(suite)).toBe(read('suite.lock').trim());
  });

  // The suite was recorded on a Shoehorn that says which release its code implements, and Shoehorn's
  // own tests hold the suite to that. An SDK that describes another release needs another recording.
  it('was recorded for the Shoehorn this SDK describes', () => {
    const defaults = JSON.parse(read('defaults.json')) as { shoehornVersion: string };
    expect(SHOEHORN_VERSION).toBe(defaults.shoehornVersion);
  });

  it('has an expected result for every scenario', () => {
    expect(scenarios.length).toBeGreaterThan(0);
    for (const scenario of scenarios) expect(scenario.expected, scenario.name).not.toBeNull();
  });

  it('lists as gaps only scenarios that exist, each with a reason', () => {
    const names = new Set(scenarios.map(scenario => scenario.name));
    for (const [name, reason] of Object.entries(gaps)) {
      expect(names.has(name), `${name} is in conformance-gaps.json and not in the suite`).toBe(true);
      expect(reason.trim().length, `${name} needs a reason`).toBeGreaterThan(20);
    }
  });
});

describe('the mock answers as Shoehorn does', () => {
  for (const scenario of scenarios) {
    if (scenario.name === zoneGap) {
      it(`${scenario.name} (known gap, in a time zone that isn't UTC)`, async () => {
        expect(scenario.name in gaps, `${scenario.name} is checked as a gap and isn't in conformance-gaps.json`).toBe(true);
        const answer = await inZone(ZONE_THAT_IS_NOT_UTC, async () => {
          expect(new Date(0).getTimezoneOffset(), 'the process did not change its time zone').toBe(-330);
          return run(scenario);
        });
        expect(answer, `${scenario.name} passes outside UTC now: take it out of conformance-gaps.json`).not.toStrictEqual(scenario.expected);
      });
      it(`${scenario.name}, with TZ=UTC as its reason says`, async () => {
        const answer = await inZone('UTC', async () => {
          expect(new Date(0).getTimezoneOffset(), 'the process did not change its time zone').toBe(0);
          return run(scenario);
        });
        expect(answer).toStrictEqual(scenario.expected);
      });
      continue;
    }
    if (scenario.name in gaps) {
      it(`${scenario.name} (known gap)`, async () => {
        expect(await run(scenario), `${scenario.name} passes now: take it out of conformance-gaps.json`).not.toStrictEqual(
          scenario.expected,
        );
      });
      continue;
    }
    it(scenario.name, async () => {
      expect(await run(scenario)).toStrictEqual(scenario.expected);
    });
  }
});

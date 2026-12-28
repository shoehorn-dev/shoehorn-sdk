// @vitest-environment node
//
// The reference addon is what authors copy. Its type check has to refuse what the sandbox doesn't
// have, as the project `shoehorn addon init` writes does: the example's own tsconfig set neither
// `lib` nor `types`, so `fetch` or `process.env` in backend code passed `npm run typecheck` and
// failed when the addon ran (the configuration review of 0.8.0, CFG-2).
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const example = join(dirname(fileURLToPath(import.meta.url)), '..', 'examples', 'jira-sync');

const PROBE = `
export const a = fetch('https://example.com');
export const b = document.title;
export const c = process.env.TOKEN;
export const d = new URL('https://example.com');
export const e = [1, 2].includes(2) ? Object.entries({ ok: true }) : new Map<string, number>();
`;

function project(name: string): ts.ParsedCommandLine {
  const path = join(example, name);
  const read = ts.readConfigFile(path, ts.sys.readFile);
  if (read.error) throw new Error(ts.flattenDiagnosticMessageText(read.error.messageText, '\n'));
  return ts.parseJsonConfigFileContent(read.config, ts.sys, example);
}

/** What the type check of a project says about a file with PROBE in it. */
function missingNames(name: string): string[] {
  const { options } = project(name);
  const probe = resolve(example, 'src', 'probe.ts');
  const host = ts.createCompilerHost(options);
  const fileExists = host.fileExists.bind(host);
  const readFile = host.readFile.bind(host);
  const getSourceFile = host.getSourceFile.bind(host);
  host.fileExists = file => resolve(file) === probe || fileExists(file);
  host.readFile = file => (resolve(file) === probe ? PROBE : readFile(file));
  host.getSourceFile = (file, languageVersion, ...rest) =>
    resolve(file) === probe ? ts.createSourceFile(file, PROBE, languageVersion) : getSourceFile(file, languageVersion, ...rest);
  const program = ts.createProgram([probe], options, host);
  return ts
    .getPreEmitDiagnostics(program)
    .map(d => /Cannot find name '([^']+)'/.exec(ts.flattenDiagnosticMessageText(d.messageText, '\n'))?.[1] ?? 'another error')
    .sort();
}

const relative = (files: string[]): string[] => files.map(f => f.slice(resolve(example).length + 1).replaceAll('\\', '/')).sort();

describe("the example's type check", () => {
  it('refuses browser and Node APIs in backend code, and takes what the sandbox has', () => {
    expect(missingNames('tsconfig.json')).toEqual(['URL', 'document', 'fetch', 'process']);
  });

  // Without node_modules next to it the example gets no @types package whatever `types` says. An
  // author's copy has them installed, and there an unset `types` lets Node's in.
  it('names no ambient types, and no library but the language', () => {
    const { options } = project('tsconfig.json');
    expect(options.types).toEqual([]);
    expect(options.lib?.map(l => l.toLowerCase())).toEqual(['lib.es2020.d.ts']);
    expect(project('tsconfig.frontend.json').options.types).toEqual([]);
  });

  it('checks the backend and its tests with that project', () => {
    expect(relative(project('tsconfig.json').fileNames.map(f => resolve(f)))).toEqual([
      'node_modules/@shoehorn-dev/addon-sdk/globals.d.ts',
      'src/index.test.ts',
      'src/index.ts',
    ]);
  });

  it('gives the frontend the DOM in a project of its own, and still no Node', () => {
    expect(existsSync(join(example, 'tsconfig.frontend.json'))).toBe(true);
    expect(missingNames('tsconfig.frontend.json')).toEqual(['process']);
    const files = relative(project('tsconfig.frontend.json').fileNames.map(f => resolve(f)));
    expect(files).toContain('src/frontend.ts');
    expect(files).toContain('src/components/JiraIssuesWidget.ts');
    expect(files).not.toContain('src/index.ts');
    // ctx isn't in a browser.
    expect(files.filter(f => f.endsWith('globals.d.ts'))).toEqual([]);
  });

  it('runs both projects from the typecheck script', async () => {
    const { readFileSync } = await import('node:fs');
    const pkg = JSON.parse(readFileSync(join(example, 'package.json'), 'utf8')) as { scripts: Record<string, string> };
    expect(pkg.scripts.typecheck).toBe('tsc && tsc -p tsconfig.frontend.json');
  });
});

// @vitest-environment node
//
// WebhookRequest and WebhookResponse say what Shoehorn hands `handleWebhook` and what it does with
// the answer. Shoehorn's own test of that, on its real engine, is
// internal/addons/webhook_argument_test.go. These tests compile small handlers against the types,
// so a type that is loosened or tightened fails here.
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const here = dirname(fileURLToPath(import.meta.url));
const probe = join(here, '__webhook-probe.ts');
const same = (a: string, b: string): boolean => a.replaceAll('\\', '/').toLowerCase() === b.replaceAll('\\', '/').toLowerCase();

/** Type-checks `source` as a file next to the backend types, and returns what the compiler says. */
function typeErrors(source: string): string[] {
  const options: ts.CompilerOptions = {
    strict: true,
    noEmit: true,
    skipLibCheck: true,
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.NodeNext,
    moduleResolution: ts.ModuleResolutionKind.NodeNext,
    lib: ['lib.es2022.d.ts'],
    types: [],
  };
  const host = ts.createCompilerHost(options);
  const onDisk = { fileExists: host.fileExists, readFile: host.readFile, getSourceFile: host.getSourceFile };
  host.fileExists = (file) => same(file, probe) || onDisk.fileExists(file);
  host.readFile = (file) => (same(file, probe) ? source : onDisk.readFile(file));
  host.getSourceFile = (file, languageVersion, ...rest) =>
    same(file, probe) ? ts.createSourceFile(file, source, languageVersion, true) : onDisk.getSourceFile(file, languageVersion, ...rest);
  const program = ts.createProgram([probe], options, host);
  return ts.getPreEmitDiagnostics(program).map((d) => ts.flattenDiagnosticMessageText(d.messageText, '\n'));
}

const types = `import type { WebhookRequest, WebhookResponse } from './index.js';\n`;

describe('the webhook types', () => {
  it('type a handler that parses the body itself', () => {
    expect(
      typeErrors(`${types}
        export function handleWebhook(req: WebhookRequest): WebhookResponse | void {
          if (req.event !== 'issue.updated' || req.body === undefined) return;
          const issue = JSON.parse(req.body) as { id: number };
          const kind: string | undefined = req.headers['content-type'];
          return { status: 202, body: { seen: issue.id, kind } };
        }`),
    ).toEqual([]);
  });

  it('name the sender of a signed delivery, and leave it out for one with a key', () => {
    const handler = (sender: string): string => `${types}
        export function handleWebhook(req: WebhookRequest): void {
          const id: string | undefined = req.id;
          if (req.sender === '${sender}') ctx.push(id);
        }
        const ctx: Array<string | undefined> = [];`;
    expect(typeErrors(handler('stripe'))).toEqual([]);
    expect(typeErrors(handler('nobody'))).not.toEqual([]);
    expect(typeErrors(`${types} export const f = (req: WebhookRequest): string => req.sender;`)).not.toEqual([]);
  });

  it('let an async handler answer later', () => {
    expect(
      typeErrors(`${types}
        export async function handleWebhook(req: WebhookRequest): Promise<WebhookResponse | void> {
          return { status: req.event === '' ? 400 : 200 };
        }`),
    ).toEqual([]);
  });

  it('say that a delivery may have no body', () => {
    const errors = typeErrors(`${types} export const size = (req: WebhookRequest): number => req.body.length;`);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain("'req.body' is possibly 'undefined'");
  });

  it('say that the body is text, not the parsed delivery', () => {
    const errors = typeErrors(`${types} export const id = (req: WebhookRequest): unknown => req.body?.id;`);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain("Property 'id' does not exist on type 'string'");
  });

  it('say that the event name is always there', () => {
    expect(typeErrors(`${types} export const name = (req: WebhookRequest): string => req.event;`)).toEqual([]);
  });

  it("say that an answer's headers go nowhere", () => {
    const errors = typeErrors(`${types} export const answer: WebhookResponse = { status: 200, headers: { 'Retry-After': '5' } };`);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain("'headers' does not exist in type 'WebhookResponse'");
  });

  it('need a status on an answer', () => {
    const errors = typeErrors(`${types} export const answer: WebhookResponse = { body: { ok: true } };`);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain("Property 'status' is missing");
  });
});

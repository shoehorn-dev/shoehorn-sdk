import { describe, expect, it } from 'vitest';
import { LIMITS } from '../backend/limits.js';
import { manifest } from './__fixtures__/manifest.js';
import { createMockCtx } from './mock-ctx.js';

// Shoehorn keeps a line's fields in the addon's own log, under the limits in LIMITS. The mock
// captures what Shoehorn keeps, so a test reads what `shoehorn addon logs` will show. The
// conformance suite holds the two to the same answer (scenarios/log/fields).

function logged(fields: unknown) {
  const { ctx, logs } = createMockCtx({ manifest });
  ctx.log.info('line', fields as never);
  return logs[0];
}

describe('the fields a log line keeps', () => {
  it('keeps small fields as they were passed', () => {
    expect(logged({ url: 'https://api.example.com/x', status: 503, ok: false, nested: { a: [1, 2] } })).toEqual({
      level: 'info',
      message: 'line',
      fields: { url: 'https://api.example.com/x', status: 503, ok: false, nested: { a: [1, 2] } },
    });
  });

  it('keeps them as JSON holds them', () => {
    const when = new Date('2026-12-27T04:00:00Z');
    expect(logged({ when, gone: undefined, n: Number.NaN })).toEqual({
      level: 'info',
      message: 'line',
      fields: { when: '2026-12-27T04:00:00.000Z', n: null },
    });
  });

  it.each<[string, unknown]>([
    ['no fields', undefined],
    ['null', null],
    ['an empty object', {}],
  ])('keeps none for %s', (_name, fields) => {
    expect(logged(fields)).toEqual({ level: 'info', message: 'line' });
  });

  // ctx.log.error("failed", "timeout") lost its "timeout" without a trace. What is passed and is
  // no object isn't kept, and the line says that something was.
  it.each<[string, unknown]>([
    ['text', 'text'],
    ['a number', 42],
    ['a list', [1, 2]],
    ['true', true],
  ])("keeps none for %s, and says something was passed", (_name, fields) => {
    expect(logged(fields)).toEqual({ level: 'info', message: 'line', fieldsLeftOut: true });
  });

  it('keeps the message and the code of an Error, which JSON would write as {}', () => {
    expect(logged(new Error('boom'))).toEqual({ level: 'info', message: 'line', fields: { message: 'boom' } });
    expect(logged(Object.assign(new TypeError('no answer'), { code: 'UPSTREAM' }))).toEqual({
      level: 'info',
      message: 'line',
      fields: { message: 'no answer', code: 'UPSTREAM' },
    });
  });

  it(`keeps the first ${LIMITS.logFields} in the order of their names`, () => {
    const many: Record<string, number> = {};
    for (let i = 29; i >= 0; i -= 1) many[`f${String(i).padStart(2, '0')}`] = i;

    const kept = Object.keys(logged(many).fields ?? {});

    expect(kept).toHaveLength(LIMITS.logFields);
    expect(kept[0]).toBe('f00');
    expect(kept).toContain('f19');
    expect(kept).not.toContain('f20');
  });

  it('leaves out a field whose name is too long, and keeps the others', () => {
    const fits = 'k'.repeat(LIMITS.logFieldKeyBytes);
    const tooLong = 'k'.repeat(LIMITS.logFieldKeyBytes + 1);
    expect(logged({ [tooLong]: 1, [fits]: 2, ok: 3 }).fields).toEqual({ [fits]: 2, ok: 3 });
    // The limit is in bytes: 33 two-byte characters are 66 bytes.
    expect(logged({ ['ä'.repeat(33)]: 1, ok: 3 }).fields).toEqual({ ok: 3 });
  });

  it('cuts a value that is too long, and says so', () => {
    const fields = logged({ body: 'b'.repeat(5000), nested: { a: 'c'.repeat(5000) }, small: 1 }).fields ?? {};

    expect(fields.body).toBe(`${'b'.repeat(LIMITS.logFieldValueBytes)}...[truncated]`);
    // A value that isn't text is cut as its JSON.
    expect(fields.nested).toBe(`{"a":"${'c'.repeat(LIMITS.logFieldValueBytes - 6)}...[truncated]`);
    expect(fields.small).toBe(1);
    // Text of exactly the limit, with its two quotes, is over it as JSON and is cut to itself.
    const atLimit = 'x'.repeat(LIMITS.logFieldValueBytes - 2);
    expect(logged({ v: atLimit }).fields).toEqual({ v: atLimit });
  });

  it('cuts on a character, never inside one', () => {
    const value = `a${'ä'.repeat(1000)}`; // 2001 bytes: byte 1024 falls inside a character
    const kept = (logged({ value }).fields ?? {}).value as string;
    expect(kept).toBe(`a${'ä'.repeat(511)}...[truncated]`);
  });

  it(`stops at ${LIMITS.logFieldsBytes} bytes for one line`, () => {
    const many: Record<string, string> = {};
    for (let i = 0; i < 15; i += 1) many[`f${String(i).padStart(2, '0')}`] = 'v'.repeat(1000);

    const kept = Object.keys(logged(many).fields ?? {});

    // Each value is 1,002 bytes as JSON: eight fit in 8,192, the ninth is past it.
    expect(kept).toEqual(['f00', 'f01', 'f02', 'f03', 'f04', 'f05', 'f06', 'f07']);
  });

  it('counts a value that was cut as what is kept of it', () => {
    const many: Record<string, string> = {};
    for (let i = 0; i < 9; i += 1) many[`c${i}`] = 'w'.repeat(5000);

    const kept = Object.keys(logged(many).fields ?? {});

    // Each is kept as 1,024 bytes and the mark, 1,038 in all: seven fit in 8,192, the eighth is past it.
    expect(kept).toEqual(['c0', 'c1', 'c2', 'c3', 'c4', 'c5', 'c6']);
  });

  it('keeps a field called __proto__ as a field', () => {
    const fields = logged(JSON.parse('{"__proto__": {"polluted": true}, "ok": 1}')).fields ?? {};
    expect(Object.keys(fields).sort()).toEqual(['__proto__', 'ok']);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it('does not hand back the object that was passed', () => {
    const passed = { items: [1] };
    const kept = logged(passed).fields;
    passed.items.push(2);
    expect(kept).toEqual({ items: [1] });
  });
});

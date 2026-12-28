// Writes src/backend/limits.ts from the conformance suite's limits.json. The pull script runs it,
// and a test compares the file with what this gives, so the constants are never typed by hand.

const WIDTH = 96;

const UNIT = {
  seconds: ', in seconds',
  minutes: ', in minutes',
  MB: ', in MB',
  bytes: ', in bytes',
  characters: ', in characters',
  count: '',
};

/** text, wrapped to WIDTH, each line behind `prefix`. */
function wrap(text, prefix) {
  const lines = [];
  let line = '';
  for (const word of text.split(' ')) {
    if (line !== '' && prefix.length + line.length + 1 + word.length > WIDTH) {
      lines.push(prefix + line);
      line = word;
    } else {
      line = line === '' ? word : `${line} ${word}`;
    }
  }
  if (line !== '') lines.push(prefix + line);
  return lines;
}

/** The label as a sentence of its own: no code marks, and the unit after it. */
function title(limit) {
  return `${limit.label.replaceAll('`', '')}${UNIT[limit.unit]}.`;
}

function changedBy(limit) {
  if (limit.manifest === undefined) return [];
  const { key, min, max } = limit.manifest;
  const cap = limit.operator === undefined ? '' : ` Whoever runs Shoehorn caps it with \`${limit.operator.setting}\`, ${limit.operator.default} unless they set it.`;
  return [`A default: \`${key}\` in the manifest asks for ${min} to ${max}.${cap}`];
}

/** The TypeScript source of limits.ts for a parsed limits.json. */
export function limitsSource(doc) {
  const out = [
    '// Written by `npm run conformance:pull` from conformance/limits.json. Not edited by hand: a limit',
    "// changes in Shoehorn, and the pull brings it here.",
    '',
    '/**',
    ' * Every limit Shoehorn puts on an addon, by name. The values are Shoehorn\'s own: its tests hold',
    ' * each one to the code that enforces it, and the mock in `@shoehorn-dev/addon-sdk/testing` uses',
    ' * them, so a test fails where production would. The comment on each says what happens at the',
    ' * limit. https://docs.shoehorn.dev/features/addon-limits has all of them on one page.',
    ' *',
    ' * @example',
    ' * ```ts',
    " * import { LIMITS } from '@shoehorn-dev/addon-sdk/backend';",
    ' *',
    ' * for (let i = 0; i < entities.length; i += LIMITS.entityBatch) {',
    ' *   ctx.entities.upsertMany(entities.slice(i, i + LIMITS.entityBatch));',
    ' * }',
    ' * ```',
    ' */',
    'export const LIMITS = {',
  ];
  let group = '';
  for (const limit of doc.limits) {
    if (limit.group !== group) {
      group = limit.group;
      const found = doc.groups.find((g) => g.id === group);
      if (out[out.length - 1] !== 'export const LIMITS = {') out.push('');
      out.push(`  // ${found === undefined ? group : found.title}`);
    }
    out.push('  /**');
    for (const paragraph of [title(limit), ...changedBy(limit), limit.whenHit]) {
      if (out[out.length - 1] !== '  /**') out.push('   *');
      out.push(...wrap(paragraph, '   * '));
    }
    out.push('   */');
    out.push(`  ${limit.id}: ${limit.value},`);
  }
  out.push('} as const;', '', '/** The name of a limit in {@link LIMITS}. */', 'export type LimitName = keyof typeof LIMITS;', '');
  return out.join('\n');
}

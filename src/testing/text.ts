// Text as Shoehorn measures, orders and cuts it: in UTF-8, where JavaScript counts UTF-16.

const utf8 = new TextEncoder();

export function byteLength(value: string): number {
  return utf8.encode(value).length;
}

export function characterCount(value: string): number {
  return [...value].length;
}

/** Text of at most `limit` bytes, cut between characters and marked when it was cut. */
export function cutText(text: string, limit: number): string {
  const bytes = utf8.encode(text);
  if (bytes.length <= limit) return text;
  let cut = limit;
  while (cut > 0 && (bytes[cut] & 0xc0) === 0x80) cut -= 1;
  return `${new TextDecoder().decode(bytes.subarray(0, cut))}...[truncated]`;
}

/**
 * Orders names by their UTF-8 bytes, which is the order of their characters and not that of
 * JavaScript's own sort.
 */
export function byCharacter(a: string, b: string): number {
  const x = Array.from(a, c => c.codePointAt(0) ?? 0);
  const y = Array.from(b, c => c.codePointAt(0) ?? 0);
  for (let i = 0; i < x.length && i < y.length; i += 1) {
    if (x[i] !== y[i]) return x[i] - y[i];
  }
  return x.length - y.length;
}

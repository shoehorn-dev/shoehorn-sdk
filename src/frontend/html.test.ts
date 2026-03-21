import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { esc, h, badge, link, skeletons, timeAgo } from './html.js';

describe('esc', () => {
  it('escapes < and >', () => {
    expect(esc('<script>')).toBe('&lt;script&gt;');
  });

  it('escapes &', () => {
    expect(esc('a & b')).toBe('a &amp; b');
  });

  it('does not escape double quotes (textContent/innerHTML behavior)', () => {
    // Note: esc() uses textContent which does NOT escape quotes.
    // This is current behavior — quotes are not escaped by DOM textContent.
    expect(esc('"hello"')).toBe('"hello"');
  });

  it('returns empty string for empty input', () => {
    expect(esc('')).toBe('');
  });

  it('passes through plain text unchanged', () => {
    expect(esc('hello world')).toBe('hello world');
  });

  // Phase 2.4: null/undefined guard
  it('returns empty string for null input', () => {
    expect(esc(null as any)).toBe('');
  });

  it('returns empty string for undefined input', () => {
    expect(esc(undefined as any)).toBe('');
  });
});

describe('h', () => {
  it('builds element with attrs and children', () => {
    expect(h('div', { class: 'foo' }, 'bar')).toBe('<div class="foo">bar</div>');
  });

  it('builds element with no attrs', () => {
    expect(h('div', null, 'content')).toBe('<div>content</div>');
  });

  it('builds element with no children', () => {
    expect(h('div', null)).toBe('<div></div>');
  });

  it('builds element with undefined attrs', () => {
    expect(h('p', undefined, 'text')).toBe('<p>text</p>');
  });

  it('joins multiple children', () => {
    expect(h('ul', null, '<li>a</li>', '<li>b</li>')).toBe('<ul><li>a</li><li>b</li></ul>');
  });

  it('escapes attribute values', () => {
    const result = h('a', { href: '"><script>alert(1)</script>' });
    expect(result).not.toContain('<script>');
    expect(result).toContain('&lt;script&gt;');
  });

  it('renders void elements as self-closing', () => {
    expect(h('br', null)).toBe('<br />');
    expect(h('hr', null)).toBe('<hr />');
    expect(h('img', { src: 'x.png' })).toMatch(/^<img .* \/>$/);
    expect(h('input', { type: 'text' })).toMatch(/^<input .* \/>$/);
  });

  // Phase 2.1: tag name validation
  it('throws on invalid tag name (script injection)', () => {
    expect(() => h('script', null, 'alert(1)')).toThrow();
  });

  it('throws on tag name with spaces/special chars', () => {
    expect(() => h('div onclick=alert(1)', null)).toThrow();
  });

  it('accepts valid hyphenated tag names', () => {
    expect(h('my-component', null)).toBe('<my-component></my-component>');
  });

  // Phase 2.1: attribute key validation
  it('throws on invalid attribute key', () => {
    expect(() => h('div', { 'onclick=alert(1) x': 'y' })).toThrow();
  });

  // Phase 2.3: complete void element list
  it('renders all standard void elements as self-closing', () => {
    for (const tag of ['area', 'base', 'col', 'embed', 'link', 'meta', 'source', 'track', 'wbr']) {
      expect(h(tag, null)).toBe(`<${tag} />`);
    }
  });
});

describe('badge', () => {
  it('renders badge with variant class', () => {
    const result = badge('ok', 'green');
    expect(result).toBe('<span class="sh-badge sh-badge-green">ok</span>');
  });

  it('defaults to gray variant', () => {
    const result = badge('test');
    expect(result).toContain('sh-badge-gray');
  });

  it('escapes badge text', () => {
    const result = badge('<b>bold</b>');
    expect(result).toContain('&lt;b&gt;bold&lt;/b&gt;');
    expect(result).not.toContain('<b>');
  });

  // Phase 2.2: variant validation
  it('falls back to gray for invalid variant', () => {
    const result = badge('x', 'red"><script>alert(1)</script>' as any);
    expect(result).toContain('sh-badge-gray');
    expect(result).not.toContain('<script>');
  });
});

describe('link', () => {
  it('renders internal link', () => {
    const result = link('Go', '/foo');
    expect(result).toBe('<a class="sh-link" href="/foo">Go</a>');
  });

  it('renders external link with target and rel', () => {
    const result = link('Go', '/foo', { external: true });
    expect(result).toContain('target="_blank"');
    expect(result).toContain('rel="noopener noreferrer"');
  });

  it('escapes href', () => {
    const result = link('x', '"><script>');
    expect(result).not.toContain('<script>');
    expect(result).toContain('&lt;script&gt;');
  });

  it('escapes link text', () => {
    const result = link('<img>', '/');
    expect(result).toContain('&lt;img&gt;');
  });
});

describe('skeletons', () => {
  it('returns N skeleton divs', () => {
    const result = skeletons(3);
    const matches = result.match(/sh-skeleton/g);
    expect(matches).toHaveLength(3);
  });

  it('returns empty string for 0', () => {
    expect(skeletons(0)).toBe('');
  });

  // Phase 3.4: input validation
  it('returns empty string for negative count', () => {
    expect(skeletons(-1)).toBe('');
  });

  it('returns empty string for NaN', () => {
    expect(skeletons(NaN)).toBe('');
  });

  it('caps at 100 for large values', () => {
    const result = skeletons(999);
    const matches = result.match(/sh-skeleton/g);
    expect(matches).toHaveLength(100);
  });
});

describe('timeAgo', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2025-06-15T12:00:00Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('returns empty string for empty input', () => {
    expect(timeAgo('')).toBe('');
  });

  it('returns "just now" for less than 1 minute ago', () => {
    expect(timeAgo('2025-06-15T11:59:30Z')).toBe('just now');
  });

  it('returns minutes ago', () => {
    expect(timeAgo('2025-06-15T11:55:00Z')).toBe('5m ago');
  });

  it('returns hours ago', () => {
    expect(timeAgo('2025-06-15T09:00:00Z')).toBe('3h ago');
  });

  it('returns days ago', () => {
    expect(timeAgo('2025-06-10T12:00:00Z')).toBe('5d ago');
  });

  it('returns locale date string for 30+ days', () => {
    const result = timeAgo('2025-01-01T00:00:00Z');
    // Should be a date string, not "Xd ago"
    expect(result).not.toContain('d ago');
    expect(result).toBeTruthy();
  });

  it('returns fallback for invalid date', () => {
    const result = timeAgo('not-a-date');
    expect(result).toBeTruthy();
  });

  // Phase 3.3: future date handling
  it('returns "just now" for future dates', () => {
    expect(timeAgo('2025-06-15T13:00:00Z')).toBe('just now');
  });
});

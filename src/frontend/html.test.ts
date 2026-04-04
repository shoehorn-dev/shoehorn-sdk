import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { esc, h, badge, link, skeletons, timeAgo } from './html.js';

describe('esc', () => {
  it('escapes < and >', () => {
    expect(esc('<script>')).toBe('&lt;script&gt;');
  });

  it('escapes &', () => {
    expect(esc('a & b')).toBe('a &amp; b');
  });

  it('escapes double quotes', () => {
    expect(esc('"hello"')).toBe('&quot;hello&quot;');
  });

  it('escapes single quotes', () => {
    expect(esc("it's")).toBe('it&#x27;s');
  });

  it('escapes all dangerous chars together', () => {
    expect(esc('<a href="x" onclick=\'alert(1)\'>&')).toBe(
      '&lt;a href=&quot;x&quot; onclick=&#x27;alert(1)&#x27;&gt;&amp;'
    );
  });

  it('returns empty string for empty input', () => {
    expect(esc('')).toBe('');
  });

  it('passes through plain text unchanged', () => {
    expect(esc('hello world')).toBe('hello world');
  });

  it('returns empty string for null input', () => {
    expect(esc(null as any)).toBe('');
  });

  it('returns empty string for undefined input', () => {
    expect(esc(undefined as any)).toBe('');
  });

  // XSS regression: attribute breakout must be impossible
  it('prevents attribute value breakout', () => {
    const result = h('div', { title: '" onclick="alert(1)' });
    // The double quote is escaped, so the attribute cannot break out
    expect(result).toContain('&quot;');
    // The onclick text is safely inside the escaped attribute value, not a real attribute
    expect(result).toBe('<div title="&quot; onclick=&quot;alert(1)"></div>');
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
    expect(result).toContain('&quot;');
  });

  it('renders void elements as self-closing', () => {
    expect(h('br', null)).toBe('<br />');
    expect(h('hr', null)).toBe('<hr />');
    expect(h('img', { src: 'x.png' })).toMatch(/^<img .* \/>$/);
    expect(h('input', { type: 'text' })).toMatch(/^<input .* \/>$/);
  });

  it('throws on invalid tag name (script injection)', () => {
    expect(() => h('script', null, 'alert(1)')).toThrow();
  });

  it('throws on tag name with spaces/special chars', () => {
    expect(() => h('div onclick=alert(1)', null)).toThrow();
  });

  it('accepts valid hyphenated tag names', () => {
    expect(h('my-component', null)).toBe('<my-component></my-component>');
  });

  it('blocks style tag', () => {
    expect(() => h('style', null, 'body{}')).toThrow('Blocked tag: "style"');
  });

  it('blocks iframe tag', () => {
    expect(() => h('iframe', { src: 'https://evil.com' })).toThrow('Blocked tag: "iframe"');
  });

  it('blocks object tag', () => {
    expect(() => h('object', { data: 'x' })).toThrow('Blocked tag: "object"');
  });

  it('blocks form tag', () => {
    expect(() => h('form', { action: '/steal' })).toThrow('Blocked tag: "form"');
  });

  it('blocks on* event handler attributes (onclick)', () => {
    expect(() => h('div', { onclick: 'alert(1)' })).toThrow('Event handler attributes are blocked: "onclick"');
  });

  it('blocks on* event handler attributes (onload)', () => {
    expect(() => h('img', { onload: 'alert(1)', src: 'x.png' })).toThrow('Event handler attributes are blocked: "onload"');
  });

  it('blocks on* event handler attributes case-insensitively (ONCLICK)', () => {
    expect(() => h('div', { ONCLICK: 'alert(1)' })).toThrow('Event handler attributes are blocked: "ONCLICK"');
  });

  it('throws on invalid attribute key', () => {
    expect(() => h('div', { 'onclick=alert(1) x': 'y' })).toThrow();
  });

  it('renders all non-blocked void elements as self-closing', () => {
    for (const tag of ['area', 'br', 'col', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr']) {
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

  it('falls back to gray for invalid variant', () => {
    const result = badge('x', 'red"><script>alert(1)</script>' as any);
    expect(result).toContain('sh-badge-gray');
    expect(result).not.toContain('<script>');
  });

  // Regression: badge now uses h() internally
  it('produces valid HTML via h()', () => {
    const result = badge('Test', 'blue');
    expect(result).toMatch(/^<span class="sh-badge sh-badge-blue">Test<\/span>$/);
  });
});

describe('link', () => {
  it('renders internal link', () => {
    const result = link('Go', '/foo');
    expect(result).toContain('href="/foo"');
    expect(result).toContain('sh-link');
  });

  it('renders external link with target and rel', () => {
    const result = link('Go', '/foo', { external: true });
    expect(result).toContain('target="_blank"');
    expect(result).toContain('rel="noopener noreferrer"');
  });

  it('replaces dangerous href with #', () => {
    const result = link('x', '"><script>');
    expect(result).not.toContain('<script>');
    // Dangerous URL scheme gets replaced with #
    expect(result).toContain('href="#"');
  });

  it('escapes link text', () => {
    const result = link('<img>', '/');
    expect(result).toContain('&lt;img&gt;');
  });

  // XSS regression: javascript: URLs must be blocked
  it('blocks javascript: URLs', () => {
    const result = link('click', 'javascript:alert(1)');
    expect(result).not.toContain('javascript:');
    expect(result).toContain('href="#"');
  });

  it('blocks case-insensitive JAVASCRIPT: URLs', () => {
    const result = link('click', 'JAVASCRIPT:alert(1)');
    expect(result).not.toContain('JAVASCRIPT:');
    expect(result).toContain('href="#"');
  });

  it('blocks data: URLs', () => {
    const result = link('click', 'data:text/html,<script>alert(1)</script>');
    expect(result).not.toContain('data:');
    expect(result).toContain('href="#"');
  });

  it('blocks vbscript: URLs', () => {
    const result = link('click', 'vbscript:msgbox("xss")');
    expect(result).toContain('href="#"');
  });

  it('allows https URLs', () => {
    const result = link('Go', 'https://example.com');
    expect(result).toContain('href="https://example.com"');
  });

  it('allows http URLs', () => {
    const result = link('Go', 'http://example.com');
    expect(result).toContain('href="http://example.com"');
  });

  it('allows relative URLs', () => {
    const result = link('Go', '/path/to/page');
    expect(result).toContain('href="/path/to/page"');
  });

  it('allows hash URLs', () => {
    const result = link('Go', '#section');
    expect(result).toContain('href="#section"');
  });

  it('allows mailto URLs', () => {
    const result = link('Email', 'mailto:user@example.com');
    expect(result).toContain('href="mailto:user@example.com"');
  });

  // Regression: link now uses h() internally
  it('produces valid HTML via h()', () => {
    const result = link('Test', '/path');
    expect(result).toMatch(/^<a /);
    expect(result).toMatch(/<\/a>$/);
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
    expect(result).not.toContain('d ago');
    expect(result).toBeTruthy();
  });

  // W4 fix: invalid dates return original string, not "Invalid Date"
  it('returns original string for invalid date', () => {
    expect(timeAgo('not-a-date')).toBe('not-a-date');
  });

  it('escapes XSS payloads in invalid date strings', () => {
    expect(timeAgo('<script>alert(1)</script>')).toBe('&lt;script&gt;alert(1)&lt;/script&gt;');
  });

  it('returns "just now" for future dates', () => {
    expect(timeAgo('2025-06-15T13:00:00Z')).toBe('just now');
  });
});

describe('defensive guards', () => {
  it('null text and null href do not crash', () => {
    const result = link(null as any, null as any);
    expect(result).toContain('href="#"');
  });

  it('undefined text and undefined href do not crash', () => {
    const result = link(undefined as any, undefined as any);
    expect(result).toContain('href="#"');
  });

  it('throws for null tag name', () => {
    expect(() => h(null as any, null)).toThrow('Invalid tag name');
  });

  it('throws for undefined tag name', () => {
    expect(() => h(undefined as any, null)).toThrow('Invalid tag name');
  });

  it('ftp: URL is blocked', () => {
    const result = link('text', 'ftp://server.com');
    expect(result).toContain('href="#"');
  });

  it('file: URL is blocked', () => {
    const result = link('text', 'file:///etc/passwd');
    expect(result).toContain('href="#"');
  });

  it('data: URL is blocked', () => {
    const result = link('text', 'data:text/html,<h1>hi</h1>');
    expect(result).toContain('href="#"');
  });

  it('void elements silently drop children', () => {
    const result = h('br', null, 'should be ignored');
    expect(result).toBe('<br />');
    expect(result).not.toContain('should be ignored');
  });

  it('blocks embed tag', () => {
    expect(() => h('embed', { src: 'evil.swf' })).toThrow('Blocked tag');
  });

  it('blocks svg tag', () => {
    expect(() => h('svg', null)).toThrow('Blocked tag');
  });

  it('blocks math tag', () => {
    expect(() => h('math', null)).toThrow('Blocked tag');
  });

  it('blocks base tag', () => {
    expect(() => h('base', { href: '/' })).toThrow('Blocked tag');
  });
});

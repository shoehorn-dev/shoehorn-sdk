/**
 * HTML utility functions for Shoehorn addons.
 *
 * HTML builders that help prevent XSS and produce `sh-*` styled markup.
 * Helpers such as {@link esc}, {@link badge}, and {@link link} escape
 * user-supplied text automatically. The lower-level {@link h} helper escapes
 * tag names and attributes, but children are treated as already-safe HTML.
 *
 * **XSS Prevention Guarantees:**
 * - Tag and attribute names are validated against a strict alphanumeric pattern.
 * - Dangerous tags (`script`, `style`, `iframe`, `object`, `form`) are blocked.
 * - Attribute values are escaped via {@link esc}, including
 *   `<`, `>`, `&`, `"`, and `'` characters.
 * - `h()` children must be escaped by callers with {@link esc} unless they
 *   are already-safe HTML fragments.
 * - `javascript:` URLs are blocked in {@link link}.
 *
 * @module
 */

/** Pattern for valid HTML tag names and attribute keys. */
const VALID_NAME = /^[a-zA-Z][a-zA-Z0-9-]*$/;

/** Lookup map for single-pass HTML escaping. */
const ESC_MAP: Record<string, string> = {
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#x27;',
};

/** Dangerous tag names that must not be constructed. */
const BLOCKED_TAGS = new Set([
  'script', 'style', 'iframe', 'object', 'form',
  'embed', 'svg', 'math', 'base',
]);

/**
 * Standard HTML void elements (self-closing, no children).
 * When {@link h} encounters one of these tags, it emits a self-closing tag
 * and ignores any provided children.
 */
const VOID_ELEMENTS = new Set([
  'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input',
  'link', 'meta', 'param', 'source', 'track', 'wbr',
]);

/** Valid badge variant names. */
const VALID_VARIANTS = new Set<string>(['red', 'orange', 'yellow', 'green', 'blue', 'gray']);

/** Pattern matching `on*` event-handler attribute names. */
const EVENT_HANDLER_RE = /^on/i;

/** Allowed URL schemes for link hrefs. */
const SAFE_URL_PATTERN = /^(?:https?:\/\/|\/|#|mailto:)/i;

/**
 * HTML-escape a string to prevent XSS injection.
 *
 * Escapes `<`, `>`, `&`, `"`, and `'` characters using string replacement.
 *
 * @param s - The raw string to escape.
 * @returns The HTML-safe string. Returns `''` for `null` or `undefined`.
 *
 * @example
 * ```ts
 * esc('<img onerror="alert(1)">'); // '&lt;img onerror=&quot;alert(1)&quot;&gt;'
 * esc('"hello"');                  // '&quot;hello&quot;'
 * esc(null as any);                // ''
 * ```
 */
export function esc(s: string): string {
  if (s == null) return '';
  return String(s).replace(/[&<>"']/g, c => ESC_MAP[c]);
}

/**
 * Build an HTML element string safely.
 *
 * Constructs an HTML tag with escaped attributes and concatenated children.
 * Void elements (`br`, `img`, `input`, etc.) are emitted as self-closing tags
 * and any supplied children are silently ignored.
 *
 * @param tag - HTML tag name. Must match `/^[a-zA-Z][a-zA-Z0-9-]*$/` and must
 *   not be a blocked tag (`script`, `style`, `iframe`, `object`, `form`).
 * @param attrs - Attribute key/value map. Keys are validated; values are
 *   HTML-escaped. Pass `null` or `undefined` for no attributes.
 * @param children - Pre-escaped HTML strings to include as inner content.
 *   **Callers must escape user text** with {@link esc} before passing it here.
 * @returns The constructed HTML string.
 * @throws {Error} If `tag` contains invalid characters or is a blocked tag.
 * @throws {Error} If any attribute key contains invalid characters.
 *
 * @example
 * ```ts
 * h('div', { class: 'sh-body' }, h('p', null, esc('Hello')));
 * // '<div class="sh-body"><p>Hello</p></div>'
 *
 * h('img', { src: 'logo.png', alt: 'Logo' });
 * // '<img src="logo.png" alt="Logo" />'
 *
 * h('script', null); // throws Error: Blocked tag: "script"
 * ```
 */
export function h(
  tag: string,
  attrs?: Record<string, string> | null,
  ...children: string[]
): string {
  if (typeof tag !== 'string' || !VALID_NAME.test(tag)) {
    throw new Error(`Invalid tag name: "${String(tag)}"`);
  }
  if (BLOCKED_TAGS.has(tag.toLowerCase())) {
    throw new Error(`Blocked tag: "${tag}"`);
  }

  let attrStr = '';
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (!VALID_NAME.test(k)) {
        throw new Error(`Invalid attribute name: "${k}"`);
      }
      if (EVENT_HANDLER_RE.test(k)) {
        throw new Error(`Event handler attributes are blocked: "${k}"`);
      }
      attrStr += ` ${k}="${esc(v)}"`;
    }
  }
  const inner = children.join('');
  if (VOID_ELEMENTS.has(tag.toLowerCase())) {
    return `<${tag}${attrStr} />`;
  }
  return `<${tag}${attrStr}>${inner}</${tag}>`;
}

/** Badge color variant names, corresponding to `sh-badge-*` CSS classes. */
export type BadgeVariant = 'red' | 'orange' | 'yellow' | 'green' | 'blue' | 'gray';

/**
 * Render a styled badge element.
 *
 * Produces a `<span class="sh-badge sh-badge-{variant}">` with escaped text.
 * Requires {@link injectStyles} to have been called for visual styling.
 *
 * @param text - Badge label text (will be HTML-escaped).
 * @param variant - Color variant. Defaults to `'gray'`.
 *   Unrecognized values silently fall back to `'gray'`.
 * @returns An HTML string for the badge element.
 *
 * @example
 * ```ts
 * badge('Critical', 'red');  // '<span class="sh-badge sh-badge-red">Critical</span>'
 * badge('Open');             // '<span class="sh-badge sh-badge-gray">Open</span>'
 * ```
 */
export function badge(text: string, variant: BadgeVariant = 'gray'): string {
  const safe = VALID_VARIANTS.has(variant) ? variant : 'gray';
  return h('span', { class: `sh-badge sh-badge-${safe}` }, esc(text));
}

/**
 * Render a styled anchor link.
 *
 * Produces an `<a class="sh-link">` with escaped text and href.
 * External links include `target="_blank" rel="noopener noreferrer"`.
 *
 * Blocks `javascript:` and other dangerous URL schemes. Only `http://`,
 * `https://`, `/`, `#`, and `mailto:` URLs are allowed. Dangerous URLs
 * are replaced with `#`.
 *
 * @param text - Link display text (will be HTML-escaped).
 * @param href - Link URL (will be HTML-escaped and scheme-validated).
 * @param opts - Optional settings.
 * @param opts.external - When `true`, the link opens in a new tab with
 *   `noopener noreferrer` for security.
 * @returns An HTML string for the anchor element.
 *
 * @example
 * ```ts
 * link('Docs', 'https://example.com', { external: true });
 * // '<a class="sh-link" href="https://example.com" target="_blank" rel="noopener noreferrer">Docs</a>'
 * ```
 */
export function link(
  text: string,
  href: string,
  opts?: { external?: boolean },
): string {
  // Block dangerous URL schemes (javascript:, data:, vbscript:, etc.)
  const trimmed = (href == null ? '' : String(href)).trim();
  const safeHref = SAFE_URL_PATTERN.test(trimmed) ? trimmed : '#';
  const attrs: Record<string, string> = { class: 'sh-link', href: safeHref };
  if (opts?.external) {
    attrs.target = '_blank';
    attrs.rel = 'noopener noreferrer';
  }
  return h('a', attrs, esc(text));
}

/**
 * Render skeleton loading placeholder rows.
 *
 * Each skeleton is a `<div class="sh-skeleton">` with a pulsing animation.
 * Requires {@link injectStyles} to have been called for visual styling.
 *
 * @param count - Number of skeleton rows to render. The value is floored and
 *   clamped to the range `[0, 100]`. Non-numeric values produce zero rows.
 * @returns Concatenated HTML string of skeleton `div` elements.
 *
 * @example
 * ```ts
 * skeletons(3);
 * // '<div class="sh-skeleton"></div><div class="sh-skeleton"></div><div class="sh-skeleton"></div>'
 * ```
 */
export function skeletons(count: number): string {
  const n = Math.max(0, Math.min(Math.floor(count) || 0, 100));
  return '<div class="sh-skeleton"></div>'.repeat(n);
}

/**
 * Format an ISO timestamp as a human-readable relative time string.
 *
 * Converts an ISO 8601 date into a compact relative label. For dates older
 * than 30 days, falls back to `Date.toLocaleDateString()`.
 *
 * @param iso - An ISO 8601 date string (e.g. `"2025-01-15T08:30:00Z"`).
 * @returns A relative time string:
 *   - `"just now"` for less than 1 minute ago (or future dates)
 *   - `"5m ago"` for minutes
 *   - `"3h ago"` for hours
 *   - `"2d ago"` for days (up to 29)
 *   - An ISO date string (`"2024-01-15"`) for 30+ days
 *   - `''` if `iso` is falsy
 *   - The HTML-escaped original `iso` string if parsing fails
 *
 * @example
 * ```ts
 * timeAgo(new Date(Date.now() - 120_000).toISOString()); // '2m ago'
 * timeAgo('');                                            // ''
 * timeAgo('not-a-date');                                  // 'not-a-date'
 * ```
 */
export function timeAgo(iso: string): string {
  if (!iso) return '';
  try {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return esc(iso);
    const mins = Math.max(0, Math.floor((Date.now() - d.getTime()) / 60_000));
    if (mins < 1) return 'just now';
    if (mins < 60) return `${mins}m ago`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    if (days < 30) return `${days}d ago`;
    return d.toISOString().slice(0, 10);
  } catch {
    return esc(iso);
  }
}

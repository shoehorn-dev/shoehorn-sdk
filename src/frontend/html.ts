/**
 * HTML utility functions for Shoehorn addons.
 *
 * Safe HTML builders that prevent XSS and produce sh-* styled markup.
 */

/** HTML-escape a string to prevent XSS. */
export function esc(s: string): string {
  const el = document.createElement('span');
  el.textContent = s;
  return el.innerHTML;
}

/**
 * Build an HTML element string safely.
 *
 * @param tag - HTML tag name
 * @param attrs - Attribute map (values are escaped) or null
 * @param children - Inner content (assumed pre-escaped HTML strings)
 *
 * @example
 * h('div', { class: 'sh-body' }, h('p', null, esc('Hello')))
 */
export function h(
  tag: string,
  attrs?: Record<string, string> | null,
  ...children: string[]
): string {
  let attrStr = '';
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      attrStr += ` ${k}="${esc(v)}"`;
    }
  }
  const inner = children.join('');
  // Void elements
  if (['br', 'hr', 'img', 'input'].includes(tag)) {
    return `<${tag}${attrStr} />`;
  }
  return `<${tag}${attrStr}>${inner}</${tag}>`;
}

/** Badge variant names matching sh-badge-* classes. */
export type BadgeVariant = 'red' | 'orange' | 'yellow' | 'green' | 'blue' | 'gray';

/**
 * Render a styled badge.
 *
 * @param text - Badge label (will be HTML-escaped)
 * @param variant - Color variant (default: 'gray')
 */
export function badge(text: string, variant: BadgeVariant = 'gray'): string {
  return `<span class="sh-badge sh-badge-${variant}">${esc(text)}</span>`;
}

/**
 * Render a styled link.
 *
 * @param text - Link text (will be HTML-escaped)
 * @param href - URL (will be HTML-escaped)
 * @param opts - Options: external opens in new tab
 */
export function link(
  text: string,
  href: string,
  opts?: { external?: boolean },
): string {
  const extra = opts?.external ? ' target="_blank" rel="noopener noreferrer"' : '';
  return `<a class="sh-link" href="${esc(href)}"${extra}>${esc(text)}</a>`;
}

/**
 * Render N skeleton loading placeholders.
 *
 * @param count - Number of skeleton rows
 */
export function skeletons(count: number): string {
  return Array.from({ length: count }, () => '<div class="sh-skeleton"></div>').join('');
}

/**
 * Format an ISO timestamp as a relative time string.
 *
 * @param iso - ISO 8601 date string
 * @returns Relative time like "5m ago", "3h ago", "2d ago"
 */
export function timeAgo(iso: string): string {
  if (!iso) return '';
  try {
    const d = new Date(iso);
    const mins = Math.floor((Date.now() - d.getTime()) / 60_000);
    if (mins < 1) return 'just now';
    if (mins < 60) return `${mins}m ago`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    if (days < 30) return `${days}d ago`;
    return d.toLocaleDateString();
  } catch {
    return iso;
  }
}

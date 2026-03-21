/**
 * Addon UI Styles
 *
 * CSS classes that match Shoehorn's native widget design language.
 * Uses CSS custom properties from the host app's theme, so these
 * styles automatically adapt to dark/light mode and branding.
 *
 * **CSS Variable Theming:**
 * All colors reference CSS custom properties (`--card`, `--border`,
 * `--muted-foreground`, `--primary`, etc.) with sensible light-mode
 * fallback defaults. When the host app sets these variables (e.g. for
 * dark mode), addon styles adapt automatically -- no extra work needed.
 *
 * **Usage pattern:** call {@link injectStyles} once at startup, then
 * use `sh-*` class names in your HTML markup.
 *
 * Available class prefixes:
 * - `.sh-widget`, `.sh-header`, `.sh-body` -- card layout
 * - `.sh-table` -- data tables with sticky headers
 * - `.sh-badge`, `.sh-link`, `.sh-btn`, `.sh-btn-ghost` -- inline elements
 * - `.sh-input` -- form inputs
 * - `.sh-text-*`, `.sh-font-*`, `.sh-truncate` -- text utilities
 * - `.sh-empty`, `.sh-error` -- empty/error state containers
 * - `.sh-skeleton`, `.sh-spinner` -- loading indicators
 * - `.sh-divider` -- horizontal rule
 *
 * @module
 */

/**
 * Raw CSS string containing all `sh-*` addon style rules.
 *
 * Injected into the document by {@link injectStyles}. Can also be used
 * directly if you need to embed styles in a shadow DOM or build pipeline.
 */
export const ADDON_STYLES = `
/* Widget layout - matches shadcn Card: bg-card rounded-xl border shadow-sm */
.sh-widget {
  height: 100%;
  display: flex;
  flex-direction: column;
  background: hsl(var(--card, 0 0% 100%));
  color: hsl(var(--card-foreground, 222.2 84% 4.9%));
  border-radius: 0.75rem;
  border: 1px solid hsl(var(--border, 214.3 31.8% 91.4%));
  box-shadow: 0 1px 2px 0 rgb(0 0 0 / 0.05);
  overflow: hidden;
}

/* Card header - matches shadcn CardHeader: px-6 pt-6 pb-0, then gap-1.5 */
.sh-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  padding: 24px 24px 0 24px;
}
.sh-header-left {
  display: flex;
  align-items: flex-start;
  gap: 12px;
}
.sh-header-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 8px;
  border-radius: 0.5rem;
  flex-shrink: 0;
}
.sh-header-title {
  font-size: 18px;
  font-weight: 600;
  line-height: 1;
  color: hsl(var(--card-foreground, 222.2 84% 4.9%));
}
.sh-header-subtitle {
  font-size: 14px;
  color: hsl(var(--muted-foreground, 215.4 16.3% 46.9%));
  margin-top: 4px;
}

/* Scrollable body - matches shadcn CardContent: px-6 */
.sh-body {
  flex: 1;
  overflow: auto;
  padding: 16px 24px 24px 24px;
}

/* Table */
.sh-table {
  width: 100%;
  font-size: 12px;
  border-collapse: collapse;
}
.sh-table thead {
  position: sticky;
  top: 0;
  background: hsl(var(--card, 0 0% 100%));
  z-index: 1;
}
.sh-table th {
  text-align: left;
  padding: 6px 12px;
  font-weight: 500;
  color: hsl(var(--muted-foreground, 215.4 16.3% 46.9%));
  white-space: nowrap;
  border-bottom: 1px solid hsl(var(--border, 214.3 31.8% 91.4%));
}
.sh-table th[data-sort] {
  cursor: pointer;
}
.sh-table th[data-sort]:hover {
  color: hsl(var(--foreground, 222.2 84% 4.9%));
}
.sh-table td {
  padding: 6px 12px;
  white-space: nowrap;
}
.sh-table tbody tr {
  border-bottom: 1px solid hsl(var(--border, 214.3 31.8% 91.4%) / 0.5);
  transition: background-color 0.15s;
}
.sh-table tbody tr:hover {
  background: hsl(var(--muted, 210 40% 96.1%) / 0.3);
}

/* Text utilities */
.sh-text-muted { color: hsl(var(--muted-foreground, 215.4 16.3% 46.9%)); }
.sh-text-foreground { color: hsl(var(--foreground, 222.2 84% 4.9%)); }
.sh-text-sm { font-size: 12px; }
.sh-text-xs { font-size: 11px; }
.sh-font-medium { font-weight: 500; }
.sh-truncate { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 300px; }

/* Links */
.sh-link {
  color: hsl(var(--primary, 221.2 83.2% 53.3%));
  text-decoration: none;
  font-weight: 500;
}
.sh-link:hover { text-decoration: underline; }

/* Badges */
.sh-badge {
  display: inline-flex;
  align-items: center;
  padding: 1px 6px;
  border-radius: 4px;
  font-size: 10px;
  font-weight: 500;
  text-transform: capitalize;
}
.sh-badge-red    { background: hsl(0 93% 94%); color: hsl(0 72% 51%); }
.sh-badge-orange { background: hsl(33 100% 96%); color: hsl(21 90% 48%); }
.sh-badge-yellow { background: hsl(55 97% 88%); color: hsl(32 95% 44%); }
.sh-badge-green  { background: hsl(138 76% 94%); color: hsl(142 72% 29%); }
.sh-badge-blue   { background: hsl(214 95% 93%); color: hsl(221 83% 53%); }
.sh-badge-gray   { background: hsl(var(--muted, 210 40% 96.1%)); color: hsl(var(--muted-foreground, 215.4 16.3% 46.9%)); }

/* Type colors (inline text) */
.sh-type-bug   { color: hsl(0 84% 60%); }
.sh-type-story { color: hsl(221 83% 53%); }
.sh-type-epic  { color: hsl(142 71% 45%); }
.sh-type-task  { color: hsl(var(--muted-foreground, 215.4 16.3% 46.9%)); }

/* States */
.sh-empty, .sh-error {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  height: 100%;
  text-align: center;
  padding: 16px;
}
.sh-empty-title, .sh-error-title {
  font-size: 14px;
  font-weight: 500;
  color: hsl(var(--foreground, 222.2 84% 4.9%));
}
.sh-empty-desc, .sh-error-desc {
  font-size: 12px;
  color: hsl(var(--muted-foreground, 215.4 16.3% 46.9%));
  margin-top: 4px;
}

/* Button - solid variant */
.sh-btn {
  padding: 4px 12px;
  font-size: 12px;
  font-weight: 500;
  background: hsl(var(--muted, 210 40% 96.1%));
  border: 1px solid hsl(var(--border, 214.3 31.8% 91.4%));
  border-radius: 6px;
  cursor: pointer;
  color: hsl(var(--foreground, 222.2 84% 4.9%));
  transition: background-color 0.15s;
}
.sh-btn:hover {
  background: hsl(var(--muted, 210 40% 96.1%) / 0.8);
}

/* Button - ghost variant (matches shadcn Button variant=ghost) */
.sh-btn-ghost {
  padding: 6px 8px;
  font-size: 12px;
  background: transparent;
  border: none;
  border-radius: 6px;
  cursor: pointer;
  color: hsl(var(--muted-foreground, 215.4 16.3% 46.9%));
  transition: background-color 0.15s, color 0.15s;
}
.sh-btn-ghost:hover {
  background: hsl(var(--accent, 210 40% 96.1%));
  color: hsl(var(--accent-foreground, 222.2 47.4% 11.2%));
}

/* Form input */
.sh-input {
  padding: 6px 12px;
  font-size: 13px;
  background: hsl(var(--background, 0 0% 100%));
  border: 1px solid hsl(var(--border, 214.3 31.8% 91.4%));
  border-radius: 6px;
  color: hsl(var(--foreground, 222.2 84% 4.9%));
  outline: none;
  transition: border-color 0.15s;
}
.sh-input:focus {
  border-color: hsl(var(--ring, 221.2 83.2% 53.3%));
}
.sh-input::placeholder {
  color: hsl(var(--muted-foreground, 215.4 16.3% 46.9%));
}

/* Divider */
.sh-divider {
  border: none;
  border-top: 1px solid hsl(var(--border, 214.3 31.8% 91.4%));
  margin: 12px 0;
}

/* Loading skeleton */
.sh-skeleton {
  height: 32px;
  background: hsl(var(--muted, 210 40% 96.1%));
  border-radius: 6px;
  margin-bottom: 8px;
  animation: sh-pulse 2s infinite;
}
@keyframes sh-pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.5; } }

/* Spinner */
.sh-spinner {
  display: inline-block;
  width: 16px;
  height: 16px;
  border: 2px solid hsl(var(--muted, 210 40% 96.1%));
  border-top-color: hsl(var(--primary, 221.2 83.2% 53.3%));
  border-radius: 50%;
  animation: sh-spin 0.6s linear infinite;
}
.sh-spinner-lg { width: 24px; height: 24px; border-width: 3px; }
@keyframes sh-spin { to { transform: rotate(360deg); } }

/* Dark mode adjustments via CSS variables - automatic since we use var() everywhere */
`;

/** Tracks whether styles have already been injected into the current document. */
let injected = false;

/**
 * Inject the `sh-*` CSS classes into the document `<head>`.
 *
 * Creates a `<style data-addon-styles="shoehorn-sdk">` element containing
 * {@link ADDON_STYLES} and appends it to `document.head`.
 *
 * **Idempotent:** safe to call multiple times -- subsequent calls are no-ops.
 * The guard is module-scoped, so styles are injected at most once per page load.
 *
 * @remarks Browser-only -- requires `document.head`.
 *
 * @example
 * ```ts
 * import { injectStyles } from '@anthropic/shoehorn-sdk/frontend';
 *
 * // Call once during addon initialization
 * injectStyles();
 * injectStyles(); // no-op, styles already present
 * ```
 */
export function injectStyles(): void {
  if (injected) return;
  const style = document.createElement('style');
  style.setAttribute('data-addon-styles', 'shoehorn-sdk');
  style.textContent = ADDON_STYLES;
  document.head.appendChild(style);
  injected = true;
}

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
 * fallback defaults from the host app's `app.css`. When the host app
 * sets these variables (e.g. for dark mode), addon styles adapt
 * automatically -- no extra work needed.
 *
 * **Usage pattern:** call {@link injectStyles} once at startup, then
 * use `sh-*` class names in your HTML markup.
 *
 * Available class prefixes:
 * - `.sh-widget`, `.sh-header`, `.sh-body` -- card layout
 * - `.sh-table` -- data tables with sticky headers
 * - `.sh-badge`, `.sh-link`, `.sh-btn`, `.sh-btn-*` -- inline elements
 * - `.sh-input`, `.sh-select`, `.sh-textarea`, `.sh-label` -- form controls
 * - `.sh-checkbox`, `.sh-radio`, `.sh-toggle` -- toggleable inputs
 * - `.sh-form-group`, `.sh-form-hint`, `.sh-form-error` -- form layout
 * - `.sh-text-*`, `.sh-font-*`, `.sh-truncate` -- text utilities
 * - `.sh-empty`, `.sh-error` -- empty/error state containers
 * - `.sh-skeleton`, `.sh-spinner` -- loading indicators
 * - `.sh-tabs`, `.sh-tab` -- tab navigation
 * - `.sh-alert`, `.sh-alert-*` -- feedback alerts
 * - `.sh-progress` -- progress bars
 * - `.sh-avatar` -- user avatars
 * - `.sh-stat` -- stat/metric cards
 * - `.sh-kv-list` -- key-value display
 * - `.sh-tag` -- removable tags/chips
 * - `.sh-overlay`, `.sh-dialog` -- modal dialogs
 * - `.sh-tooltip` -- CSS-only tooltips
 * - `.sh-dropdown` -- dropdown menus
 * - `.sh-breadcrumbs` -- breadcrumb navigation
 * - `.sh-pagination` -- pagination controls
 * - `.sh-flex`, `.sh-grid`, `.sh-gap-*`, `.sh-p-*` -- layout utilities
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
/* ==========================================================================
   Widget layout - matches shadcn Card: bg-card rounded-xl border shadow-sm
   ========================================================================== */
.sh-widget {
  height: 100%;
  display: flex;
  flex-direction: column;
  background: hsl(var(--card, 0 0% 100%));
  color: hsl(var(--card-foreground, 220 18% 20%));
  border-radius: 0.75rem;
  border: 1px solid hsl(var(--border, 214.3 31.8% 87%));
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
  color: hsl(var(--card-foreground, 220 18% 20%));
}
.sh-header-subtitle {
  font-size: 14px;
  color: hsl(var(--muted-foreground, 215.4 16.3% 40%));
  margin-top: 4px;
}

/* Scrollable body - matches shadcn CardContent: px-6 */
.sh-body {
  flex: 1;
  overflow: auto;
  padding: 16px 24px 24px 24px;
}

/* ==========================================================================
   Table
   ========================================================================== */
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
  color: hsl(var(--muted-foreground, 215.4 16.3% 40%));
  white-space: nowrap;
  border-bottom: 1px solid hsl(var(--border, 214.3 31.8% 87%));
}
.sh-table th[data-sort] {
  cursor: pointer;
}
.sh-table th[data-sort]:hover {
  color: hsl(var(--foreground, 220 18% 20%));
}
.sh-table td {
  padding: 6px 12px;
  white-space: nowrap;
}
.sh-table tbody tr {
  border-bottom: 1px solid hsl(var(--border, 214.3 31.8% 87%) / 0.5);
  transition: background-color 0.15s;
}
.sh-table tbody tr:hover {
  background: hsl(var(--muted, 210 40% 94%) / 0.3);
}

/* ==========================================================================
   Text utilities
   ========================================================================== */
.sh-text-muted { color: hsl(var(--muted-foreground, 215.4 16.3% 40%)); }
.sh-text-foreground { color: hsl(var(--foreground, 220 18% 20%)); }
.sh-text-destructive { color: hsl(var(--destructive, 0 84.2% 60.2%)); }
.sh-text-primary { color: hsl(var(--primary, 221.2 83.2% 53.3%)); }
.sh-text-sm { font-size: 12px; }
.sh-text-xs { font-size: 11px; }
.sh-text-lg { font-size: 18px; }
.sh-text-center { text-align: center; }
.sh-text-right { text-align: right; }
.sh-text-left { text-align: left; }
.sh-font-medium { font-weight: 500; }
.sh-font-semibold { font-weight: 600; }
.sh-font-bold { font-weight: 700; }
.sh-truncate { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 300px; }

/* ==========================================================================
   Links
   ========================================================================== */
.sh-link {
  color: hsl(var(--primary, 221.2 83.2% 53.3%));
  text-decoration: none;
  font-weight: 500;
}
.sh-link:hover { text-decoration: underline; }

/* ==========================================================================
   Badges
   ========================================================================== */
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
.sh-badge-gray   { background: hsl(var(--muted, 210 40% 94%)); color: hsl(var(--muted-foreground, 215.4 16.3% 40%)); }

/* Type colors (inline text) */
.sh-type-bug   { color: hsl(0 84% 60%); }
.sh-type-story { color: hsl(221 83% 53%); }
.sh-type-epic  { color: hsl(142 71% 45%); }
.sh-type-task  { color: hsl(var(--muted-foreground, 215.4 16.3% 40%)); }

/* ==========================================================================
   States
   ========================================================================== */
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
  color: hsl(var(--foreground, 220 18% 20%));
}
.sh-empty-desc, .sh-error-desc {
  font-size: 12px;
  color: hsl(var(--muted-foreground, 215.4 16.3% 40%));
  margin-top: 4px;
}

/* ==========================================================================
   Buttons
   ========================================================================== */

/* Button base (default/secondary variant) */
.sh-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 4px 12px;
  font-size: 12px;
  font-weight: 500;
  background: hsl(var(--muted, 210 40% 94%));
  border: 1px solid hsl(var(--border, 214.3 31.8% 87%));
  border-radius: 6px;
  cursor: pointer;
  color: hsl(var(--foreground, 220 18% 20%));
  transition: background-color 0.15s;
  white-space: nowrap;
}
.sh-btn:hover {
  background: hsl(var(--muted, 210 40% 94%) / 0.8);
}
.sh-btn:disabled {
  opacity: 0.5;
  pointer-events: none;
}

/* Button - primary variant (matches host default button) */
.sh-btn-primary {
  background: hsl(var(--primary, 221.2 83.2% 53.3%));
  color: hsl(var(--primary-foreground, 210 40% 98%));
  border-color: transparent;
  box-shadow: 0 1px 2px 0 rgb(0 0 0 / 0.05);
}
.sh-btn-primary:hover {
  background: hsl(var(--primary, 221.2 83.2% 53.3%) / 0.9);
}

/* Button - destructive variant */
.sh-btn-destructive {
  background: hsl(var(--destructive, 0 84.2% 60.2%));
  color: white;
  border-color: transparent;
  box-shadow: 0 1px 2px 0 rgb(0 0 0 / 0.05);
}
.sh-btn-destructive:hover {
  background: hsl(var(--destructive, 0 84.2% 60.2%) / 0.9);
}

/* Button - outline variant */
.sh-btn-outline {
  background: hsl(var(--background, 0 0% 99%));
  border: 1px solid hsl(var(--border, 214.3 31.8% 87%));
  box-shadow: 0 1px 2px 0 rgb(0 0 0 / 0.05);
}
.sh-btn-outline:hover {
  background: hsl(var(--accent, 210 40% 92%));
  color: hsl(var(--accent-foreground, 220 18% 20%));
}

/* Button - ghost variant (matches shadcn Button variant=ghost) */
.sh-btn-ghost {
  padding: 6px 8px;
  font-size: 12px;
  background: transparent;
  border: none;
  border-radius: 6px;
  cursor: pointer;
  color: hsl(var(--muted-foreground, 215.4 16.3% 40%));
  transition: background-color 0.15s, color 0.15s;
}
.sh-btn-ghost:hover {
  background: hsl(var(--accent, 210 40% 92%));
  color: hsl(var(--accent-foreground, 220 18% 20%));
}

/* Button sizes */
.sh-btn-sm { height: 32px; padding: 4px 12px; font-size: 12px; border-radius: 6px; }
.sh-btn-lg { height: 40px; padding: 8px 24px; font-size: 14px; border-radius: 6px; }
.sh-btn-icon { width: 36px; height: 36px; padding: 0; }

/* ==========================================================================
   Form controls
   ========================================================================== */

/* Input */
.sh-input {
  padding: 6px 12px;
  font-size: 13px;
  background: hsl(var(--background, 0 0% 99%));
  border: 1px solid hsl(var(--input, 214.3 31.8% 87%));
  border-radius: 6px;
  color: hsl(var(--foreground, 220 18% 20%));
  outline: none;
  transition: border-color 0.15s;
}
.sh-input:focus {
  border-color: hsl(var(--ring, 221.2 83.2% 53.3%));
}
.sh-input::placeholder {
  color: hsl(var(--muted-foreground, 215.4 16.3% 40%));
}

/* Label */
.sh-label {
  font-size: 14px;
  font-weight: 500;
  color: hsl(var(--foreground, 220 18% 20%));
  display: block;
  margin-bottom: 4px;
}

/* Select */
.sh-select {
  padding: 6px 32px 6px 12px;
  font-size: 13px;
  background: hsl(var(--background, 0 0% 99%));
  border: 1px solid hsl(var(--input, 214.3 31.8% 87%));
  border-radius: 6px;
  color: hsl(var(--foreground, 220 18% 20%));
  outline: none;
  appearance: none;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%236b7280' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E");
  background-repeat: no-repeat;
  background-position: right 8px center;
  background-size: 16px;
  transition: border-color 0.15s;
  cursor: pointer;
}
.sh-select:focus {
  border-color: hsl(var(--ring, 221.2 83.2% 53.3%));
}

/* Textarea */
.sh-textarea {
  padding: 6px 12px;
  font-size: 13px;
  font-family: inherit;
  background: hsl(var(--background, 0 0% 99%));
  border: 1px solid hsl(var(--input, 214.3 31.8% 87%));
  border-radius: 6px;
  color: hsl(var(--foreground, 220 18% 20%));
  outline: none;
  min-height: 80px;
  resize: vertical;
  transition: border-color 0.15s;
}
.sh-textarea:focus {
  border-color: hsl(var(--ring, 221.2 83.2% 53.3%));
}
.sh-textarea::placeholder {
  color: hsl(var(--muted-foreground, 215.4 16.3% 40%));
}

/* Checkbox and radio */
.sh-checkbox, .sh-radio {
  width: 16px;
  height: 16px;
  accent-color: hsl(var(--primary, 221.2 83.2% 53.3%));
  cursor: pointer;
}

/* Toggle switch */
.sh-toggle {
  width: 36px;
  height: 20px;
  border-radius: 9999px;
  background: hsl(var(--muted, 210 40% 94%));
  border: 1px solid hsl(var(--border, 214.3 31.8% 87%));
  cursor: pointer;
  position: relative;
  transition: background-color 0.2s;
  flex-shrink: 0;
}
.sh-toggle::after {
  content: '';
  position: absolute;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: white;
  top: 1px;
  left: 1px;
  transition: transform 0.2s;
  box-shadow: 0 1px 2px 0 rgb(0 0 0 / 0.1);
}
.sh-toggle-on {
  background: hsl(var(--primary, 221.2 83.2% 53.3%));
  border-color: transparent;
}
.sh-toggle-on::after {
  transform: translateX(16px);
}

/* Form group layout */
.sh-form-group {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.sh-form-hint {
  font-size: 11px;
  color: hsl(var(--muted-foreground, 215.4 16.3% 40%));
}
.sh-form-error {
  font-size: 11px;
  color: hsl(var(--destructive, 0 84.2% 60.2%));
}

/* Input group (prefix/suffix addons) */
.sh-input-group {
  display: flex;
}
.sh-input-group .sh-input {
  border-radius: 0;
}
.sh-input-group .sh-input:first-child {
  border-radius: 6px 0 0 6px;
}
.sh-input-group .sh-input:last-child {
  border-radius: 0 6px 6px 0;
}
.sh-input-addon {
  padding: 6px 12px;
  font-size: 13px;
  background: hsl(var(--muted, 210 40% 94%));
  border: 1px solid hsl(var(--input, 214.3 31.8% 87%));
  color: hsl(var(--muted-foreground, 215.4 16.3% 40%));
  display: flex;
  align-items: center;
  white-space: nowrap;
}

/* ==========================================================================
   Divider
   ========================================================================== */
.sh-divider {
  border: none;
  border-top: 1px solid hsl(var(--border, 214.3 31.8% 87%));
  margin: 12px 0;
}

/* ==========================================================================
   Loading indicators
   ========================================================================== */
.sh-skeleton {
  height: 32px;
  background: hsl(var(--muted, 210 40% 94%));
  border-radius: 6px;
  margin-bottom: 8px;
  animation: sh-pulse 2s infinite;
}
@keyframes sh-pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.5; } }

.sh-spinner {
  display: inline-block;
  width: 16px;
  height: 16px;
  border: 2px solid hsl(var(--muted, 210 40% 94%));
  border-top-color: hsl(var(--primary, 221.2 83.2% 53.3%));
  border-radius: 50%;
  animation: sh-spin 0.6s linear infinite;
}
.sh-spinner-lg { width: 24px; height: 24px; border-width: 3px; }
@keyframes sh-spin { to { transform: rotate(360deg); } }

/* ==========================================================================
   Tabs - matches host tabs-list/tabs-trigger (segmented pill style)
   ========================================================================== */
.sh-tabs {
  display: inline-flex;
  height: 40px;
  align-items: center;
  justify-content: center;
  border-radius: 6px;
  background: hsl(var(--muted, 210 40% 94%));
  padding: 4px;
  color: hsl(var(--muted-foreground, 215.4 16.3% 40%));
}
.sh-tab {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  white-space: nowrap;
  border-radius: 4px;
  padding: 6px 12px;
  font-size: 14px;
  font-weight: 500;
  cursor: pointer;
  background: transparent;
  border: none;
  color: inherit;
  transition: all 0.15s;
}
.sh-tab:hover {
  color: hsl(var(--foreground, 220 18% 20%));
}
.sh-tab-active, .sh-tab[data-state="active"] {
  background: hsl(var(--background, 0 0% 99%));
  color: hsl(var(--foreground, 220 18% 20%));
  box-shadow: 0 1px 2px 0 rgb(0 0 0 / 0.05);
}

/* ==========================================================================
   Breadcrumbs
   ========================================================================== */
.sh-breadcrumbs {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 13px;
}
.sh-breadcrumb {
  color: hsl(var(--muted-foreground, 215.4 16.3% 40%));
  text-decoration: none;
}
.sh-breadcrumb:hover {
  color: hsl(var(--foreground, 220 18% 20%));
  text-decoration: underline;
}
.sh-breadcrumb-current {
  color: hsl(var(--foreground, 220 18% 20%));
  font-weight: 500;
}
.sh-breadcrumb-sep {
  color: hsl(var(--muted-foreground, 215.4 16.3% 40%));
}

/* ==========================================================================
   Pagination
   ========================================================================== */
.sh-pagination {
  display: flex;
  align-items: center;
  gap: 4px;
}
.sh-page-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 32px;
  height: 32px;
  padding: 4px 8px;
  font-size: 12px;
  font-weight: 500;
  border-radius: 6px;
  border: 1px solid hsl(var(--border, 214.3 31.8% 87%));
  background: hsl(var(--background, 0 0% 99%));
  color: hsl(var(--foreground, 220 18% 20%));
  cursor: pointer;
  transition: background-color 0.15s;
}
.sh-page-btn:hover {
  background: hsl(var(--accent, 210 40% 92%));
}
.sh-page-btn:disabled {
  opacity: 0.5;
  pointer-events: none;
}
.sh-page-btn-active {
  background: hsl(var(--primary, 221.2 83.2% 53.3%));
  color: hsl(var(--primary-foreground, 210 40% 98%));
  border-color: transparent;
}

/* ==========================================================================
   Alerts - feedback messages
   ========================================================================== */
.sh-alert {
  padding: 12px 16px;
  border-radius: 6px;
  font-size: 13px;
  border: 1px solid;
  display: flex;
  gap: 8px;
  align-items: flex-start;
}
.sh-alert-info {
  background: hsl(214 95% 93%);
  border-color: hsl(221 83% 53% / 0.3);
  color: hsl(221 83% 53%);
}
.sh-alert-warning {
  background: hsl(55 97% 88%);
  border-color: hsl(32 95% 44% / 0.3);
  color: hsl(32 95% 44%);
}
.sh-alert-error {
  background: hsl(0 93% 94%);
  border-color: hsl(0 72% 51% / 0.3);
  color: hsl(0 72% 51%);
}
.sh-alert-success {
  background: hsl(138 76% 94%);
  border-color: hsl(142 72% 29% / 0.3);
  color: hsl(142 72% 29%);
}
.sh-alert-title {
  font-weight: 600;
  margin-bottom: 2px;
}
.sh-alert-desc {
  font-size: 12px;
  opacity: 0.9;
}

/* ==========================================================================
   Progress bar - matches host progress component
   ========================================================================== */
.sh-progress {
  position: relative;
  height: 8px;
  width: 100%;
  overflow: hidden;
  border-radius: 9999px;
  background: hsl(var(--primary, 221.2 83.2% 53.3%) / 0.2);
}
.sh-progress-bar {
  height: 100%;
  width: 100%;
  flex: 1;
  background: hsl(var(--primary, 221.2 83.2% 53.3%));
  border-radius: 9999px;
  transition: transform 0.3s;
}
.sh-progress-sm {
  height: 4px;
}

/* ==========================================================================
   Avatar - matches host avatar component (rounded-[15%], not circular)
   ========================================================================== */
.sh-avatar {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border-radius: 15%;
  background: hsl(var(--muted, 210 40% 94%));
  color: hsl(var(--muted-foreground, 215.4 16.3% 40%));
  font-size: 12px;
  font-weight: 600;
  overflow: hidden;
  flex-shrink: 0;
}
.sh-avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.sh-avatar-sm { width: 24px; height: 24px; font-size: 10px; }
.sh-avatar-lg { width: 40px; height: 40px; font-size: 14px; }

/* ==========================================================================
   Key-value list
   ========================================================================== */
.sh-kv-list {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 4px 12px;
  font-size: 13px;
}
.sh-kv-key {
  color: hsl(var(--muted-foreground, 215.4 16.3% 40%));
  font-weight: 500;
  white-space: nowrap;
}
.sh-kv-value {
  color: hsl(var(--foreground, 220 18% 20%));
}

/* ==========================================================================
   Stat / metric cards
   ========================================================================== */
.sh-stat {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.sh-stat-value {
  font-size: 24px;
  font-weight: 700;
  color: hsl(var(--foreground, 220 18% 20%));
  line-height: 1;
}
.sh-stat-label {
  font-size: 12px;
  color: hsl(var(--muted-foreground, 215.4 16.3% 40%));
}
.sh-stat-delta {
  font-size: 12px;
  font-weight: 500;
}
.sh-stat-delta-up { color: hsl(142 72% 29%); }
.sh-stat-delta-down { color: hsl(0 72% 51%); }

/* ==========================================================================
   Tags / chips (removable, distinct from badges)
   ========================================================================== */
.sh-tag {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 8px;
  border-radius: 9999px;
  font-size: 11px;
  background: hsl(var(--muted, 210 40% 94%));
  color: hsl(var(--muted-foreground, 215.4 16.3% 40%));
  border: 1px solid hsl(var(--border, 214.3 31.8% 87%));
}
.sh-tag-remove {
  cursor: pointer;
  opacity: 0.6;
  font-size: 14px;
  line-height: 1;
  background: none;
  border: none;
  color: inherit;
  padding: 0;
}
.sh-tag-remove:hover { opacity: 1; }

/* ==========================================================================
   Overlay / Dialog - matches host dialog component
   ========================================================================== */
.sh-overlay {
  position: fixed;
  inset: 0;
  background: rgb(0 0 0 / 0.5);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 50;
}
.sh-dialog {
  background: hsl(var(--background, 0 0% 99%));
  border-radius: 8px;
  border: 1px solid hsl(var(--border, 214.3 31.8% 87%));
  box-shadow: 0 10px 25px rgb(0 0 0 / 0.1);
  padding: 24px;
  max-width: 512px;
  width: 100%;
  display: grid;
  gap: 16px;
}
.sh-dialog-title {
  font-size: 18px;
  font-weight: 600;
  color: hsl(var(--foreground, 220 18% 20%));
}
.sh-dialog-desc {
  font-size: 14px;
  color: hsl(var(--muted-foreground, 215.4 16.3% 40%));
}
.sh-dialog-footer {
  display: flex;
  flex-direction: row;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 8px;
}

/* ==========================================================================
   Tooltip - CSS-only, matches host tooltip (bg-primary text-primary-foreground)
   ========================================================================== */
.sh-tooltip {
  position: relative;
}
.sh-tooltip::after {
  content: attr(data-tooltip);
  position: absolute;
  bottom: calc(100% + 6px);
  left: 50%;
  transform: translateX(-50%);
  padding: 4px 12px;
  border-radius: 6px;
  font-size: 12px;
  white-space: nowrap;
  pointer-events: none;
  opacity: 0;
  background: hsl(var(--primary, 221.2 83.2% 53.3%));
  color: hsl(var(--primary-foreground, 210 40% 98%));
  transition: opacity 0.15s;
  z-index: 50;
}
.sh-tooltip:hover::after { opacity: 1; }

/* ==========================================================================
   Dropdown menu - matches host dropdown-menu component
   ========================================================================== */
.sh-dropdown {
  position: absolute;
  min-width: 128px;
  overflow-y: auto;
  overflow-x: hidden;
  background: hsl(var(--popover, 0 0% 100%));
  color: hsl(var(--popover-foreground, 220 18% 20%));
  border: 1px solid hsl(var(--border, 214.3 31.8% 87%));
  border-radius: 6px;
  box-shadow: 0 4px 12px rgb(0 0 0 / 0.1);
  z-index: 40;
  padding: 4px;
}
.sh-dropdown-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 8px;
  font-size: 14px;
  cursor: default;
  border-radius: 4px;
  color: inherit;
  transition: background-color 0.1s;
}
.sh-dropdown-item:hover {
  background: hsl(var(--accent, 210 40% 92%));
  color: hsl(var(--accent-foreground, 220 18% 20%));
}
.sh-dropdown-separator {
  height: 1px;
  background: hsl(var(--border, 214.3 31.8% 87%));
  margin: 4px -4px;
}

/* ==========================================================================
   Layout utilities
   ========================================================================== */

/* Flex */
.sh-flex { display: flex; }
.sh-flex-col { display: flex; flex-direction: column; }
.sh-flex-wrap { flex-wrap: wrap; }
.sh-flex-1 { flex: 1; }
.sh-items-center { align-items: center; }
.sh-items-start { align-items: flex-start; }
.sh-items-end { align-items: flex-end; }
.sh-justify-center { justify-content: center; }
.sh-justify-between { justify-content: space-between; }
.sh-justify-end { justify-content: flex-end; }

/* Gap (4px grid) */
.sh-gap-1 { gap: 4px; }
.sh-gap-2 { gap: 8px; }
.sh-gap-3 { gap: 12px; }
.sh-gap-4 { gap: 16px; }
.sh-gap-6 { gap: 24px; }
.sh-gap-8 { gap: 32px; }

/* Grid */
.sh-grid { display: grid; }
.sh-grid-2 { grid-template-columns: repeat(2, 1fr); }
.sh-grid-3 { grid-template-columns: repeat(3, 1fr); }
.sh-grid-4 { grid-template-columns: repeat(4, 1fr); }

/* Padding */
.sh-p-0 { padding: 0; }
.sh-p-1 { padding: 4px; }
.sh-p-2 { padding: 8px; }
.sh-p-3 { padding: 12px; }
.sh-p-4 { padding: 16px; }
.sh-p-6 { padding: 24px; }
.sh-px-2 { padding-left: 8px; padding-right: 8px; }
.sh-px-4 { padding-left: 16px; padding-right: 16px; }
.sh-py-2 { padding-top: 8px; padding-bottom: 8px; }
.sh-py-4 { padding-top: 16px; padding-bottom: 16px; }

/* Margin */
.sh-m-0 { margin: 0; }
.sh-mt-1 { margin-top: 4px; }
.sh-mt-2 { margin-top: 8px; }
.sh-mt-4 { margin-top: 16px; }
.sh-mb-2 { margin-bottom: 8px; }
.sh-mb-4 { margin-bottom: 16px; }
.sh-ml-auto { margin-left: auto; }

/* Sizing */
.sh-w-full { width: 100%; }
.sh-h-full { height: 100%; }
.sh-max-w-sm { max-width: 384px; }
.sh-max-w-md { max-width: 448px; }
.sh-max-w-lg { max-width: 512px; }

/* Misc */
.sh-sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0,0,0,0); border: 0; }
.sh-overflow-hidden { overflow: hidden; }
.sh-overflow-auto { overflow: auto; }
.sh-rounded { border-radius: 6px; }
.sh-rounded-full { border-radius: 9999px; }
.sh-border { border: 1px solid hsl(var(--border, 214.3 31.8% 87%)); }
.sh-shadow-sm { box-shadow: 0 1px 2px 0 rgb(0 0 0 / 0.05); }
.sh-hidden { display: none; }

/* Dark mode adjustments via CSS variables - automatic since we use var() everywhere */
`;

/**
 * Inject the `sh-*` CSS classes into the document or a shadow root.
 *
 * Creates a `<style data-addon-styles="shoehorn-sdk">` element containing
 * {@link ADDON_STYLES} and appends it to the given target container.
 *
 * **Idempotent:** safe to call multiple times on the same target --
 * subsequent calls are no-ops. The guard checks the DOM directly, so it
 * works correctly across multiple SDK instances and survives HMR cycles.
 *
 * @remarks Browser-only -- requires `document`. No-ops silently in
 * non-browser environments (SSR, Node.js tests without DOM).
 *
 * @param target - Where to inject the styles. Defaults to `document.head`.
 *   Pass a `ShadowRoot` to scope styles within a shadow DOM boundary.
 *
 * @example
 * ```ts
 * import { injectStyles } from '@shoehorn-dev/addon-sdk/frontend';
 *
 * // Inject into document head (default)
 * injectStyles();
 *
 * // Inject into a shadow root for encapsulated styling
 * const shadow = element.attachShadow({ mode: 'open' });
 * injectStyles(shadow);
 * ```
 */
export function injectStyles(target?: ParentNode): void {
  if (typeof document === 'undefined') return;
  const container = target ?? document.head;
  if (container.querySelector('style[data-addon-styles="shoehorn-sdk"]')) return;
  const style = document.createElement('style');
  style.setAttribute('data-addon-styles', 'shoehorn-sdk');
  style.textContent = ADDON_STYLES;
  container.appendChild(style);
}

/**
 * Component wrapper for Shoehorn addons.
 *
 * Wraps vanilla JS component factories into Svelte 5 compatible components.
 * Includes built-in error boundaries so addon failures never crash the host app.
 *
 * @remarks Browser-only -- creates DOM elements via `document.createElement`.
 *
 * @module
 */

import type { AddonComponent, ComponentFactory } from './types.js';

/**
 * Default prop keys extracted from Svelte 5 reactive proxy objects.
 * Covers the standard props for both tab and widget components:
 * `entityId`, `entityType`, `entityName`, `addonSlug`, `config`, `teamId`, `size`.
 */
export const DEFAULT_PROP_KEYS = [
  'entityId', 'entityType', 'entityName', 'addonSlug', 'config', 'teamId', 'size',
] as const;

/**
 * Extract plain values from a Svelte 5 reactive props proxy.
 *
 * Svelte 5 passes props as a `Proxy` with getter traps. This function reads
 * each key, invoking it if it is a function (Svelte 5 getter style),
 * and collects defined values into a plain object.
 *
 * Properties that throw on access are silently skipped. Svelte internal
 * keys (starting with `$$`) are always excluded.
 *
 * @param props - The Svelte 5 reactive props proxy (or any object).
 *   Returns an empty object if `props` is falsy or not an object.
 * @param keys - Explicit keys to extract. When omitted, all enumerable
 *   non-internal keys are extracted — including custom addon props.
 * @returns A plain object containing only the keys that resolved to
 *   non-`undefined` values.
 *
 * @example
 * ```ts
 * const plain = extractPlainProps(svelteProps);
 * // { entityId: 'abc', addonSlug: 'jira-sync', myCustomProp: 'value', ... }
 * ```
 */
export function extractPlainProps(
  props: Record<string, unknown>,
  keys?: readonly string[],
): Record<string, unknown> {
  const plain: Record<string, unknown> = {};
  if (!props || typeof props !== 'object') return plain;

  const effectiveKeys = keys ?? Object.keys(props);
  for (const key of effectiveKeys) {
    if (key.startsWith('$$')) continue;
    try {
      const raw = (props as Record<string, unknown>)[key];
      const val = typeof raw === 'function' ? (raw as () => unknown)() : raw;
      if (val !== undefined) plain[key] = val;
    } catch {
      // Skip inaccessible props -- Svelte 5 proxies may throw on certain keys
    }
  }
  return plain;
}

/**
 * Wrap a vanilla JS component factory into a Svelte 5 compatible component.
 *
 * Svelte 5 dynamic components are invoked as `Component(anchorNode, props)`.
 * This wrapper handles:
 * 1. Creating a full-size container `div` and inserting it before the anchor.
 * 2. Extracting plain props from the Svelte reactive proxy.
 * 3. Calling the factory with `{ target, props }`.
 * 4. Returning a teardown function that calls `instance.destroy()` and removes the container.
 *
 * **Error boundary behavior:**
 * - If the factory throws, an inline error fallback message is rendered instead
 *   of propagating the error to the host application.
 * - If `destroy()` throws during teardown, the error is logged but not propagated.
 *
 * @remarks Browser-only -- manipulates the DOM directly.
 *
 * @param factory - A {@link ComponentFactory} that creates a component instance
 *   given `{ target, props }`. Must return an object with a `destroy()` method.
 * @param propKeys - Keys to extract from the Svelte props proxy. Without them,
 *   every enumerable key that isn't Svelte-internal is taken, custom props included.
 * @returns A function compatible with Svelte 5's dynamic component protocol,
 *   tagged with `$$typeof = Symbol.for('svelte.component')`.
 *
 * @example
 * ```ts
 * import { wrapVanillaComponent } from '@shoehorn-dev/addon-sdk/frontend';
 *
 * const MyComponent = wrapVanillaComponent(({ target, props }) => {
 *   target.innerHTML = h('div', null, esc(String(props.entityName ?? '')));
 *   return { destroy() { target.innerHTML = ''; } };
 * });
 *
 * export const tabs = [{ id: 'my-tab', label: 'My Tab', component: MyComponent }];
 * ```
 */
export function wrapVanillaComponent<P extends Record<string, unknown>>(
  factory: ComponentFactory<P>,
  propKeys?: readonly string[],
): AddonComponent {
  function WrappedComponent(anchor: Node, props: Record<string, unknown>): () => void {
    const container = document.createElement('div');
    container.style.width = '100%';
    container.style.height = '100%';

    // Svelte 5 passes an anchor node - insert before it
    if (anchor && anchor.parentNode) {
      anchor.parentNode.insertBefore(container, anchor);
    } else if (anchor instanceof HTMLElement) {
      anchor.appendChild(container);
    }

    const plainProps = extractPlainProps(props, propKeys);

    let instance: { destroy(): void } | null = null;
    try {
      const result = factory({ target: container, props: plainProps as P });
      if (result != null && typeof (result as any).then === 'function') {
        console.warn(
          '[shoehorn-sdk] Component factory returned a Promise. ' +
          'Factories must be synchronous — async setup will not render correctly. ' +
          'Fetch data before calling the factory, or render a loading state and update later.',
        );
        instance = null;
        container.innerHTML =
          '<div style="padding:8px;color:hsl(0 72% 51%);font-size:12px;">' +
          'Addon component failed to load (async factory).</div>';
      } else {
        instance = result;
      }
    } catch (err) {
      // Error boundary: render fallback instead of crashing the host app
      console.error('[shoehorn-sdk] Addon component failed to load:', err);
      container.innerHTML =
        '<div style="padding:8px;color:hsl(0 72% 51%);font-size:12px;">' +
        'Addon component failed to load.</div>';
    }

    // Return cleanup function (Svelte 5 component teardown)
    return () => {
      try {
        instance?.destroy();
      } catch (err) {
        console.error('[shoehorn-sdk] Addon component destroy() failed:', err);
      }
      instance = null;
      container.remove();
    };
  }

  // Mark as component for Svelte's internal checks
  (WrappedComponent as unknown as Record<string, unknown>).$$typeof = Symbol.for('svelte.component');

  return WrappedComponent as AddonComponent;
}

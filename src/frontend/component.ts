/**
 * Component wrapper for Shoehorn addons.
 *
 * Wraps vanilla JS component factories into Svelte 5 compatible components.
 * Source: extracted from jira-sync/src/frontend.ts
 */

import type { ComponentFactory } from './types.js';

/** Default prop keys extracted from Svelte 5 reactive proxy objects. */
export const DEFAULT_PROP_KEYS = [
  'entityId', 'entityType', 'entityName', 'addonSlug', 'config', 'teamId', 'size',
] as const;

/**
 * Extract plain values from a Svelte 5 reactive props proxy.
 * Svelte 5 props may be a Proxy with getters; this reads each key safely.
 */
export function extractPlainProps(
  props: Record<string, unknown>,
  keys: readonly string[] = DEFAULT_PROP_KEYS,
): Record<string, unknown> {
  const plain: Record<string, unknown> = {};
  if (!props || typeof props !== 'object') return plain;

  for (const key of keys) {
    try {
      const val = typeof (props as Record<string, unknown>)[key] === 'function'
        ? ((props as Record<string, () => unknown>)[key])()
        : (props as Record<string, unknown>)[key];
      if (val !== undefined) plain[key] = val;
    } catch {
      // Skip inaccessible props
    }
  }
  return plain;
}

/**
 * Wraps a vanilla JS component factory into a Svelte 5 compatible component.
 *
 * Svelte 5 dynamic components call the component function as:
 *   Component(anchor_node, props)
 * where anchor_node is a DOM node and props is a reactive props object.
 *
 * @param factory - A function that creates a component instance given { target, props }
 * @param propKeys - Keys to extract from the Svelte props proxy (defaults to common addon props)
 * @returns A function usable as a Svelte 5 dynamic component
 */
export function wrapVanillaComponent(
  factory: ComponentFactory,
  propKeys: readonly string[] = DEFAULT_PROP_KEYS,
): unknown {
  function AddonComponent(anchor: Node, props: Record<string, unknown>): () => void {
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
    const instance = factory({ target: container, props: plainProps });

    // Return cleanup function (Svelte 5 component teardown)
    return () => {
      instance.destroy();
      container.remove();
    };
  }

  // Mark as component for Svelte's internal checks
  (AddonComponent as unknown as Record<string, unknown>).$$typeof = Symbol.for('svelte.component');

  return AddonComponent;
}

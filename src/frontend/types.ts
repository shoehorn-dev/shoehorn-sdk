/**
 * Frontend types for Shoehorn addon bundles.
 *
 * Source of truth: `shoehorn/web/src/lib/addons/types.ts`.
 * These types describe the contract that an addon ESM frontend bundle must satisfy.
 *
 * @module
 */

// ---------------------------------------------------------------------------
// Grid / size
// ---------------------------------------------------------------------------

/**
 * Grid dimensions for dashboard widgets, expressed in grid units.
 *
 * Used by {@link AddonBundleWidget} to define default, minimum, and maximum
 * widget sizes on the dashboard grid.
 */
export interface GridSize {
  /** Width in grid columns. */
  w: number;
  /** Height in grid rows. */
  h: number;
}

// ---------------------------------------------------------------------------
// Props passed by the host app
// ---------------------------------------------------------------------------

/**
 * Props passed by the host app to addon entity tab components.
 *
 * These are available as the `props` argument inside a
 * {@link ComponentFactory} when rendering a tab.
 */
export interface AddonTabProps {
  /** Unique identifier of the entity being viewed. */
  entityId: string;
  /** Type of the entity (e.g. `"issue"`, `"project"`). */
  entityType: string;
  /** Human-readable name/title of the entity. */
  entityName: string;
  /** Slug identifier of the addon providing this tab. */
  addonSlug: string;
  /** Addon-specific configuration from the team settings, if any. */
  config?: Record<string, unknown>;
}

/**
 * Props passed by the host app to addon dashboard widget components.
 *
 * These are available as the `props` argument inside a
 * {@link ComponentFactory} when rendering a widget.
 */
export interface AddonWidgetProps {
  /** The team ID the dashboard belongs to, if scoped to a team. */
  teamId?: string;
  /** Addon-specific configuration from the team settings, if any. */
  config?: Record<string, unknown>;
  /** Current grid size of the widget on the dashboard. */
  size?: GridSize;
  /** Slug identifier of the addon providing this widget. */
  addonSlug: string;
}

// ---------------------------------------------------------------------------
// Bundle export shapes
// ---------------------------------------------------------------------------

/**
 * A tab definition exported from an addon frontend bundle.
 *
 * Each entry in the `tabs` array registers a new tab on entity detail pages.
 */
export interface AddonBundleTab {
  /** Unique tab identifier (scoped to the addon). */
  id: string;
  /** Display label shown in the tab bar. */
  label: string;
  /** Optional icon name or SVG string for the tab. */
  icon?: string;
  /** Entity types this tab applies to (e.g. `["issue"]`). If omitted, shown for all types. */
  entityTypes?: string[];
  /** Sort priority -- lower values appear first. Defaults to `0`. */
  priority?: number;
  /** Svelte 5 compatible component. Use {@link wrapVanillaComponent} to create from a factory. */
  component: AddonComponent;
}

/**
 * A widget definition exported from an addon frontend bundle.
 *
 * Each entry in the `widgets` array registers a widget available for
 * dashboard placement.
 */
export interface AddonBundleWidget {
  /** Unique widget identifier (scoped to the addon). */
  id: string;
  /** Display name shown in the widget picker. */
  name: string;
  /** Short description of what the widget shows. */
  description: string;
  /** Icon name or SVG string for the widget picker. */
  icon: string;
  /** Default grid dimensions when first placed on a dashboard. */
  defaultSize: GridSize;
  /** Minimum grid dimensions the widget can be resized to. */
  minSize: GridSize;
  /** Maximum grid dimensions the widget can be resized to. If omitted, no upper limit. */
  maxSize?: GridSize;
  /** Svelte 5 compatible component. Use {@link wrapVanillaComponent} to create from a factory. */
  component: AddonComponent;
}

/**
 * Context object passed to the optional `setup()` function.
 *
 * Called once when the addon bundle is first loaded, before any components
 * are rendered. Use it for global initialization (e.g. setting up API clients).
 */
export interface AddonSetupContext {
  /** The addon's slug identifier. */
  slug: string;
  /** Addon-specific configuration from the team settings. */
  config: Record<string, unknown>;
}

/**
 * The shape an addon frontend ESM bundle must default-export or named-export.
 *
 * At least one of `tabs` or `widgets` should be provided. The optional
 * `setup` function runs once before any component is mounted.
 *
 * @example
 * ```ts
 * // frontend.ts
 * import type { AddonBundleExports } from '@shoehorn-dev/addon-sdk/frontend';
 *
 * export const tabs: AddonBundleExports['tabs'] = [ ... ];
 * export const widgets: AddonBundleExports['widgets'] = [ ... ];
 * export async function setup(ctx) { ... }
 * ```
 */
export interface AddonBundleExports {
  /** Tab definitions to register on entity detail pages. */
  tabs?: AddonBundleTab[];
  /** Widget definitions available for dashboard placement. */
  widgets?: AddonBundleWidget[];
  /** Optional async initializer called once when the bundle loads. */
  setup?: (context: AddonSetupContext) => void | Promise<void>;
}

// ---------------------------------------------------------------------------
// Opaque component type
// ---------------------------------------------------------------------------

/**
 * Opaque type representing a component produced by {@link wrapVanillaComponent}.
 *
 * This is the only value accepted by the `component` field on
 * {@link AddonBundleTab} and {@link AddonBundleWidget}. Addon code should
 * treat this as a black box returned by the SDK.
 *
 * @remarks
 * The Shoehorn host app mounts these using Svelte 5's dynamic component
 * protocol, but addon code never needs to import or reference Svelte.
 */
export type AddonComponent = ((anchor: Node, props: Record<string, unknown>) => () => void) & {
  /** Brand tag — prevents arbitrary values from being assigned. */
  readonly __brand: 'AddonComponent';
};

// ---------------------------------------------------------------------------
// Component factory types (for wrapVanillaComponent)
// ---------------------------------------------------------------------------

/**
 * Return value from a {@link ComponentFactory}.
 *
 * Must expose a `destroy()` method for cleanup when the component is unmounted.
 */
export interface ComponentInstance {
  /** Clean up DOM, event listeners, and any other resources. */
  destroy(): void;
}

/**
 * Options passed to a {@link ComponentFactory} function.
 *
 * @typeParam P - The props type. Defaults to `Record<string, unknown>`.
 */
export interface ComponentFactoryOptions<P = Record<string, unknown>> {
  /** The DOM element to render the component into. */
  target: HTMLElement;
  /** Plain props extracted from the Svelte reactive proxy. */
  props: P;
}

/**
 * A vanilla JS component factory compatible with
 * {@link wrapVanillaComponent}.
 *
 * Receives a target element and props, and returns a {@link ComponentInstance}
 * that can be destroyed for cleanup.
 *
 * @typeParam P - The props type. Defaults to `Record<string, unknown>`.
 *
 * @example
 * ```ts
 * const factory: ComponentFactory<AddonTabProps> = ({ target, props }) => {
 *   target.textContent = `Entity: ${props.entityName}`;
 *   return { destroy() { target.textContent = ''; } };
 * };
 * ```
 */
export type ComponentFactory<P = Record<string, unknown>> = (
  options: ComponentFactoryOptions<P>
) => ComponentInstance;

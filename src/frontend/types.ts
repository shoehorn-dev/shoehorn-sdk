/**
 * Frontend types for Shoehorn addon bundles.
 *
 * Source of truth: shoehorn/web/src/lib/addons/types.ts
 * These types describe what an addon ESM frontend bundle must export.
 */

// ---------------------------------------------------------------------------
// Grid / size
// ---------------------------------------------------------------------------

/** Grid dimensions for dashboard widgets. */
export interface GridSize {
  w: number;
  h: number;
}

// ---------------------------------------------------------------------------
// Props passed by the host app
// ---------------------------------------------------------------------------

/** Props passed to addon entity tab components. */
export interface AddonTabProps {
  entityId: string;
  entityType: string;
  entityName: string;
  addonSlug: string;
  config?: Record<string, unknown>;
}

/** Props passed to addon dashboard widget components. */
export interface AddonWidgetProps {
  teamId?: string;
  config?: Record<string, unknown>;
  size?: GridSize;
  addonSlug: string;
}

// ---------------------------------------------------------------------------
// Bundle export shapes
// ---------------------------------------------------------------------------

/** A tab definition exported from an addon frontend bundle. */
export interface AddonBundleTab {
  id: string;
  label: string;
  icon?: string;
  entityTypes?: string[];
  priority?: number;
  /** Svelte 5 compatible component (use wrapVanillaComponent to create). */
  component: unknown;
}

/** A widget definition exported from an addon frontend bundle. */
export interface AddonBundleWidget {
  id: string;
  name: string;
  description: string;
  icon: string;
  defaultSize: GridSize;
  minSize: GridSize;
  maxSize?: GridSize;
  /** Svelte 5 compatible component (use wrapVanillaComponent to create). */
  component: unknown;
}

/** Context passed to the optional setup() function. */
export interface AddonSetupContext {
  slug: string;
  config: Record<string, unknown>;
}

/** The shape an addon frontend ESM bundle must export. */
export interface AddonBundleExports {
  tabs?: AddonBundleTab[];
  widgets?: AddonBundleWidget[];
  setup?: (context: AddonSetupContext) => void | Promise<void>;
}

// ---------------------------------------------------------------------------
// Component factory types (for wrapVanillaComponent)
// ---------------------------------------------------------------------------

/** Return value from a component factory - must support cleanup. */
export interface ComponentInstance {
  destroy(): void;
}

/** Options passed to a component factory function. */
export interface ComponentFactoryOptions<P = Record<string, unknown>> {
  target: HTMLElement;
  props: P;
}

/** A vanilla JS component factory compatible with wrapVanillaComponent. */
export type ComponentFactory<P = Record<string, unknown>> = (
  options: ComponentFactoryOptions<P>
) => ComponentInstance;

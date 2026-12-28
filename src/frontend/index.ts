// Not supported in the SDK preview: Shoehorn 0.8.0 doesn't load addon UI. Kept so that existing
// projects still build.
export type {
  AddonComponent,
  AddonTabProps,
  AddonWidgetProps,
  AddonBundleTab,
  AddonBundleWidget,
  AddonBundleExports,
  AddonSetupContext,
  ComponentFactory,
  ComponentFactoryOptions,
  ComponentInstance,
  GridSize,
} from './types.js';

export { injectStyles, ADDON_STYLES } from './styles.js';
export { wrapVanillaComponent, extractPlainProps, DEFAULT_PROP_KEYS } from './component.js';
export { esc, h, badge, link, skeletons, timeAgo } from './html.js';
export type { BadgeVariant } from './html.js';

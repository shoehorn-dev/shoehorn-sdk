// @shoehorn-dev/addon-sdk
//
// Do not import from the top-level package. Use subpath imports:
//
//   import { ... } from '@shoehorn-dev/addon-sdk/backend'   // Backend types (QuickJS runtime)
//   import { ... } from '@shoehorn-dev/addon-sdk/frontend'   // Frontend component helpers (browser), not loaded in the SDK preview
//   import { ... } from '@shoehorn-dev/addon-sdk/testing'     // Mock ctx for unit tests

throw new Error(
  '@shoehorn-dev/addon-sdk has no top-level export. Use subpath imports: ' +
  '@shoehorn-dev/addon-sdk/backend, @shoehorn-dev/addon-sdk/frontend, or @shoehorn-dev/addon-sdk/testing'
);

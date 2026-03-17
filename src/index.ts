// @shoehorn/addon-sdk
//
// Do not import from the top-level package. Use subpath imports:
//
//   import { ... } from '@shoehorn/addon-sdk/backend'   // Backend types (QuickJS runtime)
//   import { ... } from '@shoehorn/addon-sdk/frontend'   // Frontend component helpers (browser)
//   import { ... } from '@shoehorn/addon-sdk/testing'     // Mock ctx for unit tests

throw new Error(
  '@shoehorn/addon-sdk has no top-level export. Use subpath imports: ' +
  '@shoehorn/addon-sdk/backend, @shoehorn/addon-sdk/frontend, or @shoehorn/addon-sdk/testing'
);

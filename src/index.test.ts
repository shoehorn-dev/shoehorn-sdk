import { describe, it, expect } from 'vitest';

describe('top-level import', () => {
  it('throws descriptive error when imported directly', async () => {
    await expect(() => import('./index.js')).rejects.toThrow(
      '@shoehorn-dev/addon-sdk has no top-level export',
    );
  });
});

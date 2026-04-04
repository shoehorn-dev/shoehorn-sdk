import { describe, it, expect, beforeEach } from 'vitest';
import { ADDON_STYLES, injectStyles } from './styles.js';

describe('ADDON_STYLES', () => {
  it('contains .sh-widget class', () => {
    expect(ADDON_STYLES).toContain('.sh-widget');
  });

  it('contains core CSS classes', () => {
    expect(ADDON_STYLES).toContain('.sh-header');
    expect(ADDON_STYLES).toContain('.sh-body');
    expect(ADDON_STYLES).toContain('.sh-table');
    expect(ADDON_STYLES).toContain('.sh-badge');
    expect(ADDON_STYLES).toContain('.sh-link');
    expect(ADDON_STYLES).toContain('.sh-skeleton');
    expect(ADDON_STYLES).toContain('.sh-btn');
  });
});

describe('injectStyles', () => {
  beforeEach(() => {
    document.head.querySelectorAll('style[data-addon-styles]').forEach(el => el.remove());
  });

  it('adds a <style data-addon-styles="shoehorn-sdk"> element to document.head', () => {
    injectStyles();
    const style = document.head.querySelector('style[data-addon-styles="shoehorn-sdk"]');
    expect(style).not.toBeNull();
    expect(style!.getAttribute('data-addon-styles')).toBe('shoehorn-sdk');
  });

  it('is idempotent — calling twice only creates one style element', () => {
    injectStyles();
    injectStyles();
    const styles = document.head.querySelectorAll('style[data-addon-styles="shoehorn-sdk"]');
    expect(styles).toHaveLength(1);
  });

  it('re-injects after the style element is removed (DOM-based guard)', () => {
    injectStyles();
    // Remove the element to simulate external removal
    document.head.querySelectorAll('style[data-addon-styles]').forEach(el => el.remove());
    expect(document.head.querySelector('style[data-addon-styles="shoehorn-sdk"]')).toBeNull();

    injectStyles();
    const style = document.head.querySelector('style[data-addon-styles="shoehorn-sdk"]');
    expect(style).not.toBeNull();
  });

  it('style element contains the ADDON_STYLES content', () => {
    injectStyles();
    const style = document.head.querySelector('style[data-addon-styles="shoehorn-sdk"]');
    expect(style).not.toBeNull();
    expect(style!.textContent).toBe(ADDON_STYLES);
  });
});

describe('shadow DOM', () => {
  it('re-creates if style element was removed from DOM', () => {
    document.querySelector('style[data-addon-styles="shoehorn-sdk"]')?.remove();
    injectStyles();
    document.querySelector('style[data-addon-styles="shoehorn-sdk"]')!.remove();
    injectStyles();
    expect(document.querySelector('style[data-addon-styles="shoehorn-sdk"]')).toBeTruthy();
  });
});

import { describe, it, expect, vi } from 'vitest';
import { extractPlainProps, wrapVanillaComponent } from './component.js';
import type { ComponentFactory } from './types.js';

describe('extractPlainProps', () => {
  it('returns empty object for empty props and keys', () => {
    expect(extractPlainProps({}, [])).toEqual({});
  });

  it('returns empty object for null input', () => {
    expect(extractPlainProps(null as any, ['a'])).toEqual({});
  });

  it('returns empty object for non-object input', () => {
    expect(extractPlainProps('string' as any, ['a'])).toEqual({});
  });

  it('extracts plain values by key', () => {
    const result = extractPlainProps({ a: 1, b: 'two' }, ['a', 'b']);
    expect(result).toEqual({ a: 1, b: 'two' });
  });

  it('calls function-valued props', () => {
    const result = extractPlainProps({ a: () => 42 }, ['a']);
    expect(result).toEqual({ a: 42 });
  });

  it('excludes undefined values', () => {
    const result = extractPlainProps({ a: undefined, b: 1 }, ['a', 'b']);
    expect(result).toEqual({ b: 1 });
  });

  it('silently skips throwing getters', () => {
    const obj: Record<string, unknown> = {};
    Object.defineProperty(obj, 'bad', {
      get() { throw new Error('inaccessible'); },
      enumerable: true,
    });
    obj.good = 'ok';
    const result = extractPlainProps(obj, ['bad', 'good']);
    expect(result).toEqual({ good: 'ok' });
  });

  it('takes every key that is not Svelte-internal when no keys are given', () => {
    const props: Record<string, unknown> = {
      entityId: 'e-1',
      entityType: 'service',
      myCustomProp: 'x',
      $$slots: {},
      $$events: {},
    };
    expect(extractPlainProps(props)).toEqual({ entityId: 'e-1', entityType: 'service', myCustomProp: 'x' });
  });

  it('takes only the keys it is given', () => {
    const props: Record<string, unknown> = { entityId: 'e-1', entityType: 'service', myCustomProp: 'x' };
    expect(extractPlainProps(props, ['entityId', 'missing'])).toEqual({ entityId: 'e-1' });
  });
});

describe('wrapVanillaComponent', () => {
  it('returns function with $$typeof symbol', () => {
    const factory: ComponentFactory = ({ target }) => ({
      destroy() { target.innerHTML = ''; },
    });
    const wrapped = wrapVanillaComponent(factory);
    expect(typeof wrapped).toBe('function');
    expect((wrapped as any).$$typeof).toBe(Symbol.for('svelte.component'));
  });

  it('creates container and calls factory', () => {
    const factoryFn = vi.fn(({ target }: { target: HTMLElement; props: Record<string, unknown> }) => ({
      destroy() { target.innerHTML = ''; },
    }));

    const wrapped = wrapVanillaComponent(factoryFn as any);

    // Simulate Svelte 5 calling: Component(anchor, props)
    const parent = document.createElement('div');
    const anchor = document.createComment('anchor');
    parent.appendChild(anchor);

    const cleanup = (wrapped as Function)(anchor, { entityId: 'e-1' });
    expect(factoryFn).toHaveBeenCalledOnce();
    expect(factoryFn.mock.calls[0][0].target).toBeInstanceOf(HTMLElement);
    expect(factoryFn.mock.calls[0][0].props).toEqual({ entityId: 'e-1' });
    expect(typeof cleanup).toBe('function');
  });

  it('cleanup calls destroy and removes container', () => {
    const destroyFn = vi.fn();
    const factory: ComponentFactory = () => ({ destroy: destroyFn });
    const wrapped = wrapVanillaComponent(factory);

    const parent = document.createElement('div');
    const anchor = document.createComment('anchor');
    parent.appendChild(anchor);

    const cleanup = (wrapped as Function)(anchor, {});
    // Container was inserted before anchor
    expect(parent.querySelectorAll('div').length).toBe(1);

    cleanup();
    expect(destroyFn).toHaveBeenCalledOnce();
    expect(parent.querySelectorAll('div').length).toBe(0);
  });

  // Phase 3.1: error boundary
  it('does not throw when factory throws — renders error fallback', () => {
    const factory: ComponentFactory = () => { throw new Error('boom'); };
    const wrapped = wrapVanillaComponent(factory);

    const parent = document.createElement('div');
    const anchor = document.createComment('anchor');
    parent.appendChild(anchor);

    // Should NOT throw — error is caught and rendered into container
    const cleanup = (wrapped as Function)(anchor, {});
    expect(typeof cleanup).toBe('function');
    // Container should contain error fallback message
    const container = parent.querySelector('div');
    expect(container).toBeTruthy();
    expect(container!.innerHTML).toContain('failed to load');
  });

  it('does not throw when destroy throws', () => {
    const factory: ComponentFactory = () => ({
      destroy() { throw new Error('destroy boom'); },
    });
    const wrapped = wrapVanillaComponent(factory);

    const parent = document.createElement('div');
    const anchor = document.createComment('anchor');
    parent.appendChild(anchor);

    const cleanup = (wrapped as Function)(anchor, {});
    // Should NOT throw — destroy error is caught
    expect(() => cleanup()).not.toThrow();
    // Container should still be removed
    expect(parent.querySelectorAll('div').length).toBe(0);
  });
});

describe('defensive guards', () => {
  it('renders error fallback for null factory', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const comp = wrapVanillaComponent(null as any);
    const anchor = document.createComment('');
    document.body.appendChild(anchor);
    const teardown = (comp as any)(anchor, {});
    const container = anchor.previousSibling as HTMLElement;
    expect(container.innerHTML).toContain('failed to load');
    teardown();
    anchor.remove();
    spy.mockRestore();
  });

  it('survives factory that returns null (no destroy)', () => {
    const comp = wrapVanillaComponent((() => null) as any);
    const anchor = document.createComment('');
    document.body.appendChild(anchor);
    const teardown = (comp as any)(anchor, {});
    expect(() => teardown()).not.toThrow();
    anchor.remove();
  });

  it('survives factory that returns undefined', () => {
    const comp = wrapVanillaComponent((() => undefined) as any);
    const anchor = document.createComment('');
    document.body.appendChild(anchor);
    const teardown = (comp as any)(anchor, {});
    expect(() => teardown()).not.toThrow();
    anchor.remove();
  });

  it('appends container when anchor is HTMLElement with no parentNode', () => {
    const comp = wrapVanillaComponent(({ target }) => {
      target.textContent = 'rendered';
      return { destroy() {} };
    });
    // Create an HTMLElement not in the DOM (no parentNode)
    const el = document.createElement('div');
    const teardown = (comp as any)(el, {});
    // Container should be appended as child of the element
    expect(el.querySelector('div')).toBeTruthy();
    expect(el.querySelector('div')!.textContent).toBe('rendered');
    teardown();
  });
});

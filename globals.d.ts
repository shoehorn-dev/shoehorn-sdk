// The globals of Shoehorn's sandbox: `ctx`, and the few functions it has besides the language.
//
// An addon's tsconfig.json names this file under "files". It isn't part of an entry point because
// JSR refuses a package whose modules declare globals.
import type { AddonContext } from '@shoehorn-dev/addon-sdk/backend';

declare global {
  /**
   * The Shoehorn addon context, injected into the global scope by the
   * QuickJS runtime. Available in all addon backend code without an import.
   *
   * @see {@link AddonContext}
   */
  const ctx: AddonContext;

  /**
   * Base64 of a string's UTF-8 bytes. A browser's `btoa` encodes Latin-1 and refuses other
   * characters, so the two differ as soon as the text isn't ASCII.
   */
  function btoa(s: string): string;

  /**
   * The text in a Base64 string, the inverse of {@link btoa}. Needs Shoehorn 0.8.0.
   *
   * @throws When `s` isn't Base64, or the bytes in it aren't UTF-8 text.
   */
  function atob(s: string): string;

  /**
   * Run `handler` after `ms` milliseconds. Timers run only while your handler does: await them, or
   * they are dropped when it finishes.
   */
  function setTimeout(handler: (...args: any[]) => void, ms?: number, ...args: any[]): number;
  /** Run `handler` every `ms` milliseconds while your handler runs. */
  function setInterval(handler: (...args: any[]) => void, ms?: number, ...args: any[]): number;
  /** Cancel a timer from {@link setTimeout}. */
  function clearTimeout(id: number | undefined): void;
  /** Cancel a timer from {@link setInterval}. */
  function clearInterval(id: number | undefined): void;

  interface Console {
    /** Writes a line to the addon's log at `info`. The sandbox has no other console method. */
    log(...data: any[]): void;
  }
  var console: Console;
}

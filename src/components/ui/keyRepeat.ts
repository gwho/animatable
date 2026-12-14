/**
 * Keys that select an option in a `Segmented` group. Enter fires a native
 * button click on every keydown, auto-repeats included; the arrow, Home and
 * End keys select through `Segmented`'s own key handler.
 */
const SELECTING_KEYS: ReadonlySet<string> = new Set([
  'Enter',
  'ArrowRight',
  'ArrowDown',
  'ArrowLeft',
  'ArrowUp',
  'Home',
  'End',
]);

/**
 * True for an auto-repeated keydown (the key is being held) of a key that
 * would select an option. A held key is one action, not many: a control
 * whose selection carries meaning (the gear selector, where a new selection
 * clears the Direction Inhibit latch) must ignore these repeats.
 * Space is absent because a native button clicks on keyup, once per press.
 */
export function isHeldSelectionKey(key: string, repeat: boolean): boolean {
  return repeat && SELECTING_KEYS.has(key);
}

import { useId, useRef, type KeyboardEvent, type ReactNode } from 'react';
import { isHeldSelectionKey } from './keyRepeat';

export function Button({
  onClick,
  children,
  variant = 'default',
  ariaLabel,
}: {
  onClick: () => void;
  children: ReactNode;
  variant?: 'default' | 'primary';
  ariaLabel?: string;
}) {
  const tone =
    variant === 'primary'
      ? 'bg-emerald-700 text-white hover:bg-emerald-800'
      : 'bg-slate-800 text-slate-200 hover:bg-slate-700';
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel}
      className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 ${tone}`}
    >
      {children}
    </button>
  );
}

export function Panel({
  title,
  accent = 'text-slate-300',
  aside,
  children,
  className = '',
}: {
  title: string;
  accent?: string;
  aside?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const headingId = useId();
  return (
    <section
      aria-labelledby={headingId}
      className={`flex min-w-0 flex-col gap-3 rounded-lg border border-slate-800 bg-slate-900/60 p-4 ${className}`}
    >
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h3 id={headingId} className={`text-xs font-semibold uppercase tracking-widest ${accent}`}>{title}</h3>
        {aside}
      </header>
      {children}
    </section>
  );
}

export function Slider(props: {
  label: ReactNode;
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (v: number) => void;
  /** Accessible name (required: the visible label often contains live values). */
  ariaLabel: string;
  /** Human-readable value announced by screen readers, e.g. "45% throttle". */
  valueText?: string;
}) {
  // Native range inputs already support Arrow/Page/Home/End keys.
  return (
    <label className="flex min-w-0 flex-col gap-1">
      <span className="text-slate-300">{props.label}</span>
      <input
        type="range"
        className="w-full accent-slate-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
        aria-label={props.ariaLabel}
        aria-valuetext={props.valueText}
        min={props.min}
        max={props.max}
        step={props.step}
        value={props.value}
        onChange={(e) => props.onChange(Number(e.target.value))}
      />
    </label>
  );
}

/**
 * Single-choice toggle group with WAI-ARIA radio-group semantics: the visible
 * label names the group, only the checked option is a tab stop (roving
 * tabIndex), and Arrow/Home/End keys move and select.
 */
export function Segmented<T extends string>(props: {
  label: ReactNode;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  /**
   * Treat a held key as one press: auto-repeated Enter/Arrow/Home/End
   * keydowns select nothing. Use it where each selection is a deliberate
   * driver action (the gear selector), not where repeat-to-scroll is wanted.
   */
  ignoreKeyRepeat?: boolean;
}) {
  const labelId = useId();
  const groupRef = useRef<HTMLDivElement>(null);
  const index = props.options.findIndex((o) => o.value === props.value);

  const select = (next: number): void => {
    const n = props.options.length;
    const i = ((next % n) + n) % n;
    const option = props.options[i];
    if (!option) return;
    props.onChange(option.value);
    groupRef.current?.querySelectorAll<HTMLButtonElement>('[role="radio"]')[i]?.focus();
  };

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>): void => {
    if (props.ignoreKeyRepeat === true && isHeldSelectionKey(e.key, e.repeat)) {
      // preventDefault also stops the native click a repeated Enter would fire.
      e.preventDefault();
      return;
    }
    const current = Math.max(index, 0);
    const keyMap: Record<string, number> = {
      ArrowRight: current + 1,
      ArrowDown: current + 1,
      ArrowLeft: current - 1,
      ArrowUp: current - 1,
      Home: 0,
      End: props.options.length - 1,
    };
    const target = keyMap[e.key];
    if (target === undefined) return;
    e.preventDefault();
    select(target);
  };

  return (
    <div className="flex min-w-0 flex-col gap-1">
      <span id={labelId} className="text-slate-300">{props.label}</span>
      <div ref={groupRef} className="flex gap-1" role="radiogroup" aria-labelledby={labelId}>
        {props.options.map((o, i) => {
          const checked = props.value === o.value;
          return (
            <button
              key={o.value}
              type="button"
              role="radio"
              aria-checked={checked}
              tabIndex={checked || (index < 0 && i === 0) ? 0 : -1}
              onClick={() => props.onChange(o.value)}
              onKeyDown={onKeyDown}
              className={`flex-1 whitespace-nowrap rounded px-2 py-1 text-xs transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-sky-400 ${
                checked ? 'bg-slate-600 text-white' : 'bg-slate-800 text-slate-400 hover:bg-slate-700'
              }`}
            >
              {o.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

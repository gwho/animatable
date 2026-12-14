/**
 * Module 4 — Mechanical Reverse Gear vs. Electronic Phase Inversion.
 *
 * One selector commands both drivetrains (it is the shared store's gear
 * selector, so every module stays in sync). A single rAF loop advances the
 * pure kinematic model with time-scaled dt and pushes it to the ICE SVG and
 * the EV motor/oscilloscope by ref. React re-renders only on discrete changes
 * (selector, time scale, per-car direction inhibit).
 *
 * The selector is the *commanded* gear. Each car acts on its own *effective*
 * gear: N while the physics refuses a direction change at speed (B2, #41).
 */
import { useEffect, useRef } from 'react';
import { EV_DIRECTION_INHIBIT_MPS, ICE_DIRECTION_INHIBIT_MPS, type GearSelector } from '../../physics';
import { simulationStore as store } from '../../app/simulation';
import { uiPrefs, useUiPref, type ReverseTimeScale } from '../../app/uiPrefs';
import { useModuleActive } from '../shared/moduleActivity';
import { useAnimationFrame } from '../../hooks/useAnimationFrame';
import { useUiSnapshot } from '../../hooks/useUiSnapshot';
import { Panel, Segmented } from '../ui/controls';
import { IdlerGearTrain, type RenderIce } from './reverse/IdlerGearTrain';
import { InverterScope, type RenderEv } from './reverse/InverterScope';
import { createReverseModel, stepReverseModel, type DirectionInhibit, type DriveCommand } from './reverse/reverseModel';

const SELECTOR_OPTIONS = [
  { value: 'D', label: 'Drive [D]' },
  { value: 'N', label: 'Neutral [N]' },
  { value: 'R', label: 'Reverse [R]' },
] as const satisfies readonly { value: DriveCommand; label: string }[];

const SPEED_OPTIONS = [
  { value: '1', label: '1.0× Normal' },
  { value: '0.2', label: '0.2× Slow motion' },
] as const;
type SpeedOption = (typeof SPEED_OPTIONS)[number]['value'];
const toTimeScale = (v: SpeedOption): ReverseTimeScale => (v === '0.2' ? 0.2 : 1);

/** Inhibit limits for display, from the physics constants (B2). */
const ICE_LIMIT_TEXT = `${ICE_DIRECTION_INHIBIT_MPS} m/s (${Math.round(ICE_DIRECTION_INHIBIT_MPS * 36) / 10} km/h)`;
const EV_LIMIT_TEXT = `${Math.round(EV_DIRECTION_INHIBIT_MPS * 36) / 10} km/h`;

/** Park has no meaning for this comparison; treat it as neutral. */
const toCommand = (sel: GearSelector): DriveCommand => (sel === 'D' || sel === 'R' ? sel : 'N');

export function ReverseComparison() {
  const ui = useUiSnapshot();
  const active = useModuleActive();
  const timeScale = useUiPref('reverseTimeScale');
  const resetToken = useUiPref('reverseResetToken');
  const speed: SpeedOption = timeScale === 0.2 ? '0.2' : '1';

  const model = useRef(createReverseModel());
  // A guided scenario restarts the comparison from a clean Drive state.
  useEffect(() => {
    if (resetToken > 0) model.current = createReverseModel();
  }, [resetToken]);
  const lastMs = useRef<number | null>(null);
  const iceRef = useRef<RenderIce | null>(null);
  const inhibit = useRef<DirectionInhibit>({ ice: false, ev: false });
  const evRef = useRef<RenderEv | null>(null);

  useAnimationFrame((nowMs) => {
    const dtReal = lastMs.current === null ? 0 : Math.min(0.1, (nowMs - lastMs.current) / 1000);
    lastMs.current = nowMs;
    const s = store.getMutableState();
    const cmd = toCommand(s.controls.gearSelector);
    const m = model.current;
    inhibit.current.ice = s.ice.isDirectionInhibited;
    inhibit.current.ev = s.ev.isDirectionInhibited;
    stepReverseModel(m, cmd, dtReal * uiPrefs.get().reverseTimeScale, inhibit.current);
    iceRef.current?.(m.ice, cmd);
    evRef.current?.(m.ev, m.timeS);
  }, active);

  const cmd = toCommand(ui.controls.gearSelector);
  const iceInhibited = ui.ice.isDirectionInhibited;
  const evInhibited = ui.ev.isDirectionInhibited;
  const commanded = ui.controls.gearSelector;
  const effective = (inhibited: boolean): string => (inhibited ? 'N (refused at speed)' : commanded);

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="grid grid-cols-1 gap-4 rounded-lg border border-slate-800 bg-slate-900/60 p-4 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Segmented
          label="Selector (commands both drivetrains)"
          options={SELECTOR_OPTIONS}
          value={cmd}
          // A held key is one selection: auto-repeat must not clear the Direction Inhibit latch.
          ignoreKeyRepeat
          onChange={(v) => store.setGearSelector(v)}
        />
        <Segmented label="Animation time scale" options={SPEED_OPTIONS} value={speed} onChange={(v) => uiPrefs.set({ reverseTimeScale: toTimeScale(v) })} />
        <p className="text-xs text-slate-300 md:col-span-2" role="status" aria-live="polite">
          Commanded: <strong>{commanded}</strong> · ICE effective: <strong>{effective(iceInhibited)}</strong> · EV effective:{' '}
          <strong>{effective(evInhibited)}</strong>
          {(iceInhibited || evInhibited) && (
            <span className="block text-slate-400">
              {cmd === 'R' ? 'Reverse' : 'Drive'} was selected against the direction of travel above the limit for{' '}
              {iceInhibited && evInhibited ? 'both cars' : iceInhibited ? 'the ICE' : 'the EV'} (
              {[iceInhibited && `ICE ${ICE_LIMIT_TEXT}`, evInhibited && `EV ${EV_LIMIT_TEXT}`].filter(Boolean).join(', ')},
              simulator assumptions). {iceInhibited && evInhibited ? 'Both stay' : 'It stays'} in neutral, even while slowing.
              Once below the limit, select a gear again (N then {cmd}, or press {cmd} again); above it the request is refused
              again.
            </span>
          )}
        </p>
      </div>

      <div className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-2">
        <Panel
          title="ICE · mechanical reverse idler"
          accent="text-ice"
          aside={
            iceInhibited ? (
              <span className="rounded bg-red-900/80 px-2 py-0.5 text-[11px] font-bold text-red-100">
                {cmd} refused above {ICE_LIMIT_TEXT} · in N
              </span>
            ) : cmd === 'R' ? (
              <div className="flex flex-wrap gap-1.5">
                <span className="rounded bg-amber-900/70 px-2 py-0.5 text-[11px] font-semibold text-amber-200">
                  +1 gear mesh · ≈2–3% extra friction loss
                </span>
                <span className="rounded bg-red-900/80 px-2 py-0.5 text-[11px] font-bold text-red-100">
                  Must Stop Before Engaging
                </span>
              </div>
            ) : undefined
          }
        >
          <IdlerGearTrain renderRef={iceRef} />
          <p className="text-[11px] leading-relaxed text-slate-400">
            Input (CW) and output can only turn opposite ways when they mesh directly. To reverse the output, a third
            gear has to be <em>physically slid</em> into the gap: input CW → idler CCW → output CW. Reverse gears have no
            synchroniser, so the fork is interlocked until the output shaft stops. Forward uses a synchronised dog collar
            on a constant-mesh pair, which is why the forward ring keeps freewheeling while you are in reverse.
          </p>
        </Panel>

        <Panel
          title="EV · inverter phase inversion"
          accent="text-ev"
          aside={
            evInhibited ? (
              <span className="rounded bg-red-900/80 px-2 py-0.5 text-[11px] font-bold text-red-100">
                {cmd} refused above {EV_LIMIT_TEXT} · inverter off
              </span>
            ) : cmd === 'R' ? (
              <span className="rounded bg-emerald-900/80 px-2 py-0.5 text-[11px] font-bold text-emerald-100">
                Zero Moving Parts Shifted — Firmware Phase Swap Only
              </span>
            ) : undefined
          }
        >
          <InverterScope renderRef={evRef} />
          <p className="text-[11px] leading-relaxed text-slate-400">
            The inverter only changes the order it energises the coils. Swapping phases B and C turns A → B → C
            (clockwise field) into A → C → B (counter-clockwise field). The rotor slows through 0 rpm, where the
            waveforms flatten, then speeds up the other way. In N the inverter stops switching, so the voltage drops to
            0 V and the rotor coasts to rest. The rotor is drawn as one pole pair.
          </p>
        </Panel>
      </div>
    </div>
  );
}

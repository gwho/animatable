/**
 * Module 4 — Mechanical Reverse Gear vs. Electronic Phase Inversion.
 *
 * One selector commands both drivetrains (it is the shared store's gear
 * selector, so every module stays in sync). A single rAF loop advances the
 * pure kinematic model with time-scaled dt and pushes it to the ICE SVG and
 * the EV motor/oscilloscope by ref. React re-renders only on discrete changes
 * (selector, time scale).
 */
import { useEffect, useRef } from 'react';
import type { GearSelector } from '../../physics';
import { simulationStore as store } from '../../app/simulation';
import { uiPrefs, useUiPref, type ReverseTimeScale } from '../../app/uiPrefs';
import { useModuleActive } from '../shared/moduleActivity';
import { useAnimationFrame } from '../../hooks/useAnimationFrame';
import { useUiSnapshot } from '../../hooks/useUiSnapshot';
import { Panel, Segmented } from '../ui/controls';
import { IdlerGearTrain, type RenderIce } from './reverse/IdlerGearTrain';
import { InverterScope, type RenderEv } from './reverse/InverterScope';
import { createReverseModel, stepReverseModel, type DriveCommand } from './reverse/reverseModel';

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
  const evRef = useRef<RenderEv | null>(null);

  useAnimationFrame((nowMs) => {
    const dtReal = lastMs.current === null ? 0 : Math.min(0.1, (nowMs - lastMs.current) / 1000);
    lastMs.current = nowMs;
    const cmd = toCommand(store.getMutableState().controls.gearSelector);
    const m = model.current;
    stepReverseModel(m, cmd, dtReal * uiPrefs.get().reverseTimeScale);
    iceRef.current?.(m.ice, cmd);
    evRef.current?.(m.ev, m.timeS);
  }, active);

  const cmd = toCommand(ui.controls.gearSelector);

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="grid grid-cols-1 gap-4 rounded-lg border border-slate-800 bg-slate-900/60 p-4 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Segmented
          label="Selector (commands both drivetrains)"
          options={SELECTOR_OPTIONS}
          value={cmd}
          onChange={(v) => store.setGearSelector(v)}
        />
        <Segmented label="Animation time scale" options={SPEED_OPTIONS} value={speed} onChange={(v) => uiPrefs.set({ reverseTimeScale: toTimeScale(v) })} />
      </div>

      <div className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-2">
        <Panel
          title="ICE · mechanical reverse idler"
          accent="text-ice"
          aside={
            cmd === 'R' ? (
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
            cmd === 'R' ? (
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

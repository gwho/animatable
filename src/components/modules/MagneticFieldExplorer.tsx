/**
 * Module 3 — Stator-Rotor Magnetic Field & Field-Weakening Explorer.
 *
 * The motor speed is set by a slider (or followed live from the shared vehicle
 * simulation). One rAF loop eases the speed, evaluates the PMSM operating point
 * once, then pushes it to the HiDPI canvas and the telemetry panel by ref.
 * React re-renders only for discrete changes (source, field-weakening toggle).
 */
import { useEffect, useRef } from 'react';
import { EV_MAX_RPM, effectiveSelector, getPmsmOperatingPoint } from '../../physics';
import { simulationStore as store } from '../../app/simulation';
import { uiPrefs, useUiPref, type MotorSource } from '../../app/uiPrefs';
import { useAnimationFrame } from '../../hooks/useAnimationFrame';
import { useUiSnapshot } from '../../hooks/useUiSnapshot';
import { ControlHeader } from '../shared/ControlHeader';
import { formatInt, setAttr, setText } from '../shared/format';
import { useModuleActive } from '../shared/moduleActivity';
import { Panel, Segmented } from '../ui/controls';
import { MotorCrossSection, type DrawMotor } from './magneticField/MotorCrossSection';
import { easeToward, visualRevPerSecond } from './magneticField/motorView';
import { VoltageTelemetry, type UpdateTelemetry } from './magneticField/VoltageTelemetry';

const PRESETS = [
  { rpm: 0, label: '0 RPM', note: 'Stall launch' },
  { rpm: 4_500, label: '4,500 RPM', note: 'Base speed knee' },
  { rpm: 14_000, label: '14,000 RPM', note: 'Highway field weakening' },
] as const;

const SOURCES = [
  { value: 'manual', label: 'Speed slider' },
  { value: 'live', label: 'Live EV simulation' },
] as const satisfies readonly { value: MotorSource; label: string }[];

const FW_OPTIONS = [
  { value: 'on', label: 'Enabled' },
  { value: 'off', label: 'Disabled' },
] as const;

/** Slider → displayed-speed smoothing time constant (s). */
const SPEED_TAU_S = 0.35;

export function MagneticFieldExplorer() {
  const ui = useUiSnapshot();
  const active = useModuleActive();
  const source = useUiPref('motorSource');

  const drawRef = useRef<DrawMotor | null>(null);
  const telemetryRef = useRef<UpdateTelemetry | null>(null);
  const sliderRef = useRef<HTMLInputElement>(null);
  const targetLabelRef = useRef<HTMLSpanElement>(null);
  const actualLabelRef = useRef<HTMLSpanElement>(null);
  const motion = useRef({ rpm: uiPrefs.get().motorTargetRpm, rotorAngle: -Math.PI / 2, lastMs: null as number | null });

  /** User input: set the target and drop any scenario ramp (back to smooth easing). */
  const setTarget = (rpm: number): void => {
    const clamped = Math.min(Math.max(Math.round(rpm), 0), EV_MAX_RPM);
    uiPrefs.set({ motorTargetRpm: clamped, motorRampRpmPerS: null });
  };

  // Mirror the shared target into the uncontrolled slider + its label/ARIA text.
  // Imperative on purpose: the target can change at slider/scenario rate.
  useEffect(() => {
    let resetToken = uiPrefs.get().motorResetToken;
    const sync = (): void => {
      const prefs = uiPrefs.get();
      if (prefs.motorResetToken !== resetToken) {
        // Scenario restart: drop the actual (eased) speed to 0, not just the target.
        resetToken = prefs.motorResetToken;
        motion.current.rpm = 0;
      }
      const rpm = prefs.motorTargetRpm;
      const text = formatInt(rpm);
      if (sliderRef.current && sliderRef.current.value !== String(rpm)) sliderRef.current.value = String(rpm);
      setAttr(sliderRef.current, 'aria-valuetext', `${text} rpm`);
      setText(targetLabelRef.current, text);
    };
    sync();
    return uiPrefs.subscribe(sync);
  }, []);

  useAnimationFrame((nowMs) => {
    const m = motion.current;
    const dt = m.lastMs === null ? 0 : Math.min(0.1, (nowMs - m.lastMs) / 1000);
    m.lastMs = nowMs;
    const sim = store.getMutableState();
    let throttle = 1;
    const prefs = uiPrefs.get();
    if (prefs.motorSource === 'live') {
      m.rpm = Math.abs(sim.ev.motorRpm);
      // Effective gear: no drive while the EV refuses a direction change at speed (B2).
      const sel = effectiveSelector(sim.controls.gearSelector, sim.ev.isDirectionInhibited);
      throttle = sel === 'D' || sel === 'R' ? sim.controls.throttle : 0;
    } else if (prefs.motorRampRpmPerS !== null) {
      // Scenario sweep: constant-rate ramp so the climb through base speed is visible.
      const step = prefs.motorRampRpmPerS * dt;
      m.rpm = m.rpm < prefs.motorTargetRpm ? Math.min(prefs.motorTargetRpm, m.rpm + step) : Math.max(prefs.motorTargetRpm, m.rpm - step);
    } else {
      m.rpm = easeToward(m.rpm, prefs.motorTargetRpm, dt, SPEED_TAU_S);
    }
    m.rotorAngle = (m.rotorAngle + 2 * Math.PI * visualRevPerSecond(m.rpm) * dt) % (2 * Math.PI);
    const op = getPmsmOperatingPoint(m.rpm, throttle, sim.controls.fieldWeakening);
    drawRef.current?.({ op, rotorAngle: m.rotorAngle });
    telemetryRef.current?.(op);
    setText(actualLabelRef.current, formatInt(m.rpm));
  }, active);

  const fw = ui.controls.fieldWeakening;
  const manual = source === 'manual';

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="grid grid-cols-1 gap-4 rounded-lg border border-slate-800 bg-slate-900/60 p-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-2">
          <label className="flex flex-col gap-1">
            <span className="flex flex-wrap items-baseline justify-between gap-2 text-slate-300">
              <span>
                Motor speed{' '}
                <span className="tabular-nums text-white">
                  <span ref={targetLabelRef}>0</span> rpm
                </span>
              </span>
              <span className="text-[11px] text-slate-400">
                rotor now <span ref={actualLabelRef} className="tabular-nums text-slate-300">0</span> rpm
              </span>
            </span>
            <input
              ref={sliderRef}
              type="range"
              aria-label="Motor speed"
              min={0}
              max={EV_MAX_RPM}
              step={50}
              defaultValue={uiPrefs.get().motorTargetRpm}
              disabled={!manual}
              onInput={(e) => setTarget(Number(e.currentTarget.value))}
              className="w-full accent-violet-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 disabled:opacity-40"
            />
          </label>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Speed presets">
            {PRESETS.map((p) => (
              <button
                key={p.rpm}
                type="button"
                disabled={!manual}
                onClick={() => setTarget(p.rpm)}
                className="rounded-full border border-slate-700 bg-slate-800 px-3 py-1 text-xs text-slate-200 transition-colors hover:border-violet-400 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 disabled:opacity-40"
              >
                <span className="font-semibold">{p.label}</span> <span className="text-slate-400">({p.note})</span>
              </button>
            ))}
          </div>
        </div>
        <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
          <Segmented
            label={<span className="text-ev">Inverter field weakening</span>}
            options={FW_OPTIONS}
            value={fw ? 'on' : 'off'}
            onChange={(v) => store.setFieldWeakening(v === 'on')}
          />
          <Segmented label="Speed source" options={SOURCES} value={source} onChange={(v) => uiPrefs.set({ motorSource: v })} />
        </div>
      </div>

      {!manual && (
        <>
          <ControlHeader ui={ui} />
          <p className="-mt-2 text-[11px] text-slate-400">
            Following the EV&apos;s motor from the shared drag-strip simulation. Press Play and raise the throttle to sweep it
            through base speed.
          </p>
        </>
      )}

      <div className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <Panel title="PMSM cross-section · 3-phase, 6 slots (2-pole view)" accent="text-ev">
          <MotorCrossSection drawRef={drawRef} />
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-400">
            <Legend color="bg-violet-400" text="Φr rotor flux (shrinks to Φnet)" />
            <Legend color="bg-amber-400" text="Is stator current" />
            <Legend color="bg-emerald-400" text="Iq torque component" />
            <Legend color="bg-rose-400" text="−Id weakening component" />
            <Legend color="bg-red-500" text="N pole" />
            <Legend color="bg-blue-500" text="S pole" />
          </div>
          <p className="text-[11px] leading-relaxed text-slate-400">
            Tooth glow follows the live sinusoidal phase currents i<sub>U,V,W</sub> = |I<sub>s</sub>|·cos(θ + γ − axis).
            The real motor has 4 pole pairs, so its electrical frequency is 4× what is drawn here. Rotation is
            √-compressed so it stays readable at 18,000 rpm.
          </p>
        </Panel>
        <Panel title="Voltage headroom & operating point" accent="text-ev">
          <VoltageTelemetry updateRef={telemetryRef} fieldWeakening={fw} />
        </Panel>
      </div>
    </div>
  );
}

function Legend({ color, text }: { color: string; text: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={`inline-block h-2 w-3 rounded-sm ${color}`} />
      {text}
    </span>
  );
}

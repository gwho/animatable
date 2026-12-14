/**
 * Collapsible "Key Engineering Takeaways": ICE vs. EV on five metrics, with a
 * live column synchronised to the shared simulation. Live cells are written by
 * ref from a rAF loop that only runs while the drawer is open.
 */
import { useId, useRef, useState, type ReactNode } from 'react';
import {
  effectiveSelector,
  EV_BASE_RPM,
  EV_DRIVETRAIN_EFFICIENCY,
  EV_MAX_RPM,
  EV_REDUCTION_RATIO,
  EV_STALL_TORQUE_NM,
  ICE_DRIVETRAIN_EFFICIENCY,
  ICE_FINAL_DRIVE,
  ICE_GEAR_RATIOS,
  ICE_REDLINE_RPM,
  ICE_REVERSE_RATIO,
  ICE_REV_LIMIT_RPM,
  ICE_STALL_RPM,
  getIceGearRatio,
  getPmsmOperatingPoint,
  type UiSnapshot,
} from '../../physics';
import { simulationStore as store } from '../../app/simulation';
import { useAnimationFrame } from '../../hooks/useAnimationFrame';
import { formatInt, setText } from './format';

type LiveKey = 'iceTorque' | 'evTorque' | 'iceBand' | 'evBand';

const pct = (x: number): string => `${Math.round(x * 100)}%`;

export function TakeawaysDrawer({ ui }: { ui: UiSnapshot }) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const live = useRef<Partial<Record<LiveKey, HTMLElement | null>>>({});
  const bind = (k: LiveKey) => (el: HTMLElement | null) => {
    live.current[k] = el;
  };

  useAnimationFrame(() => {
    const { ice, ev, controls } = store.getMutableState();
    const L = live.current;
    const iceRpm = ice.engineRpm;
    setText(L.iceTorque, ice.isStalled ? 'STALLED · 0 Nm' : `${formatInt(ice.engineTorqueNm)} Nm @ ${formatInt(iceRpm)} rpm`);
    const evRpm = Math.abs(ev.motorRpm);
    setText(L.evTorque, `${formatInt(ev.motorTorqueNm)} Nm @ ${formatInt(evRpm)} rpm`);
    setText(
      L.iceBand,
      `${formatInt(iceRpm)} rpm · ${
        ice.isStalled || iceRpm < ICE_STALL_RPM ? 'below stall' : iceRpm > ICE_REDLINE_RPM ? 'over redline' : 'in band'
      }`,
    );
    const regime = getPmsmOperatingPoint(evRpm, 1, controls.fieldWeakening).regime;
    const regimeText: Record<typeof regime, string> = {
      standstill: 'full torque at standstill',
      'constant-torque': 'constant torque',
      'field-weakening': 'field weakening',
      'voltage-limited': 'voltage-limited (0 Nm)',
      'over-speed': 'over speed',
    };
    setText(L.evBand, `${formatInt(evRpm)} rpm · ${regimeText[regime]}`);
  }, open);

  const { controls } = ui;
  // The ICE's effective gear: N while it refuses a direction change at speed (B2).
  const sel = effectiveSelector(controls.gearSelector, ui.ice.isDirectionInhibited);
  const evSel = effectiveSelector(controls.gearSelector, ui.ev.isDirectionInhibited);
  const iceGearNow =
    sel === 'R'
      ? `R · ${ICE_REVERSE_RATIO}:1 × ${ICE_FINAL_DRIVE} = ${(ICE_REVERSE_RATIO * ICE_FINAL_DRIVE).toFixed(1)}:1`
      : sel === 'D'
        ? ui.ice.isShifting
          ? 'shifting (0 Nm to wheels)'
          : `gear ${ui.ice.gear} · ${getIceGearRatio(ui.ice.gear)}:1 × ${ICE_FINAL_DRIVE} = ${(getIceGearRatio(ui.ice.gear) * ICE_FINAL_DRIVE).toFixed(2)}:1`
        : ui.ice.isDirectionInhibited
          ? `${controls.gearSelector} refused at speed · in N`
          : `${sel} · no gear engaged`;

  return (
    <section className="rounded-lg border border-slate-800 bg-slate-900/60">
      <h2 className="m-0">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((o) => !o)}
          className="flex w-full items-center justify-between gap-3 rounded-lg px-4 py-3 text-left text-sm font-semibold text-slate-100 hover:bg-slate-800/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
        >
          <span>
            Key Engineering Takeaways <span className="font-normal text-slate-400">· ICE vs. EV, live from the simulation</span>
          </span>
          <span aria-hidden="true" className={`transition-transform ${open ? 'rotate-180' : ''}`}>▾</span>
        </button>
      </h2>
      <div id={panelId} hidden={!open} className="overflow-x-auto px-4 pb-4">
        <table className="w-full min-w-[640px] border-collapse text-left text-[12px]">
          <caption className="sr-only">ICE versus EV engineering comparison with live simulation values</caption>
          <thead>
            <tr className="border-b border-slate-700 text-[10px] uppercase tracking-wider text-slate-400">
              <th scope="col" className="py-2 pr-3 font-semibold">Metric</th>
              <th scope="col" className="py-2 pr-3 font-semibold text-ice">ICE</th>
              <th scope="col" className="py-2 font-semibold text-ev">EV</th>
            </tr>
          </thead>
          <tbody className="align-top">
            <Row metric="Stall torque (at 0 rpm)">
              <Cell main="0 Nm — combustion needs ≥ 750 rpm" live={<span ref={bind('iceTorque')} />} />
              <Cell main={`${EV_STALL_TORQUE_NM} Nm available from 0 rpm`} live={<span ref={bind('evTorque')} />} />
            </Row>
            <Row metric="Operating rpm band">
              <Cell
                main={`${formatInt(ICE_STALL_RPM)}–${formatInt(ICE_REDLINE_RPM)} rpm (fuel cut ${formatInt(ICE_REV_LIMIT_RPM)})`}
                live={<span ref={bind('iceBand')} />}
              />
              <Cell
                main={
                  controls.fieldWeakening
                    ? `0–${formatInt(EV_MAX_RPM)} rpm (constant power above ${formatInt(EV_BASE_RPM)})`
                    : `0–${formatInt(EV_BASE_RPM)} rpm (field weakening off: back-EMF ceiling)`
                }
                live={<span ref={bind('evBand')} />}
              />
            </Row>
            <Row metric="Transmission stages">
              <Cell main={`${ICE_GEAR_RATIOS.length} forward gears + ${ICE_FINAL_DRIVE}:1 final drive, clutch, shift interrupts`} live={iceGearNow} />
              <Cell main={`1 fixed ${EV_REDUCTION_RATIO.toFixed(1)}:1 reduction (two helical stages), no clutch`} live="always engaged" />
            </Row>
            <Row metric="Reverse mechanism">
              <Cell
                main="Sliding idler gear: +1 gear mesh, output must stop first"
                live={
                  ui.ice.isDirectionInhibited
                    ? `${controls.gearSelector} refused at speed · disengaged`
                    : sel === 'R' ? 'R selected · idler path' : sel === 'D' ? 'D · forward pair' : `${sel} · disengaged`
                }
              />
              <Cell
                main="Firmware swaps phases B and C: zero moving parts"
                live={
                  ui.ev.isDirectionInhibited
                    ? `${controls.gearSelector} refused at speed · inverter idle`
                    : evSel === 'R'
                      ? 'R selected · sequence A → C → B'
                      : evSel === 'D'
                        ? 'D · sequence A → B → C'
                        : `${evSel} · inverter idle`
                }
              />
            </Row>
            <Row metric="Peak efficiency">
              <Cell
                main={`Drivetrain ${pct(ICE_DRIVETRAIN_EFFICIENCY)} (simulated) · engine brake-thermal ≈ 35–40% (typical, not simulated)`}
                live="engine losses not modelled"
              />
              <Cell
                main={`Drivetrain ${pct(EV_DRIVETRAIN_EFFICIENCY)} (simulated) · motor + inverter ≈ 93–96% (typical, not simulated)`}
                live="inverter losses not modelled"
              />
            </Row>
          </tbody>
        </table>
      </div>
    </section>
  );
}

function Row({ metric, children }: { metric: string; children: ReactNode }) {
  return (
    <tr className="border-b border-slate-800 last:border-0">
      <th scope="row" className="py-2 pr-3 font-semibold text-slate-200">{metric}</th>
      {children}
    </tr>
  );
}

function Cell({ main, live }: { main: string; live: ReactNode }) {
  return (
    <td className="py-2 pr-3 text-slate-300">
      <div>{main}</div>
      <div className="mt-0.5 font-semibold tabular-nums text-white">
        <span className="text-[10px] font-normal uppercase tracking-wider text-slate-400">now </span>
        {live}
      </div>
    </td>
  );
}

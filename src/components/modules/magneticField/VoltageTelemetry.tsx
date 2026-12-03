import { useEffect, useMemo, useRef, type ReactNode, type RefObject } from 'react';
import {
  EV_BASE_RPM,
  EV_DC_BUS_VOLTAGE_V,
  EV_MAX_RPM,
  sampleEvCurve,
  type PmsmOperatingPoint,
  type PmsmRegime,
} from '../../../physics';
import { formatFixed, formatInt, setAttr, setText } from '../../shared/format';

export type UpdateTelemetry = (op: PmsmOperatingPoint) => void;

// --- Meter geometry ------------------------------------------------------------
const M_TOP = 26;
const M_BOTTOM = 286;
const M_H = M_BOTTOM - M_TOP;
const METER_MAX_V = 1_200;
const vToY = (v: number): number => M_BOTTOM - (Math.min(Math.max(v, 0), METER_MAX_V) / METER_MAX_V) * M_H;
const BUS_Y = vToY(EV_DC_BUS_VOLTAGE_V);
const BAR_W = 58;
const BUS_X = 34;
const EMF_X = 128;

// --- Mini torque–speed curve ----------------------------------------------------
const C_W = 300;
const C_H = 120;
const C_PAD = 6;
const cx = (rpm: number): number => C_PAD + (Math.min(rpm, EV_MAX_RPM) / EV_MAX_RPM) * (C_W - 2 * C_PAD);
const cy = (nm: number): number => C_H - C_PAD - (Math.max(nm, 0) / 450) * (C_H - 2 * C_PAD);

const REGIME_TEXT: Record<PmsmRegime, string> = {
  standstill: 'Stall launch: full Iq at 0 rpm',
  'constant-torque': 'Constant torque: γ locked at 90°',
  'field-weakening': 'Field weakening: −Id holds back-EMF at the bus',
  'voltage-limited': 'Voltage-limited: no current can flow',
  'over-speed': 'Over mechanical speed limit',
};

type Key =
  | 'iq' | 'id' | 'is' | 'gamma' | 'flux' | 'torque' | 'power' | 'emf' | 'headroom' | 'regime'
  | 'emfBar' | 'ghostBar' | 'emfLabel' | 'overflow' | 'callout' | 'dot';

export function VoltageTelemetry({ updateRef, fieldWeakening }: { updateRef: RefObject<UpdateTelemetry | null>; fieldWeakening: boolean }) {
  const els = useRef<Partial<Record<Key, Element | null>>>({});
  const bind = (k: Key) => (el: Element | null) => {
    els.current[k] = el;
  };
  const curve = useMemo(
    () => sampleEvCurve(fieldWeakening, EV_MAX_RPM, 100).map((s, i) => `${i === 0 ? 'M' : 'L'}${cx(s.rpm).toFixed(1)} ${cy(s.torqueNm).toFixed(1)}`).join(' '),
    [fieldWeakening],
  );

  useEffect(() => {
    updateRef.current = (op) => {
      const e = els.current;
      setText(e.iq, formatInt(op.iqA));
      setText(e.id, formatInt(op.idA));
      setText(e.is, formatInt(op.currentMagnitudeA));
      setText(e.gamma, op.currentMagnitudeA > 0 ? `${formatFixed((op.currentAngleRad * 180) / Math.PI, 1)}°` : '—');
      setText(e.flux, formatInt(op.netFluxRatio * 100));
      setText(e.torque, formatInt(op.torqueNm));
      setText(e.power, formatFixed(op.powerKw, 1));
      setText(e.emf, formatInt(op.backEmfV));
      setText(e.headroom, formatInt(op.voltageHeadroomV));
      setText(e.regime, REGIME_TEXT[op.regime]);
      setAttr(e.regime, 'data-regime', op.regime);

      // Back-EMF bar (clamped to the meter); ghost = what the magnets alone would induce.
      const y = vToY(op.backEmfV);
      setAttr(e.emfBar, 'y', y.toFixed(1));
      setAttr(e.emfBar, 'height', (M_BOTTOM - y).toFixed(1));
      const state = op.isCurrentBlocked ? 'blocked' : op.backEmfV >= EV_DC_BUS_VOLTAGE_V * 0.98 ? 'ceiling' : 'ok';
      setAttr(e.emfBar, 'data-state', state);
      const gy = vToY(op.unweakenedBackEmfV);
      setAttr(e.ghostBar, 'y', gy.toFixed(1));
      setAttr(e.ghostBar, 'height', (M_BOTTOM - gy).toFixed(1));
      setAttr(e.ghostBar, 'visibility', op.unweakenedBackEmfV > op.backEmfV + 1 ? 'visible' : 'hidden');
      setAttr(e.emfLabel, 'y', (Math.max(y, M_TOP + 12) - 6).toFixed(1));
      setText(e.emfLabel, `${formatInt(op.backEmfV)} V`);
      const over = Math.max(op.backEmfV, op.unweakenedBackEmfV);
      setAttr(e.overflow, 'visibility', over > METER_MAX_V ? 'visible' : 'hidden');
      setAttr(e.emfLabel, 'visibility', op.backEmfV > METER_MAX_V ? 'hidden' : 'visible');
      setText(e.overflow, `▲ ${formatInt(over)} V`);

      if (e.callout instanceof HTMLElement) e.callout.hidden = !op.isCurrentBlocked;

      setAttr(e.dot, 'cx', cx(op.rpm).toFixed(1));
      setAttr(e.dot, 'cy', cy(op.torqueNm).toFixed(1));
    };
    return () => {
      updateRef.current = null;
    };
  }, [updateRef]);

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="grid grid-cols-[minmax(0,260px)_minmax(0,1fr)] items-start gap-4 max-sm:grid-cols-1">
        <svg viewBox="0 0 260 300" className="mx-auto h-auto w-full max-w-[280px]" role="img" aria-label="DC bus voltage versus motor back-EMF">
          {[0, 200, 400, 600, 800, 1000, 1200].map((v) => (
            <g key={v}>
              <line x1={26} x2={252} y1={vToY(v)} y2={vToY(v)} className="stroke-slate-800" />
              <text x={22} y={vToY(v) + 4} textAnchor="end" className="fill-slate-500 text-[10px]" fontFamily="ui-monospace, monospace">{v}</text>
            </g>
          ))}
          {/* DC bus: fixed by the battery */}
          <rect x={BUS_X} y={BUS_Y} width={BAR_W} height={M_BOTTOM - BUS_Y} rx={3} className="fill-emerald-600/80" />
          <text x={BUS_X + BAR_W / 2} y={BUS_Y - 6} textAnchor="middle" className="fill-emerald-300 text-[11px] font-bold" fontFamily="ui-monospace, monospace">800 V</text>
          {/* Back-EMF: ghost (magnets alone) + actual */}
          <rect ref={bind('ghostBar')} x={EMF_X} y={M_BOTTOM} width={BAR_W} height={0} rx={3} fill="none" className="stroke-red-400/70" strokeDasharray="4 3" visibility="hidden" />
          <rect
            ref={bind('emfBar')}
            x={EMF_X}
            y={M_BOTTOM}
            width={BAR_W}
            height={0}
            rx={3}
            className="fill-violet-500 transition-colors data-[state=blocked]:fill-red-500 data-[state=ceiling]:fill-amber-400"
          />
          <text ref={bind('emfLabel')} x={EMF_X + BAR_W / 2} y={M_BOTTOM - 6} textAnchor="middle" className="fill-slate-100 text-[11px] font-bold" fontFamily="ui-monospace, monospace">0 V</text>
          <text ref={bind('overflow')} x={EMF_X + BAR_W / 2} y={M_TOP - 10} textAnchor="middle" visibility="hidden" className="fill-red-400 text-[11px] font-bold" fontFamily="ui-monospace, monospace" />
          {/* Bus ceiling */}
          <line x1={26} x2={252} y1={BUS_Y} y2={BUS_Y} className="stroke-red-400" strokeWidth={2} strokeDasharray="6 4" />
          <text x={254} y={BUS_Y - 6} textAnchor="end" className="fill-red-300 text-[10px]" fontFamily="ui-monospace, monospace">ceiling</text>
          <text x={BUS_X + BAR_W / 2} y={298} textAnchor="middle" className="fill-slate-400 text-[10px]" fontFamily="ui-monospace, monospace">DC bus</text>
          <text x={EMF_X + BAR_W / 2} y={298} textAnchor="middle" className="fill-slate-400 text-[10px]" fontFamily="ui-monospace, monospace">Back-EMF</text>
        </svg>

        <div className="flex min-w-0 flex-col gap-3">
          <p className="text-[11px] leading-relaxed text-slate-400">
            V<sub>back</sub> ∝ ω · Φ<sub>net</sub>. The inverter can only push current while the battery out-voltages the
            spinning magnets. The dashed outline shows the back-EMF the magnets alone would induce.
          </p>
          <div
            ref={bind('callout')}
            hidden
            role="alert"
            className="rounded-md border border-red-700 bg-red-950/70 px-3 py-2 text-[12px] leading-snug text-red-200"
          >
            <strong className="block text-red-100">Back-EMF Equals Bus Voltage — Current Blocked</strong>
            Above 4,500 rpm the magnets induce more voltage than the 800 V bus can overcome, so no stator current flows and
            torque drops to 0 Nm. Enable field weakening to inject −I<sub>d</sub> and cancel part of the magnet flux.
          </div>
          <span
            ref={bind('regime')}
            className="rounded px-2 py-1 text-[12px] font-semibold data-[regime=constant-torque]:bg-emerald-950 data-[regime=constant-torque]:text-emerald-300 data-[regime=field-weakening]:bg-violet-950 data-[regime=field-weakening]:text-violet-200 data-[regime=over-speed]:bg-red-950 data-[regime=over-speed]:text-red-300 data-[regime=standstill]:bg-emerald-950 data-[regime=standstill]:text-emerald-300 data-[regime=voltage-limited]:bg-red-950 data-[regime=voltage-limited]:text-red-300"
          />
        </div>
      </div>

      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 tabular-nums sm:grid-cols-3">
        <Readout label="I_q quadrature" unit="A" tone="text-emerald-300"><span ref={bind('iq')}>0</span></Readout>
        <Readout label="I_d field-weakening" unit="A" tone="text-rose-300"><span ref={bind('id')}>0</span></Readout>
        <Readout label="|I_s| · angle" unit="" tone="text-amber-300">
          <span ref={bind('is')}>0</span> A · <span ref={bind('gamma')}>90°</span>
        </Readout>
        <Readout label="Net flux" unit="%" tone="text-violet-300"><span ref={bind('flux')}>100</span></Readout>
        <Readout label="Shaft torque" unit="Nm" tone="text-white"><span ref={bind('torque')}>0</span></Readout>
        <Readout label="Mech. power" unit="kW" tone="text-white"><span ref={bind('power')}>0.0</span></Readout>
        <Readout label="Back-EMF" unit="V" tone="text-slate-200"><span ref={bind('emf')}>0</span></Readout>
        <Readout label="Voltage headroom" unit="V" tone="text-slate-200"><span ref={bind('headroom')}>800</span></Readout>
      </dl>

      <figure className="mx-auto w-full min-w-0 max-w-[460px]">
        <svg viewBox={`0 0 ${C_W} ${C_H}`} className="h-auto w-full" role="img" aria-label="Torque versus speed with live operating point">
          <rect x={0} y={0} width={C_W} height={C_H} className="fill-slate-950" />
          <line x1={cx(EV_BASE_RPM)} x2={cx(EV_BASE_RPM)} y1={C_PAD} y2={C_H - C_PAD} className="stroke-ev/60" strokeDasharray="4 3" />
          <path d={curve} fill="none" className="stroke-ev" strokeWidth={2} />
          <circle ref={bind('dot')} cx={cx(0)} cy={cy(400)} r={5} className="fill-amber-300 stroke-slate-950" strokeWidth={2} />
        </svg>
        <figcaption className="flex justify-between text-[10px] text-slate-500">
          <span>torque vs speed (0–18k rpm)</span>
          <span>dashed = 4,500 rpm base speed</span>
        </figcaption>
      </figure>
    </div>
  );
}

function Readout({ label, unit, tone, children }: { label: string; unit: string; tone: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col-reverse">
      <dt className="truncate text-[10px] uppercase tracking-wider text-slate-500">{label}</dt>
      <dd className={`truncate text-base font-semibold ${tone}`}>
        {children} <span className="text-[10px] font-normal text-slate-500">{unit}</span>
      </dd>
    </div>
  );
}

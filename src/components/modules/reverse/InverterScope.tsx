import { useEffect, useRef, type RefObject } from 'react';
import { setAttr, setText } from '../../shared/format';
import { toDeg } from '../drivetrain/gearGeometry';
import { EV_OMEGA, PHASE_AXES, type EvDriveState, type PhaseSequence } from './reverseModel';

export type RenderEv = (ev: Readonly<EvDriveState>, timeS: number) => void;

export const PHASE_COLORS = ['#f59e0b', '#22d3ee', '#e879f9'] as const; // A amber, B cyan, C magenta
const PHASE_NAMES = ['A', 'B', 'C'] as const;
const SCOPE_WINDOW_S = 3;
const SCOPE_HEIGHT = 210;

const SEQ_TEXT: Record<PhaseSequence, string> = { ABC: 'A → B → C', ACB: 'A → C → B', none: '—' };

// --- Motor SVG geometry ---------------------------------------------------------
const M = 150; // centre
const COIL_R = 92;
const ROTOR_R = 52;

function MotorSvg({ refs }: { refs: RefObject<MotorRefs> }) {
  const bind = <K extends Exclude<keyof MotorRefs, 'coils'>>(k: K) => (el: MotorRefs[K]) => {
    refs.current[k] = el;
  };
  return (
    <svg viewBox="0 0 300 300" className="mx-auto block h-auto w-full max-w-[300px]" role="img" aria-label="Three-phase stator coils A, B, C around a permanent-magnet rotor">
      {/* Stator yoke */}
      <circle cx={M} cy={M} r={128} className="fill-slate-900 stroke-slate-700" strokeWidth={14} />
      {/* Three coils on their axes (A at 0°, B at 120°, C at 240°, clockwise) */}
      {PHASE_AXES.map((axis, k) => (
        <g key={k} transform={`translate(${M} ${M}) rotate(${(axis * 180) / Math.PI})`}>
          <rect x={COIL_R - 18} y={-26} width={44} height={52} rx={6} className="fill-slate-700" />
          <rect
            ref={(el) => { refs.current.coils[k] = el; }}
            x={COIL_R - 18}
            y={-26}
            width={44}
            height={52}
            rx={6}
            fill={PHASE_COLORS[k]}
            opacity={0.1}
          />
          {[-18, -8, 2, 12].map((y) => (
            <line key={y} x1={COIL_R - 16} x2={COIL_R + 24} y1={y + 4} y2={y + 4} stroke="#b45309" strokeWidth={2} opacity={0.6} />
          ))}
          <g transform={`translate(${COIL_R + 4} 0) rotate(${(-axis * 180) / Math.PI})`}>
            <text y={5} textAnchor="middle" className="text-[16px] font-extrabold" fill="#0f172a" fontFamily="ui-monospace, monospace">
              {PHASE_NAMES[k]}
            </text>
          </g>
        </g>
      ))}
      {/* Rotor (N/S halves) */}
      <g transform={`translate(${M} ${M})`}>
        <g ref={bind('rotor')}>
          <path d={`M0 ${-ROTOR_R} A${ROTOR_R} ${ROTOR_R} 0 0 1 0 ${ROTOR_R} Z`} className="fill-red-500/85" />
          <path d={`M0 ${ROTOR_R} A${ROTOR_R} ${ROTOR_R} 0 0 1 0 ${-ROTOR_R} Z`} className="fill-blue-500/85" />
          <text x={28} y={6} textAnchor="middle" className="fill-white text-[16px] font-extrabold" fontFamily="ui-monospace, monospace">N</text>
          <text x={-28} y={6} textAnchor="middle" className="fill-white text-[16px] font-extrabold" fontFamily="ui-monospace, monospace">S</text>
        </g>
        <circle r={7} className="fill-slate-200" />
        {/* Resultant stator field vector */}
        <g ref={bind('field')}>
          <line x1={0} y1={0} x2={70} y2={0} stroke="#f8fafc" strokeWidth={3.5} strokeLinecap="round" />
          <path d="M80 0 L66 -7 L66 7 Z" fill="#f8fafc" />
        </g>
        {/* Rotation direction arc arrow (drawn CW; mirrored for CCW) */}
        <g ref={bind('dir')}>
          <path d="M 0 -63 A 63 63 0 0 1 54.56 -31.5" fill="none" stroke="#020617" strokeWidth={7} strokeLinecap="round" />
          <path d="M 0 -63 A 63 63 0 0 1 54.56 -31.5" fill="none" stroke="#a3e635" strokeWidth={4} strokeLinecap="round" />
          <path d="M 61.5 -19.5 L 61.6 -36.5 L 47.5 -26.5 Z" fill="#a3e635" stroke="#020617" strokeWidth={1.5} />
        </g>
      </g>
      <text ref={bind('dirLabel')} x={M} y={292} textAnchor="middle" className="fill-lime-300 text-[13px] font-bold" fontFamily="ui-monospace, monospace">CW</text>
    </svg>
  );
}

interface MotorRefs {
  coils: (SVGRectElement | null)[];
  rotor: SVGGElement | null;
  field: SVGGElement | null;
  dir: SVGGElement | null;
  dirLabel: SVGTextElement | null;
}

interface Sample {
  t: number;
  v: [number, number, number];
}

/**
 * HiDPI oscilloscope + motor. The parent pushes model frames via `renderRef`.
 */
export function InverterScope({ renderRef }: { renderRef: RefObject<RenderEv | null> }) {
  const motor = useRef<MotorRefs>({ coils: [], rotor: null, field: null, dir: null, dirLabel: null });
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const seqRef = useRef<HTMLSpanElement>(null);
  const cmdRef = useRef<HTMLSpanElement>(null);
  const speedRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !wrap || !ctx) return undefined;
    const size = { w: 0, dpr: 0 };
    const samples: Sample[] = [];

    const fit = (): void => {
      const w = Math.max(240, Math.floor(wrap.clientWidth));
      const dpr = window.devicePixelRatio || 1;
      if (w === size.w && dpr === size.dpr) return;
      size.w = w;
      size.dpr = dpr;
      canvas.style.width = `${w}px`;
      canvas.style.height = `${SCOPE_HEIGHT}px`;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(SCOPE_HEIGHT * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(wrap);

    const draw = (now: number): void => {
      const w = size.w;
      const h = SCOPE_HEIGHT;
      const mid = h / 2;
      const amp = h * 0.38;
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = '#020617';
      ctx.fillRect(0, 0, w, h);
      // Graticule: 10 × 8 divisions
      ctx.strokeStyle = 'rgba(51,65,85,0.6)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = 1; i < 10; i += 1) {
        const x = Math.round((w * i) / 10) + 0.5;
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
      }
      for (let j = 1; j < 8; j += 1) {
        const y = Math.round((h * j) / 8) + 0.5;
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
      }
      ctx.stroke();
      ctx.strokeStyle = 'rgba(148,163,184,0.7)';
      ctx.beginPath();
      ctx.moveTo(0, Math.round(mid) + 0.5);
      ctx.lineTo(w, Math.round(mid) + 0.5);
      ctx.stroke();

      // Traces: newest sample at the right edge.
      for (let k = 0; k < 3; k += 1) {
        ctx.strokeStyle = PHASE_COLORS[k]!;
        ctx.lineWidth = 2.2;
        ctx.lineJoin = 'round';
        ctx.beginPath();
        let started = false;
        for (const s of samples) {
          const x = w - ((now - s.t) / SCOPE_WINDOW_S) * w;
          const y = mid - s.v[k]! * amp;
          if (!started) {
            ctx.moveTo(x, y);
            started = true;
          } else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      ctx.font = '600 11px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = '#94a3b8';
      ctx.textBaseline = 'top';
      ctx.fillText(`${SCOPE_WINDOW_S} s / screen · 0.3 s/div`, 8, 6);
      ctx.textBaseline = 'alphabetic';
    };

    renderRef.current = (ev, timeS) => {
      if ((window.devicePixelRatio || 1) !== size.dpr) fit();
      const last = samples[samples.length - 1];
      if (last && timeS < last.t) samples.length = 0;
      if (!last || timeS > last.t) samples.push({ t: timeS, v: [ev.phaseVoltages[0], ev.phaseVoltages[1], ev.phaseVoltages[2]] });
      while (samples.length > 2 && samples[1]!.t < timeS - SCOPE_WINDOW_S) samples.shift();
      draw(timeS);

      const m = motor.current;
      ev.phaseVoltages.forEach((v, k) => setAttr(m.coils[k], 'opacity', (0.1 + 0.85 * Math.abs(v)).toFixed(3)));
      setAttr(m.rotor, 'transform', `rotate(${toDeg(ev.rotorAngle)})`);
      setAttr(m.field, 'transform', `rotate(${toDeg(ev.fieldAngle)}) scale(${Math.max(0.001, ev.amplitude).toFixed(3)})`);
      const moving = Math.abs(ev.rotorOmega) > 1e-3;
      setAttr(m.dir, 'visibility', moving ? 'visible' : 'hidden');
      setAttr(m.dir, 'transform', `scale(${ev.rotorOmega >= 0 ? 1 : -1} 1)`);
      setText(m.dirLabel, moving ? (ev.rotorOmega > 0 ? 'rotor CW' : 'rotor CCW') : 'rotor at rest');
      setText(seqRef.current, SEQ_TEXT[ev.observedSequence]);
      setText(cmdRef.current, ev.commandedSequence === 'none' ? 'off (0 V)' : SEQ_TEXT[ev.commandedSequence]);
      setText(speedRef.current, `${Math.round((ev.rotorOmega / EV_OMEGA) * 100)}%`);
    };
    return () => {
      ro.disconnect();
      renderRef.current = null;
    };
  }, [renderRef]);

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div className="grid min-w-0 grid-cols-1 items-center gap-3 sm:grid-cols-[minmax(0,260px)_minmax(0,1fr)]">
        <MotorSvg refs={motor} />
        <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm tabular-nums">
          <div className="flex flex-col-reverse">
            <dt className="text-[10px] uppercase tracking-wider text-slate-500">Firmware order (instant)</dt>
            <dd className="text-base font-semibold text-emerald-300"><span ref={cmdRef}>A → B → C</span></dd>
          </div>
          <div className="flex flex-col-reverse">
            <dt className="text-[10px] uppercase tracking-wider text-slate-500">Waveform order (follows rotor)</dt>
            <dd className="text-base font-semibold text-white"><span ref={seqRef}>A → B → C</span></dd>
          </div>
          <div className="flex flex-col-reverse">
            <dt className="text-[10px] uppercase tracking-wider text-slate-500">Rotor speed (signed)</dt>
            <dd className="text-base font-semibold text-white"><span ref={speedRef}>100%</span></dd>
          </div>
          <div className="col-span-2 flex flex-wrap gap-3 text-[11px]">
            {PHASE_NAMES.map((n, k) => (
              <span key={n} className="inline-flex items-center gap-1.5 text-slate-300">
                <span className="inline-block h-2 w-4 rounded-sm" style={{ background: PHASE_COLORS[k] }} />
                Phase {n}
              </span>
            ))}
          </div>
        </dl>
      </div>
      <div ref={wrapRef} className="w-full min-w-0">
        <canvas ref={canvasRef} className="block rounded-md" role="img" aria-label="Three-channel oscilloscope of inverter phase voltages A, B and C" />
      </div>
    </div>
  );
}

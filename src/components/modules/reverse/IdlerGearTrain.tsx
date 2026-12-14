import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { formatInt, setAttr, setText } from '../../shared/format';
import { gearPath, toDeg } from '../drivetrain/gearGeometry';
import {
  GEAR_MODULE,
  IDLER_ENGAGED,
  IDLER_RETRACTED,
  INPUT_CENTER,
  OUTPUT_CENTER,
  RADII,
  STOP_EPS,
  TEETH,
  idlerCenter,
  type DriveCommand,
  type IceTrainState,
} from './reverseModel';

export type RenderIce = (ice: Readonly<IceTrainState>, cmd: DriveCommand) => void;

const VB_W = 470;
const VB_H = 440;
const ARROW_R = 22;
/** Visual rad/s → "rpm" readout (display units for the demo shafts). */
const RPM_PER_RAD_S = 60 / (2 * Math.PI);

/** Clockwise circular arrow centred on the origin (mirror with scale(-1,1) for CCW). */
function cwArrowPath(r: number): string {
  const a0 = (-70 * Math.PI) / 180;
  const a1 = (200 * Math.PI) / 180;
  const p = (a: number, rr = r): string => `${(rr * Math.cos(a)).toFixed(2)} ${(rr * Math.sin(a)).toFixed(2)}`;
  return `M${p(a0)} A${r} ${r} 0 1 1 ${p(a1)}`;
}
function cwArrowHead(r: number): string {
  const a = (200 * Math.PI) / 180;
  const tip = { x: r * Math.cos(a + 0.28), y: r * Math.sin(a + 0.28) };
  const l = { x: (r - 7) * Math.cos(a - 0.05), y: (r - 7) * Math.sin(a - 0.05) };
  const rr = { x: (r + 7) * Math.cos(a - 0.05), y: (r + 7) * Math.sin(a - 0.05) };
  return `M${tip.x.toFixed(2)} ${tip.y.toFixed(2)} L${l.x.toFixed(2)} ${l.y.toFixed(2)} L${rr.x.toFixed(2)} ${rr.y.toFixed(2)} Z`;
}

function DirectionArrow({ bindRef, tone }: { bindRef: (el: SVGGElement | null) => void; tone: string }) {
  return (
    <g ref={bindRef}>
      <path d={cwArrowPath(ARROW_R)} fill="none" stroke="#020617" strokeWidth={8} strokeLinecap="round" />
      <path d={cwArrowPath(ARROW_R)} fill="none" className={tone} strokeWidth={4} strokeLinecap="round" />
      <path d={cwArrowHead(ARROW_R)} className={tone.replace('stroke-', 'fill-')} stroke="#020617" strokeWidth={1.5} />
    </g>
  );
}

export function IdlerGearTrain({ renderRef }: { renderRef: RefObject<RenderIce | null> }) {
  const paths = useMemo(
    () => ({
      input: gearPath(TEETH.input, GEAR_MODULE),
      forward: gearPath(TEETH.forward, GEAR_MODULE),
      reverse: gearPath(TEETH.reverse, GEAR_MODULE),
      idler: gearPath(TEETH.idler, GEAR_MODULE),
    }),
    [],
  );
  const r = useRef({
    input: null as SVGGElement | null,
    forward: null as SVGGElement | null,
    reverse: null as SVGGElement | null,
    idlerPos: null as SVGGElement | null,
    idlerRot: null as SVGGElement | null,
    fork: null as SVGGElement | null,
    knob: null as SVGCircleElement | null,
    collar: null as SVGCircleElement | null,
    outArrow: null as SVGGElement | null,
    outText: null as SVGTSpanElement | null,
    outRpm: null as SVGTSpanElement | null,
    fwdText: null as SVGTextElement | null,
    status: null as SVGTextElement | null,
  });

  useEffect(() => {
    renderRef.current = (ice) => {
      const R = r.current;
      setAttr(R.input, 'transform', `rotate(${toDeg(ice.inputAngle)})`);
      setAttr(R.forward, 'transform', `rotate(${toDeg(ice.forwardRingAngle)})`);
      setAttr(R.reverse, 'transform', `rotate(${toDeg(ice.outputAngle)})`);
      const c = idlerCenter(ice.forkPos);
      setAttr(R.idlerPos, 'transform', `translate(${c.x.toFixed(2)} ${c.y.toFixed(2)})`);
      setAttr(R.idlerRot, 'transform', `rotate(${toDeg(ice.idlerAngle)})`);
      setAttr(R.fork, 'transform', `translate(0 ${(c.y - IDLER_RETRACTED.y).toFixed(2)})`);
      setAttr(R.knob, 'cx', (GATE_X0 + ((ice.forkPos + 1) / 2) * GATE_W).toFixed(2));
      setAttr(R.collar, 'data-locked', ice.collarLocked ? 'true' : 'false');

      const w = ice.outputOmega;
      const stopped = Math.abs(w) <= STOP_EPS;
      setAttr(R.outArrow, 'visibility', stopped ? 'hidden' : 'visible');
      // Arrow drawn clockwise; mirror it for counter-clockwise rotation.
      setAttr(R.outArrow, 'transform', `translate(${OUTPUT_CENTER.x} ${OUTPUT_CENTER.y}) scale(${w >= 0 ? 1 : -1} 1)`);
      setText(R.outText, stopped ? 'STOPPED' : w > 0 ? 'CW · REVERSE' : 'CCW · FORWARD');
      setAttr(R.outText, 'data-dir', stopped ? 'stop' : w > 0 ? 'rev' : 'fwd');
      setText(R.outRpm, `${formatInt(Math.abs(w) * RPM_PER_RAD_S)} rpm (demo)`);
      setText(R.fwdText, ice.collarLocked ? 'forward ring locked to shaft' : 'forward ring freewheeling (CCW)');

      const status = ice.directionInhibited
        ? Math.abs(ice.forkPos) > 1e-6
          ? 'REFUSED at speed: fork returning to N…'
          : 'REFUSED at speed: N until reselected'
        : ice.interlockWaiting
        ? 'INTERLOCK: waiting for output shaft to stop…'
        : ice.synchronizing
          ? 'Synchro matching speeds…'
          : ice.idlerEngaged
            ? 'Idler meshed: input → idler → output'
            : ice.collarLocked
              ? 'Dog collar locked: input → output'
              : Math.abs(ice.forkPos) < 1e-6
                ? 'Neutral: nothing drives the output'
                : 'Shift fork moving…';
      setText(R.status, status);
      setAttr(R.status, 'data-alert', ice.interlockWaiting || ice.directionInhibited ? 'true' : 'false');
    };
    return () => {
      renderRef.current = null;
    };
  }, [renderRef]);

  const bind = <K extends keyof typeof r.current>(k: K) => (el: (typeof r.current)[K]) => {
    r.current[k] = el;
  };

  return (
    <>
    <svg viewBox={`0 0 ${VB_W} ${VB_H}`} className="block h-auto w-full" role="img" aria-label="ICE reverse: input gear, output shaft gear, sliding reverse idler on a shift fork">
      {/* Shift gate */}
      <text x={GATE_X0 + GATE_W / 2} y={14} textAnchor="middle" className="fill-slate-400 text-[11px]" fontFamily="ui-monospace, monospace">shift fork</text>
      <line x1={GATE_X0} x2={GATE_X0 + GATE_W} y1={GATE_Y} y2={GATE_Y} className="stroke-slate-600" strokeWidth={4} strokeLinecap="round" />
      {(['D', 'N', 'R'] as const).map((l, i) => (
        <text key={l} x={GATE_X0 + (i * GATE_W) / 2} y={GATE_Y + 18} textAnchor="middle" className="fill-slate-300 text-[12px] font-bold" fontFamily="ui-monospace, monospace">{l}</text>
      ))}
      <circle ref={bind('knob')} cx={GATE_X0} cy={GATE_Y} r={7} className="fill-ice stroke-slate-950" strokeWidth={2} />

      {/* Status line */}
      <text
        ref={bind('status')}
        x={14}
        y={22}
        className="fill-slate-300 text-[12px] font-semibold data-[alert=true]:animate-pulse data-[alert=true]:fill-red-400"
        fontFamily="ui-monospace, monospace"
      />

      {/* --- Rear plane: reverse ring on the output shaft + sliding idler --------- */}
      <g transform={`translate(${OUTPUT_CENTER.x} ${OUTPUT_CENTER.y})`}>
        <g ref={bind('reverse')}>
          <path d={paths.reverse} className="fill-ice stroke-orange-200" strokeWidth={1} />
        </g>
      </g>

      {/* Shift fork rail + fork (moves with the idler) */}
      <line x1={IDLER_ENGAGED.x + 52} x2={IDLER_ENGAGED.x + 52} y1={IDLER_ENGAGED.y - 30} y2={VB_H - 6} className="stroke-slate-600" strokeWidth={4} />
      <g ref={bind('fork')}>
        <path
          d={`M${IDLER_RETRACTED.x + 52} ${IDLER_RETRACTED.y - 8} L${IDLER_RETRACTED.x + 14} ${IDLER_RETRACTED.y - 8} L${IDLER_RETRACTED.x + 14} ${IDLER_RETRACTED.y + 8} L${IDLER_RETRACTED.x + 52} ${IDLER_RETRACTED.y + 8}`}
          className="fill-slate-500/60 stroke-slate-300"
          strokeWidth={1.5}
        />
        <rect x={IDLER_RETRACTED.x + 46} y={IDLER_RETRACTED.y - 14} width={12} height={28} rx={2} className="fill-slate-400" />
      </g>
      <g ref={bind('idlerPos')} transform={`translate(${IDLER_RETRACTED.x} ${IDLER_RETRACTED.y})`}>
        <g ref={bind('idlerRot')}>
          <path d={paths.idler} className="fill-amber-400/90 stroke-amber-100" strokeWidth={1} />
          <circle r={14} className="fill-slate-800" />
          <rect x={14} y={-2.5} width={18} height={5} className="fill-slate-900" />
        </g>
        <circle r={5} className="fill-slate-200" />
      </g>
      <text x={IDLER_ENGAGED.x + 62} y={VB_H - 10} className="fill-amber-300 text-[12px] font-semibold" fontFamily="ui-monospace, monospace">reverse idler on fork</text>

      {/* --- Engine input gear (wide: meshes in both planes) --------------------- */}
      <g transform={`translate(${INPUT_CENTER.x} ${INPUT_CENTER.y})`}>
        <g ref={bind('input')}>
          <path d={paths.input} className="fill-slate-400 stroke-slate-100" strokeWidth={1} />
          <circle r={16} className="fill-slate-700" />
          <rect x={16} y={-3} width={20} height={6} className="fill-sky-300" />
        </g>
        <g>
          <DirectionArrow bindRef={() => undefined} tone="stroke-sky-300" />
        </g>
      </g>
      <text x={INPUT_CENTER.x} y={INPUT_CENTER.y - RADII.input - 16} textAnchor="middle" className="fill-slate-200 text-[12px] font-semibold" fontFamily="ui-monospace, monospace">
        engine input · always CW
      </text>

      {/* --- Front plane: constant-mesh forward ring (translucent so the rear plane shows) */}
      <g transform={`translate(${OUTPUT_CENTER.x} ${OUTPUT_CENTER.y})`}>
        <g ref={bind('forward')}>
          <path d={paths.forward} className="fill-orange-300/15 stroke-orange-300" strokeWidth={1.4} strokeDasharray="3 2" />
        </g>
        <circle
          ref={bind('collar')}
          r={24}
          fill="none"
          strokeWidth={6}
          data-locked="true"
          className="stroke-slate-600 transition-colors data-[locked=true]:stroke-emerald-400"
        />
        <circle r={9} className="fill-slate-200" />
      </g>
      <g ref={bind('outArrow')} transform={`translate(${OUTPUT_CENTER.x} ${OUTPUT_CENTER.y})`}>
        <DirectionArrow bindRef={() => undefined} tone="stroke-emerald-300" />
      </g>
      <text x={OUTPUT_CENTER.x} y={OUTPUT_CENTER.y - RADII.forward - 16} textAnchor="middle" className="fill-slate-200 text-[12px] font-semibold" fontFamily="ui-monospace, monospace">
        output shaft
      </text>
      <text x={14} y={44} className="fill-slate-400 text-[12px]" fontFamily="ui-monospace, monospace">
        output:{' '}
        <tspan
          ref={bind('outText')}
          className="font-bold data-[dir=fwd]:fill-emerald-300 data-[dir=rev]:fill-amber-300 data-[dir=stop]:fill-slate-400"
        >
          CCW · FORWARD
        </tspan>{' '}
        <tspan ref={bind('outRpm')} className="fill-slate-500">0 rpm</tspan>
      </text>
      <text ref={bind('fwdText')} x={14} y={62} className="fill-slate-500 text-[11px]" fontFamily="ui-monospace, monospace" />

    </svg>
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-400">
      <span className="inline-flex items-center gap-1.5">
        <span className="inline-block h-2.5 w-4 rounded-sm border border-dashed border-orange-300 bg-orange-300/15" /> front plane: forward pair (constant mesh)
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="inline-block h-2.5 w-4 rounded-sm bg-ice" /> rear plane: reverse ring + idler
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="inline-block h-3 w-3 rounded-full border-[3px] border-emerald-400" /> dog collar (locked in D)
      </span>
    </div>
    </>
  );
}

const GATE_X0 = 362;
const GATE_W = 90;
const GATE_Y = 30;

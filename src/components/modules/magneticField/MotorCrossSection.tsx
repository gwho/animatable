import { useEffect, useRef, type RefObject } from 'react';
import { PMSM_MAX_CURRENT_A, type PmsmOperatingPoint } from '../../../physics';
import { STATOR_TEETH, dipoleFieldLines, phaseCurrents } from './motorView';

export interface MotorFrame {
  op: PmsmOperatingPoint;
  /** Drawn rotor d-axis angle (rad, canvas coordinates). */
  rotorAngle: number;
}

export type DrawMotor = (frame: MotorFrame) => void;

// Radii as fractions of the half-size.
const R = {
  statorOuter: 0.97,
  yokeInner: 0.8,
  toothNeck: 0.6,
  bore: 0.53,
  rotor: 0.45,
  magnetOuter: 0.43,
  magnetInner: 0.29,
  shaft: 0.07,
  vector: 0.72,
} as const;
const TOOTH_HALF = (9 * Math.PI) / 180;
const SHOE_HALF = (23 * Math.PI) / 180;
const MAGNET_HALF = (72 * Math.PI) / 180;
const FIELD_LINE_C = [0.52, 0.62, 0.76, 0.95, 1.2];

const COLOR = {
  bg: '#020617',
  steel: '#334155',
  steelEdge: '#475569',
  rotorCore: '#1e293b',
  north: [239, 68, 68] as const,
  south: [59, 130, 246] as const,
  copper: [217, 119, 6] as const,
  flux: '#a78bfa',
  current: '#fbbf24',
  iq: '#34d399',
  id: '#fb7185',
  label: '#e2e8f0',
  dim: '#64748b',
};

const rgba = (c: readonly [number, number, number], a: number): string => `rgba(${c[0]},${c[1]},${c[2]},${a.toFixed(3)})`;

function arrow(ctx: CanvasRenderingContext2D, x0: number, y0: number, angle: number, length: number, color: string, width: number, dashed = false): void {
  if (length < 1) return;
  const x1 = x0 + length * Math.cos(angle);
  const y1 = y0 + length * Math.sin(angle);
  const head = Math.min(14, length * 0.35);
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  if (dashed) ctx.setLineDash([6, 5]);
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1 - (head * 0.6) * Math.cos(angle), y1 - (head * 0.6) * Math.sin(angle));
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x1 - head * Math.cos(angle - 0.42), y1 - head * Math.sin(angle - 0.42));
  ctx.lineTo(x1 - head * Math.cos(angle + 0.42), y1 - head * Math.sin(angle + 0.42));
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function label(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, color: string, size: number, weight = '600'): void {
  ctx.font = `${weight} ${size}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y);
}

function drawMotor(ctx: CanvasRenderingContext2D, size: number, { op, rotorAngle }: MotorFrame): void {
  const c = size / 2;
  const u = size / 2;
  const fontScale = Math.max(0.7, size / 520);
  ctx.clearRect(0, 0, size, size);
  ctx.fillStyle = COLOR.bg;
  ctx.fillRect(0, 0, size, size);

  // --- Stator yoke --------------------------------------------------------
  ctx.beginPath();
  ctx.arc(c, c, R.statorOuter * u, 0, Math.PI * 2);
  ctx.arc(c, c, R.yokeInner * u, 0, Math.PI * 2, true);
  ctx.fillStyle = COLOR.steel;
  ctx.fill('evenodd');
  ctx.strokeStyle = COLOR.steelEdge;
  ctx.lineWidth = 1;
  ctx.stroke();

  // --- Teeth, pole shoes, windings (glow follows live phase current) ------
  const statorAngle = rotorAngle + op.currentAngleRad;
  const currents = phaseCurrents(op.currentMagnitudeA, statorAngle);
  for (const tooth of STATOR_TEETH) {
    const a = tooth.angleRad;
    const i = tooth.sign * (currents[tooth.phase] ?? 0);
    const intensity = Math.min(1, Math.abs(i) / PMSM_MAX_CURRENT_A);
    // A coil whose MMF points along its own axis pulls the bore field *into* that
    // tooth face, making it a South pole; flux exits the teeth behind Is (North).
    // So the rotor's N pole is attracted forward to the S teeth that Is points at.
    const polarity = i >= 0 ? COLOR.south : COLOR.north;

    // Tooth body + shoe outline
    ctx.beginPath();
    ctx.arc(c, c, R.yokeInner * u + 1, a - TOOTH_HALF, a + TOOTH_HALF);
    ctx.arc(c, c, R.toothNeck * u, a + TOOTH_HALF, a + TOOTH_HALF, true);
    ctx.arc(c, c, R.toothNeck * u, a + SHOE_HALF, a + SHOE_HALF);
    ctx.arc(c, c, R.bore * u, a + SHOE_HALF, a - SHOE_HALF, true);
    ctx.arc(c, c, R.toothNeck * u, a - SHOE_HALF, a - SHOE_HALF);
    ctx.arc(c, c, R.toothNeck * u, a - TOOTH_HALF, a - TOOTH_HALF);
    ctx.closePath();
    ctx.fillStyle = COLOR.steel;
    ctx.fill();
    ctx.fillStyle = rgba(polarity, 0.12 + 0.78 * intensity);
    ctx.fill();
    ctx.strokeStyle = COLOR.steelEdge;
    ctx.stroke();

    // Pole-face glow into the air gap
    if (intensity > 0.02) {
      const gx = c + R.bore * u * Math.cos(a);
      const gy = c + R.bore * u * Math.sin(a);
      const glow = ctx.createRadialGradient(gx, gy, 0, gx, gy, 0.22 * u);
      glow.addColorStop(0, rgba(polarity, 0.55 * intensity));
      glow.addColorStop(1, rgba(polarity, 0));
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(gx, gy, 0.22 * u, 0, Math.PI * 2);
      ctx.fill();
    }

    // Copper coil sides either side of the tooth neck, with ⊙/⊗ current direction
    for (const side of [-1, 1] as const) {
      const ca = a + side * (TOOTH_HALF + 0.11);
      const cr = (R.yokeInner + R.toothNeck) / 2;
      const x = c + cr * u * Math.cos(ca);
      const y = c + cr * u * Math.sin(ca);
      const w = 0.075 * u;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(ca);
      ctx.fillStyle = rgba(COLOR.copper, 0.35 + 0.65 * intensity);
      ctx.fillRect(-w, -w * 0.7, 2 * w, 1.4 * w);
      ctx.restore();
      // Current flows out of the page on one side, into it on the other.
      const out = i * side >= 0;
      ctx.strokeStyle = 'rgba(15,23,42,0.9)';
      ctx.fillStyle = 'rgba(15,23,42,0.9)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(x, y, w * 0.45, 0, Math.PI * 2);
      ctx.stroke();
      if (intensity > 0.05) {
        if (out) {
          ctx.beginPath();
          ctx.arc(x, y, w * 0.12, 0, Math.PI * 2);
          ctx.fill();
        } else {
          const k = w * 0.3;
          ctx.beginPath();
          ctx.moveTo(x - k, y - k);
          ctx.lineTo(x + k, y + k);
          ctx.moveTo(x + k, y - k);
          ctx.lineTo(x - k, y + k);
          ctx.stroke();
        }
      }
    }

    const lr = (R.statorOuter + R.yokeInner) / 2;
    label(ctx, tooth.label, c + lr * u * Math.cos(a), c + lr * u * Math.sin(a), COLOR.label, 13 * fontScale, '700');
  }

  // --- Magnet flux lines (dipole), fading as the field is weakened --------
  ctx.save();
  ctx.strokeStyle = COLOR.flux;
  ctx.globalAlpha = 0.15 + 0.4 * op.netFluxRatio;
  ctx.lineWidth = 1.2;
  const lineCount = Math.max(1, Math.round(FIELD_LINE_C.length * op.netFluxRatio + 0.49));
  for (const k of FIELD_LINE_C.slice(0, lineCount)) {
    for (const line of dipoleFieldLines(k * u, rotorAngle, R.rotor * u, R.yokeInner * u)) {
      ctx.beginPath();
      line.forEach((p, idx) => (idx === 0 ? ctx.moveTo(c + p.x, c + p.y) : ctx.lineTo(c + p.x, c + p.y)));
      ctx.stroke();
    }
  }
  ctx.restore();

  // --- Rotor ---------------------------------------------------------------
  ctx.beginPath();
  ctx.arc(c, c, R.rotor * u, 0, Math.PI * 2);
  ctx.fillStyle = COLOR.rotorCore;
  ctx.fill();
  ctx.strokeStyle = COLOR.steelEdge;
  ctx.stroke();
  for (const [offset, color, text] of [[0, COLOR.north, 'N'], [Math.PI, COLOR.south, 'S']] as const) {
    const a = rotorAngle + offset;
    ctx.beginPath();
    ctx.arc(c, c, R.magnetOuter * u, a - MAGNET_HALF, a + MAGNET_HALF);
    ctx.arc(c, c, R.magnetInner * u, a + MAGNET_HALF, a - MAGNET_HALF, true);
    ctx.closePath();
    ctx.fillStyle = rgba(color, 0.85);
    ctx.fill();
    const lr = (R.magnetOuter + R.magnetInner) / 2;
    label(ctx, text, c + lr * u * Math.cos(a), c + lr * u * Math.sin(a), '#fff', 16 * fontScale, '800');
  }
  ctx.beginPath();
  ctx.arc(c, c, R.shaft * u, 0, Math.PI * 2);
  ctx.fillStyle = '#94a3b8';
  ctx.fill();

  // --- Phasor overlay --------------------------------------------------------
  const L = R.vector * u;
  const fluxLen = L * 0.8 * op.netFluxRatio;
  if (op.netFluxRatio < 0.999) arrow(ctx, c, c, rotorAngle, L * 0.8, 'rgba(167,139,250,0.35)', 2, true);
  arrow(ctx, c, c, rotorAngle, fluxLen, COLOR.flux, 3.5);
  label(ctx, op.netFluxRatio < 0.999 ? 'Φnet' : 'Φr', c + (fluxLen + 16) * Math.cos(rotorAngle), c + (fluxLen + 16) * Math.sin(rotorAngle), COLOR.flux, 14 * fontScale, '700');

  const isLen = L * (op.currentMagnitudeA / PMSM_MAX_CURRENT_A);
  if (isLen > 1) {
    // d/q components of the current vector
    const iqLen = L * (op.iqA / PMSM_MAX_CURRENT_A);
    const idLen = L * (Math.abs(op.idA) / PMSM_MAX_CURRENT_A);
    arrow(ctx, c, c, rotorAngle + Math.PI / 2, iqLen, COLOR.iq, 1.8, true);
    if (idLen > 2) arrow(ctx, c, c, rotorAngle + (op.idA < 0 ? Math.PI : 0), idLen, COLOR.id, 1.8, true);
    arrow(ctx, c, c, statorAngle, isLen, COLOR.current, 3.5);
    label(ctx, 'Is', c + (isLen + 16) * Math.cos(statorAngle), c + (isLen + 16) * Math.sin(statorAngle), COLOR.current, 14 * fontScale, '700');

    // Torque angle δ between Φr and Is
    const arcR = 0.17 * u;
    ctx.save();
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(c, c, arcR, rotorAngle, statorAngle);
    ctx.stroke();
    ctx.restore();
    const mid = rotorAngle + op.currentAngleRad / 2;
    label(ctx, `δ ${Math.round((op.currentAngleRad * 180) / Math.PI)}°`, c + (arcR + 22 * fontScale) * Math.cos(mid), c + (arcR + 22 * fontScale) * Math.sin(mid), '#f8fafc', 12 * fontScale, '700');
  } else {
    label(ctx, 'Is = 0', c, c - 0.2 * u, '#f87171', 15 * fontScale, '800');
  }
}

/**
 * HiDPI canvas: the backing store is sized to CSS size × devicePixelRatio and
 * the context transform is normalised, so arrows and labels stay crisp on
 * Retina displays. The parent pushes frames through `drawRef`.
 */
export function MotorCrossSection({ drawRef }: { drawRef: RefObject<DrawMotor | null> }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const sizeRef = useRef({ css: 0, dpr: 0 });
  const lastFrame = useRef<MotorFrame | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !wrap || !ctx) return undefined;

    const fit = (): void => {
      const css = Math.max(200, Math.floor(wrap.clientWidth));
      const dpr = window.devicePixelRatio || 1;
      if (css === sizeRef.current.css && dpr === sizeRef.current.dpr) return;
      sizeRef.current = { css, dpr };
      canvas.style.width = `${css}px`;
      canvas.style.height = `${css}px`;
      canvas.width = Math.round(css * dpr);
      canvas.height = Math.round(css * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (lastFrame.current) drawMotor(ctx, css, lastFrame.current);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(wrap);

    drawRef.current = (frame) => {
      lastFrame.current = frame;
      // Re-check DPR each frame: moving the window between monitors changes it.
      if ((window.devicePixelRatio || 1) !== sizeRef.current.dpr) fit();
      drawMotor(ctx, sizeRef.current.css, frame);
    };
    return () => {
      ro.disconnect();
      drawRef.current = null;
    };
  }, [drawRef]);

  return (
    <div ref={wrapRef} className="mx-auto w-full max-w-[560px]">
      <canvas
        ref={canvasRef}
        className="block rounded-lg"
        role="img"
        aria-label="Cross-section of a three-phase permanent-magnet synchronous motor with rotor flux and stator current vectors"
      />
    </div>
  );
}

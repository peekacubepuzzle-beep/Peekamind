import React, { useEffect, useRef, useState } from 'react';

interface SparkItem {
  id: number;
  x: number;
  y: number;
  dx: number;
  dy: number;
  rot: number;
  size: number;
  color: string;
  shape: 'star' | 'diamond' | 'dot';
  dur: number;
}

const SPARK_COLORS = ['#FFE57F', '#FFFFFF', '#7AF298', '#FF9EC7', '#9AD8FF', '#C9A0FF'];
const MAX_ACTIVE_SPARKS = 42;

/**
 * Ultra-light global tap spark & button burst VFX layer.
 * Uses pure CSS transform/opacity keyframes with zero rAF loops or CPU ticking,
 * keeping mobile devices cool and smooth while making every tap feel electric.
 */
export const UiFxLayer: React.FC<{ reducedMotion?: boolean }> = ({ reducedMotion = false }) => {
  const [sparks, setSparks] = useState<SparkItem[]>([]);
  const nextIdRef = useRef(1);
  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    if (reducedMotion) {
      setSparks([]);
      return;
    }

    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      const interactive = target.closest('button, [role="button"]');
      if (!interactive || (interactive as HTMLButtonElement).disabled) return;

      const count = 7;
      const baseId = nextIdRef.current;
      nextIdRef.current += count;
      const created: SparkItem[] = [];

      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.55;
        const dist = 26 + Math.random() * 34;
        const shapes: SparkItem['shape'][] = ['star', 'diamond', 'dot'];
        created.push({
          id: baseId + i,
          x: e.clientX,
          y: e.clientY,
          dx: Math.cos(angle) * dist,
          dy: Math.sin(angle) * dist - 8,
          rot: (Math.random() - 0.5) * 220,
          size: 7 + Math.random() * 7,
          color: SPARK_COLORS[Math.floor(Math.random() * SPARK_COLORS.length)],
          shape: shapes[Math.floor(Math.random() * shapes.length)],
          dur: 380 + Math.floor(Math.random() * 190),
        });
      }

      setSparks((prev) => [...prev, ...created].slice(-MAX_ACTIVE_SPARKS));
      const ids = new Set(created.map((s) => s.id));
      const t = window.setTimeout(() => {
        setSparks((prev) => prev.filter((s) => !ids.has(s.id)));
      }, 620);
      timersRef.current.push(t);
    };

    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      for (const id of timersRef.current) window.clearTimeout(id);
      timersRef.current = [];
    };
  }, [reducedMotion]);

  if (reducedMotion || sparks.length === 0) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[100] overflow-hidden"
    >
      {sparks.map((s) => (
        <span
          key={s.id}
          className="fx-spark-item absolute"
          style={
            {
              left: s.x,
              top: s.y,
              width: s.size,
              height: s.size,
              color: s.color,
              '--fx-dx': `${s.dx.toFixed(1)}px`,
              '--fx-dy': `${s.dy.toFixed(1)}px`,
              '--fx-rot': `${s.rot.toFixed(0)}deg`,
              animationDuration: `${s.dur}ms`,
            } as React.CSSProperties
          }
        >
          {s.shape === 'star' ? (
            <svg viewBox="0 0 24 24" className="h-full w-full fill-current">
              <path d="M12 1l2.8 7.2L22 11l-7.2 2.8L12 21l-2.8-7.2L2 11l7.2-2.8z" />
            </svg>
          ) : s.shape === 'diamond' ? (
            <span className="block h-full w-full rotate-45 rounded-[2px] bg-current" />
          ) : (
            <span className="block h-full w-full rounded-full bg-current" />
          )}
        </span>
      ))}
    </div>
  );
};

/**
 * Dreamy drifting ambient light motes behind the royal-purple menu backdrop.
 * Pure GPU CSS transforms — only 8 tiny elements for zero battery impact.
 */
const MOTES = [
  { left: '8%', top: '18%', size: 10, color: '#FFE589', dur: '7.5s', delay: '0s' },
  { left: '24%', top: '72%', size: 14, color: '#B392FF', dur: '9.2s', delay: '-2.1s' },
  { left: '42%', top: '26%', size: 8, color: '#FFFFFF', dur: '6.8s', delay: '-3.4s' },
  { left: '61%', top: '64%', size: 12, color: '#FFD36B', dur: '8.6s', delay: '-1.5s' },
  { left: '78%', top: '22%', size: 11, color: '#9BE0FF', dur: '10.1s', delay: '-4.2s' },
  { left: '89%', top: '75%', size: 9, color: '#FF9FD0', dur: '7.9s', delay: '-0.8s' },
  { left: '15%', top: '48%', size: 7, color: '#8CF7B0', dur: '8.3s', delay: '-5.0s' },
  { left: '70%', top: '44%', size: 7, color: '#FFF4C2', dur: '6.4s', delay: '-2.8s' },
];

export const AmbientBackdropFx: React.FC = () => (
  <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
    {/* Soft rotating aurora spotlight */}
    <div className="ambient-aurora absolute left-1/2 top-[12%] h-[420px] w-[620px] -translate-x-1/2 rounded-full opacity-35" />
    {MOTES.map((m, i) => (
      <span
        key={i}
        className="ambient-mote absolute rounded-full"
        style={{
          left: m.left,
          top: m.top,
          width: m.size,
          height: m.size,
          backgroundColor: m.color,
          boxShadow: `0 0 ${m.size * 1.6}px ${m.color}`,
          animationDuration: m.dur,
          animationDelay: m.delay,
        }}
      />
    ))}
  </div>
);

/**
 * Picks a deterministic-feeling random entrance animation variant for each menu transition.
 */
export const STAGE_ANIM_CLASSES = [
  'fx-stage-pop',
  'fx-stage-swing',
  'fx-stage-bloom',
  'fx-stage-arc',
] as const;

export function pickRandomStageAnim(seed: number): string {
  return STAGE_ANIM_CLASSES[Math.abs(seed) % STAGE_ANIM_CLASSES.length];
}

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
const MAX_ACTIVE_SPARKS = 28;

/**
 * Ultra-light global tap spark & button burst VFX layer.
 * Pure CSS transform/opacity keyframes with zero rAF loops and automatic
 * timer-Set cleanup (O(1) memory, zero leaks, pauses animations when tab hidden).
 */
export const UiFxLayer: React.FC<{ reducedMotion?: boolean }> = ({ reducedMotion = false }) => {
  const [sparks, setSparks] = useState<SparkItem[]>([]);
  const nextIdRef = useRef(1);
  const timersRef = useRef<Set<number>>(new Set());

  // Pause all CSS animations when app is backgrounded -> 0% battery & heat while idle
  useEffect(() => {
    const syncVisibility = () => {
      document.documentElement.classList.toggle('tab-hidden', document.hidden);
    };
    syncVisibility();
    document.addEventListener('visibilitychange', syncVisibility);
    return () => {
      document.removeEventListener('visibilitychange', syncVisibility);
      document.documentElement.classList.remove('tab-hidden');
    };
  }, []);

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

      const count = 6;
      const baseId = nextIdRef.current;
      nextIdRef.current += count;
      const created: SparkItem[] = [];

      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.55;
        const dist = 24 + Math.random() * 32;
        const shapes: SparkItem['shape'][] = ['star', 'diamond', 'dot'];
        created.push({
          id: baseId + i,
          x: e.clientX,
          y: e.clientY,
          dx: Math.cos(angle) * dist,
          dy: Math.sin(angle) * dist - 8,
          rot: (Math.random() - 0.5) * 200,
          size: 7 + Math.random() * 6,
          color: SPARK_COLORS[Math.floor(Math.random() * SPARK_COLORS.length)],
          shape: shapes[Math.floor(Math.random() * shapes.length)],
          dur: 360 + Math.floor(Math.random() * 170),
        });
      }

      setSparks((prev) => [...prev, ...created].slice(-MAX_ACTIVE_SPARKS));
      const minId = baseId;
      const maxId = baseId + count - 1;
      const timerId = window.setTimeout(() => {
        timersRef.current.delete(timerId);
        setSparks((prev) => prev.filter((s) => s.id < minId || s.id > maxId));
      }, 560);
      timersRef.current.add(timerId);
    };

    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      timersRef.current.forEach((id) => window.clearTimeout(id));
      timersRef.current.clear();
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
 * Uses radial-gradient backgrounds instead of box-shadow to stay 100% compositor-friendly.
 */
const MOTES = [
  { left: '8%', top: '18%', size: 18, color: '#FFE589', dur: '7.8s', delay: '0s' },
  { left: '24%', top: '72%', size: 22, color: '#B392FF', dur: '9.4s', delay: '-2.1s' },
  { left: '42%', top: '26%', size: 14, color: '#FFFFFF', dur: '7.0s', delay: '-3.4s' },
  { left: '61%', top: '64%', size: 20, color: '#FFD36B', dur: '8.8s', delay: '-1.5s' },
  { left: '78%', top: '22%', size: 18, color: '#9BE0FF', dur: '10.2s', delay: '-4.2s' },
  { left: '89%', top: '75%', size: 16, color: '#FF9FD0', dur: '8.1s', delay: '-0.8s' },
];

export const AmbientBackdropFx: React.FC = () => (
  <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
    <div className="ambient-aurora absolute left-1/2 top-[12%] h-[380px] w-[560px] -translate-x-1/2 rounded-full opacity-35" />
    {MOTES.map((m, i) => (
      <span
        key={i}
        className="ambient-mote absolute rounded-full"
        style={{
          left: m.left,
          top: m.top,
          width: m.size,
          height: m.size,
          background: `radial-gradient(circle, ${m.color} 0%, ${m.color}55 38%, transparent 72%)`,
          animationDuration: m.dur,
          animationDelay: m.delay,
        }}
      />
    ))}
  </div>
);

/**
 * Transient full-screen win / miss / life-lost impact flash & radial shockwave.
 * Automatically unmounts when finished -> ZERO idle GPU or memory usage.
 */
export type ImpactCueKind = 'win' | 'miss' | 'empty';

export const GameplayImpactFx: React.FC<{
  cue: { kind: ImpactCueKind; seq: number } | null;
  reducedMotion?: boolean;
}> = ({ cue, reducedMotion = false }) => {
  const [visible, setVisible] = useState<{ kind: ImpactCueKind; seq: number } | null>(null);

  useEffect(() => {
    if (!cue || reducedMotion) {
      setVisible(null);
      return;
    }
    setVisible(cue);
    const ms = cue.kind === 'win' ? 1150 : cue.kind === 'empty' ? 920 : 620;
    const id = window.setTimeout(() => setVisible(null), ms);
    return () => window.clearTimeout(id);
  }, [cue, reducedMotion]);

  if (!visible || reducedMotion) return null;

  if (visible.kind === 'win') {
    return (
      <div
        key={`win-${visible.seq}`}
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-[35] overflow-hidden"
      >
        <div className="fx-vignette-win absolute inset-0" />
        <div className="fx-shockwave fx-shockwave-win absolute left-1/2 top-1/2 h-[220px] w-[220px]" />
        <div className="fx-shockwave fx-shockwave-win-2 absolute left-1/2 top-1/2 h-[180px] w-[180px]" />
      </div>
    );
  }

  return (
    <div
      key={`${visible.kind}-${visible.seq}`}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[35] overflow-hidden"
    >
      <div className={visible.kind === 'empty' ? 'fx-vignette-empty absolute inset-0' : 'fx-vignette-miss absolute inset-0'} />
      {visible.kind === 'empty' && (
        <div className="fx-shockwave fx-shockwave-miss absolute left-1/2 top-1/2 h-[200px] w-[200px]" />
      )}
    </div>
  );
};

interface ConfettiPiece {
  x: number;
  y: number;
  rot: number;
  w: number;
  h: number;
  color: string;
  delay: number;
  dur: number;
  round: boolean;
}

// Precomputed deterministic burst pattern: 22 lightweight pieces, zero runtime GC allocations
const CONFETTI_PIECES: ConfettiPiece[] = [
  { x: -165, y: -155, rot: -260, w: 12, h: 7, color: '#FFD93D', delay: 40, dur: 1180, round: false },
  { x: -130, y: -210, rot: 220, w: 9, h: 9, color: '#FF6B9D', delay: 70, dur: 1280, round: true },
  { x: -95, y: -175, rot: -310, w: 14, h: 7, color: '#42F07C', delay: 20, dur: 1240, round: false },
  { x: -60, y: -228, rot: 190, w: 11, h: 6, color: '#FFFFFF', delay: 90, dur: 1320, round: false },
  { x: -24, y: -190, rot: -280, w: 10, h: 10, color: '#58C4FF', delay: 10, dur: 1210, round: true },
  { x: 18, y: -232, rot: 290, w: 13, h: 7, color: '#FFD93D', delay: 50, dur: 1340, round: false },
  { x: 54, y: -182, rot: -240, w: 10, h: 10, color: '#C084FC', delay: 80, dur: 1200, round: true },
  { x: 92, y: -214, rot: 330, w: 14, h: 7, color: '#FF8359', delay: 30, dur: 1290, round: false },
  { x: 132, y: -168, rot: -200, w: 11, h: 7, color: '#42F07C', delay: 65, dur: 1220, round: false },
  { x: 168, y: -148, rot: 270, w: 9, h: 9, color: '#FFE589', delay: 15, dur: 1160, round: true },
  { x: -182, y: -76, rot: 240, w: 13, h: 7, color: '#58C4FF', delay: 100, dur: 1260, round: false },
  { x: 182, y: -82, rot: -250, w: 13, h: 7, color: '#FF6B9D', delay: 95, dur: 1270, round: false },
  { x: -152, y: -12, rot: -180, w: 10, h: 10, color: '#FFE589', delay: 120, dur: 1140, round: true },
  { x: 156, y: -18, rot: 210, w: 12, h: 6, color: '#FFFFFF', delay: 115, dur: 1150, round: false },
  { x: -112, y: -126, rot: 300, w: 11, h: 6, color: '#C084FC', delay: 150, dur: 1320, round: false },
  { x: 116, y: -122, rot: -320, w: 11, h: 6, color: '#FF8359', delay: 140, dur: 1300, round: false },
  { x: -46, y: -140, rot: 260, w: 13, h: 7, color: '#FF6B9D', delay: 160, dur: 1240, round: false },
  { x: 46, y: -142, rot: -275, w: 13, h: 7, color: '#42F07C', delay: 170, dur: 1250, round: false },
  { x: -195, y: -124, rot: 215, w: 10, h: 10, color: '#42F07C', delay: 130, dur: 1360, round: true },
  { x: 196, y: -120, rot: -225, w: 10, h: 10, color: '#FFD93D', delay: 135, dur: 1350, round: true },
  { x: -8, y: -255, rot: 360, w: 14, h: 8, color: '#FFF4C2', delay: 60, dur: 1420, round: false },
  { x: 28, y: -112, rot: -195, w: 9, h: 9, color: '#58C4FF', delay: 180, dur: 1190, round: true },
];

/**
 * Finite celebratory confetti fountain + shockwave ring for the Victory modal.
 * Self-unmounts all burst DOM nodes after 1.75s so ZERO idle animations burn battery.
 */
export const VictoryBurstFx: React.FC<{ reducedMotion?: boolean; stars?: number }> = ({
  reducedMotion = false,
  stars = 3,
}) => {
  const [burstAlive, setBurstAlive] = useState(!reducedMotion);

  useEffect(() => {
    if (reducedMotion) {
      setBurstAlive(false);
      return;
    }
    setBurstAlive(true);
    const id = window.setTimeout(() => setBurstAlive(false), 1850);
    return () => window.clearTimeout(id);
  }, [reducedMotion]);

  if (reducedMotion || !burstAlive) return null;

  const pieceCount = stars >= 3 ? CONFETTI_PIECES.length : stars === 2 ? 16 : 12;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-0 flex items-center justify-center overflow-visible"
    >
      <div className="fx-shockwave fx-shockwave-win absolute h-[210px] w-[210px]" />
      {CONFETTI_PIECES.slice(0, pieceCount).map((p, i) => (
        <span
          key={i}
          className={`fx-confetti-piece absolute ${p.round ? 'rounded-full' : 'rounded-[2px]'}`}
          style={
            {
              width: p.w,
              height: p.h,
              backgroundColor: p.color,
              '--cx': `${p.x}px`,
              '--cy': `${p.y}px`,
              '--cr': `${p.rot}deg`,
              animationDelay: `${p.delay}ms`,
              animationDuration: `${p.dur}ms`,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
};

/**
 * Smooth finite score roll-up (+0 -> +target). Runs once on mount and cleans up
 * immediately upon reaching target -> 0 idle rAF loops.
 */
export const AnimatedScore: React.FC<{ value: number; reducedMotion?: boolean }> = ({
  value,
  reducedMotion = false,
}) => {
  const [shown, setShown] = useState(reducedMotion ? value : 0);

  useEffect(() => {
    if (reducedMotion || value <= 0) {
      setShown(value);
      return;
    }
    let raf = 0;
    const start = performance.now() + 260;
    const dur = 680;
    const tick = (now: number) => {
      if (now < start) {
        raf = requestAnimationFrame(tick);
        return;
      }
      const p = Math.min(1, (now - start) / dur);
      const eased = 1 - Math.pow(1 - p, 3);
      setShown(Math.round(value * eased));
      if (p < 1) {
        raf = requestAnimationFrame(tick);
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, reducedMotion]);

  return <>+{shown}</>;
};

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

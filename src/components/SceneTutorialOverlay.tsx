import React from 'react';
import { ArrowLeft, Play, Pointer } from 'lucide-react';
import type { LocaleCode, PuzzleInstance } from '../core/types';
import type { SceneTutorialSession } from '../core/sceneTutorial';
import { WORLD_BY_ID } from '../core/catalog';
import { t } from '../core/i18n';
import { GameWorldBadge } from './GameIcons';

export function SceneTutorialOverlay({ puzzle, locale, tutorial, message, onStart, onBack }: {
  puzzle: PuzzleInstance; locale: LocaleCode; tutorial: SceneTutorialSession; message: string;
  onStart: () => void; onBack: () => void;
}) {
  const id = locale === 'id-ID';
  const current = tutorial.steps[tutorial.index];
  return (
    <div className="game-tutorial-overlay pointer-events-none fixed inset-0 z-20 flex flex-col justify-between px-3 pt-[max(0.65rem,env(safe-area-inset-top))] pb-[max(0.95rem,env(safe-area-inset-bottom))]">
      <header className="game-hud-bar pointer-events-auto flex w-full max-w-[560px] mx-auto items-center gap-2 rounded-2xl px-2.5 py-2">
        <button type="button" className="game-btn game-btn-blue shrink-0 flex h-10 w-10 items-center justify-center rounded-xl" onClick={onBack} aria-label={t(locale, 'action.back')}><ArrowLeft size={21}/></button>
        <GameWorldBadge mode={puzzle.mode} size={34} />
        <div className="min-w-0 flex-1 leading-tight">
          <div className="game-text-outline-sm text-sm font-bold truncate">{t(locale, WORLD_BY_ID[puzzle.mode].nameKey)}</div>
          <div className="text-xs font-bold text-[#FFE26A]">{id ? 'Latihan 3D' : '3D practice'} · {t(locale, 'stats.level')} {puzzle.levelNumber}</div>
        </div>
      </header>
      <section className="popup-parchment game-tutorial-panel pointer-events-auto" aria-label={id ? 'Tutorial cara bermain' : 'How to play'}>
        <div className="game-tutorial-title"><Pointer size={22} aria-hidden="true"/><strong>{current ? id ? 'Ikuti tangan petunjuk' : 'Follow the pointing hand' : id ? 'Coba dengan bebas!' : 'Explore freely!'}</strong>
          <span className="game-tutorial-count">{Math.min(tutorial.index + 1, tutorial.steps.length)}/{tutorial.steps.length}</span>
        </div>
        <p aria-live="polite">{current?.text ?? (id ? 'Sentuh objek lain atau mulai permainan yang sebenarnya.' : 'Try other objects or start the real puzzle.')}</p>
        {message && <p className="game-tutorial-message popup-well" role="status">{message}</p>}
        <div className="game-tutorial-footer">
          <small>{id ? 'Latihan tidak dinilai dan tidak mengurangi nyawa. Semua pilihan latihan direset.' : 'Practice is ungraded and costs no lives. All practice choices reset.'}</small>
          <button type="button" className="game-btn game-btn-green game-tutorial-start" onClick={onStart}><Play size={16} fill="currentColor"/><span className="game-text-outline-sm">{id ? 'Mulai main' : 'Start playing'}</span></button>
        </div>
      </section>
    </div>
  );
}

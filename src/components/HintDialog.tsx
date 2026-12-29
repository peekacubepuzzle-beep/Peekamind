import React, { useEffect, useMemo, useRef } from 'react';
import { Check, Lightbulb, Lock, Play } from 'lucide-react';
import { ANSWER_ADS_REQUIRED, HINT_TIERS, getUnlockedWalkthrough, type HintProgress, type HintRewardKind } from '../core/puzzleHints';
import { SolutionWalkthrough } from './SolutionWalkthrough';
import { t } from '../core/i18n';
import type { LocaleCode, PuzzleInstance } from '../core/types';

interface HintDialogProps {
  puzzle: PuzzleInstance;
  locale: LocaleCode;
  progress: HintProgress;
  adsSupported: boolean;
  loading: HintRewardKind | null;
  error: boolean;
  onWatch: (kind: HintRewardKind) => void;
  onClose: () => void;
}

export const HintDialog: React.FC<HintDialogProps> = ({ puzzle, locale, progress, adsSupported, loading, error, onWatch, onClose }) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => { if (dialog?.open) dialog.close(); };
  }, []);
  const solution = useMemo(() => getUnlockedWalkthrough(puzzle, locale, progress), [puzzle, locale, progress.answerAds]);
  const unlocked = solution !== null;
  useEffect(() => {
    if (unlocked && dialogRef.current) dialogRef.current.scrollTop = 0;
  }, [unlocked]);
  const busy = loading !== null;
  const disabled = busy || !adsSupported;

  const tiers = (
    <div className="game-hint-tiers">
        {puzzle.hints.map((hint, index) => {
          const revealed = index < progress.hintsUnlocked;
          return (
            <div className={`popup-well game-hint-tier ${revealed ? '' : 'game-hint-tier-locked'}`} key={index}>
              <div className="game-hint-tier-heading">
                <span>{t(locale, `hint.tier${index + 1}`)}</span>
                {revealed ? <Check size={16} aria-hidden="true" /> : <Lock size={16} aria-hidden="true" />}
              </div>
              {revealed ? <p>{hint}</p> : index === progress.hintsUnlocked ? (
                <button type="button" className="game-btn game-btn-gold game-hint-watch" disabled={disabled}
                  onClick={() => onWatch('hint')}>
                  <Play size={18} fill="currentColor" aria-hidden="true" />
                  <span className="game-text-outline-sm">{loading === 'hint' ? t(locale, 'hint.reward_loading') : t(locale, 'hint.unlock_next_ad')}</span>
                </button>
              ) : <p className="game-hint-locked-note">{t(locale, 'hint.unlock_previous')}</p>}
            </div>
          );
        })}
      </div>
  );

  return (
    <dialog ref={dialogRef} className="game-hint-dialog popup-parchment" aria-labelledby="guided-hints-title"
      onCancel={event => { event.preventDefault(); if (!busy) onClose(); }}>
      <div className="puzzle-life-title game-hint-title fx-ribbon-drop">
        <img src="./assets/ui/journey/ribbon_gold.webp" alt="" aria-hidden="true" draggable={false} />
        <h2 className="popup-text-gold" id="guided-hints-title">{t(locale, unlocked ? 'hint.answer_revealed' : 'hint.title')}</h2>
      </div>
      {!unlocked && <>
        <p className="game-hint-note">{t(locale, 'hint.free_note')}</p>
        {tiers}
      </>}
      <section className={`popup-well game-hint-answer ${unlocked ? 'fx-feedback-pop' : ''}`} aria-labelledby={unlocked ? "guided-hints-title" : "guided-answer-title"}>
        {solution ? (
          <SolutionWalkthrough solution={solution} locale={locale} paid />
        ) : <>
          <div className="game-hint-answer-heading">
            <Lightbulb size={20} aria-hidden="true" />
            <h3 id="guided-answer-title">{t(locale, 'hint.answer_title')}</h3>
          </div>
          <p>{t(locale, 'hint.answer_body')}</p>
          <div className="game-hint-ad-progress" aria-label={`${progress.answerAds}/${ANSWER_ADS_REQUIRED}`} role="status">
            {Array.from({ length: ANSWER_ADS_REQUIRED }, (_, index) => (
              <span className={index < progress.answerAds ? 'is-complete' : ''} key={index}>
                {index < progress.answerAds ? <Check size={18} aria-hidden="true" /> : <Play size={17} aria-hidden="true" />}
                {t(locale, 'hint.video')} {index + 1}
              </span>
            ))}
          </div>
          <button type="button" className="game-btn game-btn-purple game-hint-watch" disabled={disabled}
            onClick={() => onWatch('answer')}>
            <Play size={18} fill="currentColor" aria-hidden="true" />
            <span className="game-text-outline-sm">{loading === 'answer' ? t(locale, 'hint.reward_loading') : `${t(locale, 'hint.watch_answer_ad')} ${progress.answerAds + 1}/${ANSWER_ADS_REQUIRED}`}</span>
          </button>
        </>}
        <p className="game-hint-star-note">{t(locale, 'hint.answer_star_limit')}</p>
      </section>
      {unlocked && (
        <details className="game-solution-hint-details">
          <summary className="game-btn game-btn-cream">{t(locale, 'hint.solution_show_hints')}</summary>
          {tiers}
        </details>
      )}
      {(!adsSupported || error) && <p className="puzzle-life-error" role="status">{t(locale, adsSupported ? 'hint.reward_failed' : 'hint.ads_unsupported')}</p>}
      <button type="button" className="game-btn game-btn-green game-hint-close" disabled={busy} onClick={onClose} autoFocus>
        <span className="game-text-outline-sm">{t(locale, 'action.close')}</span>
      </button>
    </dialog>
  );
};

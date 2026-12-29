import React, { useEffect, useRef } from 'react';
import { Brain, Check, ChevronRight, Play } from 'lucide-react';
import { BRAIN_CHALLENGE_LENGTH, type BrainChallengeSnapshot } from '../core/brainChallenge';
import { MAX_PUZZLE_LIVES } from '../core/puzzleLives';
import { t } from '../core/i18n';
import { LocaleCode } from '../core/types';

export const LifeHearts: React.FC<{ lives: number; locale: LocaleCode; large?: boolean }> = ({ lives, locale, large = false }) => {
  const prevLivesRef = useRef(lives);
  const lostIndex = lives < prevLivesRef.current ? lives : -1;
  useEffect(() => {
    prevLivesRef.current = lives;
  }, [lives]);

  return (
    <div className={`puzzle-life-hearts ${large ? 'puzzle-life-hearts-large' : ''}`} role="img" aria-label={`${t(locale, 'life.label')}: ${lives}/${MAX_PUZZLE_LIVES}`}>
      {Array.from({ length: MAX_PUZZLE_LIVES }, (_, index) => {
        const isLostNow = !large && index === lostIndex;
        const cls = index < lives
          ? 'puzzle-life-full'
          : large
            ? 'puzzle-life-empty fx-heart-empty-drop'
            : isLostNow
              ? 'puzzle-life-empty fx-heart-lost'
              : 'puzzle-life-empty';
        return (
          <img
            key={`${index}-${isLostNow ? 'lost' : index < lives ? 'full' : 'empty'}`}
            src="./assets/ui/orb_heart.png?v=3"
            alt=""
            aria-hidden="true"
            draggable={false}
            style={large ? ({ '--heart-i': index } as React.CSSProperties) : undefined}
            className={cls}
          />
        );
      })}
      {!large && <span aria-hidden="true">{lives}/{MAX_PUZZLE_LIVES}</span>}
    </div>
  );
};

const LifeReward: React.FC = () => (
  <span className="puzzle-life-reward"><img src="./assets/ui/orb_heart.png?v=3" alt="" draggable={false} /> +1</span>
);

interface BrainChallengePanelProps {
  locale: LocaleCode;
  challenge: BrainChallengeSnapshot;
  onAnswer: (questionId: string, choiceId: string) => void;
  onNext: (questionId: string) => void;
  onRetry: () => void;
  onBack: () => void;
  companionSupport?: React.ReactNode;
}

export const BrainChallengePanel: React.FC<BrainChallengePanelProps> = ({ locale, challenge, onAnswer, onNext, onRetry, onBack, companionSupport }) => {
  const { phase, completed, question } = challenge;
  const questionNumber = Math.min(BRAIN_CHALLENGE_LENGTH, phase === 'next' ? completed : completed + 1);
  const titleRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => { titleRef.current?.focus(); }, [question.id, phase]);

  return <>
    <div className="puzzle-life-title fx-ribbon-drop">
      <img src="./assets/ui/journey/ribbon_gold.webp" alt="" draggable={false} aria-hidden="true" />
      <h2 className="popup-text-gold brain-challenge-heading" id="no-lives-title" ref={titleRef} tabIndex={-1}>{t(locale, 'life.challenge_title')}</h2>
    </div>
    <div className="brain-challenge-meta">
      <span className="brain-challenge-counter" aria-live="polite">
        {t(locale, 'life.challenge_progress').replace('{current}', String(completed)).replace('{total}', String(BRAIN_CHALLENGE_LENGTH))}
      </span>
      <LifeReward />
    </div>
    <div className="brain-challenge-progress" aria-hidden="true">
      {Array.from({ length: BRAIN_CHALLENGE_LENGTH }, (_, index) =>
        <span key={index} className={`brain-challenge-step ${index < completed ? 'is-complete fx-correct-pop' : index === completed && phase === 'question' ? 'is-current' : ''}`}>
          {index < completed ? <Check size={18} strokeWidth={3} /> : index + 1}
        </span>
      )}
    </div>
    {phase === 'question' ? <div key={`q-${question.id}`} className="fx-feedback-pop space-y-2.5">
      <p className="brain-challenge-rule" id="no-lives-description">{t(locale, 'life.challenge_rule')}</p>
      <div className="popup-well brain-challenge-question">
        <p className="brain-challenge-category">{questionNumber}/{BRAIN_CHALLENGE_LENGTH} · {t(locale, `life.challenge_category_${question.category}`)}</p>
        <p className="brain-challenge-prompt">{question.prompt}</p>
        {question.series && <div className="brain-challenge-series" aria-label={question.series.join(', ')}>
          {question.series.map((value, i) => <span key={i} className={value === '?' ? 'is-missing' : ''}>{value}</span>)}
        </div>}
      </div>
      <div className="brain-challenge-choices">
        {question.choices.map((choice, index) =>
          <button type="button" className={`game-btn brain-challenge-choice ${['game-btn-blue', 'game-btn-green', 'game-btn-gold', 'game-btn-purple'][index % 4]}`}
            key={`${question.id}:${choice.id}`} onClick={() => onAnswer(question.id, choice.id)}>
            <span className="game-text-outline-sm">{choice.label}</span>
          </button>
        )}
      </div>
    </div> : phase === 'next' ? <div key={`n-${question.id}`} className="fx-feedback-pop space-y-2.5">
      <div className="popup-well brain-challenge-result" role="status" id="no-lives-description">
        <span className="brain-challenge-success fx-correct-pop"><Check size={30} strokeWidth={3.5} /></span>
        <h3>{t(locale, 'life.challenge_correct')}</h3>
        <p>{t(locale, 'life.challenge_keep_going')}</p>
      </div>
      {companionSupport}
      <button type="button" className="fx-shimmer-host game-btn game-btn-green puzzle-life-watch w-full" onClick={() => onNext(question.id)}>
        <span className="game-text-outline-sm">{t(locale, 'life.challenge_next')}</span><ChevronRight size={22} />
      </button>
    </div> : <div key={`f-${question.id}`} className="fx-miss-shake space-y-2.5">
      <div className="popup-well brain-challenge-result" role="status" id="no-lives-description">
        <span className="brain-challenge-miss"><Brain size={31} strokeWidth={2.2} /></span>
        <h3>{t(locale, 'life.challenge_failed')}</h3>
        <p>{t(locale, 'life.challenge_failed_body')}</p>
      </div>
      {companionSupport}
      <button type="button" className="game-btn game-btn-purple puzzle-life-watch w-full" onClick={onRetry}>
        <span className="game-text-outline-sm">{t(locale, 'life.challenge_retry')}</span>
      </button>
    </div>}
    <button type="button" className="game-btn game-btn-cream puzzle-life-exit" onClick={onBack}>{t(locale, 'life.challenge_back')}</button>
  </>;
};

interface NoLivesDialogProps {
  locale: LocaleCode;
  loading: boolean;
  error: boolean;
  adsSupported: boolean;
  challenge: BrainChallengeSnapshot | null;
  companionSupport?: React.ReactNode;
  onStartChallenge: () => void;
  onChallengeAnswer: (questionId: string, choiceId: string) => void;
  onChallengeNext: (questionId: string) => void;
  onChallengeBack: () => void;
  onWatchAd: () => void;
  onExit: () => void;
}

export const NoLivesDialog: React.FC<NoLivesDialogProps> = ({
  locale, loading, error, adsSupported, challenge, companionSupport, onStartChallenge, onChallengeAnswer,
  onChallengeNext, onChallengeBack, onWatchAd, onExit,
}) => {
  const dialog = useRef<HTMLDialogElement>(null);
  const challengeButton = useRef<HTMLButtonElement>(null);
  const hadChallenge = useRef(false);
  useEffect(() => {
    const el = dialog.current;
    if (el && !el.open) el.showModal();
    return () => { if (el?.open) el.close(); };
  }, []);
  useEffect(() => {
    if (!challenge && hadChallenge.current) challengeButton.current?.focus();
    hadChallenge.current = Boolean(challenge);
  }, [challenge]);
  return (
    <dialog ref={dialog} className="puzzle-life-dialog popup-parchment" aria-labelledby="no-lives-title" aria-describedby="no-lives-description"
      onCancel={(event) => { event.preventDefault(); if (!loading) (challenge ? onChallengeBack() : onExit()); }}>
      {challenge ? <BrainChallengePanel locale={locale} challenge={challenge} onAnswer={onChallengeAnswer}
        onNext={onChallengeNext} onRetry={onStartChallenge} onBack={onChallengeBack} companionSupport={companionSupport} /> : <>
        <div className="puzzle-life-title fx-ribbon-drop">
          <img src="./assets/ui/journey/ribbon_gold.webp" alt="" draggable={false} aria-hidden="true" />
          <h2 className="popup-text-gold" id="no-lives-title">{t(locale, 'life.empty_title')}</h2>
        </div>
        <LifeHearts lives={0} locale={locale} large />
        <p className="puzzle-life-description fx-chip-pop" style={{ '--chip-delay': '180ms' } as React.CSSProperties} id="no-lives-description">{t(locale, 'life.empty_body')}</p>
        {companionSupport}
        <button type="button" className="game-btn game-btn-green puzzle-life-watch fx-chip-pop" style={{ '--chip-delay': '240ms' } as React.CSSProperties} disabled={loading || !adsSupported} onClick={onWatchAd}>
          <Play aria-hidden="true" size={25} fill="currentColor" />
          <span className="game-text-outline-sm">{loading ? t(locale, 'hint.ad_loading') : t(locale, 'life.watch_ad')}</span>
          {!loading && <LifeReward />}
        </button>
        <button ref={challengeButton} type="button" className="game-btn game-btn-purple puzzle-life-watch" disabled={loading} onClick={onStartChallenge}>
          <Brain aria-hidden="true" size={26} />
          <span className="brain-challenge-button-label">
            <span className="game-text-outline-sm">{t(locale, 'life.challenge_title')}</span>
            <span className="brain-challenge-button-note">{t(locale, 'life.challenge_short')}</span>
          </span>
          <LifeReward />
        </button>
        {(!adsSupported || error) && <p className="puzzle-life-error" role="status">{t(locale, adsSupported ? 'life.ad_failed' : 'life.ad_unsupported')}</p>}
        <button type="button" className="game-btn game-btn-cream puzzle-life-exit" disabled={loading} onClick={onExit} autoFocus>
          {t(locale, 'life.exit')}
        </button>
      </>}
    </dialog>
  );
};

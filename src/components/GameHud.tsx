import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronUp,
  Coins,
  FileText,
  Lightbulb,
  Pause,
  X,
} from 'lucide-react';
import { WORLD_BY_ID } from '../core/catalog';
import { t } from '../core/i18n';
import { evaluateVillageClue } from '../puzzles';
import {
  GameSettings,
  PlayStyle,
  PuzzleInstance,
} from '../core/types';
import { GameWorldBadge } from './GameIcons';
import { LifeHearts } from './PuzzleLives';
import { routeCost, routeReady, routeUnit, sceneInstruction, type SceneAction, type SceneDraft } from '../core/sceneInteraction';
import { HINT_TIERS } from '../core/puzzleHints';

interface GameHudProps {
  puzzle: PuzzleInstance;
  playStyle: PlayStyle;
  settings: GameSettings;
  elapsedSec: number;
  hintsRevealed: number;
  feedback: { kind: 'gentle_miss' | 'info' | 'correct' | 'simulating'; text: string } | null;
  simulating: boolean;
  lives: number;
  inputLocked: boolean;
  sceneDraft?: SceneDraft;
  onSceneAction?: (action: SceneAction) => void;
  villageOrder: string[];
  selectedVillager: string | null;
  coinSum: number;
  coinHistory: number[];
  onBack: () => void;
  onPause: () => void;
  onOpenHints: () => void;
  onSubmitAnswer: (answer: string) => void;
  onSelectVillager: (id: string) => void;
  onPlaceVillagerAtSlot: (slotIndex: number) => void;
  onResetVillage: () => void;
  onAddCoin: (val: number) => void;
  onUndoCoin: () => void;
  onResetCoins: () => void;
}

export const GameHud: React.FC<GameHudProps> = ({
  puzzle,
  playStyle,
  settings,
  elapsedSec,
  hintsRevealed,
  feedback,
  lives,
  inputLocked,
  sceneDraft,
  onSceneAction,
  villageOrder,
  selectedVillager,
  coinSum,
  coinHistory,
  onBack,
  onPause,
  onOpenHints,
  onSubmitAnswer,
  onSelectVillager,
  onPlaceVillagerAtSlot,
  onResetVillage,
  onAddCoin,
  onUndoCoin,
  onResetCoins,
}) => {
  const [dockOpen, setDockOpen] = useState(!sceneDraft);
  const [clueOpen, setClueOpen] = useState(false);
  const world = WORLD_BY_ID[puzzle.mode];
  const locale = settings.locale;
  const mm = String(Math.floor(elapsedSec / 60)).padStart(2, '0');
  const ss = String(elapsedSec % 60).padStart(2, '0');
  const currentChoice = puzzle.mode === 'smart_delivery' ? sceneDraft?.route.join('-') : sceneDraft?.choice;
  const choiceTone = (id: string) => currentChoice !== id ? 'normal'
    : feedback?.kind === 'correct' ? 'correct' : feedback?.kind === 'gentle_miss' ? 'wrong' : 'selected';
  const selectionMessage = Boolean(sceneDraft?.choice && sceneDraft.message.startsWith(locale === 'id-ID' ? 'Pilihan: ' : 'Selected: '));
  const readoutTone = !selectionMessage ? '' : feedback?.kind === 'gentle_miss' ? 'game-scene-wrong'
    : feedback?.kind === 'correct' ? 'game-scene-correct' : 'game-scene-selected';

  useEffect(() => {
    setClueOpen(false);
    setDockOpen(!sceneDraft);
  }, [puzzle.id]);

  const clueMeta = (() => {
    if (puzzle.mode === 'cube_factory' && puzzle.payload.factoryExamples) {
      return {
        label: locale === 'id-ID' ? 'Uji Mesin' : 'Machine Log',
        widthClass: 'w-[186px] sm:w-[218px]',
        maxHClass: 'max-h-[26vh]',
        body: (
          <div className="space-y-0.5 font-mono tabular-nums font-bold text-[#231942]">
            {puzzle.payload.factoryExamples.map((ex, i) => (
              <div key={i} className="flex justify-between gap-3">
                <span>{ex.input} →</span>
                <span className="text-[#166BC2]">{ex.output}</span>
              </div>
            ))}
            <div className="border-t-2 border-[#231942]/15 pt-1 flex justify-between gap-3 text-[#C8381E]">
              <span>{puzzle.payload.factoryTestInput} →</span>
              <span>?</span>
            </div>
          </div>
        ),
      };
    }
    if (
      puzzle.mode === 'balance_master' &&
      puzzle.payload.knownEquations &&
      puzzle.payload.knownEquations.length > 0
    ) {
      return {
        label: locale === 'id-ID' ? 'Persamaan' : 'Equations',
        widthClass: 'max-w-[210px] sm:max-w-[240px]',
        maxHClass: 'max-h-[26vh]',
        body: (
          <div className="space-y-0.5 font-mono font-bold tabular-nums text-[#231942]">
            {puzzle.payload.knownEquations.map((eq, i) => (
              <div key={i}>{eq}</div>
            ))}
          </div>
        ),
      };
    }
    if (puzzle.mode === 'little_detective' && puzzle.payload.detectiveEvidence) {
      return {
        label: puzzle.payload.detectiveCaseTitle || (locale === 'id-ID' ? 'Bukti Kasus' : 'Case Clues'),
        widthClass: 'max-w-[248px] sm:max-w-[288px]',
        maxHClass: 'max-h-[28vh]',
        body: (
          <div className="space-y-1">
            {puzzle.payload.detectiveEvidence.map((ev) => (
              <div key={ev.id} className="leading-snug font-semibold text-[#231942]">
                <span className="font-extrabold" style={{ color: ev.color }}>
                  {ev.speaker}:
                </span>{' '}
                “{ev.statement}”
              </div>
            ))}
          </div>
        ),
      };
    }
    if (puzzle.mode === 'logic_village' && puzzle.payload.clues) {
      return {
        label: locale === 'id-ID' ? 'Aturan Desa' : 'Village Clues',
        widthClass: 'max-w-[242px] sm:max-w-[278px]',
        maxHClass: 'max-h-[28vh]',
        body: (
          <div className="space-y-1">
            {puzzle.payload.clues.map((c) => {
              const ok =
                villageOrder.length === (puzzle.payload.villagers?.length ?? 0) &&
                evaluateVillageClue(c, villageOrder);
              return (
                <div
                  key={c.id}
                  className={`flex items-start gap-1.5 leading-snug font-bold ${
                    ok ? 'text-[#169B4D]' : 'text-[#231942]'
                  }`}
                >
                  {ok ? (
                    <Check className="h-3.5 w-3.5 shrink-0 text-[#169B4D] stroke-[3] mt-0.5" />
                  ) : (
                    <X className="h-3.5 w-3.5 shrink-0 text-[#9A8BB8] mt-0.5" />
                  )}
                  <span>{c.text}</span>
                </div>
              );
            })}
          </div>
        ),
      };
    }
    if (puzzle.mode === 'smart_delivery' && puzzle.payload.routeEdges) {
      return {
        label: locale === 'id-ID' ? 'Peta Jarak' : 'Road Costs',
        widthClass: 'w-[192px] sm:w-[224px]',
        maxHClass: 'max-h-[26vh]',
        body: (
          <div className="grid grid-cols-2 gap-x-2.5 gap-y-0.5 font-mono font-bold tabular-nums text-[#231942]">
            {puzzle.payload.routeEdges.map((e, i) => (
              <div key={i} className="whitespace-nowrap">
                {e.from}-{e.to}: {puzzle.payload.costMetric === 'minutes' ? e.minutes : e.distance}
              </div>
            ))}
          </div>
        ),
      };
    }
    return null;
  })();

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between overflow-hidden px-3 pt-[max(0.65rem,env(safe-area-inset-top))] pb-[max(0.95rem,env(safe-area-inset-bottom))] sm:px-4 sm:py-4">
      {/* TOP PERIMETER GAME HUD BAR — clean 2-row layout on mobile, 1-row split on desktop */}
      <div className="fx-slide-down w-full max-w-[960px] mx-auto flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        {/* Left/Primary bar: Back + World Badge + Title/Level + (Pause on mobile) */}
        <div
          className={`pointer-events-auto flex w-full sm:w-auto items-center gap-2 rounded-2xl game-hud-bar px-2.5 pt-2 pb-2.5 ${
            settings.leftHandedHud ? 'flex-row-reverse' : 'flex-row'
          }`}
        >
          <button
            onClick={onBack}
            aria-label={t(locale, 'action.back')}
            className="game-btn game-btn-blue shrink-0 flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-xl !border-[2.5px]"
            style={{ boxShadow: '0 3px 0 #104999, inset 0 -2px 0 rgba(0,0,0,0.16)' }}
          >
            <ArrowLeft className="h-4.5 w-4.5 sm:h-5 sm:w-5 stroke-[2.8]" />
          </button>

          <div className="shrink-0 flex items-center justify-center">
            <GameWorldBadge mode={puzzle.mode} size={34} />
          </div>

          <div className="min-w-0 flex-1 leading-tight pr-1">
            <div className="game-text-outline-sm text-[15px] sm:text-base font-bold truncate">
              {t(locale, world.nameKey)}
            </div>
            <div className="text-xs sm:text-[11px] font-bold text-[#FFE26A] tabular-nums truncate">
              {playStyle === 'daily' ? t(locale, 'hub.daily_puzzle') : `${t(locale, 'stats.level')} ${puzzle.levelNumber}`} · {t(locale, `difficulty.${puzzle.difficulty}`)}
              {settings.showTimer && playStyle !== 'zen' ? ` · ${mm}:${ss}` : ''}
            </div>
          </div>

          {/* Pause is always in the primary navigation bar. */}
          <button
            onClick={onPause}
            aria-label={t(locale, 'action.pause')}
            className="game-btn game-btn-coral shrink-0 flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-xl !border-[2.5px]"
            style={{ boxShadow: '0 3px 0 #8F220E, inset 0 -2px 0 rgba(0,0,0,0.16)' }}
          >
            <Pause className="h-4 w-4 fill-white" />
          </button>
        </div>

        {/* Only essential gameplay controls remain on this compact row. */}
        <div className={`pointer-events-auto flex w-full sm:w-auto items-center justify-between gap-2 rounded-2xl game-hud-bar px-2.5 py-1.5 flex-nowrap ${settings.leftHandedHud ? 'flex-row-reverse' : ''}`}>
          <LifeHearts lives={lives} locale={locale} />
          <button
            disabled={inputLocked}
            onClick={onOpenHints}
            aria-label={t(locale, 'action.hint')}
            className="game-btn game-btn-gold shrink-0 flex h-9 sm:h-10 items-center gap-1.5 rounded-xl px-3 text-xs font-bold whitespace-nowrap !border-[2.5px]"
            style={{ boxShadow: '0 3px 0 #9E5600, inset 0 -2px 0 rgba(0,0,0,0.15)' }}
          >
            <Lightbulb className="h-4 w-4" />
            <span className="game-text-outline-sm">{t(locale, 'action.hint')}</span>
            {hintsRevealed > 0 && (
              <span className="game-text-outline-sm tabular-nums opacity-95">{hintsRevealed}/{HINT_TIERS}</span>
            )}
          </button>
        </div>
      </div>

      {/* UNOBSTRUCTED 3D CENTER — collapsible clue card that folds into a tiny pill */}
      <div className="my-2 flex flex-1 min-h-0 flex-col items-end justify-start gap-2 pointer-events-none w-full max-w-[960px] mx-auto overflow-hidden px-1 pt-0.5 pb-2">
        {lives > 0 && clueMeta &&
          (clueOpen ? (
            <div
              key="clue-open"
              className={`fx-feedback-pop pointer-events-auto game-clue-card flex flex-col overflow-hidden ${clueMeta.widthClass} ${clueMeta.maxHClass} text-xs`}
            >
              <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[#231942]/12 bg-[#F3E2BF]/80 px-3 py-1.5">
                <span className="font-display font-bold text-[#231942] truncate">
                  {clueMeta.label}
                </span>
                <button
                  type="button"
                  onClick={() => setClueOpen(false)}
                  aria-label={t(locale, 'hud.hide_clues')}
                  title={t(locale, 'action.hide_dock')}
                  className="flex h-12 w-12 shrink-0 cursor-pointer items-center justify-center rounded-lg border-2 border-[#231942] bg-[#FFF9EC] text-[#231942] transition-transform hover:bg-[#FFE4B5] active:scale-90"
                >
                  <X className="h-3.5 w-3.5 stroke-[3]" />
                </button>
              </div>
              <div className="peek-scroll flex-1 overflow-y-auto px-3 py-2">
                {clueMeta.body}
              </div>
            </div>
          ) : (
            <button
              key="clue-pill"
              type="button"
              onClick={() => setClueOpen(true)}
              aria-label={t(locale, 'hud.show_clues')}
              className="fx-feedback-pop pointer-events-auto game-btn game-btn-cream inline-flex min-h-12 cursor-pointer items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold !border-[2.5px]"
            >
              <FileText className="h-3.5 w-3.5 shrink-0 text-[#5A4A82]" />
              <span className="max-w-[140px] truncate text-[#231942]">{clueMeta.label}</span>
              <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[#5A4A82]" />
            </button>
          ))}
      </div>

      {/* CHUNKY COLLAPSIBLE BOTTOM ACTION DOCK — generous safe margins so shadow never clips */}
      <div className="fx-slide-up flex flex-col items-center w-full max-w-[920px] mx-auto shrink-0 mb-1" inert={lives === 0}>
        <button
          onClick={() => setDockOpen((v) => !v)}
          className="pointer-events-auto mb-0.5 inline-flex min-h-12 items-center gap-1 rounded-t-xl game-hud-bar !border-b-0 px-4 py-1 text-xs font-bold text-white"
          style={{ boxShadow: 'none' }}
        >
          {dockOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
          <span className="game-text-outline-sm">{sceneDraft
            ? dockOpen ? (locale === 'id-ID' ? 'Mode 3D' : '3D mode') : (locale === 'id-ID' ? 'Pilihan 2D' : '2D controls')
            : dockOpen ? t(locale, 'action.hide_dock') : t(locale, 'action.show_dock')}</span>
        </button>

        {!dockOpen && sceneDraft && (
          <div className="game-modal game-scene-compact-dock pointer-events-auto w-full">
            <p className="font-display font-bold text-[#231942] leading-snug">{puzzle.prompt}</p>
            <p className="game-scene-instruction">{sceneInstruction(puzzle, locale)}</p>
            {feedback && <p className={`popup-well game-scene-readout ${feedback.kind === 'gentle_miss' ? 'game-scene-wrong' : feedback.kind === 'correct' ? 'game-scene-correct' : ''}`} role="status">{feedback.text}</p>}
            {!inputLocked && sceneDraft.message && <p className={`popup-well game-scene-readout ${readoutTone}`} role="status">{sceneDraft.message}</p>}
            {puzzle.mode === 'happy_market' && <p className="game-chip game-scene-draft-value">{coinSum} {locale === 'id-ID' ? 'koin' : 'coins'}</p>}
            {puzzle.mode === 'smart_delivery' && <p className="game-chip game-scene-draft-value">{sceneDraft.route.join(' → ')} · {routeCost(puzzle, sceneDraft.route) ?? 0} {routeUnit(puzzle, locale)}</p>}
          </div>
        )}
        {dockOpen && (
          <div className="fx-feedback-pop pointer-events-auto w-full game-modal px-3.5 py-3 sm:px-5 sm:py-3.5">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 mb-2.5">
              <p className="font-display text-[15px] sm:text-base font-bold text-[#231942] leading-snug">
                {puzzle.prompt}
              </p>
              {feedback && (
                <span
                  key={`${feedback.kind}-${feedback.text}`}
                  role="status"
                  className={`${
                    feedback.kind === 'gentle_miss'
                      ? 'fx-miss-shake text-[#C8381E]'
                      : feedback.kind === 'correct'
                        ? 'fx-correct-pop text-[#169B4D]'
                        : feedback.kind === 'simulating'
                          ? 'fx-feedback-pop text-[#166BC2] animate-pulse'
                          : 'fx-feedback-pop text-[#5A4A82]'
                  } text-[11.5px] sm:text-xs font-extrabold shrink-0`}
                >
                  {feedback.text}
                </span>
              )}
            </div>

            {sceneDraft && onSceneAction && (
              <div className="game-scene-tools">
                <p className="game-scene-instruction">{sceneInstruction(puzzle, locale)}</p>
                {sceneDraft.message && !inputLocked && <p className={`popup-well game-scene-readout ${readoutTone}`} role="status">{sceneDraft.message}</p>}
                {puzzle.mode === 'smart_delivery' && (
                  <div className="game-scene-action-row">
                    <span className="game-chip game-scene-draft-value">{sceneDraft.route.join(' → ')} · {routeCost(puzzle, sceneDraft.route) ?? 0} {routeUnit(puzzle, locale)}</span>
                    <button className="game-btn game-btn-cream" disabled={inputLocked} onClick={() => onSceneAction({ type: 'reset_route' })}>{t(locale, 'action.reset')}</button>
                    <button className="game-puzzle-check" disabled={inputLocked || !routeReady(puzzle, sceneDraft)} onClick={() => onSceneAction({ type: 'submit_route' })}><Check aria-hidden="true" size={14} />{t(locale, 'action.submit')}</button>
                  </div>
                )}
                {sceneDraft.choice && puzzle.mode !== 'smart_delivery' && (
                  <div className="game-scene-action-row">
                    <span className="game-chip game-scene-draft-value">{puzzle.choices.find(c => c.id === sceneDraft.choice)?.label}</span>
                    <button className="game-puzzle-check" disabled={inputLocked} onClick={() => onSceneAction({ type: 'commit_choice' })}><Check aria-hidden="true" size={14} />{t(locale, 'action.submit')}</button>
                  </div>
                )}
                {puzzle.mode === 'shape_mystery' && (
                  <div className="game-scene-action-row">
                    {puzzle.payload.shapeTask === 'count_cubes' && <span className="game-chip game-scene-draft-value">{locale === 'id-ID' ? 'Ditandai' : 'Marked'}: {sceneDraft.markedBlocks.length}</span>}
                    <button className="game-btn game-btn-cream" disabled={inputLocked} onClick={() => onSceneAction({ type: 'shape_turn' })}>{locale === 'id-ID' ? 'Putar 90°' : 'Turn 90°'}</button>
                    {puzzle.payload.shapeTask === 'symmetry' && <button className="game-btn game-btn-cream" aria-pressed={sceneDraft.shapePlane} disabled={inputLocked} onClick={() => onSceneAction({ type: 'shape_plane' })}>{locale === 'id-ID' ? 'Bidang cermin' : 'Mirror plane'}</button>}
                  </div>
                )}
              </div>
            )}

            {puzzle.interaction === 'village_assign' && puzzle.payload.villagers ? (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                  <span className="text-[11px] font-extrabold text-[#5A4A82] mr-0.5">
                    {locale === 'id-ID' ? '1. PILIH:' : '1. PICK:'}
                  </span>
                  {puzzle.payload.villagers.map((v) => {
                    const active = selectedVillager === v.id;
                    return (
                      <button
                        key={v.id}
                        type="button"
                        disabled={inputLocked}
                        onClick={() => onSelectVillager(v.id)}
                        aria-pressed={active}
                        data-choice-tone={active ? 'selected' : 'normal'}
                        className="game-puzzle-option flex min-h-12 items-center gap-1 rounded-xl px-3 text-sm font-bold"
                      >
                        <span className="game-puzzle-character-dot" style={{ backgroundColor: v.color }} aria-hidden="true" />
                        <span className="font-display">{v.shapeBadge} {v.name}</span>
                        {active && <span className="game-puzzle-state-icon" aria-hidden="true"><Check size={15} strokeWidth={3} /></span>}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    disabled={inputLocked}
                    onClick={onResetVillage}
                    className="game-btn game-btn-cream ml-auto min-h-12 rounded-xl px-2.5 text-xs font-extrabold !border-[2.5px] disabled:opacity-50"
                    style={{ boxShadow: '0 3px 0 #B58C45' }}
                  >
                    {t(locale, 'action.reset')}
                  </button>
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                  {(puzzle.payload.slots ?? []).map((slotLabel, idx) => {
                    const assignedId = villageOrder[idx];
                    const v = puzzle.payload.villagers?.find((x) => x.id === assignedId);
                    return (
                      <button
                        key={slotLabel}
                        type="button"
                        disabled={inputLocked}
                        onClick={() => onPlaceVillagerAtSlot(idx)}
                        data-choice-tone="normal"
                        className="game-puzzle-option flex min-h-12 flex-col items-center justify-center rounded-xl px-2 py-1 text-sm font-bold"
                      >
                        <span className="opacity-80 text-[10px] font-extrabold">{slotLabel}</span>
                        <span className="text-xs sm:text-sm font-display inline-flex items-center gap-1">
                          {v && <span className="game-puzzle-character-dot" style={{ backgroundColor: v.color }} aria-hidden="true" />}
                          {v ? `${v.shapeBadge} ${v.name}` : '—'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : puzzle.interaction === 'coin_sum' ? (
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                  {(puzzle.payload.coinDenoms ?? [5, 10, 20, 50]).map((val) => (
                    <button
                      key={val}
                      type="button"
                      disabled={inputLocked}
                      onClick={() => onAddCoin(val)}
                      className="game-puzzle-coin flex min-h-12 items-center gap-1 rounded-xl px-3 text-sm font-bold disabled:opacity-55"
                    >
                      <Coins className="h-3.5 w-3.5" />
                      <span className="tabular-nums">+{val}</span>
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={onUndoCoin}
                    disabled={inputLocked || coinHistory.length === 0}
                    className="game-btn game-btn-cream min-h-12 rounded-xl px-2.5 text-xs font-extrabold disabled:opacity-45 !border-[2.5px]"
                    style={{ boxShadow: '0 3px 0 #B58C45' }}
                  >
                    {t(locale, 'action.undo')}
                  </button>
                  <button
                    type="button"
                    disabled={inputLocked}
                    onClick={onResetCoins}
                    className="game-btn game-btn-cream min-h-12 rounded-xl px-2.5 text-xs font-extrabold disabled:opacity-45 !border-[2.5px]"
                    style={{ boxShadow: '0 3px 0 #B58C45' }}
                  >
                    {t(locale, 'action.reset')}
                  </button>
                </div>
                <div className="flex items-center justify-between sm:justify-end gap-2.5">
                  <div className="game-chip px-3 py-1.5 font-mono text-base sm:text-lg font-bold tabular-nums text-[#FFE26A]">
                    {coinSum} {locale === 'id-ID' ? 'koin' : 'coins'}
                  </div>
                  <button
                    disabled={inputLocked}
                    onClick={() => onSubmitAnswer(String(coinSum))}
                    className="game-puzzle-check min-h-[44px] rounded-xl px-5 text-sm font-bold"
                  >
                    <Check aria-hidden="true" size={16} /><span>{t(locale, 'action.submit')}</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-2.5">
                {puzzle.choices.map((ch, idx) => {
                  const tone = choiceTone(ch.id);
                  return (
                    <button
                      key={ch.id}
                      disabled={inputLocked}
                      onClick={() => onSubmitAnswer(ch.id)}
                      aria-pressed={currentChoice === ch.id}
                      data-choice-tone={tone}
                      className="game-puzzle-option flex min-h-[58px] w-full flex-col items-center justify-center rounded-2xl px-3 py-2 text-center"
                    >
                      {tone !== 'normal' && <span className="game-puzzle-state-icon" aria-hidden="true">{tone === 'wrong' ? <X size={15} strokeWidth={3} /> : <Check size={15} strokeWidth={3} />}</span>}
                      <span className="font-display text-sm font-bold leading-tight break-words w-full">
                        {puzzle.mode === 'little_detective' && sceneDraft ? `${String.fromCharCode(65 + idx)}. ` : ''}{ch.label}
                      </span>
                      {ch.sublabel && (
                        <span className="text-xs font-bold opacity-80 tabular-nums mt-0.5">
                          {ch.sublabel}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

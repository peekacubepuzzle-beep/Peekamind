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
  RotateCcw,
  Star,
  Volume2,
  VolumeX,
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

interface GameHudProps {
  puzzle: PuzzleInstance;
  playStyle: PlayStyle;
  settings: GameSettings;
  elapsedSec: number;
  hintsRevealed: number;
  feedback: { kind: 'gentle_miss' | 'info' | 'correct' | 'simulating'; text: string } | null;
  simulating: boolean;
  villageOrder: string[];
  selectedVillager: string | null;
  coinSum: number;
  coinHistory: number[];
  isFavorite: boolean;
  onBack: () => void;
  onPause: () => void;
  onToggleMute: () => void;
  onResetCamera: () => void;
  onOpenHints: () => void;
  onToggleFavorite: () => void;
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
  simulating,
  villageOrder,
  selectedVillager,
  coinSum,
  coinHistory,
  isFavorite,
  onBack,
  onPause,
  onToggleMute,
  onResetCamera,
  onOpenHints,
  onToggleFavorite,
  onSubmitAnswer,
  onSelectVillager,
  onPlaceVillagerAtSlot,
  onResetVillage,
  onAddCoin,
  onUndoCoin,
  onResetCoins,
}) => {
  const [dockOpen, setDockOpen] = useState(true);
  const [clueOpen, setClueOpen] = useState(true);
  const world = WORLD_BY_ID[puzzle.mode];
  const locale = settings.locale;
  const mm = String(Math.floor(elapsedSec / 60)).padStart(2, '0');
  const ss = String(elapsedSec % 60).padStart(2, '0');

  useEffect(() => {
    setClueOpen(true);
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
            <div className="game-text-outline-sm text-[13.5px] sm:text-base font-bold truncate">
              {t(locale, world.nameKey)}
            </div>
            <div className="text-[10.5px] sm:text-[11px] font-bold text-[#FFE26A] tabular-nums truncate">
              {playStyle === 'daily' ? t(locale, 'hub.daily_puzzle') : `Lv ${puzzle.levelNumber}`} · {puzzle.difficulty}
              {settings.showTimer && playStyle !== 'zen' ? ` · ${mm}:${ss}` : ''}
            </div>
          </div>

          {/* Mobile Pause lives cleanly on Row 1 so nothing ever overflows right */}
          <button
            onClick={onPause}
            aria-label={t(locale, 'action.pause')}
            className="game-btn game-btn-coral sm:hidden shrink-0 flex h-9 w-9 items-center justify-center rounded-xl !border-[2.5px]"
            style={{ boxShadow: '0 3px 0 #8F220E, inset 0 -2px 0 rgba(0,0,0,0.16)' }}
          >
            <Pause className="h-4 w-4 fill-white" />
          </button>
        </div>

        {/* Right/Secondary bar: Star, Reset Camera, Hint, Mute, (Pause on desktop) */}
        <div
          className={`pointer-events-auto flex items-center gap-1.5 sm:gap-2 rounded-2xl game-hud-bar px-2 pt-1.5 pb-2 ${
            settings.leftHandedHud ? 'self-start' : 'self-end'
          } sm:self-auto`}
        >
          <button
            onClick={onToggleFavorite}
            aria-label="Favorite level"
            className={`game-btn shrink-0 flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-xl !border-[2.5px] ${
              isFavorite ? 'game-btn-gold' : 'game-btn-cream'
            }`}
            style={{
              boxShadow: isFavorite
                ? '0 3px 0 #9E5600, inset 0 -2px 0 rgba(0,0,0,0.15)'
                : '0 3px 0 #B58C45, inset 0 -2px 0 rgba(0,0,0,0.08)',
            }}
          >
            <Star className={`h-4 w-4 ${isFavorite ? 'fill-white' : ''}`} />
          </button>
          <button
            onClick={onResetCamera}
            aria-label="Reset camera"
            className="game-btn game-btn-cream shrink-0 flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-xl !border-[2.5px]"
            style={{ boxShadow: '0 3px 0 #B58C45, inset 0 -2px 0 rgba(0,0,0,0.08)' }}
          >
            <RotateCcw className="h-4 w-4" />
          </button>
          <button
            onClick={onOpenHints}
            aria-label={t(locale, 'action.hint')}
            className="game-btn game-btn-gold shrink-0 flex h-9 sm:h-10 items-center gap-1.5 rounded-xl px-3 text-xs font-bold whitespace-nowrap !border-[2.5px]"
            style={{ boxShadow: '0 3px 0 #9E5600, inset 0 -2px 0 rgba(0,0,0,0.15)' }}
          >
            <Lightbulb className="h-4 w-4" />
            <span className="game-text-outline-sm">{t(locale, 'action.hint')}</span>
            {hintsRevealed > 0 && (
              <span className="game-text-outline-sm tabular-nums opacity-95">{hintsRevealed}/4</span>
            )}
          </button>
          <button
            onClick={onToggleMute}
            aria-label="Toggle audio"
            className="game-btn game-btn-cream shrink-0 flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-xl !border-[2.5px]"
            style={{ boxShadow: '0 3px 0 #B58C45, inset 0 -2px 0 rgba(0,0,0,0.08)' }}
          >
            {settings.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
          <button
            onClick={onPause}
            aria-label={t(locale, 'action.pause')}
            className="game-btn game-btn-coral hidden sm:flex shrink-0 h-10 w-10 items-center justify-center rounded-xl !border-[2.5px]"
            style={{ boxShadow: '0 3px 0 #8F220E, inset 0 -2px 0 rgba(0,0,0,0.16)' }}
          >
            <Pause className="h-4 w-4 fill-white" />
          </button>
        </div>
      </div>

      {/* UNOBSTRUCTED 3D CENTER — collapsible clue card that folds into a tiny pill */}
      <div className="my-2 flex flex-1 min-h-0 flex-col items-end justify-start gap-2 pointer-events-none w-full max-w-[960px] mx-auto overflow-hidden px-1 pt-0.5 pb-2">
        {clueMeta &&
          (clueOpen ? (
            <div
              key="clue-open"
              className={`fx-feedback-pop pointer-events-auto game-clue-card flex flex-col overflow-hidden ${clueMeta.widthClass} ${clueMeta.maxHClass} text-[11px] sm:text-xs`}
            >
              <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[#231942]/12 bg-[#F3E2BF]/80 px-3 py-1.5">
                <span className="font-display font-bold text-[#231942] truncate">
                  {clueMeta.label}
                </span>
                <button
                  type="button"
                  onClick={() => setClueOpen(false)}
                  aria-label={locale === 'id-ID' ? 'Sembunyikan keterangan' : 'Hide clues'}
                  title={locale === 'id-ID' ? 'Sembunyikan' : 'Hide'}
                  className="flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-lg border-2 border-[#231942] bg-[#FFF9EC] text-[#231942] transition-transform hover:bg-[#FFE4B5] active:scale-90"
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
              aria-label={locale === 'id-ID' ? 'Tampilkan keterangan' : 'Show clues'}
              className="fx-feedback-pop pointer-events-auto game-btn game-btn-cream inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3 py-1.5 text-[11px] sm:text-xs font-bold !border-[2.5px]"
            >
              <FileText className="h-3.5 w-3.5 shrink-0 text-[#5A4A82]" />
              <span className="max-w-[140px] truncate text-[#231942]">{clueMeta.label}</span>
              <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[#5A4A82]" />
            </button>
          ))}
      </div>

      {/* CHUNKY COLLAPSIBLE BOTTOM ACTION DOCK — generous safe margins so shadow never clips */}
      <div className="fx-slide-up flex flex-col items-center w-full max-w-[920px] mx-auto shrink-0 mb-1">
        <button
          onClick={() => setDockOpen((v) => !v)}
          className="pointer-events-auto mb-0.5 inline-flex items-center gap-1 rounded-t-xl game-hud-bar !border-b-0 px-4 py-1 text-[11px] sm:text-xs font-bold text-white"
          style={{ boxShadow: 'none' }}
        >
          {dockOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
          <span className="game-text-outline-sm">{dockOpen ? t(locale, 'action.hide_dock') : t(locale, 'action.show_dock')}</span>
        </button>

        {dockOpen && (
          <div className="fx-feedback-pop pointer-events-auto w-full game-modal px-3.5 py-3 sm:px-5 sm:py-3.5">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 mb-2.5">
              <p className="font-display text-[13.5px] sm:text-base font-bold text-[#231942] leading-snug">
                {puzzle.prompt}
              </p>
              {feedback && (
                <span
                  key={feedback.text}
                  role="status"
                  className={`fx-feedback-pop text-[11.5px] sm:text-xs font-extrabold shrink-0 ${
                    feedback.kind === 'correct'
                      ? 'text-[#169B4D]'
                      : feedback.kind === 'gentle_miss'
                        ? 'text-[#C8381E]'
                        : feedback.kind === 'simulating'
                          ? 'text-[#166BC2] animate-pulse'
                          : 'text-[#5A4A82]'
                  }`}
                >
                  {feedback.text}
                </span>
              )}
            </div>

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
                        disabled={simulating}
                        onClick={() => onSelectVillager(v.id)}
                        className={`game-btn flex min-h-[40px] items-center gap-1 rounded-xl px-3 text-xs sm:text-sm font-bold !border-[2.5px] disabled:opacity-60 ${
                          active ? 'ring-3 ring-[#FFC72C]' : ''
                        }`}
                        style={{
                          backgroundColor: v.color,
                          boxShadow: '0 3px 0 #231942',
                          color: '#FFFFFF',
                        }}
                      >
                        <span className="game-text-outline-sm">{v.shapeBadge} {v.name}</span>
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    disabled={simulating}
                    onClick={onResetVillage}
                    className="game-btn game-btn-cream ml-auto min-h-[38px] rounded-xl px-2.5 text-[11px] font-extrabold !border-[2.5px] disabled:opacity-50"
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
                        disabled={simulating}
                        onClick={() => onPlaceVillagerAtSlot(idx)}
                        className="game-btn flex min-h-[46px] flex-col items-center justify-center rounded-xl px-2 py-1 text-xs font-bold !border-[2.5px] disabled:opacity-60"
                        style={
                          v
                            ? { backgroundColor: v.color, boxShadow: '0 3px 0 #231942', color: '#FFF' }
                            : { backgroundColor: '#FFFDF6', boxShadow: '0 3px 0 #B58C45', color: '#231942' }
                        }
                      >
                        <span className="opacity-80 text-[10px] font-extrabold">{slotLabel}</span>
                        <span className={`text-xs sm:text-sm ${v ? 'game-text-outline-sm' : ''}`}>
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
                      disabled={simulating}
                      onClick={() => onAddCoin(val)}
                      className="game-btn game-btn-gold flex min-h-[42px] items-center gap-1 rounded-xl px-3 text-xs sm:text-sm font-bold !border-[2.5px] disabled:opacity-55"
                      style={{ boxShadow: '0 3px 0 #9E5600' }}
                    >
                      <Coins className="h-3.5 w-3.5" />
                      <span className="game-text-outline-sm tabular-nums">+{val}</span>
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={onUndoCoin}
                    disabled={simulating || coinHistory.length === 0}
                    className="game-btn game-btn-cream min-h-[42px] rounded-xl px-2.5 text-[11px] font-extrabold disabled:opacity-45 !border-[2.5px]"
                    style={{ boxShadow: '0 3px 0 #B58C45' }}
                  >
                    {t(locale, 'action.undo')}
                  </button>
                  <button
                    type="button"
                    disabled={simulating}
                    onClick={onResetCoins}
                    className="game-btn game-btn-cream min-h-[42px] rounded-xl px-2.5 text-[11px] font-extrabold disabled:opacity-45 !border-[2.5px]"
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
                    disabled={simulating}
                    onClick={() => onSubmitAnswer(String(coinSum))}
                    className="game-btn game-btn-green min-h-[44px] rounded-xl px-5 text-sm font-bold !border-[2.5px] disabled:opacity-60"
                    style={{ boxShadow: '0 3px 0 #0F6A31' }}
                  >
                    <span className="game-text-outline-sm">{t(locale, 'action.submit')}</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-2.5">
                {puzzle.choices.map((ch, idx) => {
                  const btnStyles = ['game-btn-blue', 'game-btn-green', 'game-btn-gold', 'game-btn-purple'];
                  const shadowHex = ['#104999', '#0F6A31', '#9E5600', '#46179C'];
                  return (
                    <button
                      key={ch.id}
                      disabled={simulating}
                      onClick={() => onSubmitAnswer(ch.id)}
                      className={`game-btn ${btnStyles[idx % 4]} flex min-h-[54px] sm:min-h-[58px] w-full flex-col items-center justify-center rounded-2xl px-2.5 py-2 text-center !border-[2.5px] disabled:opacity-65 disabled:cursor-wait`}
                      style={{
                        boxShadow: `0 4px 0 ${shadowHex[idx % 4]}, inset 0 -2px 0 rgba(0,0,0,0.16)`,
                      }}
                    >
                      <span className="game-text-outline-sm text-[12px] sm:text-sm font-bold leading-tight break-words w-full">
                        {ch.label}
                      </span>
                      {ch.sublabel && (
                        <span className="text-[11px] font-extrabold text-white/95 drop-shadow-[0_1px_0_#231942] tabular-nums mt-0.5">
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

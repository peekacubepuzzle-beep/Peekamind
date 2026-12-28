import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Play, Sparkles } from 'lucide-react';
import { audioManager } from './core/audioManager';
import {
  FEATURE_FLAGS,
  GENTLE_RETRY_PHRASES_EN,
  GENTLE_RETRY_PHRASES_ID,
  POSITIVE_WIN_PHRASES_EN,
  POSITIVE_WIN_PHRASES_ID,
  WORLD_BY_ID,
} from './core/catalog';
import { getLocaleDir, t } from './core/i18n';
import {
  clearLocalSave,
  loadSave,
  persistSave,
  recordLevelCompletion,
} from './core/saveManager';
import {
  calculateStarsAndScore,
  evaluateAnswer,
  generateDailyPuzzle,
  generateMixedChallenge,
  generatePuzzle,
  getAdaptiveLevelRecommendation,
} from './puzzles';
import {
  AttemptSimulation,
  CompanionId,
  CosmeticId,
  ExpressionType,
  GameSettings,
  PlayStyle,
  PuzzleInstance,
  PuzzleModeId,
  SaveDataV1,
  ScreenRoute,
} from './core/types';
import { GameHud } from './components/GameHud';
import { MenuScreens } from './components/MenuScreens';
import { PeekamindLogo } from './components/PeekamindLogo';
import { PeekamindStage } from './scene/PeekamindStage';

export default function App() {
  const [save, setSave] = useState<SaveDataV1>(() => loadSave());
  const [route, setRoute] = useState<ScreenRoute>('title');
  const [selectedWorld, setSelectedWorld] = useState<PuzzleModeId>('number_tower');
  const [activePuzzle, setActivePuzzle] = useState<PuzzleInstance | null>(null);
  const [playStyle, setPlayStyle] = useState<PlayStyle>('adventure');
  const [isDailyRun, setIsDailyRun] = useState(false);
  const [mixedQueue, setMixedQueue] = useState<PuzzleInstance[]>([]);

  const [paused, setPaused] = useState(false);
  const [hintsOpen, setHintsOpen] = useState(false);
  const [hintsRevealed, setHintsRevealed] = useState(0);
  const [attempts, setAttempts] = useState(0);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [solved, setSolved] = useState(false);
  const [simulating, setSimulating] = useState(false);
  const [feedback, setFeedback] = useState<{
    kind: 'gentle_miss' | 'info' | 'correct' | 'simulating';
    text: string;
  } | null>(null);
  const [resultModal, setResultModal] = useState<{
    phrase: string;
    stars: number;
    score: number;
    newAchievements: string[];
    isNewBest: boolean;
  } | null>(null);

  // Interactive per-mode draft state
  const [villageOrder, setVillageOrder] = useState<string[]>([]);
  const [selectedVillager, setSelectedVillager] = useState<string | null>(null);
  const [coinSum, setCoinSum] = useState(0);
  const [coinHistory, setCoinHistory] = useState<number[]>([]);

  // 3D Stage signals
  const [reactionSignal, setReactionSignal] = useState<{ expr: ExpressionType; seq: number } | null>(null);
  const [attemptSim, setAttemptSim] = useState<AttemptSimulation | null>(null);
  const [confettiSignal, setConfettiSignal] = useState(0);
  const [cameraResetSignal, setCameraResetSignal] = useState(0);
  const seqRef = useRef(0);
  const simSeqRef = useRef(0);
  const simTimersRef = useRef<number[]>([]);

  // Optional onboarding step
  const [onboardStep, setOnboardStep] = useState(0);

  // Optional AI Deep-Reasoning Coach state
  const [coachLoading, setCoachLoading] = useState(false);
  const [coachText, setCoachText] = useState<string | null>(null);
  const [coachError, setCoachError] = useState<string | null>(null);

  const locale = save.settings.locale;

  const clearSimTimers = useCallback(() => {
    for (const id of simTimersRef.current) window.clearTimeout(id);
    simTimersRef.current = [];
  }, []);

  useEffect(() => () => clearSimTimers(), [clearSimTimers]);

  const triggerReaction = useCallback((expr: ExpressionType) => {
    seqRef.current += 1;
    setReactionSignal({ expr, seq: seqRef.current });
  }, []);

  // Sync audio & accessibility classes on <html>
  useEffect(() => {
    audioManager.applySettings(save.settings);
    const root = document.documentElement;
    root.classList.toggle('high-contrast', save.settings.highContrast);
    root.classList.toggle('large-text', save.settings.largeText);
    root.classList.toggle('reduced-motion', save.settings.reducedMotion);
    root.dir = getLocaleDir(save.settings.locale);
    root.lang = save.settings.locale;
  }, [save.settings]);

  // Gameplay timer (gentle, optional)
  useEffect(() => {
    if (route !== 'playing' || paused || solved) return;
    const id = window.setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [route, paused, solved]);

  const exitToRoute = useCallback(
    (target: ScreenRoute) => {
      clearSimTimers();
      setSimulating(false);
      setAttemptSim(null);
      setPaused(false);
      setHintsOpen(false);
      setResultModal(null);
      audioManager.playClick();
      setRoute(target);
    },
    [clearSimTimers],
  );

  // Keyboard shortcuts: Enter/Space to start on Title, Esc to close modals or pause during play
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (hintsOpen) {
          audioManager.playClick();
          setHintsOpen(false);
        } else if (resultModal && route === 'playing') {
          exitToRoute('hub');
        } else if (route === 'playing') {
          audioManager.playClick();
          setPaused((p) => !p);
        }
      } else if ((e.key === 'Enter' || e.key === ' ') && route === 'title') {
        e.preventDefault();
        audioManager.unlock();
        audioManager.playTransition();
        setRoute(save.onboardingDone ? 'hub' : 'onboarding');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [route, hintsOpen, resultModal, save.onboardingDone, exitToRoute]);

  const loadPuzzleInstance = useCallback(
    (puzzle: PuzzleInstance, style: PlayStyle, dailyFlag = false) => {
      clearSimTimers();
      setActivePuzzle(puzzle);
      setPlayStyle(style);
      setIsDailyRun(dailyFlag);
      setSelectedWorld(puzzle.mode);
      setPaused(false);
      setHintsOpen(false);
      setHintsRevealed(0);
      setAttempts(0);
      setElapsedSec(0);
      setSolved(false);
      setSimulating(false);
      setAttemptSim(null);
      setFeedback(null);
      setResultModal(null);
      setCoachText(null);
      setCoachError(null);
      setCoinSum(0);
      setCoinHistory([]);
      const vLen = puzzle.payload.villagers?.length ?? 0;
      setVillageOrder(vLen ? Array(vLen).fill('') : []);
      setSelectedVillager(puzzle.payload.villagers?.[0]?.id ?? null);
      setRoute('playing');
      audioManager.setWorldAmbience(WORLD_BY_ID[puzzle.mode].ambientNote);
      triggerReaction('curious');
    },
    [clearSimTimers, triggerReaction],
  );

  const handleStartLevel = useCallback(
    (mode: PuzzleModeId, levelNumber: number, style: PlayStyle, dailyFlag = false) => {
      audioManager.unlock();
      audioManager.playTransition();
      const p = dailyFlag
        ? generateDailyPuzzle(save.settings.locale)
        : generatePuzzle(mode, levelNumber, save.settings.locale);
      setMixedQueue([]);
      loadPuzzleInstance(p, style, dailyFlag);
    },
    [loadPuzzleInstance, save.settings.locale],
  );

  const handleQuickPlay = useCallback(() => {
    audioManager.unlock();
    const recLvl = getAdaptiveLevelRecommendation(save, selectedWorld);
    handleStartLevel(selectedWorld, recLvl, 'quick');
  }, [handleStartLevel, save, selectedWorld]);

  const handleStartMixed = useCallback(() => {
    audioManager.unlock();
    const queue = generateMixedChallenge(save.settings.locale);
    setMixedQueue(queue.slice(1));
    loadPuzzleInstance(queue[0], 'mixed', false);
  }, [loadPuzzleInstance, save.settings.locale]);

  const handleSubmitAnswer = useCallback(
    (rawAnswer: string) => {
      if (!activePuzzle || solved || simulating) return;
      audioManager.unlock();
      clearSimTimers();

      const nextAttempts = attempts + 1;
      setAttempts(nextAttempts);

      const res = evaluateAnswer(activePuzzle, rawAnswer, locale);
      const isId = locale === 'id-ID';
      const choice = activePuzzle.choices.find((c) => c.id === rawAnswer);
      const displayLabel = choice?.label ?? rawAnswer;
      const reduced = save.settings.reducedMotion;

      // Immediately launch the 3D physical simulation (wrong OR correct!) before showing result
      simSeqRef.current += 1;
      setSimulating(true);
      audioManager.playPlaceCube();
      setAttemptSim({
        seq: simSeqRef.current,
        answer: rawAnswer,
        label: choice?.value !== undefined ? String(choice.value) : displayLabel,
        correct: res.correct,
      });

      const startMsg = (() => {
        if (activePuzzle.mode === 'balance_master') {
          return isId
            ? `Menaruh ${displayLabel} di timbangan...`
            : `Placing ${displayLabel} on the scale...`;
        }
        if (activePuzzle.mode === 'smart_delivery') {
          return isId
            ? `Truk melewati rute pilihanmu...`
            : `Van driving along your chosen route...`;
        }
        if (activePuzzle.mode === 'cube_factory') {
          return isId ? `Mesin memproses angka...` : `Machine processing cube...`;
        }
        if (activePuzzle.mode === 'puzzle_train') {
          return isId ? `Memasang muatan ke gerbong...` : `Loading cargo onto the train...`;
        }
        if (activePuzzle.mode === 'number_tower') {
          return isId ? `Mencoba tinggi menara ${displayLabel}...` : `Testing tower height ${displayLabel}...`;
        }
        return isId ? `Melihat hasilnya...` : `Watching the result...`;
      })();
      setFeedback({ kind: 'simulating', text: startMsg });

      const buildPhysicalMessage = (isCorrect: boolean): string => {
        if (activePuzzle.mode === 'balance_master') {
          const val = Number(rawAnswer);
          const leftTotal = (activePuzzle.payload.leftItems ?? []).reduce(
            (s, it) => s + (it.hidden ? val : it.weight),
            0,
          );
          const rightTotal = (activePuzzle.payload.rightItems ?? []).reduce(
            (s, it) => s + (it.hidden ? val : it.weight),
            0,
          );
          if (isCorrect) {
            return isId
              ? `Seimbang sempurna! Kedua sisi ${leftTotal} kg!`
              : `Balanced perfectly! Both sides equal ${leftTotal} kg!`;
          }
          const hiddenOnLeft = (activePuzzle.payload.leftItems ?? []).some((it) => it.hidden);
          const myTotal = hiddenOnLeft ? leftTotal : rightTotal;
          const otherTotal = hiddenOnLeft ? rightTotal : leftTotal;
          const mySideId = hiddenOnLeft ? 'piring kiri' : 'piring kanan';
          const mySideEn = hiddenOnLeft ? 'left pan' : 'right pan';
          if (myTotal < otherTotal) {
            return isId
              ? `${displayLabel} terlalu ringan (${myTotal} vs ${otherTotal} kg) — ${mySideId} masih naik!`
              : `${displayLabel} is too light (${myTotal} vs ${otherTotal} kg) — ${mySideEn} stays up!`;
          }
          return isId
            ? `${displayLabel} terlalu berat (${myTotal} vs ${otherTotal} kg) — ${mySideId} turun!`
            : `${displayLabel} is too heavy (${myTotal} vs ${otherTotal} kg) — ${mySideEn} drops down!`;
        }
        if (activePuzzle.mode === 'number_tower' && !isCorrect) {
          const g = Number(rawAnswer);
          const ans = Number(activePuzzle.correctAnswer);
          if (Number.isFinite(g) && Number.isFinite(ans)) {
            return g < ans
              ? isId
                ? `${displayLabel} terlalu pendek — cek pola kenaikannya!`
                : `${displayLabel} is too short — check the step pattern!`
              : isId
                ? `${displayLabel} terlalu tinggi — cek pola kenaikannya!`
                : `${displayLabel} is too tall — check the step pattern!`;
          }
        }
        if (activePuzzle.mode === 'smart_delivery') {
          if (isCorrect) {
            return isId ? `Sampai! Rute tercepat & terhemat!` : `Arrived! Optimal shortest route!`;
          }
          return isId
            ? `Rute itu ${choice?.sublabel ?? ''} — ada jalur yang lebih dekat!`
            : `That route takes ${choice?.sublabel ?? ''} — try a shorter path!`;
        }
        if (isCorrect) return res.message;
        const pool = isId ? GENTLE_RETRY_PHRASES_ID : GENTLE_RETRY_PHRASES_EN;
        return pool[nextAttempts % pool.length];
      };

      const missDelay = reduced
        ? 280
        : activePuzzle.mode === 'smart_delivery'
          ? 1250
          : activePuzzle.mode === 'cube_factory'
            ? 1050
            : 950;

      if (!res.correct) {
        triggerReaction('curious');
        const tId = window.setTimeout(() => {
          audioManager.playGentleMiss();
          triggerReaction('gentle_miss');
          setFeedback({ kind: 'gentle_miss', text: buildPhysicalMessage(false) });
          setSimulating(false);
        }, missDelay);
        simTimersRef.current.push(tId);
        return;
      }

      // Solved! Stop timer immediately, let the 3D world play its win simulation first!
      setSolved(true);
      const { score, stars } = calculateStarsAndScore(
        activePuzzle,
        nextAttempts,
        hintsRevealed,
        elapsedSec,
        save.settings.showTimer && playStyle !== 'zen',
      );
      const saved = recordLevelCompletion(save, {
        puzzleId: activePuzzle.id,
        mode: activePuzzle.mode,
        levelNumber: activePuzzle.levelNumber,
        difficulty: activePuzzle.difficulty,
        score,
        stars,
        timeSec: elapsedSec,
        hintsUsed: hintsRevealed,
        attempts: nextAttempts,
        playStyle,
        isDaily: isDailyRun,
      });
      setSave(saved.next);

      const settleMs = reduced
        ? 220
        : activePuzzle.mode === 'smart_delivery'
          ? 1100
          : activePuzzle.mode === 'cube_factory'
            ? 850
            : activePuzzle.mode === 'puzzle_train'
              ? 700
              : 650;
      const modalDelayMs = reduced
        ? 600
        : activePuzzle.mode === 'smart_delivery'
          ? 2150
          : activePuzzle.mode === 'puzzle_train'
            ? 2000
            : activePuzzle.mode === 'balance_master'
              ? 1850
              : 1650;

      const tCelebrate = window.setTimeout(() => {
        audioManager.playSuccess();
        triggerReaction('celebrate');
        setConfettiSignal((n) => n + 1);
        setFeedback({ kind: 'correct', text: buildPhysicalMessage(true) });
        if (saved.newAchievements.length > 0) {
          const tAch = window.setTimeout(() => audioManager.playAchievement(), 450);
          simTimersRef.current.push(tAch);
        }
      }, settleMs);

      const tModal = window.setTimeout(() => {
        const winPool = isId ? POSITIVE_WIN_PHRASES_ID : POSITIVE_WIN_PHRASES_EN;
        setSimulating(false);
        setResultModal({
          phrase: winPool[(activePuzzle.levelNumber + nextAttempts) % winPool.length],
          stars,
          score,
          newAchievements: saved.newAchievements,
          isNewBest: saved.isNewBest,
        });
      }, modalDelayMs);

      simTimersRef.current.push(tCelebrate, tModal);
    },
    [
      activePuzzle,
      attempts,
      clearSimTimers,
      elapsedSec,
      hintsRevealed,
      isDailyRun,
      locale,
      playStyle,
      save,
      simulating,
      solved,
      triggerReaction,
    ],
  );

  // Auto-check Logic Village whenever all slots are filled
  const handlePlaceVillagerAtSlot = useCallback(
    (slotIndex: number) => {
      if (!activePuzzle || !selectedVillager || solved || simulating) return;
      audioManager.playPlaceCube();
      setVillageOrder((prev) => {
        const next = [...prev];
        // Remove villager if already placed elsewhere
        const existingIdx = next.indexOf(selectedVillager);
        if (existingIdx !== -1) next[existingIdx] = '';
        next[slotIndex] = selectedVillager;
        if (next.every(Boolean)) {
          const tId = window.setTimeout(() => handleSubmitAnswer(next.join(',')), 120);
          simTimersRef.current.push(tId);
        }
        return next;
      });
    },
    [activePuzzle, handleSubmitAnswer, selectedVillager, simulating, solved],
  );

  const handleUpdateSettings = (patch: Partial<GameSettings>) => {
    setSave((prev) => {
      const next: SaveDataV1 = {
        ...prev,
        settings: { ...prev.settings, ...patch },
      };
      persistSave(next);
      return next;
    });
  };

  const handleSelectCompanion = (id: CompanionId) => {
    audioManager.playChirp();
    setSave((prev) => {
      const next = { ...prev, selectedCompanion: id };
      persistSave(next);
      return next;
    });
  };

  const handleSelectCosmetic = (id: CosmeticId) => {
    audioManager.playClick();
    setSave((prev) => {
      const next = { ...prev, selectedCosmetic: id };
      persistSave(next);
      return next;
    });
  };

  const handleToggleFavorite = () => {
    if (!activePuzzle) return;
    audioManager.playClick();
    setSave((prev) => {
      const exists = prev.favorites.includes(activePuzzle.id);
      const favorites = exists
        ? prev.favorites.filter((f) => f !== activePuzzle.id)
        : [...prev.favorites, activePuzzle.id];
      const next = { ...prev, favorites };
      persistSave(next);
      return next;
    });
  };

  const handleAskDeepCoach = async () => {
    if (!activePuzzle || coachLoading) return;
    setCoachLoading(true);
    setCoachError(null);
    try {
      const res = await fetch('/api/coach', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: activePuzzle.mode,
          title: activePuzzle.title,
          prompt: activePuzzle.prompt,
          explanation: activePuzzle.explanation,
          locale,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setCoachError(data.error || 'Coach unavailable right now.');
      } else {
        setCoachText(data.coachText);
      }
    } catch {
      setCoachError(
        locale === 'id-ID'
          ? 'Tidak terhubung ke server Coach. Semua penjelasan bawaan tetap tersedia offline!'
          : 'Could not reach Deep Coach right now. Built-in visual explanations work fully offline!',
      );
    } finally {
      setCoachLoading(false);
    }
  };

  const handleNextLevel = () => {
    if (mixedQueue.length > 0) {
      const [head, ...rest] = mixedQueue;
      setMixedQueue(rest);
      loadPuzzleInstance(head, 'mixed', false);
      return;
    }
    if (!activePuzzle) return;
    const nextStyle: PlayStyle = playStyle === 'daily' ? 'adventure' : playStyle;
    const nextNum = activePuzzle.levelNumber + 1;
    handleStartLevel(activePuzzle.mode, nextNum, nextStyle, false);
  };

  return (
    <div className="relative h-[100dvh] w-full overflow-hidden">
      {/* Live Full-Viewport 3D Three.js Miniature World */}
      <PeekamindStage
        mode={route === 'playing' ? 'puzzle' : 'title'}
        puzzle={activePuzzle}
        solved={solved}
        selectedCompanion={save.selectedCompanion}
        selectedCosmetic={save.selectedCosmetic}
        reducedMotion={save.settings.reducedMotion}
        colorblindPatterns={save.settings.colorblindPatterns}
        graphicsQuality={save.settings.graphicsQuality}
        reactionSignal={reactionSignal}
        confettiSignal={confettiSignal}
        cameraResetSignal={cameraResetSignal}
        attemptSim={attemptSim}
      />

      {/* TITLE SCREEN OVERLAY */}
      {route === 'title' && (
        <div className="pointer-events-none fixed inset-0 z-20 flex flex-col items-center justify-between px-4 py-8 sm:py-10">
          <div className="flex flex-col items-center text-center">
            <PeekamindLogo />
            <p className="mt-2 game-text-outline-sm text-base sm:text-lg font-bold tracking-wide">
              {t(locale, 'app.tagline')}
            </p>
          </div>

          <div className="pointer-events-auto flex flex-col items-center gap-3">
            <button
              onClick={() => {
                audioManager.unlock();
                audioManager.playTransition();
                audioManager.setWorldAmbience(261.63);
                setRoute(save.onboardingDone ? 'hub' : 'onboarding');
              }}
              className="game-btn game-btn-green flex min-h-[64px] items-center gap-3 rounded-3xl px-12 text-2xl font-bold"
            >
              <Play className="h-7 w-7 fill-white stroke-[#231942]" />
              <span className="game-text-outline-lg">
                {t(locale, save.onboardingDone ? 'action.play' : 'action.start').toUpperCase()}
              </span>
            </button>
            <p className="rounded-full bg-[#231942]/65 px-4 py-1 text-xs font-bold text-white">
              {t(locale, 'app.controls_hint')}
            </p>
          </div>
        </div>
      )}

      {/* INTERACTIVE ONBOARDING (3 calm steps) */}
      {route === 'onboarding' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#1A1238]/65 p-3 sm:p-4">
          <div className="relative w-full max-w-[min(448px,calc(100vw-24px))] popup-parchment px-4 sm:px-6 pt-5 pb-6 text-center space-y-4">
            <div className="relative -mt-12 flex justify-center select-none">
              <div className="relative flex w-full max-w-[300px] items-center justify-center">
                <img
                  src="./assets/ui/ribbon_mint_modal.png?v=3"
                  alt=""
                  aria-hidden="true"
                  draggable={false}
                  className="w-full h-auto max-h-[82px] object-contain drop-shadow-[0_6px_10px_rgba(16,10,38,0.45)]"
                />
                <span className="popup-text-gold absolute inset-0 flex items-center justify-center -translate-y-[10%] text-lg sm:text-xl font-bold tabular-nums">
                  {locale === 'id-ID' ? 'PANDUAN' : 'WELCOME'} · {onboardStep + 1}/3
                </span>
              </div>
            </div>
            <div className="popup-well p-4 space-y-2">
              <img
                src="./assets/ui/piko_jump.png?v=3"
                alt="Piko"
                draggable={false}
                className="mx-auto h-20 w-20 object-contain drop-shadow-[0_4px_6px_rgba(35,25,66,0.28)]"
              />
              <h2 className="font-display text-2xl font-bold text-[#231942]">
                {t(locale, `onboard.step${onboardStep + 1}.title`)}
              </h2>
              <p className="text-sm font-semibold text-[#5A4A82] leading-relaxed">
                {t(locale, `onboard.step${onboardStep + 1}.body`)}
              </p>
            </div>
            <div className="flex items-center justify-center gap-3 pt-1">
              <button
                onClick={() => {
                  audioManager.playClick();
                  const next = { ...save, onboardingDone: true };
                  setSave(next);
                  persistSave(next);
                  setRoute('hub');
                }}
                className="btn-bevel-gold rounded-2xl px-5 py-2.5 text-sm font-bold"
              >
                <span className="game-text-outline-sm">{t(locale, 'action.skip')}</span>
              </button>
              <button
                onClick={() => {
                  audioManager.playClick();
                  if (onboardStep < 2) {
                    setOnboardStep((s) => s + 1);
                  } else {
                    const next = { ...save, onboardingDone: true };
                    setSave(next);
                    persistSave(next);
                    setRoute('hub');
                  }
                }}
                className="btn-bevel-green flex-1 rounded-2xl px-7 py-2.5 text-sm font-bold"
              >
                <span className="game-text-outline text-base">
                  {onboardStep < 2 ? t(locale, 'action.continue') : t(locale, 'action.play')}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* HUB & ALL MENU SCREENS */}
      {route !== 'title' && route !== 'onboarding' && route !== 'playing' && (
        <MenuScreens
          route={route}
          save={save}
          selectedWorld={selectedWorld}
          onNavigate={(r) => {
            audioManager.playClick();
            if (r === 'onboarding') setOnboardStep(0);
            setRoute(r);
          }}
          onSelectWorld={(m) => setSelectedWorld(m)}
          onStartLevel={handleStartLevel}
          onStartMixed={handleStartMixed}
          onQuickPlay={handleQuickPlay}
          onSelectCompanion={handleSelectCompanion}
          onSelectCosmetic={handleSelectCosmetic}
          onUpdateSettings={handleUpdateSettings}
          onUpdatePlayerName={(playerName) => {
            setSave((prev) => {
              const next = { ...prev, playerName };
              persistSave(next);
              return next;
            });
          }}
          onResetSave={() => {
            clearSimTimers();
            const fresh = clearLocalSave();
            setSave(fresh);
            setActivePuzzle(null);
            setMixedQueue([]);
            setPaused(false);
            setHintsOpen(false);
            setResultModal(null);
            setSimulating(false);
            setAttemptSim(null);
            setOnboardStep(0);
            audioManager.playClick();
            setRoute('title');
          }}
        />
      )}

      {/* ACTIVE GAMEPLAY HUD */}
      {route === 'playing' && activePuzzle && (
        <GameHud
          puzzle={activePuzzle}
          playStyle={playStyle}
          settings={save.settings}
          elapsedSec={elapsedSec}
          hintsRevealed={hintsRevealed}
          feedback={feedback}
          simulating={simulating}
          villageOrder={villageOrder}
          selectedVillager={selectedVillager}
          coinSum={coinSum}
          coinHistory={coinHistory}
          isFavorite={save.favorites.includes(activePuzzle.id)}
          onBack={() => exitToRoute('levels')}
          onPause={() => {
            audioManager.playClick();
            setPaused(true);
          }}
          onToggleMute={() => handleUpdateSettings({ muted: !save.settings.muted })}
          onResetCamera={() => setCameraResetSignal((n) => n + 1)}
          onOpenHints={() => {
            audioManager.playHint();
            setHintsOpen(true);
            setHintsRevealed((h) => Math.max(1, h));
          }}
          onToggleFavorite={handleToggleFavorite}
          onSubmitAnswer={handleSubmitAnswer}
          onSelectVillager={(id) => {
            audioManager.playClick();
            setSelectedVillager(id);
          }}
          onPlaceVillagerAtSlot={handlePlaceVillagerAtSlot}
          onResetVillage={() => {
            clearSimTimers();
            audioManager.playClick();
            setVillageOrder(Array(activePuzzle.payload.villagers?.length ?? 0).fill(''));
          }}
          onAddCoin={(val) => {
            audioManager.playCoin();
            setCoinSum((s) => s + val);
            setCoinHistory((h) => [...h, val]);
          }}
          onUndoCoin={() => {
            audioManager.playClick();
            setCoinHistory((h) => {
              if (h.length === 0) return h;
              const last = h[h.length - 1];
              setCoinSum((s) => Math.max(0, s - last));
              return h.slice(0, -1);
            });
          }}
          onResetCoins={() => {
            audioManager.playClick();
            setCoinSum(0);
            setCoinHistory([]);
          }}
        />
      )}

      {/* 4-TIER FREE HINT DRAWER */}
      {hintsOpen && activePuzzle && route === 'playing' && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#1A1238]/65 p-3 sm:p-4">
          <div className="relative w-full max-w-[min(448px,calc(100vw-24px))] popup-parchment px-4 sm:px-5 pt-5 pb-5 space-y-3.5">
            <div className="relative -mt-12 flex items-center justify-center select-none">
              <div className="relative flex w-full max-w-[300px] items-center justify-center pointer-events-none">
                <img
                  src="./assets/ui/ribbon_gold_modal.png?v=3"
                  alt=""
                  aria-hidden="true"
                  draggable={false}
                  className="w-full h-auto max-h-[84px] object-contain drop-shadow-[0_6px_10px_rgba(16,10,38,0.45)]"
                />
                <span className="popup-text-gold absolute inset-0 flex items-center justify-center -translate-y-[10%] text-xl font-bold uppercase tracking-wider">
                  {t(locale, 'hint.title')}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  audioManager.playClick();
                  setHintsOpen(false);
                }}
                aria-label="Close"
                className="absolute right-0 sm:-right-2 -top-1 z-20 cursor-pointer transition-transform hover:scale-105 active:scale-95"
              >
                <img
                  src="./assets/ui/btn_close_red.png?v=3"
                  alt=""
                  aria-hidden="true"
                  draggable={false}
                  className="h-10 w-10 sm:h-11 sm:w-11 object-contain drop-shadow-[0_4px_6px_rgba(16,10,38,0.5)]"
                />
              </button>
            </div>
            <p className="text-xs font-extrabold text-[#6A578D] text-center">{t(locale, 'hint.free_note')}</p>
            <div className="space-y-2">
              {activePuzzle.hints.slice(0, hintsRevealed).map((hint, i) => (
                <div key={i} className="popup-well p-3 text-sm font-semibold text-[#231942]">
                  <div className="text-xs font-extrabold text-[#C47400] mb-0.5">
                    {t(locale, `hint.tier${i + 1}`)}
                  </div>
                  {hint}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-[1.4fr_1fr] gap-3 pt-1">
              <button
                disabled={hintsRevealed >= 4}
                onClick={() => {
                  audioManager.playHint();
                  setHintsRevealed((h) => Math.min(4, h + 1));
                }}
                className="btn-bevel-gold min-h-[50px] px-4 py-2 text-sm font-bold disabled:opacity-55"
              >
                <span className="game-text-outline-sm text-base">
                  {hintsRevealed >= 4 ? t(locale, 'hint.all_shown') : t(locale, 'hint.next_tier')}
                </span>
              </button>
              <button
                onClick={() => setHintsOpen(false)}
                className="btn-bevel-green min-h-[50px] px-4 py-2 text-sm font-bold"
              >
                <span className="game-text-outline-sm text-base">{t(locale, 'action.close')}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PAUSE MODAL */}
      {paused && route === 'playing' && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#1A1238]/65 p-3 sm:p-4">
          <div className="relative w-full max-w-[min(320px,calc(100vw-24px))] popup-parchment px-4 sm:px-5 pt-5 pb-6 text-center space-y-3">
            <div className="relative -mt-12 mb-1 flex justify-center select-none">
              <div className="relative flex w-full max-w-[260px] items-center justify-center">
                <img
                  src="./assets/ui/ribbon_gold_modal.png?v=3"
                  alt=""
                  aria-hidden="true"
                  draggable={false}
                  className="w-full h-auto max-h-[80px] object-contain drop-shadow-[0_6px_10px_rgba(16,10,38,0.45)]"
                />
                <span className="popup-text-gold absolute inset-0 flex items-center justify-center -translate-y-[10%] text-xl font-bold uppercase tracking-wider">
                  {t(locale, 'action.pause')}
                </span>
              </div>
            </div>
            <button
              onClick={() => setPaused(false)}
              className="btn-bevel-green w-full min-h-[52px] font-bold"
            >
              <span className="game-text-outline text-lg">{t(locale, 'action.resume')}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (!activePuzzle) return;
                audioManager.playTransition();
                loadPuzzleInstance(activePuzzle, playStyle, isDailyRun);
              }}
              className="btn-bevel-gold w-full min-h-[50px] font-bold"
            >
              <span className="game-text-outline text-base">{t(locale, 'action.replay')}</span>
            </button>
            <button
              type="button"
              onClick={() => exitToRoute('hub')}
              className="game-btn game-btn-cream w-full min-h-[48px] rounded-2xl font-extrabold"
            >
              {t(locale, 'action.home')}
            </button>
          </div>
        </div>
      )}

      {/* VICTORY! RESULT MODAL MATCHING APPROVED MOCKUP */}
      {resultModal && activePuzzle && route === 'playing' && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#1A1238]/72 p-3 sm:p-4">
          <div className="relative w-full max-w-[min(390px,calc(100vw-24px))]">
            {/* Playful jumping Piko cube peeking at bottom-right (desktop/tablet) */}
            <img
              src="./assets/ui/piko_jump.png?v=3"
              alt="Piko celebrating"
              draggable={false}
              className="animate-piko-bob pointer-events-none hidden sm:block absolute -right-24 -bottom-6 z-30 h-36 w-36 select-none object-contain drop-shadow-[0_8px_14px_rgba(12,7,30,0.6)]"
            />

            <div className="relative flex max-h-[86dvh] flex-col popup-parchment px-4 sm:px-5 pb-4 sm:pb-5 pt-2 text-center">
              {/* 3 Arched Gleaming Golden Stars ABOVE the ribbon (unclipped!) */}
              <div className="relative -mt-14 sm:-mt-16 shrink-0 flex items-end justify-center gap-1 select-none pointer-events-none">
                <img
                  src="./assets/ui/star_gold.png?v=3"
                  alt=""
                  aria-hidden="true"
                  draggable={false}
                  className={`h-14 w-14 sm:h-16 sm:w-16 -rotate-[14deg] translate-y-3 object-contain drop-shadow-[0_4px_10px_rgba(255,204,40,0.75)] ${
                    resultModal.stars >= 1 ? '' : 'grayscale opacity-45'
                  }`}
                />
                <img
                  src="./assets/ui/star_gold.png?v=3"
                  alt=""
                  aria-hidden="true"
                  draggable={false}
                  className={`h-20 w-20 sm:h-24 sm:w-24 -mb-1 z-10 object-contain drop-shadow-[0_6px_14px_rgba(255,212,64,0.9)] ${
                    resultModal.stars >= 2 ? '' : 'grayscale opacity-45'
                  }`}
                />
                <img
                  src="./assets/ui/star_gold.png?v=3"
                  alt=""
                  aria-hidden="true"
                  draggable={false}
                  className={`h-14 w-14 sm:h-16 sm:w-16 rotate-[14deg] translate-y-3 object-contain drop-shadow-[0_4px_10px_rgba(255,204,40,0.75)] ${
                    resultModal.stars >= 3 ? '' : 'grayscale opacity-45'
                  }`}
                />
              </div>

              {/* Arched Golden Ribbon Banner + Red Circular Close X (unclipped!) */}
              <div className="relative -mt-2 shrink-0 flex items-center justify-center select-none">
                <div className="relative flex w-full max-w-[330px] items-center justify-center pointer-events-none">
                  <img
                    src="./assets/ui/ribbon_gold_modal.png?v=3"
                    alt=""
                    aria-hidden="true"
                    draggable={false}
                    className="w-full h-auto max-h-[86px] object-contain drop-shadow-[0_6px_10px_rgba(16,10,38,0.45)]"
                  />
                  <h2 className="popup-text-gold absolute inset-0 flex items-center justify-center -translate-y-[10%] text-[24px] sm:text-[28px] font-bold tracking-wider uppercase">
                    {locale === 'id-ID' ? 'BERHASIL!' : 'VICTORY!'}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => exitToRoute('hub')}
                  aria-label="Close"
                  className="absolute right-0 sm:-right-2 -top-1 z-20 cursor-pointer transition-transform hover:scale-105 active:scale-95"
                >
                  <img
                    src="./assets/ui/btn_close_red.png?v=3"
                    alt=""
                    aria-hidden="true"
                    draggable={false}
                    className="h-10 w-10 sm:h-12 sm:w-12 object-contain drop-shadow-[0_4px_6px_rgba(16,10,38,0.5)]"
                  />
                </button>
              </div>

              {/* Scrollable middle section so small phones still fit cleanly */}
              <div className="peek-scroll flex-1 overflow-y-auto px-1.5 pt-1.5 pb-4">
                {/* Hero Golden Trophy with Confetti */}
                <div className="relative flex items-center justify-center">
                  <img
                    src="./assets/ui/victory_trophy.png?v=3"
                    alt=""
                    aria-hidden="true"
                    draggable={false}
                    className="h-28 sm:h-32 w-auto select-none object-contain drop-shadow-[0_6px_12px_rgba(168,108,0,0.3)]"
                  />
                </div>

              {/* Reward Tray (real earned Score, Stars, Attempts/Best) */}
              <div className="popup-well mt-1 flex items-center justify-around px-3 py-2.5">
                <div className="flex flex-col items-center gap-0.5">
                  <img
                    src="./assets/ui/icon_coins.png?v=3"
                    alt=""
                    aria-hidden="true"
                    draggable={false}
                    className="h-10 w-10 object-contain drop-shadow-[0_2px_3px_rgba(40,26,10,0.28)]"
                  />
                  <span className="game-text-outline-sm text-sm font-bold tabular-nums">
                    +{resultModal.score}
                  </span>
                </div>
                <div className="flex flex-col items-center gap-0.5">
                  <img
                    src="./assets/ui/star_gold.png?v=3"
                    alt=""
                    aria-hidden="true"
                    draggable={false}
                    className="h-10 w-10 object-contain drop-shadow-[0_2px_3px_rgba(40,26,10,0.28)]"
                  />
                  <span className="game-text-outline-sm text-sm font-bold tabular-nums">
                    +{resultModal.stars}
                  </span>
                </div>
                <div className="flex flex-col items-center gap-0.5">
                  <img
                    src="./assets/ui/icon_trophy_small.png?v=3"
                    alt=""
                    aria-hidden="true"
                    draggable={false}
                    className="h-10 w-10 object-contain drop-shadow-[0_2px_3px_rgba(40,26,10,0.28)]"
                  />
                  <span className="game-text-outline-sm text-sm font-bold tabular-nums">
                    {resultModal.isNewBest ? 'BEST!' : `${attempts} try`}
                  </span>
                </div>
              </div>

              {/* Medal Badge: LEVEL X COMPLETED */}
              <div className="mt-2.5 flex justify-center">
                <div className="inline-flex items-center gap-2 rounded-xl border-2 border-[#D4BA8B] bg-[#EFE0C2] px-3.5 py-1.5 shadow-inner">
                  <img
                    src="./assets/ui/icon_medal.png?v=3"
                    alt=""
                    aria-hidden="true"
                    draggable={false}
                    className="h-8 w-8 object-contain"
                  />
                  <div className="text-left leading-tight">
                    <div className="font-display text-sm font-bold text-[#30245B] uppercase tabular-nums">
                      LEVEL {activePuzzle.levelNumber}
                    </div>
                    <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#6A578D]">
                      {locale === 'id-ID' ? 'SELESAI' : 'COMPLETED'} · {elapsedSec}s
                    </div>
                  </div>
                </div>
              </div>

              {resultModal.newAchievements.length > 0 && (
                <div className="mt-2 rounded-xl border-2 border-[#25AE28] bg-[#E5FCEF] px-3 py-1.5 text-xs font-extrabold text-[#169B4D]">
                  {locale === 'id-ID' ? 'Pencapaian baru terbuka!' : 'New achievement unlocked!'}
                </div>
              )}

              {/* Compact Visual Learning Explanation */}
              <div className="popup-well mt-2.5 p-3 text-left space-y-1">
                <div className="font-display text-xs font-bold uppercase tracking-wider text-[#6A578D]">
                  {t(locale, 'result.why_worked')} — {resultModal.phrase}
                </div>
                <p className="text-xs sm:text-sm font-semibold text-[#231942] leading-snug">
                  {activePuzzle.explanation}
                </p>
                {activePuzzle.visualSteps.length > 0 && (
                  <div className="pt-0.5 font-mono text-[11px] font-bold text-[#5A4A82] space-y-0.5">
                    {activePuzzle.visualSteps.slice(0, 3).map((st, i) => (
                      <div key={i}>• {st}</div>
                    ))}
                  </div>
                )}
              </div>

              {/* Optional Server-Side Deep Reasoning Coach */}
              {FEATURE_FLAGS.aiDeepCoachEnabled && (
                <div className="mt-2 text-left">
                  {!coachText && (
                    <button
                      onClick={handleAskDeepCoach}
                      disabled={coachLoading}
                      className="game-btn game-btn-purple inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      <span className="game-text-outline-sm">
                        {coachLoading ? 'Thinking…' : t(locale, 'action.ask_coach')}
                      </span>
                    </button>
                  )}
                  {coachError && (
                    <p className="mt-1.5 text-xs font-bold text-[#C8381E]">{coachError}</p>
                  )}
                  {coachText && (
                    <div className="mt-1.5 popup-well p-2.5 text-xs font-semibold text-[#231942] leading-relaxed">
                      {coachText}
                    </div>
                  )}
                </div>
              )}
              </div>

              {/* Bottom Action Buttons (pinned below scroll area): wide glossy green NEXT + square gold Retry button */}
              <div className="mt-3 shrink-0 flex items-center gap-2.5 px-1 pb-2">
                <button
                  onClick={handleNextLevel}
                  className="btn-bevel-green flex min-h-[54px] flex-1 items-center justify-center px-6 py-2"
                >
                  <span className="game-text-outline text-xl font-bold tracking-wide uppercase">
                    {t(locale, 'action.next')}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!activePuzzle) return;
                    audioManager.playTransition();
                    loadPuzzleInstance(activePuzzle, playStyle, isDailyRun);
                  }}
                  aria-label={t(locale, 'action.replay')}
                  className="shrink-0 cursor-pointer transition-transform hover:scale-105 active:scale-95"
                >
                  <img
                    src="./assets/ui/btn_retry_gold.png?v=3"
                    alt=""
                    aria-hidden="true"
                    draggable={false}
                    className="h-[52px] w-[52px] sm:h-[58px] sm:w-[58px] select-none object-contain drop-shadow-[0_4px_6px_rgba(16,10,38,0.4)]"
                  />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

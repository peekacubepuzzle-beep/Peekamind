import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Home, Play } from 'lucide-react';
import { audioManager } from './core/audioManager';
import {
  GENTLE_RETRY_PHRASES_EN,
  GENTLE_RETRY_PHRASES_ID,
  POSITIVE_WIN_PHRASES_EN,
  POSITIVE_WIN_PHRASES_ID,
  WORLD_BY_ID,
  COMPANIONS,
} from './core/catalog';
import { getLocaleDir, t } from './core/i18n';
import {
  clearLocalSave,
  getPlayerLevel,
  getCompletedCount,
  getTotalStars,
  isCompanionUnlocked,
  isCosmeticUnlocked,
  loadSave,
  persistSave,
  recordLevelCompletion,
} from './core/saveManager';
import {
  hideMenuTestBanner,
  initializeTestAds,
  isAndroidAdMobAvailable,
  showMenuTestBanner,
  showTestInterstitial,
  showTestRewardedAd,
} from './core/adMob';
import { INTERSTITIAL_EVERY_COMPLETIONS } from './core/adMobConfig';
import { debugPurchaseStatus, type DebugPurchaseState } from './core/debugPurchase';
import { getTodayDateKey } from './core/rng';
import { MAX_PUZZLE_LIVES, puzzleLives } from './core/puzzleLives';
import { brainRotation } from './core/brainRotation';
import { BrainChallenge, type BrainChallengeSnapshot } from './core/brainChallenge';
import { NoLivesDialog } from './components/PuzzleLives';
import { ANSWER_ADS_REQUIRED, HINT_TIERS, emptyHintProgress, isAnswerUnlocked, puzzleHints, type HintRewardKind } from './core/puzzleHints';
import { SolvedPuzzleWalkthrough } from './components/SolutionWalkthrough';
import { HintDialog } from './components/HintDialog';
import { PauseQuickActions } from './components/PauseQuickActions';
import {
  calculateStarsAndScore,
  submitPuzzleAttempt,
  CAMPAIGN_LEVELS_PER_MODE,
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
import { questionRotation } from './puzzles/rotation';
import { GameHud } from './components/GameHud';
import { LanguagePickerScreen } from './components/LanguagePickerScreen';
import { MenuScreens } from './components/MenuScreens';
import { PeekamindLogo } from './components/PeekamindLogo';
import { AnimatedScore, GameplayImpactFx, UiFxLayer, VictoryBurstFx, type ImpactCueKind } from './components/UiFxLayer';
import { applySceneAction, coinTotal, createSceneDraft, type SceneAction, type SceneDraft } from './core/sceneInteraction';
import { createSceneTutorial, applyTutorialAction, type SceneTutorialSession } from './core/sceneTutorial';
import { SceneTutorialOverlay } from './components/SceneTutorialOverlay';
import { CompanionDirector, companionLine, getCompanionMemory, startCompanionAdventure, type CompanionCue, type CompanionEvent, type CompanionMemoryKey } from './core/companionAdventure';
import { CompanionMessage } from './components/CompanionMemoryBook';
import { PeekamindStage } from './scene/PeekamindStage';

export default function App() {
  const [save, setSave] = useState<SaveDataV1>(() => loadSave());
  const [debugShop, setDebugShop] = useState<DebugPurchaseState>({ available: false, purchased: false });
  const [debugSelected, setDebugSelected] = useState<CompanionId | null>(null);
  useEffect(() => { let active = true; void debugPurchaseStatus().then(result => { if (active) setDebugShop(result); }); return () => { active = false; }; }, []);
  const menuSave: SaveDataV1 = debugShop.available && debugShop.purchased
    ? { ...save, adUnlockedCompanions: [...new Set([...(save.adUnlockedCompanions ?? []), 'lumi' as const])], selectedCompanion: debugSelected ?? save.selectedCompanion }
    : save;
  const effectiveCompanion = menuSave.selectedCompanion;
  const [route, setRoute] = useState<ScreenRoute>(() => (save.onboardingDone ? 'title' : 'language'));
  const [selectedWorld, setSelectedWorld] = useState<PuzzleModeId>('number_tower');
  const [activePuzzle, setActivePuzzle] = useState<PuzzleInstance | null>(null);
  const [playStyle, setPlayStyle] = useState<PlayStyle>('adventure');
  const [isDailyRun, setIsDailyRun] = useState(false);

  const [paused, setPaused] = useState(false);
  const [hintsOpen, setHintsOpen] = useState(false);
  const [hintProgress, setHintProgress] = useState(emptyHintProgress);
  const [hintAdLoading, setHintAdLoading] = useState<HintRewardKind | null>(null);
  const [hintAdError, setHintAdError] = useState(false);
  const [rewardAdLoading, setRewardAdLoading] = useState(false);
  const [adsReady, setAdsReady] = useState(false);
  const [attempts, setAttempts] = useState(0);
  const [lives, setLives] = useState(MAX_PUZZLE_LIVES);
  const [lifeAdError, setLifeAdError] = useState(false);
  const [brainChallenge, setBrainChallenge] = useState<BrainChallengeSnapshot | null>(null);
  const brainChallengeRef = useRef<BrainChallenge | null>(null);
  // Refs close the same-frame double-tap gap before React can disable controls.
  const attemptBusyRef = useRef(false);
  const rewardBusyRef = useRef(false);
  const sessionRef = useRef<{ puzzleId: string; completionId: string; companionId: CompanionId } | null>(null);
  const completionSequenceRef = useRef(0);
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
    companionId: CompanionId;
    newCompanionMemories: CompanionMemoryKey[];
    isNewBest: boolean;
  } | null>(null);

  // Interactive per-mode draft state
  const [sceneDraft, setSceneDraft] = useState(() => createSceneDraft());
  const sceneDraftRef = useRef(sceneDraft);
  const updateSceneDraft = useCallback((draft: SceneDraft) => {
    sceneDraftRef.current = draft;
    setSceneDraft(draft);
  }, []);
  const [tutorial, setTutorial] = useState<SceneTutorialSession | null>(null);
  const tutorialRef = useRef<SceneTutorialSession | null>(null);
  const updateTutorial = useCallback((next: SceneTutorialSession | null) => {
    tutorialRef.current = next;
    setTutorial(next);
  }, []);
  const { villageOrder, selectedVillager, coins: coinHistory } = sceneDraft;
  const coinSum = coinTotal(sceneDraft);

  // 3D Stage signals
  const [reactionSignal, setReactionSignal] = useState<{ expr: ExpressionType; seq: number } | null>(null);
  const [attemptSim, setAttemptSim] = useState<AttemptSimulation | null>(null);
  const [confettiSignal, setConfettiSignal] = useState(0);
  const [impactCue, setImpactCue] = useState<{ kind: ImpactCueKind; seq: number } | null>(null);
  const impactSeqRef = useRef(0);
  const [cameraResetSignal, setCameraResetSignal] = useState(0);
  const [sceneVisit, setSceneVisit] = useState(0);
  const seqRef = useRef(0);
  const simSeqRef = useRef(0);
  const simTimersRef = useRef<number[]>([]);

  const directorRef = useRef<CompanionDirector | null>(null);
  const dialogueEnabledRef = useRef(save.settings.companionDialogue !== false);
  dialogueEnabledRef.current = save.settings.companionDialogue !== false;
  const [companionCue, setCompanionCue] = useState<CompanionCue | null>(null);
  const [companionSpeech, setCompanionSpeech] = useState<CompanionCue | null>(null);
  const companionSpeechTimer = useRef<number | null>(null);
  const clearCompanion = useCallback(() => {
    if(companionSpeechTimer.current !== null) window.clearTimeout(companionSpeechTimer.current);
    companionSpeechTimer.current = null;
    directorRef.current = null;
    setCompanionSpeech(null); setCompanionCue(null);
  }, []);
  const emitCompanion = useCallback((event: CompanionEvent, focus?:SceneAction) => {
    const cue = directorRef.current?.emit(event, dialogueEnabledRef.current);
    if (!cue) return;
    setCompanionCue(focus ? {...cue,focus} : cue);
    if(cue.text) {
      if(companionSpeechTimer.current !== null) window.clearTimeout(companionSpeechTimer.current);
      setCompanionSpeech(cue);
      companionSpeechTimer.current = window.setTimeout(()=>{setCompanionSpeech(null);companionSpeechTimer.current=null;}, 5500);
    }
  }, []);
  useEffect(()=>()=>{if(companionSpeechTimer.current!==null)window.clearTimeout(companionSpeechTimer.current);},[]);
  useEffect(()=>{
    directorRef.current?.interacted();
  },[paused,hintsOpen,rewardAdLoading,simulating]);
  useEffect(()=>{
    // Reuse the game's existing one-second clock: at most one optional idle
    // nudge per visit, never while a modal, reward, or tutorial is active.
    if(route==='playing' && !tutorial && !paused && !hintsOpen && !solved && !simulating && lives>0 && !rewardAdLoading && !document.hidden) emitCompanion('thinking');
  },[elapsedSec,route,tutorial,paused,hintsOpen,solved,simulating,lives,rewardAdLoading,emitCompanion]);
  useEffect(()=>{
    const resetIdle=()=>directorRef.current?.interacted();
    document.addEventListener('visibilitychange',resetIdle);
    return ()=>document.removeEventListener('visibilitychange',resetIdle);
  },[]);
  useEffect(()=>{if(save.settings.companionDialogue===false)setCompanionSpeech(null);},[save.settings.companionDialogue]);

  // Optional onboarding step
  const [onboardStep, setOnboardStep] = useState(0);

  const locale = save.settings.locale;

  const clearSimTimers = useCallback(() => {
    for (const id of simTimersRef.current) window.clearTimeout(id);
    simTimersRef.current = [];
  }, []);

  useEffect(() => () => clearSimTimers(), [clearSimTimers]);

  useEffect(() => {
    let active = true;
    void initializeTestAds().then((ready) => {
      if (active) setAdsReady(ready);
    });
    return () => {
      active = false;
      void hideMenuTestBanner();
    };
  }, []);

  useEffect(() => {
    if (!adsReady) return;
    // Keep the persistent banner inside the dedicated shop screen only.
    // The core world, level, and settings menus retain their full viewport.
    if (route === 'shop') void showMenuTestBanner();
    else void hideMenuTestBanner();
  }, [adsReady, route]);

  const triggerReaction = useCallback((expr: ExpressionType) => {
    seqRef.current += 1;
    setReactionSignal({ expr, seq: seqRef.current });
  }, []);

  const triggerImpact = useCallback((kind: ImpactCueKind) => {
    impactSeqRef.current += 1;
    setImpactCue({ kind, seq: impactSeqRef.current });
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
    if (route !== 'playing' || tutorial || paused || solved || lives === 0 || rewardAdLoading) return;
    const id = window.setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [route, tutorial, paused, solved, lives, rewardAdLoading]);

  const cancelBrainChallenge = useCallback(() => {
    brainChallengeRef.current?.cancel();
    brainChallengeRef.current = null;
    setBrainChallenge(null);
  }, []);

  const exitToRoute = useCallback(
    (target: ScreenRoute) => {
      if (rewardBusyRef.current) return;
      cancelBrainChallenge();
      sessionRef.current = null;
      clearCompanion();
      updateTutorial(null);
      attemptBusyRef.current = false;
      clearSimTimers();
      setSimulating(false);
      setAttemptSim(null);
      setPaused(false);
      setHintsOpen(false);
      setResultModal(null);
      setImpactCue(null);
      audioManager.playClick();
      setRoute(target);
    },
    [clearSimTimers, cancelBrainChallenge, updateTutorial, clearCompanion],
  );

  // Keyboard shortcuts: Enter/Space to start on Title, Esc to close modals or pause during play
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (route === 'playing' && (lives === 0 || hintsOpen)) return; // handled by the native modal dialog
        if (route === 'playing' && tutorialRef.current) { exitToRoute('levels'); return; }
        if (rewardBusyRef.current) { e.preventDefault(); return; }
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
        setRoute(save.onboardingDone ? 'hub' : 'language');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [route, hintsOpen, resultModal, save.onboardingDone, exitToRoute, lives]);

  const loadPuzzleInstance = useCallback(
    (puzzle: PuzzleInstance, style: PlayStyle, dailyFlag = false) => {
      if (rewardBusyRef.current) return;
      cancelBrainChallenge();
      clearSimTimers();
      clearCompanion();
      const companionId=effectiveCompanion;
      const memory=getCompanionMemory(save,companionId);
      directorRef.current=new CompanionDirector(companionId,puzzle.mode,locale,memory.solved,Date.now(),memory.lastCompletedWorld);
      sessionRef.current = { puzzleId: puzzle.id, companionId, completionId: `run:${Date.now()}:${Math.random().toString(36).slice(2)}:${++completionSequenceRef.current}` };
      attemptBusyRef.current = false;
      const lifeRecord = puzzleLives.get(puzzle.id);
      setLives(lifeRecord.lives);
      setLifeAdError(false);
      setActivePuzzle(puzzle);
      setPlayStyle(style);
      setIsDailyRun(dailyFlag);
      setSelectedWorld(puzzle.mode);
      setPaused(false);
      setHintsOpen(false);
      setHintProgress(puzzleHints.get(puzzle.id));
      setHintAdLoading(null);
      setHintAdError(false);
      setRewardAdLoading(false);
      setAttempts(lifeRecord.wrongAttempts);
      setElapsedSec(0);
      setSolved(false);
      setSimulating(false);
      setAttemptSim(null);
      setFeedback(null);
      setResultModal(null);
      setImpactCue(null);
      updateSceneDraft(createSceneDraft(puzzle));
      updateTutorial(createSceneTutorial(puzzle, locale));
      setSceneVisit(n => n + 1);
      setRoute('playing');
      audioManager.setWorldAmbience(WORLD_BY_ID[puzzle.mode].ambientNote);
      triggerReaction('curious');
    },
    [clearSimTimers, triggerReaction, cancelBrainChallenge, updateSceneDraft, updateTutorial, locale, clearCompanion, effectiveCompanion, save],
  );

  const handleStartLevel = useCallback(
    (mode: PuzzleModeId, levelNumber: number, style: PlayStyle, dailyFlag = false) => {
      if (rewardBusyRef.current) return;
      audioManager.unlock();
      audioManager.playTransition();
      const p = questionRotation.draw(save, { mode, level: levelNumber, style });
      loadPuzzleInstance(p, style, dailyFlag);
    },
    [loadPuzzleInstance, save],
  );

  const handleQuickPlay = useCallback(() => {
    handleStartLevel(selectedWorld, 1, 'quick');
  }, [handleStartLevel, selectedWorld]);

  const handleStartMixed = useCallback(() => {
    handleStartLevel(selectedWorld, 1, 'mixed');
  }, [handleStartLevel, selectedWorld]);

  const canInteractWithScene = useCallback(() => Boolean(
    route === 'playing' && activePuzzle && sessionRef.current?.puzzleId === activePuzzle.id &&
    !solved && !simulating && !paused && !hintsOpen && !attemptBusyRef.current &&
    !rewardBusyRef.current && !brainChallengeRef.current && puzzleLives.get(activePuzzle.id).lives > 0
  ), [route, activePuzzle, solved, simulating, paused, hintsOpen]);

  const canEditAnswers = useCallback(() => !tutorialRef.current && canInteractWithScene(), [canInteractWithScene]);

  const handleSubmitAnswer = useCallback(
    (rawAnswer: string) => {
      if (!activePuzzle || !canEditAnswers()) return;
      attemptBusyRef.current = true;
      audioManager.unlock();
      clearSimTimers();

      const submission = submitPuzzleAttempt(activePuzzle, rawAnswer, locale);
      if (submission.status === 'blocked') {
        attemptBusyRef.current = false;
        setLives(0);
        return;
      }
      const { evaluation: res, life, attempts: nextAttempts } = submission;
      setAttempts(nextAttempts);
      setLives(life.lives);

      if (!res.correct) {
        if (life.lives === 0) {
          setHintsOpen(false);
          setPaused(false);
          setFeedback(null);
          setAttemptSim(null);
          setSimulating(false);
          setLifeAdError(false);
          // Do not play a revealing answer simulation for the exhausted attempt.
          updateSceneDraft(createSceneDraft(activePuzzle));
          // The persisted life gate prevents every further 2D and 3D action.
          attemptBusyRef.current = false;
          audioManager.playGentleMiss();
          triggerReaction('gentle_miss');
          triggerImpact('empty');
          emitCompanion('empty');
          return;
        }
      }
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
          triggerImpact('miss');
          emitCompanion('miss');
          setFeedback({ kind: 'gentle_miss', text: `${buildPhysicalMessage(false)} ${t(locale, 'life.miss')}` });
          setSimulating(false);
          attemptBusyRef.current = false;
        }, missDelay);
        simTimersRef.current.push(tId);
        return;
      }

      // Solved! Stop timer immediately, let the 3D world play its win simulation first!
      setSolved(true);
      const assistance = puzzleHints.get(activePuzzle.id);
      const { score, stars } = calculateStarsAndScore(
        activePuzzle,
        nextAttempts,
        assistance.hintsUnlocked,
        elapsedSec,
        save.settings.showTimer && playStyle !== 'zen',
        isAnswerUnlocked(assistance),
      );
      const saved = recordLevelCompletion(save, {
        completionId: sessionRef.current!.completionId,
        companionId: sessionRef.current!.companionId,
        puzzleId: activePuzzle.id,
        mode: activePuzzle.mode,
        levelNumber: activePuzzle.levelNumber,
        difficulty: activePuzzle.difficulty,
        score,
        stars,
        timeSec: elapsedSec,
        hintsUsed: assistance.hintsUnlocked,
        attempts: nextAttempts,
        playStyle,
        isDaily: isDailyRun,
      });
      setSave(saved.next);
      questionRotation.complete(activePuzzle, nextAttempts, assistance.hintsUnlocked, isAnswerUnlocked(assistance));
      puzzleLives.complete(activePuzzle.id);
      puzzleHints.complete(activePuzzle.id);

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
        triggerImpact('win');
        emitCompanion(saved.newCompanionMemories.length ? 'memory' : 'win');
        setConfettiSignal((n) => n + 1);
        setFeedback({ kind: 'correct', text: buildPhysicalMessage(true) });
        if (saved.newAchievements.length > 0) {
          const tAch = window.setTimeout(() => audioManager.playAchievement(), 450);
          simTimersRef.current.push(tAch);
        }
      }, settleMs);

      const completedSession = sessionRef.current;
      const tModal = window.setTimeout(() => {
        const winPool = isId ? POSITIVE_WIN_PHRASES_ID : POSITIVE_WIN_PHRASES_EN;
        setSimulating(false);
        const showResult = () => {
          if (sessionRef.current !== completedSession) return;
          setResultModal({
            phrase: winPool[(activePuzzle.levelNumber + nextAttempts) % winPool.length],
            stars,
            score,
            newAchievements: saved.newAchievements,
            companionId: completedSession!.companionId,
            newCompanionMemories: saved.newCompanionMemories,
            isNewBest: saved.isNewBest,
          });
        };
        const completedCount = getCompletedCount(saved.next);
        const isAdBreak = adsReady && completedCount % INTERSTITIAL_EVERY_COMPLETIONS === 0;
        if (isAdBreak) {
          void showTestInterstitial().then(showResult, showResult);
        } else {
          showResult();
        }
      }, modalDelayMs);

      simTimersRef.current.push(tCelebrate, tModal);
    },
    [
      activePuzzle,
      adsReady,
      canEditAnswers,
      clearSimTimers,
      elapsedSec,
      isDailyRun,
      locale,
      playStyle,
      save,
      simulating,
      updateSceneDraft,
      solved,
      triggerReaction,
      triggerImpact,
      emitCompanion,
    ],
  );

  const handleWatchHintReward = async (kind: HintRewardKind) => {
    if (!activePuzzle || route !== 'playing' || !hintsOpen || !isAndroidAdMobAvailable() ||
        sessionRef.current?.puzzleId !== activePuzzle.id || rewardBusyRef.current || solved ||
        attemptBusyRef.current || puzzleLives.get(activePuzzle.id).lives === 0) return;
    const id = activePuzzle.id;
    const before = puzzleHints.get(id);
    const expected = kind === 'hint' ? before.hintsUnlocked : before.answerAds;
    if (before.hintsUnlocked < 1 || expected >= (kind === 'hint' ? HINT_TIERS : ANSWER_ADS_REQUIRED)) return;
    const session = sessionRef.current;
    rewardBusyRef.current = true;
    setRewardAdLoading(true);
    setHintAdLoading(kind);
    setHintAdError(false);
    try {
      const earned = await showTestRewardedAd();
      if (sessionRef.current === session && puzzleLives.get(id).lives > 0) {
        if (earned) {
          setHintProgress(puzzleHints.reward(id, kind, expected, true));
          audioManager.playHint();
        } else {
          setHintAdError(true);
        }
      }
    } finally {
      rewardBusyRef.current = false;
      setRewardAdLoading(false);
      setHintAdLoading(null);
    }
  };

  const handleWatchLifeAd = async () => {
    if (!activePuzzle || route !== 'playing' || !isAndroidAdMobAvailable() ||
        sessionRef.current?.puzzleId !== activePuzzle.id || rewardBusyRef.current || brainChallengeRef.current ||
        solved || puzzleLives.get(activePuzzle.id).lives !== 0) return;
    const id = activePuzzle.id;
    const session = sessionRef.current;
    rewardBusyRef.current = true;
    setRewardAdLoading(true);
    setLifeAdError(false);
    try {
      const earned = await showTestRewardedAd();
      if (earned && sessionRef.current === session) {
        const restored = puzzleLives.reward(id, true);
        setLives(restored.lives);
        setAttempts(restored.wrongAttempts);
        setFeedback({ kind: 'info', text: t(locale, 'life.restored') });
        attemptBusyRef.current = false;
        audioManager.playChirp();
        triggerReaction('curious');
        emitCompanion('recovered');
      } else if (sessionRef.current === session) {
        setLifeAdError(true);
      }
    } finally {
      rewardBusyRef.current = false;
      setRewardAdLoading(false);
    }
  };

  const handleStartBrainChallenge = () => {
    if (!activePuzzle || route !== 'playing' || solved || rewardBusyRef.current ||
        sessionRef.current?.puzzleId !== activePuzzle.id || puzzleLives.get(activePuzzle.id).lives !== 0) return;
    const previous = brainChallengeRef.current;
    if (previous && previous.snapshot().phase !== 'failed') return;
    previous?.cancel();
    const challenge = BrainChallenge.start(activePuzzle.id, locale);
    if (!challenge) return;
    brainChallengeRef.current = challenge;
    setBrainChallenge(challenge.snapshot());
    audioManager.unlock();
    audioManager.playTransition();
  };

  const handleBrainChallengeAnswer = (questionId: string, choiceId: string) => {
    const challenge = brainChallengeRef.current;
    if (!challenge || !activePuzzle || route !== 'playing' || rewardBusyRef.current ||
        challenge.targetId !== activePuzzle.id || sessionRef.current?.puzzleId !== activePuzzle.id) return;
    const update = challenge.submit(questionId, choiceId);
    if (!update.changed) return;
    if (update.reward && update.snapshot.phase === 'won') {
      // The life has already been persisted for the original puzzle. Keep
      // its attempts, timer, hints, play style and question rotation untouched.
      brainChallengeRef.current = null;
      setBrainChallenge(null);
      setLives(update.reward.lives);
      setAttempts(update.reward.wrongAttempts);
      setLifeAdError(false);
      attemptBusyRef.current = false;
      setFeedback({ kind: 'info', text: t(locale, 'life.challenge_rewarded') });
      audioManager.playSuccess();
      triggerReaction('happy');
      triggerImpact('win');
      emitCompanion('recovered');
    } else if (update.snapshot.phase === 'cancelled') {
      cancelBrainChallenge();
      setLives(puzzleLives.get(activePuzzle.id).lives);
    } else {
      setBrainChallenge(update.snapshot);
      if (update.snapshot.phase === 'failed') audioManager.playGentleMiss();
      else audioManager.playChirp();
    }
  };

  const handleBrainChallengeNext = (questionId: string) => {
    const challenge = brainChallengeRef.current;
    if (!challenge || !activePuzzle || challenge.targetId !== activePuzzle.id ||
        sessionRef.current?.puzzleId !== activePuzzle.id || rewardBusyRef.current) return;
    const next = challenge.advance(questionId);
    if (next.phase === 'cancelled') {
      cancelBrainChallenge();
      setLives(puzzleLives.get(activePuzzle.id).lives);
      return;
    }
    setBrainChallenge(next);
    audioManager.playClick();
  };

  // The HUD and the raycast scene use one draft, one submission gate,
  // and one persistent life counter. Draft changes never grade an answer.
  const handleSceneAction = useCallback((action: SceneAction) => {
    if (!activePuzzle || !canInteractWithScene()) return;
    directorRef.current?.interacted();
    if (action.type === 'companion_touch') {
      audioManager.playChirp();
      emitCompanion('touch');
      return;
    }
    const before = sceneDraftRef.current;
    const practice = tutorialRef.current;
    if (practice) {
      const next = applyTutorialAction(activePuzzle, before, practice, action, locale);
      if (next.draft !== before) { updateSceneDraft(next.draft); audioManager.playClick(); }
      if (next.tutorial !== practice) updateTutorial(next.tutorial);
      return;
    }
    const update = applySceneAction(activePuzzle, before, action, locale);
    if (update.draft !== before) {
      updateSceneDraft(update.draft);
      setFeedback(null);
      if (action.type === 'add_coin') audioManager.playCoin();
      else if (action.type === 'place_villager') audioManager.playPlaceCube();
      else audioManager.playClick();
    }
    if (update.submit !== undefined) handleSubmitAnswer(update.submit);
    else if (update.draft !== before) {
      const touchingGuide = action.type === 'select_villager' && action.id === sessionRef.current?.companionId;
      // Only a public object the player actually inspected can draw the
      // guide's gaze. Never point to candidate answers or infer correctness.
      const publicFocus=['tower','weight','car','market_item','factory_example','word_context','evidence','route_node','route_edge','shape_turn','shape_plane'].includes(action.type);
      emitCompanion(touchingGuide ? 'touch' : 'world',publicFocus ? action : undefined);
    }
  }, [activePuzzle, canInteractWithScene, locale, updateSceneDraft, updateTutorial, handleSubmitAnswer, emitCompanion]);

  const finishTutorial = useCallback(() => {
    if (!activePuzzle || !tutorialRef.current || !canInteractWithScene()) return;
    updateSceneDraft(createSceneDraft(activePuzzle));
    setElapsedSec(0);
    setFeedback(null);
    setCameraResetSignal(n => n + 1);
    updateTutorial(null);
    const companionId=sessionRef.current?.companionId;
    if(companionId){
      const remembered=getCompanionMemory(save,companionId).solved;
      setSave(prev=>{
        const next=startCompanionAdventure(prev,companionId);
        if(next!==prev)persistSave(next);
        return next;
      });
      directorRef.current?.interacted();
      emitCompanion(remembered ? 'return' : 'welcome');
    }
    audioManager.playClick();
  }, [activePuzzle, canInteractWithScene, updateSceneDraft, updateTutorial, emitCompanion, save]);

  const gameplayInputLocked = solved || simulating || lives === 0 || paused || hintsOpen || rewardAdLoading || hintAdLoading !== null || Boolean(brainChallenge);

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

  const handleChooseFirstLanguage = (nextLocale: SaveDataV1['settings']['locale']) => {
    audioManager.playClick();
    const next: SaveDataV1 = {
      ...save,
      settings: { ...save.settings, locale: nextLocale },
    };
    setSave(next);
    persistSave(next);
    setRoute('onboarding');
  };

  const handleSelectCompanion = (id: CompanionId) => {
    audioManager.playChirp();
    if (!isCompanionUnlocked(save, id) && debugShop.available && debugShop.purchased && id === 'lumi') {
      setDebugSelected(id);
      return;
    }
    if (!isCompanionUnlocked(save,id)) return;
    setDebugSelected(null);
    setSave((prev) => {
      const next = { ...prev, selectedCompanion: id };
      persistSave(next);
      return next;
    });
  };

  const handleSelectCosmetic = (id: CosmeticId) => {
    if (!isCosmeticUnlocked(save, id)) return;
    audioManager.playClick();
    setSave((prev) => {
      if (!isCosmeticUnlocked(prev, id)) return prev;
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

  const handleNextLevel = () => {
    if (!activePuzzle) return;
    let nextStyle: PlayStyle = playStyle === 'daily' ? 'adventure' : playStyle;
    const nextNum = activePuzzle.levelNumber + 1;
    if (nextStyle === 'adventure' && nextNum > CAMPAIGN_LEVELS_PER_MODE) nextStyle = 'practice';
    handleStartLevel(activePuzzle.mode, nextNum, nextStyle);
  };

  return (
    <div className="relative h-[100dvh] w-full overflow-hidden">
      {/* Live Full-Viewport 3D Three.js Miniature World */}
      {route !== 'characters' && route !== 'cosmetics' && route !== 'achievements' && route !== 'shop' && <PeekamindStage
        mode={route === 'playing' ? 'puzzle' : 'title'}
        puzzle={activePuzzle}
        solved={solved}
        selectedCompanion={route === 'playing' ? sessionRef.current?.companionId ?? effectiveCompanion : effectiveCompanion}
        selectedCosmetic={save.selectedCosmetic}
        selectedArena={save.settings.selectedArena ?? 'classic'}
        reducedMotion={save.settings.reducedMotion}
        colorblindPatterns={save.settings.colorblindPatterns}
        graphicsQuality={save.settings.graphicsQuality}
        reactionSignal={reactionSignal}
        confettiSignal={confettiSignal}
        cameraResetSignal={cameraResetSignal}
        attemptSim={attemptSim}
        companionCue={route === 'playing' ? companionCue : null}
        companionSpeech={route === 'playing' && !paused && !hintsOpen && lives>0 && !resultModal ? companionSpeech : null}
        locale={locale}
        sceneDraft={sceneDraft}
        inputLocked={route !== 'playing' || gameplayInputLocked}
        quiet={(route !== 'playing' && route !== 'title') || (route === 'playing' && (paused || hintsOpen || lives === 0 || (solved && !simulating) || Boolean(resultModal)))}
        onSceneAction={handleSceneAction}
        sceneVisit={sceneVisit}
        tutorialActive={route === 'playing' && Boolean(tutorial)}
        tutorialFocus={route === 'playing' && !gameplayInputLocked ? tutorial?.steps[tutorial.index]?.focus : undefined}
      />}

      {/* Global GPU-only tap sparkle bursts, win/miss impacts & silky route flash */}
      <UiFxLayer reducedMotion={save.settings.reducedMotion} />
      <GameplayImpactFx cue={impactCue} reducedMotion={save.settings.reducedMotion} />
      {!save.settings.reducedMotion && (
        <div
          key={`flash-${route}`}
          aria-hidden="true"
          className="fx-curtain-flash pointer-events-none fixed inset-0 z-[90] bg-gradient-to-b from-[#FFF7DA]/55 via-white/25 to-[#C7ADFF]/30"
        />
      )}

      {/* TITLE / HOME SCREEN OVERLAY MATCHING APPROVED MOCKUP */}
      {route === 'title' && (() => {
        const homeStars = getTotalStars(save);
        const homeLevel = getPlayerLevel(save.xp).level;
        const dailyReady = !save.dailyHistory[getTodayDateKey()];
        const isId = locale === 'id-ID';
        return (
          <div className="pointer-events-none fixed inset-0 z-20 flex flex-col items-center justify-between px-3 sm:px-6 pt-[max(0.65rem,env(safe-area-inset-top))] pb-[max(0.65rem,env(safe-area-inset-bottom))]">
            {/* Top translucent sky-indigo glass bar + logo + clean tagline */}
            <div className="flex w-full max-w-[680px] flex-col items-center gap-2 sm:gap-2.5">
              <header
                className="fx-slide-down pointer-events-auto flex w-full items-center justify-between gap-2 rounded-2xl border border-white/30 bg-[#3B599E]/38 px-2.5 py-1.5 backdrop-blur-md"
                style={{
                  boxShadow:
                    '0 6px 20px rgba(20, 28, 74, 0.24), inset 0 1px 0 rgba(255, 255, 255, 0.35)',
                }}
              >
                {/* Left: Gold ornate avatar frame + Star counter */}
                <div className="flex min-w-0 items-center gap-2.5 sm:gap-3.5">
                  <button
                    type="button"
                    onClick={() => {
                      audioManager.unlock();
                      audioManager.playClick();
                      setRoute('profile');
                    }}
                    aria-label={t(locale, 'home.player_profile')}
                    className="relative shrink-0 cursor-pointer transition-transform hover:scale-105 active:scale-95 -my-1.5"
                  >
                    <img
                      src="./assets/ui/home/avatar_frame_gold.png"
                      alt=""
                      aria-hidden="true"
                      draggable={false}
                      className="h-[52px] w-[50px] sm:h-[58px] sm:w-[55px] select-none object-contain drop-shadow-[0_3px_6px_rgba(24,18,54,0.35)]"
                    />
                    <img
                      src="./assets/ui/home/piko_mascot.png"
                      alt={save.playerName}
                      draggable={false}
                      className="pointer-events-none absolute left-1/2 top-[41%] h-[28px] w-[28px] sm:h-[31px] sm:w-[31px] -translate-x-1/2 -translate-y-1/2 select-none object-contain"
                    />
                    <span
                      className="pointer-events-none absolute bottom-[4px] left-1/2 -translate-x-1/2 font-display text-[9.5px] sm:text-[10.5px] font-bold leading-none text-[#FFF9E8] tabular-nums whitespace-nowrap"
                      style={{ textShadow: '0 1px 2px #1C1240' }}
                    >
                      Lv.{homeLevel}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      audioManager.unlock();
                      audioManager.playClick();
                      setRoute('stats');
                    }}
                    className="flex min-w-0 cursor-pointer items-center gap-1.5 rounded-full px-1 py-1 transition-transform hover:scale-105 active:scale-95"
                  >
                    <img
                      src="./assets/ui/home/star_3d.png"
                      alt=""
                      aria-hidden="true"
                      draggable={false}
                      className="h-7 w-7 sm:h-8 sm:w-8 shrink-0 select-none object-contain drop-shadow-[0_2px_4px_rgba(28,18,52,0.35)]"
                    />
                    <span
                      className="font-display text-[17px] sm:text-[20px] font-bold tracking-tight text-white tabular-nums"
                      style={{ textShadow: '0 2px 4px rgba(20, 26, 68, 0.55)' }}
                    >
                      {homeStars.toLocaleString(locale)}
                    </span>
                  </button>
                </div>

                {/* Right: Extracted glossy Music toggle & Settings gear buttons */}
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      audioManager.unlock();
                      handleUpdateSettings({ muted: !save.settings.muted });
                    }}
                    aria-label={t(locale, save.settings.muted ? 'home.unmute' : 'home.mute')}
                    className="relative cursor-pointer transition-transform hover:scale-105 active:scale-95"
                  >
                    <img
                      src="./assets/ui/home/btn_music.png"
                      alt=""
                      aria-hidden="true"
                      draggable={false}
                      className={`h-10 w-10 sm:h-11 sm:w-11 select-none object-contain drop-shadow-[0_3px_6px_rgba(20,16,52,0.34)] ${
                        save.settings.muted ? 'opacity-60 grayscale-[45%]' : ''
                      }`}
                    />
                    {save.settings.muted && (
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute left-1/2 top-1/2 h-[3.5px] w-8 -translate-x-1/2 -translate-y-1/2 rotate-[-42deg] rounded-full border border-[#231942] bg-[#FF5A5A]"
                      />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      audioManager.unlock();
                      audioManager.playClick();
                      setRoute('settings');
                    }}
                    aria-label={t(locale, 'settings.title')}
                    className="cursor-pointer transition-transform hover:scale-105 active:scale-95"
                  >
                    <img
                      src="./assets/ui/home/btn_settings.png"
                      alt=""
                      aria-hidden="true"
                      draggable={false}
                      className="h-10 w-10 sm:h-11 sm:w-11 select-none object-contain drop-shadow-[0_3px_6px_rgba(20,16,52,0.34)]"
                    />
                  </button>
                </div>
              </header>

              {/* Hero 3D Logo + Delicate Clean Tagline */}
              <div className="fx-modal-spring flex w-full flex-col items-center text-center pt-0.5 sm:pt-1">
                <PeekamindLogo locale={locale} />
                <p
                  className="mt-1.5 sm:mt-2 font-sans text-[13.5px] sm:text-[16px] font-semibold tracking-wide text-white"
                  style={{ textShadow: '0 2px 10px rgba(28, 36, 86, 0.55), 0 1px 2px rgba(24, 28, 66, 0.45)' }}
                >
                  {t(locale, 'app.tagline')}
                </p>
              </div>
            </div>

            {/* Bottom Controls: Chunky double-beveled emerald PLAY + 3 glossy pill buttons */}
            <div className="fx-slide-up pointer-events-auto flex w-full max-w-[440px] flex-col items-center gap-3 sm:gap-3.5 pb-0.5">
              {/* Hero Double-Beveled Emerald PLAY CTA */}
              <button
                type="button"
                onClick={() => {
                  audioManager.unlock();
                  audioManager.playTransition();
                  audioManager.setWorldAmbience(261.63);
                  setRoute(save.onboardingDone ? 'hub' : 'language');
                }}
                className="fx-shimmer-host fx-cta-breathe group relative flex min-h-[62px] sm:min-h-[68px] w-[76%] max-w-[264px] cursor-pointer items-center justify-center gap-3 rounded-[22px] border-[3.5px] border-[#FFF5DC] px-8 transition-all duration-150 hover:scale-[1.05] hover:brightness-105 active:translate-y-[3px] active:scale-[0.985]"
                style={{
                  background: 'linear-gradient(180deg, #74E55F 0%, #39C84A 55%, #23A339 100%)',
                  boxShadow:
                    '0 0 0 3.5px #382664, 0 8px 0 #382664, 0 14px 24px rgba(26, 18, 64, 0.36), inset 0 -4px 0 #1A7F2E, inset 0 3px 0 rgba(255, 255, 255, 0.45)',
                }}
              >
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3 right-3 top-1.5 h-[36%] rounded-full bg-gradient-to-b from-white/45 to-white/0"
                />
                <Play className="relative h-6 w-6 sm:h-7 sm:w-7 fill-[#FFFCEE] stroke-[#1F6A29] stroke-[2.2] drop-shadow-[0_2px_0_rgba(20,76,28,0.45)]" />
                <span
                  className="relative font-display text-[26px] sm:text-[30px] font-bold tracking-[0.06em] text-[#FFFDF2] uppercase"
                  style={{ textShadow: '0 2.5px 0 #1B6E29, 0 4px 8px rgba(16, 62, 24, 0.32)' }}
                >
                  {t(locale, save.onboardingDone ? 'action.play' : 'action.start')}
                </span>
              </button>

              {/* Row of 3 Glossy Pill Shortcut Buttons (Daily Puzzle, Worlds, Heroes) */}
              <div className="grid w-full grid-cols-3 gap-2 sm:gap-2.5 pt-0.5">
                <button
                  type="button"
                  onClick={() => {
                    audioManager.unlock();
                    audioManager.playClick();
                    setRoute('daily');
                  }}
                  className="relative flex cursor-pointer items-center justify-center transition-transform hover:scale-[1.04] hover:brightness-105 active:scale-95"
                >
                  <img
                    src="./assets/ui/home/pill_daily.png"
                    alt=""
                    aria-hidden="true"
                    draggable={false}
                    className="h-auto w-full select-none object-contain drop-shadow-[0_4px_8px_rgba(24,20,58,0.28)]"
                  />
                  <span
                    className="pointer-events-none absolute inset-y-0 left-[34%] right-[8%] flex flex-col items-center justify-center text-center font-display text-[11px] sm:text-[13px] font-bold leading-[1.02] text-white"
                    style={{ textShadow: '0 1.5px 0 #155D5B' }}
                  >
                    {isId ? (
                      <>
                        <span>Puzzle</span>
                        <span>Harian</span>
                      </>
                    ) : (
                      <>
                        <span>Daily</span>
                        <span>Puzzle</span>
                      </>
                    )}
                  </span>
                  {dailyReady && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute -right-0.5 -top-0.5 h-3.5 w-3.5 rounded-full border-2 border-[#1B3A42] bg-[#4DF06A] shadow-sm"
                    />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    audioManager.unlock();
                    audioManager.playClick();
                    setRoute('hub');
                  }}
                  className="relative flex cursor-pointer items-center justify-center transition-transform hover:scale-[1.04] hover:brightness-105 active:scale-95"
                >
                  <img
                    src="./assets/ui/home/pill_worlds.png"
                    alt=""
                    aria-hidden="true"
                    draggable={false}
                    className="h-auto w-full select-none object-contain drop-shadow-[0_4px_8px_rgba(24,20,58,0.28)]"
                  />
                  <span
                    className="pointer-events-none absolute inset-y-0 left-[35%] right-[7%] flex items-center justify-center font-display text-[12px] sm:text-[14px] font-bold text-white"
                    style={{ textShadow: '0 1.5px 0 #8A4A06' }}
                  >
                    {t(locale, 'home.worlds')}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    audioManager.unlock();
                    audioManager.playClick();
                    setRoute('characters');
                  }}
                  className="relative flex cursor-pointer items-center justify-center transition-transform hover:scale-[1.04] hover:brightness-105 active:scale-95"
                >
                  <img
                    src="./assets/ui/home/pill_heroes.png"
                    alt=""
                    aria-hidden="true"
                    draggable={false}
                    className="h-auto w-full select-none object-contain drop-shadow-[0_4px_8px_rgba(24,20,58,0.28)]"
                  />
                  <span
                    className="pointer-events-none absolute inset-y-0 left-[35%] right-[7%] flex items-center justify-center font-display text-[12px] sm:text-[14px] font-bold text-white"
                    style={{ textShadow: '0 1.5px 0 #48218C' }}
                  >
                    {t(locale, 'home.heroes')}
                  </span>
                </button>
              </div>

              {/* Subtle Micro-Hint */}
              <p
                className="font-sans text-[11px] sm:text-[12px] font-semibold tracking-wide text-white/90"
                style={{ textShadow: '0 1px 4px rgba(56, 36, 78, 0.45)' }}
              >
                <span className="sm:hidden">
                  {isId ? 'Geser untuk menjelajah' : 'Drag to explore'}
                </span>
                <span className="hidden sm:inline">
                  {isId ? 'Geser untuk memutar • Esc untuk Pause' : 'Drag to orbit • Esc Pause'}
                </span>
              </p>
            </div>
          </div>
        );
      })()}

      {route === 'language' && (
        <LanguagePickerScreen currentLocale={locale} onChoose={handleChooseFirstLanguage} />
      )}

      {/* INTERACTIVE ONBOARDING (3 calm steps) */}
      {route === 'onboarding' && (
        <div className="fx-backdrop-in fixed inset-0 z-30 flex items-center justify-center bg-[#1A1238]/65 p-3 sm:p-4">
          <div className="fx-modal-spring relative w-full max-w-[min(448px,calc(100vw-24px))] popup-parchment px-4 sm:px-6 pt-5 pb-6 text-center space-y-4">
            <div className="fx-ribbon-drop relative -mt-12 flex justify-center select-none">
              <div className="relative flex w-full max-w-[300px] items-center justify-center">
                <img
                  src="./assets/ui/ribbon_mint_modal.png?v=3"
                  alt=""
                  aria-hidden="true"
                  draggable={false}
                  className="w-full h-auto max-h-[82px] object-contain drop-shadow-[0_6px_10px_rgba(16,10,38,0.45)]"
                />
                <span className="popup-text-gold absolute inset-0 flex items-center justify-center -translate-y-[10%] text-lg sm:text-xl font-bold tabular-nums">
                  {t(locale, 'onboard.heading')} · {onboardStep + 1}/3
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
      {route !== 'title' && route !== 'language' && route !== 'onboarding' && route !== 'playing' && (
        <MenuScreens
          route={route}
          save={menuSave}
          debugShop={debugShop}
          onDebugShopChange={(state) => { setDebugShop(state); if (!state.purchased) setDebugSelected(null); }}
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
          onRewardCompanion={(id) => {
            setSave(prev => {
              if ((prev.adUnlockedCompanions ?? []).includes(id)) return prev;
              const next = { ...prev, adUnlockedCompanions: [...(prev.adUnlockedCompanions ?? []), id] };
              persistSave(next);
              return next;
            });
          }}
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
            cancelBrainChallenge();
            puzzleLives.clearAll();
            puzzleHints.clearAll();
            sessionRef.current = null;
            clearCompanion();
            updateTutorial(null);
            attemptBusyRef.current = false;
            const fresh = clearLocalSave();
            setSave(fresh);
            setActivePuzzle(null);
            questionRotation.clear();
            brainRotation.clear();
            setPaused(false);
            setHintsOpen(false);
            setResultModal(null);
            setSimulating(false);
            setAttemptSim(null);
            setOnboardStep(0);
            audioManager.playClick();
            setRoute('language');
          }}
        />
      )}

      {/* ACTIVE GAMEPLAY HUD */}
      {route === 'playing' && activePuzzle && tutorial && lives > 0 && (
        <SceneTutorialOverlay puzzle={activePuzzle} locale={locale} tutorial={tutorial} message={sceneDraft.message}
          onStart={finishTutorial} onBack={() => exitToRoute('levels')} />
      )}
      {route === 'playing' && activePuzzle && (!tutorial || lives === 0) && (
        <GameHud
          puzzle={activePuzzle}
          playStyle={playStyle}
          settings={save.settings}
          elapsedSec={elapsedSec}
          hintsRevealed={hintProgress.hintsUnlocked}
          feedback={feedback}
          simulating={simulating}
          lives={lives}
          inputLocked={gameplayInputLocked}
          sceneDraft={sceneDraft}
          onSceneAction={handleSceneAction}
          villageOrder={villageOrder}
          selectedVillager={selectedVillager}
          coinSum={coinSum}
          coinHistory={coinHistory}
          onBack={() => exitToRoute('levels')}
          onPause={() => {
            if (!canEditAnswers()) return;
            audioManager.playClick();
            setPaused(true);
          }}
          onOpenHints={() => {
            if (!canEditAnswers()) return;
            audioManager.playHint();
            setHintProgress(puzzleHints.openFreeHint(activePuzzle.id));
            setHintAdError(false);
            setHintsOpen(true);
          }}
          onSubmitAnswer={answer => {
            if (activePuzzle.interaction === 'coin_sum') handleSceneAction({ type: 'submit_coins' });
            else handleSceneAction({ type: 'submit_choice', id: answer });
          }}
          onSelectVillager={id => handleSceneAction({ type: 'select_villager', id })}
          onPlaceVillagerAtSlot={index => handleSceneAction({ type: 'place_villager', index })}
          onResetVillage={() => handleSceneAction({ type: 'reset_village' })}
          onAddCoin={value => handleSceneAction({ type: 'add_coin', value })}
          onUndoCoin={() => handleSceneAction({ type: 'undo_coin' })}
          onResetCoins={() => handleSceneAction({ type: 'reset_coins' })}
        />
      )}

      {/* Resume only after a verified ad reward or a completed Brain Challenge. */}
      {route === 'playing' && activePuzzle && !solved && lives === 0 && (
        <NoLivesDialog locale={locale} loading={rewardAdLoading} error={lifeAdError} adsSupported={isAndroidAdMobAvailable()}
          companionSupport={save.settings.companionDialogue !== false && sessionRef.current ? <CompanionMessage id={sessionRef.current.companionId} text={companionLine(sessionRef.current.companionId,activePuzzle.mode,brainChallenge?.phase==='failed'?'miss':brainChallenge?.phase==='next'?'thinking':'empty',locale)} /> : undefined}
          challenge={brainChallenge} onStartChallenge={handleStartBrainChallenge}
          onChallengeAnswer={handleBrainChallengeAnswer} onChallengeNext={handleBrainChallengeNext}
          onChallengeBack={cancelBrainChallenge}
          onWatchAd={() => void handleWatchLifeAd()} onExit={() => exitToRoute('hub')} />
      )}

      {/* The free hint, ad-gated hints and two-ad answer are independent. */}
      {hintsOpen && lives > 0 && activePuzzle && route === 'playing' && !solved && (
        <HintDialog key={activePuzzle.id} puzzle={activePuzzle} locale={locale} progress={hintProgress}
          adsSupported={isAndroidAdMobAvailable()} loading={hintAdLoading} error={hintAdError}
          onWatch={kind => void handleWatchHintReward(kind)}
          onClose={() => {
            if (rewardBusyRef.current) return;
            audioManager.playClick();
            setHintsOpen(false);
          }} />
      )}

      {/* PAUSE MODAL */}
      {paused && lives > 0 && route === 'playing' && (
        <div className="fx-backdrop-in fixed inset-0 z-40 flex items-center justify-center bg-[#1A1238]/65 p-3 sm:p-4">
          <div className="fx-modal-spring relative w-full max-w-[min(320px,calc(100vw-24px))] popup-parchment px-4 sm:px-5 pt-5 pb-6 text-center space-y-3">
            <div className="fx-ribbon-drop relative -mt-12 mb-1 flex justify-center select-none">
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
            {activePuzzle && <PauseQuickActions locale={locale}
              favorite={save.favorites.includes(activePuzzle.id)} muted={save.settings.muted}
              onToggleFavorite={handleToggleFavorite}
              onResetCamera={() => { audioManager.playClick(); setCameraResetSignal(n => n + 1); setPaused(false); }}
              onToggleMute={() => handleUpdateSettings({ muted: !save.settings.muted })} />}
            {sessionRef.current && <button type="button" className="game-btn game-btn-cream companion-pause-talk" onClick={()=>{setPaused(false);emitCompanion('touch');}}>
              {locale==='id-ID'?'Sapa':'Talk to'} {COMPANIONS.find(c=>c.id===sessionRef.current?.companionId)?.name}
            </button>}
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
            <div className="grid grid-cols-[1fr_auto] gap-2.5 pb-1">
              <button
                type="button"
                onClick={() => exitToRoute('hub')}
                className="game-btn game-btn-cream w-full min-h-[48px] rounded-2xl font-extrabold"
              >
                {t(locale, 'action.home')}
              </button>
              <button
                type="button"
                onClick={() => exitToRoute('title')}
                aria-label={t(locale, 'home.home')}
                title={t(locale, 'home.home')}
                className="game-btn game-btn-blue flex h-[48px] w-[48px] items-center justify-center rounded-2xl"
              >
                <Home className="h-5 w-5 stroke-[2.5]" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* VICTORY! RESULT MODAL WITH SUNBURST, CONFETTI, STAR HALOS & SCORE ROLL-UP */}
      {resultModal && activePuzzle && route === 'playing' && (
        <div className="fx-victory-backdrop fixed inset-0 z-40 flex items-center justify-center overflow-hidden p-3 sm:p-4">
          <div className="fx-victory-modal-slam relative w-full max-w-[min(390px,calc(100vw-24px))]">
            {!save.settings.reducedMotion && (
              <>
                <div aria-hidden="true" className="fx-victory-sunburst" />
                <VictoryBurstFx reducedMotion={save.settings.reducedMotion} stars={resultModal.stars} />
              </>
            )}
            <div className="relative z-10 flex max-h-[86dvh] flex-col popup-parchment px-4 sm:px-5 pb-4 sm:pb-5 pt-2 text-center">
              {/* 3 Arched Gleaming Golden Stars ABOVE the ribbon (sequential slam + halo ring!) */}
              <div className="relative -mt-14 sm:-mt-16 shrink-0 flex items-end justify-center gap-1 select-none pointer-events-none">
                <div className="relative flex items-center justify-center">
                  {resultModal.stars >= 1 && !save.settings.reducedMotion && (
                    <span className="fx-star-halo" style={{ '--star-delay': '130ms' } as React.CSSProperties} />
                  )}
                  <img
                    src="./assets/ui/star_gold.png?v=3"
                    alt=""
                    aria-hidden="true"
                    draggable={false}
                    style={{ '--star-rot': '-14deg', '--star-y': '12px', '--star-delay': '130ms' } as React.CSSProperties}
                    className={`fx-star-slam relative h-14 w-14 sm:h-16 sm:w-16 object-contain ${
                      resultModal.stars >= 1 ? '' : 'grayscale opacity-45'
                    }`}
                  />
                </div>
                <div className="relative z-10 -mb-1 flex items-center justify-center">
                  {resultModal.stars >= 2 && !save.settings.reducedMotion && (
                    <span className="fx-star-halo" style={{ '--star-delay': '270ms' } as React.CSSProperties} />
                  )}
                  <img
                    src="./assets/ui/star_gold.png?v=3"
                    alt=""
                    aria-hidden="true"
                    draggable={false}
                    style={{ '--star-rot': '0deg', '--star-y': '-4px', '--star-delay': '270ms' } as React.CSSProperties}
                    className={`fx-star-slam relative h-20 w-20 sm:h-24 sm:w-24 object-contain ${
                      resultModal.stars >= 2 ? '' : 'grayscale opacity-45'
                    }`}
                  />
                </div>
                <div className="relative flex items-center justify-center">
                  {resultModal.stars >= 3 && !save.settings.reducedMotion && (
                    <span className="fx-star-halo" style={{ '--star-delay': '410ms' } as React.CSSProperties} />
                  )}
                  <img
                    src="./assets/ui/star_gold.png?v=3"
                    alt=""
                    aria-hidden="true"
                    draggable={false}
                    style={{ '--star-rot': '14deg', '--star-y': '12px', '--star-delay': '410ms' } as React.CSSProperties}
                    className={`fx-star-slam relative h-14 w-14 sm:h-16 sm:w-16 object-contain ${
                      resultModal.stars >= 3 ? '' : 'grayscale opacity-45'
                    }`}
                  />
                </div>
              </div>

              {/* Arched Golden Ribbon Banner + Red Circular Close X (unclipped!) */}
              <div className="fx-ribbon-drop relative -mt-2 shrink-0 flex items-center justify-center select-none">
                <div className="relative flex w-full max-w-[330px] items-center justify-center pointer-events-none">
                  <img
                    src="./assets/ui/ribbon_gold_modal.png?v=3"
                    alt=""
                    aria-hidden="true"
                    draggable={false}
                    className="w-full h-auto max-h-[86px] object-contain drop-shadow-[0_6px_10px_rgba(16,10,38,0.45)]"
                  />
                  <h2 className="popup-text-gold absolute inset-0 flex items-center justify-center -translate-y-[10%] text-[24px] sm:text-[28px] font-bold tracking-wider uppercase">
                  {t(locale, 'result.victory')}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => exitToRoute('hub')}
                  aria-label={t(locale, 'action.close')}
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
                {/* Hero Golden Trophy with impact slam + sparkle accents */}
                <div className="relative flex items-center justify-center">
                  {!save.settings.reducedMotion && (
                    <>
                      <img
                        src="./assets/ui/sparkles_gold.png?v=3"
                        alt=""
                        aria-hidden="true"
                        draggable={false}
                        className="fx-twinkle pointer-events-none absolute -top-1 left-[18%] h-8 w-8 object-contain"
                      />
                      <img
                        src="./assets/ui/sparkles_gold.png?v=3"
                        alt=""
                        aria-hidden="true"
                        draggable={false}
                        className="fx-twinkle-slow pointer-events-none absolute bottom-1 right-[18%] h-7 w-7 -scale-x-100 object-contain"
                      />
                    </>
                  )}
                  <img
                    src="./assets/ui/victory_trophy.png?v=3"
                    alt=""
                    aria-hidden="true"
                    draggable={false}
                    className="fx-trophy-slam h-28 sm:h-32 w-auto select-none object-contain"
                  />
                </div>

              {/* Reward Tray (real earned Score with smooth roll-up, Stars, Attempts/Best) */}
              <div className="popup-well fx-chip-pop mt-1 flex items-center justify-around px-3 py-2.5" style={{ '--chip-delay': '220ms' } as React.CSSProperties}>
                <div className="flex flex-col items-center gap-0.5">
                  <img
                    src="./assets/ui/icon_coins.png?v=3"
                    alt=""
                    aria-hidden="true"
                    draggable={false}
                    className="h-10 w-10 object-contain drop-shadow-[0_2px_3px_rgba(40,26,10,0.28)]"
                  />
                  <span className="game-text-outline-sm text-sm font-bold tabular-nums">
                    <AnimatedScore value={resultModal.score} reducedMotion={save.settings.reducedMotion} />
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
                  <span className={`game-text-outline-sm text-sm font-bold tabular-nums ${resultModal.isNewBest ? 'fx-correct-pop text-[#FFE46B]' : ''}`}>
                    {resultModal.isNewBest ? t(locale, 'result.best') : `${attempts} ${t(locale, 'result.try_count')}`}
                  </span>
                </div>
              </div>

              {/* Medal Badge: LEVEL X COMPLETED */}
              <div className="fx-chip-pop mt-2.5 flex justify-center" style={{ '--chip-delay': '320ms' } as React.CSSProperties}>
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
                      {t(locale, 'stats.level').toUpperCase()} {activePuzzle.levelNumber}
                    </div>
                    <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#6A578D]">
                      {t(locale, 'result.completed')} · {elapsedSec}s
                    </div>
                  </div>
                </div>
              </div>

              {save.settings.companionDialogue !== false && <CompanionMessage id={resultModal.companionId}
                text={companionLine(resultModal.companionId,activePuzzle.mode,resultModal.newCompanionMemories.length?'memory':'win',locale)} />}
              {resultModal.newCompanionMemories.length > 0 && <div className="companion-memory-notice fx-chip-pop" style={{ '--chip-delay': '380ms' } as React.CSSProperties}>
                <img src="./assets/ui/journey/history_book.webp" alt="" />
                <span>{locale==='id-ID'?'Kenangan baru tersimpan':'New memories saved'} · {resultModal.newCompanionMemories.length}</span>
              </div>}

              {resultModal.newAchievements.length > 0 && (
                <div className="fx-shimmer-host fx-chip-pop mt-2 rounded-xl border-2 border-[#25AE28] bg-[#E5FCEF] px-3 py-1.5 text-xs font-extrabold text-[#169B4D]" style={{ '--chip-delay': '420ms' } as React.CSSProperties}>
                  {t(locale, 'result.achievement_unlocked')}
                </div>
              )}

              {/* Compact Visual Learning Explanation */}
              <div className="popup-well fx-chip-pop mt-2.5 p-3 text-left space-y-1" style={{ '--chip-delay': '460ms' } as React.CSSProperties}>
                <div className="font-display text-xs font-bold uppercase tracking-wider text-[#6A578D]">
                  {t(locale, 'result.why_worked')} — {resultModal.phrase}
                </div>
                <SolvedPuzzleWalkthrough puzzle={activePuzzle} locale={locale} submitted={attemptSim?.correct ? attemptSim.answer : undefined} />
              </div>

              </div>

              {/* Bottom Action Buttons (pinned below scroll area): wide glossy green NEXT + square gold Retry button */}
              <div className="fx-chip-pop mt-3 shrink-0 flex items-center gap-2.5 px-1 pb-2" style={{ '--chip-delay': '360ms' } as React.CSSProperties}>
                <button
                  onClick={handleNextLevel}
                  className="fx-shimmer-host btn-bevel-green flex min-h-[54px] flex-1 items-center justify-center px-6 py-2"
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
                    questionRotation.replay(activePuzzle, playStyle);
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

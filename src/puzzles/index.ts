import { WORLDS, WORLD_BY_ID, DIFFICULTY_TIERS } from '../core/catalog';
import { puzzleLives, type PuzzleLifeRecord, type PuzzleLifeStore } from '../core/puzzleLives';
import { createSeededRng, getDailySeed, getTodayDateKey, hashString, shuffleWithRng } from '../core/rng';
import { EvaluationResult, LocaleCode, PuzzleInstance, PuzzleModeId, SaveDataV1 } from '../core/types';
import { generateBalanceMaster } from './engines/balanceMaster';
import { generateCubeFactory } from './engines/cubeFactory';
import { generateHappyMarket } from './engines/happyMarket';
import { generateLittleDetective } from './engines/littleDetective';
import { evaluateVillageClue, generateLogicVillage } from './engines/logicVillage';
import { generateNumberTower } from './engines/numberTower';
import { generatePuzzleTrain } from './engines/puzzleTrain';
import { generateShapeMystery } from './engines/shapeMystery';
import { generateSmartDelivery } from './engines/smartDelivery';
import { generateWordGarden } from './engines/wordGarden';

export const CAMPAIGN_LEVELS_PER_MODE = 30;
export const TOTAL_CAMPAIGN_LEVELS = WORLDS.length * CAMPAIGN_LEVELS_PER_MODE; // 300

export function generatePuzzle(
  mode: PuzzleModeId,
  levelNumber: number,
  locale: LocaleCode = 'en-US',
  customSeed?: number,
): PuzzleInstance {
  switch (mode) {
    case 'number_tower':
      return generateNumberTower(levelNumber, locale, customSeed);
    case 'balance_master':
      return generateBalanceMaster(levelNumber, locale, customSeed);
    case 'puzzle_train':
      return generatePuzzleTrain(levelNumber, locale, customSeed);
    case 'logic_village':
      return generateLogicVillage(levelNumber, locale, customSeed);
    case 'happy_market':
      return generateHappyMarket(levelNumber, locale, customSeed);
    case 'cube_factory':
      return generateCubeFactory(levelNumber, locale, customSeed);
    case 'word_garden':
      return generateWordGarden(levelNumber, locale, customSeed);
    case 'little_detective':
      return generateLittleDetective(levelNumber, locale, customSeed);
    case 'smart_delivery':
      return generateSmartDelivery(levelNumber, locale, customSeed);
    case 'shape_mystery':
      return generateShapeMystery(levelNumber, locale, customSeed);
  }
}

export function generateDailyPuzzle(locale: LocaleCode = 'en-US', dateKey = getTodayDateKey()): PuzzleInstance {
  const seed = getDailySeed(dateKey);
  const modeIndex = seed % WORLDS.length;
  const mode = WORLDS[modeIndex].id;
  const lvl = 6 + (seed % 18);
  return generatePuzzle(mode, lvl, locale, seed);
}

export function generateMixedChallenge(locale: LocaleCode = 'en-US', seed = hashString(`mix-${Date.now()}`)): PuzzleInstance[] {
  return shuffleWithRng(createSeededRng(seed), WORLDS).slice(0,5).map((world, i) =>
    generatePuzzle(world.id, 4 + i * 4, locale, seed + i * 997),
  );
}

export function evaluateAnswer(puzzle: PuzzleInstance, rawAnswer: string, locale: LocaleCode): EvaluationResult {
  const isId = locale === 'id-ID';
  const normalized = rawAnswer.trim();

  if (puzzle.mode === 'logic_village' && puzzle.payload.clues) {
    const order = normalized.split(',').filter(Boolean);
    const allSatisfied =
      order.length === (puzzle.payload.villagers?.length ?? 0) &&
      puzzle.payload.clues.every((c) => evaluateVillageClue(c, order));
    if (allSatisfied) {
      return {
        correct: true,
        message: isId ? 'Semua petunjuk menyala hijau!' : 'Every village clue glows green!',
      };
    }
    return {
      correct: false,
      message: isId
        ? 'Beberapa petunjuk belum terpenuhi. Cek indikator warna di atas.'
        : 'A clue is still unsatisfied — check the indicators above.',
    };
  }

  const valid =
    normalized === puzzle.correctAnswer ||
    Boolean(puzzle.alternativeAnswers?.includes(normalized));

  return {
    correct: valid,
    message: valid
      ? isId
        ? 'Tepat sekali!'
        : 'Spot on!'
      : isId
        ? 'Belum tepat — coba periksa kembali.'
        : 'Not quite yet — take another peek.',
  };
}

export type PuzzleAttemptResult =
  | { status: 'blocked'; life: PuzzleLifeRecord }
  | { status: 'evaluated'; evaluation: EvaluationResult; life: PuzzleLifeRecord; attempts: number };

/**
 * Shared submission gate for every play style and interaction. Exhausted
 * puzzles are rejected before the answer is evaluated, even if it is correct.
 * Wrong answers are persisted synchronously before any visual/audio feedback.
 */
export function submitPuzzleAttempt(
  puzzle: PuzzleInstance,
  rawAnswer: string,
  locale: LocaleCode,
  store: PuzzleLifeStore = puzzleLives,
): PuzzleAttemptResult {
  const before = store.get(puzzle.id);
  if (before.lives === 0) return { status: 'blocked', life: before };

  const evaluation = evaluateAnswer(puzzle, rawAnswer, locale);
  return {
    status: 'evaluated',
    evaluation,
    life: evaluation.correct ? before : store.lose(puzzle.id),
    attempts: before.wrongAttempts + 1,
  };
}

/**
 * Adaptive difficulty recommendation based gently on recent player accuracy.
 * Never punishes or locks players out.
 */
export function getAdaptiveLevelRecommendation(save: SaveDataV1, mode: PuzzleModeId): number {
  const recent = save.history.filter(h => h.mode === mode).slice(0, 6);
  if (!recent.length) {
    const skill = save.skillStats[WORLD_BY_ID[mode].skill];
    return skill.solved >= 4 && skill.recentAccuracy >= 85 ? 6 : 1;
  }
  // The actual tiers vary with the rotation. Anchor the next choice to
  // several results so that one unusually difficult card cannot set the pace.
  const mean = recent.reduce((sum,h) => sum + Math.max(0, DIFFICULTY_TIERS.indexOf(h.difficulty)), 0) / recent.length;
  const perfect = recent.slice(0,3).filter(h => h.attempts === 1 && !h.hintsUsed && h.stars === 3);
  const struggled = recent.slice(0,2).filter(h => h.attempts >= 3 || h.hintsUsed >= 2 || h.stars === 1);
  const step = perfect.length === 3 ? 1 : struggled.length === 2 ? -1 : 0;
  return 1 + 5 * Math.min(5, Math.max(0, Math.round(mean) + step));
}

export function calculateStarsAndScore(
  puzzle: PuzzleInstance,
  attempts: number,
  hintsUsed: number,
  elapsedSec: number,
  showTimer: boolean,
  answerUnlocked = false,
): { score: number; stars: number } {
  const { basePoints, hintPenalty, timeBonusMax } = puzzle.scoringRule;
  const attemptPenalty = Math.max(0, attempts - 1) * 15;
  // Never punish timer-free players; award calm bonus if timer is hidden or fast
  const timeBonus = showTimer
    ? Math.max(0, Math.round(timeBonusMax * (1 - elapsedSec / 120)))
    : Math.round(timeBonusMax * 0.5);
  const rawScore = Math.max(40, basePoints - hintsUsed * hintPenalty - attemptPenalty + timeBonus);

  let stars = 3;
  if (answerUnlocked || hintsUsed >= 3 || attempts >= 4) stars = 1;
  else if (hintsUsed >= 1 || attempts >= 2) stars = 2;

  return { score: rawScore, stars };
}

export { evaluateVillageClue };

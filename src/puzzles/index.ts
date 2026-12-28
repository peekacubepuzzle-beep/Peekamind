import { WORLDS } from '../core/catalog';
import { getDailySeed, getTodayDateKey, hashString } from '../core/rng';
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
  return [0, 3, 5, 7, 9].map((idx, i) =>
    generatePuzzle(WORLDS[(idx + (seed % 3)) % WORLDS.length].id, 4 + i * 4, locale, seed + i * 997),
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

/**
 * Adaptive difficulty recommendation based gently on recent player accuracy.
 * Never punishes or locks players out.
 */
export function getAdaptiveLevelRecommendation(save: SaveDataV1, mode: PuzzleModeId): number {
  let highest = 0;
  for (const key of Object.keys(save.levelProgress)) {
    if (key.startsWith(`${mode}:`)) {
      const n = Number(key.split(':')[1]);
      if (n > highest && n <= CAMPAIGN_LEVELS_PER_MODE) highest = n;
    }
  }
  return Math.min(CAMPAIGN_LEVELS_PER_MODE, highest + 1);
}

export function calculateStarsAndScore(
  puzzle: PuzzleInstance,
  attempts: number,
  hintsUsed: number,
  elapsedSec: number,
  showTimer: boolean,
): { score: number; stars: number } {
  const { basePoints, hintPenalty, timeBonusMax } = puzzle.scoringRule;
  const attemptPenalty = Math.max(0, attempts - 1) * 15;
  // Never punish timer-free players; award calm bonus if timer is hidden or fast
  const timeBonus = showTimer
    ? Math.max(0, Math.round(timeBonusMax * (1 - elapsedSec / 120)))
    : Math.round(timeBonusMax * 0.5);
  const rawScore = Math.max(40, basePoints - hintsUsed * hintPenalty - attemptPenalty + timeBonus);

  let stars = 3;
  if (hintsUsed >= 3 || attempts >= 4) stars = 1;
  else if (hintsUsed >= 1 || attempts >= 2) stars = 2;

  return { score: rawScore, stars };
}

export { evaluateVillageClue };

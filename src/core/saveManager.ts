import { ACHIEVEMENTS, COMPANIONS, WORLD_BY_ID } from './catalog';
import { getTodayDateKey, hashString } from './rng';
import {
  CompletionHistoryItem,
  GameSettings,
  PlayStyle,
  PuzzleModeId,
  SaveDataV1,
  SkillDomain,
} from './types';

const SAVE_KEY = 'peekamind_save_v1';
const BACKUP_KEY = 'peekamind_save_v1_backup';

export function createDefaultSettings(): GameSettings {
  return {
    locale: 'en-US',
    musicVolume: 0.35,
    sfxVolume: 0.7,
    muted: false,
    haptics: true,
    reducedMotion:
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
    highContrast: false,
    colorblindPatterns: false,
    largeText: false,
    showTimer: false,
    leftHandedHud: false,
    analyticsOptIn: false,
    remindersOptIn: false,
    graphicsQuality: 'auto',
  };
}

export function createDefaultSave(): SaveDataV1 {
  const base: SaveDataV1 = {
    schemaVersion: 1,
    checksum: '',
    updatedAt: Date.now(),
    playerName: 'Explorer',
    selectedCompanion: 'piko',
    selectedCosmetic: 'none',
    onboardingDone: false,
    xp: 0,
    totalScore: 0,
    favorites: [],
    levelProgress: {},
    dailyHistory: {},
    currentStreak: 0,
    longestStreak: 0,
    lastDailyDate: null,
    unlockedAchievements: [],
    history: [],
    skillStats: {
      pattern: { solved: 0, perfect: 0, recentAccuracy: 100 },
      logic: { solved: 0, perfect: 0, recentAccuracy: 100 },
      numbers: { solved: 0, perfect: 0, recentAccuracy: 100 },
      word: { solved: 0, perfect: 0, recentAccuracy: 100 },
      spatial: { solved: 0, perfect: 0, recentAccuracy: 100 },
    },
    settings: createDefaultSettings(),
  };
  base.checksum = computeChecksum(base);
  return base;
}

function computeChecksum(data: SaveDataV1): string {
  const payload = JSON.stringify({
    v: data.schemaVersion,
    xp: data.xp,
    ts: data.totalScore,
    lp: Object.keys(data.levelProgress).length,
    ua: data.unlockedAchievements.length,
    sc: data.selectedCompanion,
  });
  return hashString(payload).toString(16);
}

function migrateSave(raw: unknown): SaveDataV1 {
  if (!raw || typeof raw !== 'object') {
    return createDefaultSave();
  }
  const obj = raw as Partial<SaveDataV1>;
  const defaults = createDefaultSave();
  const merged: SaveDataV1 = {
    ...defaults,
    ...obj,
    schemaVersion: 1,
    levelProgress: obj.levelProgress && typeof obj.levelProgress === 'object' ? obj.levelProgress : {},
    dailyHistory: obj.dailyHistory && typeof obj.dailyHistory === 'object' ? obj.dailyHistory : {},
    favorites: Array.isArray(obj.favorites) ? obj.favorites : [],
    unlockedAchievements: Array.isArray(obj.unlockedAchievements) ? obj.unlockedAchievements : [],
    history: Array.isArray(obj.history) ? obj.history.slice(0, 120) : [],
    skillStats: {
      pattern: obj.skillStats?.pattern ?? defaults.skillStats.pattern,
      logic: obj.skillStats?.logic ?? defaults.skillStats.logic,
      numbers: obj.skillStats?.numbers ?? defaults.skillStats.numbers,
      word: obj.skillStats?.word ?? defaults.skillStats.word,
      spatial: obj.skillStats?.spatial ?? defaults.skillStats.spatial,
    },
    settings: {
      ...createDefaultSettings(),
      ...(obj.settings ?? {}),
    },
  };
  merged.checksum = computeChecksum(merged);
  return merged;
}

export function loadSave(): SaveDataV1 {
  if (typeof window === 'undefined') return createDefaultSave();
  try {
    const raw = window.localStorage.getItem(SAVE_KEY);
    if (raw) {
      return migrateSave(JSON.parse(raw));
    }
  } catch {
    try {
      const backup = window.localStorage.getItem(BACKUP_KEY);
      if (backup) {
        return migrateSave(JSON.parse(backup));
      }
    } catch {
      // Fall back to fresh default save
    }
  }
  return createDefaultSave();
}

export function persistSave(save: SaveDataV1): void {
  if (typeof window === 'undefined') return;
  try {
    const next: SaveDataV1 = {
      ...save,
      updatedAt: Date.now(),
      checksum: computeChecksum(save),
    };
    const serialized = JSON.stringify(next);
    const existing = window.localStorage.getItem(SAVE_KEY);
    if (existing) {
      window.localStorage.setItem(BACKUP_KEY, existing);
    }
    window.localStorage.setItem(SAVE_KEY, serialized);
  } catch {
    // Gracefully ignore storage quota issues
  }
}

export function clearLocalSave(): SaveDataV1 {
  if (typeof window !== 'undefined') {
    window.localStorage.removeItem(SAVE_KEY);
    window.localStorage.removeItem(BACKUP_KEY);
  }
  return createDefaultSave();
}

export function getTotalStars(save: SaveDataV1): number {
  return Object.values(save.levelProgress).reduce((sum, r) => sum + (r.stars || 0), 0);
}

export function getCompletedCount(save: SaveDataV1): number {
  return Object.keys(save.levelProgress).length;
}

export function getPlayerLevel(xp: number): { level: number; currentXp: number; nextLevelXp: number } {
  let level = 1;
  let remaining = xp;
  let req = 150;
  while (remaining >= req) {
    remaining -= req;
    level += 1;
    req = Math.round(req * 1.25);
  }
  return { level, currentXp: remaining, nextLevelXp: req };
}

export function isCompanionUnlocked(save: SaveDataV1, companionId: string): boolean {
  const c = COMPANIONS.find((item) => item.id === companionId);
  if (!c) return false;
  const stars = getTotalStars(save);
  return stars >= c.unlockStars || save.xp >= c.unlockXp;
}

function daysBetween(prevDate: string, currDate: string): number {
  const a = new Date(`${prevDate}T00:00:00Z`).getTime();
  const b = new Date(`${currDate}T00:00:00Z`).getTime();
  return Math.round((b - a) / 86400000);
}

export interface RecordCompletionInput {
  puzzleId: string;
  mode: PuzzleModeId;
  levelNumber: number;
  difficulty: CompletionHistoryItem['difficulty'];
  score: number;
  stars: number;
  timeSec: number;
  hintsUsed: number;
  attempts: number;
  playStyle: PlayStyle;
  isDaily?: boolean;
}

export function recordLevelCompletion(
  prev: SaveDataV1,
  input: RecordCompletionInput,
): { next: SaveDataV1; newAchievements: string[]; isNewBest: boolean } {
  const key = `${input.mode}:${input.levelNumber}`;
  const existing = prev.levelProgress[key];
  const isNewBest = !existing || input.score > existing.bestScore;
  const clampedStars = Math.max(1, Math.min(3, input.stars));

  const nextLevelProgress = {
    ...prev.levelProgress,
    [key]: {
      stars: existing ? Math.max(existing.stars, clampedStars) : clampedStars,
      bestScore: existing ? Math.max(existing.bestScore, input.score) : input.score,
      bestTimeSec: existing ? Math.min(existing.bestTimeSec, input.timeSec) : input.timeSec,
      attempts: (existing?.attempts ?? 0) + input.attempts,
      hintsUsed: Math.min(existing?.hintsUsed ?? 99, input.hintsUsed),
      completedAt: Date.now(),
    },
  };

  const skill: SkillDomain = WORLD_BY_ID[input.mode].skill;
  const prevSkill = prev.skillStats[skill];
  const attemptAccuracy = Math.max(40, Math.round(100 / Math.max(1, input.attempts)));
  const nextSkillStats = {
    ...prev.skillStats,
    [skill]: {
      solved: prevSkill.solved + 1,
      perfect: prevSkill.perfect + (input.attempts === 1 ? 1 : 0),
      recentAccuracy: Math.round(prevSkill.recentAccuracy * 0.7 + attemptAccuracy * 0.3),
    },
  };

  // Daily puzzle streak (optional, never punishes or removes past rewards)
  let nextStreak = prev.currentStreak;
  let nextLongest = prev.longestStreak;
  let nextLastDaily = prev.lastDailyDate;
  const nextDailyHistory = { ...prev.dailyHistory };

  if (input.isDaily) {
    const today = getTodayDateKey();
    if (!nextDailyHistory[today]) {
      nextDailyHistory[today] = {
        score: input.score,
        stars: clampedStars,
        completedAt: Date.now(),
      };
      if (!prev.lastDailyDate) {
        nextStreak = 1;
      } else {
        const diff = daysBetween(prev.lastDailyDate, today);
        if (diff === 1) nextStreak = prev.currentStreak + 1;
        else if (diff > 1) nextStreak = 1;
      }
      nextLongest = Math.max(nextLongest, nextStreak);
      nextLastDaily = today;
    } else if (input.score > nextDailyHistory[today].score) {
      nextDailyHistory[today] = {
        score: input.score,
        stars: Math.max(nextDailyHistory[today].stars, clampedStars),
        completedAt: Date.now(),
      };
    }
  }

  const historyItem: CompletionHistoryItem = {
    id: `${Date.now()}-${Math.floor(Math.random() * 10000)}`,
    puzzleId: input.puzzleId,
    mode: input.mode,
    levelNumber: input.levelNumber,
    difficulty: input.difficulty,
    score: input.score,
    stars: clampedStars,
    timeSec: input.timeSec,
    hintsUsed: input.hintsUsed,
    attempts: input.attempts,
    playStyle: input.playStyle,
    completedAt: Date.now(),
  };

  // Deduplicate rapid double-recording of same puzzle within 1.5s
  const last = prev.history[0];
  if (last && last.puzzleId === input.puzzleId && Date.now() - last.completedAt < 1500) {
    return { next: prev, newAchievements: [], isNewBest: false };
  }

  const xpGain = Math.round(25 + clampedStars * 15 + (existing ? 5 : 20));
  const next: SaveDataV1 = {
    ...prev,
    xp: prev.xp + xpGain,
    totalScore: prev.totalScore + (existing ? Math.max(0, input.score - existing.bestScore) : input.score),
    levelProgress: nextLevelProgress,
    dailyHistory: nextDailyHistory,
    currentStreak: nextStreak,
    longestStreak: nextLongest,
    lastDailyDate: nextLastDaily,
    skillStats: nextSkillStats,
    history: [historyItem, ...prev.history].slice(0, 120),
  };

  // Check achievements
  const newAchievements: string[] = [];
  const totalCompleted = getCompletedCount(next);
  const totalStars = getTotalStars(next);
  const worldsTouched = new Set(Object.keys(next.levelProgress).map((k) => k.split(':')[0])).size;
  const zenSolved = next.history.filter((h) => h.playStyle === 'zen').length;
  const hintsCount = next.history.filter((h) => h.hintsUsed > 0).length;
  const towerSolved = Object.keys(next.levelProgress).filter((k) => k.startsWith('number_tower:')).length;
  const detSolved = Object.keys(next.levelProgress).filter((k) => k.startsWith('little_detective:')).length;
  const dailyCount = Object.keys(next.dailyHistory).length;

  const progressMap: Record<string, number> = {
    first_aha: totalCompleted,
    curious_ten: totalCompleted,
    fifty_sparks: totalCompleted,
    world_traveler: worldsTouched,
    all_worlds: worldsTouched,
    star_collector: totalStars,
    no_rush_zen: zenSolved,
    daily_spark: dailyCount,
    streak_3: next.longestStreak,
    hint_learner: hintsCount,
    tower_architect: towerSolved,
    sharp_detective: detSolved,
  };

  const unlockedSet = new Set(next.unlockedAchievements);
  let bonusXp = 0;
  for (const ach of ACHIEVEMENTS) {
    if (!unlockedSet.has(ach.id) && (progressMap[ach.id] ?? 0) >= ach.target) {
      unlockedSet.add(ach.id);
      newAchievements.push(ach.id);
      bonusXp += ach.rewardXp;
    }
  }
  next.unlockedAchievements = Array.from(unlockedSet);
  next.xp += bonusXp;
  next.checksum = computeChecksum(next);

  persistSave(next);
  return { next, newAchievements, isNewBest };
}

export function exportSaveAsJson(save: SaveDataV1): string {
  return JSON.stringify(save, null, 2);
}

import { ACHIEVEMENTS, ARENAS, COMPANIONS, COSMETICS, WORLDS, WORLD_BY_ID } from './catalog';
import { getTodayDateKey, hashString } from './rng';
import { completeCompanionAdventure, sanitizeCompanionMemories, type CompanionMemoryKey } from './companionAdventure';
import {
  CompletionHistoryItem,
  CompanionId,
  CosmeticId,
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
    companionDialogue: true,
    selectedArena: 'classic',
    graphicsQuality: 'auto',
  };
}

export function createDefaultSave(): SaveDataV1 {
  const base: SaveDataV1 = {
    schemaVersion: 1,
    checksum: '',
    updatedAt: Date.now(),
    playerName: 'Explorer',
    adUnlockedCompanions: [],
    selectedCompanion: 'piko',
    companionMemories: {},
    selectedCosmetic: 'none',
    unlockedCosmetics: ['none'],
    onboardingDone: false,
    xp: 0,
    totalScore: 0,
    favorites: [],
    levelProgress: {},
    completionStats: { total: 0, byWorld: {} },
    starLedger: { revision: 2, total: 0, base: 0, legacyBest: {}, awards: {} },
    dailyHistory: {},
    currentStreak: 0,
    longestStreak: 0,
    lastDailyDate: null,
    unlockedAchievements: [],
    achievementCounters: { zenWins: 0, hintedWins: 0 },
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
    companionMemories: sanitizeCompanionMemories(obj.companionMemories),
    levelProgress: obj.levelProgress && typeof obj.levelProgress === 'object' ? obj.levelProgress : {},
    dailyHistory: obj.dailyHistory && typeof obj.dailyHistory === 'object' ? obj.dailyHistory : {},
    favorites: Array.isArray(obj.favorites) ? obj.favorites : [],
    unlockedCosmetics: Array.isArray(obj.unlockedCosmetics) ? obj.unlockedCosmetics.filter(id => COSMETICS.some(c => c.id === id)) : [],
    adUnlockedCompanions: Array.isArray(obj.adUnlockedCompanions) ? obj.adUnlockedCompanions.filter((id): id is SaveDataV1['selectedCompanion'] => COMPANIONS.some(c => c.id === id)) : [],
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
      selectedArena: ARENAS.some((a) => a.id === obj.settings?.selectedArena)
        ? obj.settings!.selectedArena
        : 'classic',
    },
  };
  // Old saves only retain 120 history entries. Recover a conservative lower
  // bound and keep every previously credited star and unlocked achievement.
  merged.completionStats = recoverCompletionStats(obj, merged);
  merged.starLedger = recoverStarLedger(obj, merged);
  merged.unlockedCosmetics = collectUnlockedCosmetics(merged);
  merged.achievementCounters = getHabitBadgeCounters(merged);
  const known = new Set(merged.unlockedAchievements);
  const progress = getAchievementProgress(merged);
  for (const achievement of ACHIEVEMENTS) {
    if (!known.has(achievement.id) && (progress[achievement.id] ?? 0) >= achievement.target) {
      known.add(achievement.id);
      merged.xp += achievement.rewardXp;
    }
  }
  merged.unlockedAchievements = Array.from(known);
  merged.checksum = computeChecksum(merged);
  return merged;
}

export function loadSave(): SaveDataV1 {
  if (typeof window === 'undefined') return createDefaultSave();
  const decode = (raw: string) => {
    const data: unknown = JSON.parse(raw);
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Invalid save');
    return migrateSave(data);
  };
  try {
    const raw = window.localStorage.getItem(SAVE_KEY);
    if (raw) {
      const migrated = decode(raw);
      // Persist the migration once, including newly earned badges and XP.
      // A storage failure must not discard the recovered in-memory progress.
      if (JSON.stringify(migrated) !== raw) {
        try {
          window.localStorage.setItem(BACKUP_KEY, raw);
          window.localStorage.setItem(SAVE_KEY, JSON.stringify(migrated));
        } catch { /* Recovered save remains usable in this session. */ }
      }
      return migrated;
    }
  } catch { /* Try the backup if the primary is invalid or missing. */ }
  try {
    const backup = window.localStorage.getItem(BACKUP_KEY);
    if (backup) {
      const migrated = decode(backup);
      try { window.localStorage.setItem(SAVE_KEY, JSON.stringify(migrated)); } catch { /* Preserve backup. */ }
      return migrated;
    }
  } catch { /* Fall back to fresh default save. */ }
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

function naturalCount(value: unknown): number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : 0;
}

function recoverCompletionStats(raw: Partial<SaveDataV1>, save: SaveDataV1): NonNullable<SaveDataV1['completionStats']> {
  const stored = raw.completionStats;
  const byWorld: NonNullable<SaveDataV1['completionStats']>['byWorld'] = {};
  const legacy: Record<string, number> = {};
  const history: Record<string, number> = {};
  for (const key of Object.keys(save.levelProgress)) {
    const mode = key.split(':')[0];
    if (WORLD_BY_ID[mode as PuzzleModeId]) legacy[mode] = (legacy[mode] ?? 0) + 1;
  }
  for (const item of save.history) {
    if (WORLD_BY_ID[item.mode]) history[item.mode] = (history[item.mode] ?? 0) + 1;
  }
  for (const mode of Object.keys(WORLD_BY_ID) as PuzzleModeId[]) {
    const count = Math.max(naturalCount(stored?.byWorld?.[mode]), legacy[mode] ?? 0, history[mode] ?? 0);
    if (count) byWorld[mode] = count;
  }
  // The old engine already counted every successful run by skill, even
  // when multiple questions used one level slot or history was truncated.
  let skillTotal = 0;
  for (const skill of Object.keys(save.skillStats) as SkillDomain[]) {
    const worlds = WORLDS.filter(w => w.skill === skill);
    const solved = naturalCount(save.skillStats[skill]?.solved);
    // Each legacy win wrote at least one world slot. If exactly one world
    // in the skill has evidence, its lifetime total can be attributed there.
    const touched = worlds.filter(w => (byWorld[w.id] ?? 0) > 0);
    const soleWorld = worlds.length === 1 ? worlds[0] : touched.length === 1 ? touched[0] : undefined;
    if (soleWorld && solved > (byWorld[soleWorld.id] ?? 0)) byWorld[soleWorld.id] = solved;
    skillTotal += Math.max(solved, worlds.reduce((sum, w) => sum + (byWorld[w.id] ?? 0), 0));
  }
  const total = Math.max(naturalCount(stored?.total), Object.keys(save.levelProgress).length,
    save.history.length, Object.keys(save.dailyHistory).length, skillTotal);
  return { total, byWorld };
}

// Rotation codes identify the content across modes, language and displayed
// campaign rank, even if an older engine used a different level in its ID.
function starIdentity(mode: PuzzleModeId, puzzleId: string): string {
  const code = puzzleId.startsWith(`${mode}:`) && puzzleId.match(/:bank1:(\d+)$/)?.[1];
  return code ? `${mode}|${mode}:bank1:${code}` : `${mode}|${puzzleId}`;
}

function canonicalStarKey(key: string) {
  const sep = key.indexOf('|');
  return sep > 0 ? starIdentity(key.slice(0, sep) as PuzzleModeId, key.slice(sep + 1)) : key;
}

const bestStars = (value: unknown) => Math.min(3, naturalCount(value));
const sumStars = (values: Record<string, number>) => Object.values(values).reduce((sum, value) => sum + naturalCount(value), 0);

function recoverStarLedger(raw: Partial<SaveDataV1>, save: SaveDataV1): NonNullable<SaveDataV1['starLedger']> {
  const old = raw.starLedger;
  const valid = old && Number.isSafeInteger(old.base) && old.base >= 0 &&
    old.legacyBest && typeof old.legacyBest === 'object' && old.awards && typeof old.awards === 'object';
  if (valid && old.revision === 2) {
    // Recalculate the cached total when reading from disk, never each frame.
    return { ...old, total: naturalCount(old.base) + sumStars(old.awards) };
  }
  const known: Record<string, number> = {};
  const linkedSlots = new Set<string>();
  const note = (id: string, stars: unknown) => { known[id] = Math.max(known[id] ?? 0, bestStars(stars)); };
  // Non-campaign records contain an exact puzzle ID, even after the
  // corresponding completion has disappeared from the recent history.
  for (const [slot, record] of Object.entries(save.levelProgress)) {
    const match = slot.match(/^([^:]+):practice:(.+)$/);
    if (match && WORLD_BY_ID[match[1] as PuzzleModeId]) {
      note(starIdentity(match[1] as PuzzleModeId, match[2]), record.stars);
      linkedSlots.add(slot);
    }
  }
  for (const h of save.history) {
    if (typeof h.puzzleId !== 'string' || !WORLD_BY_ID[h.mode]) continue;
    note(starIdentity(h.mode, h.puzzleId), h.stars);
    linkedSlots.add(`${h.mode}:${h.levelNumber}`);
  }
  const legacyTotal = Object.values(save.levelProgress).reduce((sum, r) => sum + naturalCount(r.stars), 0);
  const previousTotal = valid ? old.base + sumStars(old.awards) : legacyTotal;
  if (valid) {
    // A positive award proves the player reached that combined best.
    for (const [id, award] of Object.entries(old.awards)) {
      if (bestStars(award) > 0) note(canonicalStarKey(id), bestStars(old.legacyBest[id]) + bestStars(award));
    }
  }
  const unlinked = valid ? 0 : Object.entries(save.levelProgress).reduce((sum, [slot, record]) =>
    sum + (linkedSlots.has(slot) ? 0 : naturalCount(record.stars)), 0);
  // Recover distinct results when older saves only credited the best of a
  // reused slot. Keep previous credits even when attribution is incomplete.
  const base = Math.max(previousTotal, sumStars(known) + unlinked);
  const legacyBest = { ...known };
  if (valid) {
    for (const [id, stars] of Object.entries(old.legacyBest)) {
      const key = canonicalStarKey(id);
      // When old history is gone, retain the previous replay protection.
      if (!(key in known)) legacyBest[key] = Math.max(legacyBest[key] ?? 0, bestStars(stars));
    }
  }
  return { revision: 2, base, total: base, legacyBest, awards: {} };
}

export function getTotalStars(save: SaveDataV1): number {
  const ledger = save.starLedger;
  return ledger?.revision === 2 && Number.isSafeInteger(ledger.total) && ledger.total! >= 0
    ? ledger.total! : recoverStarLedger(save, save).total!;
}

export function getCompletedCount(save: SaveDataV1): number {
  return save.completionStats?.total ?? recoverCompletionStats(save, save).total;
}

export function getCosmeticProgress(save: SaveDataV1, id: CosmeticId) {
  const cosmetic = COSMETICS.find(item => item.id === id);
  if (!cosmetic) return { unlocked: false, value: 0, target: 0 };
  const stars = getTotalStars(save);
  const completed = getCompletedCount(save);
  const target = cosmetic.unlockStars || cosmetic.unlockCompleted;
  const unlocked = (save.unlockedCosmetics ?? []).includes(id) || save.selectedCosmetic === id ||
    (stars >= cosmetic.unlockStars && completed >= cosmetic.unlockCompleted);
  return { unlocked, target, value: unlocked ? target : Math.min(target, cosmetic.unlockStars ? stars : completed) };
}

export function isCosmeticUnlocked(save: SaveDataV1, id: CosmeticId): boolean {
  return getCosmeticProgress(save, id).unlocked;
}

function collectUnlockedCosmetics(save: SaveDataV1): CosmeticId[] {
  return COSMETICS.filter(c => isCosmeticUnlocked(save, c.id)).map(c => c.id);
}

// Only these two achievements depend on the trimmed 120-run history.
// Store capped lifetime progress so no valid run silently expires. Migration
// recovers all history still available and preserves already-earned badges.
function getHabitBadgeCounters(save: SaveDataV1): { zenWins: number; hintedWins: number } {
  const count = (id: string, stored: number | undefined, history: number) => {
    const target = ACHIEVEMENTS.find(a => a.id === id)?.target ?? 3;
    const valid = typeof stored === 'number' && Number.isFinite(stored) ? Math.max(0, Math.floor(stored)) : 0;
    return save.unlockedAchievements.includes(id) ? target : Math.min(target, Math.max(valid, history));
  };
  return {
    zenWins: count('no_rush_zen', save.achievementCounters?.zenWins, save.history.filter(h => h.playStyle === 'zen').length),
    hintedWins: count('hint_learner', save.achievementCounters?.hintedWins, save.history.filter(h => h.hintsUsed > 0).length),
  };
}

/** One source of truth for badge progress and automatic XP awards. */
export function getAchievementProgress(save: SaveDataV1): Record<string, number> {
  const totalCompleted = getCompletedCount(save);
  const totalStars = getTotalStars(save);
  const counts = save.completionStats ?? recoverCompletionStats(save, save);
  const worldsTouched = Object.values(counts.byWorld).filter(n => n > 0).length;
  const { zenWins, hintedWins } = getHabitBadgeCounters(save);
  const towerSolved = counts.byWorld.number_tower ?? 0;
  const detSolved = counts.byWorld.little_detective ?? 0;
  const dailyCount = Object.keys(save.dailyHistory).length;

  return {
    first_aha: totalCompleted,
    curious_ten: totalCompleted,
    fifty_sparks: totalCompleted,
    world_traveler: worldsTouched,
    all_worlds: worldsTouched,
    star_collector: totalStars,
    no_rush_zen: zenWins,
    daily_spark: dailyCount,
    streak_3: save.longestStreak,
    hint_learner: hintedWins,
    tower_architect: towerSolved,
    sharp_detective: detSolved,
  };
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
  return stars >= c.unlockStars || save.xp >= c.unlockXp || (save.adUnlockedCompanions ?? []).includes(c.id);
}

function daysBetween(prevDate: string, currDate: string): number {
  const a = new Date(`${prevDate}T00:00:00Z`).getTime();
  const b = new Date(`${currDate}T00:00:00Z`).getTime();
  return Math.round((b - a) / 86400000);
}

export interface RecordCompletionInput {
  /** Unique visit ID supplied by gameplay; a later replay gets a new ID. */
  completionId?: string;
  companionId?: CompanionId;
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
): { next: SaveDataV1; newAchievements: string[]; isNewBest: boolean; newCompanionMemories: CompanionMemoryKey[] } {
  // Prevent a repeated callback from awarding progress twice. Old callers
  // without a visit ID retain the short duplicate protection window.
  const now = Date.now();
  const last = prev.history[0];
  if (input.completionId ? prev.history.some(h => h.id === input.completionId) :
      last && last.puzzleId === input.puzzleId && now - last.completedAt < 1500) {
    return { next: prev, newAchievements: [], isNewBest: false, newCompanionMemories: [] };
  }
  // Only adventure completes a campaign slot. Other play styles use the
  // question's identity, independent of the selected difficulty/rank.
  const key = input.playStyle === 'adventure' ? `${input.mode}:${input.levelNumber}` : `${input.mode}:practice:${input.puzzleId}`;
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
      completedAt: now,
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

  if (input.isDaily === true || (input.isDaily === undefined && input.playStyle === 'daily')) {
    const today = getTodayDateKey();
    if (!nextDailyHistory[today]) {
      nextDailyHistory[today] = {
        score: input.score,
        stars: clampedStars,
        completedAt: now,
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
    } else if (input.score > nextDailyHistory[today].score || clampedStars > nextDailyHistory[today].stars) {
      nextDailyHistory[today] = {
        score: Math.max(input.score, nextDailyHistory[today].score),
        stars: Math.max(nextDailyHistory[today].stars, clampedStars),
        completedAt: now,
      };
    }
  }

  const historyItem: CompletionHistoryItem = {
    id: input.completionId ?? `${now}-${Math.floor(Math.random() * 10000)}`,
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
    completedAt: now,
    companionId: input.companionId ?? prev.selectedCompanion,
  };

  const habitCounters = getHabitBadgeCounters(prev);
  const counts = prev.completionStats ?? recoverCompletionStats(prev, prev);
  const ledger = prev.starLedger?.revision === 2 ? prev.starLedger : recoverStarLedger(prev, prev);
  const identity = starIdentity(input.mode, input.puzzleId);
  // Legacy bests were already included in base. Only a genuine improvement
  // is added; fresh puzzles contribute their own best result once.
  const legacy = naturalCount(ledger.legacyBest[identity]);
  const previousAward = naturalCount(ledger.awards[identity]);
  const award = Math.max(previousAward, Math.max(0, clampedStars - legacy));
  const nextLedger = award === previousAward ? ledger : {
    ...ledger, total: getTotalStars(prev) + award - previousAward,
    awards: { ...ledger.awards, [identity]: award },
  };
  const xpGain = Math.round(25 + clampedStars * 15 + (existing ? 5 : 20));
  const next: SaveDataV1 = {
    ...prev,
    xp: prev.xp + xpGain,
    totalScore: prev.totalScore + (existing ? Math.max(0, input.score - existing.bestScore) : input.score),
    levelProgress: nextLevelProgress,
    completionStats: { total: counts.total + 1, byWorld: { ...counts.byWorld, [input.mode]: (counts.byWorld[input.mode] ?? 0) + 1 } },
    starLedger: nextLedger,
    dailyHistory: nextDailyHistory,
    currentStreak: nextStreak,
    longestStreak: nextLongest,
    lastDailyDate: nextLastDaily,
    skillStats: nextSkillStats,
    history: [historyItem, ...prev.history].slice(0, 120),
    achievementCounters: {
      zenWins: Math.min(ACHIEVEMENTS.find(a => a.id === 'no_rush_zen')!.target, habitCounters.zenWins + Number(input.playStyle === 'zen')),
      hintedWins: Math.min(ACHIEVEMENTS.find(a => a.id === 'hint_learner')!.target, habitCounters.hintedWins + Number(input.hintsUsed > 0)),
    },
  };

  // Check achievements
  const newAchievements: string[] = [];
  const progressMap = getAchievementProgress(next);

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
  next.unlockedCosmetics = collectUnlockedCosmetics(next);
  const memory = completeCompanionAdventure(next, input.companionId ?? prev.selectedCompanion, input.mode, input.levelNumber, input.playStyle, input.attempts, now);
  next.companionMemories = memory.save.companionMemories;
  next.checksum = computeChecksum(next);

  persistSave(next);
  return { next, newAchievements, isNewBest, newCompanionMemories: memory.unlocked };
}

export function exportSaveAsJson(save: SaveDataV1): string {
  return JSON.stringify(save, null, 2);
}

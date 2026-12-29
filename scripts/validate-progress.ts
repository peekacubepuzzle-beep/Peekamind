import assert from 'node:assert/strict';
import { ACHIEVEMENTS, COSMETICS } from '../src/core/catalog';
import { createDefaultSave, getAchievementProgress, getCompletedCount, getCosmeticProgress, getTotalStars, isCosmeticUnlocked, loadSave, recordLevelCompletion, type RecordCompletionInput } from '../src/core/saveManager';
import type { PlayStyle, SaveDataV1, PuzzleModeId } from '../src/core/types';

const storage = new Map<string, string>();
Object.defineProperty(globalThis, 'window', { configurable: true, value: {
  matchMedia: () => ({ matches: false }),
  localStorage: { getItem: (k: string) => storage.get(k) ?? null, setItem: (k: string, v: string) => storage.set(k, v) },
} });
try {
  function complete(save: SaveDataV1, id: string, style: PlayStyle, stars = 1, mode: PuzzleModeId = 'number_tower') {
    // Simulate a genuine later replay rather than a duplicate rapid callback.
    const history = save.history.map((h, i) => i === 0 ? { ...h, completedAt: h.completedAt - 2000 } : h);
    return recordLevelCompletion({ ...save, history }, {
      puzzleId: id, mode, levelNumber: 1, difficulty: 'Beginner', score: 100,
      stars, timeSec: 8, attempts: 1, hintsUsed: 0, playStyle: style,
    });
  }
  let s = createDefaultSave();
  assert.deepEqual(COSMETICS.filter(c => isCosmeticUnlocked(s, c.id)).map(c => c.id), ['none']);
  for (let i = 0; i < 10; i++) {
    s = complete(s, `q${i}`, 'quick').next;
    assert.equal(getCompletedCount(s), i + 1);
    assert.equal(getTotalStars(s), i + 1);
    assert.equal(isCosmeticUnlocked(s, 'sprout'), true);
    assert.equal(isCosmeticUnlocked(s, 'bowtie'), i + 1 >= 5);
    assert.equal(isCosmeticUnlocked(s, 'round_glasses'), i + 1 >= 10);
    assert.equal(getCosmeticProgress(s, 'round_glasses').value, i + 1);
  }
  assert.equal(getAchievementProgress(s).curious_ten, 10);
  assert.ok(s.unlockedAchievements.includes('curious_ten'));
  assert.ok(!s.levelProgress['number_tower:1'], 'Quick play must not mark campaign level completed');
  const glasses = COSMETICS.find(c => c.id === 'round_glasses')!;
  assert.ok(getCompletedCount(s) >= glasses.unlockCompleted);
  assert.ok(getTotalStars(s) >= COSMETICS.find(c => c.id === 'bowtie')!.unlockStars);
  s = complete(s, 'q0', 'mixed', 3).next;
  assert.equal(getCompletedCount(s), 11);
  assert.equal(getTotalStars(s), 12, 'Replay adds only improvement from 1 to 3 stars');
  s = complete(s, 'q0', 'practice', 2).next;
  assert.equal(getTotalStars(s), 12, 'Lower-scoring replay cannot duplicate stars');
  for (let i = 12; i < 20; i++) s = complete(s, `p${i}`, 'practice', 1).next;
  assert.equal(getCompletedCount(s), 20);
  assert.ok(getCompletedCount(s) >= COSMETICS.find(c => c.id === 'scarf')!.unlockCompleted);
  assert.ok(isCosmeticUnlocked(s, 'scarf'));
  for (const style of ['adventure', 'daily', 'zen', 'challenge'] as PlayStyle[]) {
    const before = getCompletedCount(s);
    s = complete(s, `mode-${style}`, style, 2, 'balance_master').next;
    assert.equal(getCompletedCount(s), before + 1);
  }
  assert.equal(getAchievementProgress(s).world_traveler, 2);
  assert.equal(getAchievementProgress(s).tower_architect, 20);
  let starsSave = createDefaultSave();
  for (let i = 1; i <= 20; i++) {
    starsSave = complete(starsSave, `star-${i}`, 'mixed', 3).next;
    const total = getTotalStars(starsSave);
    for (const [id, threshold] of [['party_hat', 18], ['detective_cap', 30], ['gold_crown', 60]] as const) {
      assert.equal(isCosmeticUnlocked(starsSave, id), total >= threshold, `${id} at ${total} stars`);
    }
  }
  assert.equal(getTotalStars(starsSave), 60);
  assert.ok(starsSave.unlockedAchievements.includes('star_collector'));
  const last = starsSave.history[0];
  const duplicate = recordLevelCompletion(starsSave, {
    puzzleId: last.puzzleId, mode: last.mode, levelNumber: last.levelNumber,
    difficulty: last.difficulty, score: last.score, stars: last.stars,
    timeSec: last.timeSec, hintsUsed: last.hintsUsed, attempts: last.attempts, playStyle: last.playStyle,
  });
  assert.equal(duplicate.next, starsSave, 'Duplicate callback must not count twice');
  const old = createDefaultSave();
  delete old.completionStats;
  delete old.starLedger;
  old.levelProgress = {
    'number_tower:1': { stars: 3, bestScore: 100, bestTimeSec: 8, attempts: 1, hintsUsed: 0, completedAt: 1 },
  };
  old.unlockedAchievements = ['first_aha'];
  old.xp = 100;
  const sample = s.history.find(h => h.mode === 'number_tower')!;
  old.history = [{ ...sample, mode: 'number_tower', puzzleId: 'legacy-q', levelNumber: 1, stars: 3, playStyle: 'quick' }];
  storage.set('peekamind_save_v1', JSON.stringify(old));
  let migrated = loadSave();
  assert.ok(getCompletedCount(migrated) >= 1);
  assert.equal(getTotalStars(migrated), 3);
  assert.ok(migrated.unlockedAchievements.includes('first_aha'));
  assert.ok(migrated.xp >= 100);
  migrated = complete(migrated, 'legacy-q', 'quick', 3).next;
  assert.equal(getTotalStars(migrated), 3, 'Known legacy puzzle must not earn duplicate stars');
  migrated = complete(migrated, 'fresh-q', 'quick', 2).next;
  assert.equal(getTotalStars(migrated), 5);
  assert.equal(getTotalStars(loadSave()), 5);
  assert.equal(getCompletedCount(loadSave()), getCompletedCount(migrated));
  assert.equal(new Set(loadSave().unlockedAchievements).size, loadSave().unlockedAchievements.length);
  assert.ok(ACHIEVEMENTS.every(a => typeof getAchievementProgress(migrated)[a.id] === 'number'));

  // Recover the lifetime count from the old skill counters, rather than the
  // number of records or recent rows. All three questions reused one slot.
  const truncated = createDefaultSave();
  delete truncated.completionStats;
  delete truncated.starLedger;
  truncated.skillStats.numbers.solved = 180;
  truncated.levelProgress = { 'number_tower:1': old.levelProgress['number_tower:1'] };
  truncated.history = [1, 2, 3].map(n => ({ ...old.history[0], puzzleId: `legacy-distinct-${n}`, stars: n }));
  truncated.selectedCosmetic = 'gold_crown';
  storage.set('peekamind_save_v1', JSON.stringify(truncated));
  const recovered = loadSave();
  assert.equal(getCompletedCount(recovered), 180);
  assert.equal(getAchievementProgress(recovered).tower_architect, 180);
  assert.equal(getTotalStars(recovered), 6);
  assert.ok(isCosmeticUnlocked(recovered, 'gold_crown'), 'Previously equipped accessory remains unlocked');
  assert.ok(recovered.unlockedCosmetics?.includes('gold_crown'));
  assert.equal(loadSave().xp, recovered.xp, 'Migration grants earned badge XP once');

  const aged = createDefaultSave();
  aged.starLedger = { base: 0, legacyBest: {}, awards: { 'word_garden|word_garden:97:0:bank1:97': 2 } };
  aged.levelProgress = { 'word_garden:practice:word_garden:97:0:bank1:97': { ...old.levelProgress['number_tower:1'], stars: 2 } };
  storage.set('peekamind_save_v1', JSON.stringify(aged));
  let restored = loadSave();
  assert.equal(getTotalStars(restored), 2);
  const replay: RecordCompletionInput = { puzzleId: 'word_garden:7:0:bank1:97', mode: 'word_garden', levelNumber: 7, difficulty: 'Easy', score: 100, stars: 2, timeSec: 8, attempts: 1, hintsUsed: 0, playStyle: 'quick', completionId: 'replay-1' };
  restored = recordLevelCompletion(restored, replay).next;
  assert.equal(getTotalStars(restored), 2, 'Same recipe with a changed legacy display rank is not a new star award');
  restored = recordLevelCompletion(restored, { ...replay, completionId: 'replay-2', stars: 3 }).next;
  assert.equal(getCompletedCount(restored), 3);
  assert.equal(getTotalStars(restored), 3, 'Immediate intentional replay can improve its best');
  assert.equal(recordLevelCompletion(restored, replay).next, restored, 'Non-adjacent duplicate callback is ignored');
  assert.equal(getTotalStars(loadSave()), 3);

  let daily = createDefaultSave();
  const dailyInput = { ...replay, puzzleId: 'daily-q', playStyle: 'daily' as const, completionId: 'daily-1', stars: 1, score: 200 };
  daily = recordLevelCompletion(daily, dailyInput).next;
  daily = recordLevelCompletion(daily, { ...dailyInput, completionId: 'daily-2', stars: 3, score: 100 }).next;
  assert.equal(Object.keys(daily.dailyHistory).length, 1);
  assert.equal(Object.values(daily.dailyHistory)[0].stars, 3);
  assert.equal(Object.values(daily.dailyHistory)[0].score, 200);
  assert.equal(daily.currentStreak, 1);
  assert.equal(getTotalStars(daily), 3);
  const savedDaily = storage.get('peekamind_save_v1')!;
  storage.set('peekamind_save_v1_backup', savedDaily);
  storage.delete('peekamind_save_v1');
  assert.equal(getTotalStars(loadSave()), 3, 'Missing primary restores backup progress');
  storage.set('peekamind_save_v1', 'null');
  assert.equal(getCompletedCount(loadSave()), 2, 'Invalid primary restores backup progress');
  assert.equal(storage.get('peekamind_save_v1_backup'), savedDaily, 'Backup recovery retains the valid backup');
  console.log('Progress validated: all modes, 10/20 completions, 5-star accessory, unique stars, replay improvement, legacy migration and persistence.');
} finally { Reflect.deleteProperty(globalThis, 'window'); }

import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AchievementGallery } from '../src/components/AchievementGallery';
import { ACHIEVEMENTS, WORLDS } from '../src/core/catalog';
import { t } from '../src/core/i18n';
import { createDefaultSave, getAchievementProgress, getCompletedCount, getTotalStars, loadSave, recordLevelCompletion, type RecordCompletionInput } from '../src/core/saveManager';
import type { PlayStyle, SaveDataV1, PuzzleModeId } from '../src/core/types';

const styles: PlayStyle[] = ['adventure', 'quick', 'mixed', 'daily', 'zen', 'challenge', 'practice'];
let records = 0;
function complete(save: SaveDataV1, mode: PuzzleModeId, n: number, style: PlayStyle, hintsUsed = 0, isDaily = false) {
  const input: RecordCompletionInput = { puzzleId: `${mode}-achievement-test-${n}`, mode, levelNumber: n, difficulty: 'Beginner', score: 100, stars: 3, timeSec: 8, attempts: 1, hintsUsed, playStyle: style, isDaily };
  const existing = save.levelProgress[style === 'adventure' ? `${mode}:${n}` : `${mode}:practice:${input.puzzleId}`];
  const result = recordLevelCompletion(save, input);
  const newlyEarned = ACHIEVEMENTS.filter(a => !save.unlockedAchievements.includes(a.id) && getAchievementProgress(result.next)[a.id] >= a.target);
  assert.deepEqual(result.newAchievements, newlyEarned.map(a => a.id), 'UI progress and unlock conditions must agree');
  assert.equal(result.next.xp - save.xp, 25 + 3 * 15 + (existing ? 5 : 20) + newlyEarned.reduce((sum, a) => sum + a.rewardXp, 0), 'XP bonus awarded once');
  const duplicate = recordLevelCompletion(result.next, input);
  assert.equal(duplicate.next, result.next, 'Fast duplicate must not increment counters or award XP');
  assert.equal(duplicate.newAchievements.length, 0);
  records++;
  return result.next;
}
let save = createDefaultSave();
assert.equal(Object.values(getAchievementProgress(save)).every(n => n === 0), true);
for (let i = 1; i <= 10; i++) {
  save = complete(save, 'number_tower', i, styles[(i - 1) % styles.length], i <= 3 ? 1 : 0);
  save = complete(save, 'little_detective', i, 'zen');
}
for (const world of WORLDS) {
  for (let n = 21; n <= 24; n++) save = complete(save, world.id, n, styles[n % styles.length]);
}
const yesterday = new Date();
yesterday.setDate(yesterday.getDate() - 1);
const key = `${yesterday.getFullYear()}-${String(yesterday.getMonth() + 1).padStart(2, '0')}-${String(yesterday.getDate()).padStart(2, '0')}`;
save = { ...save, currentStreak: 2, longestStreak: 2, lastDailyDate: key };
save = complete(save, 'number_tower', 99, 'daily', 0, true);
assert.equal(getAchievementProgress(save).first_aha, getCompletedCount(save));
assert.equal(getAchievementProgress(save).star_collector, getTotalStars(save));
assert.equal(save.unlockedAchievements.length, ACHIEVEMENTS.length);
assert.equal(new Set(save.unlockedAchievements).size, ACHIEVEMENTS.length);
assert.equal(getAchievementProgress(save).all_worlds, WORLDS.length);
for (const locale of ['id-ID', 'en-US'] as const) {
  const html = renderToStaticMarkup(createElement(AchievementGallery, { save: { ...save, settings: { ...save.settings, locale } } }));
  assert.equal((html.match(/<article /g) ?? []).length, ACHIEVEMENTS.length);
  assert.equal((html.match(/role="progressbar"/g) ?? []).length, ACHIEVEMENTS.length + 1);
  assert.ok(html.includes(t(locale, 'ach.collection')));
  assert.ok(html.includes(`${ACHIEVEMENTS.length}/${ACHIEVEMENTS.length}`));
}
// Unfinished Zen/hint badges must survive removal of old rows, then issue
// their bonuses on the final qualifying completion.
let aging = createDefaultSave();
aging = complete(aging, 'number_tower', 1, 'zen', 1);
aging = complete(aging, 'number_tower', 2, 'zen', 1);
const legacy = { ...aging };
delete legacy.achievementCounters;
assert.equal(getAchievementProgress(legacy).no_rush_zen, 2);
assert.equal(getAchievementProgress(legacy).hint_learner, 2);
aging = legacy;
for (let n = 3; n <= 126; n++) aging = complete(aging, 'number_tower', n, 'practice');
assert.equal(aging.history.length, 120);
assert.equal(aging.history.filter(h => h.playStyle === 'zen').length, 0);
assert.equal(getAchievementProgress(aging).no_rush_zen, 2);
assert.equal(getAchievementProgress(aging).hint_learner, 2);
// Read through the real save migration using a disposable test-only store.
const storage = new Map<string, string>([['peekamind_save_v1', JSON.stringify(aging)]]);
Object.defineProperty(globalThis, 'window', { configurable: true, value: {
  matchMedia: () => ({ matches: false }),
  localStorage: { getItem: (k: string) => storage.get(k) ?? null, setItem: (k: string, v: string) => storage.set(k, v) },
} });
try {
  aging = loadSave();
  assert.equal(getAchievementProgress(aging).no_rush_zen, 2);
  assert.equal(getAchievementProgress(aging).hint_learner, 2);
  aging = complete(aging, 'number_tower', 127, 'zen', 1);
  assert.ok(aging.unlockedAchievements.includes('no_rush_zen'));
  assert.ok(aging.unlockedAchievements.includes('hint_learner'));
  assert.equal(loadSave().unlockedAchievements.length, aging.unlockedAchievements.length);
} finally {
  Reflect.deleteProperty(globalThis, 'window');
}
console.log(`Achievement validation passed: ${ACHIEVEMENTS.length} badges, all 10 worlds, all 7 play styles, ${records} recorded completions, duplicate XP prevention, history rollover, migration, and both locales.`);

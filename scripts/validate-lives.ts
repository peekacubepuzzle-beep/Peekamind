import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { GameHud } from '../src/components/GameHud';
import { NoLivesDialog } from '../src/components/PuzzleLives';
import { createDefaultSettings } from '../src/core/saveManager';
import { t } from '../src/core/i18n';
import { WORLDS } from '../src/core/catalog';
import { MAX_PUZZLE_LIVES, PuzzleLifeStore } from '../src/core/puzzleLives';
import { createRewardedAdRunner } from '../src/core/rewardedAd';
import type { LocaleCode, PlayStyle, PuzzleInstance } from '../src/core/types';
import { generateDailyPuzzle, generateMixedChallenge, generatePuzzle, submitPuzzleAttempt } from '../src/puzzles';
import { ADMOB_ANDROID_UNITS, ADMOB_TEST_MODE } from '../src/core/adMobConfig';

class MemoryStorage {
  private values = new Map<string, string>();
  get length() { return this.values.size; }
  key(index: number) { return [...this.values.keys()][index] ?? null; }
  getItem(key: string) { return this.values.get(key) ?? null; }
  setItem(key: string, value: string) { this.values.set(key, value); }
  removeItem(key: string) { this.values.delete(key); }
}

assert.equal(MAX_PUZZLE_LIVES, 3);
let scenarios = 0;
const locales: LocaleCode[] = ['en-US', 'id-ID'];

function wrongAnswer(puzzle: PuzzleInstance): string {
  if (puzzle.interaction === 'village_assign') {
    // All villagers placed, but in an order that fails the clues.
    const order = puzzle.correctAnswer.split(',');
    return order.reverse().join(',');
  }
  if (puzzle.interaction === 'coin_sum') return String(Number(puzzle.correctAnswer) + 5);
  return puzzle.choices.find(choice => choice.id !== puzzle.correctAnswer &&
    !puzzle.alternativeAnswers?.includes(choice.id))!.id;
}

function verifyLifecycle(puzzle: PuzzleInstance, locale: LocaleCode, style: PlayStyle) {
  const storage = new MemoryStorage();
  let store = new PuzzleLifeStore(() => storage);
  const { id } = puzzle;
  assert.deepEqual(store.get(id), { lives: MAX_PUZZLE_LIVES, wrongAttempts: 0 });
  const wrong = wrongAnswer(puzzle);
  const context = `${style} / ${locale} / ${puzzle.id}`;
  // Every initial life is consumed exactly once, even across a restart
  // between each wrong answer. In particular, the second miss leaves one life.
  for (let attempt = 1; attempt <= MAX_PUZZLE_LIVES; attempt++) {
    const result = submitPuzzleAttempt(puzzle, wrong, locale, store);
    assert.equal(result.status, 'evaluated', context);
    if (result.status !== 'evaluated') throw new Error('Attempt was blocked prematurely');
    assert.equal(result.evaluation.correct, false, context);
    assert.equal(result.life.lives, MAX_PUZZLE_LIVES - attempt);
    assert.equal(result.attempts, attempt);
    store = new PuzzleLifeStore(() => storage);
    assert.deepEqual(store.get(id), { lives: MAX_PUZZLE_LIVES - attempt, wrongAttempts: attempt });
  }

  store = new PuzzleLifeStore(() => storage);
  // Even the correct answer is not evaluated and no answer result is returned.
  for (const answer of [wrong, puzzle.correctAnswer]) {
    assert.deepEqual(submitPuzzleAttempt(puzzle, answer, locale, store), {
      status: 'blocked', life: { lives: 0, wrongAttempts: MAX_PUZZLE_LIVES },
    });
  }
  assert.equal(store.reward(id, false).lives, 0);
  assert.equal(store.reward(id, true).lives, 1);
  assert.equal(store.reward(id, true).lives, 1, 'Duplicate rewards cannot stack');
  const postReward = submitPuzzleAttempt(puzzle, wrong, locale, store);
  assert.equal(postReward.status, 'evaluated');
  assert.deepEqual(store.get(id), { lives: 0, wrongAttempts: MAX_PUZZLE_LIVES + 1 });
  assert.equal(new PuzzleLifeStore(() => storage).get(id).lives, 0);
  assert.equal(submitPuzzleAttempt(puzzle, puzzle.correctAnswer, locale, store).status, 'blocked');

  store.reward(id, true);
  const correct = submitPuzzleAttempt(puzzle, puzzle.correctAnswer, locale, store);
  assert.equal(correct.status, 'evaluated');
  if (correct.status !== 'evaluated') throw new Error('Verified reward did not unlock the puzzle');
  assert.equal(correct.evaluation.correct, true);
  assert.equal(correct.attempts, MAX_PUZZLE_LIVES + 2, 'Attempt penalty must survive reentry and rewarded ads');
  assert.equal(correct.life.lives, 1);
  store.complete(id); // Called by App only after recording a successful completion.
  assert.deepEqual(new PuzzleLifeStore(() => storage).get(id), { lives: MAX_PUZZLE_LIVES, wrongAttempts: 0 });
  assert.equal(store.get(id + ':other-puzzle').lives, MAX_PUZZLE_LIVES, 'New puzzles have independent lives');
  // A correct first attempt does not cost a life.
  const firstCorrect = submitPuzzleAttempt(puzzle, puzzle.correctAnswer, locale, store);
  assert.equal(firstCorrect.status, 'evaluated');
  if (firstCorrect.status !== 'evaluated') throw new Error('Fresh replay was blocked');
  assert.equal(firstCorrect.evaluation.correct, true);
  assert.equal(firstCorrect.life.lives, MAX_PUZZLE_LIVES);
  assert.equal(firstCorrect.attempts, 1);
  // A correct second attempt likewise succeeds without needing an ad.
  store.complete(id);
  submitPuzzleAttempt(puzzle, wrong, locale, store);
  const secondCorrect = submitPuzzleAttempt(puzzle, puzzle.correctAnswer, locale, store);
  assert.equal(secondCorrect.status, 'evaluated');
  if (secondCorrect.status !== 'evaluated') throw new Error('Second attempt was blocked');
  assert.equal(secondCorrect.evaluation.correct, true);
  assert.equal(secondCorrect.life.lives, MAX_PUZZLE_LIVES - 1);
  assert.equal(secondCorrect.attempts, 2);
  // Two misses still permit a correct third answer without recovery.
  store.complete(id);
  submitPuzzleAttempt(puzzle, wrong, locale, store);
  submitPuzzleAttempt(puzzle, wrong, locale, store);
  const thirdCorrect = submitPuzzleAttempt(puzzle, puzzle.correctAnswer, locale, store);
  assert.equal(thirdCorrect.status, 'evaluated');
  if (thirdCorrect.status !== 'evaluated') throw new Error('Third attempt was blocked');
  assert.equal(thirdCorrect.evaluation.correct, true);
  assert.equal(thirdCorrect.life.lives, 1);
  assert.equal(thirdCorrect.attempts, 3);
  scenarios++;
}

for (const locale of locales) {
  for (const world of WORLDS) {
    for (let level = 1; level <= 30; level++) {
      verifyLifecycle(generatePuzzle(world.id, level, locale), locale, 'adventure');
    }
    for (const style of ['quick', 'zen', 'challenge', 'practice'] as const) {
      verifyLifecycle(generatePuzzle(world.id, style === 'practice' ? 100 : 6, locale), locale, style);
    }
  }
  // Exercise actual daily and mixed generators, including every world across seeds.
  for (let day = 1; day <= 31; day++) {
    verifyLifecycle(generateDailyPuzzle(locale, `2026-12-${String(day).padStart(2, '0')}`), locale, 'daily');
  }
  for (let seed = 0; seed < 10; seed++) {
    for (const puzzle of generateMixedChallenge(locale, seed)) {
      verifyLifecycle(puzzle, locale, 'mixed');
    }
  }
}

// Verify the rendered HUD for each interaction and both locales. The answer
// dock is inert, and every answer/control button inside it is disabled.
for (const locale of locales) {
  for (const world of WORLDS) {
    const puzzle = generatePuzzle(world.id, 1, locale);
    const noop = () => {};
    const props = {
      puzzle, playStyle: 'adventure' as const,
      settings: { ...createDefaultSettings(), locale },
      elapsedSec: 0, hintsRevealed: 0, feedback: null,
      simulating: false, lives: 0, inputLocked: true,
      villageOrder: Array(puzzle.payload.villagers?.length ?? 0).fill(''),
      selectedVillager: null, coinSum: 0, coinHistory: [], isFavorite: false,
      onBack: noop, onPause: noop, onToggleMute: noop, onResetCamera: noop,
      onOpenHints: noop, onToggleFavorite: noop, onSubmitAnswer: noop,
      onSelectVillager: noop, onPlaceVillagerAtSlot: noop, onResetVillage: noop,
      onAddCoin: noop, onUndoCoin: noop, onResetCoins: noop,
    };
    const lockedHud = renderToStaticMarkup(createElement(GameHud, props));
    assert.match(lockedHud, /inert=""/, world.id);
    assert.ok(lockedHud.includes(`${t(locale, 'life.label')}: 0/${MAX_PUZZLE_LIVES}`));
    const answerButtons = (lockedHud.split('inert=""')[1].match(/<button[^>]*>/g) ?? []).slice(1);
    assert.ok(answerButtons.length > 0, world.id);
    assert.ok(answerButtons.every(button => button.includes('disabled=""')), world.id);
    const unlockedHud = renderToStaticMarkup(createElement(GameHud, { ...props, lives: 1, inputLocked: false }));
    assert.ok(!unlockedHud.includes('inert=""'), world.id);
    assert.ok(unlockedHud.includes(`${t(locale, 'life.label')}: 1/${MAX_PUZZLE_LIVES}`));
    const fullHud = renderToStaticMarkup(createElement(GameHud, { ...props, lives: MAX_PUZZLE_LIVES, inputLocked: false }));
    assert.ok(fullHud.includes(`${t(locale, 'life.label')}: 3/3`));
    assert.equal((fullHud.match(/class="puzzle-life-full"/g) ?? []).length, 3);
  }
  const dialogProps = { locale, loading: false, error: false, adsSupported: true, challenge: null, onStartChallenge: () => {}, onChallengeAnswer: () => {}, onChallengeNext: () => {}, onChallengeBack: () => {}, onWatchAd: () => {}, onExit: () => {} };
  const dialog = renderToStaticMarkup(createElement(NoLivesDialog, dialogProps));
  assert.ok(dialog.includes(t(locale, 'life.watch_ad')));
  assert.ok(dialog.includes(t(locale, 'life.exit')));
  assert.ok(dialog.includes('+1'));
  const unsupported = renderToStaticMarkup(createElement(NoLivesDialog, { ...dialogProps, adsSupported: false }));
  assert.ok(unsupported.includes(t(locale, 'life.ad_unsupported')));
  assert.match(unsupported, /<button[^>]*disabled=""/);
  const failed = renderToStaticMarkup(createElement(NoLivesDialog, { ...dialogProps, error: true }));
  assert.ok(failed.includes(t(locale, 'life.ad_failed')));
}

const storage = new MemoryStorage();
const store = new PuzzleLifeStore(() => storage);
storage.setItem('peekamind_save_v1', 'unrelated save');
store.lose('a');
store.lose('b');
store.clearAll();
assert.equal(storage.getItem('peekamind_save_v1'), 'unrelated save');
assert.equal(new PuzzleLifeStore(() => storage).get('a').lives, MAX_PUZZLE_LIVES);
assert.equal(new PuzzleLifeStore(() => storage).get('b').lives, MAX_PUZZLE_LIVES);

const fallback = new PuzzleLifeStore(() => undefined);
for (let i = 0; i < MAX_PUZZLE_LIVES; i++) fallback.lose('offline');
assert.equal(fallback.get('offline').lives, 0);
assert.equal(fallback.reward('offline', false).lives, 0);
fallback.complete('offline');
assert.equal(fallback.get('offline').lives, MAX_PUZZLE_LIVES);

// Migrate old two-life records exactly once, retaining the attempt count.
for (const oldRecord of [{ lives: 1, wrongAttempts: 1 }, { lives: 0, wrongAttempts: 2 }, { lives: 1, wrongAttempts: 5 }]) {
  const legacy = new MemoryStorage();
  const id = 'legacy-puzzle';
  legacy.setItem('peekamind_puzzle_lives_v1:' + id, JSON.stringify(oldRecord));
  const migrated = { lives: oldRecord.lives + 1, wrongAttempts: oldRecord.wrongAttempts };
  const migratedStore = new PuzzleLifeStore(() => legacy);
  assert.deepEqual(migratedStore.get(id), migrated);
  assert.deepEqual(new PuzzleLifeStore(() => legacy).get(id), migrated, 'Reopening must not add another life');
  for (let i = 0; i < migrated.lives; i++) migratedStore.lose(id);
  assert.equal(new PuzzleLifeStore(() => legacy).get(id).lives, 0);
}

// AdMob is pinned to official sample units during development.
assert.equal(ADMOB_TEST_MODE, true);
for (const adId of Object.values(ADMOB_ANDROID_UNITS)) {
  assert.match(adId, /^ca-app-pub-3940256099942544\//);
}

// Run the real shared rewarded-ad transaction with mocked native SDK outcomes.
let available = true;
let initializeOk = true;
let prepareCount = 0;
let showCount = 0;
let loadFail = false;
let rewardResult: () => Promise<{ amount: number }> = async () => ({ amount: 1 });
const requestReward = createRewardedAdRunner({
  isAvailable: () => available,
  initialize: async () => initializeOk,
  prepare: async () => {
    prepareCount++;
    if (loadFail) throw new Error('No fill / offline');
    return { adUnitId: 'loaded-sample-unit' };
  },
  show: async adUnit => {
    assert.equal(adUnit, 'loaded-sample-unit');
    showCount++;
    return rewardResult();
  },
});
const lockedId = 'rewarded-puzzle';
for (let i = 0; i < MAX_PUZZLE_LIVES; i++) store.lose(lockedId);
const tryReward = async () => store.reward(lockedId, await requestReward());
available = false;
assert.equal((await tryReward()).lives, 0);
assert.equal(prepareCount, 0);
available = true;
initializeOk = false;
assert.equal((await tryReward()).lives, 0);
assert.equal(prepareCount, 0);
initializeOk = true;
loadFail = true;
assert.equal((await tryReward()).lives, 0);
assert.equal(showCount, 0);
loadFail = false;
rewardResult = async () => { throw new Error('REWARDED_AD_CANCELLED'); };
assert.equal((await tryReward()).lives, 0);
rewardResult = async () => { throw new Error('REWARDED_AD_SHOW_FAILED'); };
assert.equal((await tryReward()).lives, 0);
for (const amount of [0, -1, NaN, Infinity]) {
  rewardResult = async () => ({ amount });
  assert.equal((await tryReward()).lives, 0);
}
let deliverReward!: (result: { amount: number }) => void;
rewardResult = () => new Promise(resolve => { deliverReward = resolve; });
const pending = tryReward();
assert.equal((await tryReward()).lives, 0, 'Duplicate taps never initiate another ad');
assert.equal(store.get(lockedId).lives, 0, 'No life while the SDK is waiting for reward');
deliverReward({ amount: 3 });
assert.equal((await pending).lives, 1, 'One earned ad always grants exactly one game life');
assert.equal(store.get(lockedId).wrongAttempts, MAX_PUZZLE_LIVES);

console.log(`Lives validation passed: ${scenarios} puzzle lifecycles across all 10 worlds, all play styles and both locales, plus persistence, reset and rewarded-ad failure/success cases.`);

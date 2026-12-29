import { QUESTION_BANK } from '../src/puzzles/questionBank';
import { fromRecipe } from '../src/puzzles/recipes';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { HintDialog } from '../src/components/HintDialog';
import { GameHud } from '../src/components/GameHud';
import { PauseQuickActions } from '../src/components/PauseQuickActions';
import { WORLDS } from '../src/core/catalog';
import { t } from '../src/core/i18n';
import { HINT_TIERS, ANSWER_ADS_REQUIRED, PuzzleHintStore, isAnswerUnlocked, revealedAnswerLabel, getUnlockedWalkthrough, type HintProgress } from '../src/core/puzzleHints';
import { createRewardedAdRunner } from '../src/core/rewardedAd';
import { createDefaultSettings } from '../src/core/saveManager';
import type { LocaleCode, PuzzleInstance } from '../src/core/types';
import { calculateStarsAndScore, evaluateAnswer, generateDailyPuzzle, generateMixedChallenge, generatePuzzle } from '../src/puzzles';

class MemoryStorage {
  private values = new Map<string, string>();
  get length() { return this.values.size; }
  key(index: number) { return [...this.values.keys()][index] ?? null; }
  getItem(key: string) { return this.values.get(key) ?? null; }
  setItem(key: string, value: string) { this.values.set(key, value); }
  removeItem(key: string) { this.values.delete(key); }
}

const locales: LocaleCode[] = ['en-US', 'id-ID'];
let puzzleCount = 0;
const noop = () => {};
const words = (value: string) => value.toLocaleLowerCase().match(/[\p{L}\p{N}]+/gu)?.join(' ') ?? '';
const htmlText = (value: string) => renderToStaticMarkup(createElement('span', null, value)).slice(6, -7);

function verifyPuzzle(puzzle: PuzzleInstance, locale: LocaleCode) {
  const { id } = puzzle;
  assert.equal(puzzle.hints.length, HINT_TIERS, id);
  assert.equal(new Set(puzzle.hints).size, HINT_TIERS, id);
  assert.ok(puzzle.hints.every(hint => hint.trim().length > 15), id);
  const choice = puzzle.choices.find(c => c.id === puzzle.correctAnswer);
  // A hint cannot copy the answer or any solution explanation. In the
  // numeric worlds, it also cannot print the target number as a token.
  for (const hint of puzzle.hints) {
    if (/^\d+$/.test(puzzle.correctAnswer)) {
      assert.ok(!hint.match(/\d+/g)?.includes(puzzle.correctAnswer), `Number leaked in ${id}: ${hint}`);
    } else if (choice) {
      assert.ok(!(' ' + words(hint) + ' ').includes(' ' + words(choice.label) + ' '), `Answer label leaked in ${id}: ${hint}`);
    }
    assert.notEqual(hint, puzzle.explanation, id);
  }
  if (puzzle.interaction === 'coin_sum') {
    // All values, including discounted prices 64 and 27, are enterable.
    const target = Number(puzzle.correctAnswer);
    assert.ok(puzzle.payload.coinDenoms?.includes(1), id);
    const reachable = new Set([0]);
    for (const n of reachable) for (const coin of puzzle.payload.coinDenoms!) {
      if (n + coin <= target) reachable.add(n + coin);
    }
    assert.ok(reachable.has(target), id);
  }

  const storage = new MemoryStorage();
  let store = new PuzzleHintStore(() => storage);
  assert.deepEqual(store.get(id), { hintsUnlocked: 0, answerAds: 0 });
  assert.equal(revealedAnswerLabel(puzzle, store.get(id)), null);
  assert.equal(getUnlockedWalkthrough(puzzle, locale, store.get(id)), null);
  assert.equal(store.reward(id, 'hint', 0, true).hintsUnlocked, 0, 'Free hint must be opened first');
  assert.deepEqual(store.openFreeHint(id), { hintsUnlocked: 1, answerAds: 0 });
  assert.deepEqual(store.openFreeHint(id), { hintsUnlocked: 1, answerAds: 0 });
  assert.deepEqual(store.reward(id, 'hint', 1, false), { hintsUnlocked: 1, answerAds: 0 }, 'Cancelled ad must not count');
  assert.deepEqual(store.reward(id, 'hint', 1, true), { hintsUnlocked: 2, answerAds: 0 });
  assert.deepEqual(store.reward(id, 'hint', 1, true), { hintsUnlocked: 2, answerAds: 0 }, 'Duplicate tier reward blocked');
  store = new PuzzleHintStore(() => storage);
  assert.deepEqual(store.openFreeHint(id), { hintsUnlocked: 2, answerAds: 0 }, 'Panel/restart must retain progress');
  assert.deepEqual(store.reward(id, 'hint', 2, true), { hintsUnlocked: 3, answerAds: 0 });
  assert.deepEqual(store.reward(id, 'hint', 3, true), { hintsUnlocked: 3, answerAds: 0 });
  assert.equal(revealedAnswerLabel(puzzle, store.get(id)), null, 'All paid hints must not unlock answer');
  assert.equal(getUnlockedWalkthrough(puzzle, locale, store.get(id)), null);
  assert.deepEqual(store.reward(id, 'answer', 0, false), { hintsUnlocked: 3, answerAds: 0 });
  assert.deepEqual(store.reward(id, 'answer', 0, true), { hintsUnlocked: 3, answerAds: 1 });
  assert.equal(revealedAnswerLabel(puzzle, store.get(id)), null, 'One video is insufficient');
  assert.equal(getUnlockedWalkthrough(puzzle, locale, store.get(id)), null);
  assert.deepEqual(store.reward(id, 'answer', 0, true), { hintsUnlocked: 3, answerAds: 1 }, 'Duplicate answer reward blocked');
  assert.deepEqual(store.reward(id + ':other', 'answer', 1, true), { hintsUnlocked: 0, answerAds: 0 }, 'Other puzzle stays locked');
  store = new PuzzleHintStore(() => storage);
  assert.deepEqual(store.openFreeHint(id), { hintsUnlocked: 3, answerAds: 1 }, 'First video persists through an app restart');
  assert.deepEqual(store.reward(id, 'answer', 1, false), { hintsUnlocked: 3, answerAds: 1 });
  assert.deepEqual(store.reward(id, 'answer', 1, true), { hintsUnlocked: 3, answerAds: 2 });
  assert.ok(isAnswerUnlocked(store.get(id)));
  const label = revealedAnswerLabel(puzzle, store.get(id));
  assert.ok(label, id);
  const worked = getUnlockedWalkthrough(puzzle, locale, store.get(id));
  assert.ok(worked, id);
  assert.equal(worked.answer, label);
  assert.ok(worked.steps.length >= 2, id);
  for (const step of worked.steps) {
    assert.ok(step.title.trim() && step.text.trim(), id);
    assert.ok(!/undefined|NaN|Infinity/.test(JSON.stringify(step)), JSON.stringify(step));
  }
  if (puzzle.mode === 'happy_market') {
    const last = worked.steps.at(-1)!.lines![0];
    assert.ok(last.endsWith(`= ${puzzle.correctAnswer} ${locale === 'id-ID' ? 'koin' : 'coins'}`), last);
  }
  if (puzzle.mode === 'smart_delivery') {
    assert.ok(worked.steps.at(-1)!.lines![0].includes(`: ${puzzle.payload.optimalCost} `), id);
  }
  if (puzzle.mode === 'number_tower' || puzzle.mode === 'cube_factory') {
    const index = puzzle.mode === 'number_tower' && puzzle.payload.missingIndices![0] < puzzle.payload.towers!.length - 1 ? -2 : -1;
    assert.ok(worked.steps.at(index)!.lines!.at(-1)!.endsWith('= ' + puzzle.correctAnswer), JSON.stringify(worked));
  }
  if (puzzle.interaction === 'village_assign') {
    assert.equal(label, puzzle.correctAnswer.split(',').map(key => puzzle.payload.villagers!.find(v => v.id === key)!.name).join(' → '));
  } else {
    assert.equal(label, [choice?.label, choice?.sublabel].filter(Boolean).join(' · ') || puzzle.correctAnswer);
  }
  assert.ok(evaluateAnswer(puzzle, puzzle.correctAnswer, locale).correct, id);
  assert.equal(calculateStarsAndScore(puzzle, 1, 1, 1, false, true).stars, 1, 'Answer unlock must cap stars even with only the free hint');
  assert.equal(calculateStarsAndScore(puzzle, 1, 1, 1, false, false).stars, 2, 'Ordinary hint scoring remains unchanged');
  assert.deepEqual(store.reward(id, 'answer', 2, true), { hintsUnlocked: 3, answerAds: 2 });
  store.complete(id);
  assert.deepEqual(new PuzzleHintStore(() => storage).get(id), { hintsUnlocked: 0, answerAds: 0 });
  puzzleCount++;
}

for (const locale of locales) {
  for (const world of WORLDS) {
    for (const group of QUESTION_BANK[world.id]) {
      for (const code of group.codes) verifyPuzzle(fromRecipe(world.id, code, locale), locale);
    }
    for (let level = 1; level <= 30; level++) verifyPuzzle(generatePuzzle(world.id, level, locale), locale);
    for (let seed = 0; seed < 100; seed++) verifyPuzzle(generatePuzzle(world.id, 100 + seed, locale, seed + 1000), locale);
  }
  for (let day = 1; day <= 31; day++) verifyPuzzle(generateDailyPuzzle(locale, `2026-12-${String(day).padStart(2, '0')}`), locale);
  for (const puzzle of generateMixedChallenge(locale, 2026)) verifyPuzzle(puzzle, locale);
}

// Render all interaction types with both languages. Locked hint/answer
// content never appears in the DOM, not even behind a visual lock.
for (const locale of locales) {
  for (const world of WORLDS) {
    const puzzle = generatePuzzle(world.id, 12, locale);
    const panel = (progress: HintProgress, adsSupported = true, loading: 'hint' | 'answer' | null = null) =>
      renderToStaticMarkup(createElement(HintDialog, { puzzle, locale, progress, adsSupported, loading, error: false, onWatch: noop, onClose: noop }));
    const first = panel({ hintsUnlocked: 1, answerAds: 0 });
    assert.ok(first.includes(htmlText(puzzle.hints[0])));
    assert.ok(!first.includes(htmlText(puzzle.hints[1])));
    assert.ok(!first.includes(htmlText(puzzle.hints[2])));
    assert.ok(!first.includes('game-hint-answer-result'));
    assert.ok(!first.includes('game-solution-step'));
    assert.ok(first.includes(t(locale, 'hint.unlock_next_ad')));
    const one = panel({ hintsUnlocked: 2, answerAds: 1 });
    assert.ok(one.includes(htmlText(puzzle.hints[1])));
    assert.ok(!one.includes(htmlText(puzzle.hints[2])));
    assert.ok(!one.includes('game-hint-answer-result'));
    assert.ok(!one.includes('game-solution-step'));
    assert.ok(one.includes(`${t(locale, 'hint.watch_answer_ad')} 2/2`));
    const allHints = panel({ hintsUnlocked: 3, answerAds: 0 });
    assert.ok(allHints.includes(htmlText(puzzle.hints[2])));
    assert.ok(!allHints.includes('game-hint-answer-result'));
    const fullAnswer = panel({ hintsUnlocked: 1, answerAds: 2 });
    assert.ok(fullAnswer.includes('game-hint-answer-result'));
    assert.ok(fullAnswer.includes('game-solution-step'));
    assert.ok(fullAnswer.indexOf('game-solution-step') < fullAnswer.indexOf('game-hint-answer-result'));
    assert.ok(fullAnswer.includes(t(locale, 'hint.answer_star_limit')));
    assert.ok(!fullAnswer.includes(htmlText(puzzle.hints[1])));
    const unsupported = panel({ hintsUnlocked: 1, answerAds: 0 }, false);
    assert.ok(unsupported.includes(t(locale, 'hint.ads_unsupported')));
    assert.ok((unsupported.match(/<button[^>]*disabled=""/g) ?? []).length >= 2);
    const pending = panel({ hintsUnlocked: 1, answerAds: 0 }, true, 'answer');
    assert.ok(pending.includes(t(locale, 'hint.reward_loading')));
    assert.ok((pending.match(/<button[^>]*disabled=""/g) ?? []).length >= 3);

    const hud = renderToStaticMarkup(createElement(GameHud, {
      puzzle, playStyle: 'adventure', settings: { ...createDefaultSettings(), locale },
      elapsedSec: 0, hintsRevealed: 1, feedback: null, simulating: false,
      lives: 3, inputLocked: false, villageOrder: [], selectedVillager: null, coinSum: 0, coinHistory: [],
      onBack: noop, onPause: noop, onOpenHints: noop, onSubmitAnswer: noop,
      onSelectVillager: noop, onPlaceVillagerAtSlot: noop, onResetVillage: noop,
      onAddCoin: noop, onUndoCoin: noop, onResetCoins: noop,
    }));
    assert.ok(hud.includes(`${t(locale, 'life.label')}: 3/3`));
    assert.ok(hud.includes('1/3'));
    assert.ok(hud.includes(`aria-label="${t(locale, 'action.pause')}"`));
    for (const key of ['action.favorite', 'action.reset_camera', 'action.toggle_audio']) {
      assert.ok(!hud.includes(`aria-label="${t(locale, key)}"`));
    }
  }
  const pause = renderToStaticMarkup(createElement(PauseQuickActions, { locale, favorite: true, muted: true, onToggleFavorite: noop, onResetCamera: noop, onToggleMute: noop }));
  for (const key of ['action.favorite_short', 'action.camera_short', 'action.audio_off']) assert.ok(pause.includes(t(locale, key)));
  assert.equal((pause.match(/aria-pressed="true"/g) ?? []).length, 2);
}

// The shared real ad transaction grants progress only when its positive
// native reward resolves. Mock repeated, cancelled and failed SDK outcomes.
const storage = new MemoryStorage();
let store = new PuzzleHintStore(() => storage);
const id = 'rewarded-hints';
store.openFreeHint(id);
let available = true;
let loadFail = false;
let showResult: () => Promise<{ amount: number }> = async () => ({ amount: 1 });
const request = createRewardedAdRunner({
  isAvailable: () => available,
  initialize: async () => true,
  prepare: async () => { if (loadFail) throw Error('offline'); return { adUnitId: 'sample-unit' }; },
  show: () => showResult(),
});
const watch = async (kind: 'hint' | 'answer', expected: number) => store.reward(id, kind, expected, await request());
available = false;
assert.equal((await watch('answer', 0)).answerAds, 0);
available = true;
loadFail = true;
assert.equal((await watch('hint', 1)).hintsUnlocked, 1);
loadFail = false;
showResult = async () => { throw Error('REWARDED_AD_CANCELLED'); };
assert.equal((await watch('answer', 0)).answerAds, 0);
showResult = async () => ({ amount: 0 });
assert.equal((await watch('answer', 0)).answerAds, 0);
let deliver!: (reward: { amount: number }) => void;
showResult = () => new Promise(resolve => { deliver = resolve; });
const pending = watch('answer', 0);
assert.equal((await watch('answer', 0)).answerAds, 0);
deliver({ amount: 3 });
assert.equal((await pending).answerAds, 1, 'One video always grants one answer credit regardless of SDK amount');
store = new PuzzleHintStore(() => storage);
assert.equal(store.get(id).answerAds, 1);
showResult = async () => ({ amount: 1 });
assert.equal((await watch('answer', 1)).answerAds, 2);
assert.equal(store.get(id).hintsUnlocked, 1, 'Answer reward does not unlock paid hints');
storage.setItem('peekamind_save_v1', 'preserve');
storage.setItem('peekamind_puzzle_lives_v1:keep', 'preserve');
store.clearAll();
assert.deepEqual(new PuzzleHintStore(() => storage).get(id), { hintsUnlocked: 0, answerAds: 0 });
assert.equal(storage.getItem('peekamind_save_v1'), 'preserve');
assert.equal(storage.getItem('peekamind_puzzle_lives_v1:keep'), 'preserve');

console.log(`Hint validation passed: ${puzzleCount} puzzle scenarios across all 10 worlds and both languages, plus independent ad gates, DOM checks, persistence, failed/cancelled ads, one-star cap, and moved Pause controls.`);

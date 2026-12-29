import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { BrainChallengePanel, NoLivesDialog } from '../src/components/PuzzleLives';
import { BRAIN_CHALLENGE_LENGTH, BrainChallenge, generateBrainQuestions, type BrainChallengeSnapshot } from '../src/core/brainChallenge';
import { brainRotation, brainPoolSizes } from '../src/core/brainRotation';
import { WORLDS } from '../src/core/catalog';
import { t } from '../src/core/i18n';
import { MAX_PUZZLE_LIVES, PuzzleLifeStore } from '../src/core/puzzleLives';
import type { LocaleCode } from '../src/core/types';
import { generatePuzzle, generateDailyPuzzle, generateMixedChallenge, submitPuzzleAttempt } from '../src/puzzles';

class MemoryStorage {
  private records = new Map<string, string>();
  get length() { return this.records.size; }
  key(index: number) { return [...this.records.keys()][index] ?? null; }
  getItem(key: string) { return this.records.get(key) ?? null; }
  setItem(key: string, value: string) { this.records.set(key, value); }
  removeItem(key: string) { this.records.delete(key); }
}

const locales: LocaleCode[] = ['en-US', 'id-ID'];
let generatedCount = 0;
let lifecycleCount = 0;

// Solve generated questions independently via their visible information.
function solveVisible(question: BrainChallengeSnapshot['question'], locale: LocaleCode): string {
  if (question.category === 'pattern') {
    const [a, b, c, d] = question.series!.slice(0, 4).map(Number);
    const gaps = [b - a, c - b, d - c];
    if (gaps[0] === gaps[1]) return String(d + gaps[0]);
    if (gaps[0] === gaps[2]) return String(d + gaps[1]);
    return String(d + gaps[2] + gaps[2] - gaps[1]);
  }
  if (question.category === 'numbers') {
    const [a, b, c] = question.prompt.match(/\d+/g)!.map(Number);
    if (question.prompt.includes(locale === 'id-ID' ? 'Piko punya' : 'Piko has')) return String(a * b - c);
    if (question.prompt.includes(locale === 'id-ID' ? 'Momo mengumpulkan' : 'Momo collects')) return String(a * b + c);
    return String(a / b);
  }
  const lines = question.prompt.split('\n');
  const pairs = lines.slice(0, 3).map(line => line.match(/\b(Piko|Momo|Bibi|Lumi)\b/g)!);
  const beginning = pairs.find(([a]) => !pairs.some(([, b]) => a === b))![0];
  const order = [beginning];
  while (order.length < 4) order.push(pairs.find(([a]) => a === order.at(-1))![1]);
  const rank = Number(lines[3].match(/\d+/)![0]);
  return order[rank - 1];
}

for (const locale of locales) {
  for (let seed = 0; seed < 1000; seed++) {
    const questions = generateBrainQuestions(locale, seed);
    assert.deepEqual(questions, generateBrainQuestions(locale, seed));
    assert.equal(questions.length, BRAIN_CHALLENGE_LENGTH);
    assert.equal(new Set(questions.map(q => q.category)).size, 3);
    for (const q of questions) {
      assert.equal(q.choices.length, 4);
      assert.equal(new Set(q.choices.map(c => c.label)).size, 4);
      assert.equal(new Set(q.choices.map(c => c.id)).size, 4);
      const solution = q.choices.find(c => c.id === q.correctChoiceId);
      assert.equal(solution?.label, solveVisible(q, locale), `${locale} seed ${seed} ${q.prompt}`);
      generatedCount++;
    }
  }
}

function exhaust(store: PuzzleLifeStore, id: string) {
  for (let i = 0; i < MAX_PUZZLE_LIVES; i++) store.lose(id);
  assert.deepEqual(store.get(id), { lives: 0, wrongAttempts: MAX_PUZZLE_LIVES });
}
function solveStep(run: BrainChallenge, locale: LocaleCode, seed: number, index: number) {
  const snapshot = run.snapshot();
  assert.equal(snapshot.phase, 'question');
  assert.equal(snapshot.completed, index);
  assert.ok(!('correctChoiceId' in snapshot.question), 'UI snapshot does not contain answer key');
  const question = generateBrainQuestions(locale, seed)[index];
  assert.equal(snapshot.question.id, question.id);
  const update = run.submit(question.id, question.correctChoiceId);
  assert.equal(update.changed, true);
  assert.equal(update.snapshot.completed, index + 1);
  return update;
}
function finish(run: BrainChallenge, locale: LocaleCode, seed: number) {
  for (let i = 0; i < BRAIN_CHALLENGE_LENGTH; i++) {
    const update = solveStep(run, locale, seed, i);
    if (i < BRAIN_CHALLENGE_LENGTH - 1) {
      assert.equal(update.snapshot.phase, 'next');
      assert.equal(update.reward, undefined);
      assert.equal(run.submit(update.snapshot.question.id, '0').changed, false);
      assert.equal(run.advance(update.snapshot.question.id).phase, 'question');
    } else {
      assert.equal(update.snapshot.phase, 'won');
      assert.equal(update.reward?.lives, 1);
      return update;
    }
  }
  throw new Error('Unreachable');
}

// Production draws cards lazily, unlike the explicit seed fixture above.
// Check the actual prompts, ignoring the order of the three logic clues.
for (const locale of locales) {
  brainRotation.clear();
  const store = new PuzzleLifeStore(() => undefined);
  const target = 'rotating';
  exhaust(store, target);
  const seen = { pattern: new Set<string>(), numbers: new Set<string>(), logic: new Set<string>() };
  for (let i = 0; i < 693; i++) {
    const run = BrainChallenge.start(target, locale, store)!;
    for (let j = 0; j < BRAIN_CHALLENGE_LENGTH; j++) {
      const q = run.snapshot().question;
      const bucket = seen[q.category];
      const size = brainPoolSizes[q.category].reduce((a,b) => a+b, 0);
      if (bucket.size === size) bucket.clear();
      const key = q.series?.join('|') ?? q.prompt.split('\n').sort().join('|');
      assert.ok(!bucket.has(key), key);
      bucket.add(key);
      const answer = solveVisible(q, locale);
      const choice = q.choices.find(c => c.label === answer);
      assert.ok(choice, key);
      const result = run.submit(q.id, choice.id);
      assert.equal(result.snapshot.phase, j === 2 ? 'won' : 'next');
      if (j < 2) run.advance(q.id);
      generatedCount++;
    }
    assert.equal(store.get(target).lives, 1);
    store.lose(target);
  }
}

// Actual campaign, daily and mixed puzzle IDs can all recover via the same gate.
for (const locale of locales) {
  const puzzles = [
    ...WORLDS.flatMap(w => Array.from({ length: 30 }, (_, i) => generatePuzzle(w.id, i + 1, locale))),
    ...WORLDS.map(w => generatePuzzle(w.id, 101, locale)),
    ...Array.from({ length: 31 }, (_, i) => generateDailyPuzzle(locale, `2026-12-${String(i + 1).padStart(2, '0')}`)),
    ...generateMixedChallenge(locale, 2026),
  ];
  for (const puzzle of puzzles) {
    const storage = new MemoryStorage();
    const store = new PuzzleLifeStore(() => storage);
    assert.equal(BrainChallenge.start(puzzle.id, locale, store, 1), null);
    exhaust(store, puzzle.id);
    const unrelated = 'unrelated-puzzle';
    exhaust(store, unrelated);
    const seed = lifecycleCount + 1500;
    const run = BrainChallenge.start(puzzle.id, locale, store, seed)!;
    for (let i = 0; i < BRAIN_CHALLENGE_LENGTH; i++) {
      assert.equal(submitPuzzleAttempt(puzzle, puzzle.correctAnswer, locale, store).status, 'blocked');
      const update = solveStep(run, locale, seed, i);
      if (i < BRAIN_CHALLENGE_LENGTH - 1) {
        assert.equal(store.get(puzzle.id).lives, 0);
        assert.equal(new PuzzleLifeStore(() => storage).get(puzzle.id).lives, 0);
        assert.equal(run.submit(update.snapshot.question.id, '0').changed, false);
        run.advance(update.snapshot.question.id);
      } else {
        assert.deepEqual(update.reward, { lives: 1, wrongAttempts: MAX_PUZZLE_LIVES });
      }
    }
    assert.equal(store.get(unrelated).lives, 0);
    assert.deepEqual(new PuzzleLifeStore(() => storage).get(puzzle.id), { lives: 1, wrongAttempts: MAX_PUZZLE_LIVES });
    assert.equal(run.submit(run.snapshot().question.id, '0').changed, false);
    assert.equal(store.get(puzzle.id).lives, 1);
    const original = submitPuzzleAttempt(puzzle, puzzle.correctAnswer, locale, store);
    assert.equal(original.status, 'evaluated');
    if (original.status === 'evaluated') {
      assert.equal(original.evaluation.correct, true);
      assert.equal(original.attempts, MAX_PUZZLE_LIVES + 1);
    }
    lifecycleCount++;
  }
}

// Fail on each possible question. No reward, no stale/subsequent answer,
// fresh seed on retry, and a cancelled attempt cannot be resumed.
for (const locale of locales) {
  for (let failAt = 0; failAt < 3; failAt++) {
    const store = new PuzzleLifeStore(() => undefined);
    const target = 'offline';
    exhaust(store, target);
    let seed = failAt + 200;
    const run = BrainChallenge.start(target, locale, store, seed)!;
    for (let i = 0; i < failAt; i++) {
      const result = solveStep(run, locale, seed, i);
      run.advance(result.snapshot.question.id);
    }
    const question = generateBrainQuestions(locale, seed)[failAt];
    assert.equal(run.submit('stale-question', question.correctChoiceId).changed, false);
    assert.equal(run.submit(question.id, 'invalid-choice').changed, false);
    const wrong = question.choices.find(c => c.id !== question.correctChoiceId)!;
    assert.equal(run.submit(question.id, wrong.id).snapshot.phase, 'failed');
    assert.equal(run.snapshot().completed, failAt);
    assert.equal(run.advance(question.id).phase, 'failed');
    assert.equal(run.submit(question.id, question.correctChoiceId).changed, false);
    assert.equal(store.get(target).lives, 0);
    const retry = BrainChallenge.start(target, locale, store, ++seed)!;
    assert.notEqual(retry.snapshot().question.id, question.id);
    assert.equal(retry.submit(question.id, question.correctChoiceId).changed, false);
    retry.cancel();
    assert.equal(retry.submit(retry.snapshot().question.id, '0').changed, false);
    assert.equal(store.get(target).lives, 0);
    finish(BrainChallenge.start(target, locale, store, seed + 100)!, locale, seed + 100);
    assert.equal(store.get(target).lives, 1);
  }
}

// An ad reward or a new depletion invalidates a challenge from an earlier lock.
const store = new PuzzleLifeStore(() => undefined);
exhaust(store, 'concurrent');
const old = BrainChallenge.start('concurrent', 'en-US', store, 800)!;
const other = BrainChallenge.start('concurrent', 'en-US', store, 801)!;
store.reward('concurrent', true);
store.lose('concurrent');
assert.equal(old.submit(old.snapshot().question.id, '0').snapshot.phase, 'cancelled');
assert.equal(other.submit(other.snapshot().question.id, '0').snapshot.phase, 'cancelled');
assert.equal(store.get('concurrent').lives, 0);
finish(BrainChallenge.start('concurrent', 'en-US', store, 802)!, 'en-US', 802);
assert.deepEqual(store.get('concurrent'), { lives: 1, wrongAttempts: MAX_PUZZLE_LIVES + 1 });

const raceStore = new PuzzleLifeStore(() => undefined);
exhaust(raceStore, 'race');
const winner = BrainChallenge.start('race', 'en-US', raceStore, 901)!;
const late = BrainChallenge.start('race', 'en-US', raceStore, 902)!;
finish(winner, 'en-US', 901);
assert.equal(late.submit(late.snapshot().question.id, '0').snapshot.phase, 'cancelled');
assert.equal(raceStore.get('race').lives, 1);

// Render both languages and all user-facing phases, including offline entry.
const noop = () => {};
for (const locale of locales) {
  const uiStore = new PuzzleLifeStore(() => undefined);
  exhaust(uiStore, 'ui');
  const run = BrainChallenge.start('ui', locale, uiStore, 99)!;
  const dialogProps = {
    locale, loading: false, error: false, adsSupported: false, challenge: null as BrainChallengeSnapshot | null,
    onStartChallenge: noop, onChallengeAnswer: noop, onChallengeNext: noop, onChallengeBack: noop,
    onWatchAd: noop, onExit: noop,
  };
  const entry = renderToStaticMarkup(createElement(NoLivesDialog, dialogProps));
  assert.ok(entry.includes(t(locale, 'life.challenge_title')));
  assert.ok(entry.includes(t(locale, 'life.challenge_short')));
  assert.ok(entry.includes(t(locale, 'life.watch_ad')));
  assert.ok(entry.includes(t(locale, 'life.exit')));
  const challengeButton = entry.match(/<button[^>]*>[^]*?<\/button>/g)!.find(b => b.includes(t(locale, 'life.challenge_title')))!;
  assert.ok(!challengeButton.includes('disabled=""'));
  const busyEntry = renderToStaticMarkup(createElement(NoLivesDialog, { ...dialogProps, loading: true, adsSupported: true }));
  assert.ok(busyEntry.match(/<button[^>]*>[^]*?<\/button>/g)!.find(b => b.includes(t(locale, 'life.challenge_title')))!.includes('disabled=""'));
  const panel = (snapshot: BrainChallengeSnapshot) => renderToStaticMarkup(createElement(BrainChallengePanel, {
    locale, challenge: snapshot, onAnswer: noop, onNext: noop, onRetry: noop, onBack: noop,
  }));
  assert.ok(panel(run.snapshot()).includes(t(locale, 'life.challenge_rule')));
  const next = solveStep(run, locale, 99, 0);
  assert.ok(panel(next.snapshot).includes(t(locale, 'life.challenge_next')));
  run.advance(next.snapshot.question.id);
  const q = generateBrainQuestions(locale, 99)[1];
  const miss = run.submit(q.id, q.choices.find(c => c.id !== q.correctChoiceId)!.id);
  assert.ok(panel(miss.snapshot).includes(t(locale, 'life.challenge_retry')));
  assert.ok(!panel(miss.snapshot).includes('brain-challenge-choice '), 'Failure screen must not leave answer buttons active');
}

console.log(`Brain Challenge validation passed: ${generatedCount} independently solved questions, ${lifecycleCount} original puzzle recovery lifecycles, plus failures, cancel/retry, duplicate taps, concurrent rewards and offline UI.`);

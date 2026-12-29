import { puzzleLives, type PuzzleLifeRecord, type PuzzleLifeStore } from './puzzleLives';
import { createSeededRng, randInt, shuffleWithRng } from './rng';
import { brainRotation } from './brainRotation';
import type { LocaleCode } from './types';

export const BRAIN_CHALLENGE_LENGTH = 3;
export type BrainCategory = 'pattern' | 'numbers' | 'logic';

export interface BrainQuestion {
  id: string;
  category: BrainCategory;
  prompt: string;
  series?: string[];
  choices: { id: string; label: string }[];
}
interface GeneratedQuestion extends BrainQuestion {
  correctChoiceId: string;
}

export type BrainChallengePhase = 'question' | 'next' | 'failed' | 'won' | 'cancelled';
export interface BrainChallengeSnapshot {
  phase: BrainChallengePhase;
  completed: number;
  question: BrainQuestion;
}
export interface BrainChallengeUpdate {
  changed: boolean;
  snapshot: BrainChallengeSnapshot;
  reward?: PuzzleLifeRecord;
}

let lastSeed: number | undefined;
function newSeed(): number {
  let seed: number;
  try {
    seed = globalThis.crypto.getRandomValues(new Uint32Array(1))[0];
  } catch {
    seed = Math.floor(Math.random() * 0x100000000);
  }
  if (seed === lastSeed) seed = (seed + 1) >>> 0;
  lastSeed = seed;
  return seed;
}

/** Three short, self-contained original questions. All are generated on the
 * device with distinct options, so every challenge works without a network or
 * the scene/prompt dependencies of the campaign puzzles. */
export function generateBrainQuestions(locale: LocaleCode, seed: number): GeneratedQuestion[] {
  const rng = createSeededRng(seed);
  const categories = shuffleWithRng<BrainCategory>(rng, ['pattern', 'numbers', 'logic']);

  return categories.map((category, index) => makeQuestion(locale,seed,category,index,rng));
}

function makeQuestion(locale: LocaleCode, seed: number, category: BrainCategory, index: number,
  rng: () => number, card?: { variant: number; item: number }): GeneratedQuestion {
  const isId = locale === 'id-ID';
  const numericOptions = (answer: number): string[] => {
    const distractors = shuffleWithRng(rng, [-9, -6, -4, -3, -2, -1, 1, 2, 3, 4, 6, 9])
      .map(offset => answer + offset).filter(value => value >= 0);
    return [answer, ...distractors.slice(0, 3)].map(String);
  };

  let prompt: string;
  let labels: string[];
  let solution: string;
  let series: string[] | undefined;
  if (category === 'pattern') {
    const first = card ? 2 + card.item % 11 : randInt(rng, 2, 12);
    const step = card ? 2 + Math.floor(card.item / 11) % 7 : randInt(rng, 2, 8);
    const variant = card?.variant ?? randInt(rng, 0, 2);
    let values: number[];
    if (variant === 0) {
      values = Array.from({ length: 5 }, (_, i) => first + step * i);
      prompt = isId ? 'Pola bertambah dengan selisih tetap. Angka berikutnya?' : 'The pattern increases by a constant amount. What comes next?';
    } else if (variant === 1) {
      const growth = card ? 1 + Math.floor(card.item / 77) : randInt(rng, 1, 3);
      values = Array.from({ length: 5 }, (_, i) => first + step * i + growth * i * (i - 1) / 2);
      prompt = isId ? 'Selisihnya terus bertambah secara teratur. Angka berikutnya?' : 'Each increase grows by the same amount. What comes next?';
    } else {
      const other = step + (card ? 1 + Math.floor(card.item / 77) : randInt(rng, 1, 5));
      values = [first];
      for (let i = 0; i < 4; i++) values.push(values[i] + (i % 2 === 0 ? step : other));
      prompt = isId ? 'Dua selisih bergantian. Angka berikutnya?' : 'Two increases alternate. What comes next?';
    }
    solution = String(values[4]);
    series = [...values.slice(0, 4).map(String), '?'];
    labels = numericOptions(values[4]);
  } else if (category === 'numbers') {
    const groups = card ? 3 + card.item % 6 : randInt(rng, 3, 8);
    const perGroup = card ? 4 + Math.floor(card.item / 6) % 6 : randInt(rng, 4, 9);
    const variant = card?.variant ?? randInt(rng, 0, 2);
    const extra = card ? 2 + Math.floor(card.item / 36) : randInt(rng, 2, 9);
    let answer: number;
    if (variant === 0) {
      answer = groups * perGroup - extra;
      prompt = isId
        ? `Piko punya ${groups} kotak, masing-masing berisi ${perGroup} kubus. Ia memberikan ${extra} kubus. Berapa sisanya?`
        : `Piko has ${groups} boxes with ${perGroup} cubes each. Piko gives away ${extra} cubes. How many remain?`;
    } else if (variant === 1) {
      answer = groups * perGroup + extra;
      prompt = isId
        ? `Momo mengumpulkan ${groups} kantong berisi ${perGroup} koin masing-masing, lalu menemukan ${extra} koin lagi. Berapa totalnya?`
        : `Momo collects ${groups} bags with ${perGroup} coins each, then finds ${extra} more coins. What is the total?`;
    } else {
      answer = card ? 6 + Math.floor(card.item / 6) : perGroup + extra;
      const total = groups * answer;
      prompt = isId
        ? `Bibi membagi ${total} permata sama rata kepada ${groups} teman. Berapa yang diterima setiap teman?`
        : `Bibi shares ${total} gems equally among ${groups} friends. How many does each friend receive?`;
    }
    solution = String(answer);
    labels = numericOptions(answer);
  } else {
    const pool = ['Piko', 'Momo', 'Bibi', 'Lumi'];
    let permutation = card?.item ?? 0;
    const names = card ? Array.from({ length: 4 }, () => {
      const i = permutation % pool.length;
      permutation = Math.floor(permutation / pool.length);
      return pool.splice(i,1)[0];
    }) : shuffleWithRng(rng,pool);
    const rank = card?.variant ?? randInt(rng, 0, names.length - 1);
    const clues = shuffleWithRng(rng, names.slice(0, -1).map((name, i) => isId
      ? `${name} berada sebelum ${names[i + 1]}.`
      : `${name} is before ${names[i + 1]}.`));
    prompt = [...clues, isId ? `Siapa di posisi ke-${rank + 1}?` : `Who is in position ${rank + 1}?`].join('\n');
    solution = names[rank];
    labels = names;
  }
  const choices = shuffleWithRng(rng, labels).map((label, i) => ({ id: String(i), label }));
  return {
    id: `brain:${seed}:${index}`, category, prompt, series, choices,
    correctChoiceId: choices.find(choice => choice.label === solution)!.id,
  };
}

/** One challenge is bound to the exact exhausted puzzle and depletion.
 * The current question ID and phase reject duplicate/stale button presses.
 * Only three correct submissions unlock the original puzzle, once. */
export class BrainChallenge {
  private phase: BrainChallengePhase = 'question';
  private completed = 0;
  private readonly questions: GeneratedQuestion[];
  private readonly categories: BrainCategory[];
  private readonly runSeed: number;
  private readonly locale: LocaleCode;
  private readonly depletionAttempts: number;

  private constructor(
    readonly targetId: string,
    locale: LocaleCode,
    seed: number | undefined,
    private readonly store: PuzzleLifeStore,
  ) {
    this.locale = locale;
    this.runSeed = seed ?? newSeed();
    this.categories = shuffleWithRng<BrainCategory>(createSeededRng(this.runSeed), ['pattern','numbers','logic']);
    this.questions = seed === undefined ? [] : generateBrainQuestions(locale,seed);
    this.prepareCurrent();
    this.depletionAttempts = store.get(targetId).wrongAttempts;
  }

  private prepareCurrent() {
    if (this.questions[this.completed]) return;
    const category = this.categories[this.completed];
    const card = brainRotation.next(category, this.runSeed);
    this.questions.push(makeQuestion(this.locale,this.runSeed,category,this.completed,
      createSeededRng(this.runSeed + this.completed),card));
  }

  static start(targetId: string, locale: LocaleCode, store: PuzzleLifeStore = puzzleLives, seed?: number): BrainChallenge | null {
    if (store.get(targetId).lives !== 0) return null;
    return new BrainChallenge(targetId, locale, seed, store);
  }

  snapshot(): BrainChallengeSnapshot {
    const index = this.phase === 'next' || this.phase === 'won' ? this.completed - 1 : this.completed;
    const source = this.questions[Math.max(0, Math.min(index, this.questions.length - 1))];
    return {
      phase: this.phase, completed: this.completed,
      question: {
        id: source.id, category: source.category, prompt: source.prompt,
        series: source.series && [...source.series],
        choices: source.choices.map(choice => ({ ...choice })),
      },
    };
  }

  private isCurrentDepletion(): boolean {
    const life = this.store.get(this.targetId);
    return life.lives === 0 && life.wrongAttempts === this.depletionAttempts;
  }

  private unchanged(): BrainChallengeUpdate {
    return { changed: false, snapshot: this.snapshot() };
  }

  submit(questionId: string, choiceId: string): BrainChallengeUpdate {
    if (this.phase !== 'question') return this.unchanged();
    if (!this.isCurrentDepletion()) {
      this.cancel();
      return { changed: true, snapshot: this.snapshot() };
    }
    const question = this.questions[this.completed];
    if (question.id !== questionId || !question.choices.some(choice => choice.id === choiceId)) return this.unchanged();
    if (choiceId !== question.correctChoiceId) {
      this.phase = 'failed';
      return { changed: true, snapshot: this.snapshot() };
    }
    this.completed++;
    if (this.completed < BRAIN_CHALLENGE_LENGTH) {
      this.phase = 'next';
      return { changed: true, snapshot: this.snapshot() };
    }
    // Mark terminal before persisting, so repeated callbacks cannot grant twice.
    this.phase = 'won';
    const reward = this.store.reward(this.targetId, true);
    return { changed: true, snapshot: this.snapshot(), reward };
  }

  advance(questionId: string): BrainChallengeSnapshot {
    if (this.phase === 'next' && this.snapshot().question.id === questionId) {
      this.phase = this.isCurrentDepletion() ? 'question' : 'cancelled';
      if (this.phase === 'question') this.prepareCurrent();
    }
    return this.snapshot();
  }

  cancel(): void {
    if (this.phase !== 'won') this.phase = 'cancelled';
  }
}

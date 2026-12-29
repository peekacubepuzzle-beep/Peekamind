import type { LocaleCode, PuzzleInstance } from './types';
import { buildPuzzleWalkthrough, formatPuzzleAnswer, type PuzzleWalkthrough } from './puzzleSolution';

export const HINT_TIERS = 3;
export const ANSWER_ADS_REQUIRED = 2;
const KEY_PREFIX = 'peekamind_puzzle_hints_v1:';
export type HintRewardKind = 'hint' | 'answer';
export interface HintProgress { hintsUnlocked: number; answerAds: number }
type HintStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'>;

export const emptyHintProgress = (): HintProgress => ({ hintsUnlocked: 0, answerAds: 0 });

/** Entitlements are local to the exact unsolved puzzle ID. Reopening its
 * panel, replaying an unsolved level, or restarting the app cannot reset
 * assistance or already-earned ad progress. */
export class PuzzleHintStore {
  private memory = new Map<string, HintProgress>();

  constructor(private readonly storage: () => HintStorage | undefined = () => {
    try { return typeof window === 'undefined' ? undefined : window.localStorage; }
    catch { return undefined; }
  }) {}

  get(id: string): HintProgress {
    const cached = this.memory.get(id);
    if (cached) return { ...cached };
    try {
      const raw = this.storage()?.getItem(KEY_PREFIX + id);
      if (raw) {
        const value = JSON.parse(raw) as Partial<HintProgress>;
        if (typeof value.hintsUnlocked === 'number' && Number.isInteger(value.hintsUnlocked) &&
            value.hintsUnlocked >= 1 && value.hintsUnlocked <= HINT_TIERS &&
            typeof value.answerAds === 'number' && Number.isInteger(value.answerAds) &&
            value.answerAds >= 0 && value.answerAds <= ANSWER_ADS_REQUIRED) {
          return { hintsUnlocked: value.hintsUnlocked, answerAds: value.answerAds };
        }
      }
    } catch { /* Continue with local session state if storage is unavailable. */ }
    return emptyHintProgress();
  }

  private write(id: string, value: HintProgress): HintProgress {
    this.memory.set(id, { ...value });
    try { this.storage()?.setItem(KEY_PREFIX + id, JSON.stringify(value)); }
    catch { /* Keep earned progress for the active session. */ }
    return { ...value };
  }

  openFreeHint(id: string): HintProgress {
    const before = this.get(id);
    if (before.hintsUnlocked > 0) return before;
    return this.write(id, { ...before, hintsUnlocked: 1 });
  }

  /** expectedProgress identifies the exact pending ad placement. A duplicate
   * callback for a previous tier or answer step cannot unlock anything else. */
  reward(id: string, kind: HintRewardKind, expectedProgress: number, earned: boolean): HintProgress {
    const before = this.get(id);
    if (!earned || before.hintsUnlocked < 1) return before;
    if (kind === 'hint' && before.hintsUnlocked === expectedProgress && before.hintsUnlocked < HINT_TIERS) {
      return this.write(id, { ...before, hintsUnlocked: before.hintsUnlocked + 1 });
    }
    if (kind === 'answer' && before.answerAds === expectedProgress && before.answerAds < ANSWER_ADS_REQUIRED) {
      return this.write(id, { ...before, answerAds: before.answerAds + 1 });
    }
    return before;
  }

  complete(id: string): void {
    this.memory.delete(id);
    try { this.storage()?.removeItem(KEY_PREFIX + id); }
    catch { this.memory.set(id, emptyHintProgress()); }
  }

  clearAll(): void {
    this.memory.clear();
    try {
      const storage = this.storage();
      if (!storage) return;
      for (let i = storage.length - 1; i >= 0; i--) {
        const key = storage.key(i);
        if (key?.startsWith(KEY_PREFIX)) storage.removeItem(key);
      }
    } catch { /* Storage may be disabled. */ }
  }
}

export const puzzleHints = new PuzzleHintStore();

export function isAnswerUnlocked(progress: HintProgress): boolean {
  return progress.answerAds === ANSWER_ADS_REQUIRED;
}

/** Never return the answer before both rewards have been recorded.
 * Translate serialized IDs into the same visible labels used by the HUD. */
export function revealedAnswerLabel(puzzle: PuzzleInstance, progress: HintProgress): string | null {
  if (!isAnswerUnlocked(progress)) return null;
  return formatPuzzleAnswer(puzzle);
}

/** The solution itself is not created or rendered before both rewards.
 * Reopening an entitled puzzle needs no additional advertisements. */
export function getUnlockedWalkthrough(puzzle: PuzzleInstance, locale: LocaleCode, progress: HintProgress): PuzzleWalkthrough | null {
  return isAnswerUnlocked(progress) ? buildPuzzleWalkthrough(puzzle, locale) : null;
}

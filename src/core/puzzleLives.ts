/** Each unsolved puzzle gets three lives, identified by its deterministic ID
 * (mode, level, seed). A wrong submission is committed before showing feedback.
 * Separate keys keep small writes inexpensive and independent of save backups. */
export const MAX_PUZZLE_LIVES = 3;
const LEGACY_MAX_PUZZLE_LIVES = 2;
const KEY_PREFIX = 'peekamind_puzzle_lives_v1:';
export interface PuzzleLifeRecord { lives: number; wrongAttempts: number }
type LifeStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'>;
const fresh = (): PuzzleLifeRecord => ({ lives: MAX_PUZZLE_LIVES, wrongAttempts: 0 });

export class PuzzleLifeStore {
  private memory = new Map<string, PuzzleLifeRecord>();
  constructor(private readonly storage: () => LifeStorage | undefined = () => {
    try { return typeof window === 'undefined' ? undefined : window.localStorage; }
    catch { return undefined; }
  }) {}

  get(id: string): PuzzleLifeRecord {
    const cached = this.memory.get(id);
    if (cached) return { ...cached };
    try {
      const raw = this.storage()?.getItem(KEY_PREFIX + id);
      if (raw) {
        const value = JSON.parse(raw) as Partial<PuzzleLifeRecord> & { capacity?: number };
        if (typeof value.lives === 'number' && Number.isInteger(value.lives) && value.lives >= 0 && value.lives <= MAX_PUZZLE_LIVES &&
            typeof value.wrongAttempts === 'number' && Number.isSafeInteger(value.wrongAttempts) && value.wrongAttempts >= 1) {
          const record = { lives: value.lives, wrongAttempts: value.wrongAttempts };
          // Saves written by the previous two-life version have no capacity.
          // Grant the extra starting life once, without resetting prior misses.
          if (value.capacity === undefined && value.lives <= LEGACY_MAX_PUZZLE_LIVES) {
            return this.write(id, {
              lives: Math.min(MAX_PUZZLE_LIVES, record.lives + MAX_PUZZLE_LIVES - LEGACY_MAX_PUZZLE_LIVES),
              wrongAttempts: record.wrongAttempts,
            });
          }
          return record;
        }
      }
    } catch { /* Memory still protects the active session if storage is unavailable. */ }
    return fresh();
  }

  private write(id: string, value: PuzzleLifeRecord): PuzzleLifeRecord {
    this.memory.set(id, { ...value });
    try { this.storage()?.setItem(KEY_PREFIX + id, JSON.stringify({ ...value, capacity: MAX_PUZZLE_LIVES })); }
    catch { /* Keep protection in memory if persistence is unavailable. */ }
    return { ...value };
  }

  lose(id: string): PuzzleLifeRecord {
    const before = this.get(id);
    if (before.lives === 0) return before;
    return this.write(id, { lives: before.lives - 1, wrongAttempts: before.wrongAttempts + 1 });
  }

  /** Only called after a verified native ad reward or completed Brain Challenge; never stack rewards above one. */
  reward(id: string, earned: boolean): PuzzleLifeRecord {
    const before = this.get(id);
    if (!earned || before.lives !== 0) return before;
    return this.write(id, { ...before, lives: 1 });
  }

  complete(id: string): void {
    // A genuinely completed puzzle may be replayed as a new attempt.
    this.memory.delete(id);
    try { this.storage()?.removeItem(KEY_PREFIX + id); }
    catch { this.memory.set(id, fresh()); }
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

export const puzzleLives = new PuzzleLifeStore();

import { WORLDS } from '../core/catalog';
import { puzzleLives, type PuzzleLifeStore } from '../core/puzzleLives';
import { puzzleHints, type PuzzleHintStore } from '../core/puzzleHints';
import { createSeededRng, getDailySeed, getTodayDateKey } from '../core/rng';
import type { LocaleCode, PlayStyle, PuzzleInstance, PuzzleModeId, SaveDataV1 } from '../core/types';
import { generateDailyPuzzle, generatePuzzle, getAdaptiveLevelRecommendation } from './index';
import { QUESTION_BANK, type QuestionGroup } from './questionBank';
import { fromRecipe, questionFamily, questionIdentity } from './recipes';

const KEY = 'peekamind_rotation_v1';
const worlds = WORLDS.map(w => w.id);
const indexes = new Map(worlds.map(mode => [mode, new Map(QUESTION_BANK[mode].flatMap(group =>
  group.codes.map(code => [code, group] as const)))]));
const indexOf = (mode: PuzzleModeId) => indexes.get(mode)!;
const tierOf = (level: number) => Math.min(5, Math.max(0, Math.floor((level-1)/5)));
const recipeLevel = (mode: PuzzleModeId, code: number) => mode === 'word_garden' ? ((code - 1) % 30) + 1 : code % 100;
type StoragePort = Pick<Storage,'getItem'|'setItem'|'removeItem'>;
interface Review { family: string; due: number; stage: number }
interface Deck {
  seen: number[];
  recent: number[];
  draws: number;
  reviews: Review[];
}
interface Ticket {
  mode: PuzzleModeId;
  code: number;
  level: number;
  date?: string;
}
interface RotationState {
  decks: Partial<Record<PuzzleModeId, Deck>>;
  pins: Record<string, Ticket>;
  recent: PuzzleModeId[];
}
const empty = (): RotationState => ({ decks: {}, pins: {}, recent: [] });
const emptyDeck = (): Deck => ({ seen: [], recent: [], draws: 0, reviews: [] });
const validWorld = (mode: PuzzleModeId) => worlds.includes(mode);
const natural = (n: number) => Number.isSafeInteger(n) && n >= 0;
const unique = <T>(arr: T[]) => [...new Set(arr)];
const slot = (style: PlayStyle, mode: PuzzleModeId, level: number) =>
  style === 'adventure' ? `level:${mode}:${level}` : style === 'practice' ? `practice:${mode}` : style;

function restore(raw: string): RotationState {
  const saved = JSON.parse(raw) as RotationState;
  const state = empty();
  for (const mode of worlds) {
    const d = saved.decks?.[mode];
    if (!d || !Array.isArray(d.seen) || !Array.isArray(d.recent) || !Array.isArray(d.reviews)) continue;
    const valid = (code: number) => indexOf(mode).has(code);
    const families = new Set(QUESTION_BANK[mode].map(g => g.family));
    state.decks[mode] = {
      seen: unique(d.seen.filter(valid)),
      recent: d.recent.filter(valid).slice(0, 8),
      draws: natural(d.draws) ? d.draws : 0,
      reviews: d.reviews.filter(r => r && families.has(r.family) && natural(r.due) && natural(r.stage) && r.stage <= 2).slice(0, 16),
    };
  }
  if (Array.isArray(saved.recent)) state.recent = saved.recent.filter(validWorld).slice(0, 10);
  for (const [key, pin] of Object.entries(saved.pins ?? {})) {
    if (!pin || !validWorld(pin.mode) || !indexOf(pin.mode).has(pin.code) ||
        !natural(pin.level) || pin.level < 1 || pin.level > 30 || tierOf(pin.level) !== tierOf(recipeLevel(pin.mode, pin.code))) continue;
    if (['quick','mixed','daily','zen','practice','challenge','adventure'].some(style =>
      slot(style as PlayStyle, pin.mode, pin.level) === key)) state.pins[key] = pin;
  }
  return state;
}

function materialize(pin: Ticket, locale: LocaleCode) {
  const p = fromRecipe(pin.mode, pin.code, locale);
  // Word Garden shuffles its labels per locale. The same ticket must
  // retain its life and reward records when the display language changes.
  if (pin.mode === 'word_garden') p.id = `word_garden:${p.levelNumber}:0`;
  p.id += ':bank1:' + pin.code;
  // A selected campaign slot retains its displayed rank and scoring scale.
  // Entitlements and lives stay attached to the underlying question ID.
  if (p.levelNumber !== pin.level) {
    p.scoringRule.basePoints += (pin.level - p.levelNumber) * (p.mode === 'word_garden' ? 4 : 5);
    p.levelNumber = pin.level;
    p.title = p.title.replace(/#\d+$/, '#' + pin.level);
  }
  return p;
}

export interface DrawRequest {
  style: PlayStyle;
  mode: PuzzleModeId;
  level: number;
  date?: string;
}

/** All game entry points draw from one content index. Only the displayed
 * question is consumed. An explicit replay reuses its ticket without drawing. */
export class QuestionRotation {
  private state?: RotationState;
  private active?: { key: string; pin: Ticket; id: string };
  constructor(
    private storage: () => StoragePort | undefined = () => typeof window === 'undefined' ? undefined : window.localStorage,
    private random = Math.random,
    private lives: Pick<PuzzleLifeStore,'get'> = puzzleLives,
    private hints: Pick<PuzzleHintStore,'get'> = puzzleHints,
  ) {}

  private get data() {
    if (!this.state) {
      this.state = empty();
      try {
        const raw = this.storage()?.getItem(KEY);
        if (raw) this.state = restore(raw);
      } catch { /* Corrupt or unavailable storage cannot block play. */ }
    }
    return this.state;
  }

  private persist() {
    try { this.storage()?.setItem(KEY, JSON.stringify(this.data)); } catch { /* Session-only fallback. */ }
  }

  clear() {
    this.state = empty();
    this.active = undefined;
    try { this.storage()?.removeItem(KEY); } catch { /* Session cleared. */ }
  }

  // Old saves contain the last 120 completed IDs. Reconstruct only the
  // requested world on first access, without loading every other bank.
  private deck(mode: PuzzleModeId, save: SaveDataV1) {
    const state = this.data;
    const existing = state.decks[mode];
    if (existing) return existing;
    const d = state.decks[mode] = emptyDeck();
    const history = save.history.filter(h => h.mode === mode);
    if (!history.length) return d;
    const locale = save.settings.locale;
    const previous = new Map<string, number>();
    for (const h of history) {
      if (typeof h.puzzleId !== 'string') continue;
      const [world,n,s,version,code] = h.puzzleId.split(':');
      if (world !== mode || !natural(+n) || +n < 1 || !natural(+s)) continue;
      const base = version === 'bank1' && indexOf(mode).has(+code)
        ? fromRecipe(mode,+code,locale)
        : generatePuzzle(mode,+n,locale);
      const old = version === 'bank1' || base.id === h.puzzleId ? base : generatePuzzle(mode,+n,locale,+s);
      const key = questionIdentity(old);
      if (!previous.has(key)) previous.set(key,previous.size);
    }
    if (previous.size) {
      const hits: { code: number; order: number }[] = [];
      for (const code of indexOf(mode).keys()) {
        const order = previous.get(questionIdentity(fromRecipe(mode,code,locale)));
        if (order !== undefined) hits.push({ code,order });
      }
      d.seen = hits.sort((a,b) => a.order-b.order).map(h => h.code);
      d.recent = d.seen.slice(0,8);
      d.draws = d.seen.length;
    }
    return d;
  }

  private invested(id: string) {
    return this.lives.get(id).wrongAttempts > 0 || this.hints.get(id).hintsUnlocked > 0;
  }

  // During a cycle reset, keep unfinished levels out of the other modes.
  // Temporary previews in automatic modes need no reservation.
  private reserved(mode: PuzzleModeId) {
    const held = new Set<number>();
    for (const [key, pin] of Object.entries(this.data.pins)) {
      if (pin.mode !== mode) continue;
      if (key.startsWith('level:') || this.invested(materialize(pin,'id-ID').id)) held.add(pin.code);
    }
    return held;
  }

  // Start with a round of all ten worlds. Thereafter favour the least
  // explored fraction, reserving small banks for later in the same cycle.
  private automaticWorld(rng: () => number): PuzzleModeId {
    const state = this.data;
    const available = worlds.filter(m => (state.decks[m]?.seen.length ?? 0) < indexOf(m).size);
    if (!available.length) {
      for (const mode of worlds) state.decks[mode]!.seen = [...this.reserved(mode)];
      return this.automaticWorld(rng);
    }
    const eligible = available.filter(m => !state.recent.slice(0,4).includes(m));
    let best = Infinity, chosen = available[0];
    for (const mode of eligible.length ? eligible : available) {
      const n = state.decks[mode]?.seen.length ?? 0;
      const fraction = n / indexOf(mode).size;
      const score = fraction + rng() * (n === 0 || fraction > .95 ? .0001 : .022) +
        (state.recent[0] === mode ? 2 : 0);
      if (score < best) { best = score; chosen = mode; }
    }
    return chosen;
  }

  private choose(mode: PuzzleModeId, d: Deck, target: number, fixed: boolean, rng: () => number) {
    const bank = indexOf(mode);
    const seen = new Set(d.seen);
    const groups = QUESTION_BANK[mode].filter(g => !fixed || g.tier === target);
    let pool = groups.map(group => ({ group, codes: group.codes.filter(code => !seen.has(code)) }))
      .filter(bucket => bucket.codes.length);
    if (!pool.length) {
      // Only recycle an exhausted eligible pool. Manually replaying one
      // tier never erases exposure to questions from the other tiers.
      const held = this.reserved(mode);
      d.seen = fixed ? d.seen.filter(code => bank.get(code)!.tier !== target || held.has(code)) : [...held];
      pool = groups.map(group => ({ group, codes: group.codes.filter(code => !held.has(code)) }))
        .filter(bucket => bucket.codes.length);
      // A tiny tier can be fully occupied by open levels. Reuse an existing
      // puzzle with its actual lives and hints in that exceptional case.
      if (!pool.length) pool = groups.map(group => ({ group, codes: group.codes }));
    }
    const last = d.recent.map(code => bank.get(code)!.family);
    const resting = new Set(d.reviews.filter(r => r.due > d.draws).map(r => r.family));
    const due = d.reviews.filter(r => r.due <= d.draws).sort((a,b) => a.due-b.due);
    const review = due.find(r => r.family !== last[0] && pool.some(b => b.group.family === r.family));
    // Space families using their remaining size. A very rare type is
    // spread over the round instead of being consumed in the first few draws.
    const counts = new Map<string,number>();
    for (const {group,codes} of pool) counts.set(group.family, (counts.get(group.family) ?? 0) + codes.length);
    const max = Math.max(...counts.values());
    const total = pool.reduce((sum, b) => sum + b.codes.length, 0);
    // If a family owns half the remaining cards we need to interleave it
    // now, otherwise the end of the round would be one long repeated run.
    const urgent = max * 2 >= total && counts.size > 1;
    const availableOutsideRecent = pool.some(b => b.codes.some(code => !d.recent.includes(code)));
    const score = (group: QuestionGroup) => {
      const f = group.family;
      const repeat = last[0] === f ? 50 : last[1] === f ? 1 : 0;
      const reserve = urgent && counts.get(f) === max ? -18 : 0;
      const difficulty = Math.abs(group.tier-target) * 1.6;
      return reserve + repeat + difficulty + (resting.has(f) ? 4 : 0) + (1 - counts.get(f)!/max) * 1.2 +
        (review?.family === f ? -10 : 0) + rng() * .85;
    };
    let best = Infinity, chosen = pool[0];
    for (const bucket of pool) {
      const avoidRecent = availableOutsideRecent && bucket.codes.every(code => d.recent.includes(code));
      const rank = score(bucket.group) + (avoidRecent ? 100 : 0) + (bucket.codes.every(c => c === d.recent[0]) ? 200 : 0);
      if (rank < best) { best = rank; chosen = bucket; }
    }
    // Small manual level pools may fit entirely inside the recent window.
    // Avoid the last exact item even when all other cards share a family.
    const fresh = chosen.codes.filter(code => !d.recent.includes(code));
    const candidates = fresh.length ? fresh : chosen.codes;
    if (!fresh.length) return candidates.reduce((a,b) => d.recent.indexOf(a) > d.recent.indexOf(b) ? a : b);
    return candidates[Math.floor(rng()*candidates.length)];
  }

  draw(save: SaveDataV1, request: DrawRequest): PuzzleInstance {
    const { style, level } = request;
    const state = this.data;
    const date = request.date ?? getTodayDateKey();
    const locale = save.settings.locale;
    const key = slot(style,request.mode,level);
    const pending = state.pins[key];
    this.active = undefined;
    if (pending && (style !== 'daily' || pending.date === date)) {
      const puzzle = materialize(pending,locale);
      if (style === 'adventure' || style === 'daily' || this.invested(puzzle.id)) {
        this.active = { key, pin: pending, id: puzzle.id };
        return puzzle;
      }
    }
    const fixed = style === 'adventure' && level >= 1 && level <= 30;
    const daily = style === 'daily';
    if (fixed || daily) {
      const old = daily ? generateDailyPuzzle(locale,date) : generatePuzzle(request.mode,level,locale);
      if (this.invested(old.id) || (daily && save.dailyHistory[date] && !pending)) return old;
    }
    const rng = daily ? createSeededRng(getDailySeed(date)) : this.random;
    const mode = fixed || style === 'practice' ? request.mode : this.automaticWorld(rng);
    const d = this.deck(mode,save);
    const target = tierOf(fixed ? level : getAdaptiveLevelRecommendation(save,mode));
    const code = this.choose(mode,d,target,fixed,rng);
    const pin: Ticket = { mode, code, level: fixed ? level : recipeLevel(mode, code), ...(daily ? {date} : {}) };
    const puzzle = materialize(pin,locale);
    if (!d.seen.includes(code)) d.seen.push(code);
    d.recent = [code,...d.recent].slice(0,8);
    d.draws++;
    state.recent = [mode,...state.recent].slice(0,10);
    state.pins[key] = pin;
    this.active = { key, pin, id: puzzle.id };
    this.persist();
    return puzzle;
  }

  /** Replay is intentional. A replay that loses lives must be resumable. */
  replay(puzzle: PuzzleInstance, style: PlayStyle) {
    const active = this.active;
    if (!active || active.id !== puzzle.id || style === 'daily') return;
    this.data.pins[active.key] = active.pin;
    this.persist();
  }

  complete(puzzle: PuzzleInstance, attempts: number, hints: number, revealed: boolean) {
    const active = this.active;
    if (!active || active.id !== puzzle.id) return;
    const { key, pin } = active;
    const d = this.data.decks[pin.mode] ??= emptyDeck();
    if (key !== 'daily') delete this.data.pins[key];
    const family = questionFamily(puzzle);
    const previous = d.reviews.find(r => r.family === family);
    const struggled = attempts > 1 || hints > 0 || revealed;
    if (struggled || (previous && d.draws > previous.due)) {
      d.reviews = d.reviews.filter(r => r.family !== family);
      const stage = struggled ? 0 : previous!.stage + 1;
      if (stage < 3) d.reviews.unshift({ family, due: d.draws + [5,12,25][stage], stage });
      d.reviews.length = Math.min(d.reviews.length, 16);
    }
    this.persist();
  }
}

export const questionRotation = new QuestionRotation();

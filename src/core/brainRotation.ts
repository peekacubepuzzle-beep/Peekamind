import { createSeededRng, shuffleWithRng } from './rng';
import type { BrainCategory } from './brainChallenge';

const key = 'peekamind_brain_rotation_v1';
// Every possible set of public givens is assigned one integer. E.g. the
// division question depends only on the group count and the integer share.
export const brainPoolSizes = {
  pattern: [77, 231, 385], // 11 starts × 7 gaps × (1 constant, 3 growing, 5 alternating)
  numbers: [288, 288, 78], // 6 groups × (6 sizes × 8 extras, or 13 shares)
  logic: [24, 24, 24, 24], // four possible ranks × 4! orders
};
type Cursor = { seed: number; index: number; last: number };
type Progress = Partial<Record<BrainCategory, Cursor>>;
type StoragePort = Pick<Storage,'getItem'|'setItem'|'removeItem'>;

export class BrainRotation {
  private state: Progress = {};
  private loaded = false;
  private orders = new Map<BrainCategory, number[]>();
  constructor(private storage: () => StoragePort | undefined = () => typeof window === 'undefined' ? undefined : window.localStorage) {}

  clear() {
    this.state = {};
    this.orders.clear();
    this.loaded = true;
    try { this.storage()?.removeItem(key); } catch { /* in-memory only */ }
  }

  next(category: BrainCategory, seed: number) {
    if (!this.loaded) {
      this.loaded = true;
      try {
        const saved = JSON.parse(this.storage()?.getItem(key) ?? '{}');
        if (saved && typeof saved === 'object' && !Array.isArray(saved)) this.state = saved;
      } catch { /* Start a fresh round. */ }
    }
    const sizes = brainPoolSizes[category];
    const total = sizes.reduce((n,size) => n + size, 0);
    let cursor = this.state[category];
    if (!cursor || !Number.isInteger(cursor.index) || cursor.index < 0 || cursor.index >= total || !Number.isSafeInteger(cursor.seed)) {
      cursor = this.state[category] = { seed, index: 0, last: cursor?.last ?? -1 };
      this.orders.delete(category);
    }
    let order = this.orders.get(category);
    if (!order) {
      const rng = createSeededRng(cursor.seed);
      const groups = sizes.map((size, family) =>
        shuffleWithRng(rng, Array.from({length:size}, (_,i) => i*4 + family)));
      order = [];
      // Merge independently shuffled variants in proportion to their size.
      for (let i=0; i<total; i++) {
        let best = -Infinity, choice = 0;
        for (let j=0; j<groups.length; j++) {
          if (!groups[j].length) continue;
          const priority = (i+1)*sizes[j]/total - (sizes[j]-groups[j].length) + rng()*.3;
          if (priority > best) { best = priority; choice = j; }
        }
        order.push(groups[choice].pop()!);
      }
      // Keep the new round deterministic through restarts, including a
      // swap that avoids reusing the very last card at the boundary.
      if (order[0] === cursor.last) [order[0],order[1]] = [order[1],order[0]];
      this.orders.set(category,order);
    }
    const value = order[cursor.index++];
    if (cursor.index === total) cursor.last = value;
    try { this.storage()?.setItem(key,JSON.stringify(this.state)); } catch { /* session-only */ }
    return { variant: value % 4, item: Math.floor(value/4) };
  }
}

export const brainRotation = new BrainRotation();

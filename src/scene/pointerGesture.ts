/** Distinguish taps, deliberate drags and multi-touch orbit/zoom.
 * A second finger or pointer cancellation can never submit an answer. */
export class ScenePointerGesture<T> {
  private pointers = new Set<number>();
  private start: { id: number; x: number; y: number; threshold: number; target: T | null; moved: boolean } | null = null;
  private cancelled = false;

  down(id: number, x: number, y: number, kind: string, target: T | null): boolean {
    this.pointers.add(id);
    if (this.pointers.size > 1) { this.cancelled = true; return false; }
    this.cancelled = false;
    this.start = { id, x, y, target, threshold: kind === 'touch' ? 12 : 7, moved: false };
    return true;
  }

  move(id: number, x: number, y: number): boolean {
    if (!this.start || this.start.id !== id || this.cancelled) return false;
    const dx = x - this.start.x, dy = y - this.start.y;
    if (dx * dx + dy * dy > this.start.threshold ** 2) this.start.moved = true;
    return this.start.moved;
  }

  up(id: number, x: number, y: number): { kind: 'tap' | 'drag'; target: T } | null {
    this.move(id, x, y);
    const start = this.start;
    const valid = !this.cancelled && this.pointers.size === 1 && start?.id === id && start.target !== null;
    this.pointers.delete(id);
    if (!this.pointers.size) { this.start = null; this.cancelled = false; }
    return valid && start ? { kind: start.moved ? 'drag' : 'tap', target: start.target! } : null;
  }

  cancel() { this.pointers.clear(); this.start = null; this.cancelled = false; }
}

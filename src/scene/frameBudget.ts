/** Phase-locked frame budget: 45 FPS on a 60 Hz screen uses a 16/33 ms
 * cadence instead of accidentally running at 30. A 120 Hz phone never
 * renders more frames than the selected quality profile needs. */
export class FramePacer {
  private due = 0;
  private fps = -1;
  shouldDraw(now: number, fps: number): boolean {
    if (fps !== this.fps) { this.fps = fps; this.due = 0; }
    if (fps <= 0) return true;
    const interval = 1000 / fps;
    if (this.due && now + .8 < this.due) return false;
    this.due = !this.due || now - this.due > interval * 2 ? now + interval : this.due + interval;
    return true;
  }
  waitMs(now: number): number { return Math.max(0, this.due - now); }
  reset() { this.due = 0; this.fps = -1; }
}

/** Constant-space, hysteretic resolution governor, only used on mobile
 * forward rendering. Nothing about gameplay changes with pixel density. */
export class AdaptiveDpr {
  private count = 0;
  private totalMs = 0;
  private slow = 0;
  private stable = 0;
  constructor(readonly max: number, readonly windowSize = 120) {}
  reset(): void { this.count = this.totalMs = this.slow = this.stable = 0; }
  sample(frameMs: number, targetFps: number, current: number): number {
    const expected = 1000 / Math.max(15, targetFps || 60);
    this.count++;
    this.totalMs += Math.min(frameMs, expected * 4);
    if (frameMs > expected * 1.45) this.slow++;
    if (this.count < this.windowSize) return current;
    const avg = this.totalMs / this.count;
    const ratio = this.slow / this.count;
    this.count = this.totalMs = this.slow = 0;
    const min = Math.min(this.max, Math.max(.65, this.max * .70));
    if (avg > expected * 1.22 || ratio > .55) {
      this.stable = 0;
      return Math.max(min, current * .88);
    }
    if (avg <= expected * 1.08) {
      if (++this.stable >= 3) {
        this.stable = 0;
        return Math.min(this.max, current * 1.10);
      }
    } else this.stable = 0;
    return current;
  }
}

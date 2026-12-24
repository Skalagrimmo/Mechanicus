/** Frame intervals are display callback wall times, not simulation delta time.
 * CPU timings measure update and Canvas command submission, not GPU completion. */
export interface FrameStats {
  fps: number;
  p95Ms: number;
  maxMs: number;
  over33: number;
  frames: number;
  updateMs: number;
  drawMs: number;
}
export class FrameMeter {
  private intervals: number[] = [];
  private elapsed = 0;
  private update = 0;
  private draw = 0;

  reset(): void {
    this.intervals.length = 0;
    this.elapsed = this.update = this.draw = 0;
  }

  add(intervalMs: number, updateMs: number, drawMs: number): FrameStats | null {
    if (!Number.isFinite(intervalMs) || intervalMs <= 0) return null;
    this.intervals.push(intervalMs);
    this.elapsed += intervalMs;
    this.update += updateMs;
    this.draw += drawMs;
    // One bounded report per approximately one second, with no work between reports
    // except recording timings. Extreme frames are included, not clamped.
    if (this.elapsed < 1000 && this.intervals.length < 240) return null;
    const n = this.intervals.length;
    this.intervals.sort((a,b) => a-b);
    const result: FrameStats = {
      fps: n * 1000 / this.elapsed,
      p95Ms: this.intervals[Math.ceil(n * .95)-1],
      maxMs: this.intervals[n-1],
      over33: this.intervals.filter(ms => ms > 33.4).length,
      frames:n,
      updateMs:this.update/n,
      drawMs:this.draw/n,
    };
    this.reset();
    return result;
  }
}

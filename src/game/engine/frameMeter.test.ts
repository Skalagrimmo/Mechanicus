import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FrameMeter } from './frameMeter';

test('frame meter reports wall-clock FPS and CPU timings without clamping stalls', () => {
  const meter = new FrameMeter();
  for (let i = 0; i < 49; i++) assert.equal(meter.add(18, 1, 3), null);
  const stats = meter.add(118, 1, 3)!;
  assert.equal(stats.frames, 50);
  assert.equal(stats.fps, 50);
  assert.equal(stats.p95Ms, 18);
  assert.equal(stats.maxMs, 118);
  assert.equal(stats.over33, 1);
  assert.equal(stats.updateMs, 1);
  assert.equal(stats.drawMs, 3);
});
test('reset discards previous gameplay window and rejects invalid intervals', () => {
  const meter = new FrameMeter();
  assert.equal(meter.add(500, 20, 20), null);
  meter.reset();
  assert.equal(meter.add(-1, 1, 1), null);
  assert.equal(meter.add(NaN, 1, 1), null);
  assert.equal(meter.add(500, 1, 2), null);
  const stats = meter.add(500, 3, 4)!;
  assert.equal(stats.frames, 2);
  assert.equal(stats.fps, 2);
  assert.equal(stats.updateMs, 2);
  assert.equal(stats.drawMs, 3);
});

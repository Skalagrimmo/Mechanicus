import test from 'node:test';
import assert from 'node:assert/strict';
import { AudioManager } from './audioManager';

function createMockAudioContext() {
  const scheduledCalls: Array<{ node: string; prop: string; method: string; args: number[] }> = [];
  const connections: Array<{ from: string; to: string }> = [];

  const makeParam = (nodeName: string, propName: string, initialValue: number) => ({
    value: initialValue,
    setValueAtTime(val: number, time: number) {
      this.value = val;
      scheduledCalls.push({ node: nodeName, prop: propName, method: 'setValueAtTime', args: [val, time] });
    },
    linearRampToValueAtTime(val: number, time: number) {
      this.value = val;
      scheduledCalls.push({ node: nodeName, prop: propName, method: 'linearRampToValueAtTime', args: [val, time] });
    },
    exponentialRampToValueAtTime(val: number, time: number) {
      this.value = val;
      scheduledCalls.push({ node: nodeName, prop: propName, method: 'exponentialRampToValueAtTime', args: [val, time] });
    },
    cancelScheduledValues(time: number) {
      scheduledCalls.push({ node: nodeName, prop: propName, method: 'cancelScheduledValues', args: [time] });
    }
  });

  let biquadCount = 0;
  let oscCount = 0;
  const ctx = {
    currentTime: 10,
    state: 'running',
    destination: { __name: 'destination' },
    resume() {},
    createAnalyser() {
      return {
        __name: 'analyser',
        fftSize: 64,
        frequencyBinCount: 32,
        connect(target: { __name?: string }) {
          connections.push({ from: 'analyser', to: target.__name || 'unknown' });
        }
      };
    },
    createBiquadFilter() {
      const idx = biquadCount++;
      const label = idx === 0 ? 'musicFilter' : `sfxFilter_${idx}`;
      return {
        __name: label,
        type: 'lowpass',
        frequency: makeParam(label, 'frequency', 350),
        Q: makeParam(label, 'Q', 1),
        connect(target: { __name?: string }) {
          connections.push({ from: label, to: target.__name || 'unknown' });
        }
      };
    },
    createGain() {
      return {
        __name: 'gain',
        gain: makeParam('gain', 'gain', 1),
        connect(target: { __name?: string }) {
          connections.push({ from: 'gain', to: target.__name || 'unknown' });
        }
      };
    },
    createOscillator() {
      const idx = oscCount++;
      const label = `osc_${idx}`;
      return {
        __name: label,
        type: 'sine',
        frequency: makeParam(label, 'frequency', 440),
        connect(target: { __name?: string }) {
          connections.push({ from: label, to: target.__name || 'unknown' });
        },
        start() {},
        stop() {}
      };
    }
  };

  return { ctx, scheduledCalls, connections };
}

test('AudioManager routes music through low-pass filter and ramps cutoff smoothly on warning enter/exit', () => {
  const prevWindow = (globalThis as any).window;
  const { ctx, scheduledCalls, connections } = createMockAudioContext();

  (globalThis as any).window = {
    AudioContext: function () {
      return ctx;
    }
  };

  try {
    const manager = new AudioManager();
    manager.init();

    // Verify musicFilter -> analyser -> destination chain
    assert.deepEqual(connections.slice(0, 2), [
      { from: 'musicFilter', to: 'analyser' },
      { from: 'analyser', to: 'destination' }
    ]);
    assert.equal(manager.isComboWarningFilterActive(), false);
    assert.equal(manager.getMusicFilterFrequency(), 20000);

    // Enter warning state: sweeps cutoff down to 620 Hz
    manager.setComboWarningFilter(true);
    assert.equal(manager.isComboWarningFilterActive(), true);
    assert.equal(manager.getMusicFilterFrequency(), 620);

    const freqRamps = scheduledCalls.filter(
      (c) => c.node === 'musicFilter' && c.prop === 'frequency' && c.method === 'exponentialRampToValueAtTime'
    );
    assert.equal(freqRamps.length, 1);
    assert.equal(freqRamps[0].args[0], 620);

    // Duplicate true call is a no-op
    manager.setComboWarningFilter(true);
    assert.equal(
      scheduledCalls.filter((c) => c.node === 'musicFilter' && c.prop === 'frequency' && c.method === 'exponentialRampToValueAtTime').length,
      1
    );

    // Exit warning state: sweeps cutoff back up to 20000 Hz
    manager.setComboWarningFilter(false);
    assert.equal(manager.isComboWarningFilterActive(), false);
    assert.equal(manager.getMusicFilterFrequency(), 20000);

    // Play procedural combo_warning cue: creates descending filtered tone
    manager.playSfx('combo_warning');
    const sfxFilterCalls = scheduledCalls.filter((c) => c.node === 'sfxFilter_1' && c.prop === 'frequency');
    assert.ok(sfxFilterCalls.some((c) => c.method === 'exponentialRampToValueAtTime' && c.args[0] === 320));
  } finally {
    (globalThis as any).window = prevWindow;
  }
});

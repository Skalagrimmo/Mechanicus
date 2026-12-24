import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PixelRenderer } from './renderer';
import { SpriteAtlas, ATLAS } from './spriteAtlas';
import { generateSectorMap } from './world';

test('atlas terrain raster reuses static tiles and updates animation, conversions and sector changes', () => {
  const drawCalls: unknown[][] = [];
  const ctx = {
    drawImage: (...args: unknown[]) => drawCalls.push(args),
    createRadialGradient: () => ({addColorStop: () => {}}),
    beginPath: () => {}, arc: () => {}, fill: () => {},
  } as unknown as CanvasRenderingContext2D;
  const oldDocument = Object.getOwnPropertyDescriptor(globalThis, 'document');
  Object.defineProperty(globalThis, 'document', { configurable: true, value: {
    createElement: () => ({ width: 0, height: 0, getContext: () => ctx }),
  }});
  try {
    const renderer = new PixelRenderer();
    // The cache algorithm is exercised without requiring a browser or native GPU.
    const internals = renderer as unknown as {
      atlas: SpriteAtlas;
      renderAtlasTiles(ctx: CanvasRenderingContext2D, map: ReturnType<typeof generateSectorMap>, x: number, y: number, time: number): boolean;
    };
    const image = {complete:true,naturalWidth:ATLAS.width,naturalHeight:ATLAS.height} as HTMLImageElement;
    internals.atlas = new SpriteAtlas(ATLAS, image);
    const map = generateSectorMap(1);
    let count = 0;
    const draw = (t: number, current = map) => {
      drawCalls.length = 0;
      assert.equal(internals.renderAtlasTiles(ctx, current, 0, 0, t), true);
      count = drawCalls.filter(args => args[0] === image).length;
      assert.equal(drawCalls.filter(args => args[0] !== image).length, 1);
      return count;
    };
    const initial = draw(0);
    assert.ok(initial > 300);
    assert.equal(draw(.1), 0);
    const animation = draw(.3);
    assert.ok(animation > 0 && animation < initial / 2);
    assert.equal(draw(.31), 0);
    map.tiles[2][2] = 'sheet_ice';
    assert.equal(draw(.32), 1);
    assert.equal(draw(.33), 0);
    assert.equal(draw(0, generateSectorMap(1)), initial);
  } finally {
    if (oldDocument) Object.defineProperty(globalThis, 'document', oldDocument);
    else Reflect.deleteProperty(globalThis, 'document');
  }
});

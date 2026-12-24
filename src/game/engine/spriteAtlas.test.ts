import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ATLAS, SpriteAtlas, tileFrame, propFrame, playerFrame, enemyFrame } from './spriteAtlas';
import type { Direction, EnemyType, PropType, WorldProp, EnemyEntity } from '../types';
import type { TileType } from './world';

test('atlas PNG and every frame match declared dimensions, anchors, and gutters', () => {
  const png = readFileSync(new URL('../../../public/' + ATLAS.image, import.meta.url));
  assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  assert.equal(png.readUInt32BE(16), ATLAS.width);
  assert.equal(png.readUInt32BE(20), ATLAS.height);
  const frames = Object.values(ATLAS.frames);
  for (const f of frames) {
    assert.ok(f.x >= 1 && f.y >= 1 && f.x + f.w < ATLAS.width && f.y + f.h < ATLAS.height);
    assert.ok(f.ax >= 0 && f.ax < f.w && f.ay >= 0 && f.ay < f.h);
    assert.ok(f.w > 0 && f.h > 0);
  }
  for (let i=0; i<frames.length; i++) for (let j=i+1; j<frames.length; j++) {
    const a=frames[i], b=frames[j];
    assert.ok(a.x+a.w < b.x || b.x+b.w < a.x || a.y+a.h < b.y || b.y+b.h < a.y);
  }
});

test('every tile, direction, animation and active state has a frame', () => {
  const tiles: TileType[] = ['floor_concrete','floor_metal','wall_reinforced','wall_pipe','puddle_water','spill_oil','sheet_ice','hazard_acid'];
  const dirs: Direction[] = ['up','down','left','right'];
  const props: PropType[] = ['barrel_oil','canister_cryo','generator_arc','terminal_security','blast_door','turret','crate_scrap','conduit_wire'];
  const states: WorldProp['state'][] = ['normal','ignited','electrified','frozen','activated','hacked'];
  const enemies: EnemyType[] = ['drone_swarmer','sentry_ranged','enforcer_heavy','warden_boss'];
  const enemyStates: EnemyEntity['state'][] = ['idle','chase','windup','attack','stunned','stagger','ko'];
  for(let t=0; t<4; t+=0.13) {
    for(const tile of tiles) for(let x=0;x<4;x++) assert.ok(ATLAS.frames[tileFrame(tile,x,5,t)]);
    for(const dir of dirs) for(const moving of [false,true]) assert.ok(ATLAS.frames[playerFrame(dir,moving,t)]);
    for(const type of props) for(const state of states) assert.ok(ATLAS.frames[propFrame({type,state,id:1},t)]);
    for(const type of enemies) for(const state of enemyStates) for(const invulnTimer of [0,1]) {
      assert.ok(ATLAS.frames[enemyFrame({type,state,id:3,invulnTimer},t)]);
    }
  }
});

test('static terrain does not flicker while animated frames advance', () => {
  assert.equal(tileFrame('floor_metal',8,7,0),tileFrame('floor_metal',8,7,9));
  assert.notEqual(tileFrame('puddle_water',8,7,0),tileFrame('puddle_water',8,7,0.3));
  assert.notEqual(playerFrame('down',true,0),playerFrame('down',true,0.11));
  assert.notEqual(propFrame({type:'blast_door',state:'normal',id:0},0),propFrame({type:'blast_door',state:'activated',id:0},0));
  assert.ok(enemyFrame({type:'enforcer_heavy',state:'windup',id:0,invulnTimer:1},0).endsWith('.hit'));
});

test('draw uses frame pivot and gracefully declines missing or broken assets', () => {
  const calls: unknown[][] = [];
  const ctx = {drawImage: (...args: unknown[]) => calls.push(args)} as unknown as CanvasRenderingContext2D;
  const mock = {complete:true,naturalWidth:ATLAS.width,naturalHeight:ATLAS.height} as HTMLImageElement;
  const atlas = new SpriteAtlas(ATLAS,mock);
  const f = ATLAS.frames['player.down.0'];
  assert.equal(atlas.draw(ctx,'player.down.0',100.3,101.8),true);
  assert.deepEqual(calls[0],[mock,f.x,f.y,f.w,f.h,100-f.ax,102-f.ay,f.w,f.h]);
  assert.equal(atlas.draw(ctx,'does.not.exist',0,0),false);
  for(const bad of [{...mock,complete:false},{...mock,naturalWidth:0},{...mock,naturalHeight:1}]) {
    assert.equal(new SpriteAtlas(ATLAS,bad as HTMLImageElement).draw(ctx,'player.down.0',0,0),false);
  }
  assert.equal(calls.length,1);
});

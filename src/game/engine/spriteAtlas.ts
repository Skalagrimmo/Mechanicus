/** Atlas draw contract independent of the simulation or the art authoring tool. */
import type { Direction, EnemyEntity, WorldProp } from '../types';
import type { TileType } from './world';
import { INDUSTRIAL_ATLAS } from './atlasManifest';

export interface AtlasFrame {
  x: number; y: number; w: number; h: number;
  /** Pivot relative to top left; world coordinate is unchanged by an art swap. */
  ax: number; ay: number;
}
export interface AtlasManifest {
  version: number;
  image: string;
  width: number;
  height: number;
  frames: Record<string, AtlasFrame>;
}

export const ATLAS: AtlasManifest = INDUSTRIAL_ATLAS;

// A single decoded atlas shared by renderers (including React dev remounts).
let image: HTMLImageElement | undefined;
export class SpriteAtlas {
  constructor(
    readonly manifest: AtlasManifest = ATLAS,
    private readonly source?: HTMLImageElement,
  ) {
    if (!source && manifest === ATLAS && !image && typeof Image !== 'undefined') {
      image = new Image();
      // A failed or absent asset is intentionally nonfatal; classic art is retained.
      image.src = (import.meta.env?.BASE_URL ?? '/') + manifest.image;
    }
  }

  get ready(): boolean {
    const img = this.source ?? (this.manifest === ATLAS ? image : undefined);
    return !!img?.complete && img.naturalWidth === this.manifest.width &&
      img.naturalHeight === this.manifest.height;
  }

  draw(ctx: CanvasRenderingContext2D, name: string, x: number, y: number): boolean {
    const img = this.source ?? (this.manifest === ATLAS ? image : undefined);
    const f = this.manifest.frames[name];
    if (!f || !img?.complete || img.naturalWidth !== this.manifest.width ||
        img.naturalHeight !== this.manifest.height) return false;
    ctx.drawImage(img, f.x, f.y, f.w, f.h,
      Math.round(x) - f.ax, Math.round(y) - f.ay, f.w, f.h);
    return true;
  }
}

export function isAnimatedTile(tile: TileType): boolean {
  return tile === 'puddle_water' || tile === 'spill_oil' || tile === 'hazard_acid';
}

/** Stable integer mix ensures cosmetic differences don't affect simulation RNG. */
function spatialHash(x: number, y: number): number {
  const hash = Math.imul(x + 1, 73856093) ^ Math.imul(y + 1, 19349663);
  return (hash ^ (hash >>> 13)) >>> 0;
}

export function tileFrame(tile: TileType, x: number, y: number, time: number): string {
  const variant = spatialHash(x, y) % 4;
  // Static structures stay fixed. Liquids use phase offsets so they don't pulse in lockstep.
  const liquid = isAnimatedTile(tile);
  const frame = liquid ? (Math.floor(time * 4) + variant) % 4 : variant;
  return `tile.${tile}.${frame}`;
}

export function propFrame(p: Pick<WorldProp, 'type' | 'state' | 'id'>, time: number): string {
  let state = 'normal';
  let frame = 0;
  if (p.type === 'barrel_oil' && p.state === 'ignited') state = 'ignited';
  if ((p.type === 'terminal_security' || p.type === 'blast_door') &&
      (p.state === 'activated' || p.state === 'hacked')) state = 'open';
  if (p.type === 'generator_arc' || p.type === 'terminal_security') {
    frame = Math.floor(time * 5 + p.id) % 2;
  }
  return `prop.${p.type}.${state}.${frame}`;
}

export function playerFrame(dir: Direction, moving: boolean, time: number): string {
  return `player.${dir}.${moving ? 1 + Math.floor(time * 10) % 4 : 0}`;
}

export function enemyFrame(e: Pick<EnemyEntity, 'id' | 'type' | 'state' | 'invulnTimer'>, time: number): string {
  if (e.state === 'ko') return 'enemy.ko';
  let frame = 0;
  switch (e.type) {
    case 'drone_swarmer': frame = Math.floor(time * 12 + e.id) % 4; break;
    case 'sentry_ranged': frame = e.state === 'windup' ? 1 : 0; break;
    case 'enforcer_heavy': frame = e.state === 'windup' ? 2 :
      e.state === 'chase' ? Math.floor(time * 8) % 2 : 0; break;
    case 'warden_boss': frame = Math.floor(time * 6) % 2; break;
  }
  return `enemy.${e.type}.${frame}${e.invulnTimer > 0 ? '.hit' : ''}`;
}

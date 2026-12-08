import test from 'node:test';
import assert from 'node:assert/strict';
import { GameCore } from './GameCore';
import { HIT_SPARK_COLORS } from '../systems/combat';

test('GameCore initializes with Sector 1 and default stats', () => {
  const core = new GameCore();
  assert.equal(core.gameState, 'title');
  assert.equal(core.currentSectorId, 1);
  assert.equal(core.player.stats.hp, 100);
  assert.equal(core.player.stats.stamina, 100);
});

test('GameCore start() sets state to playing and loads Sector 1', () => {
  const core = new GameCore();
  let stateChanged = false;
  core.subscribe((event) => {
    if (event.type === 'stateChange' && event.newState === 'playing') {
      stateChanged = true;
    }
  });

  core.start();
  assert.equal(core.gameState, 'playing');
  assert.equal(stateChanged, true);
  assert.ok(core.enemies.length > 0);
  assert.ok(core.props.length > 0);
});

test('GameCore update advances movement predictably with delta time', () => {
  const core = new GameCore();
  core.start();
  const initialX = core.player.pos.x;

  // Move right for 0.5s with dt = 0.05
  for (let i = 0; i < 10; i++) {
    core.update(0.05, { moveX: 1, moveY: 0, actions: [] });
  }

  // Player should have moved to the right
  assert.ok(core.player.pos.x > initialX);
  assert.equal(core.player.dir, 'right');
});

test('GameCore consumable restores player health', () => {
  const core = new GameCore();
  core.start();
  core.player.stats.hp = 30;

  core.useConsumable('repair_stim');
  assert.equal(core.player.stats.hp, 80);
});

test('GameCore sector transition switches map and spawns', () => {
  const core = new GameCore();
  core.start();
  core.loadSector(2);

  assert.equal(core.currentSectorId, 2);
  assert.equal(core.map.info.code, 'SEC-02-RX');
  assert.equal(core.map.info.nameUk, 'Корозійний Реактор');
});

test('parry lifecycle: active window negates damage, expired window receives ordinary damage', () => {
  const core = new GameCore();
  core.start();
  core.player.stats.equippedImplants = []; // clean test without implants

  // 1. Trigger parry
  core.executeAction('parry');
  assert.equal(core.player.isParrying, true);
  assert.ok(core.player.parryTimer > 0);

  // 2. Incoming attack within active parry window is completely negated
  const parryResult = core.applyDamageToPlayer(20, 'ТЕСТ_ВОРОГ');
  assert.equal(parryResult.parried, true);
  assert.equal(parryResult.damageDealt, 0);
  assert.equal(core.player.stats.hp, 100);

  // 3. Advance time by 0.35s to exceed the parry window (0.25s)
  core.update(0.35, { moveX: 0, moveY: 0, actions: [] });
  assert.equal(core.player.isParrying, false);
  assert.equal(core.player.parryTimer, 0);

  // 4. Attack after parry expired deals ordinary damage
  const damageResult = core.applyDamageToPlayer(20, 'ТЕСТ_ВОРОГ');
  assert.equal(damageResult.parried, false);
  assert.equal(damageResult.damageDealt, 20);
  assert.equal(core.player.stats.hp, 80);
});

test('sector transition and restart clears stuck combat and parry states', () => {
  const core = new GameCore();
  core.start();
  core.executeAction('parry');
  core.player.isDashing = true;
  core.player.dashTimer = 0.5;

  assert.equal(core.player.isParrying, true);
  assert.equal(core.player.isDashing, true);

  // Changing sector cleanses all combat state
  core.loadSector(2);
  assert.equal(core.player.isParrying, false);
  assert.equal(core.player.parryTimer, 0);
  assert.equal(core.player.isDashing, false);
  assert.equal(core.player.dashTimer, 0);
});

test('step-size independence: player movement distance is identical across different step sizes', () => {
  const coreSmallSteps = new GameCore();
  coreSmallSteps.start();
  const startX1 = coreSmallSteps.player.pos.x;

  // 50 steps of 0.01s = 0.50s total
  for (let i = 0; i < 50; i++) {
    coreSmallSteps.update(0.01, { moveX: 1, moveY: 0, actions: [] });
  }
  const displacement1 = coreSmallSteps.player.pos.x - startX1;

  const coreLargeSteps = new GameCore();
  coreLargeSteps.start();
  const startX2 = coreLargeSteps.player.pos.x;

  // 10 steps of 0.05s = 0.50s total
  for (let i = 0; i < 10; i++) {
    coreLargeSteps.update(0.05, { moveX: 1, moveY: 0, actions: [] });
  }
  const displacement2 = coreLargeSteps.player.pos.x - startX2;

  // Displacements must match within floating point precision
  assert.ok(Math.abs(displacement1 - displacement2) < 0.001, `Displacement difference: ${Math.abs(displacement1 - displacement2)}`);
});

test('step-size independence: projectile travel distance is consistent with pixels per second', () => {
  const coreA = new GameCore();
  coreA.start();
  coreA.projectiles = [{
    id: 1,
    pos: { x: 50, y: 50 },
    vel: { x: 200, y: 0 }, // 200 px/sec
    radius: 3,
    damage: 10,
    element: 'normal',
    owner: 'enemy',
    duration: 5.0
  }];

  // 50 steps of 0.01s (0.5s total): 200 px/s * 0.5s = 100px travel
  for (let i = 0; i < 50; i++) {
    coreA.update(0.01, { moveX: 0, moveY: 0, actions: [] });
  }
  assert.ok(Math.abs(coreA.projectiles[0].pos.x - 150) < 0.01, `Expected 150, got ${coreA.projectiles[0].pos.x}`);

  const coreB = new GameCore();
  coreB.start();
  coreB.projectiles = [{
    id: 2,
    pos: { x: 50, y: 50 },
    vel: { x: 200, y: 0 }, // 200 px/sec
    radius: 3,
    damage: 10,
    element: 'normal',
    owner: 'enemy',
    duration: 5.0
  }];

  // 10 steps of 0.05s (0.5s total)
  for (let i = 0; i < 10; i++) {
    coreB.update(0.05, { moveX: 0, moveY: 0, actions: [] });
  }
  assert.ok(Math.abs(coreB.projectiles[0].pos.x - 150) < 0.01, `Expected 150, got ${coreB.projectiles[0].pos.x}`);
});

test('lethal damage to player reliably triggers gameover', () => {
  const core = new GameCore();
  core.start();
  core.player.stats.equippedImplants = [];
  core.player.stats.hp = 15;

  const result = core.applyDamageToPlayer(20, 'ЛЕЖАЧА_КИСЛОТА', true);
  assert.equal(result.died, true);
  assert.equal(core.player.stats.hp, 0);
  assert.equal(core.gameState, 'gameover');
});

test('enemy death is consistent across damage sources and prevents duplicate rewards', () => {
  const core = new GameCore();
  core.start();
  const initialKills = core.runStats.enemiesKilled;
  const initialScrap = core.player.stats.scrap;

  const testDrone = core.enemies.find((e) => e.type === 'drone_swarmer')!;
  assert.ok(testDrone);
  testDrone.hp = 20;

  // 1. Deliver lethal damage
  const firstHit = core.applyDamageToEnemy(testDrone, 25, 'normal');
  assert.equal(firstHit.killed, true);
  assert.equal(testDrone.state, 'ko');
  assert.equal(testDrone.hp, 0);
  assert.equal(core.runStats.enemiesKilled, initialKills + 1);
  assert.equal(core.player.stats.scrap, initialScrap + 20);

  // 2. Deliver further damage to the KO enemy - must NOT give duplicate rewards or damage
  const secondHit = core.applyDamageToEnemy(testDrone, 50, 'fire');
  assert.equal(secondHit.killed, false);
  assert.equal(secondHit.damageDealt, 0);
  assert.equal(core.runStats.enemiesKilled, initialKills + 1);
  assert.equal(core.player.stats.scrap, initialScrap + 20);
});

test('combo streak increments on attacks, parries, emits events, and resets on timer expiry or damage', () => {
  const core = new GameCore();
  core.start();

  const comboEvents: any[] = [];
  core.subscribe((e) => {
    if (e.type === 'comboStreak') comboEvents.push(e);
  });

  assert.equal(core.player.comboStreak, 0);

  // Position player directly adjacent to an enemy
  const drone = core.enemies.find((e) => e.type === 'drone_swarmer')!;
  assert.ok(drone);
  core.player.pos.x = drone.pos.x - 12;
  core.player.pos.y = drone.pos.y;
  core.player.dir = 'right';

  // 1. Strike enemy with melee attack
  core.executeAction('light');
  assert.ok((core.player.comboStreak || 0) >= 1);
  assert.ok((core.player.comboStreakTimer || 0) > 1.0);
  assert.ok(comboEvents.length >= 1);
  assert.equal(comboEvents[comboEvents.length - 1].streak, core.player.comboStreak);

  const streakAfterFirst = core.player.comboStreak || 1;

  // 2. Second strike connects and increases streak
  core.executeAction('light');
  assert.ok((core.player.comboStreak || 0) > streakAfterFirst);

  // 3. Parry increments streak and resets timer
  core.player.isParrying = true;
  core.player.parryTimer = 0.25;
  const parryResult = core.applyDamageToPlayer(15, 'ВЕРСТАТ');
  assert.equal(parryResult.parried, true);
  assert.ok((core.player.comboStreak || 0) > streakAfterFirst);

  // 4. Timer expiry resets combo streak cleanly to 0
  core.update(2.5, { moveX: 0, moveY: 0, actions: [] });
  assert.equal(core.player.comboStreak, 0);
  assert.equal(core.player.comboStreakTimer, 0);

  // 5. Unparried damage breaks active streak
  core.player.comboStreak = 5;
  core.player.comboStreakTimer = 2.0;
  core.player.isParrying = false;
  core.player.invulnTimer = 0;
  core.applyDamageToPlayer(10, 'УДАР_ВОРОГА');
  assert.equal(core.player.comboStreak, 0);
  assert.equal(core.player.comboStreakTimer, 0);
});

test('GameCore emits comboMilestone and tier SFX once per rank threshold and resets on break', () => {
  const core = new GameCore();
  core.start();

  const milestones: Array<{ tier: number; streak: number; headlineEn: string; subtitleUk: string }> = [];
  const milestoneSfx: Array<{ tier?: number }> = [];

  core.subscribe((e) => {
    if (e.type === 'comboMilestone') {
      milestones.push({
        tier: e.tier,
        streak: e.streak,
        headlineEn: e.headlineEn,
        subtitleUk: e.subtitleUk
      });
    } else if (e.type === 'sfx' && e.sound === 'combo_milestone') {
      milestoneSfx.push({ tier: e.tier });
    }
  });

  const drone = core.enemies.find((e) => e.type === 'drone_swarmer')!;
  assert.ok(drone);
  drone.hp = 2000;
  drone.state = 'stunned';
  core.player.pos.x = drone.pos.x - 10;
  core.player.pos.y = drone.pos.y;
  core.player.dir = 'right';

  // Hit 1..4 -> no milestone announcement yet
  for (let i = 0; i < 4; i++) {
    core.player.stats.stamina = 100;
    core.executeAction('light');
  }
  assert.equal(milestones.length, 0);

  // Hit 5 -> Tier 2: EXCELLENT
  core.player.stats.stamina = 100;
  core.executeAction('light');
  assert.equal(milestones.length, 1);
  assert.equal(milestones[0].tier, 2);
  assert.equal(milestones[0].headlineEn, 'EXCELLENT');
  assert.equal(milestoneSfx[0].tier, 2);

  // Hit 6..8 -> still inside Tier 2, no duplicate event
  for (let i = 0; i < 3; i++) {
    core.player.stats.stamina = 100;
    core.executeAction('light');
  }
  assert.equal(milestones.length, 1);

  // Hit 9 -> Tier 3: BRUTAL ASSAULT
  core.player.stats.stamina = 100;
  core.executeAction('light');
  assert.equal(milestones.length, 2);
  assert.equal(milestones[1].tier, 3);
  assert.equal(milestones[1].headlineEn, 'BRUTAL ASSAULT');

  // Hit 10..14 -> Tier 4: SYSTEM OVERLOAD
  for (let i = 0; i < 5; i++) {
    core.player.stats.stamina = 100;
    core.executeAction('light');
  }
  assert.equal(milestones.length, 3);
  assert.equal(milestones[2].tier, 4);
  assert.equal(milestones[2].headlineEn, 'SYSTEM OVERLOAD');

  // Break streak via timer expiry, then reach 5 again -> EXCELLENT fires cleanly again
  core.update(3.0, { moveX: 0, moveY: 0, actions: [] });
  assert.equal(core.player.highestComboTier, 0);

  // Re-align after knockback during physics step
  drone.vel = { x: 0, y: 0 };
  drone.state = 'stunned';
  core.player.pos.x = drone.pos.x - 10;
  core.player.pos.y = drone.pos.y;
  core.player.dir = 'right';

  for (let i = 0; i < 5; i++) {
    core.player.stats.stamina = 100;
    core.executeAction('light');
  }
  assert.equal(milestones.length, 4);
  assert.equal(milestones[3].tier, 2);
  assert.equal(milestones[3].headlineEn, 'EXCELLENT');
});

test('GameCore emits edge-triggered comboWarning and combo_warning SFX only for 5+ hit streaks entering <30% timer', () => {
  const core = new GameCore();
  core.start();

  const warningEvents: Array<{ active: boolean; streak: number }> = [];
  let warningSfxCount = 0;

  core.subscribe((e) => {
    if (e.type === 'comboWarning') {
      warningEvents.push({ active: e.active, streak: e.streak });
    } else if (e.type === 'sfx' && e.sound === 'combo_warning') {
      warningSfxCount += 1;
    }
  });

  const drone = core.enemies.find((e) => e.type === 'drone_swarmer')!;
  assert.ok(drone);
  drone.hp = 5000;
  drone.state = 'stunned';
  core.player.invulnTimer = 999;

  // 1. Streak < 5 (4 hits) dropping below 30% does NOT trigger audio warning
  for (let i = 0; i < 4; i++) {
    core.player.stats.stamina = 100;
    drone.vel = { x: 0, y: 0 };
    core.player.pos.x = drone.pos.x - 10;
    core.player.pos.y = drone.pos.y;
    core.player.dir = 'right';
    core.executeAction('light');
  }
  assert.equal(core.player.comboStreak, 4);

  // Decay timer from ~2.05s down to ~0.4s (< 30%) across several steps
  core.update(1.65, { moveX: 0, moveY: 0, actions: [] });
  core.update(0.1, { moveX: 0, moveY: 0, actions: [] });
  assert.equal(warningEvents.length, 0);
  assert.equal(warningSfxCount, 0);

  // 2. Hit 5 brings streak to 5 and refreshes timer to 2.0s (100%)
  core.player.stats.stamina = 100;
  drone.vel = { x: 0, y: 0 };
  core.player.pos.x = drone.pos.x - 10;
  core.player.pos.y = drone.pos.y;
  core.player.dir = 'right';
  core.executeAction('light');
  assert.equal(core.player.comboStreak, 5);
  assert.equal(warningEvents.length, 0);

  // Step down into < 30% (< 0.6s) across multiple frames -> fires ONCE
  core.update(1.45, { moveX: 0, moveY: 0, actions: [] });
  core.update(0.1, { moveX: 0, moveY: 0, actions: [] });
  core.update(0.1, { moveX: 0, moveY: 0, actions: [] });
  assert.equal(warningEvents.length, 1);
  assert.deepEqual(warningEvents[0], { active: true, streak: 5 });
  assert.equal(warningSfxCount, 1);
  assert.equal(core.player.comboWarningActive, true);

  // 3. Landing hit 6 refreshes timer above 30% -> emits active: false
  core.player.stats.stamina = 100;
  drone.vel = { x: 0, y: 0 };
  core.player.pos.x = drone.pos.x - 10;
  core.player.pos.y = drone.pos.y;
  core.executeAction('light');
  assert.equal(warningEvents.length, 2);
  assert.equal(warningEvents[1].active, false);
  assert.equal(core.player.comboWarningActive, false);

  // 4. Enter warning again then pause -> emits active: true, then active: false on pause
  core.update(1.5, { moveX: 0, moveY: 0, actions: [] });
  assert.equal(warningEvents.length, 3);
  assert.equal(warningEvents[2].active, true);
  assert.equal(warningSfxCount, 2);

  core.pause();
  assert.equal(warningEvents.length, 4);
  assert.equal(warningEvents[3].active, false);
  assert.equal(core.player.comboWarningActive, false);

  // 5. Resume, expire combo timer completely -> no extra active: true if already cleared, clean reset
  core.resume();
  core.update(1.0, { moveX: 0, moveY: 0, actions: [] });
  assert.equal(core.player.comboStreak, 0);
  assert.equal(core.player.comboWarningActive, false);
});

test('GameCore triggers scaled screenShake on high-tier combo milestones (14+ and 20+ hits) without hitstop', () => {
  const core = new GameCore();
  core.start();

  const shakes: number[] = [];
  let hitstopsOnMilestone = 0;
  let milestoneActive = false;

  core.subscribe((e) => {
    if (e.type === 'shake') {
      shakes.push(e.amount);
    } else if (e.type === 'comboMilestone') {
      milestoneActive = true;
    } else if (e.type === 'hitstop' && milestoneActive) {
      hitstopsOnMilestone += 1;
    }
  });

  const drone = core.enemies.find((e) => e.type === 'drone_swarmer')!;
  assert.ok(drone);
  drone.hp = 9999;
  drone.maxHp = 9999;
  drone.state = 'stunned';
  core.player.invulnTimer = 999;

  const strike = () => {
    core.player.stats.stamina = 100;
    drone.vel = { x: 0, y: 0 };
    core.player.pos.x = drone.pos.x - 10;
    core.player.pos.y = drone.pos.y;
    core.player.dir = 'right';
    shakes.length = 0;
    milestoneActive = false;
    core.screenShake = 0;
    core.executeAction('light');
  };

  // Hits 1..5 -> Tier 2 (EXCELLENT) should NOT add milestone shake (only standard melee hit shake <= 4)
  for (let i = 0; i < 5; i++) strike();
  assert.equal(core.player.highestComboTier, 2);
  assert.ok(!shakes.some((amt) => amt >= 7));
  assert.equal(core.screenShake, 0);

  // Hits 6..9 -> Tier 3 (BRUTAL ASSAULT) should NOT add milestone shake
  for (let i = 0; i < 4; i++) strike();
  assert.equal(core.player.highestComboTier, 3);
  assert.ok(!shakes.some((amt) => amt >= 7));
  assert.equal(core.screenShake, 0);

  // Hits 10..14 -> Tier 4 (SYSTEM OVERLOAD) triggers medium-heavy shake (7) and sets core.screenShake
  for (let i = 0; i < 5; i++) strike();
  assert.equal(core.player.highestComboTier, 4);
  assert.ok(shakes.includes(7));
  assert.equal(core.screenShake, 7);

  // Hits 15..20 -> Tier 5 (APEX CARNAGE) triggers peak heavy shake (10)
  for (let i = 0; i < 6; i++) strike();
  assert.equal(core.player.highestComboTier, 5);
  assert.ok(shakes.includes(10));
  assert.equal(core.screenShake, 10);
  assert.equal(hitstopsOnMilestone, 0);

  // Subsequent hits at 21+ do not re-trigger milestone shake
  strike();
  assert.ok(!shakes.some((amt) => amt >= 7));

  // Screen shake decays smoothly during simulation updates
  core.screenShake = 10;
  core.update(0.2, { moveX: 0, moveY: 0, actions: [] }); // 10 - 0.2 * 25 = 5
  assert.equal(core.screenShake, 5);
});

test('GameCore populates colored directional spark particles directly on light, heavy, and high-tier milestone hits', () => {
  const core = new GameCore();
  core.start();

  const drone = core.enemies.find((e) => e.type === 'drone_swarmer')!;
  assert.ok(drone);
  drone.hp = 9999;
  drone.maxHp = 9999;
  drone.state = 'stunned';
  core.player.invulnTimer = 999;

  const align = () => {
    core.player.stats.stamina = 100;
    drone.vel = { x: 0, y: 0 };
    core.player.pos.x = drone.pos.x - 10;
    core.player.pos.y = drone.pos.y;
    core.player.dir = 'right';
  };

  // 1. Light attack spawns electric-blue sparks directly in core.particles
  core.particles = [];
  align();
  core.executeAction('light');
  const lightSparks = core.particles.filter(
    (p) => p.kind === 'spark' && p.color === HIT_SPARK_COLORS.light
  );
  assert.equal(lightSparks.length, 8);
  assert.ok(lightSparks.every((p) => p.vx > 0)); // directional cone away from player

  // 2. Heavy attack spawns molten-orange sparks directly in core.particles
  core.particles = [];
  align();
  core.executeAction('heavy');
  const heavySparks = core.particles.filter(
    (p) => p.kind === 'spark' && p.color === HIT_SPARK_COLORS.heavy
  );
  assert.equal(heavySparks.length, 14);

  // 3. Reaching tier 4 (14 hits) spawns golden milestone sparks alongside attack sparks
  for (let i = 3; i <= 13; i++) {
    align();
    core.executeAction('light');
  }
  core.particles = [];
  align();
  core.executeAction('light'); // hit 14
  assert.equal(core.player.highestComboTier, 4);
  const tier4GoldSparks = core.particles.filter(
    (p) => p.kind === 'spark' && p.color === HIT_SPARK_COLORS.milestone
  );
  assert.equal(tier4GoldSparks.length, 16);

  // 4. Reaching tier 5 (20 hits) spawns denser golden burst
  for (let i = 15; i <= 19; i++) {
    align();
    core.executeAction('light');
  }
  core.particles = [];
  align();
  core.executeAction('light'); // hit 20
  assert.equal(core.player.highestComboTier, 5);
  const tier5GoldSparks = core.particles.filter(
    (p) => p.kind === 'spark' && p.color === HIT_SPARK_COLORS.milestone
  );
  assert.equal(tier5GoldSparks.length, 24);

  // 5. Spark drag slows particles during update and expires them cleanly
  const initialSpeed = Math.hypot(tier5GoldSparks[0].vx, tier5GoldSparks[0].vy);
  core.update(0.1, { moveX: 0, moveY: 0, actions: [] });
  const slowedSpeed = Math.hypot(tier5GoldSparks[0].vx, tier5GoldSparks[0].vy);
  assert.ok(slowedSpeed < initialSpeed);

  core.update(1.0, { moveX: 0, moveY: 0, actions: [] });
  assert.equal(core.particles.length, 0);
});

test('GameCore heavy attacks trigger stagger and interrupt active actions only above 25% remaining HP', () => {
  const core = new GameCore();
  core.start();

  // Pick a sentry enemy and simulate an active ranged laser windup
  const sentry = core.enemies.find((e) => e.type === 'sentry_ranged') || core.enemies[0];
  assert.ok(sentry);
  sentry.type = 'sentry_ranged';
  sentry.maxHp = 100;
  sentry.hp = 80;
  sentry.state = 'windup';
  sentry.windupTimer = 0.6;
  sentry.telegraphPos = { x: sentry.pos.x - 40, y: sentry.pos.y };

  // 1. Light attack does NOT trigger stagger or interrupt windup
  core.player.stats.stamina = 100;
  core.player.pos.x = sentry.pos.x - 10;
  core.player.pos.y = sentry.pos.y;
  core.player.dir = 'right';
  core.executeAction('light');
  assert.equal(sentry.state, 'windup');
  assert.ok(sentry.telegraphPos !== undefined);

  // 2. Heavy attack leaving remaining HP > 25% interrupts windup -> 'stagger' (0.45s) and spawns amber sparks
  core.particles = [];
  core.player.stats.stamina = 100;
  core.player.comboTimer = 0; // raw heavy (1.5x * 18 = 27 damage -> 62 - 27 = 35 HP > 25%)
  sentry.vel = { x: 0, y: 0 };
  core.player.pos.x = sentry.pos.x - 10;
  core.player.pos.y = sentry.pos.y;
  core.player.dir = 'right';
  core.executeAction('heavy');

  assert.equal(sentry.state, 'stagger');
  assert.equal(sentry.stateTimer, 0.45);
  assert.equal(sentry.windupTimer, 0);
  assert.equal(sentry.telegraphPos, undefined);
  assert.ok(sentry.hp > sentry.maxHp * 0.25);
  const staggerSparks = core.particles.filter(
    (p) => p.kind === 'spark' && p.color === '#f59e0b'
  );
  assert.equal(staggerSparks.length, 8);

  // 3. Heavy attack leaving remaining HP <= 25% does NOT trigger stagger
  sentry.state = 'windup';
  sentry.windupTimer = 0.7;
  sentry.hp = 45; // raw heavy deals 27 -> remaining 18 <= 25
  sentry.vel = { x: 0, y: 0 };
  core.player.stats.stamina = 100;
  core.player.comboTimer = 0;
  core.player.pos.x = sentry.pos.x - 10;
  core.player.pos.y = sentry.pos.y;
  core.executeAction('heavy');
  assert.ok(sentry.hp <= sentry.maxHp * 0.25);
  assert.equal(sentry.state, 'windup');

  // 4. Boss enemy enters shorter 0.25s stagger on heavy hit above 25% HP
  sentry.type = 'warden_boss';
  sentry.maxHp = 500;
  sentry.hp = 450;
  sentry.state = 'attack';
  sentry.stateTimer = 0.8;
  sentry.vel = { x: 0, y: 0 };
  core.player.stats.stamina = 100;
  core.player.comboTimer = 0;
  core.player.pos.x = sentry.pos.x - 10;
  core.player.pos.y = sentry.pos.y;
  core.executeAction('heavy');
  assert.equal(sentry.state, 'stagger');
  assert.equal(sentry.stateTimer, 0.25);
});

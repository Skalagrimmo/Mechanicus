import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getNextAttackPhase,
  calculateIncomingDamage,
  calculateKnockback,
  WEAPONS_CATALOG,
  getComboRank,
  evaluateComboMilestone,
  isComboTimerLow,
  getComboTimerRatio,
  getComboDepletionColor,
  getComboMilestoneShakeAmount,
  HIT_SPARK_COLORS,
  getAttackSparkConfig,
  getComboMilestoneSparkConfig,
  evaluateHeavyAttackStagger,
  STAGGER_DURATION_STANDARD,
  STAGGER_DURATION_BOSS
} from './combat';

test('combo system transitions light1 -> light2 -> heavy finisher', () => {
  // Step 1: First light attack
  const step1 = getNextAttackPhase('none', 'light', 0);
  assert.equal(step1.nextPhase, 'light1');
  assert.equal(step1.comboCount, 1);
  assert.equal(step1.damageMultiplier, 1.0);

  // Step 2: Second light attack within combo timer
  const step2 = getNextAttackPhase('light1', 'light', 0.8);
  assert.equal(step2.nextPhase, 'light2');
  assert.equal(step2.comboCount, 2);
  assert.equal(step2.damageMultiplier, 1.25);

  // Step 3: Heavy Finisher finisher bonus
  const step3 = getNextAttackPhase('light2', 'heavy', 0.8);
  assert.equal(step3.nextPhase, 'heavy');
  assert.equal(step3.comboCount, 3);
  assert.equal(step3.damageMultiplier, 2.2);
});

test('parry negates all damage with parrySuccess flag', () => {
  const result = calculateIncomingDamage(30, true, false, []);
  assert.equal(result.finalDamage, 0);
  assert.equal(result.parrySuccess, true);
  assert.equal(result.absorbed, true);
});

test('ferro plating implant mitigates damage correctly', () => {
  const normalResult = calculateIncomingDamage(40, false, false, []);
  assert.equal(normalResult.finalDamage, 40);

  const armoredResult = calculateIncomingDamage(40, false, false, ['ferro_plating']);
  // 30% reduction from 40 = 28
  assert.equal(armoredResult.finalDamage, 28);
});

test('knockback vector calculates correct direction', () => {
  const kb = calculateKnockback(100, 100, 150, 100, 10);
  assert.ok(kb.vx > 9.9);
  assert.equal(Math.round(kb.vy), 0);
});

test('weapons catalog contains balanced statistics', () => {
  assert.ok(WEAPONS_CATALOG.wrench.damage > 0);
  assert.ok(WEAPONS_CATALOG.baton.damage > 0);
  assert.ok(WEAPONS_CATALOG.sledge.damage > WEAPONS_CATALOG.wrench.damage);
});

test('getComboRank accurately grades streaks with increasing damage multipliers and styling', () => {
  const rank0 = getComboRank(1);
  assert.equal(rank0.tier, 0);
  assert.equal(rank0.multiplier, 1.0);

  const rank1 = getComboRank(3);
  assert.equal(rank1.tier, 1);
  assert.equal(rank1.titleUk, 'СЕРІЯ УДАРІВ');
  assert.ok(rank1.multiplier > 1.0);

  const rank2 = getComboRank(6);
  assert.equal(rank2.tier, 2);
  assert.equal(rank2.titleUk, 'БОЙОВИЙ ПОТІК');

  const rank3 = getComboRank(10);
  assert.equal(rank3.tier, 3);
  assert.equal(rank3.titleUk, 'ЛЮТИЙ ШТУРМ');

  const rank4 = getComboRank(16);
  assert.equal(rank4.tier, 4);
  assert.equal(rank4.titleUk, 'ОВЕРДРАЙВ');

  const rank5 = getComboRank(25);
  assert.equal(rank5.tier, 5);
  assert.equal(rank5.titleUk, 'СТАЛЕВИЙ ХАОС');
  assert.equal(rank5.multiplier, 1.5);
});

test('evaluateComboMilestone announces strictly on upward tier crossings (5, 9, 14, 20) and handles multi-tier jumps', () => {
  // Below tier 2 (1-4 hits) never announces
  const low = evaluateComboMilestone(4, 0);
  assert.equal(low.shouldAnnounce, false);
  assert.equal(low.nextHighestTier, 0);

  // Hitting 5 announces EXCELLENT (tier 2)
  const tier2 = evaluateComboMilestone(5, 0);
  assert.equal(tier2.shouldAnnounce, true);
  assert.equal(tier2.nextHighestTier, 2);
  assert.equal(tier2.rank?.titleEn, 'EXCELLENT');
  assert.equal(tier2.rank?.titleUk, 'БОЙОВИЙ ПОТІК');

  // Staying inside tier 2 (6, 7, 8) does not re-announce
  const stay = evaluateComboMilestone(7, 2);
  assert.equal(stay.shouldAnnounce, false);
  assert.equal(stay.nextHighestTier, 2);

  // Jumping across tiers (e.g., 4 -> 14 via multi-hit EMP) announces highest reached tier (SYSTEM OVERLOAD)
  const jump = evaluateComboMilestone(14, 1);
  assert.equal(jump.shouldAnnounce, true);
  assert.equal(jump.nextHighestTier, 4);
  assert.equal(jump.rank?.titleEn, 'SYSTEM OVERLOAD');
  assert.equal(jump.rank?.titleUk, 'ОВЕРДРАЙВ');

  // Reaching 20 announces APEX CARNAGE (tier 5)
  const apex = evaluateComboMilestone(20, 4);
  assert.equal(apex.shouldAnnounce, true);
  assert.equal(apex.nextHighestTier, 5);
  assert.equal(apex.rank?.titleEn, 'APEX CARNAGE');

  // Streak reset clears tracking back to tier 0
  const reset = evaluateComboMilestone(0, 5);
  assert.equal(reset.shouldAnnounce, false);
  assert.equal(reset.nextHighestTier, 0);
});

test('isComboTimerLow accurately detects the < 30% low-time warning threshold', () => {
  // Exact boundary (30% remaining) is not yet low
  assert.equal(isComboTimerLow(0.66, 2.2), false);
  // Just below 30% triggers warning
  assert.equal(isComboTimerLow(0.65, 2.2), true);
  // Above 30% is safe
  assert.equal(isComboTimerLow(1.2, 2.2), false);
  // Custom maxTimer (e.g. high tier 1.4s window)
  assert.equal(isComboTimerLow(0.42, 1.4), false);
  assert.equal(isComboTimerLow(0.41, 1.4), true);
  // Expired, zero, or invalid inputs never trigger warning
  assert.equal(isComboTimerLow(0, 2.2), false);
  assert.equal(isComboTimerLow(-0.1, 2.2), false);
  assert.equal(isComboTimerLow(0.5, 0), false);
});

test('getComboMilestoneShakeAmount scales screen shake strictly for high-tier milestones (14+ and 20+ hits)', () => {
  assert.equal(getComboMilestoneShakeAmount(0), 0);
  assert.equal(getComboMilestoneShakeAmount(1), 0);
  assert.equal(getComboMilestoneShakeAmount(2), 0);
  assert.equal(getComboMilestoneShakeAmount(3), 0);
  assert.equal(getComboMilestoneShakeAmount(4), 7);
  assert.equal(getComboMilestoneShakeAmount(5), 10);
});

test('getComboTimerRatio clamps 0..1 and getComboDepletionColor switches crisply from green to orange below 30%', () => {
  assert.equal(getComboTimerRatio(1.1, 2.2), 0.5);
  assert.equal(getComboTimerRatio(3.0, 2.2), 1);
  assert.equal(getComboTimerRatio(-0.2, 2.2), 0);
  assert.equal(getComboTimerRatio(1.0, 0), 0);

  // At or above 30% -> green
  assert.equal(getComboDepletionColor(2.2, 2.2), 'green');
  assert.equal(getComboDepletionColor(0.66, 2.2), 'green');
  // Strictly below 30% (> 0) -> orange
  assert.equal(getComboDepletionColor(0.659, 2.2), 'orange');
  assert.equal(getComboDepletionColor(0.1, 2.2), 'orange');
});

test('attack and milestone spark configurations return blue light, orange heavy, and golden 14+/20+ sparks', () => {
  const lightCfg = getAttackSparkConfig('light');
  assert.equal(lightCfg.color, HIT_SPARK_COLORS.light);
  assert.equal(lightCfg.count, 8);

  const heavyCfg = getAttackSparkConfig('heavy');
  assert.equal(heavyCfg.color, HIT_SPARK_COLORS.heavy);
  assert.ok(heavyCfg.count > lightCfg.count);
  assert.ok(heavyCfg.speed > lightCfg.speed);

  assert.equal(getComboMilestoneSparkConfig(2), null);
  assert.equal(getComboMilestoneSparkConfig(3), null);

  const tier4Cfg = getComboMilestoneSparkConfig(4);
  assert.ok(tier4Cfg);
  assert.equal(tier4Cfg.color, HIT_SPARK_COLORS.milestone);
  assert.equal(tier4Cfg.count, 16);

  const tier5Cfg = getComboMilestoneSparkConfig(5);
  assert.ok(tier5Cfg);
  assert.equal(tier5Cfg.color, HIT_SPARK_COLORS.milestone);
  assert.equal(tier5Cfg.count, 24);
});

test('evaluateHeavyAttackStagger gates by heavy attack, >25% remaining HP, boss duration, and stun preservation', () => {
  // Heavy attack above 25% HP -> standard 0.45s stagger
  const standard = evaluateHeavyAttackStagger({
    action: 'heavy',
    enemyType: 'enforcer_heavy',
    enemyState: 'windup',
    enemyStateTimer: 0,
    remainingHp: 26,
    maxHp: 100
  });
  assert.equal(standard.shouldStagger, true);
  assert.equal(standard.duration, STAGGER_DURATION_STANDARD);

  // Exact 25% boundary or below -> no stagger
  const atThreshold = evaluateHeavyAttackStagger({
    action: 'heavy',
    enemyType: 'enforcer_heavy',
    enemyState: 'windup',
    enemyStateTimer: 0,
    remainingHp: 25,
    maxHp: 100
  });
  assert.equal(atThreshold.shouldStagger, false);

  // Light attack -> never staggers
  const lightHit = evaluateHeavyAttackStagger({
    action: 'light',
    enemyType: 'drone_swarmer',
    enemyState: 'chase',
    enemyStateTimer: 0,
    remainingHp: 90,
    maxHp: 100
  });
  assert.equal(lightHit.shouldStagger, false);

  // Boss -> shorter 0.25s stagger above 25% HP
  const bossHit = evaluateHeavyAttackStagger({
    action: 'heavy',
    enemyType: 'warden_boss',
    enemyState: 'idle',
    enemyStateTimer: 1.0,
    remainingHp: 200,
    maxHp: 500
  });
  assert.equal(bossHit.shouldStagger, true);
  assert.equal(bossHit.duration, STAGGER_DURATION_BOSS);

  // Preserve longer parry/EMP stun instead of overwriting with shorter stagger
  const longStun = evaluateHeavyAttackStagger({
    action: 'heavy',
    enemyType: 'sentry_ranged',
    enemyState: 'stunned',
    enemyStateTimer: 1.2,
    remainingHp: 40,
    maxHp: 45
  });
  assert.equal(longStun.shouldStagger, false);
});

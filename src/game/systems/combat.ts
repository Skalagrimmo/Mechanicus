/**
 * 16-Bit Systemic Game Engine - Combat & Combo System
 * Pure calculation logic for combos, damage, knockback, and stamina
 */

import { AttackPhase, EnemyEntity, EnemyType, WeaponData, WeaponType, ImplantData } from '../types';

export const WEAPONS_CATALOG: Record<WeaponType, WeaponData> = {
  wrench: {
    id: 'wrench',
    name: 'Omni-Wrench Mk.II',
    nameUk: 'Омні-Ключ Мод.II',
    damage: 18,
    speed: 0.22,
    staminaCost: 12,
    element: 'normal',
    descriptionUk: 'Універсальний монтажний важіль інженера. Швидкий, надійний та здатний перемикати клеми терміналів.'
  },
  baton: {
    id: 'baton',
    name: 'Plasma Stun Baton',
    nameUk: 'Плазмовий Стун-Кийок',
    damage: 22,
    speed: 0.18,
    staminaCost: 16,
    element: 'electricity',
    descriptionUk: 'Спеціальний інструмент охорони. Завдає шокових розрядів, перевантажуючи сервоприводи машин.'
  },
  sledge: {
    id: 'sledge',
    name: 'Heavy Arc Sledge',
    nameUk: 'Важкий Дуговий Молот',
    damage: 42,
    speed: 0.42,
    staminaCost: 28,
    element: 'normal',
    descriptionUk: 'Промисловий гідравлічний розбивач. Нищівні удари, відкидає цілі та створює ударні хвилі.'
  }
};

export const IMPLANTS_CATALOG: Record<string, ImplantData> = {
  overclock_core: {
    id: 'overclock_core',
    name: 'Overclock Core',
    nameUk: 'Мікрочип Оверклоку',
    icon: '⚡',
    descriptionUk: '+25% швидкість атак та +30% дальність бойового ривка.',
    statBonus: { attackSpeed: 0.25, dashRange: 0.3 }
  },
  ferro_plating: {
    id: 'ferro_plating',
    name: 'Ferro Plating',
    nameUk: 'Ферро-Броньовані Пластини',
    icon: '🛡️',
    descriptionUk: '-30% отримуваного фізичного та кислотного ураження.',
    statBonus: { defensePct: 0.30 }
  },
  kinetic_dynamo: {
    id: 'kinetic_dynamo',
    name: 'Kinetic Dynamo',
    nameUk: 'Кінетичне Динамо',
    icon: '🔋',
    descriptionUk: 'Відновлює 15 енергії за кожен успішний парир або завершальний комбо-удар.',
    statBonus: { staminaRegen: 15 }
  },
  cryo_emitter: {
    id: 'cryo_emitter',
    name: 'Cryo Emitter',
    nameUk: 'Кріо-Випромінювач',
    icon: '❄️',
    descriptionUk: 'Усі важкі атаки насичуються льодом і заморожують ворогів.',
    statBonus: { freezeChance: 0.4 }
  }
};

export const PARRY_WINDOW_SEC = 0.25; // 250ms active parry window
export const PARRY_COOLDOWN_SEC = 0.40; // 400ms recovery cooldown before next parry

/**
 * Evaluates the next attack phase based on input and combo timing
 */
export function getNextAttackPhase(
  currentPhase: AttackPhase,
  inputAction: 'light' | 'heavy' | 'dash' | 'parry' | 'emp',
  comboTimer: number
): {
  nextPhase: AttackPhase;
  comboCount: number;
  damageMultiplier: number;
  staminaRequired: number;
} {
  if (inputAction === 'dash') {
    return {
      nextPhase: 'dash',
      comboCount: 0,
      damageMultiplier: 0,
      staminaRequired: 18
    };
  }

  if (inputAction === 'parry') {
    return {
      nextPhase: 'parry',
      comboCount: 0,
      damageMultiplier: 0,
      staminaRequired: 10
    };
  }

  if (inputAction === 'emp') {
    return {
      nextPhase: 'emp',
      comboCount: 0,
      damageMultiplier: 1.5,
      staminaRequired: 35
    };
  }

  const isComboActive = comboTimer > 0;

  if (inputAction === 'light') {
    if (isComboActive && currentPhase === 'light1') {
      return {
        nextPhase: 'light2',
        comboCount: 2,
        damageMultiplier: 1.25,
        staminaRequired: 12
      };
    }
    return {
      nextPhase: 'light1',
      comboCount: 1,
      damageMultiplier: 1.0,
      staminaRequired: 10
    };
  }

  if (inputAction === 'heavy') {
    if (isComboActive && (currentPhase === 'light1' || currentPhase === 'light2')) {
      // Finisher combo!
      return {
        nextPhase: 'heavy',
        comboCount: 3,
        damageMultiplier: 2.2, // Huge finisher bonus!
        staminaRequired: 22
      };
    }
    // Raw heavy attack
    return {
      nextPhase: 'heavy',
      comboCount: 1,
      damageMultiplier: 1.5,
      staminaRequired: 20
    };
  }

  return {
    nextPhase: 'none',
    comboCount: 0,
    damageMultiplier: 0,
    staminaRequired: 0
  };
}

/**
 * Calculates net incoming damage taking into account parry, i-frames and implants
 */
export function calculateIncomingDamage(
  rawDamage: number,
  isParrying: boolean,
  isInvulnerable: boolean,
  equippedImplants: string[]
): {
  finalDamage: number;
  parrySuccess: boolean;
  absorbed: boolean;
} {
  if (isInvulnerable) {
    return { finalDamage: 0, parrySuccess: false, absorbed: true };
  }

  if (isParrying) {
    // Perfect parry negates all damage and repels attacker
    return { finalDamage: 0, parrySuccess: true, absorbed: true };
  }

  let damage = rawDamage;

  if (equippedImplants.includes('ferro_plating')) {
    const defenseBonus = IMPLANTS_CATALOG.ferro_plating.statBonus.defensePct || 0;
    damage = damage * (1 - defenseBonus);
  }

  return {
    finalDamage: Math.max(1, Math.round(damage)),
    parrySuccess: false,
    absorbed: false
  };
}

/**
 * Calculates knockback velocity vector from attack source to target
 */
export function calculateKnockback(
  sourceX: number,
  sourceY: number,
  targetX: number,
  targetY: number,
  impulse: number
): { vx: number; vy: number } {
  const dx = targetX - sourceX;
  const dy = targetY - sourceY;
  const dist = Math.hypot(dx, dy) || 1;
  return {
    vx: (dx / dist) * impulse,
    vy: (dy / dist) * impulse
  };
}

export interface ComboRankInfo {
  tier: number;
  titleUk: string;
  titleEn: string;
  multiplier: number;
  colorClass: string;
  borderColorClass: string;
  glowColor: string;
}

/**
 * Maps streak counts to systemic combat ranks and damage multipliers
 */
export function getComboRank(streak: number): ComboRankInfo {
  if (streak >= 20) {
    return {
      tier: 5,
      titleUk: 'СТАЛЕВИЙ ХАОС',
      titleEn: 'APEX CARNAGE',
      multiplier: 1.5,
      colorClass: 'text-fuchsia-400',
      borderColorClass: 'border-fuchsia-500',
      glowColor: 'rgba(217,70,239,0.7)'
    };
  }
  if (streak >= 14) {
    return {
      tier: 4,
      titleUk: 'ОВЕРДРАЙВ',
      titleEn: 'SYSTEM OVERLOAD',
      multiplier: 1.4,
      colorClass: 'text-rose-400',
      borderColorClass: 'border-rose-500',
      glowColor: 'rgba(244,63,94,0.65)'
    };
  }
  if (streak >= 9) {
    return {
      tier: 3,
      titleUk: 'ЛЮТИЙ ШТУРМ',
      titleEn: 'BRUTAL ASSAULT',
      multiplier: 1.25,
      colorClass: 'text-orange-400',
      borderColorClass: 'border-orange-500',
      glowColor: 'rgba(249,115,22,0.6)'
    };
  }
  if (streak >= 5) {
    return {
      tier: 2,
      titleUk: 'БОЙОВИЙ ПОТІК',
      titleEn: 'EXCELLENT',
      multiplier: 1.15,
      colorClass: 'text-amber-400',
      borderColorClass: 'border-amber-500',
      glowColor: 'rgba(245,158,11,0.55)'
    };
  }
  if (streak >= 2) {
    return {
      tier: 1,
      titleUk: 'СЕРІЯ УДАРІВ',
      titleEn: 'HIT STREAK',
      multiplier: 1.05,
      colorClass: 'text-cyan-400',
      borderColorClass: 'border-cyan-500',
      glowColor: 'rgba(6,182,212,0.5)'
    };
  }
  return {
    tier: 0,
    titleUk: 'ПОЧАТОК СЕРІЇ',
    titleEn: 'INITIAL STRIKE',
    multiplier: 1.0,
    colorClass: 'text-slate-300',
    borderColorClass: 'border-slate-600',
    glowColor: 'rgba(148,163,184,0.2)'
  };
}

export interface ComboMilestoneEvaluation {
  shouldAnnounce: boolean;
  nextHighestTier: number;
  rank: ComboRankInfo | null;
}

/**
 * Evaluates whether a streak update crosses into a new announcer rank tier (tiers 2..5: 5, 9, 14, 20 hits)
 */
export function evaluateComboMilestone(
  streak: number,
  highestAnnouncedTier: number
): ComboMilestoneEvaluation {
  if (streak <= 0) {
    return {
      shouldAnnounce: false,
      nextHighestTier: 0,
      rank: null
    };
  }

  const rank = getComboRank(streak);
  if (rank.tier >= 2 && rank.tier > highestAnnouncedTier) {
    return {
      shouldAnnounce: true,
      nextHighestTier: rank.tier,
      rank
    };
  }

  return {
    shouldAnnounce: false,
    nextHighestTier: highestAnnouncedTier,
    rank: null
  };
}

export const COMBO_LOW_TIME_THRESHOLD = 0.3;

/**
 * Shared predicate determining whether an active combo timer is inside the expiration warning window (< 30% remaining)
 */
export function isComboTimerLow(
  timer: number,
  maxTimer: number,
  threshold: number = COMBO_LOW_TIME_THRESHOLD
): boolean {
  if (timer <= 0 || maxTimer <= 0) return false;
  return timer / maxTimer < threshold;
}

/**
 * Computes normalized 0..1 remaining combo timer ratio for GPU-composited depletion bars
 */
export function getComboTimerRatio(timer: number, maxTimer: number): number {
  if (timer <= 0 || maxTimer <= 0) return 0;
  return Math.max(0, Math.min(1, timer / maxTimer));
}

/**
 * Maps active combo timer state to semantic depletion bar color ('green' when >= 30%, 'orange' when < 30%)
 */
export function getComboDepletionColor(
  timer: number,
  maxTimer: number,
  threshold: number = COMBO_LOW_TIME_THRESHOLD
): 'green' | 'orange' {
  return isComboTimerLow(timer, maxTimer, threshold) ? 'orange' : 'green';
}

/**
 * Returns scaled screen shake intensity for high-tier combo milestones (tier 4: 14+, tier 5: 20+).
 */
export function getComboMilestoneShakeAmount(tier: number): number {
  if (tier >= 5) return 10;
  if (tier === 4) return 7;
  return 0;
}

export const HIT_SPARK_COLORS = {
  light: '#38bdf8',
  heavy: '#f97316',
  milestone: '#facc15'
} as const;

export interface SparkBurstConfig {
  color: string;
  count: number;
  speed: number;
  size: number;
  life: number;
  spreadAngle: number;
}

/**
 * Maps melee attack weight to directional hit spark parameters (blue for light, orange for heavy)
 */
export function getAttackSparkConfig(action: 'light' | 'heavy'): SparkBurstConfig {
  if (action === 'heavy') {
    return {
      color: HIT_SPARK_COLORS.heavy,
      count: 14,
      speed: 260,
      size: 2,
      life: 0.34,
      spreadAngle: (Math.PI * 8) / 9
    };
  }
  return {
    color: HIT_SPARK_COLORS.light,
    count: 8,
    speed: 190,
    size: 2,
    life: 0.26,
    spreadAngle: (Math.PI * 13) / 18
  };
}

/**
 * Returns golden radial spark burst configuration for high-tier combo milestones (14+ and 20+ hits)
 */
export function getComboMilestoneSparkConfig(tier: number): SparkBurstConfig | null {
  if (tier >= 5) {
    return {
      color: HIT_SPARK_COLORS.milestone,
      count: 24,
      speed: 290,
      size: 2,
      life: 0.45,
      spreadAngle: Math.PI * 2
    };
  }
  if (tier === 4) {
    return {
      color: HIT_SPARK_COLORS.milestone,
      count: 16,
      speed: 230,
      size: 2,
      life: 0.38,
      spreadAngle: Math.PI * 2
    };
  }
  return null;
}

export const STAGGER_HP_THRESHOLD_RATIO = 0.25;
export const STAGGER_DURATION_STANDARD = 0.45;
export const STAGGER_DURATION_BOSS = 0.25;

export interface StaggerEvaluation {
  shouldStagger: boolean;
  duration: number;
}

/**
 * Evaluates whether a surviving enemy should enter the short 'stagger' state on a heavy hit.
 * Interrupts current actions when remaining HP stays strictly above 25% of maxHp,
 * while avoiding downgrading longer active 'stunned' windows (e.g., parry/EMP).
 */
export function evaluateHeavyAttackStagger(params: {
  action: 'light' | 'heavy';
  enemyType: EnemyType;
  enemyState: EnemyEntity['state'];
  enemyStateTimer: number;
  remainingHp: number;
  maxHp: number;
}): StaggerEvaluation {
  const { action, enemyType, enemyState, enemyStateTimer, remainingHp, maxHp } = params;

  if (action !== 'heavy' || enemyState === 'ko' || maxHp <= 0 || remainingHp <= 0) {
    return { shouldStagger: false, duration: 0 };
  }

  if (remainingHp <= maxHp * STAGGER_HP_THRESHOLD_RATIO) {
    return { shouldStagger: false, duration: 0 };
  }

  const duration =
    enemyType === 'warden_boss' ? STAGGER_DURATION_BOSS : STAGGER_DURATION_STANDARD;

  // Preserve longer active parry/EMP stuns instead of shortening them to stagger
  if (enemyState === 'stunned' && enemyStateTimer > duration) {
    return { shouldStagger: false, duration: 0 };
  }

  return { shouldStagger: true, duration };
}

/**
 * 16-Bit Systemic Game Engine - Arcade Combo Announcer
 * Upper-center milestone callout banner that slams in briefly on combo rank
 * transitions (5, 9, 14, 20 hits) with bilingual telemetry and GPU-only motion.
 */

import React, { useEffect, useRef, useState } from 'react';
import { ComboAnnouncement } from '../game/types';
import { getComboRank, isComboTimerLow } from '../game/systems/combat';
import { AlertTriangle, Cpu, Flame, Sparkles, Zap } from 'lucide-react';
import { ComboDepletionBar } from './ComboDepletionBar';

export interface ComboAnnouncerProps {
  announcement: ComboAnnouncement | null;
  streak?: number;
  timer?: number;
  maxTimer?: number;
  onDismiss?: () => void;
  className?: string;
}

type AnnouncerPhase = 'visible' | 'exiting';

export const ComboAnnouncer: React.FC<ComboAnnouncerProps> = ({
  announcement,
  streak = 0,
  timer = 0,
  maxTimer = 2.2,
  onDismiss,
  className = ''
}) => {
  const [phase, setPhase] = useState<AnnouncerPhase>('visible');
  const exitTimerRef = useRef<number | null>(null);
  const dismissTimerRef = useRef<number | null>(null);
  const wasWarningRef = useRef(false);
  const onDismissRef = useRef(onDismiss);
  onDismissRef.current = onDismiss;

  const isLowTime = isComboTimerLow(timer, maxTimer);
  const isWarningActive = isLowTime && (announcement !== null || streak >= 5);

  let effectiveAnnouncement: ComboAnnouncement | null = announcement;
  if (!effectiveAnnouncement && isLowTime && streak >= 5) {
    const rank = getComboRank(streak);
    effectiveAnnouncement = {
      nonce: -rank.tier,
      tier: rank.tier,
      streak,
      headlineEn: rank.titleEn,
      subtitleUk: rank.titleUk,
      multiplier: rank.multiplier,
      colorClass: rank.colorClass,
      borderColorClass: rank.borderColorClass,
      glowColor: rank.glowColor
    };
  }

  const isStreakCleared = timer <= 0 && streak === 0;

  useEffect(() => {
    if (exitTimerRef.current !== null) {
      window.clearTimeout(exitTimerRef.current);
      exitTimerRef.current = null;
    }
    if (dismissTimerRef.current !== null) {
      window.clearTimeout(dismissTimerRef.current);
      dismissTimerRef.current = null;
    }

    if (!effectiveAnnouncement) {
      wasWarningRef.current = false;
      return;
    }

    // Hold banner visible and pause auto-dismiss while in the low-time warning window
    if (isWarningActive) {
      wasWarningRef.current = true;
      setPhase('visible');
      return;
    }

    // If a warning-held announcement lost its streak completely, fade out promptly
    if (wasWarningRef.current && isStreakCleared) {
      wasWarningRef.current = false;
      setPhase('exiting');
      dismissTimerRef.current = window.setTimeout(() => {
        onDismissRef.current?.();
      }, 220);
      return () => {
        if (dismissTimerRef.current !== null) window.clearTimeout(dismissTimerRef.current);
      };
    }

    wasWarningRef.current = false;

    // Pure warning re-surfaces (announcement === null) unmount automatically via effectiveAnnouncement
    if (!announcement) {
      return;
    }

    setPhase('visible');

    // Begin fade-out after holding briefly
    exitTimerRef.current = window.setTimeout(() => {
      setPhase('exiting');
    }, 1150);

    // Clear active announcement once exit animation completes
    dismissTimerRef.current = window.setTimeout(() => {
      onDismissRef.current?.();
    }, 1380);

    return () => {
      if (exitTimerRef.current !== null) window.clearTimeout(exitTimerRef.current);
      if (dismissTimerRef.current !== null) window.clearTimeout(dismissTimerRef.current);
    };
  }, [announcement?.nonce, effectiveAnnouncement?.nonce, isWarningActive, isStreakCleared]);

  if (!effectiveAnnouncement) {
    return null;
  }

  const bonusPct = Math.round((effectiveAnnouncement.multiplier - 1) * 100);

  const renderTierIcon = () => {
    const iconClass = `h-4 w-4 shrink-0 ${effectiveAnnouncement.colorClass}`;
    if (effectiveAnnouncement.tier >= 5) return <Sparkles className={iconClass} aria-hidden="true" />;
    if (effectiveAnnouncement.tier === 4) return <Cpu className={iconClass} aria-hidden="true" />;
    if (effectiveAnnouncement.tier === 3) return <Flame className={iconClass} aria-hidden="true" />;
    return <Zap className={iconClass} aria-hidden="true" />;
  };

  const motionClasses = isWarningActive
    ? 'animate-combo-warning opacity-100 scale-100 translate-y-0'
    : phase === 'visible'
    ? 'animate-announcer-slam opacity-100 scale-100 translate-y-0'
    : 'opacity-0 scale-95 -translate-y-1 brightness-90';

  const cardBorderClass = isWarningActive
    ? 'border-red-500'
    : effectiveAnnouncement.borderColorClass;

  const cardStyle = isWarningActive
    ? undefined
    : {
        boxShadow: `0 0 28px ${effectiveAnnouncement.glowColor}, inset 0 0 14px ${effectiveAnnouncement.glowColor}`
      };

  return (
    <div
      key={effectiveAnnouncement.nonce}
      data-testid="combo-announcer"
      data-announcer-tier={effectiveAnnouncement.tier}
      data-announcer-streak={effectiveAnnouncement.streak}
      data-announcer-state={phase}
      data-announcer-warning={isWarningActive ? 'true' : 'false'}
      role="status"
      aria-live="polite"
      className={`pointer-events-none select-none flex flex-col items-center ${className}`}
    >
      <div
        className={`relative flex flex-col items-center rounded-lg border-2 bg-slate-950/92 px-5 py-2.5 backdrop-blur-md shadow-2xl transition-all duration-200 ease-out motion-reduce:transition-none motion-reduce:transform-none ${cardBorderClass} ${motionClasses}`}
        style={cardStyle}
      >
        {/* Top unboxed telemetry metadata */}
        <div className="flex items-center gap-2 text-[10px] mono-font font-bold tracking-widest text-slate-300 tabular-nums mb-1">
          <span>{effectiveAnnouncement.streak} HITS</span>
          {bonusPct > 0 && (
            <>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span className="text-amber-300">+{bonusPct}% ШКОДИ</span>
            </>
          )}
        </div>

        {/* Main Bilingual Callout: English Arcade Headline */}
        <div className="flex items-center gap-2.5">
          {renderTierIcon()}
          <span
            className={`pixel-font text-sm sm:text-base md:text-lg font-black tracking-wider uppercase drop-shadow-md whitespace-nowrap ${effectiveAnnouncement.colorClass}`}
          >
            {effectiveAnnouncement.headlineEn}
          </span>
          {renderTierIcon()}
        </div>

        {/* Ukrainian Rank Subtext */}
        <span className="mono-font mt-1 text-[11px] font-semibold tracking-widest uppercase text-slate-200">
          {effectiveAnnouncement.subtitleUk}
        </span>

        {/* Countdown Depletion Indicator */}
        <ComboDepletionBar
          timer={timer}
          maxTimer={maxTimer}
          testId="combo-announcer-depletion"
          showHeader={false}
          className="w-44 mt-2"
        />

        {/* Low-Time Expiration Warning Subtext */}
        {isWarningActive && (
          <div
            data-testid="combo-announcer-warning-label"
            className="mt-1.5 flex items-center gap-1.5 mono-font text-[10px] font-bold tracking-widest uppercase text-red-400 tabular-nums"
          >
            <AlertTriangle className="h-3 w-3 shrink-0 text-red-400" aria-hidden="true" />
            <span>EXPIRING · ЗГАСАЄ · {Math.max(0, timer).toFixed(1)}с</span>
          </div>
        )}
      </div>
    </div>
  );
};

/**
 * 16-Bit Systemic Game Engine - Retro Arcade Combo Counter
 * Real-time hit streak indicator with dynamic rank grading, timer gauge,
 * and temporary scale pop animation on streak increments.
 */

import React, { useEffect, useState, useRef } from 'react';
import { getComboRank, isComboTimerLow } from '../game/systems/combat';
import { Zap, Flame, ShieldAlert } from 'lucide-react';
import { ComboDepletionBar } from './ComboDepletionBar';

export interface ComboCounterProps {
  streak: number;
  timer: number;
  maxTimer?: number;
  lastHitTime?: number;
  comboPhase?: number; // 1, 2, 3 for weapon finisher hint
  className?: string;
}

export const ComboCounter: React.FC<ComboCounterProps> = ({
  streak,
  timer,
  maxTimer = 2.2,
  lastHitTime,
  comboPhase = 0,
  className = ''
}) => {
  const [isPopping, setIsPopping] = useState(false);
  const [burstKey, setBurstKey] = useState(0);
  const [recentBreak, setRecentBreak] = useState<{ streak: number; timestamp: number } | null>(null);

  const prevStreakRef = useRef(streak);
  const popTimeoutRef = useRef<number | null>(null);
  const breakTimeoutRef = useRef<number | null>(null);

  // Trigger scale bounce animation on streak increment and handle combo break
  useEffect(() => {
    if (streak > prevStreakRef.current && streak > 0) {
      setIsPopping(true);
      setBurstKey((k) => k + 1);
      setRecentBreak(null);

      if (popTimeoutRef.current !== null) {
        window.clearTimeout(popTimeoutRef.current);
      }
      popTimeoutRef.current = window.setTimeout(() => {
        setIsPopping(false);
      }, 180);
    } else if (streak === 0 && prevStreakRef.current >= 2) {
      // Streak just broke! Show temporary recap badge for 750ms
      const brokenCount = prevStreakRef.current;
      setRecentBreak({
        streak: brokenCount,
        timestamp: Date.now()
      });
      if (breakTimeoutRef.current !== null) {
        window.clearTimeout(breakTimeoutRef.current);
      }
      breakTimeoutRef.current = window.setTimeout(() => {
        setRecentBreak(null);
      }, 750);
    }

    prevStreakRef.current = streak;
  }, [streak]);

  useEffect(() => {
    return () => {
      if (popTimeoutRef.current !== null) window.clearTimeout(popTimeoutRef.current);
      if (breakTimeoutRef.current !== null) window.clearTimeout(breakTimeoutRef.current);
    };
  }, []);

  const isActive = streak >= 2;
  const isFinisherReady = comboPhase >= 3;
  const rank = getComboRank(streak);
  const isLowTime = isComboTimerLow(timer, maxTimer);

  // If neither active nor showing recent break, render nothing
  if (!isActive && !recentBreak) {
    return null;
  }

  // Broken streak recap display
  if (!isActive && recentBreak) {
    return (
      <div
        data-testid="combo-counter-break"
        className={`pointer-events-none flex flex-col items-end transition-opacity duration-500 opacity-90 ${className}`}
      >
        <div className="flex items-center gap-1.5 rounded border border-slate-700/80 bg-slate-950/90 px-3 py-1 shadow-lg backdrop-blur-sm">
          <ShieldAlert className="h-3.5 w-3.5 text-slate-400" />
          <div className="flex flex-col items-end">
            <span className="mono-font text-[9px] uppercase tracking-wider text-slate-400">
              СЕРІЮ ЗБИТО
            </span>
            <span className="font-mono text-xs font-bold text-slate-200">
              РЕКОРД: {recentBreak.streak} УДАРІВ
            </span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      data-testid="combo-counter"
      data-combo-streak={streak}
      data-combo-active={isActive}
      data-combo-popping={isPopping}
      data-combo-low-time={isLowTime ? 'true' : 'false'}
      className={`pointer-events-none select-none flex flex-col items-end ${className}`}
    >
      <div
        className={`relative flex flex-col items-end rounded-xl border-2 bg-slate-950/90 px-3.5 py-2 backdrop-blur-md shadow-2xl transition-transform duration-150 ease-out ${
          rank.borderColorClass
        } ${isPopping ? 'scale-135 -rotate-2 brightness-130' : 'scale-100 rotate-0 brightness-100'}`}
        style={{
          boxShadow: `0 0 20px ${rank.glowColor}, inset 0 0 12px ${rank.glowColor}`
        }}
      >
        {/* Ripple Burst Ping Effect on Increment */}
        {isPopping && (
          <span
            key={burstKey}
            className="absolute -inset-1 rounded-xl animate-ping opacity-60 border-2 pointer-events-none"
            style={{ borderColor: rank.glowColor }}
          />
        )}

        {/* Top Header: Rank Title & Multiplier */}
        <div className="flex items-center gap-2 mb-0.5">
          {rank.tier >= 3 ? (
            <Flame className={`h-3 w-3 ${rank.colorClass} animate-pulse`} />
          ) : (
            <Zap className={`h-3 w-3 ${rank.colorClass}`} />
          )}
          <span className={`font-mono text-[10px] font-black tracking-widest uppercase ${rank.colorClass}`}>
            {rank.titleUk}
          </span>
          {rank.multiplier > 1.0 && (
            <span className="rounded bg-slate-900/90 px-1 py-0.2 mono-font text-[9px] font-bold text-amber-300 border border-amber-500/40">
              +{Math.round((rank.multiplier - 1) * 100)}% ШКОДИ
            </span>
          )}
        </div>

        {/* Center: Big Numbers + Hits Label */}
        <div className="flex items-baseline gap-1.5 leading-none my-0.5">
          <span
            className={`font-mono text-4xl sm:text-5xl font-black tabular-nums tracking-tighter drop-shadow-md ${rank.colorClass}`}
          >
            {streak}
          </span>
          <div className="flex flex-col items-start">
            <span className="font-mono text-xs font-extrabold tracking-widest text-slate-100 drop-shadow">
              HITS
            </span>
            <span className="font-mono text-[9px] tracking-wider text-slate-400">
              КОМБО
            </span>
          </div>
        </div>

        {/* Finisher Ready Notification */}
        {isFinisherReady && (
          <div className="flex items-center gap-1 mt-0.5 mb-1 px-1.5 py-0.5 rounded bg-cyan-950/80 border border-cyan-400/80 animate-pulse">
            <Zap className="h-2.5 w-2.5 text-cyan-300" />
            <span className="font-mono text-[9px] font-bold text-cyan-200">
              ФІНІШЕР ГОТОВИЙ [K / ПКМ]
            </span>
          </div>
        )}

        {/* Combo Timer Depletion Bar */}
        <ComboDepletionBar
          timer={timer}
          maxTimer={maxTimer}
          testId="combo-counter-depletion"
          showHeader
          className="w-32 mt-1.5"
        />
      </div>
    </div>
  );
};

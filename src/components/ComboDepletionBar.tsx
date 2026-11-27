/**
 * 16-Bit Systemic Game Engine - Shared Combo Timer Depletion Bar
 * GPU-composited shrinking gauge with a 30% threshold tick mark and
 * crisp emerald-green to orange warning transition.
 */

import React from 'react';
import {
  COMBO_LOW_TIME_THRESHOLD,
  getComboDepletionColor,
  getComboTimerRatio,
  isComboTimerLow
} from '../game/systems/combat';

export interface ComboDepletionBarProps {
  timer: number;
  maxTimer?: number;
  testId?: string;
  showHeader?: boolean;
  className?: string;
}

export const ComboDepletionBar: React.FC<ComboDepletionBarProps> = ({
  timer,
  maxTimer = 2.2,
  testId = 'combo-depletion-bar',
  showHeader = true,
  className = ''
}) => {
  const ratio = getComboTimerRatio(timer, maxTimer);
  const isLowTime = isComboTimerLow(timer, maxTimer);
  const colorState = getComboDepletionColor(timer, maxTimer);

  return (
    <div
      data-testid={testId}
      data-depletion-color={colorState}
      data-timer-ratio={ratio.toFixed(3)}
      role="progressbar"
      aria-label="Таймер серії комбо"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(ratio * 100)}
      className={className}
    >
      {showHeader && (
        <div className="flex justify-between items-center text-[8px] mono-font text-slate-400 mb-0.5 tabular-nums">
          <span>{isLowTime ? 'ЗГАСАЄ' : 'ТАЙМЕР'}</span>
          <span className={isLowTime ? 'text-orange-400 font-bold' : 'text-emerald-400 font-semibold'}>
            {Math.max(0, timer).toFixed(1)}с
          </span>
        </div>
      )}

      <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-slate-900/95 border border-slate-800">
        <div
          data-testid={`${testId}-fill`}
          data-depletion-color={colorState}
          className={`h-full w-full origin-left rounded-full transition-transform duration-75 ease-linear motion-reduce:transition-none ${
            isLowTime
              ? 'bg-gradient-to-r from-orange-600 to-orange-400 shadow-[0_0_8px_rgba(249,115,22,0.85)] animate-pulse motion-reduce:animate-none'
              : 'bg-gradient-to-r from-emerald-600 to-emerald-400 shadow-[0_0_6px_rgba(16,185,129,0.7)]'
          }`}
          style={{ transform: `scaleX(${ratio})` }}
        />

        {/* Subtle 30% low-time threshold tick mark */}
        <span
          data-testid={`${testId}-threshold`}
          aria-hidden="true"
          className="pointer-events-none absolute top-0 bottom-0 w-0.5 -translate-x-1/2 bg-slate-100/75 shadow-[0_0_3px_rgba(15,23,42,0.9)]"
          style={{ left: `${COMBO_LOW_TIME_THRESHOLD * 100}%` }}
        />
      </div>
    </div>
  );
};

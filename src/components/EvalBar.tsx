import React from 'react';
import { evalToWhitePercent, formatEvalScore } from '../utils/chessHelpers';

interface EvalBarProps {
  scoreCp: number | null;
  mateIn: number | null;
  orientation: 'w' | 'b';
  isAnalyzing: boolean;
}

export const EvalBar: React.FC<EvalBarProps> = ({
  scoreCp,
  mateIn,
  orientation,
  isAnalyzing,
}) => {
  const whitePct = evalToWhitePercent(scoreCp, mateIn);
  const label = formatEvalScore(scoreCp, mateIn);
  const whiteBetter =
    mateIn !== null ? mateIn > 0 : (scoreCp ?? 0) >= 0;

  // When orientation is 'w', White occupies the bottom of the bar; when 'b', White occupies the top.
  const whiteHeightStyle = `${whitePct}%`;

  return (
    <div
      className="relative flex flex-col w-7 shrink-0 rounded-md overflow-hidden border border-[#D8DEE6] bg-[#1E242E] select-none"
      aria-label={`Engine evaluation ${label}`}
      title={`Evaluation: ${label}`}
    >
      {orientation === 'w' ? (
        <>
          <div className="flex-1 bg-[#1E242E] transition-all duration-300" />
          <div
            className="w-full bg-[#FFFFFF] transition-all duration-300 ease-out"
            style={{ height: whiteHeightStyle }}
          />
        </>
      ) : (
        <>
          <div
            className="w-full bg-[#FFFFFF] transition-all duration-300 ease-out"
            style={{ height: whiteHeightStyle }}
          />
          <div className="flex-1 bg-[#1E242E] transition-all duration-300" />
        </>
      )}

      <span
        className={`absolute left-0 right-0 text-center font-mono text-[9px] font-semibold tracking-tight tabular-nums leading-none px-0.5 pointer-events-none ${
          (whiteBetter && orientation === 'w') || (!whiteBetter && orientation === 'b')
            ? 'bottom-1.5 text-[#0F172A]'
            : 'top-1.5 text-[#F8FAFC]'
        }`}
      >
        {isAnalyzing && scoreCp === null && mateIn === null ? '...' : label}
      </span>
    </div>
  );
};

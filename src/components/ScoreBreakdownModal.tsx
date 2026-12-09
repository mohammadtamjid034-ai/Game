import React, { useState } from 'react';
import { Home, RotateCw, Share2, Check, Mountain, Sparkles, Coins, Compass, Sun, Target } from 'lucide-react';
import { calculateScoreBreakdown } from '../game/physics';
import { RiderProfile, RunStats } from '../game/types';

interface ScoreBreakdownModalProps {
  stats: RunStats;
  rider: RiderProfile;
  totalCoinBank: number;
  bestScore: number;
  onHome: () => void;
  onPlayAgain: () => void;
}

export const ScoreBreakdownModal: React.FC<ScoreBreakdownModalProps> = ({
  stats,
  rider,
  totalCoinBank,
  bestScore,
  onHome,
  onPlayAgain,
}) => {
  const [copied, setCopied] = useState(false);
  const breakdown = calculateScoreBreakdown(stats);
  const isNewBest = breakdown.total >= bestScore && breakdown.total > 0;

  const handleShare = () => {
    const summary = `Alto's Odyssey — Distance: ${stats.distanceMeters}m · Trick Score: ${stats.trickScore} · Total Score: ${breakdown.total.toLocaleString()}`;
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(summary).catch(() => {});
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="fixed inset-0 z-30 flex flex-col justify-between bg-[#302436]/68 px-6 py-6 sm:px-10 sm:py-8 text-[#1c1620]">
      <div className="flex-1 flex flex-col items-center justify-center max-w-md w-full mx-auto">
        <div className="text-center mb-5">
          <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#f5ece7]">
            Your Score
          </h2>
          {isNewBest && (
            <div className="mt-1 text-xs font-semibold uppercase tracking-widest text-[#f7d86e]">
              New Personal Best
            </div>
          )}
        </div>

        {/* Breakdown card matching 00:12 - 00:13 */}
        <div className="relative w-full bg-[#e8ddd8]/88 rounded-xl px-6 py-5 shadow-[0_18px_48px_rgba(12,8,16,0.4)]">
          {/* Rider portrait badge at top-left corner */}
          <div
            className="absolute -top-6 -left-4 w-14 h-14 rounded-full border-2 border-[#f5ece7] shadow-md flex items-center justify-center"
            style={{ backgroundColor: rider.hoodColor }}
            title={rider.name}
          >
            <svg viewBox="0 0 40 40" className="w-10 h-10">
              <circle cx="20" cy="18" r="9" fill={rider.cloakColor} />
              <path d="M11 33 Q20 22 29 33" fill={rider.cloakColor} />
              <path d="M12 24 Q20 28 30 23" stroke={rider.scarfColor} strokeWidth="4" fill="none" strokeLinecap="round" />
            </svg>
          </div>

          <div className="space-y-2.5 text-sm sm:text-base text-[#2d2330]">
            <div className="flex items-center justify-between pl-6">
              <span className="inline-flex items-center gap-2.5">
                <Mountain className="w-4 h-4 opacity-70" />
                <span>Distance travelled</span>
              </span>
              <span className="font-semibold tabular-nums">{stats.distanceMeters}m</span>
            </div>

            <div className="flex items-center justify-between pl-6">
              <span className="inline-flex items-center gap-2.5">
                <Sparkles className="w-4 h-4 opacity-70" />
                <span>
                  Trick score{' '}
                  <span className="text-xs opacity-65">· best combo: {stats.bestCombo}</span>
                </span>
              </span>
              <span className="font-semibold tabular-nums">{stats.trickScore}</span>
            </div>

            <div className="flex items-center justify-between pl-6">
              <span className="inline-flex items-center gap-2.5">
                <Coins className="w-4 h-4 opacity-70" />
                <span>Coins collected</span>
              </span>
              <span className="font-semibold tabular-nums">{stats.coinsCollected} × 10</span>
            </div>

            <div className="flex items-center justify-between pl-6">
              <span className="inline-flex items-center gap-2.5">
                <Compass className="w-4 h-4 opacity-70" />
                <span>Chasms jumped</span>
              </span>
              <span className="font-semibold tabular-nums">{stats.chasmsJumped} × 1000</span>
            </div>

            <div className="flex items-center justify-between pl-6">
              <span className="inline-flex items-center gap-2.5">
                <Sun className="w-4 h-4 opacity-70" />
                <span>Biomes discovered</span>
              </span>
              <span className="font-semibold tabular-nums">{stats.biomesDiscovered} × 2000</span>
            </div>

            <div className="flex items-center justify-between pl-6">
              <span className="inline-flex items-center gap-2.5">
                <Target className="w-4 h-4 opacity-70" />
                <span>Goals completed</span>
              </span>
              <span className="font-semibold tabular-nums">{stats.goalsCompleted} × 2000</span>
            </div>

            <div className="border-t border-[#2d2330]/20 pt-2.5 mt-2.5 flex items-center justify-between pl-6 text-lg font-bold text-[#1c141e]">
              <span>Total</span>
              <span className="tabular-nums" data-testid="final-total-score">
                {breakdown.total.toLocaleString()}
              </span>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={handleShare}
          className="mt-4 inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-white/85 hover:bg-white text-[#231b26] text-sm font-semibold shadow-sm transition-colors cursor-pointer"
        >
          {copied ? <Check className="w-4 h-4 text-emerald-700" /> : <Share2 className="w-4 h-4" />}
          <span>{copied ? 'Score Copied' : 'Share'}</span>
        </button>
      </div>

      {/* Bottom Action Bar: Home (left), Coin Bank (center), Play Again (right) */}
      <div className="flex items-center justify-between w-full max-w-4xl mx-auto">
        <button
          type="button"
          onClick={onHome}
          className="inline-flex items-center gap-2 text-[#f2e8e2] hover:text-white px-4 py-2.5 rounded-lg hover:bg-white/10 transition-colors cursor-pointer font-display text-lg"
        >
          <Home className="w-5 h-5" />
          <span>Home</span>
        </button>

        <div className="inline-flex items-center gap-2 text-[#f7eee9] font-display text-xl tabular-nums">
          <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[#f7d86e] border-2 border-[#c99b2c]">
            <span className="w-2 h-2 rounded-full bg-[#fff7cc]" />
          </span>
          <span>{totalCoinBank.toLocaleString()}</span>
        </div>

        <button
          type="button"
          data-start="true"
          onClick={onPlayAgain}
          className="inline-flex items-center gap-2.5 px-5 py-2.5 rounded-lg bg-[#e8ddd8]/90 hover:bg-white text-[#1f1722] font-display text-lg font-medium shadow-md transition-colors cursor-pointer"
        >
          <span>Play Again</span>
          <RotateCw className="w-5 h-5" />
        </button>
      </div>
    </div>
  );
};

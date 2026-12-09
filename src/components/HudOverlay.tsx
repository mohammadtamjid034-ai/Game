import React from 'react';
import { Pause, Volume2, VolumeX } from 'lucide-react';
import { RunGoalProgress, TrickCallout } from '../game/types';

interface HudOverlayProps {
  distanceMeters: number;
  trickScore: number;
  coinsCollected: number;
  callouts: TrickCallout[];
  goals: RunGoalProgress[];
  showGoals: boolean;
  muted: boolean;
  boostActive: boolean;
  shieldActive: boolean;
  magnetActive: boolean;
  onPause: () => void;
  onToggleMute: () => void;
}

export const HudOverlay: React.FC<HudOverlayProps> = ({
  distanceMeters,
  trickScore,
  coinsCollected,
  callouts,
  goals,
  showGoals,
  muted,
  boostActive,
  shieldActive,
  magnetActive,
  onPause,
  onToggleMute,
}) => {
  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-5 sm:p-7">
      {/* Top Row: Coins (top-left) & Distance/Tricks (top-right) */}
      <div className="flex items-start justify-between w-full">
        {/* Top-left: Coin counter + active powerup cues */}
        <div className="flex flex-col gap-2">
          {coinsCollected > 0 && (
            <div className="flex items-center gap-2.5 text-[#1f1924] drop-shadow-[0_1px_2px_rgba(255,255,255,0.4)]">
              <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[#f7d86e] border-2 border-[#c99b2c] shadow-sm">
                <span className="w-2 h-2 rounded-full bg-[#fff7cc]" />
              </span>
              <span
                className="font-display text-2xl font-medium tabular-nums text-white"
                style={{ textShadow: '0 1px 4px rgba(0,0,0,0.45)' }}
              >
                {coinsCollected}
              </span>
            </div>
          )}

          {(boostActive || shieldActive || magnetActive) && (
            <div className="flex items-center gap-2 text-xs font-medium tracking-wide text-white/95" style={{ textShadow: '0 1px 4px rgba(0,0,0,0.55)' }}>
              {boostActive && <span>Speed Boost</span>}
              {boostActive && (shieldActive || magnetActive) && <span aria-hidden="true">·</span>}
              {shieldActive && <span>Lotus Aura</span>}
              {shieldActive && magnetActive && <span aria-hidden="true">·</span>}
              {magnetActive && <span>Coin Magnet</span>}
            </div>
          )}
        </div>

        {/* Top-right: Distance + Trick Score + Trick Callouts (exact match to 00:09, 00:30) */}
        <div className="flex flex-col items-end text-right">
          <div
            className="font-display text-4xl sm:text-5xl font-normal tracking-tight text-[#1e1824] tabular-nums leading-none"
            data-testid="hud-distance"
          >
            {distanceMeters}m
          </div>
          <div
            className="font-display text-xl sm:text-2xl font-normal text-[#2b2230] tabular-nums mt-0.5"
            data-testid="hud-trick-score"
          >
            {trickScore}
          </div>

          {/* Active trick callouts */}
          <div className="flex flex-col items-end gap-1 mt-2">
            {callouts.slice(-3).map((c) => (
              <div
                key={c.id}
                className="flex flex-col items-end text-[#201924] animate-float-slow"
              >
                <span className="text-sm font-medium border-b border-[#201924]/45 pb-0.5 leading-tight">
                  {c.label}
                </span>
                <span className="text-xs font-semibold tabular-nums mt-0.5">{c.points}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Right-center floating goals during start of run (matches video 00:04 - 00:06) */}
      <div
        className={`self-center sm:self-end sm:mr-10 transition-opacity duration-700 ${
          showGoals ? 'opacity-95' : 'opacity-0'
        }`}
      >
        <div className="flex flex-col items-center sm:items-end gap-1.5 text-[#221b26] font-display text-base sm:text-lg font-medium">
          {goals.map((g) => (
            <div key={g.goal.id} className={g.completed ? 'line-through opacity-60' : ''}>
              {g.goal.text}
            </div>
          ))}
        </div>
      </div>

      {/* Bottom Row: Minimalist Pause Icon (bottom-left, matching 00:04 - 00:32) */}
      <div className="flex items-end justify-between w-full">
        <button
          type="button"
          onClick={(e) => {
            e.currentTarget.blur();
            onPause();
          }}
          aria-label="Pause"
          tabIndex={-1}
          className="pointer-events-auto inline-flex items-center justify-center w-11 h-11 rounded-lg text-[#1e1722] hover:bg-white/20 transition-colors cursor-pointer"
        >
          <Pause className="w-7 h-7 fill-current" />
        </button>
      </div>
    </div>
  );
};

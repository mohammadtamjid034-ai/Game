import React from 'react';
import { X, Volume2, VolumeX, Check, Lock } from 'lucide-react';
import { GOAL_POOL, RIDERS, WORKSHOP_UPGRADES } from '../game/constants';
import { SaveData, UpgradeLevels } from '../game/types';

interface PauseModalProps {
  muted: boolean;
  onResume: () => void;
  onRestart: () => void;
  onHome: () => void;
  onToggleMute: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  muted,
  onResume,
  onRestart,
  onHome,
  onToggleMute,
}) => {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#1e1724]/78 px-6">
      <div className="w-full max-w-xs rounded-xl bg-[#f3eae5] text-[#221924] p-6 shadow-2xl">
        <h2 className="font-display text-2xl font-semibold text-center mb-5">Paused</h2>

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="w-full py-2.5 px-4 rounded-lg bg-[#3b2935] hover:bg-[#4e3847] text-white font-display font-medium transition-colors cursor-pointer"
          >
            Resume
          </button>
          <button
            type="button"
            onClick={onRestart}
            className="w-full py-2.5 px-4 rounded-lg bg-[#e0d2cc] hover:bg-[#d5c3bc] text-[#221924] font-display font-medium transition-colors cursor-pointer"
          >
            Restart Run
          </button>
          <button
            type="button"
            onClick={onToggleMute}
            className="w-full py-2.5 px-4 rounded-lg bg-[#e0d2cc] hover:bg-[#d5c3bc] text-[#221924] font-display font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            <span>{muted ? 'Sound: Off' : 'Sound: On'}</span>
          </button>
          <button
            type="button"
            onClick={onHome}
            className="w-full py-2.5 px-4 rounded-lg border border-[#221924]/20 hover:bg-[#e8dcd6] text-[#221924] font-display font-medium transition-colors cursor-pointer"
          >
            Return to Title
          </button>
        </div>
      </div>
    </div>
  );
};

interface WorkshopModalProps {
  save: SaveData;
  onBuyUpgrade: (key: keyof UpgradeLevels, cost: number) => void;
  onClose: () => void;
}

export const WorkshopModal: React.FC<WorkshopModalProps> = ({
  save,
  onBuyUpgrade,
  onClose,
}) => {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#1e1724]/80 px-4 py-6">
      <div className="w-full max-w-lg rounded-xl bg-[#f3eae5] text-[#221924] p-6 shadow-2xl max-h-[88vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="font-display text-2xl font-semibold">Izel&apos;s Workshop</h2>
            <p className="text-xs text-[#5b4b57]">Upgrade gear using collected desert coins</p>
          </div>
          <div className="flex items-center gap-4">
            <span className="inline-flex items-center gap-1.5 font-display font-semibold tabular-nums text-base">
              <span className="w-3.5 h-3.5 rounded-full bg-[#f2cb57] border border-[#b5891f]" />
              {save.coins.toLocaleString()}
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Workshop"
              className="p-1.5 rounded-lg hover:bg-black/10 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="divide-y divide-[#221924]/12">
          {WORKSHOP_UPGRADES.map((u) => {
            const level = save.upgrades[u.key];
            const isMax = level >= u.maxLevel;
            const cost = u.baseCost + level * u.costStep;
            const canAfford = save.coins >= cost && !isMax;

            return (
              <div key={u.key} className="py-3.5 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="font-display font-semibold text-base">{u.name}</div>
                  <div className="text-xs text-[#5a4a56] mt-0.5">{u.description}</div>
                  <div className="flex items-center gap-1.5 mt-2">
                    {Array.from({ length: u.maxLevel }).map((_, idx) => (
                      <span
                        key={idx}
                        className={`h-1.5 w-6 rounded-full ${
                          idx < level ? 'bg-[#c95d47]' : 'bg-[#221924]/15'
                        }`}
                      />
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={!canAfford}
                  onClick={() => onBuyUpgrade(u.key, cost)}
                  className={`px-4 py-2 rounded-lg font-display text-sm font-semibold tabular-nums shrink-0 transition-colors ${
                    isMax
                      ? 'bg-[#d9cec8] text-[#6d5c68] cursor-default'
                      : canAfford
                      ? 'bg-[#3b2935] hover:bg-[#503948] text-white cursor-pointer'
                      : 'bg-[#e2d6d0] text-[#8a7a85] cursor-not-allowed'
                  }`}
                >
                  {isMax ? 'Maxed' : `${cost} Coins`}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

interface PlayersModalProps {
  save: SaveData;
  onSelectOrUnlock: (riderId: string, cost: number) => void;
  onClose: () => void;
}

export const PlayersModal: React.FC<PlayersModalProps> = ({
  save,
  onSelectOrUnlock,
  onClose,
}) => {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#1e1724]/80 px-4 py-6">
      <div className="w-full max-w-xl rounded-xl bg-[#f3eae5] text-[#221924] p-6 shadow-2xl max-h-[88vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="font-display text-2xl font-semibold">Sandboarders</h2>
            <p className="text-xs text-[#5b4b57]">Each traveler brings distinct balance, speed, and flip agility</p>
          </div>
          <div className="flex items-center gap-4">
            <span className="inline-flex items-center gap-1.5 font-display font-semibold tabular-nums text-base">
              <span className="w-3.5 h-3.5 rounded-full bg-[#f2cb57] border border-[#b5891f]" />
              {save.coins.toLocaleString()}
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Players"
              className="p-1.5 rounded-lg hover:bg-black/10 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="space-y-3">
          {RIDERS.map((r) => {
            const unlocked = save.unlockedRiders.includes(r.id);
            const selected = save.selectedRiderId === r.id;
            const canBuy = !unlocked && save.coins >= r.unlockCost;

            return (
              <div
                key={r.id}
                className={`p-3.5 rounded-xl border transition-colors flex items-center justify-between gap-4 ${
                  selected
                    ? 'border-[#b84a3c] bg-[#ebe0da]'
                    : 'border-[#221924]/12 bg-white/40'
                }`}
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div
                    className="w-12 h-12 rounded-full flex items-center justify-center shrink-0"
                    style={{ backgroundColor: r.hoodColor }}
                  >
                    <span
                      className="w-6 h-2 rounded-full"
                      style={{ backgroundColor: r.scarfColor }}
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="font-display font-semibold text-base">
                      {r.name}{' '}
                      <span className="text-xs font-normal text-[#63515f]">· {r.title}</span>
                    </div>
                    <p className="text-xs text-[#554450] mt-0.5">{r.description}</p>
                  </div>
                </div>

                {unlocked ? (
                  <button
                    type="button"
                    onClick={() => onSelectOrUnlock(r.id, 0)}
                    className={`px-4 py-2 rounded-lg font-display text-sm font-semibold shrink-0 inline-flex items-center gap-1.5 cursor-pointer ${
                      selected
                        ? 'bg-[#b84a3c] text-white'
                        : 'bg-[#3b2935] hover:bg-[#4e3847] text-white'
                    }`}
                  >
                    {selected && <Check className="w-4 h-4" />}
                    <span>{selected ? 'Selected' : 'Select'}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={!canBuy}
                    onClick={() => onSelectOrUnlock(r.id, r.unlockCost)}
                    className={`px-4 py-2 rounded-lg font-display text-sm font-semibold tabular-nums shrink-0 inline-flex items-center gap-1.5 ${
                      canBuy
                        ? 'bg-[#3b2935] hover:bg-[#4e3847] text-white cursor-pointer'
                        : 'bg-[#dfd3cd] text-[#84737e] cursor-not-allowed'
                    }`}
                  >
                    <Lock className="w-3.5 h-3.5" />
                    <span>{r.unlockCost}</span>
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

interface MenuModalProps {
  save: SaveData;
  onToggleMute: () => void;
  onClose: () => void;
}

export const MenuModal: React.FC<MenuModalProps> = ({ save, onToggleMute, onClose }) => {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#1e1724]/80 px-4 py-6">
      <div className="w-full max-w-md rounded-xl bg-[#f3eae5] text-[#221924] p-6 shadow-2xl max-h-[88vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-display text-2xl font-semibold">Odyssey Journal</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Menu"
            className="p-1.5 rounded-lg hover:bg-black/10 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-3 gap-3 text-center py-3 border-y border-[#221924]/12 mb-4">
          <div>
            <div className="text-xs text-[#645360]">Best Distance</div>
            <div className="font-display text-lg font-bold tabular-nums">{save.bestDistance}m</div>
          </div>
          <div>
            <div className="text-xs text-[#645360]">High Score</div>
            <div className="font-display text-lg font-bold tabular-nums">
              {save.bestScore.toLocaleString()}
            </div>
          </div>
          <div>
            <div className="text-xs text-[#645360]">Total Runs</div>
            <div className="font-display text-lg font-bold tabular-nums">{save.totalRuns}</div>
          </div>
        </div>

        <div className="mb-4">
          <div className="font-display font-semibold text-sm mb-2">Audio & Controls</div>
          <button
            type="button"
            onClick={onToggleMute}
            className="w-full py-2.5 px-4 rounded-lg bg-[#e2d6d0] hover:bg-[#d6c6bf] text-[#221924] font-display text-sm font-medium inline-flex items-center justify-between cursor-pointer"
          >
            <span>Ambient Sound & Effects</span>
            <span className="inline-flex items-center gap-1.5 font-semibold">
              {save.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              {save.muted ? 'Muted' : 'Enabled'}
            </span>
          </button>
          <p className="text-xs text-[#5d4c58] mt-2 leading-relaxed">
            Tap, click, or press Space / Up Arrow to jump. Hold while airborne to perform a backflip
            and ignite a protective speed boost upon landing cleanly.
          </p>
        </div>

        <div>
          <div className="font-display font-semibold text-sm mb-2">
            Goals Completed ({save.completedGoalIds.length}/{GOAL_POOL.length})
          </div>
          <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1 text-xs">
            {GOAL_POOL.map((g) => {
              const done = save.completedGoalIds.includes(g.id);
              return (
                <div key={g.id} className="flex items-center justify-between py-1 border-b border-[#221924]/8">
                  <span className={done ? 'line-through opacity-60' : ''}>{g.text}</span>
                  <span className="font-semibold text-[#5b4b57]">{done ? 'Done' : 'Active'}</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};

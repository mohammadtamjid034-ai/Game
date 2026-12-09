import { GOAL_POOL, RIDERS } from './constants';
import { GoalDefinition, RunGoalProgress, SaveData } from './types';

const STORAGE_KEY = 'altos_odyssey_save_v1';

export function getDefaultSaveData(): SaveData {
  return {
    coins: 120,
    bestDistance: 0,
    bestScore: 0,
    totalRuns: 0,
    unlockedRiders: ['alto'],
    selectedRiderId: 'alto',
    upgrades: {
      magnetTimer: 0,
      lotusTimer: 0,
      boostPower: 0,
      coinMagnetism: 0,
    },
    completedGoalIds: [],
    muted: false,
  };
}

export function loadSaveData(): SaveData {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return getDefaultSaveData();
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    const defaults = getDefaultSaveData();
    return {
      coins: typeof parsed.coins === 'number' ? parsed.coins : defaults.coins,
      bestDistance: typeof parsed.bestDistance === 'number' ? parsed.bestDistance : 0,
      bestScore: typeof parsed.bestScore === 'number' ? parsed.bestScore : 0,
      totalRuns: typeof parsed.totalRuns === 'number' ? parsed.totalRuns : 0,
      unlockedRiders: Array.isArray(parsed.unlockedRiders) && parsed.unlockedRiders.length > 0
        ? parsed.unlockedRiders
        : defaults.unlockedRiders,
      selectedRiderId:
        typeof parsed.selectedRiderId === 'string' && RIDERS.some((r) => r.id === parsed.selectedRiderId)
          ? parsed.selectedRiderId
          : defaults.selectedRiderId,
      upgrades: {
        magnetTimer: parsed.upgrades?.magnetTimer ?? 0,
        lotusTimer: parsed.upgrades?.lotusTimer ?? 0,
        boostPower: parsed.upgrades?.boostPower ?? 0,
        coinMagnetism: parsed.upgrades?.coinMagnetism ?? 0,
      },
      completedGoalIds: Array.isArray(parsed.completedGoalIds) ? parsed.completedGoalIds : [],
      muted: Boolean(parsed.muted),
    };
  } catch {
    return getDefaultSaveData();
  }
}

export function persistSaveData(data: SaveData): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function selectActiveGoals(completedGoalIds: string[]): RunGoalProgress[] {
  const remaining = GOAL_POOL.filter((g) => !completedGoalIds.includes(g.id));
  const chosen: GoalDefinition[] = [];
  for (const g of remaining) {
    if (chosen.length < 3) chosen.push(g);
  }
  for (const g of GOAL_POOL) {
    if (chosen.length < 3 && !chosen.some((c) => c.id === g.id)) {
      chosen.push(g);
    }
  }
  return chosen.map((goal) => ({
    goal,
    current: 0,
    completed: false,
  }));
}

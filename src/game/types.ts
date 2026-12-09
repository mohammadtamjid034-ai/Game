export type GamePhase = 'title' | 'intro' | 'playing' | 'paused' | 'crashed' | 'gameover';

export type ModalView = 'none' | 'workshop' | 'players' | 'menu';

export type BiomeId = 'dunes' | 'canyons' | 'temples';

export interface RiderProfile {
  id: string;
  name: string;
  title: string;
  scarfColor: string;
  scarfAccent: string;
  cloakColor: string;
  hoodColor: string;
  unlockCost: number;
  flipSpeedMult: number;
  speedMult: number;
  jumpMult: number;
  magnetRangeBonus: number;
  description: string;
}

export interface UpgradeLevels {
  magnetTimer: number;    // 0..5
  lotusTimer: number;     // 0..5
  boostPower: number;     // 0..5
  coinMagnetism: number;  // 0..5
}

export interface GoalDefinition {
  id: string;
  text: string;
  type: 'distance' | 'coins' | 'backflips' | 'chasms' | 'rocks' | 'grind' | 'birds';
  target: number;
}

export interface RunGoalProgress {
  goal: GoalDefinition;
  current: number;
  completed: boolean;
}

export interface SaveData {
  coins: number;
  bestDistance: number;
  bestScore: number;
  totalRuns: number;
  unlockedRiders: string[];
  selectedRiderId: string;
  upgrades: UpgradeLevels;
  completedGoalIds: string[];
  muted: boolean;
}

export interface TerrainPoint {
  x: number;
  y: number;
  isChasm?: boolean;
}

export type PropKind =
  | 'rock'
  | 'coin'
  | 'magnet'
  | 'lotus'
  | 'cactus'
  | 'agave'
  | 'tree'
  | 'ruin_grind'
  | 'bird'
  | 'bird_paradise'
  | 'signpost';

export interface WorldProp {
  id: number;
  kind: PropKind;
  x: number;
  y: number;
  endX?: number;
  endY?: number;
  width: number;
  height: number;
  collected?: boolean;
  smashed?: boolean;
  scared?: boolean;
  vx?: number;
  vy?: number;
  wingPhase?: number;
  variant?: number;
}

export interface ChasmSpan {
  startX: number;
  endX: number;
  cleared: boolean;
}

export interface TrickCallout {
  id: number;
  label: string;
  points: number;
  createdAt: number;
}

export interface RunStats {
  distanceMeters: number;
  trickScore: number;
  bestCombo: number;
  coinsCollected: number;
  chasmsJumped: number;
  biomesDiscovered: number;
  goalsCompleted: number;
  rocksSmashed: number;
  backflipsLanded: number;
  grindMeters: number;
  birdsScared: number;
  totalScore: number;
}

export interface ScoreBreakdown {
  distancePoints: number;
  trickScore: number;
  coinPoints: number;
  chasmPoints: number;
  biomePoints: number;
  goalPoints: number;
  total: number;
}

export interface RiderState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;          // board/body tilt in radians
  angularVel: number;
  airRotation: number;    // accumulated backflip radians while airborne
  flipCountInJump: number;
  grounded: boolean;
  grinding: boolean;
  coyoteTimer: number;
  jumpBufferTimer: number;
  holdingInput: boolean;
  boostTimer: number;
  shieldTimer: number;    // lotus flower or post-backflip protective aura
  magnetTimer: number;
  squashX: number;
  squashY: number;
  crashed: boolean;
  crashTimer: number;
  introDropProgress: number;
  comboPoints: number;
  comboCount: number;
  comboTimer: number;
  lastGrindId: number;
}

export interface BalloonState {
  x: number;
  y: number;
  scale: number;
  speed: number;
  bobPhase: number;
  depth: number;
}

export interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  life: number;
  maxLife: number;
  color: string;
  gravity: number;
  kind: 'sand' | 'spark' | 'shard' | 'ring' | 'feather';
}

export interface ScarfNode {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

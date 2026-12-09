import { GoalDefinition, RiderProfile, UpgradeLevels } from './types';

export const PIXELS_PER_METER = 18;
export const BIOME_LENGTH_METERS = 650;
export const SAFE_START_WORLD_X = 1150; // Guarantee opening seconds are obstacle-free
export const GRAVITY = 1350;
export const JUMP_IMPULSE = 570;
export const MIN_CRUISE_SPEED = 320;
export const MAX_CRUISE_SPEED = 760;
export const BOOST_SPEED_BONUS = 210;
export const BACKFLIP_TORQUE = 7.4; // rad/s when holding jump in midair

export const RIDERS: RiderProfile[] = [
  {
    id: 'alto',
    name: 'Alto',
    title: 'Nomad of the Dunes',
    scarfColor: '#d9483b',
    scarfAccent: '#f28b66',
    cloakColor: '#4c3238',
    hoodColor: '#a6342b',
    unlockCost: 0,
    flipSpeedMult: 1.0,
    speedMult: 1.0,
    jumpMult: 1.0,
    magnetRangeBonus: 0,
    description: 'Balanced and steady across rolling dunes and canyon spires.',
  },
  {
    id: 'maya',
    name: 'Maya',
    title: 'Acrobat of the Ruins',
    scarfColor: '#e8a838',
    scarfAccent: '#fce181',
    cloakColor: '#2d3a4b',
    hoodColor: '#c97b24',
    unlockCost: 150,
    flipSpeedMult: 1.32,
    speedMult: 0.96,
    jumpMult: 1.02,
    magnetRangeBonus: 15,
    description: 'Spins effortlessly through the air, chaining backflips with ease.',
  },
  {
    id: 'paz',
    name: 'Paz',
    title: 'Guardian of Stone',
    scarfColor: '#4b9b8e',
    scarfAccent: '#9fe0d2',
    cloakColor: '#2a3338',
    hoodColor: '#36756b',
    unlockCost: 300,
    flipSpeedMult: 0.92,
    speedMult: 1.12,
    jumpMult: 1.04,
    magnetRangeBonus: 20,
    description: 'Builds deep downhill momentum and crashes cleanly through boulders.',
  },
  {
    id: 'izel',
    name: 'Izel',
    title: 'Seeker of Horizons',
    scarfColor: '#9b59b6',
    scarfAccent: '#e0b0ff',
    cloakColor: '#261e36',
    hoodColor: '#783f91',
    unlockCost: 500,
    flipSpeedMult: 1.14,
    speedMult: 1.08,
    jumpMult: 1.10,
    magnetRangeBonus: 45,
    description: 'Soars higher off crests and draws distant coins cleanly into orbit.',
  },
  {
    id: 'sumara',
    name: 'Sumara',
    title: 'Spirit of the Odyssey',
    scarfColor: '#f4ece1',
    scarfAccent: '#ffd485',
    cloakColor: '#3b2b3d',
    hoodColor: '#d9c8b4',
    unlockCost: 850,
    flipSpeedMult: 1.25,
    speedMult: 1.14,
    jumpMult: 1.12,
    magnetRangeBonus: 65,
    description: 'Master of wind and sand with unmatched speed, lift, and grace.',
  },
];

export interface UpgradeInfo {
  key: keyof UpgradeLevels;
  name: string;
  description: string;
  baseCost: number;
  costStep: number;
  maxLevel: number;
}

export const WORKSHOP_UPGRADES: UpgradeInfo[] = [
  {
    key: 'magnetTimer',
    name: 'Coin Magnet',
    description: 'Extends active coin magnet pickup duration.',
    baseCost: 80,
    costStep: 70,
    maxLevel: 5,
  },
  {
    key: 'lotusTimer',
    name: 'Lotus Shield',
    description: 'Extends protective aura from Lotus Flowers & flips.',
    baseCost: 100,
    costStep: 85,
    maxLevel: 5,
  },
  {
    key: 'boostPower',
    name: 'Sandboard Wax',
    description: 'Increases boost duration and top carving speed.',
    baseCost: 90,
    costStep: 80,
    maxLevel: 5,
  },
  {
    key: 'coinMagnetism',
    name: 'Compass Pull',
    description: 'Passively widens coin attraction radius.',
    baseCost: 75,
    costStep: 65,
    maxLevel: 5,
  },
];

export const GOAL_POOL: GoalDefinition[] = [
  { id: 'dist_300', text: 'Travel 300m in one run', type: 'distance', target: 300 },
  { id: 'flip_1', text: 'Land a Backflip', type: 'backflips', target: 1 },
  { id: 'coins_15', text: 'Collect 15 coins in one run', type: 'coins', target: 15 },
  { id: 'birds_5', text: 'Startle 5 desert birds', type: 'birds', target: 5 },
  { id: 'chasm_1', text: 'Jump across a canyon chasm', type: 'chasms', target: 1 },
  { id: 'grind_30', text: 'Grind across ancient ruins', type: 'grind', target: 25 },
  { id: 'rocks_2', text: 'Smash 2 rocks while boosting', type: 'rocks', target: 2 },
  { id: 'dist_800', text: 'Travel 800m in one run', type: 'distance', target: 800 },
  { id: 'flip_4', text: 'Land 4 Backflips in one run', type: 'backflips', target: 4 },
  { id: 'coins_35', text: 'Collect 35 coins in one run', type: 'coins', target: 35 },
  { id: 'dist_1500', text: 'Travel 1,500m in one run', type: 'distance', target: 1500 },
  { id: 'chasm_3', text: 'Jump 3 canyon chasms in one run', type: 'chasms', target: 3 },
];

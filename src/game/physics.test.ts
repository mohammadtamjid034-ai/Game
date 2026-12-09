import test from 'node:test';
import assert from 'node:assert/strict';
import { RIDERS, SAFE_START_WORLD_X } from './constants';
import { getAtmosphere, lerpColor } from './palette';
import {
  calculateScoreBreakdown,
  createInitialRiderState,
  createInitialRunStats,
  stepRiderPhysics,
} from './physics';
import { createTerrainGenerator, sampleTerrain } from './terrain';
import { UpgradeLevels } from './types';

const DEFAULT_UPGRADES: UpgradeLevels = {
  magnetTimer: 0,
  lotusTimer: 0,
  boostPower: 0,
  coinMagnetism: 0,
};

test('color interpolation produces valid rgb strings across cycle phases', () => {
  assert.equal(lerpColor('#000000', '#ffffff', 0.5), 'rgb(128, 128, 128)');
  const twilight = getAtmosphere(0);
  const midnight = getAtmosphere(0.2);
  assert.ok(twilight.skyTop.startsWith('rgb('));
  assert.ok(midnight.starAlpha > twilight.starAlpha);
});

test('terrain generator keeps opening runway free of fatal rocks and chasms', () => {
  const gen = createTerrainGenerator(12345);
  const earlyRocks = gen.props.filter((p) => p.kind === 'rock' && p.x < SAFE_START_WORLD_X);
  const earlyChasms = gen.chasms.filter((c) => c.startX < SAFE_START_WORLD_X);
  assert.equal(earlyRocks.length, 0);
  assert.equal(earlyChasms.length, 0);

  // Survival without input for 2.5 seconds
  const rider = createInitialRiderState(gen.points);
  const stats = createInitialRunStats([]);
  for (let i = 0; i < 150; i++) {
    stepRiderPhysics(
      rider,
      stats,
      gen.points,
      gen.props,
      gen.chasms,
      [],
      RIDERS[0],
      DEFAULT_UPGRADES,
      1 / 60,
      false
    );
  }
  assert.equal(rider.crashed, false);
  assert.ok(stats.distanceMeters > 20);
});

test('sampleTerrain returns smooth continuous height and slope', () => {
  const gen = createTerrainGenerator(999);
  const s1 = sampleTerrain(gen.points, 200);
  const s2 = sampleTerrain(gen.points, 204);
  assert.ok(Math.abs(s2.y - s1.y) < 12);
  assert.equal(s1.isChasm, false);
});

test('backflip completion awards trick points, boost aura, and smashes rocks cleanly', () => {
  const gen = createTerrainGenerator(555);
  const rider = createInitialRiderState(gen.points);
  const stats = createInitialRunStats([]);

  // Jump into the air
  stepRiderPhysics(
    rider,
    stats,
    gen.points,
    gen.props,
    gen.chasms,
    [],
    RIDERS[0],
    DEFAULT_UPGRADES,
    1 / 60,
    true
  );
  assert.equal(rider.grounded, false);

  // Elevate rider high enough for a clean backflip while holding input
  rider.y -= 260;
  rider.vy = -120;
  rider.holdingInput = true;

  let landed = false;
  let flipsAwarded = 0;
  for (let i = 0; i < 140; i++) {
    if (rider.flipCountInJump >= 1) {
      rider.holdingInput = false;
    }
    const ev = stepRiderPhysics(
      rider,
      stats,
      gen.points,
      gen.props,
      gen.chasms,
      [],
      RIDERS[0],
      DEFAULT_UPGRADES,
      1 / 60,
      false
    );
    if (ev.backflipsCompleted > 0) {
      flipsAwarded += ev.backflipsCompleted;
    }
    if (ev.landed) {
      landed = true;
      break;
    }
  }

  assert.equal(landed, true);
  assert.ok(flipsAwarded >= 1);
  assert.ok(stats.trickScore >= 10);
  assert.ok(rider.boostTimer > 0);
  assert.ok(rider.shieldTimer > 0);

  // Place a rock directly ahead while shield/boost is active -> rock smashes instead of crashing
  const aheadX = rider.x + 18;
  const aheadGround = sampleTerrain(gen.points, aheadX);
  gen.props.push({
    id: 99999,
    kind: 'rock',
    x: aheadX,
    y: aheadGround.y,
    width: 44,
    height: 36,
  });

  let smashed = 0;
  for (let i = 0; i < 10; i++) {
    const ev = stepRiderPhysics(
      rider,
      stats,
      gen.points,
      gen.props,
      gen.chasms,
      [],
      RIDERS[0],
      DEFAULT_UPGRADES,
      1 / 60,
      false
    );
    smashed += ev.rocksSmashed;
  }
  assert.equal(rider.crashed, false);
  assert.equal(smashed, 1);
});

test('score breakdown matches itemized Alto Odyssey formula', () => {
  const breakdown = calculateScoreBreakdown({
    distanceMeters: 167,
    trickScore: 10,
    bestCombo: 10,
    coinsCollected: 5,
    chasmsJumped: 0,
    biomesDiscovered: 1,
    goalsCompleted: 0,
    rocksSmashed: 0,
    backflipsLanded: 1,
    grindMeters: 0,
    birdsScared: 0,
    totalScore: 0,
  });
  // 167*10 (1670) + 10 + 5*10 (50) + 0 + 1*2000 (2000) + 0 = 3730
  assert.equal(breakdown.distancePoints, 1670);
  assert.equal(breakdown.coinPoints, 50);
  assert.equal(breakdown.biomePoints, 2000);
  assert.equal(breakdown.total, 3730);
});

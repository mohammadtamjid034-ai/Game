import {
  BACKFLIP_TORQUE,
  BIOME_LENGTH_METERS,
  BOOST_SPEED_BONUS,
  GRAVITY,
  JUMP_IMPULSE,
  MAX_CRUISE_SPEED,
  MIN_CRUISE_SPEED,
  PIXELS_PER_METER,
} from './constants';
import { sampleTerrain } from './terrain';
import {
  ChasmSpan,
  RiderProfile,
  RiderState,
  RunGoalProgress,
  RunStats,
  ScoreBreakdown,
  TerrainPoint,
  UpgradeLevels,
  WorldProp,
} from './types';

export interface SimEvents {
  jumped?: boolean;
  landed?: boolean;
  backflipsCompleted: number;
  coinsPickedUp: number;
  rocksSmashed: number;
  chasmCleared?: boolean;
  grindTick?: boolean;
  powerupPicked?: 'magnet' | 'lotus';
  birdsScared: number;
  crashed?: boolean;
  trickCallouts: Array<{ label: string; points: number }>;
}

export function createInitialRiderState(points: TerrainPoint[]): RiderState {
  const startX = 120;
  const sample = sampleTerrain(points, startX);
  return {
    x: startX,
    y: sample.y - 2,
    vx: 360,
    vy: 0,
    angle: sample.angle,
    angularVel: 0,
    airRotation: 0,
    flipCountInJump: 0,
    grounded: true,
    grinding: false,
    coyoteTimer: 0,
    jumpBufferTimer: 0,
    holdingInput: false,
    boostTimer: 0,
    shieldTimer: 0,
    magnetTimer: 0,
    squashX: 1,
    squashY: 1,
    crashed: false,
    crashTimer: 0,
    introDropProgress: 0,
    comboPoints: 0,
    comboCount: 0,
    comboTimer: 0,
    lastGrindId: -1,
  };
}

export function createInitialRunStats(goals: RunGoalProgress[]): RunStats {
  return {
    distanceMeters: 0,
    trickScore: 0,
    bestCombo: 0,
    coinsCollected: 0,
    chasmsJumped: 0,
    biomesDiscovered: 1,
    goalsCompleted: goals.filter((g) => g.completed).length,
    rocksSmashed: 0,
    backflipsLanded: 0,
    grindMeters: 0,
    birdsScared: 0,
    totalScore: 0,
  };
}

export function calculateScoreBreakdown(stats: RunStats): ScoreBreakdown {
  const distancePoints = Math.round(stats.distanceMeters * 10);
  const trickScore = Math.round(stats.trickScore);
  const coinPoints = stats.coinsCollected * 10;
  const chasmPoints = stats.chasmsJumped * 1000;
  const biomePoints = stats.biomesDiscovered * 2000;
  const goalPoints = stats.goalsCompleted * 2000;
  const total = distancePoints + trickScore + coinPoints + chasmPoints + biomePoints + goalPoints;
  return {
    distancePoints,
    trickScore,
    coinPoints,
    chasmPoints,
    biomePoints,
    goalPoints,
    total,
  };
}

export function normalizeAngleDiff(a: number, b: number): number {
  let diff = a - b;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

export function updateGoalProgress(goals: RunGoalProgress[], stats: RunStats): number {
  let newlyCompleted = 0;
  for (const item of goals) {
    switch (item.goal.type) {
      case 'distance':
        item.current = stats.distanceMeters;
        break;
      case 'coins':
        item.current = stats.coinsCollected;
        break;
      case 'backflips':
        item.current = stats.backflipsLanded;
        break;
      case 'chasms':
        item.current = stats.chasmsJumped;
        break;
      case 'rocks':
        item.current = stats.rocksSmashed;
        break;
      case 'grind':
        item.current = Math.floor(stats.grindMeters);
        break;
      case 'birds':
        item.current = stats.birdsScared;
        break;
    }
    if (!item.completed && item.current >= item.goal.target) {
      item.completed = true;
      newlyCompleted++;
    }
  }
  return newlyCompleted;
}

export function stepRiderPhysics(
  rider: RiderState,
  stats: RunStats,
  points: TerrainPoint[],
  props: WorldProp[],
  chasms: ChasmSpan[],
  goals: RunGoalProgress[],
  profile: RiderProfile,
  upgrades: UpgradeLevels,
  dt: number,
  justPressedJump: boolean
): SimEvents {
  const events: SimEvents = {
    backflipsCompleted: 0,
    coinsPickedUp: 0,
    rocksSmashed: 0,
    birdsScared: 0,
    trickCallouts: [],
  };

  if (rider.crashed) {
    rider.crashTimer += dt;
    rider.vx *= Math.pow(0.08, dt);
    rider.vy += GRAVITY * 0.8 * dt;
    rider.x += rider.vx * dt;
    rider.y += rider.vy * dt;
    const ground = sampleTerrain(points, rider.x);
    if (!ground.isChasm && rider.y > ground.y) {
      rider.y = ground.y;
      rider.vy = 0;
    }
    return events;
  }

  // Timers
  if (rider.boostTimer > 0) rider.boostTimer = Math.max(0, rider.boostTimer - dt);
  if (rider.shieldTimer > 0) rider.shieldTimer = Math.max(0, rider.shieldTimer - dt);
  if (rider.magnetTimer > 0) rider.magnetTimer = Math.max(0, rider.magnetTimer - dt);
  if (rider.coyoteTimer > 0) rider.coyoteTimer = Math.max(0, rider.coyoteTimer - dt);
  if (rider.jumpBufferTimer > 0) rider.jumpBufferTimer = Math.max(0, rider.jumpBufferTimer - dt);

  if (justPressedJump) {
    rider.jumpBufferTimer = 0.12;
  }

  // Recover squash & stretch smoothly
  rider.squashX += (1 - rider.squashX) * Math.min(1, dt * 12);
  rider.squashY += (1 - rider.squashY) * Math.min(1, dt * 12);

  // Combo timeout
  if (rider.comboTimer > 0) {
    rider.comboTimer -= dt;
    if (rider.comboTimer <= 0 && rider.comboPoints > 0) {
      if (rider.comboPoints > stats.bestCombo) {
        stats.bestCombo = rider.comboPoints;
      }
      rider.comboPoints = 0;
      rider.comboCount = 0;
    }
  }

  const prevGrounded = rider.grounded;
  const sampleBefore = sampleTerrain(points, rider.x);

  // Jump trigger (with coyote time + jump buffering)
  if (rider.jumpBufferTimer > 0 && (rider.grounded || rider.grinding || rider.coyoteTimer > 0)) {
    const slopeLaunch = Math.min(0, Math.sin(sampleBefore.angle) * 60);
    rider.vy = -JUMP_IMPULSE * profile.jumpMult + slopeLaunch;
    rider.vx = Math.max(rider.vx, MIN_CRUISE_SPEED * profile.speedMult);
    rider.grounded = false;
    rider.grinding = false;
    rider.coyoteTimer = 0;
    rider.jumpBufferTimer = 0;
    rider.airRotation = 0;
    rider.flipCountInJump = 0;
    rider.squashX = 0.84;
    rider.squashY = 1.2;
    events.jumped = true;
  }

  // Horizontal speed dynamics
  const targetMaxSpeed =
    (MAX_CRUISE_SPEED + upgrades.boostPower * 18) * profile.speedMult +
    (rider.boostTimer > 0 ? BOOST_SPEED_BONUS : 0);
  const minSpeed = MIN_CRUISE_SPEED * profile.speedMult + (rider.boostTimer > 0 ? 120 : 0);

  if (rider.grounded || rider.grinding) {
    // Accelerate downhill, keep healthy cruise speed uphill
    const slopeAccel = Math.sin(sampleBefore.angle) * 440;
    rider.vx += (slopeAccel + 65) * dt;
  } else {
    // Gentle air drag toward cruise speed
    rider.vx += (minSpeed + 80 - rider.vx) * dt * 0.22;
  }
  rider.vx = Math.max(minSpeed, Math.min(targetMaxSpeed, rider.vx));

  // Integrate motion
  rider.x += rider.vx * dt;

  if (!rider.grounded && !rider.grinding) {
    rider.vy += GRAVITY * dt;
    rider.y += rider.vy * dt;

    // Backflip rotation while holding input in midair
    if (rider.holdingInput) {
      const rotDelta = -BACKFLIP_TORQUE * profile.flipSpeedMult * dt;
      rider.angle += rotDelta;
      rider.airRotation += Math.abs(rotDelta);

      const completedFlips = Math.floor((rider.airRotation + 0.45) / (Math.PI * 2));
      if (completedFlips > rider.flipCountInJump) {
        rider.flipCountInJump = completedFlips;
      }
    } else {
      // Gently level out toward terrain slope when not holding flip
      const targetAngle = sampleTerrain(points, rider.x).angle * 0.6;
      const diff = normalizeAngleDiff(targetAngle, rider.angle);
      rider.angle += diff * Math.min(1, dt * 4.5);
    }
  }

  const ground = sampleTerrain(points, rider.x);

  // Check grind rails if descending onto one
  let landedOnRail = false;
  if (!rider.grounded && rider.vy >= -40) {
    for (const prop of props) {
      if (
        prop.kind === 'ruin_grind' &&
        prop.endX !== undefined &&
        prop.endY !== undefined &&
        rider.x >= prop.x &&
        rider.x <= prop.endX
      ) {
        const frac = (rider.x - prop.x) / Math.max(1, prop.endX - prop.x);
        const railY = prop.y + (prop.endY - prop.y) * frac;
        if (Math.abs(rider.y - railY) < 22) {
          rider.y = railY;
          rider.vy = 0;
          rider.grinding = true;
          rider.grounded = false;
          rider.coyoteTimer = 0.1;
          rider.angle = Math.atan2(prop.endY - prop.y, prop.endX - prop.x);
          if (rider.lastGrindId !== prop.id) {
            rider.lastGrindId = prop.id;
            const pts = 25;
            stats.trickScore += pts;
            rider.comboPoints += pts;
            rider.comboCount += 1;
            rider.comboTimer = 3.0;
            events.trickCallouts.push({ label: 'Ruin Grind', points: pts });
          }
          stats.grindMeters += (rider.vx * dt) / PIXELS_PER_METER;
          events.grindTick = true;
          landedOnRail = true;
          break;
        }
      }
    }
  }

  if (rider.grinding && !landedOnRail) {
    // Slid off end of grind rail
    rider.grinding = false;
    rider.coyoteTimer = 0.11;
    rider.airRotation = 0;
    rider.flipCountInJump = 0;
  }

  // Ground collision & landing evaluation
  if (!rider.grinding) {
    if (ground.isChasm) {
      if (rider.grounded) {
        rider.grounded = false;
        rider.coyoteTimer = 0.1;
      }
      // Falling deep into a chasm causes a crash
      if (rider.y > ground.y - 60) {
        rider.crashed = true;
        events.crashed = true;
        return events;
      }
    } else if (rider.y >= ground.y) {
      if (!prevGrounded) {
        // Check landing angle against terrain slope
        const angleErr = Math.abs(normalizeAngleDiff(rider.angle, ground.angle));
        const upsideDown = angleErr > 1.72; // ~98 degrees off slope = bad headplant crash

        if (upsideDown && rider.shieldTimer <= 0) {
          rider.y = ground.y;
          rider.crashed = true;
          events.crashed = true;
          return events;
        }

        // Clean landing!
        const impactVy = rider.vy;
        rider.y = ground.y;
        rider.vy = 0;
        rider.grounded = true;
        rider.angle = ground.angle;
        if (impactVy > 110) {
          rider.squashX = 1.18;
          rider.squashY = 0.82;
          events.landed = true;
        }

        // Evaluate completed backflips
        if (rider.flipCountInJump > 0) {
          const flips = rider.flipCountInJump;
          const pts = flips === 1 ? 10 : flips === 2 ? 30 : flips * 25;
          stats.trickScore += pts;
          stats.backflipsLanded += flips;
          rider.comboPoints += pts;
          rider.comboCount += flips;
          rider.comboTimer = 3.5;
          if (rider.comboPoints > stats.bestCombo) {
            stats.bestCombo = rider.comboPoints;
          }

          // Grant speed boost & protective aura on backflip landing
          rider.boostTimer = Math.max(rider.boostTimer, 2.4 + upgrades.boostPower * 0.4);
          rider.shieldTimer = Math.max(rider.shieldTimer, 2.4 + upgrades.lotusTimer * 0.45);
          events.backflipsCompleted = flips;
          const label =
            flips === 1 ? 'Backflip' : flips === 2 ? 'Double Backflip' : `${flips}x Backflip`;
          events.trickCallouts.push({ label, points: pts });
        }

        rider.airRotation = 0;
        rider.flipCountInJump = 0;
      } else {
        // Smoothly follow terrain contour without micro-detaching
        const nextSample = sampleTerrain(points, rider.x + 18);
        const dropRate = (nextSample.y - ground.y) / 18;
        if (rider.vx > 520 && dropRate - sampleBefore.slope > 0.34) {
          rider.grounded = false;
          rider.coyoteTimer = 0.11;
          rider.y = ground.y - 3;
          rider.vy = Math.min(-40, sampleBefore.slope * rider.vx * 0.65);
        } else {
          rider.y = ground.y;
          rider.vy = 0;
          const angleDiff = normalizeAngleDiff(ground.angle, rider.angle);
          rider.angle += angleDiff * (1 - Math.exp(-22 * dt));
          rider.coyoteTimer = 0.1;
        }
      }
    } else if (prevGrounded) {
      // Follow gentle downward curves seamlessly without popping airborne
      const gap = ground.y - rider.y;
      if (gap < 22 && rider.vy >= -20) {
        rider.y = ground.y;
        const angleDiff = normalizeAngleDiff(ground.angle, rider.angle);
        rider.angle += angleDiff * (1 - Math.exp(-22 * dt));
      } else {
        rider.grounded = false;
        rider.coyoteTimer = 0.1;
      }
    }
  }

  // Distance & Biome tracking
  const distMeters = Math.max(0, Math.floor((rider.x - 120) / PIXELS_PER_METER));
  stats.distanceMeters = distMeters;
  stats.biomesDiscovered = Math.max(1, 1 + Math.floor(distMeters / BIOME_LENGTH_METERS));

  // Chasm jump detection
  for (const chasm of chasms) {
    if (!chasm.cleared && rider.x > chasm.endX + 12) {
      chasm.cleared = true;
      stats.chasmsJumped += 1;
      stats.trickScore += 50;
      rider.comboPoints += 50;
      rider.comboTimer = 3.5;
      events.chasmCleared = true;
      events.trickCallouts.push({ label: 'Chasm Jump', points: 50 });
    }
  }

  // Interact with props (Coins, Rocks, Powerups, Birds)
  const passiveMagnetRadius = 38 + profile.magnetRangeBonus + upgrades.coinMagnetism * 18;
  const activeMagnetRadius = rider.magnetTimer > 0 ? 210 : passiveMagnetRadius;

  for (const prop of props) {
    if (prop.collected || prop.smashed) continue;

    if (prop.kind === 'coin') {
      const dx = rider.x - prop.x;
      const dy = rider.y - 16 - prop.y;
      const dist = Math.hypot(dx, dy);

      if (dist < activeMagnetRadius) {
        const pull = Math.min(1, dt * (rider.magnetTimer > 0 ? 11 : 6.5));
        prop.x += dx * pull;
        prop.y += dy * pull;
      }
      if (dist < 28) {
        prop.collected = true;
        stats.coinsCollected += 1;
        events.coinsPickedUp += 1;
      }
    } else if (prop.kind === 'magnet' || prop.kind === 'lotus') {
      const dist = Math.hypot(rider.x - prop.x, rider.y - 16 - prop.y);
      if (dist < 38) {
        prop.collected = true;
        if (prop.kind === 'magnet') {
          rider.magnetTimer = 8.0 + upgrades.magnetTimer * 2.0;
          events.powerupPicked = 'magnet';
          events.trickCallouts.push({ label: 'Coin Magnet', points: 25 });
          stats.trickScore += 25;
        } else {
          rider.shieldTimer = Math.max(rider.shieldTimer, 8.0 + upgrades.lotusTimer * 2.0);
          events.powerupPicked = 'lotus';
          events.trickCallouts.push({ label: 'Lotus Shield', points: 25 });
          stats.trickScore += 25;
        }
      }
    } else if (prop.kind === 'rock') {
      const halfW = prop.width * 0.42;
      const dx = Math.abs(rider.x - prop.x);
      const dy = rider.y - (prop.y - prop.height * 0.65);
      if (dx < halfW && dy > -10 && rider.y <= prop.y + 14) {
        if (rider.boostTimer > 0 || rider.shieldTimer > 0) {
          prop.smashed = true;
          stats.rocksSmashed += 1;
          const pts = 20;
          stats.trickScore += pts;
          rider.comboPoints += pts;
          rider.comboTimer = 3.0;
          events.rocksSmashed += 1;
          events.trickCallouts.push({ label: 'Rock Smash', points: pts });
        } else {
          rider.crashed = true;
          events.crashed = true;
          return events;
        }
      }
    } else if (prop.kind === 'bird' || prop.kind === 'bird_paradise') {
      if (!prop.scared && Math.abs(rider.x - prop.x) < 170) {
        prop.scared = true;
        prop.vx = 180 + Math.random() * 90;
        prop.vy = -150 - Math.random() * 90;
        stats.birdsScared += 1;
        events.birdsScared += 1;
        if (prop.kind === 'bird_paradise') {
          const pts = 40;
          stats.trickScore += pts;
          events.trickCallouts.push({ label: 'Bird of Paradise', points: pts });
        }
      } else if (prop.scared) {
        prop.x += (prop.vx ?? 180) * dt;
        prop.y += (prop.vy ?? -140) * dt;
        prop.wingPhase = (prop.wingPhase ?? 0) + dt * 16;
      }
    }
  }

  // Update goals
  const goalsNow = updateGoalProgress(goals, stats);
  if (goalsNow > 0) {
    stats.goalsCompleted = goals.filter((g) => g.completed).length;
  }

  stats.totalScore = calculateScoreBreakdown(stats).total;

  return events;
}

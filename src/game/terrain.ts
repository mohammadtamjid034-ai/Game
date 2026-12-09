import { SAFE_START_WORLD_X } from './constants';
import { ChasmSpan, TerrainPoint, WorldProp } from './types';

export const TERRAIN_STEP_X = 64;

export interface TerrainSample {
  y: number;
  slope: number;
  angle: number;
  isChasm: boolean;
}

/**
 * Deterministic pseudo-random generator for reproducible chunks & tests.
 */
export function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

/**
 * Smooth continuous height sampling across terrain polyline with cosine/cubic feel.
 */
export function sampleTerrain(points: TerrainPoint[], worldX: number): TerrainSample {
  if (points.length === 0) {
    return { y: 400, slope: 0.18, angle: Math.atan(0.18), isChasm: false };
  }
  if (worldX <= points[0].x) {
    return { y: points[0].y, slope: 0.2, angle: Math.atan(0.2), isChasm: Boolean(points[0].isChasm) };
  }
  const last = points[points.length - 1];
  if (worldX >= last.x) {
    return { y: last.y, slope: 0.2, angle: Math.atan(0.2), isChasm: Boolean(last.isChasm) };
  }

  // Binary search since terrain points are uniformly spaced or strictly monotonic in x
  let lo = 0;
  let hi = points.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (points[mid].x <= worldX) {
      lo = mid;
    } else {
      hi = mid;
    }
  }

  const p0 = points[lo];
  const p1 = points[hi];
  const dx = Math.max(1, p1.x - p0.x);
  const t = (worldX - p0.x) / dx;

  // Catmull-Rom spline interpolation for silky-smooth sand dunes
  const pm1 = points[Math.max(0, lo - 1)];
  const p2 = points[Math.min(points.length - 1, hi + 1)];

  const t2 = t * t;
  const t3 = t2 * t;
  const y =
    0.5 *
    (2 * p0.y +
      (-pm1.y + p1.y) * t +
      (2 * pm1.y - 5 * p0.y + 4 * p1.y - p2.y) * t2 +
      (-pm1.y + 3 * p0.y - 3 * p1.y + p2.y) * t3);

  const dydt =
    0.5 *
    ((-pm1.y + p1.y) +
      2 * (2 * pm1.y - 5 * p0.y + 4 * p1.y - p2.y) * t +
      3 * (-pm1.y + 3 * p0.y - 3 * p1.y + p2.y) * t2);

  const slope = dydt / dx;
  const isChasm = Boolean(p0.isChasm && p1.isChasm);

  return {
    y,
    slope,
    angle: Math.atan(slope),
    isChasm,
  };
}

export interface TerrainGeneratorState {
  points: TerrainPoint[];
  props: WorldProp[];
  chasms: ChasmSpan[];
  nextPropId: number;
  lastX: number;
  lastY: number;
  rng: () => number;
  wavePhase: number;
}

export function createTerrainGenerator(seed = 2026): TerrainGeneratorState {
  const rng = createSeededRng(seed);
  const points: TerrainPoint[] = [];
  const props: WorldProp[] = [];
  const chasms: ChasmSpan[] = [];

  // Title hill & smooth gentle drop-in opening slope (matches video 00:00 - 00:06)
  // World Y increases downwards (so descending slope means increasing y with x)
  let x = -400;
  let y = 320;
  while (x <= 500) {
    // Gentle rounded crown at x=120 for the title screen foreground hill
    const crownOffset = Math.exp(-Math.pow((x - 100) / 240, 2)) * -42;
    const slopeBase = x > 140 ? (x - 140) * 0.21 : 0;
    points.push({ x, y: 340 + crownOffset + slopeBase });
    x += TERRAIN_STEP_X;
  }

  // Decorative foreground flora on title hill (left & right rocks/cacti/agave)
  props.push(
    { id: 1, kind: 'agave', x: -120, y: 315, width: 42, height: 34 },
    { id: 2, kind: 'cactus', x: 355, y: 375, width: 26, height: 74, variant: 0 },
    { id: 3, kind: 'agave', x: 430, y: 392, width: 44, height: 36 }
  );

  const state: TerrainGeneratorState = {
    points,
    props,
    chasms,
    nextPropId: 10,
    lastX: points[points.length - 1].x,
    lastY: points[points.length - 1].y,
    rng,
    wavePhase: 0.4,
  };

  extendTerrainUntil(state, 3600);
  return state;
}

export function extendTerrainUntil(state: TerrainGeneratorState, targetX: number): void {
  while (state.lastX < targetX) {
    const startX = state.lastX;
    const distanceRatio = Math.min(1, Math.max(0, startX / 22000));
    const canSpawnHazards = startX >= SAFE_START_WORLD_X;

    // Decide whether this segment is a rolling dune, a steep launch crest, or a canyon chasm
    const roll = state.rng();
    const chasmChance = canSpawnHazards ? 0.08 + distanceRatio * 0.07 : 0;

    if (roll < chasmChance && startX > 1900) {
      // Create a smooth launch lip, then chasm gap, then steep downhill landing ramp
      const lipSteps = 4;
      for (let i = 1; i <= lipSteps; i++) {
        state.lastX += TERRAIN_STEP_X;
        // Slight upward kick at lip for clean jump arc
        state.lastY += (i < lipSteps ? 10 : -8);
        state.points.push({ x: state.lastX, y: state.lastY, isChasm: false });
      }

      const chasmStart = state.lastX;
      const chasmWidthSteps = 3 + Math.floor(state.rng() * 2); // 192 - 256px wide
      const chasmDepth = 420;
      for (let i = 1; i <= chasmWidthSteps; i++) {
        state.lastX += TERRAIN_STEP_X;
        state.points.push({
          x: state.lastX,
          y: state.lastY + chasmDepth,
          isChasm: true,
        });
      }
      const chasmEnd = state.lastX;
      state.chasms.push({ startX: chasmStart, endX: chasmEnd, cleared: false });

      // Landing catch slope lower than takeoff lip so jumps feel generous & readable
      state.lastY += 86;
      for (let i = 1; i <= 5; i++) {
        state.lastX += TERRAIN_STEP_X;
        state.lastY += 24;
        state.points.push({ x: state.lastX, y: state.lastY, isChasm: false });
      }

      // Coin arc across the chasm
      const arcCount = 5;
      for (let c = 0; c < arcCount; c++) {
        const frac = (c + 0.5) / arcCount;
        const cx = chasmStart + (chasmEnd - chasmStart) * frac;
        const cy = state.lastY - 175 - Math.sin(frac * Math.PI) * 70;
        state.props.push({
          id: state.nextPropId++,
          kind: 'coin',
          x: cx,
          y: cy,
          width: 20,
          height: 20,
        });
      }
      continue;
    }

    // Standard organic dune wave chunk (8-14 points)
    const chunkSteps = 9 + Math.floor(state.rng() * 6);
    const amp = 45 + state.rng() * 85;
    const baseSlope = 0.24 + state.rng() * 0.14; // overall downhill drop so player gains joyful momentum
    const chunkStartX = state.lastX;

    for (let i = 1; i <= chunkSteps; i++) {
      state.lastX += TERRAIN_STEP_X;
      state.wavePhase += 0.34 + state.rng() * 0.12;
      const duneDelta = TERRAIN_STEP_X * baseSlope + Math.sin(state.wavePhase) * (amp * 0.22);
      state.lastY += duneDelta;
      state.points.push({
        x: state.lastX,
        y: state.lastY,
        isChasm: false,
      });
    }

    const chunkEndX = state.lastX;
    const midX = (chunkStartX + chunkEndX) * 0.5;
    const midSample = sampleTerrain(state.points, midX);

    // Spawn decorative desert flora (cacti, agaves, canyon trees)
    if (state.rng() < 0.72) {
      const fx = chunkStartX + 120 + state.rng() * (chunkEndX - chunkStartX - 240);
      if (fx > 560) {
        const fs = sampleTerrain(state.points, fx);
        const floraRoll = state.rng();
        const kind = floraRoll < 0.45 ? 'agave' : floraRoll < 0.8 ? 'cactus' : 'tree';
        state.props.push({
          id: state.nextPropId++,
          kind,
          x: fx,
          y: fs.y,
          width: kind === 'tree' ? 46 : kind === 'cactus' ? 28 : 40,
          height: kind === 'tree' ? 86 : kind === 'cactus' ? 76 : 32,
          variant: Math.floor(state.rng() * 3),
        });
      }
    }

    // Spawn elevated grindable temple ruin / canyon vine rail
    let spawnedRuinStart = -1;
    let spawnedRuinEnd = -1;
    if (canSpawnHazards && state.rng() < 0.24) {
      const rx1 = chunkStartX + 120;
      const rx2 = Math.min(chunkEndX - 80, rx1 + 260 + state.rng() * 140);
      if (rx2 - rx1 > 170) {
        const s1 = sampleTerrain(state.points, rx1);
        const s2 = sampleTerrain(state.points, rx2);
        const ry1 = s1.y - 108;
        const ry2 = s2.y - 104;
        spawnedRuinStart = rx1 - 40;
        spawnedRuinEnd = rx2 + 40;
        state.props.push({
          id: state.nextPropId++,
          kind: 'ruin_grind',
          x: rx1,
          y: ry1,
          endX: rx2,
          endY: ry2,
          width: rx2 - rx1,
          height: 14,
        });
        // Put coins gracefully along the top of the grind rail
        for (let gx = rx1 + 40; gx < rx2 - 24; gx += 46) {
          const frac = (gx - rx1) / (rx2 - rx1);
          state.props.push({
            id: state.nextPropId++,
            kind: 'coin',
            x: gx,
            y: ry1 + (ry2 - ry1) * frac - 22,
            width: 20,
            height: 20,
          });
        }
      }
    }

    // Spawn coin lines hugging the dune contour (keep serene title hill coin-free for x < 620 and avoid ruin overlap)
    if (chunkStartX > 520 && state.rng() < 0.65 && spawnedRuinStart < 0) {
      const coinCount = 4 + Math.floor(state.rng() * 4);
      const coinStart = Math.max(620, chunkStartX + 90);
      const floating = state.rng() < 0.32;
      for (let c = 0; c < coinCount; c++) {
        const cx = coinStart + c * 42;
        if (cx < chunkEndX - 60) {
          const cs = sampleTerrain(state.points, cx);
          state.props.push({
            id: state.nextPropId++,
            kind: 'coin',
            x: cx,
            y: cs.y - (floating ? 95 + Math.sin((c / coinCount) * Math.PI) * 38 : 24),
            width: 20,
            height: 20,
          });
        }
      }
    }

    // Spawn desert birds sitting on dunes that scatter on approach
    if (state.rng() < 0.38) {
      const birdCount = 2 + Math.floor(state.rng() * 3);
      const bx = midX + (state.rng() - 0.5) * 140;
      const allowParadise = canSpawnHazards && state.rng() < 0.12;
      for (let b = 0; b < birdCount; b++) {
        const bs = sampleTerrain(state.points, bx + b * 24);
        state.props.push({
          id: state.nextPropId++,
          kind: allowParadise && b === 0 ? 'bird_paradise' : 'bird',
          x: bx + b * 24,
          y: bs.y - 6,
          width: 18,
          height: 14,
          wingPhase: state.rng() * Math.PI * 2,
        });
      }
    }

    // Spawn powerups (Magnet or Lotus Shield)
    if (canSpawnHazards && state.rng() < 0.13) {
      const px = midX + 60;
      const ps = sampleTerrain(state.points, px);
      state.props.push({
        id: state.nextPropId++,
        kind: state.rng() < 0.5 ? 'magnet' : 'lotus',
        x: px,
        y: ps.y - 42,
        width: 26,
        height: 26,
      });
    }

    // Spawn rocks (avoiding the safe opening zone)
    if (canSpawnHazards && state.rng() < 0.34 + distanceRatio * 0.22) {
      const rockX = chunkStartX + 180 + state.rng() * Math.max(40, chunkEndX - chunkStartX - 300);
      const rockSample = sampleTerrain(state.points, rockX);
      // Only spawn rocks on gentle-to-moderate slopes so landing feels fair
      if (Math.abs(rockSample.slope) < 0.65) {
        const w = 38 + state.rng() * 24;
        const h = 30 + state.rng() * 18;
        state.props.push({
          id: state.nextPropId++,
          kind: 'rock',
          x: rockX,
          y: rockSample.y,
          width: w,
          height: h,
          variant: Math.floor(state.rng() * 3),
        });
      }
    }
  }
}

export function pruneOldTerrain(state: TerrainGeneratorState, minWorldX: number): void {
  while (state.points.length > 20 && state.points[2].x < minWorldX) {
    state.points.shift();
  }
  state.props = state.props.filter((p) => (p.endX ?? p.x) >= minWorldX - 200);
  state.chasms = state.chasms.filter((c) => c.endX >= minWorldX - 200);
}

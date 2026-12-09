export interface AtmosphericPalette {
  skyTop: string;
  skyMid: string;
  skyHorizon: string;
  sunCore: string;
  sunGlow: string;
  farMountain: string;
  midMountain: string;
  nearMountain: string;
  mistColor: string;
  duneLit: string;
  duneShade: string;
  duneStripe: string;
  foregroundSilhouette: string;
  balloonColor: string;
  starAlpha: number;
  sunHeightRatio: number; // 0 = top, 1 = bottom
}

// Carefully color-matched to the Alto's Odyssey sunset/twilight video frames plus smooth day-night cycle
const KEYFRAME_PALETTES: AtmosphericPalette[] = [
  // 0: Iconic Twilight Rose & Violet Dusk (Exact match to reference video 00:00-00:33)
  {
    skyTop: '#364463',
    skyMid: '#7c6d85',
    skyHorizon: '#d9a49c',
    sunCore: '#fff9f5',
    sunGlow: '#f6c8be',
    farMountain: '#9f8ea3',
    midMountain: '#84748c',
    nearMountain: '#6c5c75',
    mistColor: '#cbb2b6',
    duneLit: '#d88e64',
    duneShade: '#be734c',
    duneStripe: '#cc8058',
    foregroundSilhouette: '#2c1d1c',
    balloonColor: '#45394b',
    starAlpha: 0.42,
    sunHeightRatio: 0.42,
  },
  // 1: Starry Midnight Indigo
  {
    skyTop: '#0d1528',
    skyMid: '#1f2d4d',
    skyHorizon: '#42527a',
    sunCore: '#eef4ff',
    sunGlow: '#8da6db',
    farMountain: '#2f3d61',
    midMountain: '#253152',
    nearMountain: '#1b243f',
    mistColor: '#4e5f8c',
    duneLit: '#3a4b73',
    duneShade: '#283557',
    duneStripe: '#314166',
    foregroundSilhouette: '#0b0e1a',
    balloonColor: '#192238',
    starAlpha: 0.95,
    sunHeightRatio: 0.28,
  },
  // 2: Golden Dawn
  {
    skyTop: '#4c5f82',
    skyMid: '#c4867e',
    skyHorizon: '#f4c694',
    sunCore: '#fffdf2',
    sunGlow: '#f9d49d',
    farMountain: '#b8908e',
    midMountain: '#9c7376',
    nearMountain: '#7d565e',
    mistColor: '#ebbba2',
    duneLit: '#e39e66',
    duneShade: '#c67d48',
    duneStripe: '#d48d56',
    foregroundSilhouette: '#2e1e1a',
    balloonColor: '#56414b',
    starAlpha: 0.15,
    sunHeightRatio: 0.56,
  },
  // 3: Radiant Canyon Noon
  {
    skyTop: '#3e77a3',
    skyMid: '#7cb1cc',
    skyHorizon: '#e5d4bd',
    sunCore: '#ffffff',
    sunGlow: '#f9ebcf',
    farMountain: '#9eb6c4',
    midMountain: '#849aab',
    nearMountain: '#6c7c8f',
    mistColor: '#ded6ca',
    duneLit: '#e5a972',
    duneShade: '#cb8854',
    duneStripe: '#d99862',
    foregroundSilhouette: '#36231a',
    balloonColor: '#4f5d6b',
    starAlpha: 0.0,
    sunHeightRatio: 0.24,
  },
  // 4: Deep Amber Sunset
  {
    skyTop: '#2e3152',
    skyMid: '#8c5368',
    skyHorizon: '#e68c6c',
    sunCore: '#fff3e8',
    sunGlow: '#f2a483',
    farMountain: '#9b6e7b',
    midMountain: '#7e5263',
    nearMountain: '#613c4f',
    mistColor: '#d99b8d',
    duneLit: '#cf7b52',
    duneShade: '#b05d3a',
    duneStripe: '#bf6c46',
    foregroundSilhouette: '#261418',
    balloonColor: '#432d3b',
    starAlpha: 0.35,
    sunHeightRatio: 0.48,
  },
];

function parseHex(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function lerpColor(hexA: string, hexB: string, t: number): string {
  const clamped = Math.max(0, Math.min(1, t));
  const [r1, g1, b1] = parseHex(hexA);
  const [r2, g2, b2] = parseHex(hexB);
  const r = Math.round(r1 + (r2 - r1) * clamped);
  const g = Math.round(g1 + (g2 - g1) * clamped);
  const b = Math.round(b1 + (b2 - b1) * clamped);
  return `rgb(${r}, ${g}, ${b})`;
}

export function hexToRgba(rgbOrHex: string, alpha: number): string {
  if (rgbOrHex.startsWith('rgb(')) {
    return rgbOrHex.replace('rgb(', 'rgba(').replace(')', `, ${alpha})`);
  }
  const [r, g, b] = parseHex(rgbOrHex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/**
 * Computes smoothly interpolated sky, mountain, mist, and dune colors based on continuous cycle phase [0..1).
 * Phase 0.0 starts on the iconic twilight rose/violet dusk matching the video.
 */
export function getAtmosphere(cyclePhase: number): AtmosphericPalette {
  const count = KEYFRAME_PALETTES.length;
  const wrapped = ((cyclePhase % 1) + 1) % 1;
  const scaled = wrapped * count;
  const idxA = Math.floor(scaled) % count;
  const idxB = (idxA + 1) % count;
  const rawT = scaled - Math.floor(scaled);
  // Smoothstep for organic twilight transitions
  const t = rawT * rawT * (3 - 2 * rawT);

  const a = KEYFRAME_PALETTES[idxA];
  const b = KEYFRAME_PALETTES[idxB];

  return {
    skyTop: lerpColor(a.skyTop, b.skyTop, t),
    skyMid: lerpColor(a.skyMid, b.skyMid, t),
    skyHorizon: lerpColor(a.skyHorizon, b.skyHorizon, t),
    sunCore: lerpColor(a.sunCore, b.sunCore, t),
    sunGlow: lerpColor(a.sunGlow, b.sunGlow, t),
    farMountain: lerpColor(a.farMountain, b.farMountain, t),
    midMountain: lerpColor(a.midMountain, b.midMountain, t),
    nearMountain: lerpColor(a.nearMountain, b.nearMountain, t),
    mistColor: lerpColor(a.mistColor, b.mistColor, t),
    duneLit: lerpColor(a.duneLit, b.duneLit, t),
    duneShade: lerpColor(a.duneShade, b.duneShade, t),
    duneStripe: lerpColor(a.duneStripe, b.duneStripe, t),
    foregroundSilhouette: lerpColor(a.foregroundSilhouette, b.foregroundSilhouette, t),
    balloonColor: lerpColor(a.balloonColor, b.balloonColor, t),
    starAlpha: a.starAlpha + (b.starAlpha - a.starAlpha) * t,
    sunHeightRatio: a.sunHeightRatio + (b.sunHeightRatio - a.sunHeightRatio) * t,
  };
}

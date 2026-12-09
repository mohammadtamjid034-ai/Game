import { AtmosphericPalette, getAtmosphere, hexToRgba } from './palette';
import { sampleTerrain } from './terrain';
import {
  BalloonState,
  ChasmSpan,
  GamePhase,
  Particle,
  RiderProfile,
  RiderState,
  ScarfNode,
  TerrainPoint,
  WorldProp,
} from './types';

interface Star {
  xFrac: number;
  yFrac: number;
  size: number;
  twinkleOffset: number;
}

interface WindWisp {
  xFrac: number;
  yFrac: number;
  len: number;
  speed: number;
  phase: number;
  alpha: number;
}

export class ParticlePool {
  readonly items: Particle[];
  private cursor = 0;

  constructor(capacity = 280) {
    this.items = Array.from({ length: capacity }, () => ({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      size: 2,
      alpha: 1,
      life: 0,
      maxLife: 1,
      color: '#ffffff',
      gravity: 0,
      kind: 'sand',
    }));
  }

  spawn(
    x: number,
    y: number,
    vx: number,
    vy: number,
    size: number,
    maxLife: number,
    color: string,
    gravity: number,
    kind: Particle['kind']
  ): void {
    const p = this.items[this.cursor];
    this.cursor = (this.cursor + 1) % this.items.length;
    p.active = true;
    p.x = x;
    p.y = y;
    p.vx = vx;
    p.vy = vy;
    p.size = size;
    p.alpha = 1;
    p.life = 0;
    p.maxLife = maxLife;
    p.color = color;
    p.gravity = gravity;
    p.kind = kind;
  }

  update(dt: number): void {
    for (let i = 0; i < this.items.length; i++) {
      const p = this.items[i];
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        continue;
      }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.alpha = 1 - p.life / p.maxLife;
    }
  }
}

export class GameRenderer {
  private stars: Star[];
  private balloons: BalloonState[];
  private windWisps: WindWisp[];
  private scarf: ScarfNode[];
  private skyCacheCanvas: HTMLCanvasElement | null = null;
  private skyCacheW = 0;
  private skyCacheH = 0;
  private skyCacheBucket = -1;
  private scarfPhase = 0;
  private riderTuckBlend = 0;
  private riderCrouchBlend = 0.4;

  // Pre-allocated scratch buffers for zero-GC dune & scarf rendering
  private duneXs: number[] = [];
  private duneYs: number[] = [];
  private duneChasm: boolean[] = [];
  private scarfTopX: number[] = new Array(18).fill(0);
  private scarfTopY: number[] = new Array(18).fill(0);
  private scarfBotX: number[] = new Array(18).fill(0);
  private scarfBotY: number[] = new Array(18).fill(0);

  constructor() {
    this.stars = Array.from({ length: 72 }, (_, i) => ({
      xFrac: ((i * 197 + 31) % 1000) / 1000,
      yFrac: ((i * 313 + 73) % 440) / 1000,
      size: i % 7 === 0 ? 1.9 : i % 3 === 0 ? 1.3 : 0.9,
      twinkleOffset: i * 0.9,
    }));

    this.balloons = [
      { x: 0.11, y: 0.24, scale: 0.94, speed: 0.0052, bobPhase: 0.2, depth: 0.6 },
      { x: 0.22, y: 0.34, scale: 0.62, speed: 0.0036, bobPhase: 1.7, depth: 0.35 },
      { x: 0.67, y: 0.33, scale: 0.68, speed: 0.0044, bobPhase: 3.1, depth: 0.45 },
      { x: 0.85, y: 0.25, scale: 0.98, speed: 0.0058, bobPhase: 4.5, depth: 0.65 },
    ];

    this.windWisps = Array.from({ length: 10 }, (_, i) => ({
      xFrac: ((i * 211 + 47) % 1000) / 1000,
      yFrac: 0.22 + ((i * 157 + 19) % 520) / 1000,
      len: 44 + (i % 4) * 26,
      speed: 0.14 + (i % 3) * 0.05,
      phase: i * 1.1,
      alpha: 0.07 + (i % 3) * 0.03,
    }));

    this.scarf = Array.from({ length: 18 }, () => ({ x: 120, y: 300, vx: 0, vy: 0 }));
  }

  resetScarf(x: number, y: number): void {
    for (let i = 0; i < this.scarf.length; i++) {
      this.scarf[i].x = x - i * 4.2;
      this.scarf[i].y = y - 24 + Math.sin(i * 0.55) * 4;
      this.scarf[i].vx = 0;
      this.scarf[i].vy = 0;
    }
    this.riderTuckBlend = 0;
    this.riderCrouchBlend = 0.4;
  }

  updateAmbient(dt: number): void {
    for (const b of this.balloons) {
      b.bobPhase += dt * 0.9;
      b.x -= b.speed * dt;
      if (b.x < -0.08) b.x = 1.08;
    }
    for (const w of this.windWisps) {
      w.phase += dt * 2.2;
      w.xFrac -= w.speed * dt;
      if (w.xFrac < -0.15) w.xFrac = 1.15;
    }
  }

  updateScarf(
    rider: RiderState,
    dt: number,
    boost: boolean
  ): void {
    const riderX = rider.x;
    const riderY = rider.y;
    const riderAngle = rider.angle;
    const riderVx = rider.vx;
    const riderVy = rider.vy;

    // Smooth posture blend states for fluid body animation
    const airborne = !rider.grounded && !rider.grinding;
    const targetTuck = airborne && rider.holdingInput && !rider.crashed ? 1 : 0;
    this.riderTuckBlend += (targetTuck - this.riderTuckBlend) * (1 - Math.exp(-13 * dt));

    const speedRatio = Math.min(1, Math.max(0, (riderVx - 300) / 450));
    const targetCrouch = rider.crashed ? 0.5 : 0.34 + speedRatio * 0.32 + this.riderTuckBlend * 0.48;
    this.riderCrouchBlend += (targetCrouch - this.riderCrouchBlend) * (1 - Math.exp(-12 * dt));

    // Anchor right at the neck collar
    const collarLocalX = 3.5;
    const collarLocalY = -27 + this.riderCrouchBlend * 2.2;
    const cosA = Math.cos(riderAngle);
    const sinA = Math.sin(riderAngle);
    this.scarf[0].x = riderX + collarLocalX * cosA - collarLocalY * sinA;
    this.scarf[0].y = riderY + collarLocalX * sinA + collarLocalY * cosA;

    const speedFactor = Math.min(1.75, Math.max(0.7, riderVx / 420));
    this.scarfPhase += dt * (boost ? 14.0 : 9.4) * speedFactor;
    const segLen = boost ? 5.6 : 4.8;
    const n = this.scarf.length;

    for (let i = 1; i < n; i++) {
      const prev = this.scarf[i - 1];
      const curr = this.scarf[i];
      const t = i / (n - 1);

      // Rich multi-harmonic traveling S-wave silk physics
      const amp = (boost ? 105 : 68) * (0.25 + t * 1.15);
      const wave =
        Math.sin(this.scarfPhase - i * 0.48) * amp +
        Math.sin(this.scarfPhase * 1.65 - i * 0.85) * (amp * 0.24);

      const airDrift = -riderVy * 0.22 * (0.3 + t * 0.7);
      curr.x -= Math.max(175, riderVx * 0.52) * dt * 0.54;
      curr.y += (wave + airDrift - 10) * dt;

      const dx = curr.x - prev.x;
      const dy = curr.y - prev.y;
      const dist = Math.max(0.001, Math.hypot(dx, dy));
      curr.x = prev.x + (dx / dist) * segLen;
      curr.y = prev.y + (dy / dist) * segLen;
    }
  }

  private ensureSkyCache(width: number, height: number, cyclePhase: number, pal: AtmosphericPalette): void {
    if (typeof document === 'undefined') return;
    const bucket = Math.floor((((cyclePhase % 1) + 1) % 1) * 180);
    if (!this.skyCacheCanvas) {
      this.skyCacheCanvas = document.createElement('canvas');
    }
    if (this.skyCacheW === width && this.skyCacheH === height && this.skyCacheBucket === bucket) {
      return;
    }
    this.skyCacheW = width;
    this.skyCacheH = height;
    this.skyCacheBucket = bucket;
    this.skyCacheCanvas.width = Math.max(1, Math.floor(width));
    this.skyCacheCanvas.height = Math.max(1, Math.floor(height));

    const sctx = this.skyCacheCanvas.getContext('2d');
    if (!sctx) return;

    // 1. Multi-stop twilight sky gradient
    const skyGrad = sctx.createLinearGradient(0, 0, 0, height);
    skyGrad.addColorStop(0, pal.skyTop);
    skyGrad.addColorStop(0.38, pal.skyMid);
    skyGrad.addColorStop(0.72, pal.skyHorizon);
    skyGrad.addColorStop(1, pal.mistColor);
    sctx.fillStyle = skyGrad;
    sctx.fillRect(0, 0, width, height);

    // 2. Crisp upper-sky stars fading naturally toward horizon glow
    if (pal.starAlpha > 0.02) {
      for (const s of this.stars) {
        const horizonFade = Math.max(0, 1 - s.yFrac / 0.45);
        sctx.fillStyle = `rgba(255, 251, 245, ${pal.starAlpha * 0.85 * horizonFade})`;
        sctx.beginPath();
        sctx.arc(s.xFrac * width, s.yFrac * height, s.size, 0, Math.PI * 2);
        sctx.fill();
      }
    }

    // 3. Seamless ultra-soft solar corona melting smoothly into sky (zero circular ring cutoff)
    const sunX = width * 0.49;
    const sunY = height * pal.sunHeightRatio;
    const sunRadius = Math.min(width, height) * 0.092;

    const outerGlow = sctx.createRadialGradient(sunX, sunY, sunRadius * 0.3, sunX, sunY, sunRadius * 5.6);
    outerGlow.addColorStop(0, hexToRgba(pal.sunCore, 0.94));
    outerGlow.addColorStop(0.16, hexToRgba(pal.sunGlow, 0.56));
    outerGlow.addColorStop(0.36, hexToRgba(pal.sunGlow, 0.25));
    outerGlow.addColorStop(0.62, hexToRgba(pal.sunGlow, 0.08));
    outerGlow.addColorStop(0.84, hexToRgba(pal.sunGlow, 0.02));
    outerGlow.addColorStop(1, hexToRgba(pal.sunGlow, 0));
    sctx.fillStyle = outerGlow;
    sctx.beginPath();
    sctx.arc(sunX, sunY, sunRadius * 5.6, 0, Math.PI * 2);
    sctx.fill();

    // Inner bright solar disc with subtle feather edge
    const discGrad = sctx.createRadialGradient(sunX, sunY, sunRadius * 0.65, sunX, sunY, sunRadius * 1.07);
    discGrad.addColorStop(0, pal.sunCore);
    discGrad.addColorStop(0.88, pal.sunCore);
    discGrad.addColorStop(1, hexToRgba(pal.sunGlow, 0));
    sctx.fillStyle = discGrad;
    sctx.beginPath();
    sctx.arc(sunX, sunY, sunRadius * 1.07, 0, Math.PI * 2);
    sctx.fill();

    // 4. Delicate pale dusk moon in upper right sky
    const moonX = width * 0.785;
    const moonY = height * 0.16;
    const moonR = sunRadius * 0.31;
    sctx.fillStyle = 'rgba(255, 250, 248, 0.2)';
    sctx.beginPath();
    sctx.arc(moonX, moonY, moonR, 0, Math.PI * 2);
    sctx.fill();
    sctx.fillStyle = 'rgba(255, 250, 248, 0.1)';
    sctx.beginPath();
    sctx.arc(moonX - moonR * 0.22, moonY - moonR * 0.15, moonR * 0.68, 0, Math.PI * 2);
    sctx.fill();
  }

  render(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    cameraX: number,
    cameraY: number,
    zoom: number,
    cyclePhase: number,
    phase: GamePhase,
    points: TerrainPoint[],
    props: WorldProp[],
    chasms: ChasmSpan[],
    rider: RiderState,
    profile: RiderProfile,
    particles: ParticlePool,
    timeSec: number,
    shakeX: number,
    shakeY: number
  ): void {
    const pal = getAtmosphere(cyclePhase);

    ctx.save();
    // 1. Cached Sky, Stars, Sun & Moon
    this.ensureSkyCache(width, height, cyclePhase, pal);
    if (this.skyCacheCanvas) {
      ctx.drawImage(this.skyCacheCanvas, 0, 0, width, height);
    }

    // 2. Parallax Canyon Mesas, Bridges, Aqueducts & Hot Air Balloons
    this.drawCanyonLayer(ctx, width, height, cameraX * 0.042, height * 0.72, pal.farMountain, pal.mistColor, 1.0, true, 1);
    this.drawBalloons(ctx, width, height, pal);
    this.drawCanyonLayer(ctx, width, height, cameraX * 0.098, height * 0.77, pal.midMountain, pal.mistColor, 0.88, true, 2);
    this.drawCanyonLayer(ctx, width, height, cameraX * 0.175, height * 0.83, pal.nearMountain, pal.mistColor, 0.74, false, 3);

    // 3. Soft Horizon Mist & Subtle Drifting Desert Wind Wisps
    const horizonMist = ctx.createLinearGradient(0, height * 0.56, 0, height * 0.92);
    horizonMist.addColorStop(0, hexToRgba(pal.mistColor, 0));
    horizonMist.addColorStop(0.65, hexToRgba(pal.mistColor, 0.24));
    horizonMist.addColorStop(1, hexToRgba(pal.mistColor, 0.04));
    ctx.fillStyle = horizonMist;
    ctx.fillRect(0, height * 0.56, width, height * 0.36);

    const boostWind = phase === 'playing' && rider.boostTimer > 0;
    this.drawWindWisps(ctx, width, height, boostWind);

    // 4. World Space Camera Transform
    ctx.save();
    ctx.translate(width * 0.5 + shakeX, height * 0.5 + shakeY);
    ctx.scale(zoom, zoom);
    ctx.translate(-cameraX, -cameraY);

    const viewLeft = cameraX - (width * 0.64) / zoom;
    const viewRight = cameraX + (width * 0.68) / zoom;
    const viewBottom = cameraY + (height * 0.88) / zoom;

    // 4a. Twin Layered Background Dune Ridges for deep valley depth
    this.drawBackDuneRibbon(ctx, viewLeft, viewRight, viewBottom, points, pal);

    // 4b. Chasm Canyon Drops & Ancient Bridge Pillars
    this.drawChasms(ctx, chasms, points, viewBottom, pal);

    // 4c. Sand-embedded Monoliths, Boulders, Ruins Columns & Swaying Desert Flora
    // Drawn immediately BEFORE main sand fill so bases root naturally inside the slope with zero floating gaps!
    if (viewLeft < 660) {
      this.drawTitleMonoliths(ctx, points, pal);
    }
    this.drawEmbeddedProps(ctx, props, viewLeft, viewRight, timeSec, pal);

    // 4d. Main Playable Dunes with Layered Sweeping Shadow Strata & Sunlit Rim
    this.drawDuneTerrain(ctx, points, viewLeft, viewRight, viewBottom, cameraY, pal);

    // 4e. Surface/Airborne Props (Grind Top Rails + Lanterns, Coins, Powerups, Flying Birds)
    this.drawForegroundProps(ctx, props, viewLeft, viewRight, timeSec, pal);

    // 4f. Rider + Flowing Tapered S-Curve Silk Scarf + Shadow + Powerup Auras
    if (phase !== 'title') {
      this.drawScarf(ctx, profile, rider.boostTimer > 0);
      this.drawRider(ctx, rider, profile, timeSec);
    }

    // 4g. Pooled Particles (Sand Spray, Gold Sparks, Rock Shards)
    this.drawParticles(ctx, particles);

    ctx.restore();

    // 5. Framing Foreground Rock Silhouettes
    this.drawForegroundSilhouettes(ctx, width, height, cameraX, pal.foregroundSilhouette);

    ctx.restore();
  }

  private drawWindWisps(ctx: CanvasRenderingContext2D, width: number, height: number, boostWind: boolean): void {
    ctx.save();
    ctx.lineCap = 'round';
    for (const w of this.windWisps) {
      const wx = w.xFrac * width;
      const wy = w.yFrac * height + Math.sin(w.phase) * 8;
      const len = w.len * (boostWind ? 1.8 : 1.0);
      ctx.strokeStyle = `rgba(255, 240, 228, ${w.alpha * (boostWind ? 2.1 : 1.0)})`;
      ctx.lineWidth = boostWind ? 1.5 : 1.0;
      ctx.beginPath();
      ctx.moveTo(wx, wy);
      ctx.quadraticCurveTo(wx + len * 0.5, wy - 4, wx + len, wy + 1);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawBalloons(ctx: CanvasRenderingContext2D, width: number, height: number, pal: AtmosphericPalette): void {
    for (const b of this.balloons) {
      const bx = b.x * width;
      const by = b.y * height + Math.sin(b.bobPhase) * 5.5;
      const s = b.scale * Math.min(width, height) * 0.036;

      ctx.save();
      ctx.translate(bx, by);
      ctx.globalAlpha = 0.7 + b.depth * 0.26;

      ctx.fillStyle = pal.balloonColor;
      ctx.beginPath();
      ctx.moveTo(0, s * 1.15);
      ctx.bezierCurveTo(-s * 0.96, s * 0.3, -s * 0.92, -s * 0.9, 0, -s * 0.95);
      ctx.bezierCurveTo(s * 0.92, -s * 0.9, s * 0.96, s * 0.3, 0, s * 1.15);
      ctx.closePath();
      ctx.fill();

      const sunDx = bx < width * 0.49 ? 1 : -1;
      ctx.fillStyle = 'rgba(255, 224, 210, 0.14)';
      ctx.beginPath();
      ctx.moveTo(0, s * 1.12);
      ctx.bezierCurveTo(sunDx * s * 0.45, s * 0.3, sunDx * s * 0.42, -s * 0.85, 0, -s * 0.95);
      ctx.bezierCurveTo(sunDx * s * 0.85, -s * 0.85, sunDx * s * 0.9, s * 0.3, 0, s * 1.12);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = pal.balloonColor;
      ctx.lineWidth = Math.max(0.8, s * 0.048);
      ctx.beginPath();
      ctx.moveTo(-s * 0.16, s * 1.12);
      ctx.lineTo(-s * 0.11, s * 1.42);
      ctx.moveTo(s * 0.16, s * 1.12);
      ctx.lineTo(s * 0.11, s * 1.42);
      ctx.stroke();

      ctx.fillStyle = 'rgba(255, 198, 130, 0.55)';
      ctx.beginPath();
      ctx.arc(0, s * 1.27, Math.max(1.2, s * 0.08), 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = pal.balloonColor;
      ctx.fillRect(-s * 0.14, s * 1.42, s * 0.28, s * 0.22);
      ctx.restore();
    }
  }

  private drawCanyonLayer(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    scrollX: number,
    baseY: number,
    color: string,
    mistColor: string,
    heightScale: number,
    drawBridges: boolean,
    seed: number
  ): void {
    const patternWidth = 1120;
    const startTile = Math.floor((scrollX - 220) / patternWidth);
    const endTile = Math.ceil((scrollX + width + 220) / patternWidth);

    ctx.save();
    const topY = baseY - 290 * heightScale;
    const grad = ctx.createLinearGradient(0, topY, 0, height);
    grad.addColorStop(0, color);
    grad.addColorStop(0.48, color);
    grad.addColorStop(0.82, hexToRgba(mistColor, 0.72));
    grad.addColorStop(1, hexToRgba(mistColor, 0.92));

    for (let tile = startTile; tile <= endTile; tile++) {
      const ox = tile * patternWidth - scrollX;
      const tileVar = 0.88 + ((Math.abs(tile * 17 + seed) % 3) * 0.07);
      const h = (v: number) => baseY - v * heightScale * tileVar;

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(ox, height);

      ctx.lineTo(ox, h(88));
      ctx.lineTo(ox + 44, h(90));
      ctx.lineTo(ox + 52, h(172));
      ctx.lineTo(ox + 114, h(172));
      ctx.lineTo(ox + 122, h(114));
      ctx.lineTo(ox + 188, h(114));
      ctx.lineTo(ox + 196, h(234));
      ctx.lineTo(ox + 258, h(236));
      ctx.lineTo(ox + 272, h(142));
      ctx.lineTo(ox + 340, h(140));
      ctx.lineTo(ox + 362, h(106));

      ctx.lineTo(ox + 382, h(42));
      ctx.lineTo(ox + 558, h(42));

      ctx.lineTo(ox + 576, h(138));
      ctx.lineTo(ox + 602, h(138));
      ctx.lineTo(ox + 610, h(214));
      ctx.lineTo(ox + 654, h(214));
      ctx.lineTo(ox + 662, h(156));
      ctx.lineTo(ox + 712, h(156));
      ctx.lineTo(ox + 720, h(276));
      ctx.lineTo(ox + 774, h(276));
      ctx.lineTo(ox + 784, h(196));
      ctx.lineTo(ox + 836, h(196));
      ctx.lineTo(ox + 848, h(112));
      ctx.lineTo(ox + 918, h(112));
      ctx.lineTo(ox + 930, h(152));
      ctx.lineTo(ox + 962, h(152));
      ctx.lineTo(ox + 972, h(96));
      ctx.lineTo(ox + 1044, h(132));
      ctx.lineTo(ox + 1094, h(132));
      ctx.lineTo(ox + patternWidth, h(88));

      ctx.lineTo(ox + patternWidth, height);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = 'rgba(255, 224, 212, 0.14)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(ox + 52, h(172));
      ctx.lineTo(ox + 114, h(172));
      ctx.moveTo(ox + 196, h(234));
      ctx.lineTo(ox + 258, h(236));
      ctx.moveTo(ox + 720, h(276));
      ctx.lineTo(ox + 774, h(276));
      ctx.stroke();

      if (drawBridges) {
        const bridgeY = h(114);
        if (seed === 1) {
          ctx.strokeStyle = color;
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.moveTo(ox + 358, bridgeY - 4);
          ctx.quadraticCurveTo(ox + 470, bridgeY + 26, ox + 580, bridgeY - 4);
          ctx.stroke();
          ctx.lineWidth = 0.9;
          for (let rx = 384; rx <= 556; rx += 22) {
            const frac = (rx - 358) / (580 - 358);
            const sag = 4 * frac * (1 - frac) * 26;
            ctx.beginPath();
            ctx.moveTo(ox + rx, bridgeY - 4 + sag * 0.55);
            ctx.lineTo(ox + rx, bridgeY + sag);
            ctx.stroke();
          }
        } else {
          ctx.fillStyle = color;
          ctx.fillRect(ox + 368, bridgeY, 208, 9);
          for (let a = 0; a < 4; a++) {
            const px = ox + 382 + a * 48;
            ctx.fillRect(px, bridgeY + 9, 10, 78);
            ctx.beginPath();
            ctx.arc(px + 29, bridgeY + 23, 19, Math.PI, 0);
            ctx.lineWidth = 5.5;
            ctx.strokeStyle = color;
            ctx.stroke();
          }
        }
      }
    }

    ctx.restore();
  }

  private drawBackDuneRibbon(
    ctx: CanvasRenderingContext2D,
    viewLeft: number,
    viewRight: number,
    viewBottom: number,
    points: TerrainPoint[],
    pal: AtmosphericPalette
  ): void {
    ctx.save();
    const step = 34;
    const firstX = Math.floor(viewLeft / step) * step;

    ctx.fillStyle = hexToRgba(pal.nearMountain, 0.24);
    ctx.beginPath();
    ctx.moveTo(firstX, viewBottom + 240);
    for (let x = firstX; x <= viewRight + step; x += step) {
      const s = sampleTerrain(points, x);
      const y = s.y - 68 + Math.sin(x * 0.0038 + 1.2) * 34;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(viewRight + step, viewBottom + 240);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = hexToRgba(pal.nearMountain, 0.4);
    ctx.beginPath();
    ctx.moveTo(firstX, viewBottom + 240);
    for (let x = firstX; x <= viewRight + step; x += step) {
      const s = sampleTerrain(points, x);
      const y = s.y - 36 + Math.sin(x * 0.0052) * 26;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(viewRight + step, viewBottom + 240);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  private drawChasms(
    ctx: CanvasRenderingContext2D,
    chasms: ChasmSpan[],
    points: TerrainPoint[],
    viewBottom: number,
    pal: AtmosphericPalette
  ): void {
    for (const c of chasms) {
      const sLeft = sampleTerrain(points, c.startX - 8);
      const sRight = sampleTerrain(points, c.endX + 8);
      ctx.save();
      const voidGrad = ctx.createLinearGradient(0, sLeft.y - 10, 0, viewBottom + 150);
      voidGrad.addColorStop(0, hexToRgba(pal.mistColor, 0.24));
      voidGrad.addColorStop(0.35, hexToRgba(pal.nearMountain, 0.72));
      voidGrad.addColorStop(1, pal.foregroundSilhouette);
      ctx.fillStyle = voidGrad;
      ctx.fillRect(c.startX - 4, sLeft.y - 10, c.endX - c.startX + 8, viewBottom - sLeft.y + 200);

      ctx.fillStyle = '#5e4140';
      ctx.fillRect(c.startX - 18, sLeft.y - 13, 20, 22);
      ctx.fillRect(c.endX - 2, sRight.y - 13, 20, 22);
      ctx.fillStyle = '#8b625a';
      ctx.fillRect(c.startX - 18, sLeft.y - 13, 20, 4);
      ctx.fillRect(c.endX - 2, sRight.y - 13, 20, 4);
      ctx.restore();
    }
  }

  private drawDuneTerrain(
    ctx: CanvasRenderingContext2D,
    points: TerrainPoint[],
    viewLeft: number,
    viewRight: number,
    viewBottom: number,
    cameraY: number,
    pal: AtmosphericPalette
  ): void {
    const step = 18;
    const startX = Math.floor(viewLeft / step) * step;

    let count = 0;
    for (let x = startX; x <= viewRight + step; x += step) {
      const s = sampleTerrain(points, x);
      this.duneXs[count] = x;
      this.duneYs[count] = s.y;
      this.duneChasm[count] = s.isChasm;
      count++;
    }
    if (count < 2) return;

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(this.duneXs[0], viewBottom + 240);
    for (let i = 0; i < count; i++) {
      ctx.lineTo(this.duneXs[i], this.duneYs[i]);
    }
    ctx.lineTo(this.duneXs[count - 1], viewBottom + 240);
    ctx.closePath();

    const duneGrad = ctx.createLinearGradient(0, cameraY - 25, 0, cameraY + 390);
    duneGrad.addColorStop(0, pal.duneLit);
    duneGrad.addColorStop(0.5, pal.duneStripe);
    duneGrad.addColorStop(1, pal.duneShade);
    ctx.fillStyle = duneGrad;
    ctx.fill();

    // Smooth organic filled contour strata bands
    const bandAlphas = [0.13, 0.16, 0.2];
    const bandOffsets = [32, 84, 148];
    for (let b = 0; b < 3; b++) {
      ctx.fillStyle = hexToRgba(pal.duneShade, bandAlphas[b]);
      ctx.beginPath();
      ctx.moveTo(this.duneXs[0], viewBottom + 240);
      for (let i = 0; i < count; i++) {
        const x = this.duneXs[i];
        const baseY = this.duneYs[i];
        const strataWave =
          Math.sin(x * 0.0046 + b * 1.6) * 24 +
          Math.cos(x * 0.0021 - b * 0.8) * 12;
        const y = this.duneChasm[i] ? baseY + 12 : baseY + bandOffsets[b] + strataWave;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(this.duneXs[count - 1], viewBottom + 240);
      ctx.closePath();
      ctx.fill();
    }

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    ctx.strokeStyle = 'rgba(255, 224, 194, 0.16)';
    ctx.lineWidth = 7;
    ctx.beginPath();
    let drawing = false;
    for (let i = 0; i < count; i++) {
      if (this.duneChasm[i]) {
        drawing = false;
        continue;
      }
      if (!drawing) {
        ctx.moveTo(this.duneXs[i], this.duneYs[i] + 2);
        drawing = true;
      } else {
        ctx.lineTo(this.duneXs[i], this.duneYs[i] + 2);
      }
    }
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 232, 208, 0.46)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    drawing = false;
    for (let i = 0; i < count; i++) {
      if (this.duneChasm[i]) {
        drawing = false;
        continue;
      }
      if (!drawing) {
        ctx.moveTo(this.duneXs[i], this.duneYs[i]);
        drawing = true;
      } else {
        ctx.lineTo(this.duneXs[i], this.duneYs[i]);
      }
    }
    ctx.stroke();

    ctx.restore();
  }

  private drawTitleMonoliths(ctx: CanvasRenderingContext2D, points: TerrainPoint[], pal: AtmosphericPalette): void {
    // Deep-rooted multi-tiered stacked sandstone formations (bases extend +95px into sand so slope slices cleanly)
    const drawCluster = (cx: number, scale: number, flip: number) => {
      const base = sampleTerrain(points, cx).y;
      ctx.save();
      ctx.translate(cx, base);
      ctx.scale(flip * scale, scale);

      ctx.fillStyle = '#75463e';
      ctx.beginPath();
      ctx.moveTo(-66, 95);
      ctx.lineTo(-48, -38);
      ctx.lineTo(-8, -46);
      ctx.lineTo(14, 95);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#925a49';
      ctx.beginPath();
      ctx.moveTo(-38, 95);
      ctx.lineTo(-24, -64);
      ctx.lineTo(8, -82);
      ctx.lineTo(30, -40);
      ctx.lineTo(48, 95);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#533030';
      ctx.beginPath();
      ctx.moveTo(8, -82);
      ctx.lineTo(30, -40);
      ctx.lineTo(48, 95);
      ctx.lineTo(4, 95);
      ctx.lineTo(12, -32);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#b4785f';
      ctx.beginPath();
      ctx.moveTo(-24, -64);
      ctx.lineTo(8, -82);
      ctx.lineTo(18, -62);
      ctx.lineTo(-10, -48);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#824e42';
      ctx.beginPath();
      ctx.moveTo(26, 95);
      ctx.lineTo(38, -22);
      ctx.lineTo(58, -16);
      ctx.lineTo(68, 95);
      ctx.closePath();
      ctx.fill();

      ctx.restore();
    };

    drawCluster(-178, 1.32, 1);
    drawCluster(324, 1.24, -1);
    void pal;
  }

  private drawEmbeddedProps(
    ctx: CanvasRenderingContext2D,
    props: WorldProp[],
    viewLeft: number,
    viewRight: number,
    timeSec: number,
    pal: AtmosphericPalette
  ): void {
    void pal;
    for (const p of props) {
      if (p.collected || p.smashed) continue;
      const maxX = p.endX ?? p.x;
      if (maxX < viewLeft - 90 || p.x > viewRight + 90) continue;

      if (p.kind === 'agave') {
        const breeze = Math.sin(timeSec * 2.3 + p.x * 0.015) * 0.04;
        ctx.save();
        ctx.translate(p.x, p.y + 8);
        for (let i = -3; i <= 3; i++) {
          ctx.save();
          ctx.rotate(i * 0.25 + breeze);
          ctx.fillStyle = i < 0 ? '#3a625c' : '#264343';
          ctx.beginPath();
          ctx.moveTo(-4.2, 14);
          ctx.quadraticCurveTo(0, -p.height * (1 - Math.abs(i) * 0.08), 4.2, 14);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
        ctx.restore();
      } else if (p.kind === 'cactus') {
        const breeze = Math.sin(timeSec * 1.8 + p.x * 0.012) * 0.018;
        ctx.save();
        ctx.translate(p.x, p.y + 8);
        ctx.rotate(breeze);
        ctx.fillStyle = '#33574b';
        ctx.beginPath();
        ctx.roundRect(-6, -p.height, 12, p.height + 24, 6);
        ctx.roundRect(-20, -p.height * 0.68, 16, 8, 4);
        ctx.roundRect(-20, -p.height * 0.88, 8, p.height * 0.25, 4);
        ctx.roundRect(4, -p.height * 0.52, 16, 8, 4);
        ctx.roundRect(12, -p.height * 0.78, 8, p.height * 0.3, 4);
        ctx.fill();
        ctx.fillStyle = 'rgba(218, 240, 212, 0.16)';
        ctx.beginPath();
        ctx.roundRect(-5.5, -p.height + 2, 3.5, p.height - 4, 2);
        ctx.fill();
        ctx.restore();
      } else if (p.kind === 'tree') {
        const breeze = Math.sin(timeSec * 1.6 + p.x * 0.01) * 0.025;
        ctx.save();
        ctx.translate(p.x, p.y + 8);
        ctx.rotate(breeze);
        ctx.fillStyle = '#473332';
        ctx.fillRect(-3.5, -p.height * 0.65, 7, p.height * 0.65 + 24);
        ctx.fillStyle = '#2d4b44';
        ctx.beginPath();
        ctx.arc(0, -p.height * 0.72, 19, 0, Math.PI * 2);
        ctx.arc(-13, -p.height * 0.64, 13, 0, Math.PI * 2);
        ctx.arc(13, -p.height * 0.65, 14, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(186, 224, 196, 0.14)';
        ctx.beginPath();
        ctx.arc(-4, -p.height * 0.77, 13, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (p.kind === 'rock') {
        ctx.save();
        ctx.translate(p.x, p.y + 4);
        const w = p.width * 0.54;
        const h = p.height;

        // Extended deep rock base so sand dune cleanly embeds bottom on any slope
        ctx.fillStyle = '#975f4d';
        ctx.beginPath();
        ctx.moveTo(-w * 1.06, 36);
        ctx.lineTo(-w * 0.74, -h * 0.74);
        ctx.lineTo(w * 0.08, -h);
        ctx.lineTo(w * 0.78, -h * 0.5);
        ctx.lineTo(w * 1.06, 36);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#563130';
        ctx.beginPath();
        ctx.moveTo(w * 0.08, -h);
        ctx.lineTo(w * 0.78, -h * 0.5);
        ctx.lineTo(w * 1.06, 36);
        ctx.lineTo(w * 0.05, 36);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#b97e64';
        ctx.beginPath();
        ctx.moveTo(-w * 0.74, -h * 0.74);
        ctx.lineTo(w * 0.08, -h);
        ctx.lineTo(w * 0.24, -h * 0.75);
        ctx.lineTo(-w * 0.38, -h * 0.56);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      } else if (p.kind === 'ruin_grind' && p.endX !== undefined && p.endY !== undefined) {
        ctx.save();
        ctx.fillStyle = '#473238';
        ctx.fillRect(p.x + 12, p.y, 13, 180);
        ctx.fillRect(p.endX - 25, p.endY, 13, 180);
        ctx.fillStyle = '#684a4f';
        ctx.fillRect(p.x + 8, p.y + 4, 21, 7);
        ctx.fillRect(p.endX - 29, p.endY + 4, 21, 7);
        ctx.restore();
      }
    }
  }

  private drawForegroundProps(
    ctx: CanvasRenderingContext2D,
    props: WorldProp[],
    viewLeft: number,
    viewRight: number,
    timeSec: number,
    pal: AtmosphericPalette
  ): void {
    for (const p of props) {
      if (p.collected || p.smashed) continue;
      const maxX = p.endX ?? p.x;
      if (maxX < viewLeft - 90 || p.x > viewRight + 90) continue;

      if (p.kind === 'ruin_grind' && p.endX !== undefined && p.endY !== undefined) {
        ctx.save();
        ctx.strokeStyle = '#6c4d51';
        ctx.lineWidth = 10;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.endX, p.endY);
        ctx.stroke();

        ctx.strokeStyle = '#e0ae96';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y - 4);
        ctx.lineTo(p.endX, p.endY - 4);
        ctx.stroke();

        for (let lx = p.x + 62; lx < p.endX - 40; lx += 96) {
          const frac = (lx - p.x) / (p.endX - p.x);
          const ly = p.y + (p.endY - p.y) * frac;
          const sway = Math.sin(timeSec * 2.8 + lx * 0.03) * 3.0;
          ctx.strokeStyle = '#473238';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(lx, ly + 4);
          ctx.lineTo(lx + sway, ly + 16);
          ctx.stroke();

          ctx.fillStyle = 'rgba(255, 212, 128, 0.26)';
          ctx.beginPath();
          ctx.arc(lx + sway, ly + 17, 13.5, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = '#ffe08e';
          ctx.beginPath();
          ctx.arc(lx + sway, ly + 17, 3.8, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      } else if (p.kind === 'coin') {
        const pulse = 0.9 + 0.1 * Math.sin(timeSec * 5 + p.x * 0.04);
        const floatY = Math.sin(timeSec * 3.4 + p.x * 0.025) * 2.5;
        ctx.save();
        ctx.translate(p.x, p.y + floatY);

        ctx.fillStyle = 'rgba(255, 224, 120, 0.28)';
        ctx.beginPath();
        ctx.arc(0, 0, 12.5 * pulse, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#d49d35';
        ctx.beginPath();
        ctx.arc(0, 0, 7.0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#fae07e';
        ctx.beginPath();
        ctx.arc(0, 0, 5.6, 0, Math.PI * 2);
        ctx.fill();

        // Crisp 4-point star glint cycling gently
        const glint = Math.max(0, Math.sin(timeSec * 4.2 + p.x * 0.03));
        ctx.fillStyle = '#fff9df';
        ctx.beginPath();
        ctx.arc(-1.5, -1.5, 1.8 + glint * 0.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (p.kind === 'magnet' || p.kind === 'lotus') {
        const bob = Math.sin(timeSec * 4 + p.x * 0.02) * 5.5;
        ctx.save();
        ctx.translate(p.x, p.y + bob);
        const glowColor = p.kind === 'magnet' ? 'rgba(130, 212, 255, 0.34)' : 'rgba(255, 196, 225, 0.36)';
        ctx.fillStyle = glowColor;
        ctx.beginPath();
        ctx.arc(0, 0, 21, 0, Math.PI * 2);
        ctx.fill();

        if (p.kind === 'magnet') {
          ctx.strokeStyle = '#9ce0ff';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.arc(0, 2, 8, Math.PI, 0);
          ctx.stroke();
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(-10, 2, 4, 6);
          ctx.fillRect(6, 2, 4, 6);
        } else {
          ctx.fillStyle = '#ffe1ef';
          for (let a = -2; a <= 2; a++) {
            ctx.save();
            ctx.rotate(a * 0.36 + Math.sin(timeSec * 3) * 0.04);
            ctx.beginPath();
            ctx.ellipse(0, -4, 4, 10, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }
        }
        ctx.restore();
      } else if (p.kind === 'bird' || p.kind === 'bird_paradise') {
        ctx.save();
        ctx.translate(p.x, p.y);
        const flap = p.scared ? Math.sin(p.wingPhase ?? 0) * 7.5 : 0;
        const isParadise = p.kind === 'bird_paradise';
        ctx.strokeStyle = isParadise ? '#f4a261' : pal.foregroundSilhouette;
        ctx.lineWidth = 2.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        if (p.scared) {
          ctx.moveTo(-7.5, flap);
          ctx.quadraticCurveTo(-2, -5.5 - flap * 0.3, 0, 0);
          ctx.quadraticCurveTo(2, -5.5 - flap * 0.3, 7.5, flap);
        } else {
          ctx.arc(0, 0, 3.8, 0, Math.PI * 2);
          ctx.fillStyle = isParadise ? '#f4a261' : '#3a2c32';
          ctx.fill();
        }
        ctx.stroke();
        if (isParadise) {
          ctx.strokeStyle = '#ffd166';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(0, 1);
          ctx.quadraticCurveTo(-8, 2 + flap * 0.25, -17, 6 - flap * 0.2);
          ctx.stroke();
        }
        ctx.restore();
      }
    }
  }

  private drawScarf(ctx: CanvasRenderingContext2D, profile: RiderProfile, boost: boolean): void {
    const n = this.scarf.length;
    if (n < 4) return;
    ctx.save();

    for (let i = 0; i < n; i++) {
      const p = this.scarf[i];
      const prev = this.scarf[Math.max(0, i - 1)];
      const next = this.scarf[Math.min(n - 1, i + 1)];
      let tx = next.x - prev.x;
      let ty = next.y - prev.y;
      const len = Math.max(0.001, Math.hypot(tx, ty));
      tx /= len;
      ty /= len;
      const nx = -ty;
      const ny = tx;

      const t = i / (n - 1);
      // Iconic Alto-style sinuous traveling S-wave perpendicular to trail spine
      const waveAmp = (boost ? 8.2 : 5.6) * Math.pow(t, 0.85);
      const waveShift =
        Math.sin(this.scarfPhase - i * 0.46) * waveAmp +
        Math.sin(this.scarfPhase * 1.55 - i * 0.85) * (waveAmp * 0.25);

      const px = p.x + nx * waveShift;
      const py = p.y + ny * waveShift;
      const halfW = (boost ? 3.5 : 2.9) * (1 - t * 0.85);
      this.scarfTopX[i] = px + nx * halfW;
      this.scarfTopY[i] = py + ny * halfW;
      this.scarfBotX[i] = px - nx * halfW;
      this.scarfBotY[i] = py - ny * halfW;
    }

    if (boost) {
      ctx.strokeStyle = 'rgba(255, 236, 192, 0.44)';
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(this.scarf[0].x, this.scarf[0].y);
      for (let i = 1; i < n - 1; i++) {
        const mx = (this.scarf[i].x + this.scarf[i + 1].x) * 0.5;
        const my = (this.scarf[i].y + this.scarf[i + 1].y) * 0.5;
        ctx.quadraticCurveTo(this.scarf[i].x, this.scarf[i].y, mx, my);
      }
      ctx.stroke();
    }

    // Smooth quadratic Bezier tapered silk ribbon polygon
    ctx.fillStyle = boost ? profile.scarfAccent : profile.scarfColor;
    ctx.beginPath();
    ctx.moveTo(this.scarfTopX[0], this.scarfTopY[0]);
    for (let i = 1; i < n - 1; i++) {
      const mx = (this.scarfTopX[i] + this.scarfTopX[i + 1]) * 0.5;
      const my = (this.scarfTopY[i] + this.scarfTopY[i + 1]) * 0.5;
      ctx.quadraticCurveTo(this.scarfTopX[i], this.scarfTopY[i], mx, my);
    }
    ctx.lineTo(this.scarfTopX[n - 1], this.scarfTopY[n - 1]);
    ctx.lineTo(this.scarfBotX[n - 1], this.scarfBotY[n - 1]);
    for (let i = n - 2; i >= 1; i--) {
      const mx = (this.scarfBotX[i] + this.scarfBotX[i - 1]) * 0.5;
      const my = (this.scarfBotY[i] + this.scarfBotY[i - 1]) * 0.5;
      ctx.quadraticCurveTo(this.scarfBotX[i], this.scarfBotY[i], mx, my);
    }
    ctx.closePath();
    ctx.fill();

    // Sunlit silk rim edge
    ctx.strokeStyle = 'rgba(255, 236, 214, 0.38)';
    ctx.lineWidth = 1.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(this.scarfTopX[0], this.scarfTopY[0]);
    const highlightLimit = Math.floor(n * 0.72);
    for (let i = 1; i < highlightLimit - 1; i++) {
      const mx = (this.scarfTopX[i] + this.scarfTopX[i + 1]) * 0.5;
      const my = (this.scarfTopY[i] + this.scarfTopY[i + 1]) * 0.5;
      ctx.quadraticCurveTo(this.scarfTopX[i], this.scarfTopY[i], mx, my);
    }
    ctx.stroke();

    ctx.restore();
  }

  private drawRider(
    ctx: CanvasRenderingContext2D,
    rider: RiderState,
    profile: RiderProfile,
    timeSec: number
  ): void {
    ctx.save();
    ctx.translate(rider.x, rider.y);

    if ((rider.grounded || rider.grinding) && !rider.crashed) {
      ctx.save();
      ctx.rotate(rider.angle);
      ctx.fillStyle = 'rgba(38, 18, 16, 0.28)';
      ctx.beginPath();
      ctx.ellipse(0, 1.2, 22, 3.0, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    if (rider.shieldTimer > 0 && !rider.crashed) {
      const pulse = 1 + 0.04 * Math.sin(timeSec * 8);
      ctx.save();
      ctx.translate(0, -18);
      ctx.fillStyle = 'rgba(255, 250, 246, 0.16)';
      ctx.strokeStyle = 'rgba(255, 252, 248, 0.58)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(0, 0, 31 * pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    if (rider.magnetTimer > 0 && !rider.crashed) {
      ctx.save();
      ctx.translate(0, -18);
      ctx.strokeStyle = 'rgba(156, 224, 255, 0.38)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 6]);
      ctx.beginPath();
      ctx.arc(0, 0, 38 + Math.sin(timeSec * 6) * 3, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    ctx.rotate(rider.crashed ? rider.angle + 1.35 : rider.angle);
    ctx.scale(1.14 * rider.squashX, 1.14 * rider.squashY);

    const speedRatio = Math.min(1, Math.max(0, (rider.vx - 300) / 450));
    const airborne = !rider.grounded && !rider.grinding;
    const crouch = this.riderCrouchBlend;
    const tuck = this.riderTuckBlend;
    const hipY = -13.5 + crouch * 3.4;
    const torsoLean = rider.crashed ? -0.3 : 0.24 + speedRatio * 0.13 + tuck * 0.12;
    const armSway = Math.sin(timeSec * 5.2) * (airborne ? 0.15 : 0.05);
    const cloakFlutter = Math.sin(timeSec * (8.5 + speedRatio * 6.5)) * (1.3 + speedRatio * 2.0);

    // 1. Sleek Curved Sandboard + Copper Trim + Foot Straps
    ctx.fillStyle = '#1d141b';
    ctx.beginPath();
    ctx.moveTo(-21, -5.2);
    ctx.quadraticCurveTo(-17, -0.8, -11, -0.8);
    ctx.lineTo(13, -0.8);
    ctx.quadraticCurveTo(21, -0.8, 25, -7.4);
    ctx.lineTo(22.6, -8.8);
    ctx.quadraticCurveTo(18, -3.8, 12, -3.8);
    ctx.lineTo(-11, -3.8);
    ctx.quadraticCurveTo(-16, -3.8, -19, -6.6);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#a87256';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(-13, -4.0);
    ctx.lineTo(14, -4.0);
    ctx.quadraticCurveTo(19, -4.0, 22.8, -7.6);
    ctx.stroke();

    ctx.fillStyle = '#3b2932';
    ctx.fillRect(-9.2, -5.9, 4.8, 2.3);
    ctx.fillRect(5.6, -5.9, 4.8, 2.3);

    // 2. Articulated Legs & Boots (smoothly tuck closer when flipping)
    const backKneeX = -4.2 + crouch * 2.4;
    const backKneeY = -9.2 + crouch * 1.4;
    const frontKneeX = 9.2 + crouch * 2.2;
    const frontKneeY = -9.2 + crouch * 1.4;

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    ctx.strokeStyle = '#181218';
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.moveTo(-6.8, -5.2);
    ctx.lineTo(backKneeX, backKneeY);
    ctx.lineTo(-2.2, hipY);
    ctx.stroke();

    ctx.strokeStyle = '#2a1f28';
    ctx.lineWidth = 3.8;
    ctx.beginPath();
    ctx.moveTo(7.8, -5.2);
    ctx.lineTo(frontKneeX, frontKneeY);
    ctx.lineTo(2.4, hipY);
    ctx.stroke();

    ctx.fillStyle = '#523735';
    ctx.beginPath();
    ctx.roundRect(-9.4, -7.5, 5.2, 3.4, 1.3);
    ctx.roundRect(5.4, -7.5, 5.2, 3.4, 1.3);
    ctx.fill();

    // 3. Trailing Rear Arm (tucks smoothly during spin)
    const neckX = 2.4 + torsoLean * 10;
    const neckY = hipY - 14.0;
    const shoulderX = neckX - 1;
    const shoulderY = neckY + 2;
    const elbowX = shoulderX - 7.8 * (1 - tuck * 0.45) - armSway * 4;
    const elbowY = shoulderY + 3.4 + tuck * 3.0 + armSway * 3;
    const handX = elbowX - 7.2 * (1 - tuck * 0.65);
    const handY = elbowY - 1.8 + tuck * 4.5 + armSway * 5;

    ctx.strokeStyle = profile.cloakColor;
    ctx.lineWidth = 3.1;
    ctx.beginPath();
    ctx.moveTo(shoulderX, shoulderY);
    ctx.lineTo(elbowX, elbowY);
    ctx.stroke();

    ctx.strokeStyle = '#30222a';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(elbowX, elbowY);
    ctx.lineTo(handX, handY);
    ctx.stroke();

    ctx.fillStyle = '#c89b7e';
    ctx.beginPath();
    ctx.arc(handX, handY, 1.6, 0, Math.PI * 2);
    ctx.fill();

    // 4. Layered Flowing Tunic / Poncho
    ctx.fillStyle = '#271b22';
    ctx.beginPath();
    ctx.moveTo(-11 - speedRatio * 3.2, hipY + 3.4 + cloakFlutter * 0.5);
    ctx.lineTo(7.5, hipY + 2);
    ctx.lineTo(neckX + 3.2, neckY + 2);
    ctx.lineTo(neckX - 4.5, neckY + 2);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = profile.cloakColor;
    ctx.beginPath();
    ctx.moveTo(-12.5 - speedRatio * 4.5, hipY + 2.0 + cloakFlutter);
    ctx.quadraticCurveTo(-2, hipY + 3.6, 7.2, hipY + 1.1);
    ctx.lineTo(neckX + 4.0, neckY + 2.2);
    ctx.quadraticCurveTo(neckX, neckY - 0.5, neckX - 4.2, neckY + 1.8);
    ctx.quadraticCurveTo(-6.8 - speedRatio * 2, hipY - 5, -12.5 - speedRatio * 4.5, hipY + 2.0 + cloakFlutter);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 224, 198, 0.18)';
    ctx.beginPath();
    ctx.moveTo(neckX - 0.6, neckY + 1.4);
    ctx.lineTo(neckX + 4.0, neckY + 2.2);
    ctx.lineTo(6.2, hipY - 1);
    ctx.lineTo(1.5, hipY - 1.8);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = profile.scarfColor;
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.moveTo(-4.2, hipY - 1.4);
    ctx.lineTo(5.6, hipY - 0.5);
    ctx.stroke();

    // 5. Front Arm (smoothly grabs forward board edge when flipping)
    const fElbowX = neckX + 5.2 - tuck * 0.8;
    const fElbowY = neckY + 6.2 + tuck * 2.5;
    const fHandX = fElbowX + 4.2 - tuck * 1.4;
    const fHandY = fElbowY - 1.5 + tuck * 4.0 - armSway * 3;
    ctx.strokeStyle = profile.cloakColor;
    ctx.lineWidth = 2.9;
    ctx.beginPath();
    ctx.moveTo(neckX + 1.6, neckY + 2.4);
    ctx.lineTo(fElbowX, fElbowY);
    ctx.lineTo(fHandX, fHandY);
    ctx.stroke();

    // 6. Sleek Proportioned Hooded Head, Face Profile & Desert Goggles
    const headX = neckX + 0.6;
    const headY = neckY - 4.0;

    ctx.fillStyle = '#dbb093';
    ctx.beginPath();
    ctx.arc(headX + 1.8, headY + 0.4, 3.6, -Math.PI * 0.45, Math.PI * 0.48);
    ctx.lineTo(headX + 0.4, headY + 3.8);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = profile.scarfColor;
    ctx.beginPath();
    ctx.moveTo(headX - 3.0, headY + 1.8);
    ctx.quadraticCurveTo(headX + 1.8, headY + 3.0, headX + 5.2, headY + 1.3);
    ctx.lineTo(headX + 4.1, headY + 4.4);
    ctx.lineTo(headX - 2.8, headY + 4.1);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#291d26';
    ctx.fillRect(headX + 2.0, headY - 1.3, 3.3, 1.7);
    ctx.fillStyle = '#fae8db';
    ctx.fillRect(headX + 3.5, headY - 1.0, 1.3, 0.9);

    ctx.fillStyle = profile.hoodColor;
    ctx.beginPath();
    ctx.moveTo(headX + 4.9, headY - 1.9);
    ctx.quadraticCurveTo(headX + 3.6, headY - 6.3, headX - 1.2, headY - 5.6);
    ctx.lineTo(headX - 9.4 - speedRatio * 2.2, headY - 1.8 + cloakFlutter * 0.35);
    ctx.quadraticCurveTo(headX - 6.0, headY + 1.5, headX - 2.8, headY + 2.6);
    ctx.quadraticCurveTo(headX + 1.2, headY - 1.2, headX + 4.9, headY - 1.9);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(255, 232, 210, 0.32)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(headX - 7.8, headY - 2.1);
    ctx.quadraticCurveTo(headX - 1.6, headY - 5.6, headX + 4.1, headY - 2.2);
    ctx.stroke();

    ctx.restore();
  }

  private drawParticles(ctx: CanvasRenderingContext2D, pool: ParticlePool): void {
    for (let i = 0; i < pool.items.length; i++) {
      const p = pool.items[i];
      if (!p.active) continue;
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.alpha);
      ctx.fillStyle = p.color;
      if (p.kind === 'shard') {
        ctx.translate(p.x, p.y);
        ctx.rotate(p.life * 8);
        ctx.fillRect(-p.size * 0.5, -p.size * 0.5, p.size, p.size * 0.7);
      } else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  private drawForegroundSilhouettes(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    cameraX: number,
    color: string
  ): void {
    ctx.save();
    ctx.fillStyle = color;

    // Viewport-anchored title corner rocks that pan seamlessly off-left once the run begins
    const titleOffset = (cameraX - 120) * 1.22;
    if (titleOffset < width + 320) {
      ctx.save();
      ctx.translate(-titleOffset, 0);
      ctx.beginPath();
      ctx.moveTo(-40, height);
      ctx.lineTo(-40, height - 92);
      ctx.lineTo(54, height - 106);
      ctx.lineTo(118, height - 62);
      ctx.lineTo(205, height - 48);
      ctx.lineTo(285, height);
      ctx.closePath();
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(width - 285, height);
      ctx.lineTo(width - 210, height - 46);
      ctx.lineTo(width - 122, height - 68);
      ctx.lineTo(width - 54, height - 96);
      ctx.lineTo(width + 40, height - 78);
      ctx.lineTo(width + 135, height - 34);
      ctx.lineTo(width + 215, height);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Continuous sweeping foreground silhouettes during gameplay (smooth wide desert ledges, zero chopped center gap)
    const scrollX = cameraX * 1.22;
    const patternWidth = 1780;
    const startTile = Math.max(1, Math.floor((scrollX - 240) / patternWidth));
    const endTile = Math.ceil((scrollX + width + 240) / patternWidth);

    for (let tile = startTile; tile <= endTile; tile++) {
      const ox = tile * patternWidth - scrollX;
      ctx.beginPath();
      ctx.moveTo(ox, height);
      ctx.lineTo(ox + 64, height - 44);
      ctx.lineTo(ox + 150, height - 74);
      ctx.lineTo(ox + 260, height - 52);
      ctx.lineTo(ox + 340, height - 24);
      ctx.lineTo(ox + 410, height);
      ctx.closePath();
      ctx.fill();
    }

    ctx.restore();
  }
}

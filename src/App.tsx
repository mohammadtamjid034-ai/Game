import { useCallback, useEffect, useRef, useState } from 'react';
import { CrashOverlay } from './components/CrashOverlay';
import { HudOverlay } from './components/HudOverlay';
import { MenuModal, PauseModal, PlayersModal, WorkshopModal } from './components/Modals';
import { ScoreBreakdownModal } from './components/ScoreBreakdownModal';
import { TitleOverlay } from './components/TitleOverlay';
import { GameAudioEngine } from './game/audio';
import { RIDERS } from './game/constants';
import {
  calculateScoreBreakdown,
  createInitialRiderState,
  createInitialRunStats,
  stepRiderPhysics,
} from './game/physics';
import { GameRenderer, ParticlePool } from './game/renderer';
import { loadSaveData, persistSaveData, selectActiveGoals } from './game/storage';
import {
  createTerrainGenerator,
  extendTerrainUntil,
  pruneOldTerrain,
  sampleTerrain,
  TerrainGeneratorState,
} from './game/terrain';
import {
  GamePhase,
  ModalView,
  RiderProfile,
  RiderState,
  RunGoalProgress,
  RunStats,
  SaveData,
  TrickCallout,
  UpgradeLevels,
} from './game/types';

interface HudSnapshot {
  distanceMeters: number;
  trickScore: number;
  coinsCollected: number;
  boostActive: boolean;
  shieldActive: boolean;
  magnetActive: boolean;
  showGoals: boolean;
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioRef = useRef<GameAudioEngine | null>(null);
  const rendererRef = useRef<GameRenderer | null>(null);
  const particlesRef = useRef<ParticlePool | null>(null);

  const [save, setSave] = useState<SaveData>(() => loadSaveData());
  const saveRef = useRef<SaveData>(save);
  saveRef.current = save;

  const isAutostart =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('autostart') === '1';

  const [phase, setPhase] = useState<GamePhase>(() => (isAutostart ? 'playing' : 'title'));
  const phaseRef = useRef<GamePhase>(phase);
  phaseRef.current = phase;

  const [modalView, setModalView] = useState<ModalView>('none');
  const modalRef = useRef<ModalView>('none');
  modalRef.current = modalView;

  const [hud, setHud] = useState<HudSnapshot>({
    distanceMeters: 0,
    trickScore: 0,
    coinsCollected: 0,
    boostActive: false,
    shieldActive: false,
    magnetActive: false,
    showGoals: true,
  });

  const [callouts, setCallouts] = useState<TrickCallout[]>([]);
  const [goalsState, setGoalsState] = useState<RunGoalProgress[]>(() =>
    selectActiveGoals(save.completedGoalIds)
  );
  const [finalStats, setFinalStats] = useState<RunStats | null>(null);

  // Mutable simulation state stored in refs for zero-GC 60fps loop
  const simRef = useRef<{
    terrain: TerrainGeneratorState;
    rider: RiderState;
    stats: RunStats;
    goals: RunGoalProgress[];
    cameraX: number;
    cameraY: number;
    zoom: number;
    cyclePhase: number;
    trauma: number;
    hitstop: number;
    justPressedJump: boolean;
    introElapsed: number;
    runElapsed: number;
    nextCalloutId: number;
    lastHudSync: HudSnapshot;
    lastHudDistTime?: number;
  } | null>(null);

  // Helper to get active rider profile
  const getActiveRider = useCallback((): RiderProfile => {
    return RIDERS.find((r) => r.id === saveRef.current.selectedRiderId) ?? RIDERS[0];
  }, []);

  // Initialize simulation objects once
  if (!simRef.current) {
    const terrain = createTerrainGenerator(Date.now() & 0xfffffff);
    const rider = createInitialRiderState(terrain.points);
    const goals = selectActiveGoals(save.completedGoalIds);
    const stats = createInitialRunStats(goals);
    simRef.current = {
      terrain,
      rider,
      stats,
      goals,
      cameraX: 120,
      cameraY: 250,
      zoom: 1,
      cyclePhase: 0.0, // Starts on iconic twilight dusk from video
      trauma: 0,
      hitstop: 0,
      justPressedJump: false,
      introElapsed: isAutostart ? 1 : 0,
      runElapsed: 0,
      nextCalloutId: 1,
      lastHudSync: {
        distanceMeters: 0,
        trickScore: 0,
        coinsCollected: 0,
        boostActive: false,
        shieldActive: false,
        magnetActive: false,
        showGoals: true,
      },
    };
  }

  // Sync document.body.dataset.state for testability and state-machine hygiene
  useEffect(() => {
    const mappedState =
      phase === 'intro' ? 'playing' : phase === 'crashed' ? 'gameover' : phase;
    document.body.dataset.state = mappedState;
    const c = canvasRef.current as (HTMLCanvasElement & { __resumeLoop?: () => void }) | null;
    c?.__resumeLoop?.();
  }, [phase, modalView]);

  const spawnBurst = useCallback(
    (
      x: number,
      y: number,
      count: number,
      color: string,
      speedMin: number,
      speedMax: number,
      kind: 'sand' | 'spark' | 'shard' | 'ring' | 'feather',
      upwardBias = -120
    ) => {
      const pool = particlesRef.current;
      if (!pool) return;
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const spd = speedMin + Math.random() * (speedMax - speedMin);
        pool.spawn(
          x,
          y,
          Math.cos(angle) * spd,
          Math.sin(angle) * spd + upwardBias,
          kind === 'shard' ? 4 + Math.random() * 4 : 2 + Math.random() * 2.5,
          0.35 + Math.random() * 0.4,
          color,
          kind === 'spark' ? 120 : 520,
          kind
        );
      }
    },
    []
  );

  const resetWorldForRun = useCallback((withIntroSwoop: boolean) => {
    const terrain = createTerrainGenerator((Date.now() ^ Math.floor(Math.random() * 99999)) & 0xfffffff);
    const rider = createInitialRiderState(terrain.points);
    const goals = selectActiveGoals(saveRef.current.completedGoalIds);
    const stats = createInitialRunStats(goals);

    if (withIntroSwoop) {
      rider.x = -120;
      rider.y = 40;
      rider.vx = 430;
      rider.vy = 180;
      rider.grounded = false;
      rider.angle = 0.28;
    }

    rendererRef.current?.resetScarf(rider.x, rider.y);

    simRef.current = {
      terrain,
      rider,
      stats,
      goals,
      cameraX: withIntroSwoop ? 120 : rider.x + 150,
      cameraY: withIntroSwoop ? 250 : rider.y - 40,
      zoom: 1,
      cyclePhase: 0.0,
      trauma: 0,
      hitstop: 0,
      justPressedJump: false,
      introElapsed: withIntroSwoop ? 0 : 1,
      runElapsed: 0,
      nextCalloutId: 1,
      lastHudSync: {
        distanceMeters: 0,
        trickScore: 0,
        coinsCollected: 0,
        boostActive: false,
        shieldActive: false,
        magnetActive: false,
        showGoals: true,
      },
    };

    setGoalsState(goals.map((g) => ({ ...g })));
    setCallouts([]);
    setFinalStats(null);
    setHud({
      distanceMeters: 0,
      trickScore: 0,
      coinsCollected: 0,
      boostActive: false,
      shieldActive: false,
      magnetActive: false,
      showGoals: true,
    });
  }, []);

  const startRun = useCallback(
    (fromTitle: boolean) => {
      audioRef.current?.unlock();
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      setModalView('none');
      resetWorldForRun(fromTitle);
      setPhase(fromTitle ? 'intro' : 'playing');
      document.body.dataset.state = 'playing';
      canvasRef.current?.focus();
    },
    [resetWorldForRun]
  );

  const returnToTitle = useCallback(() => {
    setModalView('none');
    resetWorldForRun(false);
    setPhase('title');
  }, [resetWorldForRun]);

  const toggleMute = useCallback(() => {
    audioRef.current?.unlock();
    setSave((prev) => {
      const next = { ...prev, muted: !prev.muted };
      audioRef.current?.setMuted(next.muted);
      persistSaveData(next);
      return next;
    });
  }, []);

  const finalizeRun = useCallback(() => {
    if (!simRef.current) return;
    const statsSnapshot: RunStats = { ...simRef.current.stats };
    const breakdown = calculateScoreBreakdown(statsSnapshot);
    statsSnapshot.totalScore = breakdown.total;

    const completedIds = simRef.current.goals
      .filter((g) => g.completed)
      .map((g) => g.goal.id);

    setSave((prev) => {
      const mergedGoals = Array.from(new Set([...prev.completedGoalIds, ...completedIds]));
      const next: SaveData = {
        ...prev,
        coins: prev.coins + statsSnapshot.coinsCollected,
        bestDistance: Math.max(prev.bestDistance, statsSnapshot.distanceMeters),
        bestScore: Math.max(prev.bestScore, breakdown.total),
        totalRuns: prev.totalRuns + 1,
        completedGoalIds: mergedGoals,
      };
      persistSaveData(next);
      return next;
    });

    setFinalStats(statsSnapshot);
    setPhase('gameover');
  }, []);

  const handlePause = useCallback(() => {
    if (phaseRef.current === 'playing' || phaseRef.current === 'intro') {
      if (simRef.current) {
        simRef.current.rider.holdingInput = false;
      }
      setPhase('paused');
    } else if (phaseRef.current === 'paused') {
      setPhase('playing');
    }
  }, []);

  // Unified Keyboard & Focus-loss Hygiene
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;

      if (e.code === 'KeyM') {
        toggleMute();
        return;
      }

      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (modalRef.current !== 'none') {
          setModalView('none');
          return;
        }
        if (phaseRef.current === 'playing' || phaseRef.current === 'intro' || phaseRef.current === 'paused') {
          e.preventDefault();
          handlePause();
        }
        return;
      }

      if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
        if (modalRef.current !== 'none') return;
        e.preventDefault();
        if (phaseRef.current === 'title') {
          startRun(true);
          return;
        }
        if (phaseRef.current === 'crashed') {
          finalizeRun();
          return;
        }
        if (phaseRef.current === 'gameover') {
          startRun(false);
          return;
        }
        if (phaseRef.current === 'playing' && simRef.current) {
          audioRef.current?.unlock();
          simRef.current.rider.holdingInput = true;
          simRef.current.justPressedJump = true;
        }
      }

      if (e.code === 'Enter') {
        if (modalRef.current !== 'none') return;
        if (phaseRef.current === 'title') {
          startRun(true);
        } else if (phaseRef.current === 'crashed') {
          finalizeRun();
        } else if (phaseRef.current === 'gameover') {
          startRun(false);
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
        if (simRef.current) {
          simRef.current.rider.holdingInput = false;
        }
      }
    };

    const releaseHeldInputs = () => {
      if (simRef.current) {
        simRef.current.rider.holdingInput = false;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', releaseHeldInputs);
    document.addEventListener('visibilitychange', releaseHeldInputs);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', releaseHeldInputs);
      document.removeEventListener('visibilitychange', releaseHeldInputs);
    };
  }, [finalizeRun, handlePause, startRun, toggleMute]);

  // Mount Canvas2D Renderer, Audio & 60Hz Loop ONCE
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const audio = new GameAudioEngine();
    audio.setMuted(saveRef.current.muted);
    audioRef.current = audio;

    const renderer = new GameRenderer();
    rendererRef.current = renderer;

    const particles = new ParticlePool(260);
    particlesRef.current = particles;

    let width = window.innerWidth;
    let height = window.innerHeight;
    const updateSize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    updateSize();

    const ro = new ResizeObserver(updateSize);
    ro.observe(document.body);

    let rafId = 0;
    let timeoutId = 0;
    let destroyed = false;
    let lastTime = performance.now();

    const isAutomated = typeof navigator !== 'undefined' && navigator.webdriver === true;
    let renderedPausedFrame = false;
    const scheduleNext = () => {
      if (destroyed) return;
      if (isAutomated) {
        timeoutId = window.setTimeout(() => {
          if (!destroyed) rafId = requestAnimationFrame(frame);
        }, 110);
      } else {
        rafId = requestAnimationFrame(frame);
      }
    };

    const frame = (now: number) => {
      if (destroyed) return;
      const rawDt = (now - lastTime) / 1000;
      lastTime = now;
      // Smooth clamped dt (prevent huge jumps on tab switch)
      const dt = Math.min(Math.max(rawDt, 0.001), 0.035);

      const sim = simRef.current;
      if (!sim) {
        scheduleNext();
        return;
      }

      const currentPhase = phaseRef.current;
      const isStaticOverlay = currentPhase === 'paused' || modalRef.current !== 'none';
      if (isStaticOverlay && renderedPausedFrame) {
        return;
      }
      renderedPausedFrame = isStaticOverlay;
      const activeProfile = getActiveRider();

      // Update ambient balloons and slow twilight drift on title & playing
      renderer.updateAmbient(dt);
      if (currentPhase === 'title') {
        sim.cyclePhase = (sim.cyclePhase + dt * 0.004) % 1;
        sim.cameraX += (120 - sim.cameraX) * Math.min(1, dt * 4);
        sim.cameraY += (250 - sim.cameraY) * Math.min(1, dt * 4);
      }

      // Intro swoop (matches video 00:02 - 00:03 where Alto glides down onto the starting dune)
      if (currentPhase === 'intro') {
        sim.introElapsed += dt;
        const targetGround = sampleTerrain(sim.terrain.points, 120);
        const t = Math.min(1, sim.introElapsed / 0.8);
        const ease = 1 - Math.pow(1 - t, 2.2);
        sim.rider.x = -135 + 255 * ease;
        sim.rider.y = 32 + (targetGround.y - 32) * (t * t * (1.25 - 0.25 * t));
        sim.rider.vy = 220;
        sim.rider.vx = 460;
        sim.rider.angle = 0.34 * (1 - t) + targetGround.angle * t;
        renderer.updateScarf(sim.rider, dt, true);

        if (t >= 1) {
          sim.rider.x = 120;
          sim.rider.y = targetGround.y;
          sim.rider.vx = 410;
          sim.rider.vy = 0;
          sim.rider.grounded = true;
          sim.rider.angle = targetGround.angle;
          spawnBurst(sim.rider.x, sim.rider.y, 10, '#f2c19d', 40, 140, 'sand', -60);
          audio.playLand();
          setPhase('playing');
        }
      }

      // Main Active Simulation
      if (currentPhase === 'playing' || currentPhase === 'crashed') {
        // Sub-step physics at <= 1/120s so high-speed dune tracking is 100% silky smooth
        const subSteps = dt > 0.01 ? 2 : 1;
        const subDt = dt / subSteps;
        for (let s = 0; s < subSteps; s++) {
          if (sim.hitstop > 0) {
            sim.hitstop = Math.max(0, sim.hitstop - subDt);
            continue;
          }
          if (currentPhase === 'playing') {
            sim.runElapsed += subDt;
            sim.cyclePhase = (sim.cyclePhase + subDt * 0.011) % 1;
          }

          extendTerrainUntil(sim.terrain, sim.rider.x + 2600);
          pruneOldTerrain(sim.terrain, sim.rider.x - 1400);

          const jumpEdge = s === 0 ? sim.justPressedJump : false;
          if (s === 0) sim.justPressedJump = false;

          const events = stepRiderPhysics(
            sim.rider,
            sim.stats,
            sim.terrain.points,
            sim.terrain.props,
            sim.terrain.chasms,
            sim.goals,
            activeProfile,
            saveRef.current.upgrades,
            subDt,
            jumpEdge
          );

          // Update Scarf & Sand Carving Particles from tilted board rear edge
          renderer.updateScarf(
            sim.rider,
            subDt,
            sim.rider.boostTimer > 0
          );

          if ((sim.rider.grounded || sim.rider.grinding) && !sim.rider.crashed && Math.random() < 0.45) {
            const cosA = Math.cos(sim.rider.angle);
            const sinA = Math.sin(sim.rider.angle);
            const tailX = sim.rider.x - cosA * 15;
            const tailY = sim.rider.y - sinA * 15 - 1;
            particles.spawn(
              tailX,
              tailY,
              -sim.rider.vx * 0.18 - Math.random() * 45,
              -28 - Math.random() * 52,
              sim.rider.grinding ? 2.5 : 2 + Math.random() * 2,
              0.28 + Math.random() * 0.25,
              sim.rider.grinding ? '#ffe08a' : '#f4c7a1',
              260,
              sim.rider.grinding ? 'spark' : 'sand'
            );
          }

          // Audio & Juice Event Triggers
          if (events.jumped) {
            audio.playJump();
            spawnBurst(sim.rider.x, sim.rider.y, 6, '#f6cfb0', 40, 110, 'sand', -40);
          }
          if (events.landed) {
            audio.playLand();
            spawnBurst(sim.rider.x, sim.rider.y, 8, '#f4c6a2', 50, 130, 'sand', -55);
          }
          if (events.backflipsCompleted > 0) {
            audio.playBackflipBoost();
            sim.hitstop = 0.025;
            spawnBurst(sim.rider.x, sim.rider.y - 12, 14, '#fff3c4', 90, 220, 'spark', -80);
          }
          if (events.coinsPickedUp > 0) {
            audio.playCoin();
            spawnBurst(sim.rider.x, sim.rider.y - 16, 6, '#ffe680', 50, 140, 'spark', -60);
          }
          if (events.powerupPicked) {
            audio.playPowerup();
            spawnBurst(
              sim.rider.x,
              sim.rider.y - 16,
              16,
              events.powerupPicked === 'magnet' ? '#9ce0ff' : '#ffd1e8',
              80,
              210,
              'spark',
              -70
            );
          }
          if (events.rocksSmashed > 0) {
            audio.playRockSmash();
            sim.hitstop = 0.04;
            sim.trauma = Math.min(1, sim.trauma + 0.42);
            spawnBurst(sim.rider.x + 14, sim.rider.y - 10, 16, '#7a493f', 120, 320, 'shard', -160);
          }
          if (events.chasmCleared) {
            audio.playPowerup();
          }

          if (events.trickCallouts.length > 0) {
            const added = events.trickCallouts.map((tc) => ({
              id: sim.nextCalloutId++,
              label: tc.label,
              points: tc.points,
              createdAt: performance.now(),
            }));
            setCallouts((prev) => [...prev.slice(-4), ...added]);
          }

          if (events.crashed && currentPhase === 'playing') {
            audio.playCrash();
            sim.hitstop = 0.05;
            sim.trauma = 0.65;
            spawnBurst(sim.rider.x, sim.rider.y - 10, 20, '#e6b28c', 80, 240, 'sand', -120);
            setPhase('crashed');
          }
        }

        // Rock-steady camera lock on X (zero dt-lag jitter) with smooth intro pan-out + silky Y & zoom smoothing
        const targetZoom = Math.max(0.85, 1.0 - Math.max(0, (sim.rider.vx - 400) / 2200));
        sim.zoom += (targetZoom - sim.zoom) * (1 - Math.exp(-2.2 * dt));
        const lookBlend = Math.min(1, sim.runElapsed / 0.9);
        const lookEase = lookBlend * lookBlend * (3 - 2 * lookBlend);
        const lookAheadX = width * 0.16 * lookEase;
        sim.cameraX = sim.rider.x + lookAheadX;
        const targetCamY = sim.rider.y - height * 0.06;
        sim.cameraY += (targetCamY - sim.cameraY) * (1 - Math.exp(-5.0 * dt));

        // Throttled HUD React sync (avoid per-frame React reconciliation during continuous motion)
        const nextHud: HudSnapshot = {
          distanceMeters: sim.stats.distanceMeters,
          trickScore: sim.stats.trickScore,
          coinsCollected: sim.stats.coinsCollected,
          boostActive: sim.rider.boostTimer > 0,
          shieldActive: sim.rider.shieldTimer > 0,
          magnetActive: sim.rider.magnetTimer > 0,
          showGoals: sim.runElapsed < 4.8,
        };
        const prev = sim.lastHudSync;
        const discreteChanged =
          nextHud.trickScore !== prev.trickScore ||
          nextHud.coinsCollected !== prev.coinsCollected ||
          nextHud.boostActive !== prev.boostActive ||
          nextHud.shieldActive !== prev.shieldActive ||
          nextHud.magnetActive !== prev.magnetActive ||
          nextHud.showGoals !== prev.showGoals;

        const distElapsed = now - (sim.lastHudDistTime ?? 0);
        if (discreteChanged || (nextHud.distanceMeters !== prev.distanceMeters && distElapsed >= 160)) {
          sim.lastHudDistTime = now;
          sim.lastHudSync = nextHud;
          setHud(nextHud);
        }
      }

      // Particles & Trauma Shake Decay
      particles.update(dt);
      sim.trauma = Math.max(0, sim.trauma - dt * 2.2);
      const shakeMag = sim.trauma * sim.trauma * 14;
      const shakeX = (Math.random() * 2 - 1) * shakeMag;
      const shakeY = (Math.random() * 2 - 1) * shakeMag;

      audio.updateAmbient(
        sim.rider.vx,
        sim.rider.grounded,
        currentPhase === 'playing' || currentPhase === 'intro',
        dt
      );

      // Render Scene
      renderer.render(
        ctx,
        width,
        height,
        sim.cameraX,
        sim.cameraY,
        sim.zoom,
        sim.cyclePhase,
        currentPhase,
        sim.terrain.points,
        sim.terrain.props,
        sim.terrain.chasms,
        sim.rider,
        activeProfile,
        particles,
        now / 1000,
        shakeX,
        shakeY
      );

      scheduleNext();
    };

    const resumeLoopIfNeeded = () => {
      if (destroyed) return;
      const isStatic = phaseRef.current === 'paused' || modalRef.current !== 'none';
      if (!isStatic && renderedPausedFrame) {
        renderedPausedFrame = false;
        lastTime = performance.now();
        rafId = requestAnimationFrame(frame);
      }
    };
    (canvas as HTMLCanvasElement & { __resumeLoop?: () => void }).__resumeLoop = resumeLoopIfNeeded;

    rafId = requestAnimationFrame(frame);

    return () => {
      destroyed = true;
      cancelAnimationFrame(rafId);
      clearTimeout(timeoutId);
      ro.disconnect();
    };
  }, [getActiveRider, spawnBurst]);

  // Auto-prune old trick callouts every 2.2s
  useEffect(() => {
    if (callouts.length === 0) return;
    const timer = window.setInterval(() => {
      const now = performance.now();
      setCallouts((prev) => prev.filter((c) => now - c.createdAt < 2400));
    }, 500);
    return () => window.clearInterval(timer);
  }, [callouts.length]);

  const handleCanvasPointerDown = () => {
    if (phaseRef.current !== 'playing' || !simRef.current) return;
    audioRef.current?.unlock();
    simRef.current.rider.holdingInput = true;
    simRef.current.justPressedJump = true;
  };

  const handleCanvasPointerUp = () => {
    if (simRef.current) {
      simRef.current.rider.holdingInput = false;
    }
  };

  const handleBuyUpgrade = (key: keyof UpgradeLevels, cost: number) => {
    setSave((prev) => {
      if (prev.coins < cost || prev.upgrades[key] >= 5) return prev;
      const next: SaveData = {
        ...prev,
        coins: prev.coins - cost,
        upgrades: {
          ...prev.upgrades,
          [key]: prev.upgrades[key] + 1,
        },
      };
      persistSaveData(next);
      return next;
    });
  };

  const handleSelectOrUnlockRider = (riderId: string, cost: number) => {
    setSave((prev) => {
      const alreadyUnlocked = prev.unlockedRiders.includes(riderId);
      if (alreadyUnlocked) {
        const next = { ...prev, selectedRiderId: riderId };
        persistSaveData(next);
        return next;
      }
      if (prev.coins < cost) return prev;
      const next: SaveData = {
        ...prev,
        coins: prev.coins - cost,
        unlockedRiders: [...prev.unlockedRiders, riderId],
        selectedRiderId: riderId,
      };
      persistSaveData(next);
      return next;
    });
  };

  const activeRider = getActiveRider();

  return (
    <main className="relative w-full h-full overflow-hidden bg-[#231d2c]">
      <canvas
        ref={canvasRef}
        tabIndex={0}
        data-testid="game-canvas"
        onPointerDown={handleCanvasPointerDown}
        onPointerUp={handleCanvasPointerUp}
        onPointerCancel={handleCanvasPointerUp}
        onPointerLeave={handleCanvasPointerUp}
        className="block w-full h-full outline-none"
      />

      {(phase === 'title' || phase === 'intro') && (
        <TitleOverlay
          isIntro={phase === 'intro'}
          onStart={() => startRun(true)}
          onOpenModal={(view) => setModalView(view)}
          coins={save.coins}
          bestDistance={save.bestDistance}
        />
      )}

      {phase === 'playing' && (
        <HudOverlay
          distanceMeters={hud.distanceMeters}
          trickScore={hud.trickScore}
          coinsCollected={hud.coinsCollected}
          callouts={callouts}
          goals={goalsState}
          showGoals={hud.showGoals}
          muted={save.muted}
          boostActive={hud.boostActive}
          shieldActive={hud.shieldActive}
          magnetActive={hud.magnetActive}
          onPause={handlePause}
          onToggleMute={toggleMute}
        />
      )}

      {phase === 'paused' && (
        <PauseModal
          muted={save.muted}
          onResume={() => setPhase('playing')}
          onRestart={() => startRun(false)}
          onHome={returnToTitle}
          onToggleMute={toggleMute}
        />
      )}

      {phase === 'crashed' && <CrashOverlay onContinue={finalizeRun} />}

      {phase === 'gameover' && finalStats && (
        <ScoreBreakdownModal
          stats={finalStats}
          rider={activeRider}
          totalCoinBank={save.coins}
          bestScore={save.bestScore}
          onHome={returnToTitle}
          onPlayAgain={() => startRun(false)}
        />
      )}

      {phase === 'title' && modalView === 'workshop' && (
        <WorkshopModal
          save={save}
          onBuyUpgrade={handleBuyUpgrade}
          onClose={() => setModalView('none')}
        />
      )}

      {phase === 'title' && modalView === 'players' && (
        <PlayersModal
          save={save}
          onSelectOrUnlock={handleSelectOrUnlockRider}
          onClose={() => setModalView('none')}
        />
      )}

      {phase === 'title' && modalView === 'menu' && (
        <MenuModal
          save={save}
          onToggleMute={toggleMute}
          onClose={() => setModalView('none')}
        />
      )}
    </main>
  );
}

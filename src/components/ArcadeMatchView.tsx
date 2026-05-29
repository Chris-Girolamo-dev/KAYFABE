import { useEffect, useRef, useCallback } from 'react';
import { useGame } from '../engine/store';
import { content } from '../content';
import {
  createArcade,
  stepArcade,
  ARENA_WIDTH,
  ATTACKS,
  type ArcadeState,
  type Fighter,
  type PlayerInput,
  type Side,
} from '../engine/arcade';
import { play, playSequence } from '../engine/audio';
import { PLAYER_THEME, themeFor } from '../content/themes';
import styles from './ui.module.css';

const CANVAS_W = ARENA_WIDTH;
const CANVAS_H = 540;
const GROUND_Y = 470;

const ARCH_COLOR: Record<string, string> = {
  powerhouse: '#e67e22',
  highflyer: '#23c4b8',
  technician: '#9b59b6',
  brawler: '#e2b13b',
};
const OPP_COLOR: Record<string, string> = {
  kane: '#8a939b',
  cross: '#16d39a',
  renner: '#34495e',
  vega: '#e056c8',
};

// Key bindings (90s arcade layout). Movement/block are held; the rest edge-trigger.
const LEFT_KEYS = new Set(['arrowleft', 'a']);
const RIGHT_KEYS = new Set(['arrowright', 'd']);
const BLOCK_KEYS = new Set(['arrowdown', 's']);
const JUMP_KEYS = new Set(['arrowup', 'w']);
const PUNCH_KEYS = new Set(['j']);
const KICK_KEYS = new Set(['k']);
const GRAPPLE_KEYS = new Set(['l']);
const FINISHER_KEYS = new Set([' ', ';']);

const IS_TOUCH = typeof window !== 'undefined' && ('ontouchstart' in window || navigator.maxTouchPoints > 0);

interface EntranceInfo {
  name: string;
  tagline: string;
  color: string;
}

// ============================================================================
// Particle system
// ============================================================================
interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

function spawnHitParticles(particles: Particle[], x: number, y: number, color: string, count: number) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 100 + Math.random() * 300;
    particles.push({
      x,
      y: GROUND_Y - y, // convert from world y to canvas y
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 200,
      life: 0.3 + Math.random() * 0.3,
      maxLife: 0.6,
      color,
      size: 3 + Math.random() * 4,
    });
  }
}

function updateParticles(particles: Particle[], dt: number): Particle[] {
  return particles.filter((p) => {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 900 * dt; // gravity
    p.life -= dt;
    return p.life > 0;
  });
}

function drawParticles(ctx: CanvasRenderingContext2D, particles: Particle[]) {
  for (const p of particles) {
    const alpha = Math.max(0, p.life / p.maxLife);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
  }
  ctx.globalAlpha = 1;
}

// ============================================================================
// Component
// ============================================================================

export default function ArcadeMatchView() {
  const match = useGame((s) => s.match);
  const matchSceneId = useGame((s) => s.matchSceneId);
  const game = useGame((s) => s.game);
  const finishMatch = useGame((s) => s.finishMatch);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef<ArcadeState | null>(null);
  const heldRef = useRef({ left: false, right: false, block: false });
  const pendingRef = useRef({ jump: false, punch: false, kick: false, grapple: false, finisher: false });
  const rafRef = useRef<number>(0);
  const lastTsRef = useRef<number>(0);
  const finishedRef = useRef(false);
  const themeStopRef = useRef<(() => void) | null>(null);
  const lastEntranceRef = useRef<Side | null | 'init'>('init');
  const lastPhaseRef = useRef<string>('');
  const particlesRef = useRef<Particle[]>([]);
  const shakeRef = useRef({ intensity: 0, timer: 0 });

  const playerColor = game ? ARCH_COLOR[game.player.archetype] ?? '#e2b13b' : '#e2b13b';
  const opponentColor = match ? OPP_COLOR[match.opponent.id] ?? '#c0392b' : '#c0392b';
  const stipulation = matchSceneId ? content.scenes[matchSceneId]?.match?.stipulation : undefined;

  // Entrance metadata for the walk-out banner.
  const entranceFor = (side: Side): EntranceInfo => {
    if (!match) return { name: '', tagline: '', color: '#fff' };
    if (side === 'player') {
      return { name: match.player.name, tagline: PLAYER_THEME.tagline, color: playerColor };
    }
    return { name: match.opponent.name, tagline: themeFor(match.opponent.id).tagline, color: opponentColor };
  };

  const stopTheme = () => {
    themeStopRef.current?.();
    themeStopRef.current = null;
  };

  // Initialize a fresh match.
  useEffect(() => {
    if (!match) return;
    stateRef.current = createArcade(
      { name: match.player.name, stats: match.player.stats, maxHp: match.player.maxHp },
      { name: match.opponent.name, stats: match.opponent.stats, maxHp: match.opponent.maxHp },
    );
    finishedRef.current = false;
    lastEntranceRef.current = 'init';
    lastPhaseRef.current = '';
    particlesRef.current = [];
    shakeRef.current = { intensity: 0, timer: 0 };
    return stopTheme; // stop music if the match unmounts
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matchSceneId]);

  // Keyboard handlers.
  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (LEFT_KEYS.has(k)) heldRef.current.left = true;
      else if (RIGHT_KEYS.has(k)) heldRef.current.right = true;
      else if (BLOCK_KEYS.has(k)) heldRef.current.block = true;
      else if (JUMP_KEYS.has(k)) {
        if (!e.repeat) pendingRef.current.jump = true;
      } else if (PUNCH_KEYS.has(k)) {
        if (!e.repeat) pendingRef.current.punch = true;
      } else if (KICK_KEYS.has(k)) {
        if (!e.repeat) pendingRef.current.kick = true;
      } else if (GRAPPLE_KEYS.has(k)) {
        if (!e.repeat) pendingRef.current.grapple = true;
      } else if (FINISHER_KEYS.has(k)) {
        if (!e.repeat) pendingRef.current.finisher = true;
      } else return;
      e.preventDefault();
    };
    const onUp = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (LEFT_KEYS.has(k)) heldRef.current.left = false;
      else if (RIGHT_KEYS.has(k)) heldRef.current.right = false;
      else if (BLOCK_KEYS.has(k)) heldRef.current.block = false;
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
    };
  }, []);

  // The game loop.
  useEffect(() => {
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;

    const frame = (ts: number) => {
      const last = lastTsRef.current || ts;
      const dt = Math.min(0.05, (ts - last) / 1000);
      lastTsRef.current = ts;

      const st = stateRef.current;
      if (st) {
        const input: PlayerInput = {
          left: heldRef.current.left,
          right: heldRef.current.right,
          block: heldRef.current.block,
          jump: pendingRef.current.jump,
          punch: pendingRef.current.punch,
          kick: pendingRef.current.kick,
          grapple: pendingRef.current.grapple,
          finisher: pendingRef.current.finisher,
        };
        pendingRef.current = { jump: false, punch: false, kick: false, grapple: false, finisher: false };

        const { state, events } = stepArcade(st, input, dt);
        stateRef.current = state;

        // Entrance theme transitions.
        if (state.phase === 'entrance' && state.entranceSide !== lastEntranceRef.current) {
          lastEntranceRef.current = state.entranceSide;
          stopTheme();
          if (state.entranceSide) {
            const theme = state.entranceSide === 'player' ? PLAYER_THEME : themeFor(match!.opponent.id);
            themeStopRef.current = playSequence(theme.steps, theme.options);
          }
        }
        // Bell when the fight actually starts.
        if (state.phase === 'fight' && lastPhaseRef.current !== 'fight') {
          lastPhaseRef.current = 'fight';
          stopTheme();
          play('bell');
          play('crowdPop');
        }

        for (const ev of events) {
          if (ev.type === 'land') {
            play(ev.kind === 'finisher' ? 'finisher' : ev.kind === 'grapple' ? 'grappleHit' : 'strike');
            // Particles + screen shake on hits
            const victim = ev.by === 'player' ? state.opponent : state.player;
            const particleColor = ev.kind === 'finisher' ? '#f0a020' : '#fff';
            const count = ev.kind === 'finisher' ? 18 : ev.kind === 'grapple' ? 10 : 6;
            spawnHitParticles(particlesRef.current, victim.x, victim.y, particleColor, count);
            // Screen shake
            if (ev.kind === 'finisher') shakeRef.current = { intensity: 14, timer: 0.2 };
            else if (ev.kind === 'grapple') shakeRef.current = { intensity: 7, timer: 0.12 };
            else shakeRef.current = { intensity: 3, timer: 0.06 };
            // Haptic feedback on touch devices
            if (IS_TOUCH && navigator.vibrate) {
              navigator.vibrate(ev.kind === 'finisher' ? 40 : ev.kind === 'grapple' ? 20 : 10);
            }
          } else if (ev.type === 'block') {
            play('grappleMiss');
          } else if (ev.type === 'whiff') {
            play('grappleMiss');
          } else if (ev.type === 'ko') {
            play('crowdPop');
            play(ev.loser === 'opponent' ? 'win' : 'loss');
            shakeRef.current = { intensity: 18, timer: 0.3 };
          }
        }

        // Update particles
        particlesRef.current = updateParticles(particlesRef.current, dt);

        // Update screen shake
        if (shakeRef.current.timer > 0) {
          shakeRef.current.timer -= dt;
          if (shakeRef.current.timer <= 0) shakeRef.current.intensity = 0;
        }

        const entrance = state.phase === 'entrance' && state.entranceSide ? entranceFor(state.entranceSide) : null;
        draw(ctx, state, playerColor, opponentColor, entrance, particlesRef.current, shakeRef.current, dt);

        if (state.outcome && !finishedRef.current) {
          finishedRef.current = true;
          stopTheme();
          const outcome = state.outcome;
          window.setTimeout(() => finishMatch(outcome), 1700);
        }
      }
      rafRef.current = requestAnimationFrame(frame);
    };

    rafRef.current = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matchSceneId, playerColor, opponentColor]);

  // Touch control handlers.
  const hold = useCallback((key: 'left' | 'right' | 'block', down: boolean) => () => {
    heldRef.current[key] = down;
  }, []);
  const tap = useCallback((key: 'jump' | 'punch' | 'kick' | 'grapple' | 'finisher') => () => {
    pendingRef.current[key] = true;
  }, []);

  if (!match) return null;

  const canFinish = stateRef.current ? stateRef.current.player.momentum >= ATTACKS.finisher.needsMomentum : false;

  return (
    <div className={styles.arcade}>
      {stipulation && <div className={styles.stip}>{stipulation}</div>}
      <canvas
        ref={canvasRef}
        width={CANVAS_W}
        height={CANVAS_H}
        className={styles.arcadeCanvas}
        tabIndex={0}
        aria-label={`Arcade match: ${match.player.name} versus ${match.opponent.name}`}
      />
      {/* Keyboard hints — hidden on touch */}
      <div className={styles.arcadeHint}>
        <span><kbd>←</kbd><kbd>→</kbd> Move</span>
        <span><kbd>↑</kbd> Jump</span>
        <span><kbd>↓</kbd> Block</span>
        <span><kbd>J</kbd> Punch</span>
        <span><kbd>K</kbd> Kick</span>
        <span><kbd>L</kbd> Grapple</span>
        <span><kbd>Space</kbd> Finisher</span>
      </div>
      {/* Touch controls — visible on touch devices only (CSS hides on desktop) */}
      <div className={styles.touchControls}>
        {/* D-pad (left side) */}
        <div className={styles.dpad}>
          <button className={`${styles.dpadBtn} ${styles.dpadUp}`}
            onPointerDown={tap('jump')} aria-label="Jump">▲</button>
          <button className={`${styles.dpadBtn} ${styles.dpadLeft}`}
            onPointerDown={hold('left', true)} onPointerUp={hold('left', false)} onPointerLeave={hold('left', false)}
            aria-label="Move left">◀</button>
          <div className={`${styles.dpadBtn} ${styles.dpadCenter}`} />
          <button className={`${styles.dpadBtn} ${styles.dpadRight}`}
            onPointerDown={hold('right', true)} onPointerUp={hold('right', false)} onPointerLeave={hold('right', false)}
            aria-label="Move right">▶</button>
          <button className={`${styles.dpadBtn} ${styles.dpadDown}`}
            onPointerDown={hold('block', true)} onPointerUp={hold('block', false)} onPointerLeave={hold('block', false)}
            aria-label="Block">▼</button>
        </div>
        {/* Attack buttons (right side) */}
        <div className={styles.atkGroup}>
          <button className={`${styles.atkBtn} ${styles.atkPunch}`}
            onPointerDown={tap('punch')} aria-label="Punch">P</button>
          <button className={`${styles.atkBtn} ${styles.atkKick}`}
            onPointerDown={tap('kick')} aria-label="Kick">K</button>
          <button className={`${styles.atkBtn} ${styles.atkGrapple}`}
            onPointerDown={tap('grapple')} aria-label="Grapple">G</button>
          <button className={`${styles.atkBtn} ${styles.atkFinisher} ${!canFinish ? styles.atkDisabled : ''}`}
            onPointerDown={tap('finisher')} aria-label="Finisher">FIN</button>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// Color utilities
// ============================================================================

function darkenColor(hex: string, amount: number): string {
  let r: number, g: number, b: number;
  if (hex.startsWith('#')) {
    r = parseInt(hex.slice(1, 3), 16);
    g = parseInt(hex.slice(3, 5), 16);
    b = parseInt(hex.slice(5, 7), 16);
  } else {
    return hex;
  }
  return `rgb(${Math.round(r * (1 - amount))},${Math.round(g * (1 - amount))},${Math.round(b * (1 - amount))})`;
}

function lightenColor(hex: string, amount: number): string {
  let r: number, g: number, b: number;
  if (hex.startsWith('#')) {
    r = parseInt(hex.slice(1, 3), 16);
    g = parseInt(hex.slice(3, 5), 16);
    b = parseInt(hex.slice(5, 7), 16);
  } else {
    return hex;
  }
  return `rgb(${Math.min(255, Math.round(r + (255 - r) * amount))},${Math.min(255, Math.round(g + (255 - g) * amount))},${Math.min(255, Math.round(b + (255 - b) * amount))})`;
}

// ============================================================================
// Rendering — detailed, muscular side-view wrestlers + polished arcade HUD.
// ============================================================================

function draw(
  ctx: CanvasRenderingContext2D,
  state: ArcadeState,
  pColor: string,
  oColor: string,
  entrance: EntranceInfo | null,
  particles: Particle[],
  shake: { intensity: number; timer: number },
  _dt: number,
) {
  ctx.save();

  // Screen shake offset
  if (shake.intensity > 0 && shake.timer > 0) {
    const ox = (Math.random() - 0.5) * shake.intensity * 2;
    const oy = (Math.random() - 0.5) * shake.intensity * 2;
    ctx.translate(ox, oy);
  }

  drawArena(ctx, state.elapsed);

  const order = state.player.x <= state.opponent.x
    ? [[state.player, pColor], [state.opponent, oColor]]
    : [[state.opponent, oColor], [state.player, pColor]];
  for (const [f, c] of order as [Fighter, string][]) drawWrestler(ctx, f, c, state.elapsed);

  drawParticles(ctx, particles);
  drawHud(ctx, state, pColor, oColor);
  if (entrance) drawEntranceBanner(ctx, entrance);
  drawCenterText(ctx, state);

  ctx.restore();
}

// ============================================================================
// Arena
// ============================================================================

function drawArena(ctx: CanvasRenderingContext2D, t: number) {
  // Dark gradient sky
  const g = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
  g.addColorStop(0, '#120a24');
  g.addColorStop(0.35, '#1a1030');
  g.addColorStop(0.6, '#241a3a');
  g.addColorStop(1, '#0d0a18');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

  // Animated crowd (rows of bobbing heads)
  const crowdRows = [
    { y: 40, count: 60, size: 7, speed: 1.2 },
    { y: 65, count: 55, size: 8, speed: 0.9 },
    { y: 95, count: 50, size: 9, speed: 1.5 },
    { y: 130, count: 45, size: 10, speed: 0.7 },
    { y: 170, count: 40, size: 11, speed: 1.0 },
  ];
  const crowdColors = ['#3a2f55', '#2c2444', '#4a3568', '#352a4a', '#3d2d5a', '#453560'];

  for (const row of crowdRows) {
    for (let i = 0; i < row.count; i++) {
      const spacing = CANVAS_W / row.count;
      const baseX = i * spacing + spacing * 0.5;
      const bobY = Math.sin(t * row.speed + i * 0.7) * 2;
      const ci = (i * 7 + row.y) % crowdColors.length;
      ctx.fillStyle = crowdColors[ci]!;
      ctx.beginPath();
      ctx.arc(baseX, row.y + bobY, row.size * 0.6, 0, Math.PI * 2);
      ctx.fill();
      // Body
      ctx.fillRect(baseX - row.size * 0.4, row.y + bobY + row.size * 0.4, row.size * 0.8, row.size * 0.7);
    }
  }

  // Arena spotlights (subtle cones)
  ctx.save();
  ctx.globalAlpha = 0.04;
  const spot1 = ctx.createRadialGradient(CANVAS_W * 0.3, 0, 10, CANVAS_W * 0.35, GROUND_Y, 300);
  spot1.addColorStop(0, '#f0a020');
  spot1.addColorStop(1, 'transparent');
  ctx.fillStyle = spot1;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  const spot2 = ctx.createRadialGradient(CANVAS_W * 0.7, 0, 10, CANVAS_W * 0.65, GROUND_Y, 300);
  spot2.addColorStop(0, '#e23b3b');
  spot2.addColorStop(1, 'transparent');
  ctx.fillStyle = spot2;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  ctx.restore();

  // Ring mat
  ctx.fillStyle = '#2b2f3a';
  ctx.fillRect(0, GROUND_Y, CANVAS_W, CANVAS_H - GROUND_Y);
  // Mat texture
  ctx.fillStyle = '#303448';
  ctx.fillRect(0, GROUND_Y, CANVAS_W, 4);
  ctx.fillStyle = '#262a34';
  for (let i = 0; i < CANVAS_W; i += 40) {
    ctx.fillRect(i, GROUND_Y + 4, 20, 2);
  }

  // Ring apron line
  ctx.fillStyle = '#c0392b';
  ctx.fillRect(0, GROUND_Y + 30, CANVAS_W, 5);

  // Ring ropes
  ctx.lineWidth = 4;
  for (let r = 0; r < 3; r++) {
    const y = 248 + r * 30;
    const sag = Math.sin(t * 0.5 + r) * 1.5; // subtle rope sway
    ctx.strokeStyle = r === 0 ? '#e2b13b' : r === 1 ? '#d4a020' : '#c89818';
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.quadraticCurveTo(CANVAS_W / 2, y + sag, CANVAS_W, y);
    ctx.stroke();
  }

  // Corner posts (turnbuckle pads)
  // Left post
  ctx.fillStyle = '#c0392b';
  ctx.fillRect(6, 235, 20, GROUND_Y - 235);
  ctx.fillStyle = '#e74c3c';
  roundRect(ctx, 4, 235, 24, 20, 4);
  ctx.fill();
  // Right post
  ctx.fillStyle = '#c0392b';
  ctx.fillRect(CANVAS_W - 26, 235, 20, GROUND_Y - 235);
  ctx.fillStyle = '#e74c3c';
  roundRect(ctx, CANVAS_W - 28, 235, 24, 20, 4);
  ctx.fill();
}

// ============================================================================
// Wrestler rendering — muscular, detailed side-view fighters
// ============================================================================

const SKIN = '#c8956b';
const SKIN_SHADOW = '#a87550';
const HAIR_COLOR = '#1c1a22';

function drawWrestler(ctx: CanvasRenderingContext2D, f: Fighter, color: string, t: number) {
  drawShadow(ctx, f.x, f.y);
  ctx.save();
  ctx.translate(f.x, -f.y);
  ctx.scale(f.facing, 1);

  if (f.state === 'ko') {
    drawKo(ctx, color);
    ctx.restore();
    return;
  }

  const attacking = f.state === 'attack' && f.attack;
  const hit = f.state === 'hit';
  const blocking = f.blocking;
  const walkPhase = f.state === 'walk' ? Math.sin(t * 12) : 0;
  const bob = f.state === 'idle' && !blocking ? Math.sin(t * 4) * 1.5 : 0;
  const lean = hit ? -10 : attacking && f.attack !== 'kick' ? 8 : 0;

  // Hit flash — tint everything bright when just hit
  const flash = hit && f.stunTimer > 0.18;
  const skin = flash ? '#ffe0c0' : SKIN;
  const skinDk = flash ? '#eec8a0' : SKIN_SHADOW;
  const attire = flash ? lightenColor(color, 0.5) : color;
  const attireDk = flash ? lightenColor(color, 0.3) : darkenColor(color, 0.3);
  const bootCol = flash ? '#ccc' : darkenColor(color, 0.45);

  // Body landmarks
  const feetY = GROUND_Y;
  const hipY = feetY - 80 + bob;
  const waistY = feetY - 96 + bob;
  const shoulderY = feetY - 148 + bob;
  const headY = feetY - 174 + bob;

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // ── LEGS ──────────────────────────────────────────────────────────
  const kicking = attacking && f.attack === 'kick';

  if (kicking) {
    const reach = Math.min(1, f.attackElapsed / (ATTACKS.kick.windup + ATTACKS.kick.active));

    // Planted leg
    const kneeX = -8;
    const kneeY = hipY + 38;
    ctx.strokeStyle = attire;
    ctx.lineWidth = 19;
    sline(ctx, -4, hipY, kneeX, kneeY);
    ctx.strokeStyle = skin;
    ctx.lineWidth = 16;
    sline(ctx, kneeX, kneeY, -8, feetY - 20);
    drawBoot(ctx, -8, feetY, bootCol);
    drawKneePad(ctx, kneeX, kneeY, attireDk);

    // Kicking leg
    const kickEndX = 40 + reach * 64;
    const kickEndY = hipY + 4 - reach * 8;
    const kickMidX = kickEndX * 0.45;
    const kickMidY = hipY + 2;
    ctx.strokeStyle = attire;
    ctx.lineWidth = 19;
    sline(ctx, 4, hipY, kickMidX, kickMidY);
    ctx.strokeStyle = skin;
    ctx.lineWidth = 16;
    sline(ctx, kickMidX, kickMidY, kickEndX, kickEndY);
    // Kicking boot (angled)
    ctx.save();
    ctx.translate(kickEndX, kickEndY);
    ctx.rotate(-0.25);
    ctx.fillStyle = bootCol;
    roundRect(ctx, -8, -8, 26, 18, 5);
    ctx.fill();
    ctx.fillStyle = darkenColor(bootCol, 0.3);
    roundRect(ctx, -8, -8, 26, 4, 2);
    ctx.fill();
    ctx.restore();
    drawKneePad(ctx, kickMidX, kickMidY, attireDk);
  } else {
    // Normal walking/standing legs
    const legSpread = 12 + Math.abs(walkPhase) * 10;
    const lFootX = -legSpread + walkPhase * 14;
    const rFootX = legSpread + walkPhase * 14;
    const kneeYbase = hipY + 38;

    // Back leg
    const lKneeX = lFootX * 0.4 - 4;
    ctx.strokeStyle = attire;
    ctx.lineWidth = 19;
    sline(ctx, -6, hipY, lKneeX, kneeYbase);
    ctx.strokeStyle = skin;
    ctx.lineWidth = 16;
    sline(ctx, lKneeX, kneeYbase, lFootX, feetY - 20);
    drawBoot(ctx, lFootX, feetY, bootCol);
    drawKneePad(ctx, lKneeX, kneeYbase, attireDk);

    // Front leg
    const rKneeX = rFootX * 0.4 + 4;
    ctx.strokeStyle = attire;
    ctx.lineWidth = 19;
    sline(ctx, 6, hipY, rKneeX, kneeYbase);
    ctx.strokeStyle = skin;
    ctx.lineWidth = 16;
    sline(ctx, rKneeX, kneeYbase, rFootX, feetY - 20);
    drawBoot(ctx, rFootX, feetY, bootCol);
    drawKneePad(ctx, rKneeX, kneeYbase, attireDk);
  }

  // ── TRUNKS ────────────────────────────────────────────────────────
  ctx.fillStyle = attire;
  ctx.beginPath();
  ctx.moveTo(-20, waistY);
  ctx.lineTo(20, waistY);
  ctx.lineTo(18, hipY + 8);
  ctx.lineTo(-18, hipY + 8);
  ctx.closePath();
  ctx.fill();
  // Belt / waistband
  ctx.fillStyle = attireDk;
  roundRect(ctx, -21, waistY - 3, 42, 9, 3);
  ctx.fill();
  // Belt buckle
  ctx.fillStyle = '#f0a020';
  roundRect(ctx, -5, waistY - 2, 10, 7, 2);
  ctx.fill();

  // ── BACK ARM (drawn before torso for depth) ───────────────────────
  drawArm(ctx, f, color, skin, skinDk, attire, attireDk, t, lean, shoulderY, 'back', flash);

  // ── TORSO (V-taper, muscular) ─────────────────────────────────────
  ctx.save();
  ctx.translate(lean * 0.5, 0);

  // Main torso shape — wide shoulders, narrow waist
  ctx.fillStyle = attire;
  ctx.beginPath();
  ctx.moveTo(-26, shoulderY + 2);
  ctx.lineTo(26, shoulderY + 2);
  ctx.lineTo(18, waistY);
  ctx.lineTo(-18, waistY);
  ctx.closePath();
  ctx.fill();

  // Chest highlight (3D depth)
  ctx.fillStyle = lightenColor(color, 0.15);
  ctx.beginPath();
  ctx.moveTo(-18, shoulderY + 6);
  ctx.lineTo(18, shoulderY + 6);
  ctx.lineTo(14, shoulderY + 30);
  ctx.lineTo(-14, shoulderY + 30);
  ctx.closePath();
  ctx.fill();

  // Muscle definition — subtle lines
  ctx.strokeStyle = attireDk;
  ctx.lineWidth = 1.5;
  ctx.globalAlpha = 0.35;
  // Center chest/ab line
  sline(ctx, 0, shoulderY + 10, 0, waistY - 4);
  // Pec line
  ctx.beginPath();
  ctx.moveTo(-10, shoulderY + 12);
  ctx.quadraticCurveTo(0, shoulderY + 22, 10, shoulderY + 12);
  ctx.stroke();
  // Ab lines
  for (let i = 0; i < 3; i++) {
    const ay = shoulderY + 32 + i * 12;
    if (ay < waistY - 6) {
      sline(ctx, -8, ay, 8, ay);
    }
  }
  ctx.globalAlpha = 1;

  // Shoulder caps (deltoids) — skin-colored circles
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.arc(-24, shoulderY + 6, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = skinDk;
  ctx.beginPath();
  ctx.arc(-24, shoulderY + 6, 12, 0.3, Math.PI - 0.3);
  ctx.fill();

  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.arc(24, shoulderY + 6, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = skinDk;
  ctx.beginPath();
  ctx.arc(24, shoulderY + 6, 12, 0.3, Math.PI - 0.3);
  ctx.fill();

  // Neck
  ctx.fillStyle = skin;
  ctx.fillRect(-7 + lean * 0.3, shoulderY - 8, 14, 12);

  ctx.restore();

  // ── FRONT ARM (drawn after torso for depth) ───────────────────────
  drawArm(ctx, f, color, skin, skinDk, attire, attireDk, t, lean, shoulderY, 'front', flash);

  // ── HEAD ──────────────────────────────────────────────────────────
  const hx = 2 + lean * 0.4;

  // Hair (back of head)
  ctx.fillStyle = flash ? '#555' : HAIR_COLOR;
  ctx.beginPath();
  ctx.arc(hx, headY, 19, 0, Math.PI * 2);
  ctx.fill();

  // Face
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.arc(hx + 2, headY + 1, 16, -1.0, 1.0);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(hx + 1, headY + 2, 15, -0.8, 0.8);
  ctx.fill();

  // Eye
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.ellipse(hx + 9, headY - 2, 4.5, 3.5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Pupil
  ctx.fillStyle = '#1a1a2e';
  ctx.beginPath();
  ctx.arc(hx + 10, headY - 1.5, 2.2, 0, Math.PI * 2);
  ctx.fill();

  // Eyebrow
  ctx.strokeStyle = flash ? '#666' : HAIR_COLOR;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(hx + 5, headY - 7);
  ctx.lineTo(hx + 14, headY - (hit ? 4 : attacking ? 8 : 6));
  ctx.stroke();

  // Mouth
  ctx.lineWidth = 2;
  if (hit) {
    // Grimace
    ctx.fillStyle = '#4a2020';
    ctx.beginPath();
    ctx.ellipse(hx + 8, headY + 8, 5, 3.5, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (attacking) {
    // Determined
    ctx.strokeStyle = '#5a3020';
    ctx.beginPath();
    ctx.moveTo(hx + 5, headY + 7);
    ctx.lineTo(hx + 13, headY + 6);
    ctx.stroke();
  } else {
    // Neutral
    ctx.strokeStyle = '#7a5040';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(hx + 6, headY + 7);
    ctx.lineTo(hx + 12, headY + 7);
    ctx.stroke();
  }

  // Ear
  ctx.fillStyle = skinDk;
  ctx.beginPath();
  ctx.arc(hx - 12, headY + 1, 4, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

// ── Arms helper ─────────────────────────────────────────────────────

function drawArm(
  ctx: CanvasRenderingContext2D,
  f: Fighter,
  _color: string,
  skin: string,
  _skinDk: string,
  attire: string,
  _attireDk: string,
  _t: number,
  lean: number,
  shoulderY: number,
  which: 'front' | 'back',
  flash: boolean,
) {
  const attacking = f.state === 'attack' && f.attack;
  const hit = f.state === 'hit';
  const blocking = f.blocking;
  const kicking = attacking && f.attack === 'kick';

  const profile = attacking && f.attack ? ATTACKS[f.attack] : null;
  let ext = 0;
  if (profile) ext = Math.min(1, f.attackElapsed / Math.max(0.001, profile.windup + profile.active));

  // Arm anchor (shoulder joint)
  const sx = which === 'front' ? 22 + lean * 0.4 : -22 + lean * 0.4;
  const sy = shoulderY + 8;

  // Arm thickness
  const upperW = 15;
  const foreW = 13;
  const gloveR = 10;

  if (blocking) {
    // Guard up — forearms crossed in front
    if (which === 'front') {
      ctx.strokeStyle = skin;
      ctx.lineWidth = upperW;
      sline(ctx, sx, sy, 6, shoulderY - 6);
      ctx.lineWidth = foreW;
      sline(ctx, 6, shoulderY - 6, 16, shoulderY + 10);
      // Wrist tape
      ctx.strokeStyle = attire;
      ctx.lineWidth = foreW + 2;
      sline(ctx, 13, shoulderY + 6, 16, shoulderY + 10);
      drawGlove(ctx, 16, shoulderY + 10, gloveR, attire, flash);
    } else {
      ctx.strokeStyle = skin;
      ctx.lineWidth = upperW;
      sline(ctx, sx, sy, -2, shoulderY - 10);
      ctx.lineWidth = foreW;
      sline(ctx, -2, shoulderY - 10, 12, shoulderY + 4);
      ctx.strokeStyle = attire;
      ctx.lineWidth = foreW + 2;
      sline(ctx, 9, shoulderY, 12, shoulderY + 4);
      drawGlove(ctx, 12, shoulderY + 4, gloveR - 1, attire, flash);
    }
  } else if (attacking && f.attack === 'punch') {
    if (which === 'front') {
      // Punching arm extends forward
      const elbowX = 18 + ext * 14;
      const elbowY = shoulderY + 6;
      const handX = 28 + ext * 44;
      const handY = shoulderY + 3;
      ctx.strokeStyle = skin;
      ctx.lineWidth = upperW;
      sline(ctx, sx, sy, elbowX, elbowY);
      ctx.lineWidth = foreW;
      sline(ctx, elbowX, elbowY, handX, handY);
      ctx.strokeStyle = attire;
      ctx.lineWidth = foreW + 2;
      sline(ctx, handX - 12, handY, handX - 5, handY);
      drawGlove(ctx, handX, handY, gloveR + 1, attire, flash);
    } else {
      // Rear arm stays guarded
      ctx.strokeStyle = skin;
      ctx.lineWidth = upperW - 2;
      sline(ctx, sx, sy, sx + 4, shoulderY + 26);
      ctx.lineWidth = foreW - 2;
      sline(ctx, sx + 4, shoulderY + 26, sx + 6, shoulderY + 40);
      drawGlove(ctx, sx + 6, shoulderY + 40, gloveR - 1, attire, flash);
    }
  } else if (attacking && (f.attack === 'grapple' || f.attack === 'finisher')) {
    const reach = f.attack === 'finisher' ? 56 : 42;
    if (which === 'front') {
      const hx = 20 + ext * reach;
      const hy = shoulderY - 6 - ext * 10;
      ctx.strokeStyle = skin;
      ctx.lineWidth = upperW;
      sline(ctx, sx, sy, hx * 0.55, hy + 6);
      ctx.lineWidth = foreW;
      sline(ctx, hx * 0.55, hy + 6, hx, hy);
      drawGlove(ctx, hx, hy, gloveR, attire, flash);
    } else {
      const hx = 16 + ext * reach;
      const hy = shoulderY + 18 + ext * 8;
      ctx.strokeStyle = skin;
      ctx.lineWidth = upperW - 2;
      sline(ctx, sx, sy, hx * 0.5, hy - 4);
      ctx.lineWidth = foreW - 2;
      sline(ctx, hx * 0.5, hy - 4, hx, hy);
      drawGlove(ctx, hx, hy, gloveR - 1, attire, flash);
    }
  } else if (kicking) {
    // Arms out for balance
    if (which === 'front') {
      ctx.strokeStyle = skin;
      ctx.lineWidth = upperW;
      sline(ctx, sx, sy, 12, shoulderY - 4);
      ctx.lineWidth = foreW;
      sline(ctx, 12, shoulderY - 4, 6, shoulderY + 8);
      drawGlove(ctx, 6, shoulderY + 8, gloveR, attire, flash);
    } else {
      ctx.strokeStyle = skin;
      ctx.lineWidth = upperW - 2;
      sline(ctx, sx, sy, -28, shoulderY - 2);
      ctx.lineWidth = foreW - 2;
      sline(ctx, -28, shoulderY - 2, -32, shoulderY + 12);
      drawGlove(ctx, -32, shoulderY + 12, gloveR - 1, attire, flash);
    }
  } else if (hit) {
    // Arms flung back
    if (which === 'front') {
      ctx.strokeStyle = skin;
      ctx.lineWidth = upperW;
      sline(ctx, sx, sy, 28, shoulderY - 14);
      ctx.lineWidth = foreW;
      sline(ctx, 28, shoulderY - 14, 20, shoulderY - 24);
      drawGlove(ctx, 20, shoulderY - 24, gloveR, attire, flash);
    } else {
      ctx.strokeStyle = skin;
      ctx.lineWidth = upperW - 2;
      sline(ctx, sx, sy, -6, shoulderY - 18);
      ctx.lineWidth = foreW - 2;
      sline(ctx, -6, shoulderY - 18, 6, shoulderY - 26);
      drawGlove(ctx, 6, shoulderY - 26, gloveR - 1, attire, flash);
    }
  } else {
    // IDLE — arms at sides, gentle sway
    if (which === 'front') {
      ctx.strokeStyle = skin;
      ctx.lineWidth = upperW;
      sline(ctx, sx, sy, 26, shoulderY + 30);
      ctx.lineWidth = foreW;
      sline(ctx, 26, shoulderY + 30, 22, shoulderY + 46);
      drawGlove(ctx, 22, shoulderY + 46, gloveR, attire, flash);
    } else {
      ctx.strokeStyle = skin;
      ctx.lineWidth = upperW - 2;
      sline(ctx, sx, sy, -20, shoulderY + 28);
      ctx.lineWidth = foreW - 2;
      sline(ctx, -20, shoulderY + 28, -16, shoulderY + 44);
      drawGlove(ctx, -16, shoulderY + 44, gloveR - 1, attire, flash);
    }
  }
}

// ── Body part helpers ───────────────────────────────────────────────

function drawBoot(ctx: CanvasRenderingContext2D, x: number, feetY: number, color: string) {
  ctx.fillStyle = color;
  // Boot shaft
  roundRect(ctx, x - 12, feetY - 24, 24, 26, 5);
  ctx.fill();
  // Boot sole (slightly wider)
  ctx.fillStyle = darkenColor(color, 0.4);
  roundRect(ctx, x - 14, feetY - 2, 28, 6, 2);
  ctx.fill();
  // Boot top trim
  ctx.fillStyle = darkenColor(color, 0.2);
  roundRect(ctx, x - 12, feetY - 24, 24, 5, 3);
  ctx.fill();
  // Lace detail
  ctx.strokeStyle = darkenColor(color, 0.5);
  ctx.lineWidth = 1;
  for (let i = 0; i < 3; i++) {
    const ly = feetY - 18 + i * 5;
    sline(ctx, x - 4, ly, x + 4, ly);
  }
}

function drawKneePad(ctx: CanvasRenderingContext2D, x: number, y: number, color: string) {
  ctx.fillStyle = color;
  roundRect(ctx, x - 8, y - 7, 16, 14, 4);
  ctx.fill();
}

function drawGlove(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, flash: boolean) {
  // Outer glove
  ctx.fillStyle = flash ? '#fff' : color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  // Inner highlight
  ctx.fillStyle = flash ? '#eee' : lightenColor(color, 0.3);
  ctx.beginPath();
  ctx.arc(x - 1, y - 1, r * 0.55, 0, Math.PI * 2);
  ctx.fill();
}

function drawKo(ctx: CanvasRenderingContext2D, color: string) {
  ctx.save();
  ctx.translate(0, GROUND_Y - 14);

  // Body lying face-down
  ctx.fillStyle = color;
  roundRect(ctx, -50, -4, 86, 22, 8);
  ctx.fill();
  // Chest highlight
  ctx.fillStyle = lightenColor(color, 0.15);
  roundRect(ctx, -44, -2, 40, 10, 4);
  ctx.fill();

  // Head (face-down)
  ctx.fillStyle = SKIN;
  ctx.beginPath();
  ctx.arc(46, 4, 16, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = HAIR_COLOR;
  ctx.beginPath();
  ctx.arc(46, 2, 16, Math.PI, 0);
  ctx.fill();

  // Legs splayed
  ctx.strokeStyle = color;
  ctx.lineWidth = 16;
  ctx.lineCap = 'round';
  sline(ctx, -44, 8, -66, -10);
  sline(ctx, -44, 8, -66, 26);
  // Boots
  ctx.fillStyle = darkenColor(color, 0.45);
  roundRect(ctx, -78, -16, 18, 14, 3);
  ctx.fill();
  roundRect(ctx, -78, 22, 18, 14, 3);
  ctx.fill();

  // Arms splayed
  ctx.strokeStyle = SKIN;
  ctx.lineWidth = 12;
  sline(ctx, 30, -4, 50, -20);
  sline(ctx, 30, 16, 50, 28);
  drawGlove(ctx, 50, -20, 8, color, false);
  drawGlove(ctx, 50, 28, 8, color, false);

  ctx.restore();
}

function drawShadow(ctx: CanvasRenderingContext2D, x: number, height: number) {
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  const scale = Math.max(0.4, 1 - height / 220);
  ctx.beginPath();
  ctx.ellipse(x, GROUND_Y + 6, 48 * scale, 10 * scale, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// ============================================================================
// HUD — HP bars, momentum, names
// ============================================================================

function drawHud(ctx: CanvasRenderingContext2D, state: ArcadeState, pColor: string, oColor: string) {
  hpBar(ctx, 24, 24, false, state.player, pColor, state.elapsed);
  hpBar(ctx, CANVAS_W - 24 - 360, 24, true, state.opponent, oColor, state.elapsed);

  // Momentum pips
  const momCount = ATTACKS.finisher.needsMomentum;
  for (let i = 0; i < momCount; i++) {
    const on = state.player.momentum > i;
    const cx = 34 + i * 24;
    const cy = 80;
    if (on) {
      // Glowing pip
      ctx.fillStyle = 'rgba(240,160,32,0.3)';
      ctx.beginPath();
      ctx.arc(cx, cy, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f0a020';
      ctx.beginPath();
      ctx.arc(cx, cy, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(cx - 2, cy - 2, 3, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.beginPath();
      ctx.arc(cx, cy, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.2)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cx, cy, 8, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  if (state.player.momentum >= momCount) {
    ctx.fillStyle = '#f0a020';
    ctx.font = 'bold 14px Inter, sans-serif';
    const tx = 34 + momCount * 24 + 8;
    // Pulse the text
    const pulse = 0.7 + Math.sin(state.elapsed * 6) * 0.3;
    ctx.globalAlpha = pulse;
    ctx.fillText('⚡ FINISHER READY!', tx, 85);
    ctx.globalAlpha = 1;
  }
}

function hpBar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rightAligned: boolean,
  f: Fighter,
  color: string,
  t: number,
) {
  const w = 360;
  const h = 28;
  const pct = Math.max(0, f.hp / f.maxHp);
  const danger = pct <= 0.25 && pct > 0;

  // Outer frame
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  roundRect(ctx, x - 4, y - 4, w + 8, h + 8, 8);
  ctx.fill();

  // Track
  ctx.fillStyle = '#15161c';
  roundRect(ctx, x, y, w, h, 5);
  ctx.fill();

  // Fill
  const fillW = w * pct;
  const barColor = danger ? (Math.sin(t * 12) > 0 ? '#ff3333' : '#cc0000') : color;
  if (fillW > 0) {
    if (rightAligned) {
      roundRect(ctx, x + w - fillW, y, fillW, h, 5);
    } else {
      roundRect(ctx, x, y, fillW, h, 5);
    }
    ctx.fillStyle = barColor;
    ctx.fill();

    // Highlight stripe on top of HP bar
    ctx.fillStyle = 'rgba(255,255,255,0.15)';
    if (rightAligned) {
      roundRect(ctx, x + w - fillW, y + 2, fillW, h * 0.35, 3);
    } else {
      roundRect(ctx, x, y + 2, fillW, h * 0.35, 3);
    }
    ctx.fill();
  }

  // Danger pulse glow
  if (danger) {
    ctx.save();
    ctx.globalAlpha = 0.15 + Math.sin(t * 10) * 0.1;
    ctx.shadowColor = '#ff0000';
    ctx.shadowBlur = 16;
    roundRect(ctx, x, y, w, h, 5);
    ctx.fill();
    ctx.restore();
  }

  // Name label
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 15px Inter, sans-serif';
  ctx.textAlign = rightAligned ? 'right' : 'left';
  ctx.fillText(f.name.toUpperCase(), rightAligned ? x + w : x, y - 8);

  // HP percentage
  ctx.font = '12px Inter, sans-serif';
  ctx.fillStyle = danger ? '#ff6b5b' : 'rgba(255,255,255,0.6)';
  const pctText = `${Math.round(pct * 100)}%`;
  ctx.textAlign = rightAligned ? 'left' : 'right';
  ctx.fillText(pctText, rightAligned ? x : x + w, y - 8);

  ctx.textAlign = 'left';
}

// ============================================================================
// Entrance banner
// ============================================================================

function drawEntranceBanner(ctx: CanvasRenderingContext2D, info: EntranceInfo) {
  const y = CANVAS_H - 120;

  ctx.save();
  // Banner background
  ctx.fillStyle = 'rgba(0,0,0,0.75)';
  ctx.fillRect(0, y, CANVAS_W, 90);

  // Colored accent bar
  ctx.fillStyle = info.color;
  ctx.fillRect(0, y, 8, 90);
  ctx.fillRect(0, y, CANVAS_W, 3);
  ctx.fillRect(0, y + 87, CANVAS_W, 3);

  // "NOW ENTERING" label
  ctx.textAlign = 'left';
  ctx.fillStyle = '#f0a020';
  ctx.font = 'bold 14px Inter, sans-serif';
  ctx.letterSpacing = '3px';
  ctx.fillText('NOW ENTERING', 32, y + 28);
  ctx.letterSpacing = '0px';

  // Wrestler name
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 36px Inter, system-ui, sans-serif';
  ctx.fillText(info.name.toUpperCase(), 32, y + 68);

  // Tagline
  ctx.fillStyle = '#cfd2da';
  ctx.font = 'italic 15px Inter, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(info.tagline, CANVAS_W - 24, y + 54);

  ctx.restore();
}

// ============================================================================
// Center text (countdown, K.O.)
// ============================================================================

function drawCenterText(ctx: CanvasRenderingContext2D, state: ArcadeState) {
  let text = '';
  let color = '#fff';
  if (state.phase === 'fight' && state.startCountdown > 0) {
    text = state.startCountdown > 0.55 ? 'READY?' : 'FIGHT!';
    color = state.startCountdown > 0.55 ? '#f0a020' : '#3bd17a';
  } else if (state.outcome === 'win') {
    text = 'K.O. — WINNER!';
    color = '#3bd17a';
  } else if (state.outcome === 'loss') {
    text = 'K.O. — YOU LOSE';
    color = '#ff6b5b';
  }
  if (!text) return;

  ctx.save();
  ctx.textAlign = 'center';
  ctx.font = 'bold 58px Inter, system-ui, sans-serif';

  // Drop shadow
  ctx.lineWidth = 8;
  ctx.strokeStyle = 'rgba(0,0,0,0.8)';
  ctx.strokeText(text, CANVAS_W / 2, CANVAS_H / 2);

  // Glow
  ctx.shadowColor = color;
  ctx.shadowBlur = 20;
  ctx.fillStyle = color;
  ctx.fillText(text, CANVAS_W / 2, CANVAS_H / 2);
  ctx.shadowBlur = 0;

  ctx.restore();
}

// ============================================================================
// Geometry helpers
// ============================================================================

function sline(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

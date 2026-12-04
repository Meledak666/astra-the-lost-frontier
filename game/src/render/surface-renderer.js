// Surface renderer: top-down arenas with camera follow, rover, landmarks
// and collectibles. One renderer, one palette per biome — every planet
// looks like its own place. All art is drawn from code.

import { ARENA } from '../systems/rover-system.js';
import { SITES, nodeById } from '../data/star-system.js';

function mulberry32(seed) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Per-biome look: background gradient, decoration colours, ambient wash.
const BIOMES = {
  ice: {
    bg: ['#0a2036', '#0d2c46'],
    rock: '#5a6d80',
    accent: '#9fdcff',
    wash: 'rgba(120, 255, 210, 0.10)',
  },
  volcanic: {
    bg: ['#1a0b08', '#2b120a'],
    rock: '#4a3428',
    accent: '#ff7a3c',
    wash: 'rgba(255, 110, 40, 0.12)',
  },
  ocean: {
    bg: ['#062a2a', '#0a3a3a'],
    rock: '#3a5a5a',
    accent: '#4fd8c8',
    wash: 'rgba(79, 216, 200, 0.08)',
  },
  desert: {
    bg: ['#2b1408', '#3d1e0c'],
    rock: '#6b4a30',
    accent: '#c98a4a',
    wash: 'rgba(201, 138, 74, 0.10)',
  },
  crystal: {
    bg: ['#140a24', '#1e1233'],
    rock: '#4a3a6b',
    accent: '#c9a8ff',
    wash: 'rgba(201, 168, 255, 0.10)',
  },
  anomaly: {
    bg: ['#0a0a18', '#141428'],
    rock: '#3a3a5a',
    accent: '#8a8aff',
    wash: 'rgba(138, 138, 255, 0.08)',
  },
};

// Deterministic decoration per biome: rocks and accent shards.
const DECOR = {};
for (const [biome, pal] of Object.entries(BIOMES)) {
  const rand = mulberry32(biome.length * 7919 + 4242);
  const items = [];
  for (let i = 0; i < 90; i++) {
    items.push({
      x: rand() * ARENA.width,
      y: rand() * ARENA.height,
      r: 3 + rand() * 9,
      kind: rand() < 0.5 ? 'rock' : 'accent',
      a: 0.25 + rand() * 0.5,
    });
  }
  DECOR[biome] = { palette: pal, items };
}

// Far parallax layer: dim stars that drift at half the camera speed, so
// the arena feels deep instead of flat. Seeded once, shared by biomes.
const FAR_STARS = [];
{
  const rand = mulberry32(777);
  for (let i = 0; i < 46; i++) {
    FAR_STARS.push({ x: rand() * ARENA.width, y: rand() * ARENA.height, r: 0.7 + rand() * 1.1, a: 0.15 + rand() * 0.3 });
  }
}

// Rover dust/ice puffs: a tiny pooled particle set (max 24), spawned
// only while the rover is driving. Visual only — no gameplay state.
const PARTICLES = [];
let lastParticleTime = 0;

export function drawSurface(ctx, state, timeMs, view) {
  const { scale } = view;
  const canvas = ctx.canvas;
  const node = nodeById(state.rover.planetId);
  const biome = node?.biome ?? 'ice';
  const pal = BIOMES[biome] ?? BIOMES.ice;
  ctx.save();
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const bg = ctx.createLinearGradient(0, 0, 0, canvas.height);
  bg.addColorStop(0, pal.bg[0]);
  bg.addColorStop(1, pal.bg[1]);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Camera follows the rover, clamped to the arena. Viewport is in CSS
  // pixels (the context already scales by devicePixelRatio).
  const vw = window.innerWidth / scale;
  const vh = window.innerHeight / scale;
  const camX = Math.max(0, Math.min(ARENA.width - vw, state.rover.x - vw / 2));
  const camY = Math.max(0, Math.min(ARENA.height - vh, state.rover.y - vh / 2));
  ctx.translate(-camX * scale, -camY * scale);
  ctx.scale(scale, scale);

  // Far parallax stars: drawn at half camera speed (world position +
  // half the camera offset, wrapped over the arena) so the background
  // drifts slower than the ground.
  ctx.save();
  ctx.fillStyle = '#bcd8f0';
  for (const s of FAR_STARS) {
    const px = (((s.x + camX * 0.5) % ARENA.width) + ARENA.width) % ARENA.width;
    const py = (((s.y + camY * 0.5) % ARENA.height) + ARENA.height) % ARENA.height;
    ctx.globalAlpha = s.a;
    ctx.beginPath();
    ctx.arc(px, py, s.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.restore();

  // Ambient wash (aurora, lava glow, mist, dust haze, crystal light).
  const wash = ctx.createLinearGradient(0, 0, 0, 500);
  wash.addColorStop(0, pal.wash);
  wash.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = wash;
  ctx.fillRect(0, 0, ARENA.width, 500);

  // Biome decoration.
  const decor = DECOR[biome];
  for (const d of decor.items) {
    ctx.globalAlpha = d.a;
    if (d.kind === 'rock') {
      ctx.fillStyle = pal.rock;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = pal.accent;
      ctx.beginPath();
      ctx.moveTo(d.x, d.y - d.r);
      ctx.lineTo(d.x + d.r * 0.6, d.y + d.r * 0.6);
      ctx.lineTo(d.x - d.r * 0.6, d.y + d.r * 0.6);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;

  // Arena border.
  ctx.strokeStyle = 'rgba(49, 198, 216, 0.5)';
  ctx.lineWidth = 3;
  ctx.strokeRect(4, 4, ARENA.width - 8, ARENA.height - 8);

  // Landmarks.
  for (const site of Object.values(SITES)) {
    if (site.planetId !== state.rover.planetId) continue;
    drawSite(ctx, site, state, timeMs);
  }

  // Rover.
  drawRover(ctx, state.rover, timeMs);

  // Rover dust/ice puffs: spawn one per frame while driving, fade out.
  const roverSpeed = Math.hypot(state.rover.vx, state.rover.vy);
  if (roverSpeed > 30 && timeMs - lastParticleTime > 50) {
    lastParticleTime = timeMs;
    const back = Math.atan2(state.rover.vy, state.rover.vx) + Math.PI;
    PARTICLES.push({
      x: state.rover.x + Math.cos(back) * 20 + (Math.random() - 0.5) * 10,
      y: state.rover.y + Math.sin(back) * 20 + (Math.random() - 0.5) * 10,
      born: timeMs,
      r: 2.5 + Math.random() * 3,
    });
    if (PARTICLES.length > 24) PARTICLES.shift();
  }
  for (let i = PARTICLES.length - 1; i >= 0; i--) {
    const p = PARTICLES[i];
    const age = timeMs - p.born;
    if (age > 600) {
      PARTICLES.splice(i, 1);
      continue;
    }
    ctx.globalAlpha = 0.35 * (1 - age / 600);
    ctx.fillStyle = pal.accent;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r * (1 + age / 600), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Hazard overlays (drawn in world space so they cover the arena).
  drawHazardOverlay(ctx, state, timeMs, camX, camY, vw, vh);

  ctx.restore();
}

function drawHazardOverlay(ctx, state, timeMs, camX, camY, vw, vh) {
  const h = state.hazard;
  if (!h || h.phase !== 'active') return;
  ctx.save();
  if (h.type === 'dust') {
    // Dust storm: brown fog + drifting streaks, visibility drops.
    ctx.fillStyle = 'rgba(150, 110, 55, 0.26)';
    ctx.fillRect(camX, camY, vw, vh);
    ctx.strokeStyle = 'rgba(220, 180, 110, 0.35)';
    ctx.lineWidth = 2;
    const rand = mulberry32(7);
    for (let i = 0; i < 12; i++) {
      const y = camY + rand() * vh;
      const x0 = camX + ((timeMs / 8 + i * 173) % (vw + 200)) - 100;
      ctx.beginPath();
      ctx.moveTo(x0, y);
      ctx.lineTo(x0 + 90, y + 8);
      ctx.stroke();
    }
  } else if (h.type === 'tide') {
    ctx.fillStyle = 'rgba(49, 198, 216, 0.12)';
    ctx.fillRect(camX, camY, vw, vh);
  } else if (h.type === 'heat') {
    const g = ctx.createRadialGradient(
      state.rover.x, state.rover.y, 60, state.rover.x, state.rover.y, 420,
    );
    g.addColorStop(0, 'rgba(255, 110, 40, 0)');
    g.addColorStop(1, 'rgba(255, 110, 40, 0.20)');
    ctx.fillStyle = g;
    ctx.fillRect(camX, camY, vw, vh);
  }
  ctx.restore();
}

function drawSite(ctx, site, state, timeMs) {
  const unlocked = state.sitesUnlocked[site.id];
  const found = state.discoveries.includes(site.discoveryId);
  const pulse = 1 + 0.08 * Math.sin(timeMs / 400);
  ctx.save();
  ctx.translate(site.x, site.y);
  if (!unlocked) {
    // Undiscovered site: faint question mark shimmer.
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = '#9fc3d8';
    ctx.font = 'bold 34px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('?', 0, 0);
    ctx.restore();
    return;
  }
  // Interaction radius ring.
  ctx.strokeStyle = found ? 'rgba(80, 220, 160, 0.5)' : 'rgba(49, 198, 216, 0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, site.radius * pulse, 0, Math.PI * 2);
  ctx.stroke();
  drawSiteArt(ctx, site, found, timeMs);
  ctx.fillStyle = '#e8f4ff';
  ctx.font = 'bold 14px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText(site.name + (found ? ' ✓' : ''), 0, site.radius + 6);
  ctx.restore();
}

// One distinct silhouette per site kind, so every landmark reads as its
// own thing at a glance (G4 will refine; the shapes are already distinct).
function drawSiteArt(ctx, site, found, timeMs) {
  const core = found ? '#50dca0' : '#ffe08a';
  switch (site.art) {
    case 'beacon': {
      ctx.fillStyle = '#7fb6d9';
      ctx.beginPath();
      ctx.moveTo(0, -34);
      ctx.lineTo(16, 18);
      ctx.lineTo(-16, 18);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = core;
      ctx.beginPath();
      ctx.arc(0, -6, 8 + 2 * Math.sin(timeMs / 300), 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'archive': {
      ctx.fillStyle = '#8a9ab0';
      ctx.beginPath();
      ctx.roundRect(-20, -18, 40, 36, 4);
      ctx.fill();
      ctx.strokeStyle = core;
      ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.moveTo(-13, -8 + i * 8);
        ctx.lineTo(13, -8 + i * 8);
        ctx.stroke();
      }
      break;
    }
    case 'vent': {
      ctx.fillStyle = '#3a2620';
      ctx.beginPath();
      ctx.ellipse(0, 8, 26, 14, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = found ? '#50dca0' : '#ff7a3c';
      ctx.beginPath();
      ctx.arc(0, 2, 10 + 2 * Math.sin(timeMs / 250), 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'lichen': {
      ctx.fillStyle = found ? '#6fb98f' : '#7fd67a';
      for (const [dx, dy, r] of [[-12, 6, 9], [0, -6, 11], [12, 8, 8]]) {
        ctx.beginPath();
        ctx.arc(dx, dy, r, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'ember': {
      ctx.fillStyle = found ? '#6fb98f' : '#ff9a4a';
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(i * 16, 16);
        ctx.lineTo(i * 16 + 7, -20 - Math.abs(i) * -6);
        ctx.lineTo(i * 16 + 14, 16);
        ctx.closePath();
        ctx.fill();
      }
      break;
    }
    case 'pool': {
      ctx.fillStyle = 'rgba(79, 216, 200, 0.5)';
      ctx.beginPath();
      ctx.ellipse(0, 0, 30, 18, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = core;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 0, (18 + 3 * Math.sin(timeMs / 400)), 10, 0, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }
    case 'spore': {
      ctx.fillStyle = found ? '#50dca0' : '#7ff2e2';
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * 16, Math.sin(a) * 12, 4 + 1.5 * Math.sin(timeMs / 300 + i), 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'pearl': {
      ctx.fillStyle = found ? '#b8e8c8' : '#f4e8ff';
      ctx.beginPath();
      ctx.arc(0, 0, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.beginPath();
      ctx.arc(-4, -5, 4, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'relay': {
      ctx.strokeStyle = '#dfeefc';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, 16);
      ctx.lineTo(0, -8);
      ctx.stroke();
      ctx.fillStyle = found ? '#50dca0' : '#9fdcff';
      ctx.beginPath();
      ctx.arc(0, -12, 12, Math.PI, 0);
      ctx.fill();
      break;
    }
    case 'orchid': {
      ctx.fillStyle = found ? '#8fd67a' : '#c98aff';
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
        ctx.beginPath();
        ctx.ellipse(Math.cos(a) * 12, Math.sin(a) * 12, 9, 5, a, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = core;
      ctx.beginPath();
      ctx.arc(0, 0, 5, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'wreck': {
      ctx.fillStyle = '#6b7a8a';
      ctx.save();
      ctx.rotate(0.5);
      ctx.beginPath();
      ctx.roundRect(-22, -9, 44, 18, 4);
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = core;
      ctx.beginPath();
      ctx.arc(10, -10, 5, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'probe': {
      ctx.fillStyle = '#b8c8d8';
      ctx.beginPath();
      ctx.roundRect(-14, -12, 28, 20, 4);
      ctx.fill();
      ctx.strokeStyle = '#dfeefc';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-8, 8);
      ctx.lineTo(-14, 18);
      ctx.moveTo(8, 8);
      ctx.lineTo(14, 18);
      ctx.moveTo(0, -12);
      ctx.lineTo(0, -22);
      ctx.stroke();
      ctx.fillStyle = core;
      ctx.beginPath();
      ctx.arc(0, -24, 4, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'vein': {
      ctx.strokeStyle = found ? '#6fb98f' : '#c9a8ff';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(-18, 14);
      ctx.lineTo(-4, -6);
      ctx.lineTo(10, 8);
      ctx.lineTo(20, -12);
      ctx.stroke();
      break;
    }
    case 'cave': {
      ctx.fillStyle = '#241a33';
      ctx.beginPath();
      ctx.arc(0, 0, 20, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = core;
      ctx.beginPath();
      ctx.arc(0, 2, 6, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    default: {
      // Crystal cluster (fallback).
      ctx.fillStyle = found ? '#6fb98f' : '#9fdcff';
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(i * 16, 16);
        ctx.lineTo(i * 16 + 7, -18 - Math.abs(i) * -6);
        ctx.lineTo(i * 16 + 14, 16);
        ctx.closePath();
        ctx.fill();
      }
    }
  }
}

function drawRover(ctx, rover, timeMs) {
  ctx.save();
  ctx.translate(rover.x, rover.y);
  ctx.rotate(rover.angle);
  // Shadow.
  ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.beginPath();
  ctx.ellipse(2, 4, 24, 15, 0, 0, Math.PI * 2);
  ctx.fill();
  // Tracks.
  ctx.fillStyle = '#2c3e50';
  ctx.fillRect(-20, -16, 40, 8);
  ctx.fillRect(-20, 8, 40, 8);
  // Body.
  ctx.fillStyle = '#e6a34a';
  ctx.beginPath();
  ctx.roundRect(-18, -11, 36, 22, 5);
  ctx.fill();
  // Mast + dish.
  ctx.strokeStyle = '#dfeefc';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(6, -8);
  ctx.lineTo(10, -20);
  ctx.stroke();
  ctx.fillStyle = '#31c6d8';
  ctx.beginPath();
  ctx.arc(12, -22, 4, 0, Math.PI * 2);
  ctx.fill();
  // Headlight cone when moving.
  const speed = Math.hypot(rover.vx, rover.vy);
  if (speed > 30) {
    ctx.fillStyle = 'rgba(255, 240, 180, 0.12)';
    ctx.beginPath();
    ctx.moveTo(18, -8);
    ctx.lineTo(90, -26);
    ctx.lineTo(90, 26);
    ctx.lineTo(18, 8);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

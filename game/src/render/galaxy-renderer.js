// Galaxy renderer: procedural starfield, nebula, routes, planet nodes and
// the ship. All art is drawn from code — no image assets.

import { MAP_WIDTH, MAP_HEIGHT, NODES, ROUTES } from '../data/star-system.js';
import { isNodeUnlocked } from '../systems/navigation-system.js';

// Deterministic starfield (seeded so the map looks the same every load).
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

const STARS = [];
{
  const rand = mulberry32(1337);
  for (let i = 0; i < 220; i++) {
    STARS.push({
      x: rand() * MAP_WIDTH,
      y: rand() * MAP_HEIGHT,
      r: 0.6 + rand() * 1.8,
      a: 0.25 + rand() * 0.75,
      tw: rand() * Math.PI * 2,
    });
  }
}

const NEBULAE = [
  { x: 1250, y: 180, r: 260, color: '49, 198, 216' },
  { x: 250, y: 750, r: 300, color: '120, 90, 200' },
  { x: 800, y: 120, r: 200, color: '230, 163, 74' },
];

// Far star layer: dimmer, slower, smaller — depth behind the main stars.
const FAR_STARS = [];
{
  const rand = mulberry32(4242);
  for (let i = 0; i < 70; i++) {
    FAR_STARS.push({
      x: rand() * MAP_WIDTH,
      y: rand() * MAP_HEIGHT,
      r: 0.4 + rand() * 0.7,
      a: 0.12 + rand() * 0.25,
    });
  }
}

export function drawGalaxy(ctx, state, timeMs, view) {
  const { scale, ox, oy } = view;
  ctx.save();
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  // Deep space background.
  const bg = ctx.createLinearGradient(0, 0, 0, ctx.canvas.height);
  bg.addColorStop(0, '#061321');
  bg.addColorStop(1, '#071827');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);

  ctx.translate(ox, oy);
  ctx.scale(scale, scale);

  for (const n of NEBULAE) {
    const g = ctx.createRadialGradient(n.x, n.y, 0, n.x, n.y, n.r);
    g.addColorStop(0, `rgba(${n.color},0.14)`);
    g.addColorStop(1, `rgba(${n.color},0)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
    ctx.fill();
  }

  for (const s of FAR_STARS) {
    ctx.globalAlpha = s.a;
    ctx.fillStyle = '#cfe6ff';
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  for (const s of STARS) {
    const twinkle = 0.7 + 0.3 * Math.sin(timeMs / 900 + s.tw);
    ctx.globalAlpha = s.a * twinkle;
    ctx.fillStyle = '#dfefff';
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Routes.
  ctx.strokeStyle = 'rgba(49, 198, 216, 0.45)';
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 8]);
  for (const r of ROUTES) {
    const a = NODES[r.from];
    const b = NODES[r.to];
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // Nodes.
  for (const node of Object.values(NODES)) {
    drawNode(ctx, node, state, timeMs);
  }

  // Ship (with travel animation along the route).
  drawShip(ctx, state, timeMs);
  ctx.restore();
}

function drawNode(ctx, node, state, timeMs) {
  const isCurrent = state.currentNodeId === node.id;
  const locked = node.kind !== 'base' && !isNodeUnlocked(state, node);
  const pulse = 1 + 0.06 * Math.sin(timeMs / 500);
  // Body radius used by the ring and the label placement.
  const bodyR = node.kind === 'planet' ? (node.radius ?? 46) * pulse
    : node.kind === 'anomaly' ? 40 * pulse : 36;
  ctx.save();
  if (locked) ctx.globalAlpha = 0.45;
  if (node.kind === 'base') {
    ctx.save();
    ctx.translate(node.x, node.y);
    ctx.strokeStyle = '#e6a34a';
    ctx.lineWidth = 3;
    ctx.strokeRect(-26, -26, 52, 52);
    ctx.fillStyle = '#0d2436';
    ctx.fillRect(-26, -26, 52, 52);
    ctx.fillStyle = '#e6a34a';
    ctx.font = 'bold 15px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('BASE', 0, 1);
    ctx.restore();
  } else if (node.kind === 'anomaly') {
    // The Silent Array: concentric geometric rings around a dim star.
    const r = 40 * pulse;
    ctx.strokeStyle = '#8a8aff';
    ctx.lineWidth = 2;
    for (const rr of [r * 0.5, r * 0.8, r * 1.1]) {
      ctx.beginPath();
      ctx.arc(node.x, node.y, rr, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = '#e8e8ff';
    ctx.beginPath();
    ctx.arc(node.x, node.y, 8, 0, Math.PI * 2);
    ctx.fill();
    // Diamond marker.
    ctx.strokeStyle = '#c9c9ff';
    ctx.beginPath();
    ctx.moveTo(node.x, node.y - r - 12);
    ctx.lineTo(node.x + 8, node.y - r - 4);
    ctx.lineTo(node.x, node.y - r + 4);
    ctx.lineTo(node.x - 8, node.y - r - 4);
    ctx.closePath();
    ctx.stroke();
  } else {
    drawPlanetBody(ctx, node, timeMs, bodyR);
  }
  ctx.restore();
  // Current-location ring scales with the body.
  if (isCurrent) {
    ctx.strokeStyle = '#31c6d8';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(node.x, node.y, bodyR + 16, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Label sits just below the body, wherever its radius ends.
  ctx.fillStyle = locked ? '#8aa0b0' : '#e8f4ff';
  ctx.font = 'bold 17px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText(node.name + (locked ? ' 🔒' : ''), node.x, node.y + bodyR + 24);
  ctx.font = '13px sans-serif';
  ctx.fillStyle = '#9fc3d8';
  // Locked nodes show a short tag; the full requirement lives in the
  // planet panel (the map label would overflow at this size).
  ctx.fillText(locked ? 'Locked — click for requirement' : (node.tagline ?? ''), node.x, node.y + bodyR + 46);
}

// One body per biome: colour, shading and one signature feature each,
// so the map reads as six different worlds at a glance. G4: each planet
// also gets its own radius, an atmosphere halo and (for Nacre Moon) a
// ring — no two bodies are just a recoloured ball.
function drawPlanetBody(ctx, node, timeMs, r) {
  const palettes = {
    ice: { stops: ['#bfe9ff', '#5fb4e6', '#1d5f8f'], halo: '159, 220, 255', feature: 'aurora' },
    volcanic: { stops: ['#ffd9a0', '#e65a2a', '#4a1408'], halo: '255, 122, 60', feature: 'lava' },
    ocean: { stops: ['#c8fff2', '#3fb8a8', '#0a4a44'], halo: '79, 216, 200', feature: 'waves' },
    desert: { stops: ['#ffd2a0', '#c96a3a', '#5a2410'], halo: '201, 138, 74', feature: 'dunes' },
    crystal: { stops: ['#efe2ff', '#a888e6', '#3a2060'], halo: '201, 168, 255', feature: 'facets' },
  };
  const pal = palettes[node.biome] ?? palettes.ice;
  // Atmosphere halo (drawn first so it glows behind the body).
  const halo = ctx.createRadialGradient(node.x, node.y, r * 0.85, node.x, node.y, r * 1.5);
  halo.addColorStop(0, `rgba(${pal.halo},0.30)`);
  halo.addColorStop(1, `rgba(${pal.halo},0)`);
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(node.x, node.y, r * 1.5, 0, Math.PI * 2);
  ctx.fill();
  const g = ctx.createRadialGradient(node.x - 14, node.y - 14, 6, node.x, node.y, r);
  g.addColorStop(0, pal.stops[0]);
  g.addColorStop(0.55, pal.stops[1]);
  g.addColorStop(1, pal.stops[2]);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(node.x, node.y, r, 0, Math.PI * 2);
  ctx.fill();
  // Terminator shadow.
  ctx.fillStyle = 'rgba(4, 18, 32, 0.45)';
  ctx.beginPath();
  ctx.arc(node.x + 14, node.y + 8, r * 0.92, -0.6, 1.9);
  ctx.fill();
  // Signature feature.
  if (pal.feature === 'aurora') {
    ctx.strokeStyle = 'rgba(120, 255, 210, 0.7)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(node.x, node.y, r + 8, -2.4, -1.2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(230, 245, 255, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(node.x - 24, node.y + 6);
    ctx.lineTo(node.x - 6, node.y - 8);
    ctx.lineTo(node.x + 12, node.y + 10);
    ctx.stroke();
  } else if (pal.feature === 'lava') {
    ctx.strokeStyle = 'rgba(255, 170, 60, 0.85)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(node.x - 26, node.y + 12);
    ctx.lineTo(node.x - 8, node.y - 4);
    ctx.lineTo(node.x + 10, node.y + 14);
    ctx.lineTo(node.x + 26, node.y - 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255, 200, 90, 0.9)';
    ctx.beginPath();
    ctx.arc(node.x + 4, node.y - 16, 4 + Math.sin(timeMs / 300) * 1.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (pal.feature === 'waves') {
    ctx.strokeStyle = 'rgba(220, 255, 248, 0.7)';
    ctx.lineWidth = 2;
    for (const dy of [-12, 2, 16]) {
      ctx.beginPath();
      ctx.arc(node.x, node.y + dy, r * 0.8, 0.3, Math.PI - 0.3);
      ctx.stroke();
    }
    // Cloud swirls: a second, wider arc set so the ocean reads as weather,
    // not just a teal ball.
    ctx.strokeStyle = 'rgba(220, 255, 248, 0.4)';
    ctx.lineWidth = 3;
    for (const dy of [-24, 26]) {
      ctx.beginPath();
      ctx.arc(node.x, node.y + dy, r * 0.55, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
    }
  } else if (pal.feature === 'dunes') {
    ctx.strokeStyle = 'rgba(255, 220, 170, 0.6)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(node.x - r, node.y + 10);
    ctx.quadraticCurveTo(node.x, node.y - 18, node.x + r, node.y + 10);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(node.x - r, node.y + 24);
    ctx.quadraticCurveTo(node.x, node.y - 2, node.x + r, node.y + 24);
    ctx.stroke();
  } else if (pal.feature === 'facets') {
    ctx.strokeStyle = 'rgba(240, 225, 255, 0.75)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(node.x - 18, node.y - 20);
    ctx.lineTo(node.x, node.y + 4);
    ctx.lineTo(node.x + 18, node.y - 20);
    ctx.moveTo(node.x - 26, node.y + 8);
    ctx.lineTo(node.x, node.y - 14);
    ctx.lineTo(node.x + 26, node.y + 8);
    ctx.stroke();
  }
  // Nacre Moon wears a tilted ring — the one body that is not a ball at all.
  if (node.biome === 'crystal') {
    ctx.save();
    ctx.translate(node.x, node.y);
    ctx.rotate(-0.35);
    ctx.strokeStyle = 'rgba(230, 215, 255, 0.55)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.55, r * 0.42, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

function drawShip(ctx, state, timeMs) {
  let x = state.ship.x;
  let y = state.ship.y;
  let angle = state.ship.angle;
  if (state.travel) {
    const t = Math.min(1, (timeMs - state.travel.startedAt) / state.travel.durationMs);
    const eased = t * t * (3 - 2 * t);
    x = state.travel.fromX + (state.travel.toX - state.travel.fromX) * eased;
    y = state.travel.fromY + (state.travel.toY - state.travel.fromY) * eased;
    angle = Math.atan2(state.travel.toY - state.travel.fromY, state.travel.toX - state.travel.fromX);
  }
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  // Travel trail: fading embers behind the ship while it is underway.
  if (state.travel) {
    for (let i = 1; i <= 3; i++) {
      ctx.fillStyle = `rgba(255, 170, 60, ${0.5 - i * 0.13})`;
      ctx.beginPath();
      ctx.arc(-14 - i * 16, 0, 4.5 - i * 0.9, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Thruster flicker.
  const flick = 10 + Math.random() * 8;
  ctx.fillStyle = 'rgba(255, 170, 60, 0.9)';
  ctx.beginPath();
  ctx.moveTo(-14, -5);
  ctx.lineTo(-14 - flick, 0);
  ctx.lineTo(-14, 5);
  ctx.closePath();
  ctx.fill();
  // Hull.
  ctx.fillStyle = '#dfeefc';
  ctx.beginPath();
  ctx.moveTo(20, 0);
  ctx.lineTo(-12, -11);
  ctx.lineTo(-6, 0);
  ctx.lineTo(-12, 11);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#31c6d8';
  ctx.beginPath();
  ctx.arc(4, 0, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

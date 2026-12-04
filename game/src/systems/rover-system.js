// Rover surface gameplay: top-down movement with simple collision against
// arena bounds and landmark radii, plus the nearest interactable query.
// Movement is real physics (velocity + damping), not teleporting.

export const ARENA = { width: 1600, height: 1200 };
export const ROVER_SPEED = 280;
export const ROVER_RADIUS = 18;
export const INTERACT_RANGE = 90;

import { SITES } from '../data/star-system.js';

/** Rover battery: 100 base, 150 with the Rover Survey Kit. Drains only
 * while the rover is actually moving; hitting zero stalls the rover and
 * the game offers Expedition Recovery — never a softlock. */
export function roverBatteryMax(state) {
  return state.upgrades.includes('rover-survey-kit') ? 150 : 100;
}

export function roverInteractRange(state) {
  return state.upgrades.includes('rover-survey-kit') ? 130 : INTERACT_RANGE;
}

export function roverDrainPerSecond(state) {
  return state.upgrades.includes('rover-survey-kit') ? 0.8 : 1.2;
}

/** Drain the battery for dt seconds of driving. Returns true when the
 * battery just hit zero. */
export function drainRoverBattery(state, dt, moving) {
  if (!moving) return false;
  const rover = state.rover;
  if (rover.battery <= 0) return false;
  rover.battery = Math.max(0, rover.battery - roverDrainPerSecond(state) * dt);
  return rover.battery <= 0;
}

export function refillRoverBattery(state) {
  state.rover.battery = roverBatteryMax(state);
}

export function updateRover(state, dt, input, speedMult = 1) {
  const rover = state.rover;
  let ax = 0;
  let ay = 0;
  if (input.left) ax -= 1;
  if (input.right) ax += 1;
  if (input.up) ay -= 1;
  if (input.down) ay += 1;
  const len = Math.hypot(ax, ay);
  if (len > 0) {
    ax /= len;
    ay /= len;
    // NOTE (G3): cruising speed is damping-limited (~131 px/s), below the
    // max-speed cap, so a hazard multiplier on the cap alone never bites.
    // Scale the acceleration as well — tide then really slows the rover.
    rover.vx += ax * ROVER_SPEED * 4 * dt * speedMult;
    rover.vy += ay * ROVER_SPEED * 4 * dt * speedMult;
  }
  // Damping: drift you can see, then a stop.
  rover.vx *= Math.pow(0.0001, dt);
  rover.vy *= Math.pow(0.0001, dt);
  const speed = Math.hypot(rover.vx, rover.vy);
  const maxSpeed = ROVER_SPEED * speedMult;
  if (speed > maxSpeed) {
    rover.vx = (rover.vx / speed) * maxSpeed;
    rover.vy = (rover.vy / speed) * maxSpeed;
  }
  rover.x += rover.vx * dt;
  rover.y += rover.vy * dt;
  rover.x = Math.max(ROVER_RADIUS, Math.min(ARENA.width - ROVER_RADIUS, rover.x));
  rover.y = Math.max(ROVER_RADIUS, Math.min(ARENA.height - ROVER_RADIUS, rover.y));
  if (speed > 10) rover.angle = Math.atan2(rover.vy, rover.vx);
}

export function nearestInteractable(state) {
  const rover = state.rover;
  const range = roverInteractRange(state);
  let best = null;
  let bestDist = Infinity;
  for (const site of Object.values(SITES)) {
    if (site.planetId !== rover.planetId) continue;
    if (!state.sitesUnlocked[site.id]) continue;
    const d = Math.hypot(site.x - rover.x, site.y - rover.y) - site.radius;
    if (d < range && d < bestDist) {
      bestDist = d;
      best = site;
    }
  }
  return best;
}

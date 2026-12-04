// Game loop: fixed-dt update with clamping, then render for the current
// screen. Pauses when the tab is hidden; resumes with a clamped delta so
// the rover never teleports after a tab switch.

import { updateRover, drainRoverBattery } from './systems/rover-system.js';
import { roverInput } from './input-manager.js';
import { completeTravel } from './systems/navigation-system.js';
import { enterRecovery } from './systems/progression-system.js';
import { updateHazard, hazardSpeedMultiplier, hazardExtraDrainPerSecond } from './systems/hazard-system.js';

let lastTime = 0;
let rafId = 0;
let running = false;
let travelCompleteHook = null;

export function startLoop(state, render, onTravelComplete = null) {
  if (running) return;
  running = true;
  travelCompleteHook = onTravelComplete;
  lastTime = performance.now();
  const frame = (now) => {
    if (!running) return;
    const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
    lastTime = now;
    update(state, dt, now);
    render(state, now);
    rafId = requestAnimationFrame(frame);
  };
  rafId = requestAnimationFrame(frame);
}

export function stopLoop() {
  running = false;
  if (rafId) cancelAnimationFrame(rafId);
}

function update(state, dt, now) {
  // Travel animation completion.
  if (state.screen === 'TRAVEL' && state.travel) {
    if (now - state.travel.startedAt >= state.travel.durationMs) {
      completeTravel(state);
      state.screen = 'PLANET_DETAIL';
      if (travelCompleteHook) travelCompleteHook();
    }
    return;
  }
  if (state.screen === 'SURFACE') {
    updateHazard(state, dt);
    updateRover(state, dt, roverInput(), hazardSpeedMultiplier(state));
    // Rover battery drains only while driving. At zero the rover stalls
    // and the expedition is offered recovery — never a softlock.
    const speed = Math.hypot(state.rover.vx, state.rover.vy);
    const moving = speed > 10;
    // A thermal surge drains a stationary rover's battery extra.
    const extra = hazardExtraDrainPerSecond(state, moving);
    if (extra > 0 && state.rover.battery > 0) {
      state.rover.battery = Math.max(0, state.rover.battery - extra * dt);
      if (state.rover.battery <= 0) enterRecovery(state, 'battery');
    }
    if (drainRoverBattery(state, dt, moving)) {
      enterRecovery(state, 'battery');
    }
  }
}

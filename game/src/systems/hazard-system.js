// Surface hazards: one non-violent hazard per new biome (spec §6.3).
// Each hazard cycles warning (4 s) → active (6 s) → calm (12 s), always
// with a warning and a counterplay — never a surprise tax, never a
// softlock. State lives in state.hazard so the HUD, the renderer and
// the game loop all read the same cycle.
//
//  heat (Cinder Vale): during a thermal surge the battery drains 2/s
//    extra — but only while the rover sits still. Counterplay: keep moving.
//  tide (Pelagia): during high tide the rover is slowed to 55% speed in
//    the shallows. Counterplay: cross open ground during low tide.
//  dust (Morrow-9): during a dust storm interaction is blocked (the
//    rover cannot see the landmarks). Counterplay: wait it out — the
//    storm always passes, and nothing is lost.

export const HAZARDS = {
  'cinder-vale': { type: 'heat', name: 'Thermal surge' },
  'pelagia': { type: 'tide', name: 'High tide' },
  'morrow-9': { type: 'dust', name: 'Dust storm' },
};

const PHASE_TIMES = { warning: 4, active: 6, calm: 12 };

export function hazardFor(planetId) {
  return HAZARDS[planetId] ?? null;
}

/** Advance the hazard cycle for the current surface. Call once per frame
 * from the game loop; returns the live hazard state (or null). */
export function updateHazard(state, dt) {
  const def = state.screen === 'SURFACE' ? hazardFor(state.rover.planetId) : null;
  if (!def) {
    state.hazard = null;
    return null;
  }
  if (!state.hazard || state.hazard.planetId !== state.rover.planetId) {
    state.hazard = { planetId: state.rover.planetId, type: def.type, phase: 'warning', timer: PHASE_TIMES.warning };
  }
  const h = state.hazard;
  h.timer -= dt;
  if (h.timer <= 0) {
    if (h.phase === 'warning') {
      h.phase = 'active';
      h.timer = PHASE_TIMES.active;
    } else if (h.phase === 'active') {
      h.phase = 'calm';
      h.timer = PHASE_TIMES.calm;
    } else {
      h.phase = 'warning';
      h.timer = PHASE_TIMES.warning;
    }
  }
  return h;
}

export function hazardSpeedMultiplier(state) {
  const h = state.hazard;
  if (h && h.type === 'tide' && h.phase === 'active') return 0.55;
  return 1;
}

/** Extra battery drain per second. Heat only bites a stationary rover. */
export function hazardExtraDrainPerSecond(state, moving) {
  const h = state.hazard;
  if (h && h.type === 'heat' && h.phase === 'active' && !moving) return 2;
  return 0;
}

export function hazardBlocksInteract(state) {
  const h = state.hazard;
  return Boolean(h && h.type === 'dust' && h.phase === 'active');
}

export function hazardBannerText(state) {
  const h = state.hazard;
  if (!h) return '';
  const secs = Math.max(1, Math.ceil(h.timer));
  if (h.phase === 'warning') {
    return {
      heat: `Thermal surge in ${secs}s — keep moving!`,
      tide: `High tide in ${secs}s — the shallows will slow the rover.`,
      dust: `Dust storm in ${secs}s — interaction will be blocked.`,
    }[h.type];
  }
  if (h.phase === 'active') {
    return {
      heat: 'Thermal surge! Keep moving or the battery drains.',
      tide: 'High tide — rover slowed in the shallows.',
      dust: 'Dust storm — interaction blocked. Wait it out.',
    }[h.type];
  }
  return '';
}

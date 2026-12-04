// Central game state. One object, one owner: every system mutates this
// object through the action layer, and every panel reads it. No system keeps
// its own copy of resources, discoveries or progress.

import { nodeById } from './data/star-system.js';

export const SCHEMA_VERSION = 1;
export const SAVE_KEY = 'astra-the-lost-frontier-save-v1';

export const RESOURCE_CAPS = {
  fuel: 100,
  energy: 100,
  alloy: 99,
  research: 99,
  credits: 999,
};

export function createInitialState() {
  return {
    schemaVersion: SCHEMA_VERSION,
    screen: 'TITLE',
    previousScreen: null,
    currentNodeId: 'astra-base',
    ship: { x: 300, y: 450, angle: 0 },
    resources: { fuel: 80, energy: 60, alloy: 0, research: 0, credits: 40 },
    discoveries: [],
    archiveFragments: 0,
    missions: {
      'first-signal': { id: 'first-signal', status: 'active', completedAt: null },
      'heat-beneath': { id: 'heat-beneath', status: 'active', completedAt: null },
      'tidal-memory': { id: 'tidal-memory', status: 'active', completedAt: null },
      'dust-relay': { id: 'dust-relay', status: 'active', completedAt: null },
      'echoes-below': { id: 'echoes-below', status: 'active', completedAt: null },
      'the-silent-array': { id: 'the-silent-array', status: 'locked', completedAt: null },
    },
    upgrades: [],
    score: 0,
    victory: null,
    finalSequence: null,
    recovery: null,
    surveyed: {},
    sitesUnlocked: {},
    log: [
      {
        id: 'briefing-1',
        text: 'Expedition briefing: a repeating signal comes from Vesper-4. Find its source.',
        kind: 'briefing',
      },
    ],
    codex: { filter: 'all' },
    scan: null,
    hazard: null,
    rover: {
      x: 800,
      y: 600,
      vx: 0,
      vy: 0,
      angle: 0,
      planetId: null,
      battery: 100,
    },
    travel: null,
    settings: { volume: 0.7, muted: false },
    stats: { travels: 0, scans: 0, discoveries: 0 },
    createdAt: Date.now(),
  };
}

// The single live state object.
export const state = createInitialState();

export function resetState() {
  const fresh = createInitialState();
  for (const key of Object.keys(state)) delete state[key];
  Object.assign(state, fresh);
}

export function applyLoadedState(data) {
  const fresh = createInitialState();
  for (const key of Object.keys(state)) delete state[key];
  Object.assign(state, fresh, data);
  // Merge, don't replace: older saves (G1) lack the G2 missions, upgrades
  // and rover battery. Fresh defaults fill the gaps (save migration).
  state.missions = { ...fresh.missions, ...(data.missions ?? {}) };
  state.upgrades = Array.isArray(data.upgrades) ? data.upgrades : [];
  state.rover = { ...fresh.rover, ...(data.rover ?? {}) };
  state.resources = { ...fresh.resources, ...(data.resources ?? {}) };
  state.stats = { ...fresh.stats, ...(data.stats ?? {}) };
  state.settings = { ...fresh.settings, ...(data.settings ?? {}) };
  state.surveyed = { ...(data.surveyed ?? {}) };
  state.sitesUnlocked = { ...(data.sitesUnlocked ?? {}) };
  // G3 migration: older saves surveyed a planet before G3 added new
  // sites to it (e.g. Vesper-4's Frozen Archive). A surveyed planet
  // always has all of its sites unlocked.
  for (const planetId of Object.keys(state.surveyed)) {
    if (!state.surveyed[planetId]) continue;
    const node = nodeById(planetId);
    if (!node) continue;
    for (const siteId of node.sites) state.sitesUnlocked[siteId] = true;
  }
  state.hazard = null;
  state.discoveries = Array.isArray(data.discoveries) ? data.discoveries : [];
  state.archiveFragments = Number.isFinite(data.archiveFragments) ? data.archiveFragments : 0;
  state.victory = data.victory ?? null;
  state.finalSequence = null;
  state.recovery = null;
  // Always land on a safe screen after load; the player resumes from the map.
  state.screen = 'GALAXY';
  state.previousScreen = null;
  state.scan = null;
  state.travel = null;
}

export function addLogEntry(stateObj, text, kind = 'event') {
  stateObj.log.push({ id: `log-${Date.now()}-${stateObj.log.length}`, text, kind, at: Date.now() });
  if (stateObj.log.length > 60) stateObj.log.splice(0, stateObj.log.length - 60);
}

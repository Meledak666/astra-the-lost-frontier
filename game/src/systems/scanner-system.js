// Scanner Resonance — the signature mechanic. Each planet has a signal
// pattern of 3 steps (values 0, 1, 2). The player spends energy once to
// start a scan, then enters the pattern pulse by pulse. A wrong pulse
// resets progress; after two failed attempts a hint appears. Success
// surveys the planet, unlocks its sites and can complete a mission.
// Failure never locks the location or drains the whole reserve.

import { nodeById } from '../data/star-system.js';
import { canAfford, spend } from './resource-system.js';
import { addLogEntry } from '../app-state.js';
import { addScore } from './score-system.js';
import { completeMission } from './mission-system.js';

export function effectiveScanCost(planet, upgrades = []) {
  const base = planet.scanCost?.energy ?? 0;
  if (upgrades.includes('resonance-array')) return Math.max(2, base - 2);
  return base;
}

export function startScan(state, planetId) {
  const planet = nodeById(planetId);
  if (!planet || planet.kind !== 'planet') return { ok: false, reason: 'Nothing to scan here.' };
  if (state.currentNodeId !== planetId) return { ok: false, reason: 'Must be in orbit first.' };
  if (state.scan) return { ok: false, reason: 'Scan already in progress.' };
  if (state.surveyed[planetId]) return { ok: false, reason: 'Already surveyed.' };
  const cost = { energy: effectiveScanCost(planet, state.upgrades) };
  if (!canAfford(state, cost)) return { ok: false, reason: `Not enough energy (need ${cost.energy}).` };
  spend(state, cost);
  // Resonance Array: hints are shown from the first pulse.
  const hintShown = state.upgrades.includes('resonance-array');
  state.scan = { planetId, progress: 0, attempts: 0, hintShown, done: false };
  state.stats.scans += 1;
  addLogEntry(state, `Scan started on ${planet.name} (−${cost.energy} energy).`, 'scan');
  return { ok: true };
}

export function submitPulse(state, value) {
  const scan = state.scan;
  if (!scan || scan.done) return { ok: false, reason: 'No active scan.' };
  const planet = nodeById(scan.planetId);
  const pattern = planet.signalPattern;
  if (value === pattern[scan.progress]) {
    scan.progress += 1;
    if (scan.progress >= pattern.length) {
      scan.done = true;
      return finishScan(state, planet);
    }
    return { ok: true, progress: scan.progress, complete: false };
  }
  scan.progress = 0;
  scan.attempts += 1;
  if (scan.attempts >= 2) scan.hintShown = true;
  return { ok: true, progress: 0, complete: false, wrong: true, attempts: scan.attempts };
}

function finishScan(state, planet) {
  state.surveyed[planet.id] = true;
  for (const siteId of planet.sites) state.sitesUnlocked[siteId] = true;
  addScore(state, 100, `surveyed ${planet.name}`);
  addLogEntry(state, `Signal resolved on ${planet.name}. Sites revealed: ${planet.sites.join(', ')}.`, 'discovery');
  if (planet.id === 'vesper-4') completeMission(state, 'first-signal');
  return { ok: true, progress: planet.signalPattern.length, complete: true };
}

export function cancelScan(state) {
  state.scan = null;
}

// Campaign progression: mission triggers, the five-fragment unlock, the
// final resonance sequence, victory scoring and expedition recovery.
// Nothing here invents state: every point comes from a real event.

import { addLogEntry } from '../app-state.js';
import { completeMission } from './mission-system.js';
import { addScore } from './score-system.js';
import { transition } from '../state-machine.js';
import { nodeById } from '../data/star-system.js';

// Discovery id -> mission it completes (G3 wires these ids to real sites).
export const MISSION_TRIGGERS = {
  'thermal-ore': 'heat-beneath',
  'tide-archive': 'tidal-memory',
  'ancient-relay': 'dust-relay',
  'dormant-probe': 'echoes-below',
};

export const FRAGMENTS_NEEDED = 5;

// The final resonance sequence: four pulses, same 0/1/2 vocabulary as the
// planet scanner. G3 moves the entry point to the Silent Array node; the
// sequence itself is complete here.
export const FINAL_PATTERN = [1, 2, 0, 2];
export const FINAL_HINT = 'The array answers: mid, high, low, high.';

/** Called after a discovery is recorded. Completes the linked mission and
 * unlocks the Silent Array mission the moment the fifth fragment lands. */
export function checkDiscoveryTriggers(state, discoveryId) {
  const missionId = MISSION_TRIGGERS[discoveryId];
  if (missionId) completeMission(state, missionId);
  checkFragmentUnlocks(state);
}

export function checkFragmentUnlocks(state) {
  const entry = state.missions['the-silent-array'];
  if (!entry || entry.status !== 'locked') return false;
  if (state.archiveFragments < FRAGMENTS_NEEDED) return false;
  entry.status = 'active';
  addLogEntry(state, 'All five archive fragments recovered. The Silent Array is calling.', 'mission');
  return true;
}

/** Efficiency bonus at victory: 0-150 from the fuel and energy the player
 * still holds, computed from real remaining resources. */
export function efficiencyBonus(state) {
  const fuelShare = (state.resources.fuel ?? 0) / 100;
  const energyShare = (state.resources.energy ?? 0) / 100;
  return Math.round(150 * ((fuelShare + energyShare) / 2));
}

export function startFinalSequence(state) {
  const entry = state.missions['the-silent-array'];
  if (!entry || entry.status !== 'active') {
    return { ok: false, reason: 'The Silent Array is still locked.' };
  }
  if (state.archiveFragments < FRAGMENTS_NEEDED) {
    return { ok: false, reason: `Need ${FRAGMENTS_NEEDED} archive fragments.` };
  }
  if (state.victory) return { ok: false, reason: 'The campaign is already complete.' };
  state.finalSequence = { progress: 0, attempts: 0, hintShown: false, done: false };
  return { ok: true };
}

export function submitFinalPulse(state, value) {
  const seq = state.finalSequence;
  if (!seq || seq.done) return { ok: false, reason: 'No active final sequence.' };
  if (value === FINAL_PATTERN[seq.progress]) {
    seq.progress += 1;
    if (seq.progress >= FINAL_PATTERN.length) {
      seq.done = true;
      return completeFinalSequence(state);
    }
    return { ok: true, progress: seq.progress, complete: false };
  }
  seq.progress = 0;
  seq.attempts += 1;
  if (seq.attempts >= 2) seq.hintShown = true;
  return { ok: true, progress: 0, complete: false, wrong: true, attempts: seq.attempts };
}

function completeFinalSequence(state) {
  const bonus = efficiencyBonus(state);
  addScore(state, 500, 'final anomaly: the Silent Array');
  if (bonus > 0) addScore(state, bonus, 'resource efficiency');
  completeMission(state, 'the-silent-array');
  state.victory = {
    score: state.score,
    efficiencyBonus: bonus,
    fragments: state.archiveFragments,
    discoveries: state.discoveries.length,
    planetsSurveyed: Object.keys(state.surveyed).length,
    missionsComplete: Object.values(state.missions).filter((m) => m.status === 'complete').length,
    completedAt: Date.now(),
  };
  addLogEntry(state, 'The archive beacon is lit. The lost frontier is found.', 'mission');
  return { ok: true, progress: FINAL_PATTERN.length, complete: true, victory: true };
}

// --- Expedition recovery -------------------------------------------------

export const RECOVERY_PENALTY_CREDITS = 5;

/** Enter the recovery screen. The player is never softlocked: battery or
 * fuel failure always offers this path, and it never deletes the save. */
export function enterRecovery(state, reason) {
  if (state.screen === 'RECOVERY') return false;
  state.recovery = { reason, penalty: Math.min(RECOVERY_PENALTY_CREDITS, state.resources.credits) };
  transition(state, 'RECOVERY');
  return true;
}

export function recoveryReasonText(reason) {
  return {
    battery: 'The rover battery ran out on the surface. The rover was recalled automatically.',
    stranded: 'There is not enough fuel to fly home. An emergency recall is the only way back.',
  }[reason] ?? 'The expedition needs recovery.';
}

/** Confirm recovery: pay the small penalty, return to base restored.
 * Fuel is topped up to 12 — the cheapest hop — so recovery can never
 * strand the player at base with zero fuel and no way to earn more
 * (spec §5/§8: "resource minimum untuk mencoba lagi"). */
export function confirmRecovery(state) {
  if (!state.recovery) return { ok: false, reason: 'No recovery in progress.' };
  const penalty = state.recovery.penalty;
  state.resources.credits = Math.max(0, state.resources.credits - penalty);
  const toppedUp = state.resources.fuel < 12;
  state.resources.fuel = Math.max(state.resources.fuel, 12);
  state.currentNodeId = 'astra-base';
  const base = nodeById('astra-base');
  state.ship.x = base.x;
  state.ship.y = base.y;
  state.travel = null;
  state.scan = null;
  state.resources.energy = 100;
  state.rover.planetId = null;
  state.rover.battery = 100;
  state.recovery = null;
  addLogEntry(state, `Recovered at Astra Base (−${penalty} credits)${toppedUp ? ', fuel topped up to 12 for the next hop' : ''}.`, 'recovery');
  transition(state, 'GALAXY');
  return { ok: true, penalty };
}

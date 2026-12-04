// Discovery records. Idempotent: a repeated find pays nothing twice and
// says so. Rewards and score come only from real, first-time finds.

import { discoveryById, RARITY_SCORE } from '../data/discoveries.js';
import { gain } from './resource-system.js';
import { addScore } from './score-system.js';
import { addLogEntry } from '../app-state.js';
import { checkDiscoveryTriggers } from './progression-system.js';

export function recordDiscovery(state, discoveryId) {
  const def = discoveryById(discoveryId);
  if (!def) return { ok: false, reason: 'Unknown discovery.' };
  if (state.discoveries.includes(discoveryId)) {
    return { ok: false, reason: 'Already catalogued.', duplicate: true };
  }
  state.discoveries.push(discoveryId);
  state.stats.discoveries += 1;
  if (def.reward) gain(state, def.reward);
  addScore(state, RARITY_SCORE[def.rarity] ?? 25, `discovered ${def.name}`);
  if (def.archiveFragment) {
    state.archiveFragments += 1;
    // Spec section 5: 150 points per archive fragment, once only.
    addScore(state, 150, 'archive fragment recovered');
  }
  addLogEntry(state, `Discovered: ${def.name} (${def.rarity}).`, 'discovery');
  checkDiscoveryTriggers(state, discoveryId);
  return { ok: true, discovery: def };
}

export function hasDiscovery(state, discoveryId) {
  return state.discoveries.includes(discoveryId);
}

// Shipyard upgrades. A purchase is a single validated transaction:
// unknown / already owned / cannot afford are all rejected with a reason,
// and the effect is read live by the system that owns it (see
// data/upgrades.js for the effect map).

import { upgradeById } from '../data/upgrades.js';
import { canAfford, spend, missingResource, resourceHint } from './resource-system.js';
import { addLogEntry } from '../app-state.js';

export function upgradeOwned(state, upgradeId) {
  return state.upgrades.includes(upgradeId);
}

export function canPurchase(state, upgradeId) {
  const def = upgradeById(upgradeId);
  if (!def) return { ok: false, reason: 'Unknown upgrade.' };
  if (upgradeOwned(state, upgradeId)) return { ok: false, reason: 'Already installed.' };
  if (!canAfford(state, def.cost)) {
    const key = missingResource(state, def.cost);
    return { ok: false, reason: `Not enough ${key} (need ${def.cost[key]}). ${resourceHint(key)}` };
  }
  return { ok: true, cost: def.cost };
}

export function purchaseUpgrade(state, upgradeId) {
  const check = canPurchase(state, upgradeId);
  if (!check.ok) return check;
  spend(state, check.cost);
  state.upgrades.push(upgradeId);
  const def = upgradeById(upgradeId);
  addLogEntry(state, `Installed ${def.name}. ${def.effect}`, 'mission');
  return { ok: true, cost: check.cost, upgrade: def };
}

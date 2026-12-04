// Galaxy navigation: pure cost math, validation, then one mutation.
// Travel is a single transaction: the cost is paid exactly once.

import { nodeById, routeBetween } from '../data/star-system.js';
import { canAfford, spend, gain } from './resource-system.js';
import { roverBatteryMax } from './rover-system.js';
import { addLogEntry } from '../app-state.js';

/** Evaluate one unlock condition against live state. Condition shapes:
 *  {type:'mission', id} — mission complete
 *  {type:'mission-active', id} — mission status active
 *  {type:'fragments', count} — archiveFragments >= count
 *  {type:'upgrade', id} — upgrade owned
 *  {type:'all', conditions} / {type:'any', conditions} — combinators
 * Unknown shapes fail closed (locked) so a bad condition can never
 * silently open a gate the designer meant to keep shut. */
export function conditionMet(state, condition) {
  if (!condition) return true;
  switch (condition.type) {
    case 'mission': {
      const m = state.missions?.[condition.id];
      return Boolean(m && m.status === 'complete');
    }
    case 'mission-active': {
      const m = state.missions?.[condition.id];
      return Boolean(m && m.status === 'active');
    }
    case 'fragments':
      return (state.archiveFragments ?? 0) >= (condition.count ?? 0);
    case 'upgrade':
      return (state.upgrades ?? []).includes(condition.id);
    case 'all':
      return (condition.conditions ?? []).every((c) => conditionMet(state, c));
    case 'any':
      return (condition.conditions ?? []).some((c) => conditionMet(state, c));
    default:
      return false;
  }
}

/** Human-readable requirement text for a locked node (first unmet leaf). */
export function conditionText(state, condition) {
  if (!condition) return '';
  switch (condition.type) {
    case 'mission':
      return `Complete the mission first.`;
    case 'mission-active':
      return `The final mission must be active.`;
    case 'fragments':
      return `Recover ${condition.count} archive fragment${condition.count > 1 ? 's' : ''} (${state.archiveFragments ?? 0}/${condition.count}).`;
    case 'upgrade':
      return `Install the ${condition.id.replace(/-/g, ' ')} upgrade first.`;
    case 'all': {
      const unmet = (condition.conditions ?? []).find((c) => !conditionMet(state, c));
      return unmet ? conditionText(state, unmet) : '';
    }
    case 'any':
      return `Recover an archive fragment or complete the first mission.`;
    default:
      return 'Requirement not met.';
  }
}

export function isNodeUnlocked(state, node) {
  if (!node || !node.unlockCondition) return true;
  return conditionMet(state, node.unlockCondition);
}

export function nodeLockReason(state, node) {
  if (!node || !node.unlockCondition) return '';
  if (isNodeUnlocked(state, node)) return '';
  return `Locked. ${conditionText(state, node.unlockCondition)}`;
}

export function calculateTravelCost(fromNode, toNode, upgrades = []) {
  const base = toNode.travelCost?.fuel ?? 0;
  const ionDrive = upgrades.includes('ion-drive');
  return { fuel: ionDrive ? Math.max(0, Math.round(base * 0.85)) : base };
}

export function canTravel(state, destinationId) {
  const dest = nodeById(destinationId);
  if (!dest) return { ok: false, reason: 'Unknown destination.' };
  if (destinationId === state.currentNodeId) return { ok: false, reason: 'Already there.' };
  if (!routeBetween(state.currentNodeId, destinationId)) {
    return { ok: false, reason: 'No route from here.' };
  }
  if (!isNodeUnlocked(state, dest)) {
    return { ok: false, reason: nodeLockReason(state, dest) };
  }
  const cost = calculateTravelCost(nodeById(state.currentNodeId), dest, state.upgrades);
  if (!canAfford(state, cost)) {
    return { ok: false, reason: `Not enough fuel (need ${cost.fuel}).` };
  }
  return { ok: true, cost };
}

export function travelTo(state, destinationId) {
  if (state.travel) return { ok: false, reason: 'Already travelling.' };
  const check = canTravel(state, destinationId);
  if (!check.ok) return check;
  spend(state, check.cost);
  const from = nodeById(state.currentNodeId);
  const dest = nodeById(destinationId);
  state.travel = {
    fromId: from.id,
    toId: dest.id,
    fromX: from.x,
    fromY: from.y,
    toX: dest.x,
    toY: dest.y,
    startedAt: performance.now(),
    durationMs: 1400,
  };
  state.stats.travels += 1;
  addLogEntry(state, `Departed ${from.name} for ${dest.name} (−${check.cost.fuel} fuel).`, 'travel');
  return { ok: true, cost: check.cost };
}

export function completeTravel(state) {
  if (!state.travel) return false;
  const dest = nodeById(state.travel.toId);
  state.currentNodeId = dest.id;
  state.ship.x = dest.x;
  state.ship.y = dest.y;
  state.travel = null;
  addLogEntry(state, `Arrived at ${dest.name}.`, 'travel');
  // Docking at base restores energy and tops up a little fuel.
  if (dest.kind === 'base') {
    state.resources.energy = 100;
    gain(state, { fuel: 10 });
    state.rover.battery = roverBatteryMax(state);
    addLogEntry(state, 'Docked at Astra Base: energy restored, +10 fuel.', 'travel');
  }
  return true;
}

/** Emergency recall is retired: every recall now goes through the
 * Expedition Recovery screen (enterRecovery + confirmRecovery), which
 * also restores the minimum fuel to try again. The old direct-recall
 * helper is removed so no path can bypass the recovery screen. */

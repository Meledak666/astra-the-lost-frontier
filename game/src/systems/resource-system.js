// Resource economy. Every spend is validated first and applied once;
// resources never go negative and never exceed their caps. When an action
// fails for lack of a resource, the UI explains how to get more.

import { RESOURCE_CAPS } from '../app-state.js';

export function canAfford(state, cost) {
  for (const [key, amount] of Object.entries(cost)) {
    if ((state.resources[key] ?? 0) < amount) return false;
  }
  return true;
}

export function spend(state, cost) {
  if (!canAfford(state, cost)) return false;
  for (const [key, amount] of Object.entries(cost)) {
    state.resources[key] = Math.max(0, (state.resources[key] ?? 0) - amount);
  }
  return true;
}

export function gain(state, gains) {
  for (const [key, amount] of Object.entries(gains)) {
    const cap = RESOURCE_CAPS[key] ?? 999;
    state.resources[key] = Math.max(0, Math.min(cap, (state.resources[key] ?? 0) + amount));
  }
}

/** Defensive normalisation: clamp every resource into [0, cap]. Used on
 * load/migration so a hand-edited or older save can never go negative. */
export function clampResources(state) {
  for (const [key, cap] of Object.entries(RESOURCE_CAPS)) {
    const v = state.resources[key];
    state.resources[key] = Number.isFinite(v) ? Math.max(0, Math.min(cap, v)) : 0;
  }
  return state.resources;
}

export function resourceLabel(key) {
  return { fuel: 'Fuel', energy: 'Energy', alloy: 'Alloy', research: 'Research', credits: 'Credits' }[key] ?? key;
}

/** How to earn more of a resource — shown when an action is blocked. */
export function resourceHint(key) {
  return {
    fuel: 'Fuel: dock at Astra Base (+10 on arrival) or use Emergency Recall.',
    energy: 'Energy: dock at Astra Base to restore it to full.',
    alloy: 'Alloy: salvage surface sites — ice shards, thermal ore.',
    research: 'Research: scan planets and record discoveries.',
    credits: 'Credits: complete missions and recover archive fragments.',
  }[key] ?? '';
}

/** The first resource in a cost the player cannot afford, or null. */
export function missingResource(state, cost) {
  for (const [key, amount] of Object.entries(cost)) {
    if ((state.resources[key] ?? 0) < amount) return key;
  }
  return null;
}

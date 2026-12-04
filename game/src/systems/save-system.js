// Save / load with schema version and validation. A corrupt save offers a
// fresh expedition instead of crashing; only ASTRA's own key is touched.

import { SAVE_KEY, SCHEMA_VERSION, applyLoadedState, state as liveState } from '../app-state.js';
import { clampResources } from './resource-system.js';

// True once a save has failed in this session (quota full / storage
// blocked). The UI surfaces it once; play continues session-only.
let lastSaveFailed = false;

export function saveFailed() {
  return lastSaveFailed;
}

/** Migrate an older save to the current schema. v0 saves (no schemaVersion,
 * G1-era fields only) gain the current version stamp; missing fields are
 * filled from fresh defaults by applyLoadedState's merge. Returns the
 * migrated object, or null when the save is too new / unrecognised. */
export function migrateSave(data) {
  if (!data || typeof data !== 'object') return null;
  if (data.schemaVersion === undefined || data.schemaVersion === 0) {
    return { ...data, schemaVersion: SCHEMA_VERSION, migratedFrom: 0 };
  }
  return null;
}

export function saveGame(state) {
  try {
    const snapshot = JSON.stringify(state);
    window.localStorage.setItem(SAVE_KEY, snapshot);
    return true;
  } catch {
    lastSaveFailed = true;
    return false;
  }
}

export function loadSaveData() {
  let raw = null;
  try {
    raw = window.localStorage.getItem(SAVE_KEY);
  } catch {
    return null;
  }
  if (!raw) return null;
  let data = null;
  try {
    data = JSON.parse(raw);
  } catch {
    return { corrupt: true };
  }
  if (data.schemaVersion === undefined || data.schemaVersion === 0) {
    const migrated = migrateSave(data);
    if (!migrated) return { corrupt: true, problems: ['schemaVersion unrecognised'] };
    data = migrated;
  }
  const problems = validateSave(data);
  if (problems.length > 0) return { corrupt: true, problems };
  return { data };
}

export function validateSave(data) {
  const problems = [];
  if (!data || typeof data !== 'object') return ['not an object'];
  if (data.schemaVersion !== SCHEMA_VERSION) problems.push('schemaVersion mismatch');
  if (!data.resources || typeof data.resources !== 'object') problems.push('resources missing');
  else {
    for (const [key, value] of Object.entries(data.resources)) {
      if (!Number.isFinite(value) || value < 0) problems.push(`resource ${key} invalid`);
    }
  }
  if (!Array.isArray(data.discoveries)) problems.push('discoveries missing');
  if (!data.missions || typeof data.missions !== 'object') problems.push('missions missing');
  if (typeof data.score !== 'number' || !Number.isFinite(data.score)) problems.push('score invalid');
  if (typeof data.currentNodeId !== 'string') problems.push('currentNodeId invalid');
  return problems;
}

export function restoreSave() {
  const loaded = loadSaveData();
  if (!loaded || loaded.corrupt || !loaded.data) return loaded;
  applyLoadedState(loaded.data);
  clampResources(liveState);
  return loaded;
}

export function clearSave() {
  try {
    window.localStorage.removeItem(SAVE_KEY);
  } catch {
    /* storage unavailable: session-only play continues */
  }
}

export function hasValidSave() {
  const loaded = loadSaveData();
  return Boolean(loaded && !loaded.corrupt && loaded.data);
}

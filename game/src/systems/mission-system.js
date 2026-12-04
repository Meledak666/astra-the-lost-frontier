// Missions: status tracking and one-time completion rewards.

import { missionById } from '../data/missions.js';
import { gain } from './resource-system.js';
import { addScore } from './score-system.js';
import { addLogEntry } from '../app-state.js';

export function completeMission(state, missionId) {
  const def = missionById(missionId);
  const entry = state.missions[missionId];
  if (!def || !entry || entry.status === 'complete') return false;
  entry.status = 'complete';
  entry.completedAt = Date.now();
  if (def.reward) gain(state, def.reward);
  addScore(state, def.score, `mission complete: ${def.name}`);
  addLogEntry(state, `Mission complete: ${def.name}.`, 'mission');
  return true;
}

export function activeMissions(state) {
  return Object.values(state.missions).filter((m) => m.status === 'active');
}

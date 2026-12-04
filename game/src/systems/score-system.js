// Score: only real events add points. No decorative numbers.

import { addLogEntry } from '../app-state.js';

export function addScore(state, points, reason) {
  state.score += points;
  if (reason) addLogEntry(state, `+${points} score — ${reason}`, 'score');
  return state.score;
}

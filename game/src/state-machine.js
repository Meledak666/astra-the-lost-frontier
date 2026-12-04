// Explicit finite state machine. Every screen change goes through
// transition(); screens never change themselves from random event handlers.

export const SCREENS = [
  'TITLE',
  'TUTORIAL',
  'GALAXY',
  'PLANET_DETAIL',
  'TRAVEL',
  'SURFACE',
  'DISCOVERY',
  'CODEX',
  'PAUSE',
  'VICTORY',
  'RECOVERY',
];

const ALLOWED = {
  TITLE: ['TUTORIAL', 'GALAXY'],
  TUTORIAL: ['GALAXY', 'TITLE'],
  GALAXY: ['PLANET_DETAIL', 'CODEX', 'PAUSE', 'TITLE', 'VICTORY'],
  PLANET_DETAIL: ['GALAXY', 'TRAVEL', 'SURFACE', 'CODEX', 'PAUSE', 'RECOVERY', 'VICTORY'],
  TRAVEL: ['PLANET_DETAIL'],
  SURFACE: ['DISCOVERY', 'PLANET_DETAIL', 'PAUSE', 'CODEX', 'RECOVERY', 'VICTORY'],
  DISCOVERY: ['SURFACE', 'CODEX'],
  CODEX: ['GALAXY', 'PLANET_DETAIL', 'SURFACE', 'DISCOVERY'],
  PAUSE: ['GALAXY', 'PLANET_DETAIL', 'SURFACE', 'TITLE'],
  VICTORY: ['TITLE'],
  RECOVERY: ['GALAXY', 'PLANET_DETAIL'],
};

export function canTransition(from, to) {
  if (from === to) return true;
  return (ALLOWED[from] ?? []).includes(to);
}

export function transition(state, next) {
  if (!SCREENS.includes(next)) return false;
  if (!canTransition(state.screen, next)) return false;
  state.previousScreen = state.screen;
  state.screen = next;
  return true;
}

/** Return to the screen we came from (used by Codex / Pause overlays). */
export function goBack(state) {
  const back = state.previousScreen;
  if (!back || back === state.screen) return transition(state, 'GALAXY');
  return transition(state, back);
}

// Boot: wires canvas, loop, input, HUD and screens together. This is the
// only file that touches the DOM directly at startup.

import { state, addLogEntry } from './app-state.js';
import { transition } from './state-machine.js';
import { startLoop } from './game-loop.js';
import { drawGalaxy } from './render/galaxy-renderer.js';
import { drawSurface } from './render/surface-renderer.js';
import { initInput } from './input-manager.js';
import { buildHud, updateHud } from './ui/hud.js';
import { openPlanetPanel, openCodex, openShipyard, tryInteract } from './ui/panels.js';
import { showTitle, showPause, showRecovery, showVictory } from './ui/screens.js';
import { hideModal, hideTopModal, anyModalOpen } from './ui/modal-manager.js';
import { initAudio, unlockAudio, sfx } from './audio/audio-manager.js';
import { saveGame, saveFailed } from './systems/save-system.js';
import { MAP_WIDTH, MAP_HEIGHT, NODES } from './data/star-system.js';
import { nearestInteractable } from './systems/rover-system.js';

const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');

let view = { scale: 1, ox: 0, oy: 0 };
let saveWarnShown = false;

function resizeCanvas() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.floor(window.innerWidth * dpr);
  canvas.height = Math.floor(window.innerHeight * dpr);
  canvas.style.width = `${window.innerWidth}px`;
  canvas.style.height = `${window.innerHeight}px`;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  view = galaxyView();
}

function galaxyView() {
  const cw = window.innerWidth;
  const ch = window.innerHeight;
  const scale = Math.min(cw / MAP_WIDTH, ch / MAP_HEIGHT);
  return { scale, ox: (cw - MAP_WIDTH * scale) / 2, oy: (ch - MAP_HEIGHT * scale) / 2 };
}

function render(currentState, now) {
  const inSurface = currentState.screen === 'SURFACE' || currentState.screen === 'DISCOVERY';
  if (inSurface) {
    const scale = 1;
    drawSurface(ctx, currentState, now, { scale });
  } else {
    drawGalaxy(ctx, currentState, now, view);
  }
  // Screens entered by systems (recovery from the game loop, victory from
  // the final sequence) show their overlay the first frame they appear.
  if (currentState.screen === 'RECOVERY' && document.getElementById('recovery-screen').classList.contains('hidden')) {
    showRecovery();
  }
  if (currentState.screen === 'VICTORY' && document.getElementById('victory-screen').classList.contains('hidden')) {
    showVictory();
  }
  updateHud(currentState);
  updateSurfaceActions(currentState);
  updateInteractHint(currentState);
  // Spec §13 edge case: storage blocked/quota-full must tell the player
  // (once per session) and keep the game playable — never a silent loss.
  if (saveFailed() && !saveWarnShown) {
    saveWarnShown = true;
    addLogEntry(currentState, 'Save unavailable in this browser — progress is kept for this session only.', 'recovery');
  }
}

function updateSurfaceActions(currentState) {
  const el = document.getElementById('surface-actions');
  const show = currentState.screen === 'SURFACE';
  el.classList.toggle('hidden', !show);
}

function updateInteractHint(currentState) {
  const el = document.getElementById('interact-hint');
  if (currentState.screen !== 'SURFACE') {
    el.classList.add('hidden');
    return;
  }
  const site = nearestInteractable(currentState);
  if (site) {
    el.textContent = `Press E — ${site.name}`;
    el.classList.remove('hidden');
  } else {
    el.classList.add('hidden');
  }
}

function canvasClickToMap(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const x = clientX - rect.left;
  const y = clientY - rect.top;
  return { x: (x - view.ox) / view.scale, y: (y - view.oy) / view.scale };
}

function onCanvasClick(e) {
  unlockAudio();
  if (state.screen !== 'GALAXY') return;
  const p = canvasClickToMap(e.clientX, e.clientY);
  for (const node of Object.values(NODES)) {
    if (Math.hypot(node.x - p.x, node.y - p.y) <= 75) {
      sfx.click();
      transition(state, 'PLANET_DETAIL');
      openPlanetPanel(state, node.id);
      return;
    }
  }
}

function onKey(e) {
  unlockAudio();
  // Recovery and victory must be resolved with their own buttons; Escape
  // never dismisses them (there would be no way back otherwise).
  if (e.code === 'Escape' && (state.screen === 'RECOVERY' || state.screen === 'VICTORY')) return;
  if (e.code === 'Escape') {
    if (anyModalOpen()) {
      if (state.screen === 'PAUSE') {
        hideModal('pause-screen');
        transition(state, state.previousScreen && state.previousScreen !== 'PAUSE' ? state.previousScreen : 'GALAXY');
      } else {
        hideTopModal();
        if (state.screen === 'PLANET_DETAIL') transition(state, 'GALAXY');
      }
    } else if (['GALAXY', 'PLANET_DETAIL', 'SURFACE'].includes(state.screen)) {
      transition(state, 'PAUSE');
      showPause();
    }
    return;
  }
  if ((e.code === 'KeyE' || e.code === 'Space') && state.screen === 'SURFACE') {
    e.preventDefault();
    tryInteract(state);
    return;
  }
  if (e.code === 'KeyM') {
    if (state.screen === 'SURFACE') {
      transition(state, 'PLANET_DETAIL');
      openPlanetPanel(state, state.currentNodeId);
    } else if (state.screen === 'PLANET_DETAIL') {
      hideModal('planet-panel');
      transition(state, 'GALAXY');
    }
  }
}

function wireStaticButtons() {
  document.getElementById('hud-shipyard-btn')?.addEventListener('click', () => {
    if (['GALAXY', 'PLANET_DETAIL', 'SURFACE'].includes(state.screen)) {
      sfx.click();
      openShipyard(state);
    }
  });
  document.getElementById('hud-codex-btn')?.addEventListener('click', () => {
    if (['GALAXY', 'PLANET_DETAIL', 'SURFACE'].includes(state.screen)) {
      sfx.click();
      openCodex(state);
    }
  });
  document.getElementById('hud-pause-btn')?.addEventListener('click', () => {
    if (['GALAXY', 'PLANET_DETAIL', 'SURFACE'].includes(state.screen)) {
      transition(state, 'PAUSE');
      showPause();
    }
  });
  document.getElementById('btn-surface-orbit')?.addEventListener('click', () => {
    sfx.click();
    transition(state, 'PLANET_DETAIL');
    openPlanetPanel(state, state.currentNodeId);
    saveGame(state);
  });
}

function init() {
  initAudio(state.settings);
  buildHud();
  wireStaticButtons();
  resizeCanvas();
  window.addEventListener('resize', resizeCanvas);
  canvas.addEventListener('click', onCanvasClick);
  initInput(onKey);
  document.addEventListener('pointerdown', unlockAudio, { once: true });
  document.addEventListener('keydown', unlockAudio, { once: true });

  // Travel completion opens the destination panel and plays the dock
  // chime. Wired directly here: the shipped build exposes no debug/test
  // handle on window (G6 strip of window.__ASTRA__).
  const onTravelComplete = () => {
    sfx.dock();
    openPlanetPanel(state, state.currentNodeId);
  };

  showTitle();
  startLoop(state, render, onTravelComplete);
}

init();

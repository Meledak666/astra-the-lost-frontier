// Title, tutorial and pause screens (DOM overlays).

import { transition } from '../state-machine.js';
import { resetState, state } from '../app-state.js';
import { clearSave, saveGame, hasValidSave, restoreSave } from '../systems/save-system.js';
import { sfx, setMuted, setVolume, initAudio } from '../audio/audio-manager.js';
import { showModal, hideModal, closeAllModals } from './modal-manager.js';
import { confirmRecovery, recoveryReasonText } from '../systems/progression-system.js';

/** Generic in-game confirm dialog (replaces window.confirm so tests and
 * headless Chrome never block). Returns nothing; onYes runs on confirm. */
export function showConfirm({ title, body, confirmLabel = 'Confirm', onYes }) {
  const el = document.getElementById('confirm-modal');
  el.innerHTML = `
    <h2>${title}</h2>
    <p>${body}</p>
    <div class="panel-actions">
      <button id="btn-confirm-yes" type="button" class="primary">${confirmLabel}</button>
      <button id="btn-confirm-no" type="button">Cancel</button>
    </div>
  `;
  showModal('confirm-modal');
  document.getElementById('btn-confirm-yes')?.addEventListener('click', () => {
    sfx.click();
    hideModal('confirm-modal');
    onYes();
  });
  document.getElementById('btn-confirm-no')?.addEventListener('click', () => {
    sfx.click();
    hideModal('confirm-modal');
  });
}

export function showRecovery() {
  const el = document.getElementById('recovery-screen');
  const rec = state.recovery ?? { reason: 'stranded', penalty: 0 };
  el.innerHTML = `
    <div class="recovery-inner">
      <h2>Expedition Recovery</h2>
      <p>${recoveryReasonText(rec.reason)}</p>
      <p class="panel-note">Penalty: −${rec.penalty} credits. Your save and discoveries are kept — nothing is deleted.</p>
      <div class="panel-actions">
        <button id="btn-recover" type="button" class="primary">Return to Astra Base</button>
      </div>
    </div>
  `;
  showModal('recovery-screen');
  document.getElementById('btn-recover')?.addEventListener('click', () => {
    sfx.click();
    const res = confirmRecovery(state);
    if (!res.ok) return;
    hideModal('recovery-screen');
    saveGame(state);
  });
}

export function showVictory() {
  const el = document.getElementById('victory-screen');
  const v = state.victory ?? { score: state.score, efficiencyBonus: 0, fragments: state.archiveFragments, discoveries: state.discoveries.length, planetsSurveyed: Object.keys(state.surveyed).length, missionsComplete: 0 };
  const missionsComplete = Object.values(state.missions).filter((m) => m.status === 'complete').length;
  el.innerHTML = `
    <div class="victory-inner">
      <p class="title-kicker">EXPEDITION COMPLETE</p>
      <h1>The Lost Frontier<br><span>IS FOUND</span></h1>
      <p>The archive beacon is lit. Five fragments, one story — the civilisation that mapped the silence left its light for you.</p>
      <dl class="planet-facts">
        <dt>Final score</dt><dd><b>${v.score}</b> (includes +500 final anomaly, +${v.efficiencyBonus} efficiency)</dd>
        <dt>Archive fragments</dt><dd>${v.fragments} / 5</dd>
        <dt>Planets surveyed</dt><dd>${v.planetsSurveyed}</dd>
        <dt>Discoveries</dt><dd>${v.discoveries}</dd>
        <dt>Missions complete</dt><dd>${missionsComplete} / 6</dd>
      </dl>
      <div class="panel-actions">
        <button id="btn-victory-new" type="button" class="primary">New Expedition</button>
        <button id="btn-victory-title" type="button">Return to Title</button>
      </div>
    </div>
  `;
  showModal('victory-screen');
  document.getElementById('btn-victory-new')?.addEventListener('click', () => {
    sfx.click();
    clearSave();
    resetState();
    saveGame(state);
    hideModal('victory-screen');
    showTutorial();
  });
  document.getElementById('btn-victory-title')?.addEventListener('click', () => {
    sfx.click();
    hideModal('victory-screen');
    transition(state, 'TITLE');
    showTitle();
  });
}

const TUTORIAL_STEPS = [
  {
    title: 'Step 1 — Pick a planet',
    body: 'Click a planet node on the galaxy map to see its biome, travel cost and signal. Vesper-4, the ice world, is calling. Your goal: recover five archive fragments, then light the Silent Array.',
  },
  {
    title: 'Step 2 — Travel',
    body: 'Confirm travel and the ship burns fuel once. Docking back at Astra Base restores energy and adds fuel.',
  },
  {
    title: 'Step 3 — Scan and explore',
    body: 'Scan costs energy and opens a resonance puzzle. Solve it to reveal sites, then deploy the rover with WASD or arrow keys and press E near a landmark.',
  },
];

export function showTitle() {
  const el = document.getElementById('title-screen');
  const canContinue = hasValidSave();
  el.innerHTML = `
    <div class="title-inner">
      <p class="title-kicker">MAKE.FUN · BEST SPACE EXPLORATION GAME</p>
      <h1>ASTRA<br><span>THE LOST FRONTIER</span></h1>
      <p class="title-tag">A signal from a star system lost from the charts. Take the expedition.</p>
      <div class="title-actions">
        <button id="btn-new" type="button" class="primary">New Expedition</button>
        <button id="btn-continue" type="button" ${canContinue ? '' : 'disabled'}>Continue</button>
      </div>
      <div class="title-settings">
        <label>Volume <input id="title-volume" type="range" min="0" max="1" step="0.05" value="${state.settings.volume}"></label>
        <label><input id="title-mute" type="checkbox" ${state.settings.muted ? 'checked' : ''}> Mute</label>
      </div>
      <p class="title-controls">Mouse: select · WASD / arrows: drive rover · E: interact · Esc: pause · M: map</p>
    </div>
  `;
  showModal('title-screen');
  document.getElementById('btn-new')?.addEventListener('click', () => {
    sfx.click();
    const startFresh = () => {
      clearSave();
      resetState();
      initAudio(state.settings);
      saveGame(state);
      hideModal('title-screen');
      showTutorial();
    };
    if (hasValidSave()) {
      showConfirm({
        title: 'Start a new expedition?',
        body: 'Your saved expedition will be erased. Only this game\u2019s save is deleted — nothing else in your browser is touched.',
        confirmLabel: 'Start new expedition',
        onYes: startFresh,
      });
      return;
    }
    startFresh();
  });
  document.getElementById('btn-continue')?.addEventListener('click', () => {
    sfx.click();
    const restored = restoreSave();
    if (!restored || restored.corrupt) {
      clearSave();
      resetState();
      showTutorial();
      return;
    }
    hideModal('title-screen');
    transition(state, 'GALAXY');
  });
  document.getElementById('title-volume')?.addEventListener('input', (e) => {
    state.settings.volume = Number(e.target.value);
    setVolume(state.settings.volume);
    saveGame(state);
  });
  document.getElementById('title-mute')?.addEventListener('change', (e) => {
    state.settings.muted = e.target.checked;
    setMuted(state.settings.muted);
    saveGame(state);
  });
}

export function showTutorial() {
  let step = 0;
  const el = document.getElementById('tutorial-screen');
  const render = () => {
    const s = TUTORIAL_STEPS[step];
    el.innerHTML = `
      <div class="tutorial-inner">
        <h2>${s.title}</h2>
        <p>${s.body}</p>
        <p class="tutorial-progress">Step ${step + 1} of ${TUTORIAL_STEPS.length}</p>
        <div class="panel-actions">
          <button id="btn-tut-next" type="button" class="primary">${step + 1 === TUTORIAL_STEPS.length ? 'Begin expedition' : 'Next'}</button>
          <button id="btn-tut-skip" type="button">Skip tutorial</button>
        </div>
      </div>
    `;
    const finish = () => {
      sfx.click();
      hideModal('tutorial-screen');
      transition(state, 'GALAXY');
    };
    document.getElementById('btn-tut-next')?.addEventListener('click', () => {
      if (step + 1 < TUTORIAL_STEPS.length) {
        step += 1;
        render();
      } else finish();
    });
    document.getElementById('btn-tut-skip')?.addEventListener('click', finish);
  };
  render();
  transition(state, 'TUTORIAL');
  showModal('tutorial-screen');
}

export function showPause() {
  const el = document.getElementById('pause-screen');
  el.innerHTML = `
    <div class="pause-inner">
      <h2>Paused</h2>
      <div class="panel-actions">
        <button id="btn-resume" type="button" class="primary">Resume</button>
        <button id="btn-restart" type="button">Restart expedition</button>
        <button id="btn-quit" type="button">Quit to title</button>
      </div>
      <div class="title-settings">
        <label>Volume <input id="pause-volume" type="range" min="0" max="1" step="0.05" value="${state.settings.volume}"></label>
        <label><input id="pause-mute" type="checkbox" ${state.settings.muted ? 'checked' : ''}> Mute</label>
      </div>
    </div>
  `;
  showModal('pause-screen');
  document.getElementById('btn-resume')?.addEventListener('click', () => {
    sfx.click();
    hideModal('pause-screen');
    transition(state, state.previousScreen && state.previousScreen !== 'PAUSE' ? state.previousScreen : 'GALAXY');
  });
  document.getElementById('btn-restart')?.addEventListener('click', () => {
    showConfirm({
      title: 'Restart the expedition?',
      body: 'All progress will be lost. Only this game\u2019s save is deleted — nothing else in your browser is touched.',
      confirmLabel: 'Restart expedition',
      onYes: () => {
        clearSave();
        resetState();
        saveGame(state);
        closeAllModals();
        showTutorial();
      },
    });
  });
  document.getElementById('btn-quit')?.addEventListener('click', () => {
    saveGame(state);
    closeAllModals();
    transition(state, 'TITLE');
    showTitle();
  });
  document.getElementById('pause-volume')?.addEventListener('input', (e) => {
    state.settings.volume = Number(e.target.value);
    setVolume(state.settings.volume);
  });
  document.getElementById('pause-mute')?.addEventListener('change', (e) => {
    state.settings.muted = e.target.checked;
    setMuted(state.settings.muted);
  });
}

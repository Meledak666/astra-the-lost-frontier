// HUD: resource figures, score, active mission and the discovery log.
// Every number shown comes from live state — nothing is decorative.

import { activeMissions } from '../systems/mission-system.js';
import { missionById } from '../data/missions.js';
import { totalDiscoveries } from '../data/discoveries.js';
import { hazardBannerText } from '../systems/hazard-system.js';

const RES_ORDER = ['fuel', 'energy', 'alloy', 'research', 'credits'];
const RES_ICON = { fuel: '⛽', energy: '⚡', alloy: '⬡', research: '🔬', credits: '¤' };

export function buildHud() {
  const hud = document.getElementById('hud');
  hud.innerHTML = `
    <div class="hud-resources" id="hud-resources"></div>
    <div class="hud-score" id="hud-score"></div>
    <div class="hud-mission" id="hud-mission"></div>
    <button class="hud-btn" id="hud-shipyard-btn" type="button">Shipyard</button>
    <button class="hud-btn" id="hud-codex-btn" type="button">Codex</button>
    <button class="hud-btn" id="hud-pause-btn" type="button">II</button>
  `;
  const log = document.createElement('div');
  log.className = 'hud-log';
  log.id = 'hud-log';
  hud.appendChild(log);
}

export function updateHud(state) {
  const resEl = document.getElementById('hud-resources');
  if (resEl) {
    resEl.innerHTML = RES_ORDER.map(
      (key) => `<span class="res" data-res="${key}"><b>${RES_ICON[key]}</b> ${state.resources[key]}</span>`,
    ).join('');
  }
  const scoreEl = document.getElementById('hud-score');
  if (scoreEl) scoreEl.textContent = `Score ${state.score}`;
  const missionEl = document.getElementById('hud-mission');
  if (missionEl) {
    const active = activeMissions(state);
    if (active.length === 0) {
      missionEl.textContent = 'No active mission.';
    } else {
      const def = missionById(active[0].id);
      missionEl.innerHTML = `<b>Mission:</b> ${def.name} — ${def.objective}`;
    }
  }
  const logEl = document.getElementById('hud-log');
  if (logEl) {
    // Toast behaviour: entries fade out after 10 s so the log never
    // permanently covers site labels on the canvas. Entries without a
    // timestamp (older saves) are treated as fresh.
    const now = Date.now();
    const recent = state.log.filter((e) => !e.at || now - e.at < 10000).slice(-4);
    logEl.innerHTML = recent.map((e) => `<div class="log-line log-${e.kind}">${escapeHtml(e.text)}</div>`).join('');
  }
  const codexBtn = document.getElementById('hud-codex-btn');
  if (codexBtn) codexBtn.textContent = `Codex ${state.discoveries.length}/${totalDiscoveries()}`;
  const batteryEl = document.getElementById('rover-battery');
  if (batteryEl) {
    const max = state.upgrades.includes('rover-survey-kit') ? 150 : 100;
    batteryEl.textContent = `Battery ${Math.round(state.rover.battery)} / ${max}`;
  }
  const hazardEl = document.getElementById('hazard-banner');
  if (hazardEl) {
    const text = state.screen === 'SURFACE' ? hazardBannerText(state) : '';
    hazardEl.textContent = text;
    hazardEl.classList.toggle('hidden', !text);
    hazardEl.classList.toggle('hazard-active', Boolean(state.hazard && state.hazard.phase === 'active'));
  }
}

export function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

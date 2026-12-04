// Panels: planet detail (travel/scan/deploy), the resonance scan puzzle,
// the discovery result modal and the codex. All buttons call the real
// systems; disabled states explain why.

import { nodeById, SITES } from '../data/star-system.js';
import { discoveryById, totalDiscoveries } from '../data/discoveries.js';
import { missionById, totalMissions } from '../data/missions.js';
import { upgradeById, UPGRADES } from '../data/upgrades.js';
import { canTravel, travelTo, calculateTravelCost, isNodeUnlocked, nodeLockReason } from '../systems/navigation-system.js';
import { startScan, submitPulse, cancelScan, effectiveScanCost } from '../systems/scanner-system.js';
import { recordDiscovery } from '../systems/discovery-system.js';
import { nearestInteractable, refillRoverBattery } from '../systems/rover-system.js';
import { hazardBlocksInteract } from '../systems/hazard-system.js';
import { canPurchase, purchaseUpgrade } from '../systems/upgrade-system.js';
import { resourceHint, missingResource } from '../systems/resource-system.js';
import { startFinalSequence, submitFinalPulse, FINAL_PATTERN, FINAL_HINT, enterRecovery } from '../systems/progression-system.js';
import { transition } from '../state-machine.js';
import { saveGame } from '../systems/save-system.js';
import { sfx } from '../audio/audio-manager.js';
import { escapeHtml } from './hud.js';
import { showModal, hideModal } from './modal-manager.js';
import { showRecovery, showVictory } from './screens.js';

let currentPlanetId = null;

export function openPlanetPanel(state, planetId) {
  currentPlanetId = planetId;
  const planet = nodeById(planetId);
  const panel = document.getElementById('planet-panel');
  const isHere = state.currentNodeId === planetId;
  const surveyed = Boolean(state.surveyed[planetId]);
  const travel = isHere ? null : canTravel(state, planetId);
  const travelCost = isHere ? null : calculateTravelCost(nodeById(state.currentNodeId), planet, state.upgrades);
  const canScan = isHere && planet.kind === 'planet' && !surveyed;
  const scanCost = effectiveScanCost(planet, state.upgrades);
  const canAffordScan = state.resources.energy >= scanCost;
  const canReturn = isHere && planet.kind !== 'base';
  const returnCost = canReturn ? calculateTravelCost(planet, nodeById('astra-base'), state.upgrades) : null;
  const canReturnAfford = canReturn && canTravel(state, 'astra-base').ok;
  const needsRecall = isHere && planet.kind !== 'base' && !canTravel(state, 'astra-base').ok;
  const missingFuel = !isHere && travel && !travel.ok && missingResource(state, travelCost ?? {});
  const locked = !isNodeUnlocked(state, planet);
  const isArray = planet.kind === 'anomaly';
  const silent = state.missions['the-silent-array'];
  const canFinal = isArray && isHere && silent && silent.status === 'active' && state.archiveFragments >= 5 && !state.victory;
  const siteNames = planet.sites.length
    ? planet.sites.map((id) => SITES[id]?.name ?? id).join(', ')
    : '—';

  panel.innerHTML = `
    <h2>${escapeHtml(planet.name)}</h2>
    <p class="planet-biome">${escapeHtml(planet.biome)} world</p>
    <p>${escapeHtml(planet.description)}</p>
    <dl class="planet-facts">
      <dt>Signal</dt><dd>${isArray ? 'The final signal — five fragments' : surveyed ? 'Resolved ✓' : 'Repeating — unscanned'}</dd>
      <dt>Travel cost</dt><dd>${travelCost ? `${travelCost.fuel} fuel` : `${planet.travelCost?.fuel ?? 0} fuel`}</dd>
      ${isArray ? '' : `<dt>Scan cost</dt><dd>${scanCost} energy</dd>`}
      <dt>Sites</dt><dd>${escapeHtml(siteNames)}</dd>
    </dl>
    ${locked ? `<p class="panel-note">${escapeHtml(nodeLockReason(state, planet))}</p>` : ''}
    <div class="panel-actions">
      ${isHere ? '' : `<button id="btn-travel" type="button" ${travel.ok ? '' : 'disabled'}>Travel (${travelCost.fuel} fuel)</button>`}
      ${isHere && planet.kind === 'planet' ? `<button id="btn-scan" type="button" ${canScan && canAffordScan ? '' : 'disabled'}>Scan resonance (${scanCost} energy)</button>` : ''}
      ${isHere && planet.kind === 'planet' && surveyed ? `<button id="btn-deploy" type="button">Deploy rover</button>` : ''}
      ${canFinal ? `<button id="btn-final-seq" type="button" class="primary">Begin the final sequence — The Silent Array</button>` : ''}
      ${isHere && isArray && !canFinal ? `<p class="panel-note">The array stays silent until all five archive fragments are recovered.</p>` : ''}
      ${canReturn ? `<button id="btn-return" type="button" ${canReturnAfford ? '' : 'disabled'}>Return to base (${returnCost.fuel} fuel)</button>` : ''}
      ${needsRecall ? `<button id="btn-recall" type="button">Emergency recall (−5 credits)</button>` : ''}
      <button id="btn-panel-close" type="button">Close</button>
    </div>
    ${!isHere && !travel.ok ? `<p class="panel-note">${escapeHtml(travel.reason)}${missingFuel ? ` ${escapeHtml(resourceHint(missingFuel))}` : ''}</p>` : ''}
    ${isHere && planet.kind === 'planet' && !surveyed && !canAffordScan ? `<p class="panel-note">Not enough energy to scan. ${escapeHtml(resourceHint('energy'))}</p>` : ''}
  `;
  showModal('planet-panel');

  const closeBtn = document.getElementById('btn-panel-close');
  closeBtn?.addEventListener('click', () => {
    sfx.click();
    hideModal('planet-panel');
    if (state.screen === 'PLANET_DETAIL') transition(state, 'GALAXY');
  });
  document.getElementById('btn-travel')?.addEventListener('click', () => {
    const res = travelTo(state, planetId);
    if (!res.ok) return;
    sfx.travel();
    hideModal('planet-panel');
    transition(state, 'TRAVEL');
    saveGame(state);
  });
  document.getElementById('btn-final-seq')?.addEventListener('click', () => {
    const res = startFinalSequence(state);
    if (!res.ok) return;
    sfx.scanPulse();
    hideModal('planet-panel');
    openFinalSequence(state);
  });
  document.getElementById('btn-scan')?.addEventListener('click', () => {
    const res = startScan(state, planetId);
    if (!res.ok) return;
    sfx.scanPulse();
    openScanPanel(state, planetId);
    saveGame(state);
  });
  document.getElementById('btn-deploy')?.addEventListener('click', () => {
    sfx.click();
    hideModal('planet-panel');
    state.rover.planetId = planetId;
    state.rover.x = 800;
    state.rover.y = 600;
    state.rover.vx = 0;
    state.rover.vy = 0;
    refillRoverBattery(state);
    transition(state, 'SURFACE');
    saveGame(state);
  });
  document.getElementById('btn-return')?.addEventListener('click', () => {
    const res = travelTo(state, 'astra-base');
    if (!res.ok) return;
    sfx.travel();
    hideModal('planet-panel');
    transition(state, 'TRAVEL');
    saveGame(state);
  });
  document.getElementById('btn-recall')?.addEventListener('click', () => {
    sfx.click();
    hideModal('planet-panel');
    if (enterRecovery(state, 'stranded')) {
      showRecovery();
      saveGame(state);
    }
  });
}

export function openScanPanel(state, planetId) {
  const planet = nodeById(planetId);
  const panel = document.getElementById('scan-panel');
  const render = () => {
    const scan = state.scan;
    if (!scan) return;
    const dots = planet.signalPattern.map((_, i) => {
      const cls = i < scan.progress ? 'dot done' : i === scan.progress ? 'dot next' : 'dot';
      return `<span class="${cls}"></span>`;
    }).join('');
    panel.innerHTML = `
      <h2>Resonance scan — ${escapeHtml(planet.name)}</h2>
      <p>Enter the signal pattern, one pulse at a time. A wrong pulse resets the sequence.</p>
      <div class="scan-dots">${dots}</div>
      <div class="scan-buttons">
        <button type="button" data-pulse="0">Pulse 0 · low</button>
        <button type="button" data-pulse="1">Pulse 1 · mid</button>
        <button type="button" data-pulse="2">Pulse 2 · high</button>
      </div>
      ${scan.hintShown ? `<p class="panel-note">Hint: ${escapeHtml(planet.signalHint)}</p>` : ''}
      ${scan.attempts > 0 && !scan.hintShown ? `<p class="panel-note">Failed attempts: ${scan.attempts} — a hint appears after 2.</p>` : ''}
      <div class="panel-actions"><button id="btn-scan-cancel" type="button">Cancel scan</button></div>
    `;
    panel.querySelectorAll('[data-pulse]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const res = submitPulse(state, Number(btn.dataset.pulse));
        if (!res.ok) return;
        if (res.complete) {
          sfx.scanSuccess();
          hideModal('scan-panel');
          state.scan = null;
          openPlanetPanel(state, planetId);
          saveGame(state);
          return;
        }
        if (res.wrong) sfx.scanFail();
        else sfx.scanPulse();
        render();
      });
    });
    document.getElementById('btn-scan-cancel')?.addEventListener('click', () => {
      cancelScan(state);
      hideModal('scan-panel');
      openPlanetPanel(state, planetId);
    });
  };
  render();
  showModal('scan-panel');
}

export function openDiscoveryModal(state, discoveryId) {
  const def = discoveryById(discoveryId);
  const modal = document.getElementById('discovery-modal');
  const res = recordDiscovery(state, discoveryId);
  if (res.ok) sfx.discovery();
  modal.innerHTML = `
    <h2>${res.ok ? 'Discovery!' : 'Already catalogued'}</h2>
    <p class="discovery-name">${escapeHtml(def.name)} <span class="rarity rarity-${def.rarity}">${def.rarity}</span></p>
    <p>${escapeHtml(def.shortDescription)}</p>
    <p class="discovery-lore">${escapeHtml(def.lore)}</p>
    ${res.ok ? `<p class="discovery-reward">Reward: ${Object.entries(def.reward ?? {}).map(([k, v]) => `+${v} ${k}`).join(', ') || '—'}</p>` : '<p class="panel-note">No reward twice — the codex already holds this one.</p>'}
    <div class="panel-actions"><button id="btn-discovery-close" type="button">Continue</button></div>
  `;
  showModal('discovery-modal');
  document.getElementById('btn-discovery-close')?.addEventListener('click', () => {
    sfx.click();
    hideModal('discovery-modal');
    transition(state, 'SURFACE');
  });
}

export function tryInteract(state) {
  // A dust storm blocks interaction: the rover cannot see the landmarks.
  // The storm always passes; nothing is lost by waiting.
  if (hazardBlocksInteract(state)) return false;
  const site = nearestInteractable(state);
  if (!site) return false;
  transition(state, 'DISCOVERY');
  openDiscoveryModal(state, site.discoveryId);
  saveGame(state);
  return true;
}

export function openCodex(state) {
  const panel = document.getElementById('codex-panel');
  const render = () => {
    const filter = state.codex?.filter ?? 'all';
    const allItems = state.discoveries.map((id) => discoveryById(id));
    const items = filter === 'all' ? allItems : allItems.filter((d) => d.category === filter);
    const missionsComplete = Object.values(state.missions).filter((m) => m.status === 'complete').length;
    const categories = ['all', 'mineral', 'archive', 'flora', 'relic'];
    panel.innerHTML = `
      <h2>Codex — ${state.discoveries.length}/${totalDiscoveries()} discovered</h2>
      <div class="panel-actions codex-filters">
        ${categories.map((c) => `<button type="button" data-filter="${c}" ${filter === c ? 'class="primary"' : ''}>${c === 'all' ? 'All' : c[0].toUpperCase() + c.slice(1)}</button>`).join('')}
      </div>
      ${items.length === 0 ? '<p>No discoveries in this category yet.</p>' : ''}
      <ul class="codex-list">
        ${items.map((d) => `<li><b>${escapeHtml(d.name)}</b> <span class="rarity rarity-${d.rarity}">${d.rarity}</span> — ${escapeHtml(d.shortDescription)} <i>(${escapeHtml(d.planetId)})</i></li>`).join('')}
      </ul>
      <h3>Mission log — ${missionsComplete}/${totalMissions()} complete</h3>
      <ul class="codex-list">
        ${Object.values(state.missions).map((m) => {
          const def = missionById(m.id);
          const status = m.status === 'complete' ? 'Complete ✓' : m.status === 'locked' ? 'Locked — recover 5 archive fragments' : 'Active';
          const reward = Object.entries(def.reward ?? {}).map(([k, v]) => `+${v} ${k}`).join(', ');
          return `<li><b>${escapeHtml(def.name)}</b> — ${status}<br><span class="mission-objective">${escapeHtml(def.objective)}</span><br><span class="mission-reward">Reward: ${reward || '—'} · +${def.score} score</span></li>`;
        }).join('')}
      </ul>
      <p>Archive fragments: ${state.archiveFragments} / 5</p>
      <div class="panel-actions"><button id="btn-codex-close" type="button">Close</button></div>
    `;
    panel.querySelectorAll('[data-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        sfx.click();
        state.codex.filter = btn.dataset.filter;
        render();
      });
    });
    document.getElementById('btn-codex-close')?.addEventListener('click', () => {
      sfx.click();
      hideModal('codex-panel');
    });
  };
  render();
  showModal('codex-panel');
}

export function openShipyard(state) {
  const panel = document.getElementById('shipyard-panel');
  const render = () => {
    panel.innerHTML = `
      <h2>Shipyard</h2>
      <p>Upgrades change real ship values. Costs are paid once; an installed upgrade stays installed.</p>
      ${Object.values(UPGRADES).map((def) => {
        const owned = state.upgrades.includes(def.id);
        const check = owned ? null : canPurchase(state, def.id);
        const cost = Object.entries(def.cost).map(([k, v]) => `${v} ${k}`).join(' + ');
        return `
        <div class="shipyard-row">
          <h3>${escapeHtml(def.name)} ${owned ? '<span class="upgrade-owned">Installed ✓</span>' : ''}</h3>
          <p>${escapeHtml(def.effect)}</p>
          <p class="mission-reward">${escapeHtml(def.beforeAfter)}</p>
          <p>Cost: ${cost}</p>
          <div class="panel-actions">
            <button type="button" data-upgrade="${def.id}" ${owned || !check.ok ? 'disabled' : ''}>${owned ? 'Installed' : `Install (${cost})`}</button>
          </div>
          ${!owned && !check.ok ? `<p class="panel-note">${escapeHtml(check.reason)}</p>` : ''}
        </div>`;
      }).join('')}
      <div class="panel-actions"><button id="btn-shipyard-close" type="button">Close</button></div>
    `;
    panel.querySelectorAll('[data-upgrade]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const res = purchaseUpgrade(state, btn.dataset.upgrade);
        if (!res.ok) return;
        sfx.discovery();
        saveGame(state);
        render();
      });
    });
    document.getElementById('btn-shipyard-close')?.addEventListener('click', () => {
      sfx.click();
      hideModal('shipyard-panel');
    });
  };
  render();
  showModal('shipyard-panel');
}

export function openFinalSequence(state) {
  const panel = document.getElementById('final-panel');
  const render = () => {
    const seq = state.finalSequence;
    if (!seq) return;
    const dots = FINAL_PATTERN.map((_, i) => {
      const cls = i < seq.progress ? 'dot done' : i === seq.progress ? 'dot next' : 'dot';
      return `<span class="${cls}"></span>`;
    }).join('');
    panel.innerHTML = `
      <h2>The Silent Array</h2>
      <p>Five fragments hum as one. Answer the array in four pulses — the same language as every scan before it.</p>
      <div class="scan-dots">${dots}</div>
      <div class="scan-buttons">
        <button type="button" data-final-pulse="0">Pulse 0 · low</button>
        <button type="button" data-final-pulse="1">Pulse 1 · mid</button>
        <button type="button" data-final-pulse="2">Pulse 2 · high</button>
      </div>
      ${seq.hintShown ? `<p class="panel-note">Hint: ${escapeHtml(FINAL_HINT)}</p>` : ''}
      ${seq.attempts > 0 && !seq.hintShown ? `<p class="panel-note">Failed attempts: ${seq.attempts} — a hint appears after 2.</p>` : ''}
      <div class="panel-actions"><button id="btn-final-cancel" type="button">Step back</button></div>
    `;
    panel.querySelectorAll('[data-final-pulse]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const res = submitFinalPulse(state, Number(btn.dataset.finalPulse));
        if (!res.ok) return;
        if (res.complete && res.victory) {
          sfx.discovery();
          hideModal('final-panel');
          transition(state, 'VICTORY');
          showVictory();
          saveGame(state);
          return;
        }
        if (res.wrong) sfx.scanFail();
        else sfx.scanPulse();
        render();
      });
    });
    document.getElementById('btn-final-cancel')?.addEventListener('click', () => {
      sfx.click();
      state.finalSequence = null;
      hideModal('final-panel');
    });
  };
  render();
  showModal('final-panel');
}

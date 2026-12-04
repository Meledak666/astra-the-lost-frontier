// Mission definitions for the campaign. G2 ships all six missions.
// Completion is event-driven: discovery/survey/final-sequence events are
// checked in progression-system.js. The Silent Array stays locked until
// the player holds all five archive fragments.

export const MISSIONS = {
  'first-signal': {
    id: 'first-signal',
    name: 'First Signal',
    objective: 'Travel to Vesper-4 and scan the frozen beacon.',
    hint: 'Select Vesper-4 on the galaxy map, confirm travel, then scan.',
    reward: { research: 5, credits: 10 },
    score: 100,
  },
  'heat-beneath': {
    id: 'heat-beneath',
    name: 'Heat Beneath',
    objective: 'Find thermal ore on Cinder Vale.',
    hint: 'Survey Cinder Vale, then search its surface for the thermal vents.',
    reward: { alloy: 10, credits: 15 },
    score: 150,
  },
  'tidal-memory': {
    id: 'tidal-memory',
    name: 'Tidal Memory',
    objective: 'Recover the tide archive on Pelagia.',
    hint: 'Pelagia opens after the first archive fragment. Its archive sleeps under the tide.',
    reward: { research: 10, credits: 20 },
    score: 200,
  },
  'dust-relay': {
    id: 'dust-relay',
    name: 'Dust Relay',
    objective: 'Find the hidden relay on Morrow-9.',
    hint: 'The relay answers only to resonance. Scan Morrow-9 first.',
    reward: { alloy: 5, research: 10 },
    score: 150,
  },
  'echoes-below': {
    id: 'echoes-below',
    name: 'Echoes Below',
    objective: 'Find the dormant probe on Nacre Moon.',
    hint: 'Three fragments open the way to Nacre Moon. The probe waits in the crystal caves.',
    reward: { research: 15, credits: 10 },
    score: 200,
  },
  'the-silent-array': {
    id: 'the-silent-array',
    name: 'The Silent Array',
    objective: 'Reach the Silent Array and complete the resonance sequence.',
    hint: 'Five archive fragments wake the final signal. The array answers in four pulses.',
    reward: { credits: 50 },
    score: 250,
  },
};

export function missionById(id) {
  return MISSIONS[id] ?? null;
}

export function totalMissions() {
  return Object.keys(MISSIONS).length;
}

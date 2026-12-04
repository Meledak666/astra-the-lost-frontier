// Shipyard upgrade definitions. Every upgrade changes a real gameplay
// value; the effect is read live by the systems that use it:
//  - ion-drive: navigation-system.calculateTravelCost (fuel x0.85)
//  - resonance-array: scanner-system.effectiveScanCost (energy -2) and
//    hints shown from the first pulse
//  - rover-survey-kit: rover-system battery max / drain / interact range

export const UPGRADES = {
  'ion-drive': {
    id: 'ion-drive',
    name: 'Ion Drive',
    cost: { alloy: 10, credits: 20 },
    effect: 'Fuel costs −15% on every route.',
    beforeAfter: 'Travel to Vesper-4: 12 fuel → 10 fuel',
  },
  'resonance-array': {
    id: 'resonance-array',
    name: 'Resonance Array',
    cost: { research: 15, credits: 15 },
    effect: 'Scan hints shown from the first pulse; scan energy −2.',
    beforeAfter: 'Scan on Vesper-4: 8 energy → 6 energy, hint at start',
  },
  'rover-survey-kit': {
    id: 'rover-survey-kit',
    name: 'Rover Survey Kit',
    cost: { alloy: 10, research: 10 },
    effect: 'Rover battery 100 → 150, slower drain, interact range 90 → 130.',
    beforeAfter: 'Battery 100 → 150 · drain 1.2/s → 0.8/s · range 90 → 130',
  },
};

export function upgradeById(id) {
  return UPGRADES[id] ?? null;
}

export function totalUpgrades() {
  return Object.keys(UPGRADES).length;
}

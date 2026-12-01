export function createExpeditionJournal() {
  return {
    milestones: [
      { id: 'kiln', title: 'Stoke the Solar Kiln', done: true },
      { id: 'condenser', title: 'Distill Brine Water', done: false },
      { id: 'palisade', title: 'Link 4 Prism Walls', done: false },
      { id: 'scorch', title: 'Scorch Stalker w/ Lantern', done: false },
      { id: 'broth', title: 'Cook Spiced Broth', done: false },
      { id: 'raid', title: 'Repel Night 2 Raid', done: false },
      { id: 'colossus', title: 'Topple Alkali Colossus', done: false },
      { id: 'beacon', title: 'Ignite the Solar Beacon', done: false },
    ],
    discovered: {
      scarab: true,
      moth: true,
      stalker: false,
      spitter: false,
      colossus: false,
    },
  };
}

export function updateJournalMilestones(state) {
  const j = state.journal;
  if (!j) return;
  const setDone = (id) => {
    const m = j.milestones.find((item) => item.id === id);
    if (m) m.done = true;
  };

  if (state.structures.some((s) => s.kind === 'condenser')) setDone('condenser');
  const wallCount = state.structures.filter((s) => s.kind === 'wall' || s.kind === 'gate').length;
  if (wallCount >= 4) setDone('palisade');
  if ((state.inventory.broth || 0) >= 2 || state.stats.cooked > 0) setDone('broth');
  if (state.structures.some((s) => s.kind === 'beacon')) setDone('beacon');
  if (state.stats.scorched > 0) setDone('scorch');
  if (state.stats.slain >= 4) setDone('raid');
  if (state.stats.colossusSlain > 0) setDone('colossus');

  for (const c of state.creatures) {
    if (j.discovered[c.kind] !== undefined) j.discovered[c.kind] = true;
  }
}

export function getBestiaryEntries() {
  return [
    { kind: 'scarab', name: 'Sun-Scarab', schedule: 'Noon · Salt Flats', weakness: 'Dodge lane + Caltrops', color: '#e08b43' },
    { kind: 'stalker', name: 'Prism-Stalker', schedule: 'Night · Salt Fog', weakness: 'Lantern Scorch (1.5x)', color: '#52f3ff' },
    { kind: 'spitter', name: 'Brine-Spitter', schedule: 'Night Surge · Lagoons', weakness: 'Prism Walls block acid', color: '#d988ff' },
    { kind: 'colossus', name: 'Alkali Colossus', schedule: 'Night Raid Boss', weakness: 'Lantern + Caltrops', color: '#ff7b29' },
    { kind: 'moth', name: 'Gilt-Moth', schedule: 'Dusk · Kiln Light', weakness: 'Drops Figs & Tallow', color: '#ffe588' },
    { kind: 'drake', name: 'Sulfur Drake', schedule: 'Dusk · Sulfur Caldera', weakness: 'Spear cleave + Canopy', color: '#ffd24c' },
    { kind: 'wraith', name: 'Salt Wraith', schedule: 'Brine Storm · Mist', weakness: 'Solar Beacon repels', color: '#7ef4ff' },
    { kind: 'crawler', name: 'Basalt Crawler', schedule: 'Noon · Basalt Ridge', weakness: 'Shatter w/ Glass Spear', color: '#a89f91' },
  ];
}

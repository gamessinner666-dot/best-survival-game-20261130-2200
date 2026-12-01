export function computeLinkedPalisadeSegments(structures) {
  const segments = [];
  const wallLike = structures.filter((s) => s.kind === 'wall' || s.kind === 'gate');
  for (let i = 0; i < wallLike.length; i++) {
    for (let j = i + 1; j < wallLike.length; j++) {
      const a = wallLike[i];
      const b = wallLike[j];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (d <= 118) {
        segments.push({ a, b, isGate: a.kind === 'gate' || b.kind === 'gate' });
      }
    }
  }
  return segments;
}

export function craftOrPlaceRecipe(state, recipeIndex, worldX, worldY, audio) {
  const recipe = RECIPES[recipeIndex];
  if (!recipe) return false;
  if (!canAffordRecipe(state.inventory, recipe)) {
    state.popups.push({
      x: state.player.x,
      y: state.player.y - 44,
      text: `NEED ${formatRecipeCost(recipe)}`,
      color: '#ff8a7a',
      life: 1.0,
      maxLife: 1.0,
      scale: 0.95,
    });
    return false;
  }

  if (recipe.type === 'gear') {
    if (recipe.id === 'spear' && state.player.hasSpear) return false;
    if (recipe.id === 'lantern' && state.player.hasLantern) return false;
    spendRecipeCost(state.inventory, recipe);
    if (recipe.id === 'spear') {
      state.player.hasSpear = true;
      state.player.spearDamage = 28;
    } else if (recipe.id === 'lantern') {
      state.player.hasLantern = true;
      state.player.lanternFuel = 100;
    }
    state.stats.crafted += 1;
    state.popups.push({
      x: state.player.x,
      y: state.player.y - 48,
      text: `FORGED ${recipe.name.toUpperCase()}`,
      color: '#ffe082',
      life: 1.4,
      maxLife: 1.4,
      scale: 1.15,
    });
    if (audio) audio.playBuild();
    return true;
  }

  // Place structure at cursor or forward of player
  const px = Number.isFinite(worldX) ? worldX : state.player.x + Math.cos(state.player.aimAngle) * 78;
  const py = Number.isFinite(worldY) ? worldY : state.player.y + Math.sin(state.player.aimAngle) * 78;
  const dist = Math.hypot(px - state.player.x, py - state.player.y);
  const clampedDist = Math.min(dist, 165);
  const angle = dist > 1 ? Math.atan2(py - state.player.y, px - state.player.x) : state.player.aimAngle;
  const tx = state.player.x + Math.cos(angle) * Math.max(54, clampedDist);
  const ty = state.player.y + Math.sin(angle) * Math.max(54, clampedDist);

  spendRecipeCost(state.inventory, recipe);
  const struct = {
    id: state.nextEntityId++,
    kind: recipe.id,
    x: tx,
    y: ty,
    radius: recipe.radius,
    hp: recipe.maxHp,
    maxHp: recipe.maxHp,
    fuel: recipe.id === 'kiln' || recipe.id === 'brazier' ? 88 : 0,
    waterStored: recipe.id === 'condenser' ? 2 : 0,
    flash: 0,
    buildPop: 0.35,
  };
  state.structures.push(struct);
  state.stats.built += 1;
  state.buildGhostIndex = -1;

  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    state.particles.push({
      x: tx,
      y: ty,
      vx: Math.cos(a) * 80,
      vy: Math.sin(a) * 80,
      life: 0.45,
      maxLife: 0.45,
      size: 3.5,
      color: recipe.id === 'kiln' ? '#ffb347' : '#80f5ff',
      gravity: 40,
    });
  }

  state.popups.push({
    x: tx,
    y: ty - 34,
    text: `BUILT ${recipe.name.toUpperCase()}`,
    color: '#ffe082',
    life: 1.35,
    maxLife: 1.35,
    scale: 1.1,
  });
  if (audio) audio.playBuild();
  return true;
}

export function stokeKilnOrCookBroth(state, action, audio) {
  const kiln = findNearestStructure(state, 'kiln', 145);
  if (!kiln) {
    state.popups.push({
      x: state.player.x,
      y: state.player.y - 42,
      text: 'STAND NEAR SOLAR KILN',
      color: '#ffae70',
      life: 1.0,
      maxLife: 1.0,
      scale: 0.95,
    });
    return false;
  }

  if (action === 'stoke') {
    if ((state.inventory.sulfur || 0) < 1) {
      state.popups.push({
        x: kiln.x,
        y: kiln.y - 36,
        text: 'NEED 1 SULFUR TO STOKE',
        color: '#ff8a7a',
        life: 1.0,
        maxLife: 1.0,
        scale: 0.95,
      });
      return false;
    }
    state.inventory.sulfur -= 1;
    kiln.fuel = Math.min(100, kiln.fuel + 35);
    state.player.warmth = Math.min(100, state.player.warmth + 18);
    state.popups.push({
      x: kiln.x,
      y: kiln.y - 42,
      text: 'STOKED +35% · -1 SULFUR',
      color: '#ffd166',
      life: 1.5,
      maxLife: 1.5,
      scale: 1.12,
    });
    if (audio) audio.playStoke();
    return true;
  }

  if (action === 'cook') {
    if ((state.inventory.figs || 0) < 2 || kiln.fuel < 12) {
      state.popups.push({
        x: kiln.x,
        y: kiln.y - 36,
        text: 'NEED 2 FIGS & LIT KILN',
        color: '#ff8a7a',
        life: 1.0,
        maxLife: 1.0,
        scale: 0.95,
      });
      return false;
    }
    state.inventory.figs -= 2;
    kiln.fuel = Math.max(0, kiln.fuel - 10);
    state.inventory.broth = (state.inventory.broth || 0) + 1;
    state.stats.crafted += 1;
    state.popups.push({
      x: kiln.x,
      y: kiln.y - 44,
      text: '+1 SPICED BROTH (-10% FUEL)',
      color: '#95f9c3',
      life: 1.5,
      maxLife: 1.5,
      scale: 1.1,
    });
    if (audio) audio.playStoke();
    return true;
  }

  return false;
}

export function getRecipeList() {
  return RECIPES;
}

export function canAffordRecipe(inventory, recipe) {
  for (const [item, count] of Object.entries(recipe.cost)) {
    if ((inventory[item] || 0) < count) return false;
  }
  return true;
}

export function updateStructures(state, dt) {
  for (let i = state.structures.length - 1; i >= 0; i--) {
    const s = state.structures[i];
    if (s.flash > 0) s.flash = Math.max(0, s.flash - dt);
    if (s.buildPop > 0) s.buildPop = Math.max(0, s.buildPop - dt);
    if ((s.kind === 'kiln' || s.kind === 'brazier') && s.fuel > 0) {
      const burnRate = state.weather === 'brine_storm' ? 1.55 : s.kind === 'brazier' ? 0.65 : 0.95;
      s.fuel = Math.max(0, s.fuel - burnRate * dt);
      if (Math.random() < dt * (s.kind === 'kiln' ? 7 : 4)) {
        state.particles.push({
          x: s.x + (Math.random() - 0.5) * 14,
          y: s.y - 14,
          vx: (Math.random() - 0.5) * 18 - (state.weather === 'dust_squall' ? 35 : 0),
          vy: -32 - Math.random() * 26,
          life: 0.65 + Math.random() * 0.45,
          maxLife: 1.1,
          size: 2.5 + Math.random() * 2.5,
          color: Math.random() < 0.5 ? '#ffe082' : '#ff8c3a',
          gravity: -12,
        });
      }
    }
    if (s.kind === 'condenser') {
      s.waterStored = Math.min(3, (s.waterStored || 0) + dt * (state.weather === 'salt_fog' ? 0.14 : 0.06));
    }
    if (s.hp <= 0) {
      state.structures.splice(i, 1);
    }
  }
}

export function findNearestStructure(state, kind, maxDist) {
  let best = null;
  let bestDist = maxDist;
  for (const s of state.structures) {
    if (kind && s.kind !== kind) continue;
    const d = Math.hypot(s.x - state.player.x, s.y - state.player.y);
    if (d < bestDist) {
      bestDist = d;
      best = s;
    }
  }
  return best;
}

function spendRecipeCost(inventory, recipe) {
  for (const [item, count] of Object.entries(recipe.cost)) {
    inventory[item] = Math.max(0, (inventory[item] || 0) - count);
  }
}

function formatRecipeCost(recipe) {
  return Object.entries(recipe.cost)
    .map(([k, v]) => `${v} ${k.toUpperCase()}`)
    .join(' + ');
}

const RECIPES = [
  { id: 'kiln', key: '1', name: 'Solar Kiln', type: 'structure', radius: 26, maxHp: 140, cost: { timber: 3, saltglass: 2 }, note: 'Warmth, cooking & night ward' },
  { id: 'wall', key: '2', name: 'Prism Wall', type: 'structure', radius: 24, maxHp: 160, cost: { timber: 2, saltglass: 2 }, note: 'Auto-links into fortified fence' },
  { id: 'gate', key: '3', name: 'Brass Gate', type: 'structure', radius: 24, maxHp: 150, cost: { timber: 3, saltglass: 2 }, note: 'Passable ally sluice gate' },
  { id: 'caltrops', key: '4', name: 'Glass Caltrops', type: 'structure', radius: 22, maxHp: 85, cost: { saltglass: 2, sulfur: 1 }, note: 'Shreds chargers (-22 DMG)' },
  { id: 'condenser', key: '5', name: 'Brine Condenser', type: 'structure', radius: 25, maxHp: 110, cost: { timber: 2, saltglass: 3 }, note: 'Distills clean drinking water' },
  { id: 'canopy', key: '6', name: 'Shade Canopy', type: 'structure', radius: 32, maxHp: 120, cost: { timber: 4, saltglass: 2 }, note: 'Blocks dust squall + heals' },
  { id: 'brazier', key: '7', name: 'Sulfur Brazier', type: 'structure', radius: 18, maxHp: 100, cost: { sulfur: 2, saltglass: 2 }, note: 'Perimeter night ward light' },
  { id: 'turret', key: '8', name: 'Refraction Lens', type: 'structure', radius: 22, maxHp: 120, cost: { saltglass: 4, sulfur: 2 }, note: 'Auto-scorches night stalkers' },
  { id: 'beacon', key: '9', name: 'Solar Beacon', type: 'structure', radius: 30, maxHp: 220, cost: { saltglass: 6, sulfur: 4, timber: 4 }, note: 'Endgame rescue sky-spire' },
  { id: 'spear', key: '0', name: 'Glass Spear', type: 'gear', radius: 0, maxHp: 0, cost: { timber: 2, saltglass: 3 }, note: '28 DMG + crystal cleave' },
  { id: 'lantern', key: '-', name: 'Mirror Lantern', type: 'gear', radius: 0, maxHp: 0, cost: { saltglass: 2, sulfur: 2 }, note: 'Scorches Stalkers (1.5x DMG)' },
  { id: 'salve', key: '=', name: 'Alkali Salve', type: 'gear', radius: 0, maxHp: 0, cost: { figs: 2, saltglass: 1 }, note: 'Instant +45 HP poultice' },
  { id: 'flare', key: 'F1', name: 'Sulfur Flare', type: 'structure', radius: 18, maxHp: 60, cost: { sulfur: 2, timber: 1 }, note: 'Blinds raid pack in salt fog' },
  { id: 'shield', key: 'F2', name: 'Sun-Glass Buckler', type: 'gear', radius: 0, maxHp: 0, cost: { saltglass: 4, timber: 2 }, note: 'Halves Colossus slam impact' },
];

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
    discovered: { scarab: true, moth: true, stalker: false, spitter: false, colossus: false },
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
  if (state.structures.filter((s) => s.kind === 'wall' || s.kind === 'gate').length >= 4) setDone('palisade');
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

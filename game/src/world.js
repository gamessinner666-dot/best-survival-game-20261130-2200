export function generateSaltFlatWorld(seed) {
  const rng = createSeededRandom(seed);
  const radius = 1480;

  const brinePools = [
    { x: -375, y: -235, rx: 210, ry: 122, rot: -0.28, depth: 1.0, kind: 'turquoise', lobes: [1.0, 0.86, 1.12, 0.92, 1.08, 0.84, 1.04, 0.95] },
    { x: 435, y: -265, rx: 165, ry: 118, rot: 0.36, depth: 0.92, kind: 'sulfur_pool', lobes: [1.08, 0.88, 1.04, 0.9, 1.14, 0.85, 0.98, 0.92] },
    { x: -490, y: 315, rx: 195, ry: 108, rot: 0.22, depth: 0.95, kind: 'turquoise', lobes: [0.94, 1.12, 0.88, 1.06, 0.92, 1.1, 0.86, 1.02] },
    { x: 410, y: 365, rx: 220, ry: 126, rot: -0.34, depth: 1.0, kind: 'turquoise', lobes: [1.1, 0.85, 1.05, 0.95, 1.08, 0.82, 1.0, 0.9] },
    { x: 20, y: -575, rx: 245, ry: 120, rot: 0.06, depth: 0.88, kind: 'sulfur_pool', lobes: [1.0, 0.9, 1.15, 0.88, 1.02, 0.92, 1.1, 0.86] },
    { x: -790, y: -20, rx: 165, ry: 200, rot: -0.14, depth: 0.9, kind: 'turquoise', lobes: [1.06, 0.9, 1.0, 0.86, 1.12, 0.92, 1.04, 0.88] },
    { x: 830, y: 30, rx: 175, ry: 150, rot: 0.28, depth: 0.95, kind: 'sulfur_pool', lobes: [0.96, 1.1, 0.86, 1.08, 0.9, 1.04, 0.92, 1.06] },
  ];

  const ironstoneSpires = [];
  for (let i = 0; i < 24; i++) {
    const angle = (i / 24) * Math.PI * 2 + rng() * 0.25;
    const dist = 340 + rng() * 880;
    const x = Math.cos(angle) * dist;
    const y = Math.sin(angle) * dist;
    if (isInsideBrinePool(x, y, brinePools, 48)) continue;
    ironstoneSpires.push({
      x,
      y,
      r: 26 + rng() * 22,
      h: 44 + rng() * 34,
      tilt: (rng() - 0.5) * 0.28,
      facets: 4 + Math.floor(rng() * 3),
    });
  }

  const nodes = [];
  let nextId = 1;
  const nodeConfigs = [
    { kind: 'saltglass', count: 34, hp: 3, radius: 22, item: 'saltglass', amount: 2 },
    { kind: 'sulfur', count: 26, hp: 3, radius: 20, item: 'sulfur', amount: 2 },
    { kind: 'ironwood', count: 32, hp: 3, radius: 24, item: 'timber', amount: 2 },
    { kind: 'figbush', count: 24, hp: 2, radius: 19, item: 'figs', amount: 2 },
  ];

  // Guarantee rich starter resources near camp clearing
  const guaranteed = [
    { kind: 'saltglass', x: 165, y: -62 },
    { kind: 'sulfur', x: -172, y: -96 },
    { kind: 'ironwood', x: -195, y: 125 },
    { kind: 'figbush', x: 145, y: 132 },
    { kind: 'saltglass', x: -85, y: -205 },
    { kind: 'ironwood', x: 248, y: 42 },
  ];

  for (const g of guaranteed) {
    const cfg = nodeConfigs.find((c) => c.kind === g.kind);
    nodes.push({
      id: nextId++,
      kind: g.kind,
      x: g.x,
      y: g.y,
      radius: cfg.radius,
      hp: cfg.hp,
      maxHp: cfg.hp,
      item: cfg.item,
      amount: cfg.amount,
      shake: 0,
      respawnTimer: 0,
      variant: Math.floor(rng() * 4),
    });
  }

  for (const cfg of nodeConfigs) {
    let placed = 0;
    let attempts = 0;
    while (placed < cfg.count && attempts < cfg.count * 12) {
      attempts++;
      const angle = rng() * Math.PI * 2;
      const dist = 210 + rng() * 1020;
      const x = Math.cos(angle) * dist;
      const y = Math.sin(angle) * dist;
      if (isInsideBrinePool(x, y, brinePools, 34)) continue;
      if (nodes.some((n) => Math.hypot(n.x - x, n.y - y) < 88)) continue;
      if (ironstoneSpires.some((s) => Math.hypot(s.x - x, s.y - y) < s.r + 36)) continue;
      nodes.push({
        id: nextId++,
        kind: cfg.kind,
        x,
        y,
        radius: cfg.radius,
        hp: cfg.hp,
        maxHp: cfg.hp,
        item: cfg.item,
        amount: cfg.amount,
        shake: 0,
        respawnTimer: 0,
        variant: Math.floor(rng() * 4),
      });
      placed++;
    }
  }

  // Salt hex cracks and ochre ridges for painterly ground detail
  const saltPatches = [];
  for (let i = 0; i < 52; i++) {
    const angle = (i / 52) * Math.PI * 2 + rng() * 0.12;
    const dist = 165 + rng() * 1120;
    saltPatches.push({
      x: Math.cos(angle) * dist,
      y: Math.sin(angle) * dist,
      r: 45 + rng() * 75,
      tone: rng(),
      sides: 6,
      rot: rng() * Math.PI,
    });
  }

  // Storytelling ground props: sun-bleached leviathan rib-bones & layered basalt ledges
  const landmarks = [
    { kind: 'ribs', x: 242, y: -158, rot: -0.35, scale: 1.05 },
    { kind: 'ribs', x: -285, y: 175, rot: 0.42, scale: 0.92 },
    { kind: 'ledge', x: 186, y: 178, rot: -0.18, scale: 1.1 },
    { kind: 'ledge', x: -248, y: -186, rot: 0.24, scale: 1.0 },
    { kind: 'cairn', x: -32, y: -232, rot: 0, scale: 1.0 },
  ];

  return {
    seed,
    radius,
    brinePools,
    ironstoneSpires,
    nodes,
    saltPatches,
    landmarks,
  };
}

export function harvestResourceNode(state, node, audio) {
  if (!node || node.hp <= 0) return false;
  node.hp -= 1;
  node.shake = 0.24;
  state.camera.shake = Math.max(state.camera.shake, 4.5);

  const color =
    node.kind === 'saltglass' ? '#7ef4ff' :
    node.kind === 'sulfur' ? '#ffd24c' :
    node.kind === 'ironwood' ? '#c98a5b' : '#f07167';

  for (let i = 0; i < 9; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 55 + Math.random() * 115;
    state.particles.push({
      x: node.x,
      y: node.y - 10,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp - 35,
      life: 0.45 + Math.random() * 0.25,
      maxLife: 0.7,
      size: 3 + Math.random() * 4,
      color,
      gravity: 160,
    });
  }

  if (audio) audio.playGather();

  if (node.hp <= 0) {
    const bonus = state.player.hasSpear && node.kind === 'saltglass' ? 1 : 0;
    const total = node.amount + bonus;
    state.inventory[node.item] = (state.inventory[node.item] || 0) + total;
    state.stats.gathered += total;
    node.respawnTimer = 46;

    const labelMap = {
      saltglass: 'SALTGLASS',
      sulfur: 'SULFUR',
      timber: 'TIMBER',
      figs: 'ALKALI FIGS',
    };
    state.popups.push({
      x: node.x,
      y: node.y - 26,
      text: `+${total} ${labelMap[node.item] || node.item.toUpperCase()}`,
      color,
      life: 1.35,
      maxLife: 1.35,
      scale: 1.15,
    });
    return true;
  }

  state.popups.push({
    x: node.x,
    y: node.y - 22,
    text: `+1 ${node.item.toUpperCase()}`,
    color,
    life: 0.85,
    maxLife: 0.85,
    scale: 0.95,
  });
  state.inventory[node.item] = (state.inventory[node.item] || 0) + 1;
  state.stats.gathered += 1;
  return true;
}

export function isInsideBrinePool(x, y, pools, pad = 0) {
  for (const p of pools) {
    const dx = x - p.x;
    const dy = y - p.y;
    const cos = Math.cos(-p.rot);
    const sin = Math.sin(-p.rot);
    const lx = dx * cos - dy * sin;
    const ly = dx * sin + dy * cos;
    const nx = lx / (p.rx + pad);
    const ny = ly / (p.ry + pad);
    if (nx * nx + ny * ny < 1) return true;
  }
  return false;
}

export function updateWorldNodes(state, dt) {
  for (const node of state.world.nodes) {
    if (node.shake > 0) node.shake = Math.max(0, node.shake - dt);
    if (node.hp <= 0) {
      node.respawnTimer -= dt;
      if (node.respawnTimer <= 0) {
        node.hp = node.maxHp;
      }
    }
  }
}

function createSeededRandom(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

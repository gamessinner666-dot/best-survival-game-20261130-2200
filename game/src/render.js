import { computeLinkedPalisadeSegments, getRecipeList } from './crafting.js';
import { renderVolumetricNightLighting, renderWeatherAtmosphere } from './lighting.js';
import { getBrineSurgeFactor } from './weather.js';

let saltGrainPattern = null;

export function renderSaltglassWorld(ctx, state, width, height) {
  const shakeX = state.camera.shake > 0 ? (Math.random() - 0.5) * state.camera.shake : 0;
  const shakeY = state.camera.shake > 0 ? (Math.random() - 0.5) * state.camera.shake : 0;
  const camX = state.camera.x + shakeX;
  const camY = state.camera.y + shakeY;

  ctx.save();
  renderSaltFlatTerrain(ctx, state, width, height, camX, camY);

  ctx.translate(width / 2 - camX, height / 2 - camY);

  // Worn radial footpaths around camp kiln
  renderCampFootpaths(ctx, state);

  // Storytelling ground landmarks (sun-bleached rib-bones, basalt ledges, survey cairns)
  for (const lm of state.world.landmarks || []) {
    drawGroundLandmark(ctx, lm);
  }

  // Ground footprints
  for (const fp of state.footprints) {
    const a = Math.min(1, fp.life / fp.maxLife) * 0.28;
    ctx.fillStyle = `rgba(92, 72, 52, ${a.toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(fp.x, fp.y, 4.5, 2.5, fp.angle, 0, Math.PI * 2);
    ctx.fill();
  }

  // Ground telegraphs (charge lanes, lunge cones, boss slam ring, acid lob target rings)
  renderCombatTelegraphs(ctx, state);

  // Auto-connecting linked prism palisade fence beams
  renderLinkedPalisades(ctx, state);

  // Build placement ghost preview with snap-link lines
  if (state.buildGhostIndex >= 0) {
    renderBuildPlacementGhost(ctx, state);
  }

  // Depth-sorted 3/4 entities
  const renderList = [];
  for (const s of state.world.ironstoneSpires) {
    renderList.push({ y: s.y, draw: () => drawIronstoneSpire(ctx, s) });
  }
  for (const n of state.world.nodes) {
    if (n.hp > 0) renderList.push({ y: n.y, draw: () => drawResourceNode(ctx, n) });
  }
  for (const st of state.structures) {
    renderList.push({ y: st.kind === 'caltrops' ? st.y - 40 : st.y, draw: () => drawStructure(ctx, st, state) });
  }
  for (const c of state.creatures) {
    renderList.push({ y: c.y, draw: () => drawCreature(ctx, c, state) });
  }
  renderList.push({ y: state.player.y, draw: () => drawWayfarer(ctx, state) });

  renderList.sort((a, b) => a.y - b.y);
  for (const item of renderList) item.draw();

  // Arcing acid projectiles
  for (const pr of state.projectiles) {
    const arc = Math.sin(pr.progress * Math.PI) * 68;
    ctx.save();
    ctx.fillStyle = 'rgba(20, 14, 30, 0.38)';
    ctx.beginPath();
    ctx.ellipse(pr.x, pr.y, 9, 5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#c77dff';
    ctx.strokeStyle = '#1a1822';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(pr.x, pr.y - arc, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#f5dcff';
    ctx.beginPath();
    ctx.arc(pr.x - 3, pr.y - arc - 3, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // World particles
  for (const pt of state.particles) {
    const alpha = Math.max(0, Math.min(1, pt.life / pt.maxLife));
    ctx.globalAlpha = alpha;
    ctx.fillStyle = pt.color;
    ctx.strokeStyle = '#1a1822';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
    ctx.fill();
    if (pt.size > 3) ctx.stroke();
  }
  ctx.globalAlpha = 1;

  ctx.restore();

  // Volumetric day/dusk/night lighting & atmospheric weather
  renderVolumetricNightLighting(ctx, state, width, height, camX, camY);
  renderWeatherAtmosphere(ctx, state, width, height);

  // Floating combat/gather/tradeoff popups (above lighting, zero wash-out)
  ctx.save();
  ctx.translate(width / 2 - camX, height / 2 - camY);
  for (const pop of state.popups) {
    const alpha = Math.min(1, (pop.life / pop.maxLife) * 1.6);
    ctx.globalAlpha = alpha;
    const fontSize = Math.round(17 * (pop.scale || 1));
    ctx.font = `900 ${fontSize}px Georgia, "Palatino Linotype", serif`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 4.5;
    ctx.strokeStyle = '#120f1a';
    ctx.strokeText(pop.text, pop.x, pop.y);
    ctx.fillStyle = pop.color;
    ctx.fillText(pop.text, pop.x, pop.y);
  }
  ctx.restore();
  ctx.globalAlpha = 1;
}

export function renderSaltFlatTerrain(ctx, state, width, height, camX, camY) {
  // Base warm sun-bleached alkali salt flat
  const bg = ctx.createLinearGradient(0, 0, 0, height);
  bg.addColorStop(0, '#dfd2b8');
  bg.addColorStop(0.5, '#d1be9c');
  bg.addColorStop(1, '#c1aa86');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  ctx.save();
  ctx.translate(width / 2 - camX, height / 2 - camY);

  // Pre-baked stippled alkali salt grain & hairline crack pattern
  if (!saltGrainPattern) {
    saltGrainPattern = createSaltGrainPattern(ctx);
  }
  if (saltGrainPattern) {
    ctx.fillStyle = saltGrainPattern;
    ctx.fillRect(camX - width * 0.65, camY - height * 0.65, width * 1.3, height * 1.3);
  }

  // Organic hexagonal salt-crust plates
  for (const patch of state.world.saltPatches) {
    if (Math.abs(patch.x - camX) > width * 0.72 || Math.abs(patch.y - camY) > height * 0.72) continue;
    ctx.save();
    ctx.translate(patch.x, patch.y);
    ctx.rotate(patch.rot);
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const rx = Math.cos(a) * patch.r;
      const ry = Math.sin(a) * patch.r * 0.72;
      if (i === 0) ctx.moveTo(rx, ry);
      else ctx.lineTo(rx, ry);
    }
    ctx.closePath();
    ctx.fillStyle = patch.tone > 0.5 ? 'rgba(248, 242, 228, 0.16)' : 'rgba(166, 134, 96, 0.14)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(128, 102, 72, 0.18)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
  }

  // Multi-biome terrain ground washes (Amber Sulfur Caldera NE + Obsidian Basalt Ridge SE)
  const sulfurZone = ctx.createRadialGradient(440, -270, 80, 440, -270, 460);
  sulfurZone.addColorStop(0, 'rgba(218, 162, 68, 0.36)');
  sulfurZone.addColorStop(0.65, 'rgba(196, 134, 52, 0.16)');
  sulfurZone.addColorStop(1, 'rgba(196, 134, 52, 0)');
  ctx.fillStyle = sulfurZone;
  ctx.beginPath();
  ctx.arc(440, -270, 460, 0, Math.PI * 2);
  ctx.fill();

  const basaltZone = ctx.createRadialGradient(420, 260, 60, 420, 260, 390);
  basaltZone.addColorStop(0, 'rgba(78, 66, 74, 0.34)');
  basaltZone.addColorStop(0.65, 'rgba(92, 74, 72, 0.16)');
  basaltZone.addColorStop(1, 'rgba(92, 74, 72, 0)');
  ctx.fillStyle = basaltZone;
  ctx.beginPath();
  ctx.arc(420, 260, 390, 0, Math.PI * 2);
  ctx.fill();

  // Living multi-lobed geothermal pools (dynamically swell during Brine Surge!)
  const surge = getBrineSurgeFactor(state).scale;
  const wave = Math.sin(state.clock * 2.2) * 3;
  for (const pool of state.world.brinePools) {
    const isSulfur = pool.kind === 'sulfur_pool';
    const prx = pool.rx * (isSulfur ? 1 : surge);
    const pry = pool.ry * (isSulfur ? 1 : surge);
    ctx.save();
    ctx.translate(pool.x, pool.y);
    ctx.rotate(pool.rot);

    // Wet dark alkali mud apron
    ctx.fillStyle = isSulfur ? 'rgba(122, 82, 38, 0.35)' : 'rgba(72, 92, 92, 0.28)';
    traceOrganicPool(ctx, prx + 24, pry + 19, pool.lobes);
    ctx.fill();

    // Encrusted mineral salt shelf
    ctx.fillStyle = isSulfur ? '#ecd69f' : '#f2e8d4';
    ctx.strokeStyle = isSulfur ? '#9a6f33' : '#8b7355';
    ctx.lineWidth = 2;
    traceOrganicPool(ctx, prx + 14, pry + 11, pool.lobes);
    ctx.fill();
    ctx.stroke();

    // Shallow sunlit shelf
    ctx.fillStyle = isSulfur ? '#e0a93b' : '#47c1c7';
    ctx.strokeStyle = '#1a1822';
    ctx.lineWidth = 2.2;
    traceOrganicPool(ctx, prx, pry, pool.lobes);
    ctx.fill();
    ctx.stroke();

    // Mid basin
    ctx.fillStyle = isSulfur ? '#b56c24' : '#1f8798';
    traceOrganicPool(ctx, prx * 0.76, pry * 0.74, pool.lobes);
    ctx.fill();

    // Deep thermal core
    ctx.fillStyle = isSulfur ? '#6e3819' : '#114a5e';
    traceOrganicPool(ctx, prx * 0.46, pry * 0.44, pool.lobes);
    ctx.fill();

    // Shimmering caustic web & animated foam ring
    ctx.strokeStyle = isSulfur ? 'rgba(255, 242, 184, 0.55)' : 'rgba(180, 250, 255, 0.52)';
    ctx.lineWidth = 1.6;
    for (let k = -1; k <= 1; k++) {
      ctx.beginPath();
      ctx.ellipse(k * 28 + wave, k * 14 - wave * 0.5, prx * 0.34, pry * 0.16, 0.25 * k, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.strokeStyle = isSulfur ? 'rgba(255, 240, 178, 0.74)' : 'rgba(224, 252, 255, 0.76)';
    ctx.lineWidth = 2.4;
    ctx.setLineDash([14, 10]);
    traceOrganicPool(ctx, prx - 10 + wave * 0.5, pry - 8 + wave * 0.35, pool.lobes);
    ctx.stroke();
    ctx.setLineDash([]);

    // Rising translucent geothermal steam wisps
    for (let m = 0; m < 3; m++) {
      const sx = (m - 1) * 44 + Math.sin(state.clock + m * 2) * 12;
      const sy = -18 - ((state.clock * 14 + m * 24) % 42);
      ctx.fillStyle = isSulfur ? 'rgba(255, 232, 168, 0.18)' : 'rgba(220, 252, 255, 0.16)';
      ctx.beginPath();
      ctx.ellipse(sx, sy, 26, 11, -0.15, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Canyon rim boundary
  ctx.strokeStyle = 'rgba(124, 50, 33, 0.55)';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(0, 0, state.world.radius, 0, Math.PI * 2);
  ctx.stroke();

  ctx.restore();
}

function renderCampFootpaths(ctx, state) {
  const kiln = state.structures.find((s) => s.kind === 'kiln');
  if (!kiln) return;
  ctx.save();
  ctx.strokeStyle = 'rgba(154, 126, 92, 0.34)';
  ctx.lineWidth = 18;
  ctx.lineCap = 'round';
  for (const s of state.structures) {
    if (s.kind === 'kiln' || s.kind === 'caltrops') continue;
    if (Math.hypot(s.x - kiln.x, s.y - kiln.y) < 230) {
      ctx.beginPath();
      ctx.moveTo(kiln.x, kiln.y + 6);
      ctx.lineTo(s.x, s.y + 6);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawGroundLandmark(ctx, lm) {
  ctx.save();
  ctx.translate(lm.x, lm.y);
  ctx.rotate(lm.rot);
  ctx.scale(lm.scale, lm.scale);
  ctx.strokeStyle = '#2a2224';
  ctx.lineWidth = 1.8;

  if (lm.kind === 'ribs') {
    // Sun-bleached leviathan rib-bones half-buried in salt
    ctx.fillStyle = 'rgba(26, 22, 34, 0.22)';
    ctx.beginPath();
    ctx.ellipse(0, 8, 42, 14, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ede4cf';
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(i * 14 - 4, 8);
      ctx.quadraticCurveTo(i * 14 - 12, -16, i * 14 + 4, -22 + Math.abs(i) * 3);
      ctx.quadraticCurveTo(i * 14 - 2, -12, i * 14 + 3, 8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  } else if (lm.kind === 'ledge') {
    // Layered 3/4 basalt rock shelf
    ctx.fillStyle = 'rgba(24, 20, 32, 0.25)';
    ctx.beginPath();
    ctx.ellipse(6, 10, 48, 18, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#5e5352';
    ctx.beginPath();
    ctx.moveTo(-44, 6);
    ctx.lineTo(-32, -12);
    ctx.lineTo(28, -14);
    ctx.lineTo(44, 4);
    ctx.lineTo(22, 14);
    ctx.lineTo(-30, 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#8b7a72';
    ctx.beginPath();
    ctx.moveTo(-32, -12);
    ctx.lineTo(28, -14);
    ctx.lineTo(18, -2);
    ctx.lineTo(-26, -1);
    ctx.closePath();
    ctx.fill();
  } else if (lm.kind === 'cairn') {
    // Weathered brass-and-stone survey cairn
    ctx.fillStyle = '#6d625d';
    ctx.beginPath();
    ctx.ellipse(0, 4, 15, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(0, -4, 10, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#c99b52';
    ctx.beginPath();
    ctx.arc(0, -11, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

function renderLinkedPalisades(ctx, state) {
  const segments = computeLinkedPalisadeSegments(state.structures);
  ctx.save();
  for (const seg of segments) {
    const { a, b, isGate } = seg;
    // Shadow beneath linked fence
    ctx.strokeStyle = 'rgba(18, 16, 28, 0.34)';
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.moveTo(a.x + 3, a.y + 8);
    ctx.lineTo(b.x + 3, b.y + 8);
    ctx.stroke();

    // Outer charcoal ink border
    ctx.strokeStyle = '#1a1822';
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y - 6);
    ctx.lineTo(b.x, b.y - 6);
    ctx.stroke();

    // Translucent cyan prism fence panel (or warm brass bars for Gate)
    ctx.strokeStyle = isGate ? '#c99b52' : '#52c8dc';
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y - 6);
    ctx.lineTo(b.x, b.y - 6);
    ctx.stroke();

    // Specular prism highlight
    ctx.strokeStyle = isGate ? '#ffe599' : '#c6fbff';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y - 9);
    ctx.lineTo(b.x, b.y - 9);
    ctx.stroke();
  }
  ctx.restore();
}

function renderCombatTelegraphs(ctx, state) {
  for (const c of state.creatures) {
    if (c.telegraphTimer <= 0) continue;
    const progress = 1 - c.telegraphTimer / c.telegraphMax;
    ctx.save();
    ctx.translate(c.x, c.y);

    if (c.kind === 'colossus') {
      // Dramatic heavy radial ground-slam ring!
      const rad = 108;
      ctx.fillStyle = `rgba(255, 86, 54, ${(0.18 + progress * 0.24).toFixed(3)})`;
      ctx.strokeStyle = '#ff6b35';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, rad, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = 'rgba(255, 190, 72, 0.34)';
      ctx.beginPath();
      ctx.arc(0, 0, rad * progress, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      continue;
    }

    ctx.rotate(c.telegraphAngle);
    if (c.kind === 'scarab') {
      const len = 190;
      ctx.fillStyle = `rgba(255, 166, 43, ${(0.18 + progress * 0.22).toFixed(3)})`;
      ctx.strokeStyle = '#ff9f1c';
      ctx.lineWidth = 2.4;
      ctx.setLineDash([10, 6]);
      ctx.beginPath();
      ctx.rect(14, -22, len, 44);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(255, 102, 51, 0.38)';
      ctx.fillRect(14, -22, len * progress, 44);
    } else if (c.kind === 'stalker') {
      const len = 152;
      ctx.fillStyle = `rgba(255, 77, 90, ${(0.22 + progress * 0.28).toFixed(3)})`;
      ctx.strokeStyle = '#ff4d5a';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, len, -0.34, 0.34);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  // Brine-Spitter acid lob ground target rings
  for (const pr of state.projectiles) {
    ctx.save();
    ctx.fillStyle = 'rgba(186, 98, 255, 0.20)';
    ctx.strokeStyle = '#d988ff';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(pr.targetX, pr.targetY, pr.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = 'rgba(217, 136, 255, 0.38)';
    ctx.beginPath();
    ctx.arc(pr.targetX, pr.targetY, pr.radius * pr.progress, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function renderBuildPlacementGhost(ctx, state) {
  const recipe = getRecipeList()[state.buildGhostIndex];
  if (!recipe) return;
  const tx = state.player.x + Math.cos(state.player.aimAngle) * 96;
  const ty = state.player.y + Math.sin(state.player.aimAngle) * 96;

  // Draw glowing cyan auto-link preview lines to nearby Prism Walls!
  if (recipe.id === 'wall' || recipe.id === 'gate') {
    ctx.save();
    ctx.strokeStyle = '#7ef4ff';
    ctx.lineWidth = 4;
    ctx.setLineDash([8, 6]);
    for (const s of state.structures) {
      if ((s.kind === 'wall' || s.kind === 'gate') && Math.hypot(s.x - tx, s.y - ty) <= 130) {
        ctx.beginPath();
        ctx.moveTo(tx, ty - 6);
        ctx.lineTo(s.x, s.y - 6);
        ctx.stroke();
      }
    }
    ctx.setLineDash([]);
    ctx.restore();
  }

  ctx.save();
  ctx.translate(tx, ty);
  ctx.fillStyle = 'rgba(126, 244, 255, 0.22)';
  ctx.strokeStyle = '#7ef4ff';
  ctx.lineWidth = 2.5;
  ctx.setLineDash([7, 5]);
  ctx.beginPath();
  ctx.arc(0, 0, recipe.radius + 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.globalAlpha = 0.65;
  drawStructure(ctx, { kind: recipe.id, x: 0, y: 0, radius: recipe.radius, fuel: 70, flash: 0 }, state);
  ctx.globalAlpha = 1;

  ctx.font = 'bold 13px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#e8fdff';
  ctx.strokeStyle = '#14121b';
  ctx.lineWidth = 3.5;
  ctx.strokeText(`LINK ${recipe.name.toUpperCase()}`, 0, recipe.radius + 26);
  ctx.fillText(`LINK ${recipe.name.toUpperCase()}`, 0, recipe.radius + 26);
  ctx.restore();
}

function drawIronstoneSpire(ctx, s) {
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.fillStyle = 'rgba(26, 22, 36, 0.34)';
  ctx.beginPath();
  ctx.ellipse(18, 11, s.r * 1.25, s.r * 0.56, 0.22, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#1a1822';
  ctx.lineWidth = 2.2;
  ctx.fillStyle = '#9e4730';
  ctx.beginPath();
  ctx.moveTo(-s.r, 5);
  ctx.lineTo(-s.r * 0.45, -s.h);
  ctx.lineTo(s.r * 0.3, -s.h * 0.85);
  ctx.lineTo(s.r, 6);
  ctx.lineTo(0, s.r * 0.45);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#cf744e';
  ctx.beginPath();
  ctx.moveTo(-s.r, 5);
  ctx.lineTo(-s.r * 0.45, -s.h);
  ctx.lineTo(0, s.r * 0.45);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#efe5cf';
  ctx.beginPath();
  ctx.moveTo(-s.r * 0.45, -s.h);
  ctx.lineTo(-s.r * 0.1, -s.h * 0.72);
  ctx.lineTo(s.r * 0.28, -s.h * 0.85);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawResourceNode(ctx, n) {
  const jx = n.shake > 0 ? Math.sin(n.shake * 55) * 4 : 0;
  ctx.save();
  ctx.translate(n.x + jx, n.y);

  // Directional ground shadow
  ctx.fillStyle = 'rgba(24, 20, 34, 0.30)';
  ctx.beginPath();
  ctx.ellipse(8, 10, n.radius * 1.15, n.radius * 0.5, 0.15, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#1a1822';
  ctx.lineWidth = 2;

  if (n.kind === 'saltglass') {
    // Basalt base + 5 angled hexagonal crystal prisms
    ctx.fillStyle = '#47434a';
    ctx.beginPath();
    ctx.ellipse(0, 5, 19, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    const shards = [
      { x: -12, y: 4, w: 9, h: 22, rot: -0.38, c: '#3fa9c4' },
      { x: 12, y: 4, w: 9, h: 20, rot: 0.40, c: '#3593b0' },
      { x: -6, y: 4, w: 11, h: 31, rot: -0.16, c: '#5fd4e8' },
      { x: 6, y: 4, w: 10, h: 28, rot: 0.18, c: '#4fc6db' },
      { x: 0, y: 5, w: 13, h: 39, rot: 0.02, c: '#94f8ff' },
    ];
    for (const sh of shards) {
      ctx.save();
      ctx.translate(sh.x, sh.y);
      ctx.rotate(sh.rot);
      ctx.fillStyle = sh.c;
      ctx.beginPath();
      ctx.moveTo(-sh.w / 2, 0);
      ctx.lineTo(-sh.w * 0.36, -sh.h * 0.78);
      ctx.lineTo(0, -sh.h);
      ctx.lineTo(sh.w * 0.38, -sh.h * 0.72);
      ctx.lineTo(sh.w / 2, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = 'rgba(255,255,255,0.68)';
      ctx.beginPath();
      ctx.moveTo(-sh.w * 0.28, -sh.h * 0.72);
      ctx.lineTo(0, -sh.h * 0.94);
      ctx.lineTo(0, -sh.h * 0.18);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  } else if (n.kind === 'sulfur') {
    ctx.fillStyle = '#5c4d42';
    ctx.beginPath();
    ctx.ellipse(0, 3, 22, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    const lumps = [[-9, -3, 9], [8, -2, 8], [0, -11, 11]];
    for (const [lx, ly, lr] of lumps) {
      ctx.fillStyle = '#ffd24c';
      ctx.beginPath();
      ctx.moveTo(lx - lr, ly + 4);
      ctx.lineTo(lx - lr * 0.4, ly - lr);
      ctx.lineTo(lx + lr * 0.6, ly - lr * 0.7);
      ctx.lineTo(lx + lr, ly + 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  } else if (n.kind === 'ironwood') {
    // Gnarled multi-branch desert ironwood (no lollipop circles!)
    ctx.fillStyle = '#5f3722';
    ctx.beginPath();
    ctx.moveTo(-10, 8);
    ctx.quadraticCurveTo(-5, -6, -6, -24);
    ctx.lineTo(-16, -34);
    ctx.lineTo(-11, -37);
    ctx.lineTo(-2, -26);
    ctx.lineTo(3, -36);
    ctx.lineTo(8, -34);
    ctx.lineTo(4, -22);
    ctx.lineTo(15, -30);
    ctx.lineTo(17, -25);
    ctx.lineTo(6, -15);
    ctx.quadraticCurveTo(6, -4, 11, 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Layered irregular canopy foliage tufts (deep umber -> russet -> saffron highlight)
    const tufts = [
      { x: -14, y: -35, rx: 14, ry: 9, c: '#8f3f22' },
      { x: 14, y: -29, rx: 13, ry: 8.5, c: '#a84f2a' },
      { x: -2, y: -39, rx: 17, ry: 11, c: '#d17830' },
      { x: -4, y: -43, rx: 11, ry: 6.5, c: '#f0ab43' },
    ];
    for (const tf of tufts) {
      ctx.fillStyle = tf.c;
      ctx.beginPath();
      ctx.ellipse(tf.x, tf.y, tf.rx, tf.ry, -0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  } else if (n.kind === 'figbush') {
    ctx.fillStyle = '#2d665f';
    ctx.beginPath();
    ctx.ellipse(-8, -3, 12, 9, -0.2, 0, Math.PI * 2);
    ctx.ellipse(9, -2, 11, 8.5, 0.2, 0, Math.PI * 2);
    ctx.ellipse(0, -10, 14, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    for (const [fx, fy] of [[-8, -6], [5, -12], [10, -1], [-2, -2]]) {
      ctx.fillStyle = '#f25f5c';
      ctx.beginPath();
      ctx.arc(fx, fy, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawStructure(ctx, s, state) {
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.strokeStyle = '#1a1822';
  ctx.lineWidth = 2.2;

  if (s.kind === 'kiln') {
    if (s.fuel > 0) {
      ctx.fillStyle = 'rgba(255, 168, 56, 0.18)';
      ctx.beginPath();
      ctx.ellipse(0, 6, 52, 32, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Stacked stone & riveted brass hearth
    ctx.fillStyle = '#4e4749';
    ctx.beginPath();
    ctx.ellipse(0, 6, 30, 18, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#c99b52';
    ctx.beginPath();
    ctx.ellipse(0, -4, 23, 14, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = s.fuel > 0 ? '#d94f21' : '#2b2628';
    ctx.beginPath();
    ctx.ellipse(0, -4, 16, 9, 0, 0, Math.PI * 2);
    ctx.fill();

    if (s.fuel > 0) {
      const sway = Math.sin(state.clock * 12) * 3.5;
      const h = 28 + (s.fuel / 100) * 16;
      // Outer crimson-orange flame tongue
      ctx.fillStyle = '#ff6d24';
      ctx.beginPath();
      ctx.moveTo(-14, -4);
      ctx.quadraticCurveTo(-10, -h * 0.85, sway, -h - 8);
      ctx.quadraticCurveTo(11, -h * 0.72, 14, -4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Inner butter-gold flame core
      ctx.fillStyle = '#fff2ad';
      ctx.beginPath();
      ctx.moveTo(-7, -4);
      ctx.quadraticCurveTo(-3, -h * 0.55, sway * 0.5, -h * 0.74);
      ctx.quadraticCurveTo(6, -h * 0.5, 7, -4);
      ctx.closePath();
      ctx.fill();
    }
  } else if (s.kind === 'wall' || s.kind === 'gate') {
    ctx.fillStyle = 'rgba(22, 18, 32, 0.34)';
    ctx.beginPath();
    ctx.ellipse(4, 10, 26, 12, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = s.flash > 0 ? '#ffffff' : s.kind === 'gate' ? '#a6773a' : '#58c9dc';
    ctx.beginPath();
    ctx.moveTo(-20, 8);
    ctx.lineTo(-18, -24);
    ctx.lineTo(-6, -32);
    ctx.lineTo(8, -30);
    ctx.lineTo(18, -22);
    ctx.lineTo(20, 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = s.kind === 'gate' ? 'rgba(255, 224, 140, 0.45)' : 'rgba(232, 253, 255, 0.55)';
    ctx.beginPath();
    ctx.moveTo(-16, 4);
    ctx.lineTo(-14, -22);
    ctx.lineTo(-3, -28);
    ctx.lineTo(-2, 4);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#b98842';
    ctx.fillRect(-20, 0, 40, 9);
    ctx.strokeRect(-20, 0, 40, 9);
  } else if (s.kind === 'caltrops') {
    ctx.fillStyle = '#3b3538';
    ctx.beginPath();
    ctx.ellipse(0, 2, 23, 14, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    for (const [sx, sy] of [[-11, -2], [10, -1], [0, -8], [-4, 5], [7, 6]]) {
      ctx.fillStyle = s.flash > 0 ? '#ffe082' : '#7ef4ff';
      ctx.beginPath();
      ctx.moveTo(sx - 5, sy + 4);
      ctx.lineTo(sx, sy - 11);
      ctx.lineTo(sx + 5, sy + 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  } else if (s.kind === 'canopy') {
    ctx.fillStyle = 'rgba(28, 22, 38, 0.30)';
    ctx.beginPath();
    ctx.ellipse(2, 12, 44, 22, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#6c422a';
    for (const [px, py] of [[-28, 12], [28, 12], [-22, -10], [22, -10]]) {
      ctx.fillRect(px - 3, py - 34, 6, 36);
      ctx.strokeRect(px - 3, py - 34, 6, 36);
    }

    ctx.fillStyle = '#e8d4ad';
    ctx.beginPath();
    ctx.moveTo(-38, -24);
    ctx.lineTo(0, -45);
    ctx.lineTo(38, -24);
    ctx.lineTo(28, -9);
    ctx.lineTo(-28, -9);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#c8553d';
    ctx.beginPath();
    ctx.moveTo(-14, -36);
    ctx.lineTo(0, -45);
    ctx.lineTo(14, -36);
    ctx.lineTo(10, -9);
    ctx.lineTo(-10, -9);
    ctx.closePath();
    ctx.fill();
  } else if (s.kind === 'condenser') {
    ctx.fillStyle = 'rgba(20, 18, 30, 0.32)';
    ctx.beginPath();
    ctx.ellipse(0, 10, 26, 13, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#8b6539';
    ctx.fillRect(-18, -2, 36, 10);
    ctx.strokeRect(-18, -2, 36, 10);

    ctx.fillStyle = 'rgba(130, 240, 255, 0.45)';
    ctx.beginPath();
    ctx.arc(0, -10, 17, Math.PI, 0);
    ctx.lineTo(17, -2);
    ctx.lineTo(-17, -2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#2ec4d6';
    ctx.fillRect(-13, -10, 26, 8);
    ctx.strokeRect(-13, -10, 26, 8);

    ctx.fillStyle = '#c99b52';
    ctx.fillRect(-3, -34, 6, 10);
    ctx.strokeRect(-3, -34, 6, 10);
  } else if (s.kind === 'brazier' || s.kind === 'turret') {
    ctx.fillStyle = '#4e3f38';
    ctx.fillRect(-4, -22, 8, 28);
    ctx.strokeRect(-4, -22, 8, 28);

    ctx.fillStyle = '#c99b52';
    ctx.beginPath();
    ctx.ellipse(0, -22, 15, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (s.fuel > 0 || s.kind === 'turret') {
      ctx.fillStyle = s.kind === 'turret' ? '#7ef4ff' : '#ff9f1c';
      ctx.beginPath();
      ctx.moveTo(-10, -22);
      ctx.quadraticCurveTo(0, -48, 10, -22);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fff5bd';
      ctx.beginPath();
      ctx.arc(0, -26, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (s.kind === 'beacon') {
    ctx.fillStyle = 'rgba(24, 20, 36, 0.38)';
    ctx.beginPath();
    ctx.ellipse(6, 12, 36, 17, 0, 0, Math.PI * 2);
    ctx.fill();

    // Stepped stone & brass obelisk
    ctx.fillStyle = '#6c5f58';
    ctx.beginPath();
    ctx.moveTo(-24, 10);
    ctx.lineTo(-15, -48);
    ctx.lineTo(15, -48);
    ctx.lineTo(24, 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#c99b52';
    ctx.fillRect(-18, -58, 36, 12);
    ctx.strokeRect(-18, -58, 36, 12);

    // Levitating glowing prism crystal
    const hover = Math.sin(state.clock * 4) * 3;
    ctx.fillStyle = '#fff2a0';
    ctx.beginPath();
    ctx.moveTo(0, -82 + hover);
    ctx.lineTo(12, -58 + hover);
    ctx.lineTo(0, -46 + hover);
    ctx.lineTo(-12, -58 + hover);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

function drawWayfarer(ctx, state) {
  const p = state.player;
  const bob = Math.sin(p.walkPhase) * 2.5;
  ctx.save();
  ctx.translate(p.x, p.y);

  // Ground contact shadow
  ctx.fillStyle = 'rgba(18, 16, 28, 0.40)';
  ctx.beginPath();
  ctx.ellipse(0, 12, 19, 9, 0, 0, Math.PI * 2);
  ctx.fill();

  // Flowing wind-animated crimson desert scarf ribbon!
  const wind = Math.sin(state.clock * 6.5) * 6;
  ctx.fillStyle = '#b82e2a';
  ctx.strokeStyle = '#1a1822';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-8, -14 + bob);
  ctx.quadraticCurveTo(-24, -18 + bob + wind * 0.5, -34, -8 + bob + wind);
  ctx.lineTo(-30, -1 + bob + wind);
  ctx.quadraticCurveTo(-20, -10 + bob + wind * 0.4, -7, -6 + bob);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Multi-layered crescent Glass Spear cleave arc during swing
  if (p.attackSwing > 0) {
    ctx.save();
    ctx.rotate(p.swingAngle);
    const prog = p.attackSwing / 0.22;
    const arcGrad = ctx.createRadialGradient(18, 0, 24, 18, 0, p.hasSpear ? 104 : 74);
    arcGrad.addColorStop(0, 'rgba(126, 244, 255, 0)');
    arcGrad.addColorStop(0.58, `rgba(126, 244, 255, ${(0.52 * prog).toFixed(3)})`);
    arcGrad.addColorStop(1, `rgba(255, 255, 255, ${(0.90 * prog).toFixed(3)})`);
    ctx.fillStyle = arcGrad;
    ctx.beginPath();
    ctx.moveTo(14, 0);
    ctx.arc(14, 0, p.hasSpear ? 102 : 72, -0.82, 0.82);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  ctx.strokeStyle = '#1a1822';
  ctx.lineWidth = 2.2;

  // Boots
  ctx.fillStyle = '#2d262b';
  ctx.fillRect(-10, 3, 7, 10);
  ctx.strokeRect(-10, 3, 7, 10);
  ctx.fillRect(3, 3, 7, 10);
  ctx.strokeRect(3, 3, 7, 10);

  // Layered vermilion hooded nomad parka + satchel strap
  ctx.fillStyle = p.invuln > 0 && Math.floor(p.invuln * 24) % 2 === 0 ? '#ffffff' : '#d9463e';
  ctx.beginPath();
  ctx.moveTo(-15, 6 + bob);
  ctx.lineTo(-12, -19 + bob);
  ctx.quadraticCurveTo(0, -25 + bob, 12, -19 + bob);
  ctx.lineTo(15, 6 + bob);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Cross-body leather satchel strap
  ctx.strokeStyle = '#6b4428';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(-9, -18 + bob);
  ctx.lineTo(10, 2 + bob);
  ctx.stroke();
  ctx.strokeStyle = '#1a1822';
  ctx.lineWidth = 2.2;

  // Sheepskin collar
  ctx.fillStyle = '#f5ead2';
  ctx.beginPath();
  ctx.ellipse(0, -17 + bob, 13, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Wide-brimmed hood + glowing brass goggles
  ctx.fillStyle = '#c43730';
  ctx.beginPath();
  ctx.arc(0, -26 + bob, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  const lookX = Math.cos(p.aimAngle) * 4;
  const lookY = Math.sin(p.aimAngle) * 2.5;
  ctx.fillStyle = '#ffd166';
  ctx.beginPath();
  ctx.arc(lookX - 3.4, -26 + bob + lookY, 3.4, 0, Math.PI * 2);
  ctx.arc(lookX + 3.4, -26 + bob + lookY, 3.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  if (p.hasLantern) {
    ctx.fillStyle = '#ffe588';
    ctx.beginPath();
    ctx.arc(-14, -4 + bob, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Faceted Glass Spear
  ctx.save();
  ctx.translate(0, -8 + bob);
  ctx.rotate(p.aimAngle + (p.attackSwing > 0 ? 0.35 : 0));
  const thrustOffset = p.attackSwing > 0 ? 18 : 0;
  ctx.fillStyle = '#7d5336';
  ctx.fillRect(-12 + thrustOffset, -2.5, 46, 5);
  ctx.strokeRect(-12 + thrustOffset, -2.5, 46, 5);

  ctx.fillStyle = p.hasSpear ? '#7ef4ff' : '#d8cfc0';
  ctx.beginPath();
  ctx.moveTo(32 + thrustOffset, -7.5);
  ctx.lineTo(56 + thrustOffset, 0);
  ctx.lineTo(32 + thrustOffset, 7.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  ctx.restore();
}

function drawCreature(ctx, c, state) {
  const hop = Math.abs(Math.sin(c.animPhase)) * 3;
  ctx.save();
  ctx.translate(c.x, c.y);

  // Contact shadow
  ctx.fillStyle = 'rgba(18, 16, 28, 0.40)';
  ctx.beginPath();
  ctx.ellipse(0, 12, c.radius * 1.18, c.radius * 0.54, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#1a1822';
  ctx.lineWidth = 2.2;
  const flash = c.hitFlash > 0;

  if (c.kind === 'scarab') {
    // 6 articulated scuttling legs
    ctx.lineWidth = 2.6;
    for (const side of [-1, 1]) {
      for (const lx of [-12, 0, 12]) {
        const step = Math.sin(c.animPhase * 2 + lx) * 4;
        ctx.beginPath();
        ctx.moveTo(lx, -2);
        ctx.lineTo(lx + step, side * 18);
        ctx.stroke();
      }
    }
    ctx.lineWidth = 2.2;

    // Segmented copper-obsidian carapace + molten gold seams
    ctx.fillStyle = flash ? '#ffffff' : '#b85b2b';
    ctx.beginPath();
    ctx.ellipse(0, -5 - hop, 26, 17, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#e89643';
    ctx.beginPath();
    ctx.ellipse(-4, -9 - hop, 16, 8.5, -0.15, 0, Math.PI * 2);
    ctx.fill();

    const hx = Math.cos(c.facing) * 22;
    const hy = Math.sin(c.facing) * 12 - 4 - hop;
    ctx.fillStyle = '#3b241e';
    ctx.beginPath();
    ctx.arc(hx, hy, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Sweeping ivory mandibles
    ctx.fillStyle = '#f6ecd6';
    ctx.beginPath();
    ctx.moveTo(hx, hy - 6);
    ctx.lineTo(hx + Math.cos(c.facing - 0.55) * 20, hy + Math.sin(c.facing - 0.55) * 20);
    ctx.lineTo(hx + Math.cos(c.facing) * 10, hy + Math.sin(c.facing) * 10);
    ctx.lineTo(hx + Math.cos(c.facing + 0.55) * 20, hy + Math.sin(c.facing + 0.55) * 20);
    ctx.lineTo(hx, hy + 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (c.kind === 'stalker') {
    // Articulated razor predator legs
    ctx.lineWidth = 2.6;
    for (const lx of [-14, -4, 6, 14]) {
      ctx.beginPath();
      ctx.moveTo(lx, -4 - hop);
      ctx.lineTo(lx + Math.sin(c.animPhase + lx) * 5, 11);
      ctx.stroke();
    }
    ctx.lineWidth = 2.2;

    // Hunched dark-indigo chassis
    ctx.fillStyle = flash ? '#ffffff' : '#263659';
    ctx.beginPath();
    ctx.ellipse(0, -6 - hop, 24, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Jagged glowing cyan/gold dorsal crystal spines
    ctx.fillStyle = c.scorchedTimer > 0 ? '#ffd166' : '#52f3ff';
    for (const [ox, h] of [[-12, 24], [-2, 31], [9, 23]]) {
      ctx.beginPath();
      ctx.moveTo(ox - 5, -13 - hop);
      ctx.lineTo(ox, -h - hop);
      ctx.lineTo(ox + 5, -13 - hop);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    const ex = Math.cos(c.facing) * 15;
    const ey = Math.sin(c.facing) * 7 - 8 - hop;
    ctx.fillStyle = c.scorchedTimer > 0 ? '#fff099' : '#6cf8ff';
    ctx.beginPath();
    ctx.arc(ex - 3.5, ey, 3.5, 0, Math.PI * 2);
    ctx.arc(ex + 3.5, ey, 3.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (c.kind === 'spitter') {
    // Tripod stalk legs
    ctx.lineWidth = 2.6;
    for (const lx of [-14, 0, 14]) {
      ctx.beginPath();
      ctx.moveTo(lx * 0.5, -2);
      ctx.lineTo(lx, 12);
      ctx.stroke();
    }
    ctx.lineWidth = 2.2;

    // Armored alkali drake body + pulsing translucent magenta venom sac
    ctx.fillStyle = flash ? '#ffffff' : '#4a3a70';
    ctx.beginPath();
    ctx.ellipse(0, -10 - hop, 19, 21, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    const pulse = 9.5 + Math.sin(state.clock * 8) * 1.5;
    ctx.fillStyle = '#e066ff';
    ctx.beginPath();
    ctx.arc(Math.cos(c.facing) * 6, -6 - hop, pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#52f3ff';
    ctx.beginPath();
    ctx.arc(-6, -21 - hop, 3.4, 0, Math.PI * 2);
    ctx.arc(6, -21 - hop, 3.4, 0, Math.PI * 2);
    ctx.fill();
  } else if (c.kind === 'colossus') {
    // Hulking Obsidian & Molten-Amber Alkali Colossus Boss!
    ctx.fillStyle = flash ? '#ffffff' : '#312c3c';
    ctx.beginPath();
    ctx.moveTo(-28, 10 - hop);
    ctx.lineTo(-34, -22 - hop);
    ctx.lineTo(-16, -44 - hop);
    ctx.lineTo(16, -44 - hop);
    ctx.lineTo(34, -22 - hop);
    ctx.lineTo(28, 10 - hop);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Glowing molten furnace chest core
    ctx.fillStyle = '#ff7b29';
    ctx.beginPath();
    ctx.moveTo(0, -30 - hop);
    ctx.lineTo(12, -16 - hop);
    ctx.lineTo(0, -2 - hop);
    ctx.lineTo(-12, -16 - hop);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#fff0a0';
    ctx.beginPath();
    ctx.arc(0, -16 - hop, 5.5, 0, Math.PI * 2);
    ctx.fill();

    // Cyan shoulder crystals
    ctx.fillStyle = '#52f3ff';
    for (const sx of [-24, 24]) {
      ctx.beginPath();
      ctx.moveTo(sx - 6, -28 - hop);
      ctx.lineTo(sx, -48 - hop);
      ctx.lineTo(sx + 6, -28 - hop);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  } else if (c.kind === 'moth') {
    const flap = Math.sin(c.animPhase * 2.5) * 6;
    ctx.fillStyle = '#ffe588';
    ctx.beginPath();
    ctx.ellipse(-9, -18 - flap, 10, 6, -0.35, 0, Math.PI * 2);
    ctx.ellipse(9, -18 - flap, 10, 6, 0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Crisp HP bar + dark-pill species nameplate (never washes out!)
  if (c.kind !== 'moth') {
    const topY = c.kind === 'colossus' ? -56 : -40;
    if (c.hp < c.maxHp) {
      const bw = c.kind === 'colossus' ? 62 : 44;
      ctx.fillStyle = '#14111a';
      ctx.fillRect(-bw / 2 - 1, topY, bw + 2, 7);
      ctx.fillStyle = c.kind === 'colossus' ? '#ff7b29' : '#ef476f';
      ctx.fillRect(-bw / 2, topY + 1, bw * Math.max(0, c.hp / c.maxHp), 5);
    }

    const tag =
      c.kind === 'scarab' ? 'SUN-SCARAB' :
      c.kind === 'stalker' ? 'PRISM-STALKER' :
      c.kind === 'colossus' ? 'ALKALI COLOSSUS' : 'BRINE-SPITTER';
    ctx.font = 'bold 10px Georgia, serif';
    const tw = ctx.measureText(tag).width + 10;
    ctx.fillStyle = 'rgba(16, 14, 24, 0.78)';
    ctx.fillRect(-tw / 2, 16, tw, 15);
    ctx.textAlign = 'center';
    ctx.fillStyle =
      c.kind === 'scarab' ? '#ffd166' :
      c.kind === 'stalker' ? '#7ef4ff' :
      c.kind === 'colossus' ? '#ff9f43' : '#e0aaff';
    ctx.fillText(tag, 0, 27);
  }
  ctx.restore();
}

function traceOrganicPool(ctx, rx, ry, lobes) {
  const pts = 24;
  const arr = lobes || [1, 1, 1, 1, 1, 1, 1, 1];
  ctx.beginPath();
  for (let i = 0; i <= pts; i++) {
    const t = (i / pts) * Math.PI * 2;
    const lobeIdx = (i / pts) * arr.length;
    const i0 = Math.floor(lobeIdx) % arr.length;
    const i1 = (i0 + 1) % arr.length;
    const frac = lobeIdx - Math.floor(lobeIdx);
    const mult = arr[i0] * (1 - frac) + arr[i1] * frac;
    const x = Math.cos(t) * rx * mult;
    const y = Math.sin(t) * ry * mult;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function createSaltGrainPattern(ctx) {
  const tile = document.createElement('canvas');
  tile.width = 256;
  tile.height = 256;
  const tctx = tile.getContext('2d');

  // Stippled alkali salt grain
  let s = 1337;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
  for (let i = 0; i < 420; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    tctx.fillStyle = rand() > 0.5 ? 'rgba(255, 250, 236, 0.22)' : 'rgba(130, 102, 72, 0.14)';
    tctx.fillRect(x, y, 2, 2);
  }

  // Subtle hairline fracture cracks
  tctx.strokeStyle = 'rgba(132, 106, 78, 0.16)';
  tctx.lineWidth = 1.2;
  for (let i = 0; i < 10; i++) {
    let x = rand() * 256;
    let y = rand() * 256;
    tctx.beginPath();
    tctx.moveTo(x, y);
    for (let k = 0; k < 4; k++) {
      x += (rand() - 0.5) * 44;
      y += (rand() - 0.5) * 32;
      tctx.lineTo(x, y);
    }
    tctx.stroke();
  }
  return ctx.createPattern(tile, 'repeat');
}

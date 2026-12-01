import { getAmbientLightProfile } from './weather.js';
import { getRecipeList } from './crafting.js';

let lightCanvas = null;
let lightCtx = null;

export function renderSaltglassWorld(ctx, state, width, height) {
  const shakeX = state.camera.shake > 0 ? (Math.random() - 0.5) * state.camera.shake : 0;
  const shakeY = state.camera.shake > 0 ? (Math.random() - 0.5) * state.camera.shake : 0;
  const camX = state.camera.x + shakeX;
  const camY = state.camera.y + shakeY;

  ctx.save();
  renderSaltFlatTerrain(ctx, state, width, height, camX, camY);

  ctx.translate(width / 2 - camX, height / 2 - camY);

  // Ground footprints
  for (const fp of state.footprints) {
    const a = Math.min(1, fp.life / fp.maxLife) * 0.28;
    ctx.fillStyle = `rgba(92, 72, 52, ${a.toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(fp.x, fp.y, 4.5, 2.5, fp.angle, 0, Math.PI * 2);
    ctx.fill();
  }

  // Ground telegraphs (charge lanes, lunge cones, acid lob target rings)
  renderCombatTelegraphs(ctx, state);

  // Build placement ghost preview
  if (state.buildGhostIndex >= 0) {
    renderBuildPlacementGhost(ctx, state);
  }

  // Depth-sorted 3/4 entities (spires, resource nodes, structures, creatures, player)
  const renderList = [];
  for (const s of state.world.ironstoneSpires) {
    renderList.push({ y: s.y, draw: () => drawIronstoneSpire(ctx, s, state) });
  }
  for (const n of state.world.nodes) {
    if (n.hp > 0) renderList.push({ y: n.y, draw: () => drawResourceNode(ctx, n, state) });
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
    const arc = Math.sin(pr.progress * Math.PI) * 62;
    ctx.save();
    ctx.fillStyle = 'rgba(20, 14, 30, 0.35)';
    ctx.beginPath();
    ctx.ellipse(pr.x, pr.y, 8, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#c77dff';
    ctx.strokeStyle = '#1a1822';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(pr.x, pr.y - arc, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#f3d9ff';
    ctx.beginPath();
    ctx.arc(pr.x - 2.5, pr.y - arc - 2.5, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // World particles (crystal shards, sparks, embers, dust)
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
  renderWeatherOverlay(ctx, state, width, height);

  // Floating combat/gather/tradeoff popups (above lighting so always razor sharp)
  ctx.save();
  ctx.translate(width / 2 - camX, height / 2 - camY);
  for (const pop of state.popups) {
    const alpha = Math.min(1, (pop.life / pop.maxLife) * 1.6);
    ctx.globalAlpha = alpha;
    const fontSize = Math.round(17 * (pop.scale || 1));
    ctx.font = `900 ${fontSize}px Georgia, "Palatino Linotype", serif`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#14121b';
    ctx.strokeText(pop.text, pop.x, pop.y);
    ctx.fillStyle = pop.color;
    ctx.fillText(pop.text, pop.x, pop.y);
  }
  ctx.restore();
  ctx.globalAlpha = 1;
}

export function renderVolumetricNightLighting(ctx, state, width, height, camX, camY) {
  const profile = getAmbientLightProfile(state);

  if (profile.warmWash > 0.01) {
    const grad = ctx.createLinearGradient(0, 0, width, height);
    grad.addColorStop(0, `rgba(255, 168, 84, ${(profile.warmWash * 0.85).toFixed(3)})`);
    grad.addColorStop(1, `rgba(92, 46, 86, ${(profile.warmWash * 0.55).toFixed(3)})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  }

  if (profile.darkness <= 0.04) return;

  if (!lightCanvas || lightCanvas.width !== width || lightCanvas.height !== height) {
    lightCanvas = document.createElement('canvas');
    lightCanvas.width = width;
    lightCanvas.height = height;
    lightCtx = lightCanvas.getContext('2d');
  }

  const lctx = lightCtx;
  lctx.globalCompositeOperation = 'source-over';
  lctx.clearRect(0, 0, width, height);
  const [r, g, b] = profile.skyTint;
  lctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${profile.darkness.toFixed(3)})`;
  lctx.fillRect(0, 0, width, height);

  // Punch feathered volumetric light pools out of night tint
  lctx.globalCompositeOperation = 'destination-out';
  const toScreenX = (wx) => wx - camX + width / 2;
  const toScreenY = (wy) => wy - camY + height / 2;

  const flicker = Math.sin(state.clock * 11) * 7 + Math.cos(state.clock * 17) * 4;

  // Player personal aura + Mirror Lantern directional beam
  const px = toScreenX(state.player.x);
  const py = toScreenY(state.player.y - 12);
  punchRadialLight(lctx, px, py, state.player.hasLantern ? 175 : 118, 0.96);

  if (state.player.hasLantern && state.player.lanternFuel > 0) {
    lctx.save();
    lctx.translate(px, py);
    lctx.rotate(state.player.aimAngle);
    const beamLen = 340;
    const beamGrad = lctx.createRadialGradient(20, 0, 12, 165, 0, beamLen * 0.72);
    beamGrad.addColorStop(0, 'rgba(0,0,0,0.98)');
    beamGrad.addColorStop(0.65, 'rgba(0,0,0,0.72)');
    beamGrad.addColorStop(1, 'rgba(0,0,0,0)');
    lctx.fillStyle = beamGrad;
    lctx.beginPath();
    lctx.moveTo(0, 0);
    lctx.arc(0, 0, beamLen, -0.44, 0.44);
    lctx.closePath();
    lctx.fill();
    lctx.restore();
  }

  // Solar Kiln, Sulfur Brazier & Solar Beacon light pools
  for (const s of state.structures) {
    if ((s.kind === 'kiln' || s.kind === 'brazier' || s.kind === 'beacon') && (s.fuel > 0 || s.kind === 'beacon')) {
      const sx = toScreenX(s.x);
      const sy = toScreenY(s.y - 10);
      const baseRad = s.kind === 'kiln' ? 185 + (s.fuel / 100) * 125 : s.kind === 'beacon' ? 240 : 145;
      punchRadialLight(lctx, sx, sy, baseRad + flicker, 1.0);
    }
  }

  // Subtle bioluminescence on threats, brine pools & saltglass
  for (const c of state.creatures) {
    const cx = toScreenX(c.x);
    const cy = toScreenY(c.y - 8);
    punchRadialLight(lctx, cx, cy, c.kind === 'spitter' ? 76 : 52, 0.62);
  }
  for (const pr of state.projectiles) {
    punchRadialLight(lctx, toScreenX(pr.targetX), toScreenY(pr.targetY), pr.radius + 24, 0.55);
  }

  ctx.drawImage(lightCanvas, 0, 0);

  // Additive warm amber & cyan bloom pass
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const s of state.structures) {
    if (s.kind === 'kiln' && s.fuel > 0) {
      const sx = toScreenX(s.x);
      const sy = toScreenY(s.y - 10);
      const rad = 175 + (s.fuel / 100) * 100 + flicker;
      const g1 = ctx.createRadialGradient(sx, sy, 8, sx, sy, rad);
      g1.addColorStop(0, 'rgba(255, 224, 138, 0.42)');
      g1.addColorStop(0.45, 'rgba(248, 136, 42, 0.22)');
      g1.addColorStop(1, 'rgba(248, 110, 30, 0)');
      ctx.fillStyle = g1;
      ctx.beginPath();
      ctx.arc(sx, sy, rad, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (state.player.hasLantern && state.player.lanternFuel > 0) {
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(state.player.aimAngle);
    const cone = ctx.createRadialGradient(14, 0, 6, 145, 0, 290);
    cone.addColorStop(0, 'rgba(255, 234, 165, 0.28)');
    cone.addColorStop(0.6, 'rgba(255, 178, 78, 0.11)');
    cone.addColorStop(1, 'rgba(255, 160, 60, 0)');
    ctx.fillStyle = cone;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, 315, -0.42, 0.42);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

function renderSaltFlatTerrain(ctx, state, width, height, camX, camY) {
  // Base warm sun-bleached alkali salt flat gradient
  const bg = ctx.createLinearGradient(0, 0, 0, height);
  bg.addColorStop(0, '#ddd0b6');
  bg.addColorStop(0.5, '#d2c0a0');
  bg.addColorStop(1, '#c3ad89');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  ctx.save();
  ctx.translate(width / 2 - camX, height / 2 - camY);

  // Subtle organic hexagonal salt-crust plates (no checkerboard!)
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
    ctx.fillStyle = patch.tone > 0.5 ? 'rgba(246, 239, 224, 0.16)' : 'rgba(176, 146, 108, 0.15)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(145, 118, 86, 0.18)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.restore();
  }

  // Fine hexagonal salt ridge pattern around viewport
  const hexSize = 78;
  const startCol = Math.floor((camX - width * 0.65) / (hexSize * 1.5)) - 1;
  const endCol = Math.ceil((camX + width * 0.65) / (hexSize * 1.5)) + 1;
  const startRow = Math.floor((camY - height * 0.65) / (hexSize * 1.25)) - 1;
  const endRow = Math.ceil((camY + height * 0.65) / (hexSize * 1.25)) + 1;

  ctx.strokeStyle = 'rgba(255, 250, 238, 0.28)';
  ctx.lineWidth = 1.3;
  for (let c = startCol; c <= endCol; c++) {
    for (let r = startRow; r <= endRow; r++) {
      const hx = c * hexSize * 1.5;
      const hy = r * hexSize * 1.25 + (c & 1 ? hexSize * 0.625 : 0);
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const px = hx + Math.cos(a) * (hexSize * 0.52);
        const py = hy + Math.sin(a) * (hexSize * 0.38);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
    }
  }

  // Organic multi-lobed geothermal pools (Turquoise Brine + Amber Sulfur Terraces)
  const wave = Math.sin(state.clock * 2.2) * 3;
  for (const pool of state.world.brinePools) {
    const isSulfur = pool.kind === 'sulfur_pool';
    ctx.save();
    ctx.translate(pool.x, pool.y);
    ctx.rotate(pool.rot);

    // Outer encrusted mineral rim
    ctx.fillStyle = isSulfur ? '#e9d39c' : '#efe5cf';
    ctx.strokeStyle = isSulfur ? '#9a6f33' : '#8b7355';
    ctx.lineWidth = 2;
    traceOrganicPool(ctx, pool.rx + 15, pool.ry + 12, pool.lobes);
    ctx.fill();
    ctx.stroke();

    // Shallow shelf
    ctx.fillStyle = isSulfur ? '#e0a93b' : '#47c1c7';
    ctx.strokeStyle = '#1a1822';
    ctx.lineWidth = 2;
    traceOrganicPool(ctx, pool.rx, pool.ry, pool.lobes);
    ctx.fill();
    ctx.stroke();

    // Mid basin
    ctx.fillStyle = isSulfur ? '#b56c24' : '#1f8798';
    traceOrganicPool(ctx, pool.rx * 0.76, pool.ry * 0.74, pool.lobes);
    ctx.fill();

    // Deep thermal core
    ctx.fillStyle = isSulfur ? '#6e3819' : '#124e63';
    traceOrganicPool(ctx, pool.rx * 0.46, pool.ry * 0.44, pool.lobes);
    ctx.fill();

    // Animated shimmer ring
    ctx.strokeStyle = isSulfur ? 'rgba(255, 240, 178, 0.72)' : 'rgba(224, 252, 255, 0.72)';
    ctx.lineWidth = 2.4;
    ctx.setLineDash([14, 10]);
    traceOrganicPool(ctx, pool.rx - 10 + wave * 0.5, pool.ry - 8 + wave * 0.35, pool.lobes);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  // World canyon rim indicator
  ctx.strokeStyle = 'rgba(124, 50, 33, 0.55)';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(0, 0, state.world.radius, 0, Math.PI * 2);
  ctx.stroke();

  ctx.restore();
}

function renderCombatTelegraphs(ctx, state) {
  for (const c of state.creatures) {
    if (c.telegraphTimer <= 0) continue;
    const progress = 1 - c.telegraphTimer / c.telegraphMax;
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.telegraphAngle);

    if (c.kind === 'scarab') {
      // Bold amber charge lane
      const len = 185;
      ctx.fillStyle = `rgba(255, 166, 43, ${(0.18 + progress * 0.22).toFixed(3)})`;
      ctx.strokeStyle = '#ff9f1c';
      ctx.lineWidth = 2.4;
      ctx.setLineDash([10, 6]);
      ctx.beginPath();
      ctx.rect(12, -20, len, 40);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);
      // Filled charge progress bar inside lane
      ctx.fillStyle = 'rgba(255, 102, 51, 0.38)';
      ctx.fillRect(12, -20, len * progress, 40);
    } else if (c.kind === 'stalker') {
      // Crimson-coral lunge cone
      const len = 148;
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
    ctx.fillStyle = 'rgba(186, 98, 255, 0.18)';
    ctx.strokeStyle = '#d988ff';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(pr.targetX, pr.targetY, pr.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Inner expanding fill circle
    ctx.fillStyle = 'rgba(217, 136, 255, 0.35)';
    ctx.beginPath();
    ctx.arc(pr.targetX, pr.targetY, pr.radius * pr.progress, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function renderBuildPlacementGhost(ctx, state) {
  const recipe = getRecipeList()[state.buildGhostIndex];
  if (!recipe) return;
  const tx = state.player.x + Math.cos(state.player.aimAngle) * 94;
  const ty = state.player.y + Math.sin(state.player.aimAngle) * 94;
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

  // Translucent structure preview silhouette
  ctx.globalAlpha = 0.62;
  drawStructure(ctx, { kind: recipe.id, x: 0, y: 0, radius: recipe.radius, fuel: 70, flash: 0 }, state);
  ctx.globalAlpha = 1;

  ctx.font = 'bold 13px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#e8fdff';
  ctx.strokeStyle = '#14121b';
  ctx.lineWidth = 3.5;
  ctx.strokeText(`PLACE ${recipe.name.toUpperCase()}`, 0, recipe.radius + 24);
  ctx.fillText(`PLACE ${recipe.name.toUpperCase()}`, 0, recipe.radius + 24);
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

function drawIronstoneSpire(ctx, s) {
  ctx.save();
  ctx.translate(s.x, s.y);
  // Cast shadow
  ctx.fillStyle = 'rgba(26, 22, 36, 0.32)';
  ctx.beginPath();
  ctx.ellipse(16, 10, s.r * 1.15, s.r * 0.56, 0.2, 0, Math.PI * 2);
  ctx.fill();

  // Main faceted terracotta spire
  ctx.strokeStyle = '#1a1822';
  ctx.lineWidth = 2.2;
  ctx.fillStyle = '#9e4730';
  ctx.beginPath();
  ctx.moveTo(-s.r, 4);
  ctx.lineTo(-s.r * 0.45, -s.h);
  ctx.lineTo(s.r * 0.3, -s.h * 0.85);
  ctx.lineTo(s.r, 6);
  ctx.lineTo(0, s.r * 0.45);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Sunlit left facet
  ctx.fillStyle = '#cf744e';
  ctx.beginPath();
  ctx.moveTo(-s.r, 4);
  ctx.lineTo(-s.r * 0.45, -s.h);
  ctx.lineTo(0, s.r * 0.45);
  ctx.closePath();
  ctx.fill();

  // Salt-dusted ridge highlight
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

  // Contact shadow
  ctx.fillStyle = 'rgba(24, 20, 34, 0.30)';
  ctx.beginPath();
  ctx.ellipse(4, 9, n.radius * 1.05, n.radius * 0.5, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#1a1822';
  ctx.lineWidth = 2;

  if (n.kind === 'saltglass') {
    const shards = [
      { x: -9, y: 2, w: 11, h: 28, rot: -0.25, c: '#4fc6db' },
      { x: 9, y: 4, w: 10, h: 24, rot: 0.28, c: '#3fa9c4' },
      { x: 0, y: 4, w: 13, h: 36, rot: 0.04, c: '#8cf7ff' },
    ];
    for (const sh of shards) {
      ctx.save();
      ctx.translate(sh.x, sh.y);
      ctx.rotate(sh.rot);
      ctx.fillStyle = sh.c;
      ctx.beginPath();
      ctx.moveTo(-sh.w / 2, 0);
      ctx.lineTo(-sh.w * 0.35, -sh.h * 0.78);
      ctx.lineTo(0, -sh.h);
      ctx.lineTo(sh.w * 0.38, -sh.h * 0.72);
      ctx.lineTo(sh.w / 2, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // White specular facet
      ctx.fillStyle = 'rgba(255,255,255,0.62)';
      ctx.beginPath();
      ctx.moveTo(-sh.w * 0.28, -sh.h * 0.7);
      ctx.lineTo(0, -sh.h * 0.94);
      ctx.lineTo(0, -sh.h * 0.2);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  } else if (n.kind === 'sulfur') {
    // Charcoal fumarole mound + glowing yellow sulfur chunks
    ctx.fillStyle = '#5c4d42';
    ctx.beginPath();
    ctx.ellipse(0, 2, 21, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    const lumps = [[-8, -4, 9], [7, -2, 8], [0, -10, 10]];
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
    // Gnarled desert ironwood trunk + warm amber-russet foliage tufts
    ctx.fillStyle = '#6e432b';
    ctx.beginPath();
    ctx.moveTo(-7, 6);
    ctx.lineTo(-5, -24);
    ctx.lineTo(6, -24);
    ctx.lineTo(8, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    const puffs = [
      { x: -13, y: -24, r: 14, c: '#a84f2a' },
      { x: 13, y: -22, r: 13, c: '#c76930' },
      { x: 0, y: -33, r: 17, c: '#e59a3c' },
    ];
    for (const pf of puffs) {
      ctx.fillStyle = pf.c;
      ctx.beginPath();
      ctx.arc(pf.x, pf.y, pf.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  } else if (n.kind === 'figbush') {
    // Low sage-teal scrub with bright coral alkali figs
    ctx.fillStyle = '#3c7a72';
    ctx.beginPath();
    ctx.arc(-8, -4, 12, 0, Math.PI * 2);
    ctx.arc(9, -3, 11, 0, Math.PI * 2);
    ctx.arc(0, -11, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    const figs = [[-8, -7], [5, -13], [10, -2], [-2, -2]];
    for (const [fx, fy] of figs) {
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
    // Ground warmth ring
    if (s.fuel > 0) {
      ctx.fillStyle = 'rgba(255, 168, 56, 0.16)';
      ctx.beginPath();
      ctx.ellipse(0, 6, 48, 30, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Stone & brass octagonal hearth base
    ctx.fillStyle = '#4e484a';
    ctx.beginPath();
    ctx.ellipse(0, 5, 28, 17, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Brass rim ring
    ctx.fillStyle = '#c99b52';
    ctx.beginPath();
    ctx.ellipse(0, -4, 22, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Glowing coal bed + animated 3-layer flame
    ctx.fillStyle = s.fuel > 0 ? '#d94f21' : '#2b2628';
    ctx.beginPath();
    ctx.ellipse(0, -4, 15, 8.5, 0, 0, Math.PI * 2);
    ctx.fill();

    if (s.fuel > 0) {
      const sway = Math.sin(state.clock * 12) * 3.5;
      const h = 24 + (s.fuel / 100) * 14;
      ctx.fillStyle = '#ff7b29';
      ctx.beginPath();
      ctx.moveTo(-13, -4);
      ctx.quadraticCurveTo(-8, -h * 0.8, sway, -h - 6);
      ctx.quadraticCurveTo(10, -h * 0.7, 13, -4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#fff0a6';
      ctx.beginPath();
      ctx.moveTo(-6, -4);
      ctx.quadraticCurveTo(-2, -h * 0.55, sway * 0.5, -h * 0.72);
      ctx.quadraticCurveTo(5, -h * 0.5, 6, -4);
      ctx.closePath();
      ctx.fill();
    }
  } else if (s.kind === 'wall') {
    // Contact shadow
    ctx.fillStyle = 'rgba(22, 18, 32, 0.34)';
    ctx.beginPath();
    ctx.ellipse(4, 10, 26, 12, 0, 0, Math.PI * 2);
    ctx.fill();

    // Faceted Prism Wall slab with brass base clamps
    ctx.fillStyle = s.flash > 0 ? '#ffffff' : '#58c9dc';
    ctx.beginPath();
    ctx.moveTo(-22, 8);
    ctx.lineTo(-20, -24);
    ctx.lineTo(-8, -32);
    ctx.lineTo(8, -30);
    ctx.lineTo(20, -22);
    ctx.lineTo(22, 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Highlight crystal face
    ctx.fillStyle = 'rgba(232, 253, 255, 0.52)';
    ctx.beginPath();
    ctx.moveTo(-18, 4);
    ctx.lineTo(-16, -22);
    ctx.lineTo(-4, -28);
    ctx.lineTo(-2, 4);
    ctx.closePath();
    ctx.fill();

    // Riveted brass base bar
    ctx.fillStyle = '#b98842';
    ctx.fillRect(-22, 0, 44, 9);
    ctx.strokeRect(-22, 0, 44, 9);
  } else if (s.kind === 'caltrops') {
    // Iron plate + sharp cyan crystal spikes
    ctx.fillStyle = '#3b3538';
    ctx.beginPath();
    ctx.ellipse(0, 2, 23, 14, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    const spikes = [[-11, -2], [10, -1], [0, -8], [-4, 5], [7, 6]];
    for (const [sx, sy] of spikes) {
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
    // Shaded ground oval
    ctx.fillStyle = 'rgba(28, 22, 38, 0.30)';
    ctx.beginPath();
    ctx.ellipse(2, 12, 42, 22, 0, 0, Math.PI * 2);
    ctx.fill();

    // Four timber posts
    ctx.fillStyle = '#6c422a';
    for (const [px, py] of [[-28, 12], [28, 12], [-22, -10], [22, -10]]) {
      ctx.fillRect(px - 3, py - 34, 6, 36);
      ctx.strokeRect(px - 3, py - 34, 6, 36);
    }

    // Taut ochre-cream sailcloth awning
    ctx.fillStyle = '#e8d4ad';
    ctx.beginPath();
    ctx.moveTo(-36, -24);
    ctx.lineTo(0, -44);
    ctx.lineTo(36, -24);
    ctx.lineTo(28, -10);
    ctx.lineTo(-28, -10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Rust-red stitched stripe across awning
    ctx.fillStyle = '#c8553d';
    ctx.beginPath();
    ctx.moveTo(-14, -36);
    ctx.lineTo(0, -44);
    ctx.lineTo(14, -36);
    ctx.lineTo(10, -10);
    ctx.lineTo(-10, -10);
    ctx.closePath();
    ctx.fill();
  } else if (s.kind === 'condenser') {
    // Glass alembic brine condenser with blue distilled water reservoir
    ctx.fillStyle = 'rgba(20, 18, 30, 0.32)';
    ctx.beginPath();
    ctx.ellipse(0, 10, 26, 13, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#8b6539';
    ctx.fillRect(-18, -2, 36, 10);
    ctx.strokeRect(-18, -2, 36, 10);

    // Translucent glass dome + aqua water fill
    ctx.fillStyle = 'rgba(130, 240, 255, 0.42)';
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

    // Brass condenser spire
    ctx.fillStyle = '#c99b52';
    ctx.fillRect(-3, -34, 6, 10);
    ctx.strokeRect(-3, -34, 6, 10);
  } else if (s.kind === 'brazier') {
    // Tall hammered-brass perimeter Sulfur Brazier
    ctx.fillStyle = '#4e3f38';
    ctx.fillRect(-4, -22, 8, 28);
    ctx.strokeRect(-4, -22, 8, 28);

    ctx.fillStyle = '#c99b52';
    ctx.beginPath();
    ctx.ellipse(0, -22, 15, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (s.fuel > 0) {
      ctx.fillStyle = '#ff9f1c';
      ctx.beginPath();
      ctx.moveTo(-10, -22);
      ctx.quadraticCurveTo(0, -46, 10, -22);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fff3b0';
      ctx.beginPath();
      ctx.arc(0, -26, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (s.kind === 'beacon') {
    // Endgame Solar Beacon rescue spire
    ctx.fillStyle = 'rgba(24, 20, 36, 0.38)';
    ctx.beginPath();
    ctx.ellipse(4, 12, 34, 16, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#6c5f58';
    ctx.beginPath();
    ctx.moveTo(-22, 10);
    ctx.lineTo(-14, -44);
    ctx.lineTo(14, -44);
    ctx.lineTo(22, 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Brass lens cage + glowing solar prism
    ctx.fillStyle = '#c99b52';
    ctx.fillRect(-16, -54, 32, 12);
    ctx.strokeRect(-16, -54, 32, 12);

    ctx.fillStyle = '#fff099';
    ctx.beginPath();
    ctx.moveTo(0, -76);
    ctx.lineTo(11, -54);
    ctx.lineTo(0, -44);
    ctx.lineTo(-11, -54);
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
  ctx.fillStyle = 'rgba(18, 16, 28, 0.38)';
  ctx.beginPath();
  ctx.ellipse(0, 12, 18, 9, 0, 0, Math.PI * 2);
  ctx.fill();

  // Spear cleave smear arc during attack swing
  if (p.attackSwing > 0) {
    ctx.save();
    ctx.rotate(p.swingAngle);
    const prog = p.attackSwing / 0.22;
    const arcGrad = ctx.createRadialGradient(18, 0, 20, 18, 0, p.hasSpear ? 96 : 72);
    arcGrad.addColorStop(0, 'rgba(126, 244, 255, 0)');
    arcGrad.addColorStop(0.6, `rgba(126, 244, 255, ${(0.58 * prog).toFixed(3)})`);
    arcGrad.addColorStop(1, `rgba(255, 255, 255, ${(0.88 * prog).toFixed(3)})`);
    ctx.fillStyle = arcGrad;
    ctx.beginPath();
    ctx.moveTo(14, 0);
    ctx.arc(14, 0, p.hasSpear ? 94 : 70, -0.78, 0.78);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  ctx.strokeStyle = '#1a1822';
  ctx.lineWidth = 2.2;

  // Boots
  ctx.fillStyle = '#2d262b';
  ctx.fillRect(-9, 3, 7, 9);
  ctx.strokeRect(-9, 3, 7, 9);
  ctx.fillRect(2, 3, 7, 9);
  ctx.strokeRect(2, 3, 7, 9);

  // Vermilion-crimson hooded parka torso (high-contrast silhouette!)
  ctx.fillStyle = p.invuln > 0 && Math.floor(p.invuln * 24) % 2 === 0 ? '#ffffff' : '#d9463e';
  ctx.beginPath();
  ctx.moveTo(-14, 6 + bob);
  ctx.lineTo(-11, -18 + bob);
  ctx.quadraticCurveTo(0, -24 + bob, 11, -18 + bob);
  ctx.lineTo(14, 6 + bob);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Sheepskin cream collar
  ctx.fillStyle = '#f5ead2';
  ctx.beginPath();
  ctx.ellipse(0, -16 + bob, 12, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Hooded head + brass goggles
  ctx.fillStyle = '#c43730';
  ctx.beginPath();
  ctx.arc(0, -25 + bob, 11.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  const lookX = Math.cos(p.aimAngle) * 4;
  const lookY = Math.sin(p.aimAngle) * 2.5;
  ctx.fillStyle = '#ffd166';
  ctx.beginPath();
  ctx.arc(lookX - 3.2, -25 + bob + lookY, 3.2, 0, Math.PI * 2);
  ctx.arc(lookX + 3.2, -25 + bob + lookY, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Glowing brass hip-lantern
  if (p.hasLantern) {
    ctx.fillStyle = '#ffe588';
    ctx.beginPath();
    ctx.arc(-13, -4 + bob, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Held Glass Spear (or harvesting pick)
  ctx.save();
  ctx.translate(0, -8 + bob);
  ctx.rotate(p.aimAngle + (p.attackSwing > 0 ? 0.35 : 0));
  const thrustOffset = p.attackSwing > 0 ? 18 : 0;
  ctx.fillStyle = '#7d5336';
  ctx.fillRect(-10 + thrustOffset, -2.5, 42, 5);
  ctx.strokeRect(-10 + thrustOffset, -2.5, 42, 5);

  // Faceted cyan crystal spearhead
  ctx.fillStyle = p.hasSpear ? '#7ef4ff' : '#d8cfc0';
  ctx.beginPath();
  ctx.moveTo(30 + thrustOffset, -7);
  ctx.lineTo(52 + thrustOffset, 0);
  ctx.lineTo(30 + thrustOffset, 7);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  ctx.restore();
}

function drawCreature(ctx, c) {
  const hop = Math.abs(Math.sin(c.animPhase)) * 3;
  ctx.save();
  ctx.translate(c.x, c.y);

  // Contact shadow
  ctx.fillStyle = 'rgba(18, 16, 28, 0.38)';
  ctx.beginPath();
  ctx.ellipse(0, 10, c.radius * 1.1, c.radius * 0.52, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#1a1822';
  ctx.lineWidth = 2.2;
  const flash = c.hitFlash > 0;

  if (c.kind === 'scarab') {
    // Copper-obsidian armored Sun-Scarab with curved ivory horns
    ctx.fillStyle = flash ? '#ffffff' : '#b85b2b';
    ctx.beginPath();
    ctx.ellipse(0, -4 - hop, 22, 15, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Dorsal seam & brass highlight
    ctx.fillStyle = '#e08b43';
    ctx.beginPath();
    ctx.ellipse(-3, -8 - hop, 13, 7, -0.15, 0, Math.PI * 2);
    ctx.fill();

    // Head + curved ivory mandibles
    const hx = Math.cos(c.facing) * 18;
    const hy = Math.sin(c.facing) * 10 - 4 - hop;
    ctx.fillStyle = '#3b241e';
    ctx.beginPath();
    ctx.arc(hx, hy, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#f6ecd6';
    ctx.beginPath();
    ctx.moveTo(hx, hy - 5);
    ctx.lineTo(hx + Math.cos(c.facing - 0.5) * 16, hy + Math.sin(c.facing - 0.5) * 16);
    ctx.lineTo(hx + Math.cos(c.facing) * 8, hy + Math.sin(c.facing) * 8);
    ctx.lineTo(hx + Math.cos(c.facing + 0.5) * 16, hy + Math.sin(c.facing + 0.5) * 16);
    ctx.lineTo(hx, hy + 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (c.kind === 'stalker') {
    // Sleek dark-indigo Prism-Stalker with glowing cyan crystal spine & eyes
    ctx.fillStyle = flash ? '#ffffff' : '#2a3a5e';
    ctx.beginPath();
    ctx.ellipse(0, -5 - hop, 21, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Jagged cyan dorsal crystal shards
    ctx.fillStyle = '#52f3ff';
    for (const ox of [-10, -1, 8]) {
      ctx.beginPath();
      ctx.moveTo(ox - 4, -12 - hop);
      ctx.lineTo(ox, -25 - hop);
      ctx.lineTo(ox + 4, -12 - hop);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Glowing ice-cyan eyes
    const ex = Math.cos(c.facing) * 13;
    const ey = Math.sin(c.facing) * 6 - 7 - hop;
    ctx.fillStyle = '#6cf8ff';
    ctx.beginPath();
    ctx.arc(ex - 3, ey, 3.2, 0, Math.PI * 2);
    ctx.arc(ex + 3, ey, 3.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (c.kind === 'spitter') {
    // Bioluminescent violet-teal Brine-Spitter drake
    ctx.fillStyle = flash ? '#ffffff' : '#4a3a70';
    ctx.beginPath();
    ctx.ellipse(0, -8 - hop, 17, 19, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Glowing magenta venom sac
    ctx.fillStyle = '#e066ff';
    ctx.beginPath();
    ctx.arc(Math.cos(c.facing) * 6, -5 - hop, 8.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Teal crest eyes
    ctx.fillStyle = '#52f3ff';
    ctx.beginPath();
    ctx.arc(-5, -18 - hop, 3, 0, Math.PI * 2);
    ctx.arc(5, -18 - hop, 3, 0, Math.PI * 2);
    ctx.fill();
  } else if (c.kind === 'moth') {
    // Shimmering pale-gold Gilt-Moth
    const flap = Math.sin(c.animPhase * 2.5) * 6;
    ctx.fillStyle = '#ffe588';
    ctx.beginPath();
    ctx.ellipse(-9, -18 - flap, 10, 6, -0.35, 0, Math.PI * 2);
    ctx.ellipse(9, -18 - flap, 10, 6, 0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Crisp mini health bar & species callout on active threats
  if (c.kind !== 'moth') {
    if (c.hp < c.maxHp) {
      const bw = 42;
      ctx.fillStyle = '#1a1822';
      ctx.fillRect(-bw / 2 - 1, -38, bw + 2, 7);
      ctx.fillStyle = '#ef476f';
      ctx.fillRect(-bw / 2, -37, bw * Math.max(0, c.hp / c.maxHp), 5);
    }
    const tag = c.kind === 'scarab' ? 'SUN-SCARAB' : c.kind === 'stalker' ? 'PRISM-STALKER' : 'BRINE-SPITTER';
    ctx.font = 'bold 10px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#14121b';
    ctx.strokeText(tag, 0, 24);
    ctx.fillStyle = c.kind === 'scarab' ? '#ffd166' : c.kind === 'stalker' ? '#7ef4ff' : '#e0aaff';
    ctx.fillText(tag, 0, 24);
  }
  ctx.restore();
}

function renderWeatherOverlay(ctx, state, width, height) {
  ctx.save();
  for (const p of state.weatherParticles) {
    const sx = (p.x / 1440) * width;
    const sy = (p.y / 900) * height;
    if (state.weather === 'brine_storm') {
      ctx.strokeStyle = `rgba(195, 240, 255, ${(p.alpha * 0.8).toFixed(3)})`;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx - 18, sy + 14);
      ctx.stroke();
    } else if (state.weather === 'dust_squall') {
      ctx.strokeStyle = `rgba(250, 210, 142, ${(p.alpha * 0.78).toFixed(3)})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx - 56, sy + 11);
      ctx.stroke();
    } else if (state.weather === 'salt_fog') {
      ctx.fillStyle = `rgba(182, 232, 245, ${(p.alpha * 0.14).toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(sx, sy, 54 + p.size * 14, 18 + p.size * 4, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function punchRadialLight(lctx, x, y, radius, strength) {
  const grad = lctx.createRadialGradient(x, y, radius * 0.08, x, y, radius);
  grad.addColorStop(0, `rgba(0,0,0,${strength})`);
  grad.addColorStop(0.62, `rgba(0,0,0,${(strength * 0.72).toFixed(3)})`);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  lctx.fillStyle = grad;
  lctx.beginPath();
  lctx.arc(x, y, radius, 0, Math.PI * 2);
  lctx.fill();
}

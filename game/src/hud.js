import { getAmbientLightProfile, getBrineSurgeFactor } from './weather.js';
import { getRecipeList, canAffordRecipe, getBestiaryEntries } from './crafting.js';

export function renderDiegeticBrassHud(ctx, state, width, height) {
  ctx.save();
  renderOffscreenThreatChevrons(ctx, state, width, height);
  renderVitalVials(ctx, state);
  renderAstrolabeClock(ctx, state, width);
  if (state.raidBanner && !state.showCodexModal) {
    renderRaidWaveBanner(ctx, state.raidBanner, width);
  }
  renderCompassMinimap(ctx, state, width);
  if (!state.showCodexModal) {
    renderExpeditionJournal(ctx, state, width);
    renderCompactBuildStrip(ctx, state, width);
  }
  renderSatchelBar(ctx, state, width, height);
  renderCodexQuickTab(ctx, state, width, height);

  if (state.showCodexModal) {
    renderCodexBlueprintModal(ctx, state, width, height);
  }
  if (state.gameOver) {
    renderGameOverPlaque(ctx, state, width, height);
  }
  ctx.restore();
}

export function renderCompactBuildStrip(ctx, state, width) {
  const recipes = getRecipeList().slice(0, 7);
  const w = 212;
  const rowH = 29;
  const h = 28 + recipes.length * rowH + 6;
  const x = width - w - 18;
  const y = 264;

  drawBrassPlaque(ctx, x, y, w, h);

  ctx.font = 'bold 10.5px Georgia, serif';
  ctx.fillStyle = '#ffd166';
  ctx.textAlign = 'left';
  ctx.fillText('QUICK BUILD  [1-7] · [C] ALL 14', x + 10, y + 18);

  recipes.forEach((r, idx) => {
    const ry = y + 25 + idx * rowH;
    const affordable = canAffordRecipe(state.inventory, r);
    const selected = state.buildGhostIndex === idx;

    ctx.fillStyle = selected ? 'rgba(126, 244, 255, 0.24)' : affordable ? 'rgba(201, 155, 82, 0.14)' : 'rgba(16, 12, 12, 0.45)';
    ctx.fillRect(x + 7, ry, w - 14, rowH - 3);
    ctx.strokeStyle = selected ? '#7ef4ff' : affordable ? '#c99b52' : '#4a3a28';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(x + 7, ry, w - 14, rowH - 3);

    ctx.font = 'bold 10.5px Georgia, serif';
    ctx.fillStyle = affordable ? '#fff4da' : '#8a7e6e';
    ctx.textAlign = 'left';
    ctx.fillText(`[${r.key}] ${r.name}`, x + 12, ry + 11);

    const costText = Object.entries(r.cost)
      .map(([k, v]) => `${v}${k === 'saltglass' ? 'G' : k[0].toUpperCase()}`)
      .join(' ');
    ctx.font = 'bold 10px Georgia, serif';
    ctx.fillStyle = affordable ? '#95f9c3' : '#ff9f68';
    ctx.textAlign = 'right';
    ctx.fillText(costText, x + w - 12, ry + 11);

    ctx.font = '9px Georgia, serif';
    ctx.fillStyle = '#cbbca3';
    ctx.textAlign = 'left';
    ctx.fillText(r.note, x + 12, ry + 22);
  });
}

export function renderExpeditionJournal(ctx, state, width) {
  const j = state.journal;
  if (!j) return;
  const doneCount = j.milestones.filter((m) => m.done).length;
  const w = 212;
  const shown = j.milestones.slice(0, 4);
  const h = 32 + shown.length * 22 + 8;
  const x = width - w - 18;
  const y = 136;

  drawBrassPlaque(ctx, x, y, w, h);

  ctx.font = 'bold 11px Georgia, serif';
  ctx.fillStyle = '#ffd166';
  ctx.textAlign = 'left';
  ctx.fillText(`EXPEDITION LOG  ${doneCount}/${j.milestones.length}`, x + 12, y + 21);

  shown.forEach((m, idx) => {
    const ry = y + 38 + idx * 22;
    ctx.strokeStyle = m.done ? '#95f9c3' : '#9c7438';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(x + 12, ry - 10, 11, 11);
    if (m.done) {
      ctx.fillStyle = '#95f9c3';
      ctx.fillRect(x + 14, ry - 8, 7, 7);
    }
    ctx.font = 'bold 10.5px Georgia, serif';
    ctx.fillStyle = m.done ? '#a8f0c6' : '#f2e6cf';
    ctx.fillText(m.title, x + 29, ry);
  });
}

export function renderCodexBlueprintModal(ctx, state, width, height) {
  ctx.fillStyle = 'rgba(8, 14, 28, 0.54)';
  ctx.fillRect(0, 0, width, height);

  const w = 940;
  const h = 516;
  const x = Math.floor((width - w) / 2);
  const y = Math.floor((height - h) / 2) - 4;
  drawBrassPlaque(ctx, x, y, w, h);

  // Header bar
  ctx.font = 'bold 19px Georgia, serif';
  ctx.fillStyle = '#ffd166';
  ctx.textAlign = 'left';
  ctx.fillText('SALTGLASS EXPEDITION CODEX', x + 22, y + 34);

  ctx.font = 'bold 12px Georgia, serif';
  ctx.fillStyle = '#a8e6cf';
  ctx.textAlign = 'right';
  ctx.fillText('14 BLUEPRINTS · 8 BESTIARY  |  [C] CLOSE', x + w - 22, y + 33);

  ctx.strokeStyle = '#9c7438';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x + 18, y + 46);
  ctx.lineTo(x + w - 18, y + 46);
  ctx.stroke();

  // Left section: 2-column grid of 14 Build & Craft Blueprints
  const recipes = getRecipeList();
  const colW = 280;
  const rowH = 58;
  recipes.forEach((r, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const rx = x + 20 + col * (colW + 10);
    const ry = y + 58 + row * (rowH + 5);
    const affordable = canAffordRecipe(state.inventory, r);

    ctx.fillStyle = affordable ? 'rgba(201, 155, 82, 0.16)' : 'rgba(18, 14, 16, 0.65)';
    ctx.fillRect(rx, ry, colW, rowH);
    ctx.strokeStyle = affordable ? '#c99b52' : '#52402c';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(rx, ry, colW, rowH);

    ctx.fillStyle = '#181312';
    ctx.fillRect(rx + 7, ry + 8, 24, 24);
    ctx.strokeStyle = '#c99b52';
    ctx.strokeRect(rx + 7, ry + 8, 24, 24);
    ctx.font = 'bold 11px Georgia, serif';
    ctx.fillStyle = '#ffd166';
    ctx.textAlign = 'center';
    ctx.fillText(r.key, rx + 19, ry + 24);

    ctx.textAlign = 'left';
    ctx.font = 'bold 13px Georgia, serif';
    ctx.fillStyle = affordable ? '#fff6e0' : '#b8ac99';
    ctx.fillText(r.name, rx + 38, ry + 20);

    ctx.font = '10.5px Georgia, serif';
    ctx.fillStyle = '#d9cbb0';
    ctx.fillText(r.note, rx + 38, ry + 36);

    const costText = Object.entries(r.cost)
      .map(([k, v]) => `${v} ${k === 'saltglass' ? 'Glass' : k[0].toUpperCase() + k.slice(1)}`)
      .join(' + ');
    ctx.font = 'bold 10.5px Georgia, serif';
    ctx.fillStyle = affordable ? '#95f9c3' : '#ff9f68';
    ctx.fillText(costText, rx + 38, ry + 50);
  });

  // Right column: 8-Species Illustrated Basin Bestiary (hand-inked mini portraits!)
  const bx = x + 602;
  ctx.font = 'bold 14px Georgia, serif';
  ctx.fillStyle = '#7ef4ff';
  ctx.textAlign = 'left';
  ctx.fillText('BASIN BESTIARY (8 SPECIES)', bx, y + 72);

  const entries = getBestiaryEntries();
  entries.forEach((b, idx) => {
    const by = y + 82 + idx * 52;
    ctx.fillStyle = 'rgba(18, 20, 32, 0.80)';
    ctx.fillRect(bx, by, 316, 47);
    ctx.strokeStyle = b.color;
    ctx.lineWidth = 1.4;
    ctx.strokeRect(bx, by, 316, 47);

    // Illustrated creature mini-portrait (not a plain dot!)
    drawBestiaryPortrait(ctx, b.kind, bx + 26, by + 24, b.color);

    ctx.font = 'bold 12.5px Georgia, serif';
    ctx.fillStyle = '#fff5e0';
    ctx.fillText(`${b.name}  ·  ${b.schedule}`, bx + 52, by + 19);

    ctx.font = 'bold 10.5px Georgia, serif';
    ctx.fillStyle = '#ffd166';
    ctx.fillText(`Counter: ${b.weakness}`, bx + 52, by + 37);
  });
}

function drawBestiaryPortrait(ctx, kind, cx, cy, color) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = '#14111a';
  ctx.lineWidth = 1.6;
  if (kind === 'scarab') {
    ctx.fillStyle = '#b85b2b';
    ctx.beginPath();
    ctx.ellipse(0, 2, 13, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#f6ecd6';
    ctx.beginPath();
    ctx.moveTo(8, -2);
    ctx.lineTo(17, -7);
    ctx.lineTo(13, 2);
    ctx.lineTo(17, 10);
    ctx.lineTo(8, 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (kind === 'stalker') {
    ctx.fillStyle = '#263659';
    ctx.beginPath();
    ctx.ellipse(0, 4, 13, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#52f3ff';
    for (const ox of [-6, 0, 6]) {
      ctx.beginPath();
      ctx.moveTo(ox - 3, 0);
      ctx.lineTo(ox, -11);
      ctx.lineTo(ox + 3, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  } else if (kind === 'spitter') {
    ctx.fillStyle = '#4a3a70';
    ctx.beginPath();
    ctx.ellipse(0, 1, 10, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#e066ff';
    ctx.beginPath();
    ctx.arc(3, 3, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (kind === 'colossus') {
    ctx.fillStyle = '#312c3c';
    ctx.beginPath();
    ctx.moveTo(-13, 11);
    ctx.lineTo(-15, -4);
    ctx.lineTo(-7, -13);
    ctx.lineTo(7, -13);
    ctx.lineTo(15, -4);
    ctx.lineTo(13, 11);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ff7b29';
    ctx.beginPath();
    ctx.arc(0, 0, 5, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'moth') {
    ctx.fillStyle = '#ffe588';
    ctx.beginPath();
    ctx.ellipse(-7, 0, 8, 5, -0.35, 0, Math.PI * 2);
    ctx.ellipse(7, 0, 8, 5, 0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (kind === 'drake') {
    ctx.fillStyle = '#d98e23';
    ctx.beginPath();
    ctx.moveTo(-12, 8);
    ctx.lineTo(0, -12);
    ctx.lineTo(13, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fff0a0';
    ctx.beginPath();
    ctx.arc(2, -1, 3.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'wraith') {
    ctx.fillStyle = '#3593b0';
    ctx.beginPath();
    ctx.moveTo(0, -12);
    ctx.quadraticCurveTo(13, 0, 8, 12);
    ctx.lineTo(0, 7);
    ctx.lineTo(-8, 12);
    ctx.quadraticCurveTo(-13, 0, 0, -12);
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.fillStyle = '#6c6260';
    ctx.beginPath();
    ctx.moveTo(-12, 8);
    ctx.lineTo(-8, -8);
    ctx.lineTo(8, -8);
    ctx.lineTo(12, 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.fillRect(-6, -3, 12, 5);
  }
  ctx.restore();
}

export function renderOffscreenThreatChevrons(ctx, state, width, height) {
  const margin = 36;
  for (const c of state.creatures) {
    if (c.kind === 'moth') continue;
    const sx = c.x - state.camera.x + width / 2;
    const sy = c.y - state.camera.y + height / 2;
    if (sx > 24 && sx < width - 24 && sy > 24 && sy < height - 24) continue;

    const angle = Math.atan2(sy - height / 2, sx - width / 2);
    const clampedX = Math.max(margin, Math.min(width - margin, sx));
    const clampedY = Math.max(margin + 70, Math.min(height - margin - 80, sy));

    ctx.save();
    ctx.translate(clampedX, clampedY);
    ctx.rotate(angle);
    ctx.fillStyle = '#ff4d5a';
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(16, 0);
    ctx.lineTo(-10, -11);
    ctx.lineTo(-5, 0);
    ctx.lineTo(-10, 11);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}

function renderVitalVials(ctx, state) {
  const x = 18;
  const y = 16;
  const w = 248;
  const h = 156;
  drawBrassPlaque(ctx, x, y, w, h);

  const p = state.player;
  const bars = [
    { label: 'HEALTH', value: p.hp, fill: '#df4b4b', icon: 'heart' },
    { label: 'HUNGER', value: p.hunger, fill: '#e89d34', icon: 'fig' },
    { label: 'THIRST', value: p.thirst ?? 80, fill: '#35b8d9', icon: 'drop' },
    { label: 'WARMTH', value: p.warmth, fill: p.warmth < 35 ? '#48cae4' : '#f4a261', icon: 'flame' },
  ];

  bars.forEach((b, idx) => {
    const by = y + 14 + idx * 27;
    drawVitalIcon(ctx, b.icon, x + 21, by + 9, b.fill);

    const bx = x + 38;
    const bw = 156;
    const bh = 17;
    ctx.fillStyle = '#140f0e';
    ctx.fillRect(bx, by, bw, bh);
    ctx.fillStyle = b.fill;
    ctx.fillRect(bx + 2, by + 2, Math.max(0, (bw - 4) * (b.value / 100)), bh - 4);
    ctx.fillStyle = 'rgba(255,255,255,0.24)';
    ctx.fillRect(bx + 2, by + 2, Math.max(0, (bw - 4) * (b.value / 100)), 5);

    ctx.strokeStyle = '#9c7438';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(bx, by, bw, bh);

    ctx.font = 'bold 10px Georgia, serif';
    ctx.fillStyle = '#fff5e0';
    ctx.textAlign = 'left';
    ctx.fillText(b.label, bx + 6, by + 12);

    ctx.font = 'bold 13px Georgia, serif';
    ctx.fillStyle = '#f6ebd4';
    ctx.textAlign = 'right';
    ctx.fillText(String(Math.round(b.value)), x + w - 12, by + 13);
  });

  const kiln = state.structures.find((s) => s.kind === 'kiln');
  const hasBeacon = state.structures.some((s) => s.kind === 'beacon');
  ctx.font = 'bold 10px Georgia, serif';
  ctx.fillStyle = '#ffd166';
  ctx.textAlign = 'left';
  ctx.fillText(`KILN ${kiln ? Math.round(kiln.fuel) : 0}%  ·  LANTERN ${Math.round(p.lanternFuel || 0)}%  ·  ${hasBeacon ? 'BEACON LIT' : 'NO BEACON'}`, x + 12, y + h - 17);

  ctx.fillStyle = '#140f0e';
  ctx.fillRect(x + 12, y + h - 9, w - 24, 4);
  ctx.fillStyle = '#95f9c3';
  ctx.fillRect(x + 12, y + h - 9, (w - 24) * (p.stamina / 100), 4);
}

function renderAstrolabeClock(ctx, state, width) {
  const cx = width / 2;
  const cy = 44;
  const profile = getAmbientLightProfile(state);
  drawBrassPlaque(ctx, cx - 142, 16, 284, 52);

  ctx.fillStyle = profile.phase === 'NIGHT' ? '#10203e' : profile.phase === 'DUSK' ? '#4a2944' : '#356a80';
  ctx.strokeStyle = '#c99b52';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx - 106, cy - 2, 19, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  if (profile.phase === 'NIGHT') {
    ctx.fillStyle = '#c9f4ff';
    ctx.beginPath();
    ctx.arc(cx - 106, cy - 2, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#10203e';
    ctx.beginPath();
    ctx.arc(cx - 102, cy - 4, 8, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.arc(cx - 106, cy - 2, 9, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.textAlign = 'left';
  ctx.font = 'bold 15px Georgia, serif';
  ctx.fillStyle = '#f8eed8';
  ctx.fillText(`DAY ${state.day}  ·  ${profile.phase}`, cx - 76, 38);

  const weatherLabel = state.weather.replace('_', ' ').toUpperCase();
  const surge = getBrineSurgeFactor(state);
  ctx.font = 'bold 10.5px Georgia, serif';
  ctx.fillStyle = state.weather === 'clear' ? '#a8e6cf' : '#ffd166';
  ctx.fillText(`${surge.label}  ·  ${weatherLabel}`, cx - 76, 56);
}

function renderRaidWaveBanner(ctx, text, width) {
  const w = 440;
  const x = Math.floor((width - w) / 2);
  const y = 76;
  ctx.fillStyle = 'rgba(34, 14, 22, 0.86)';
  ctx.fillRect(x, y, w, 28);
  ctx.fillStyle = '#ff4d5a';
  ctx.fillRect(x, y, 5, 28);
  ctx.fillRect(x + w - 5, y, 5, 28);
  ctx.strokeStyle = '#c99b52';
  ctx.lineWidth = 1.4;
  ctx.strokeRect(x, y, w, 28);

  ctx.font = 'bold 13px Georgia, serif';
  ctx.fillStyle = '#ffe5c4';
  ctx.textAlign = 'center';
  ctx.fillText(text, width / 2, y + 19);
}

function renderCompassMinimap(ctx, state, width) {
  const r = 52;
  const cx = width - r - 20;
  const cy = r + 18;
  const scale = r / state.world.radius;

  ctx.save();
  ctx.fillStyle = '#1a1518';
  ctx.strokeStyle = '#c99b52';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, cy, r + 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();

  ctx.fillStyle = '#4f463a';
  ctx.fillRect(cx - r, cy - r, r * 2, r * 2);

  for (const pool of state.world.brinePools) {
    ctx.fillStyle = pool.kind === 'sulfur_pool' ? '#c98e2b' : '#2b8a99';
    ctx.beginPath();
    ctx.ellipse(cx + pool.x * scale, cy + pool.y * scale, pool.rx * scale, pool.ry * scale, pool.rot, 0, Math.PI * 2);
    ctx.fill();
  }

  for (const s of state.structures) {
    ctx.fillStyle = s.kind === 'kiln' || s.kind === 'beacon' ? '#ffb703' : '#80f5ff';
    ctx.beginPath();
    ctx.arc(cx + s.x * scale, cy + s.y * scale, s.kind === 'kiln' ? 4 : 2.6, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = '#ff4d5a';
  for (const c of state.creatures) {
    if (c.kind === 'moth') continue;
    ctx.beginPath();
    ctx.arc(cx + c.x * scale, cy + c.y * scale, c.kind === 'colossus' ? 4.8 : 3.2, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#d9463e';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx + state.player.x * scale, cy + state.player.y * scale, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 11px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('N', cx, cy - r + 11);
}

function renderSatchelBar(ctx, state, width, height) {
  const slots = [
    { key: 'saltglass', label: 'GLASS', count: state.inventory.saltglass || 0, color: '#7ef4ff', keycap: '1' },
    { key: 'sulfur', label: 'SULFUR', count: state.inventory.sulfur || 0, color: '#ffd24c', keycap: '2' },
    { key: 'timber', label: 'TIMBER', count: state.inventory.timber || 0, color: '#d4945e', keycap: '3' },
    { key: 'figs', label: 'FIGS', count: state.inventory.figs || 0, color: '#f25f5c', keycap: '4' },
    { key: 'broth', label: 'BROTH', count: state.inventory.broth || 0, color: '#95f9c3', keycap: 'Q' },
    { key: 'gear', label: state.player.hasSpear ? 'SPEAR' : 'PICK', count: state.player.hasLantern ? '★' : '1', color: '#ffe082', keycap: 'LMB' },
  ];

  const slotW = 64;
  const gap = 8;
  const totalW = slots.length * slotW + (slots.length - 1) * gap + 24;
  const x0 = Math.floor((width - totalW) / 2);
  const y0 = height - 86;

  drawBrassPlaque(ctx, x0, y0, totalW, 72);

  slots.forEach((slot, i) => {
    const sx = x0 + 12 + i * (slotW + gap);
    const sy = y0 + 9;

    ctx.fillStyle = '#161110';
    ctx.strokeStyle = i === 5 ? '#ffd166' : '#9c7438';
    ctx.lineWidth = 1.8;
    ctx.fillRect(sx, sy, slotW, 54);
    ctx.strokeRect(sx, sy, slotW, 54);

    drawItemIcon(ctx, slot.key, sx + slotW / 2, sy + 22, slot.color);

    ctx.font = 'bold 9px Georgia, serif';
    ctx.fillStyle = '#d9cbb0';
    ctx.textAlign = 'center';
    ctx.fillText(slot.label, sx + slotW / 2, sy + 49);

    ctx.font = 'bold 9px Georgia, serif';
    ctx.fillStyle = '#c99b52';
    ctx.textAlign = 'left';
    ctx.fillText(slot.keycap, sx + 4, sy + 12);

    ctx.font = 'bold 14px Georgia, serif';
    ctx.fillStyle = '#fff5df';
    ctx.textAlign = 'right';
    ctx.fillText(String(slot.count), sx + slotW - 5, sy + 15);
  });
}

function renderCodexQuickTab(ctx, state, width, height) {
  const w = 188;
  const h = 42;
  const x = width - w - 18;
  const y = height - h - 18;
  drawBrassPlaque(ctx, x, y, w, h);
  ctx.font = 'bold 12px Georgia, serif';
  ctx.fillStyle = '#ffd166';
  ctx.textAlign = 'center';
  ctx.fillText('[C] CODEX · 14 RECIPES', x + w / 2, y + 26);
}

function renderGameOverPlaque(ctx, state, width, height) {
  ctx.fillStyle = 'rgba(10, 14, 24, 0.65)';
  ctx.fillRect(0, 0, width, height);
  const w = 360;
  const h = 160;
  const x = (width - w) / 2;
  const y = (height - h) / 2;
  drawBrassPlaque(ctx, x, y, w, h);

  ctx.textAlign = 'center';
  ctx.font = 'bold 26px Georgia, serif';
  ctx.fillStyle = '#ff6b6b';
  ctx.fillText('CLAIMED BY THE SALT', width / 2, y + 52);

  ctx.font = 'bold 14px Georgia, serif';
  ctx.fillStyle = '#f6ebd4';
  ctx.fillText(`Survived to Day ${state.day}  ·  Gathered ${state.stats.gathered}  ·  Built ${state.stats.built}`, width / 2, y + 88);

  ctx.font = 'bold 14px Georgia, serif';
  ctx.fillStyle = '#ffd166';
  ctx.fillText('Press R or Click to Begin Again', width / 2, y + 126);
}

function drawBrassPlaque(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(28, 21, 19, 0.92)';
  ctx.fillRect(x, y, w, h);

  ctx.strokeStyle = '#141118';
  ctx.lineWidth = 4;
  ctx.strokeRect(x, y, w, h);

  ctx.strokeStyle = '#c99b52';
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 2, y + 2, w - 4, h - 4);

  ctx.fillStyle = '#e5be78';
  for (const [rx, ry] of [[x + 6, y + 6], [x + w - 6, y + 6], [x + 6, y + h - 6], [x + w - 6, y + h - 6]]) {
    ctx.beginPath();
    ctx.arc(rx, ry, 2, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawVitalIcon(ctx, kind, cx, cy, color) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = '#181210';
  ctx.strokeStyle = '#c99b52';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(0, 0, 9.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = color;
  if (kind === 'heart') {
    ctx.beginPath();
    ctx.moveTo(0, 5);
    ctx.bezierCurveTo(-7, 0, -6, -6, 0, -2);
    ctx.bezierCurveTo(6, -6, 7, 0, 0, 5);
    ctx.fill();
  } else if (kind === 'drop') {
    ctx.beginPath();
    ctx.moveTo(0, -6);
    ctx.quadraticCurveTo(5, 1, 0, 5.5);
    ctx.quadraticCurveTo(-5, 1, 0, -6);
    ctx.fill();
  } else if (kind === 'flame') {
    ctx.beginPath();
    ctx.moveTo(0, -6);
    ctx.quadraticCurveTo(5, 0, 2.5, 5);
    ctx.quadraticCurveTo(0, 2, -2.5, 5);
    ctx.quadraticCurveTo(-5, 0, 0, -6);
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.arc(-2, 1, 3.8, 0, Math.PI * 2);
    ctx.arc(2.5, -1.5, 3.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawItemIcon(ctx, key, cx, cy, color) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = color;
  ctx.strokeStyle = '#141118';
  ctx.lineWidth = 1.6;

  if (key === 'saltglass') {
    ctx.beginPath();
    ctx.moveTo(0, -11);
    ctx.lineTo(7, -2);
    ctx.lineTo(4, 9);
    ctx.lineTo(-4, 9);
    ctx.lineTo(-7, -2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (key === 'sulfur') {
    ctx.beginPath();
    ctx.moveTo(-8, 6);
    ctx.lineTo(-4, -8);
    ctx.lineTo(5, -6);
    ctx.lineTo(9, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (key === 'timber') {
    ctx.rotate(-0.4);
    ctx.fillRect(-10, -4, 20, 8);
    ctx.strokeRect(-10, -4, 20, 8);
  } else if (key === 'figs') {
    ctx.beginPath();
    ctx.arc(-4, 2, 6, 0, Math.PI * 2);
    ctx.arc(4, -2, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (key === 'broth') {
    ctx.beginPath();
    ctx.arc(0, 2, 9, 0, Math.PI);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#e8fff2';
    ctx.beginPath();
    ctx.moveTo(-3, -3);
    ctx.lineTo(-3, -9);
    ctx.moveTo(3, -3);
    ctx.lineTo(3, -9);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(-9, 8);
    ctx.lineTo(9, -10);
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#c99b52';
    ctx.stroke();
    ctx.fillStyle = '#7ef4ff';
    ctx.beginPath();
    ctx.moveTo(4, -9);
    ctx.lineTo(12, -12);
    ctx.lineTo(9, -4);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

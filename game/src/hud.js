import { getAmbientLightProfile } from './weather.js';
import { getRecipeList, canAffordRecipe } from './crafting.js';

export function renderDiegeticBrassHud(ctx, state, width, height) {
  ctx.save();
  renderOffscreenThreatChevrons(ctx, state, width, height);
  renderVitalVials(ctx, state);
  renderAstrolabeClock(ctx, state, width);
  renderCompassMinimap(ctx, state, width);
  renderSatchelBar(ctx, state, width, height);
  if (state.showCraftStrip) {
    renderCraftStrip(ctx, state, width);
  }
  if (state.gameOver) {
    renderGameOverPlaque(ctx, state, width, height);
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
  const w = 242;
  const h = 152;
  drawBrassPlaque(ctx, x, y, w, h);

  const p = state.player;
  const bars = [
    { label: 'HEALTH', value: p.hp, fill: '#df4b4b' },
    { label: 'HUNGER', value: p.hunger, fill: '#e89d34' },
    { label: 'THIRST', value: p.thirst ?? 80, fill: '#35b8d9' },
    { label: 'WARMTH', value: p.warmth, fill: p.warmth < 35 ? '#48cae4' : '#f4a261' },
  ];

  bars.forEach((b, idx) => {
    const by = y + 14 + idx * 27;
    ctx.fillStyle = '#181210';
    ctx.strokeStyle = '#c99b52';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(x + 21, by + 9, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = b.fill;
    ctx.beginPath();
    ctx.arc(x + 21, by + 9, 4.5, 0, Math.PI * 2);
    ctx.fill();

    const bx = x + 38;
    const bw = 150;
    const bh = 17;
    ctx.fillStyle = '#140f0e';
    ctx.fillRect(bx, by, bw, bh);
    ctx.fillStyle = b.fill;
    ctx.fillRect(bx + 2, by + 2, Math.max(0, (bw - 4) * (b.value / 100)), bh - 4);
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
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

  // Kiln fuel & Beacon progression footer
  const kiln = state.structures.find((s) => s.kind === 'kiln');
  const hasBeacon = state.structures.some((s) => s.kind === 'beacon');
  ctx.font = 'bold 10px Georgia, serif';
  ctx.fillStyle = '#ffd166';
  ctx.textAlign = 'left';
  ctx.fillText(`KILN ${kiln ? Math.round(kiln.fuel) : 0}%  ·  BEACON ${hasBeacon ? 'LIT' : 'UNBUILT'}`, x + 14, y + h - 16);

  ctx.fillStyle = '#140f0e';
  ctx.fillRect(x + 14, y + h - 9, w - 28, 4);
  ctx.fillStyle = '#95f9c3';
  ctx.fillRect(x + 14, y + h - 9, (w - 28) * (p.stamina / 100), 4);
}

function renderAstrolabeClock(ctx, state, width) {
  const cx = width / 2;
  const cy = 44;
  const profile = getAmbientLightProfile(state);

  // Carved ribbon banner behind dial
  drawBrassPlaque(ctx, cx - 134, 16, 268, 52);

  // Brass astrolabe ring
  ctx.fillStyle = profile.phase === 'NIGHT' ? '#10203e' : profile.phase === 'DUSK' ? '#4a2944' : '#356a80';
  ctx.strokeStyle = '#c99b52';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx - 98, cy - 2, 19, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Sun or Moon icon inside dial
  if (profile.phase === 'NIGHT') {
    ctx.fillStyle = '#c9f4ff';
    ctx.beginPath();
    ctx.arc(cx - 98, cy - 2, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#10203e';
    ctx.beginPath();
    ctx.arc(cx - 94, cy - 4, 8, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.arc(cx - 98, cy - 2, 9, 0, Math.PI * 2);
    ctx.fill();
  }

  // Day & phase header
  ctx.textAlign = 'left';
  ctx.font = 'bold 15px Georgia, serif';
  ctx.fillStyle = '#f8eed8';
  ctx.fillText(`DAY ${state.day}  ·  ${profile.phase}`, cx - 68, 38);

  const weatherLabel = state.weather.replace('_', ' ').toUpperCase();
  ctx.font = 'bold 11px Georgia, serif';
  ctx.fillStyle = state.weather === 'clear' ? '#a8e6cf' : '#ffd166';
  ctx.fillText(`SALTGLASS  ·  ${weatherLabel}`, cx - 68, 56);
}

function renderCompassMinimap(ctx, state, width) {
  const r = 52;
  const cx = width - r - 20;
  const cy = r + 18;
  const scale = r / state.world.radius;

  ctx.save();
  // Brass outer bezel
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

  // Salt basin floor
  ctx.fillStyle = '#4f463a';
  ctx.fillRect(cx - r, cy - r, r * 2, r * 2);

  // Brine pools
  ctx.fillStyle = '#2b8a99';
  for (const pool of state.world.brinePools) {
    ctx.beginPath();
    ctx.ellipse(cx + pool.x * scale, cy + pool.y * scale, pool.rx * scale, pool.ry * scale, pool.rot, 0, Math.PI * 2);
    ctx.fill();
  }

  // Built structures
  for (const s of state.structures) {
    ctx.fillStyle = s.kind === 'kiln' ? '#ffb703' : '#80f5ff';
    ctx.beginPath();
    ctx.arc(cx + s.x * scale, cy + s.y * scale, s.kind === 'kiln' ? 4 : 2.6, 0, Math.PI * 2);
    ctx.fill();
  }

  // Threats
  ctx.fillStyle = '#ff4d5a';
  for (const c of state.creatures) {
    if (c.kind === 'moth') continue;
    ctx.beginPath();
    ctx.arc(cx + c.x * scale, cy + c.y * scale, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Player dot
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#d9463e';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx + state.player.x * scale, cy + state.player.y * scale, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // North brass notch
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 11px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('N', cx, cy - r + 11);
}

function renderSatchelBar(ctx, state, width, height) {
  const slots = [
    { key: 'saltglass', label: 'GLASS', count: state.inventory.saltglass || 0, color: '#7ef4ff' },
    { key: 'sulfur', label: 'SULFUR', count: state.inventory.sulfur || 0, color: '#ffd24c' },
    { key: 'timber', label: 'TIMBER', count: state.inventory.timber || 0, color: '#d4945e' },
    { key: 'figs', label: 'FIGS', count: state.inventory.figs || 0, color: '#f25f5c' },
    { key: 'broth', label: 'BROTH', count: state.inventory.broth || 0, color: '#95f9c3' },
    { key: 'gear', label: state.player.hasSpear ? 'SPEAR' : 'PICK', count: state.player.hasLantern ? '★' : '1', color: '#ffe082' },
  ];

  const slotW = 62;
  const gap = 8;
  const totalW = slots.length * slotW + (slots.length - 1) * gap + 24;
  const x0 = Math.floor((width - totalW) / 2);
  const y0 = height - 88;

  drawBrassPlaque(ctx, x0, y0, totalW, 74);

  slots.forEach((slot, i) => {
    const sx = x0 + 12 + i * (slotW + gap);
    const sy = y0 + 10;

    ctx.fillStyle = '#161110';
    ctx.strokeStyle = '#9c7438';
    ctx.lineWidth = 1.8;
    ctx.fillRect(sx, sy, slotW, 54);
    ctx.strokeRect(sx, sy, slotW, 54);

    // Custom vector icon per item
    drawItemIcon(ctx, slot.key, sx + slotW / 2, sy + 21, slot.color);

    // Item label
    ctx.font = 'bold 9px Georgia, serif';
    ctx.fillStyle = '#d9cbb0';
    ctx.textAlign = 'center';
    ctx.fillText(slot.label, sx + slotW / 2, sy + 49);

    // Bold count badge in top-right corner
    ctx.font = 'bold 14px Georgia, serif';
    ctx.fillStyle = '#fff5df';
    ctx.textAlign = 'right';
    ctx.fillText(String(slot.count), sx + slotW - 5, sy + 15);
  });

  // Compact control hint strip above satchel
  ctx.font = 'bold 11px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(246, 235, 212, 0.9)';
  ctx.strokeStyle = '#14121b';
  ctx.lineWidth = 3;
  const hint = 'WASD Move  ·  Click Thrust / Harvest  ·  Space Dodge  ·  Q Eat  ·  F Stoke Kiln  ·  R Cook Broth';
  ctx.strokeText(hint, width / 2, y0 - 8);
  ctx.fillText(hint, width / 2, y0 - 8);
}

function renderCraftStrip(ctx, state, width) {
  const recipes = getRecipeList();
  const w = 224;
  const rowH = 33;
  const h = 30 + recipes.length * rowH + 8;
  const x = width - w - 18;
  const y = 136;

  drawBrassPlaque(ctx, x, y, w, h);

  ctx.font = 'bold 11px Georgia, serif';
  ctx.fillStyle = '#ffd166';
  ctx.textAlign = 'left';
  ctx.fillText('CRAFT & BUILD  [1-9]', x + 12, y + 20);

  recipes.forEach((r, idx) => {
    const ry = y + 28 + idx * rowH;
    const ownedGear = (r.id === 'spear' && state.player.hasSpear) || (r.id === 'lantern' && state.player.hasLantern);
    const affordable = !ownedGear && canAffordRecipe(state.inventory, r);
    const selected = state.buildGhostIndex === idx;

    ctx.fillStyle = selected ? 'rgba(126, 244, 255, 0.22)' : affordable ? 'rgba(201, 155, 82, 0.14)' : 'rgba(16, 12, 12, 0.45)';
    ctx.fillRect(x + 8, ry, w - 16, rowH - 4);
    ctx.strokeStyle = selected ? '#7ef4ff' : affordable ? '#c99b52' : '#4a3a28';
    ctx.lineWidth = 1.3;
    ctx.strokeRect(x + 8, ry, w - 16, rowH - 4);

    ctx.font = 'bold 11px Georgia, serif';
    ctx.fillStyle = ownedGear ? '#95f9c3' : affordable ? '#fff4da' : '#8a7e6e';
    ctx.textAlign = 'left';
    ctx.fillText(`[${r.key}] ${r.name}`, x + 13, ry + 12);

    const costText = ownedGear
      ? 'EQUIPPED'
      : Object.entries(r.cost)
          .map(([k, v]) => `${v} ${k === 'saltglass' ? 'Glass' : k[0].toUpperCase() + k.slice(1)}`)
          .join(' + ');
    ctx.font = '9.5px Georgia, serif';
    ctx.fillStyle = ownedGear ? '#95f9c3' : affordable ? '#ffd166' : '#7a6f62';
    ctx.fillText(costText, x + 13, ry + 24);
  });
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
  ctx.fillStyle = 'rgba(32, 24, 21, 0.92)';
  ctx.fillRect(x, y, w, h);

  ctx.strokeStyle = '#141118';
  ctx.lineWidth = 4;
  ctx.strokeRect(x, y, w, h);

  ctx.strokeStyle = '#c99b52';
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 2, y + 2, w - 4, h - 4);

  // Corner brass rivets
  ctx.fillStyle = '#e5be78';
  for (const [rx, ry] of [[x + 6, y + 6], [x + w - 6, y + 6], [x + 6, y + h - 6], [x + w - 6, y + h - 6]]) {
    ctx.beginPath();
    ctx.arc(rx, ry, 2, 0, Math.PI * 2);
    ctx.fill();
  }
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

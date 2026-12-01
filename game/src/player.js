import { isInsideBrinePool, harvestResourceNode } from './world.js';
import { getDayPhase } from './weather.js';
import { findNearestStructure } from './crafting.js';

export function updatePlayerAndVitals(state, input, dt, audio) {
  const p = state.player;
  if (p.hp <= 0) return;

  if (p.invuln > 0) p.invuln = Math.max(0, p.invuln - dt);
  if (p.attackCooldown > 0) p.attackCooldown = Math.max(0, p.attackCooldown - dt);
  if (p.attackSwing > 0) p.attackSwing = Math.max(0, p.attackSwing - dt);
  if (p.dodgeCooldown > 0) p.dodgeCooldown = Math.max(0, p.dodgeCooldown - dt);

  // Aim toward mouse cursor in world space
  p.aimAngle = Math.atan2(input.worldMouseY - p.y, input.worldMouseX - p.x);

  let mx = 0;
  let my = 0;
  if (input.keys.has('KeyW') || input.keys.has('ArrowUp')) my -= 1;
  if (input.keys.has('KeyS') || input.keys.has('ArrowDown')) my += 1;
  if (input.keys.has('KeyA') || input.keys.has('ArrowLeft')) mx -= 1;
  if (input.keys.has('KeyD') || input.keys.has('ArrowRight')) mx += 1;

  if (p.dodgeTimer > 0) {
    p.dodgeTimer = Math.max(0, p.dodgeTimer - dt);
    const dodgeSpeed = 420;
    moveWithCollisions(state, p, Math.cos(p.dodgeAngle) * dodgeSpeed * dt, Math.sin(p.dodgeAngle) * dodgeSpeed * dt);
    if (Math.random() < dt * 36) {
      state.particles.push({
        x: p.x + (Math.random() - 0.5) * 10,
        y: p.y + 8,
        vx: -Math.cos(p.dodgeAngle) * 45,
        vy: -Math.sin(p.dodgeAngle) * 45,
        life: 0.28,
        maxLife: 0.28,
        size: 5,
        color: '#f2e6d0',
        gravity: 0,
      });
    }
  } else if (mx !== 0 || my !== 0) {
    const len = Math.hypot(mx, my);
    const nx = mx / len;
    const ny = my / len;
    const speed = p.speed * (state.weather === 'brine_storm' ? 0.92 : 1);
    moveWithCollisions(state, p, nx * speed * dt, ny * speed * dt);
    p.walkPhase += dt * 11;
    p.footprintTimer -= dt;
    if (p.footprintTimer <= 0) {
      p.footprintTimer = 0.22;
      state.footprints.push({ x: p.x, y: p.y + 12, angle: Math.atan2(ny, nx), life: 4.5, maxLife: 4.5 });
      if (state.footprints.length > 36) state.footprints.shift();
    }
  }

  // Stamina regeneration
  p.stamina = Math.min(100, p.stamina + 26 * dt);

  // Survival vitals: Hunger, Thirst & Warmth
  const phase = getDayPhase(state.timeOfDay);
  const nearKiln = state.structures.find((s) => (s.kind === 'kiln' || s.kind === 'brazier') && s.fuel > 0 && Math.hypot(s.x - p.x, s.y - p.y) < 195);
  const underCanopy = state.structures.find((s) => s.kind === 'canopy' && Math.hypot(s.x - p.x, s.y - p.y) < 110);
  const nearCondenser = state.structures.find((s) => s.kind === 'condenser' && Math.hypot(s.x - p.x, s.y - p.y) < 105);

  p.hunger = Math.max(0, p.hunger - 0.56 * dt);
  const thirstDrain = (phase === 'day' ? 0.72 : 0.42) + (state.weather === 'dust_squall' && !underCanopy ? 0.55 : 0);
  p.thirst = Math.max(0, Math.min(100, (p.thirst ?? 76) - thirstDrain * dt + (nearCondenser ? 4.2 * dt : 0)));

  let warmthDelta = phase === 'night' ? -3.1 : phase === 'dusk' ? -1.1 : 1.4;
  if (state.weather === 'brine_storm') warmthDelta -= 1.6;
  if (state.weather === 'dust_squall' && !underCanopy) {
    warmthDelta -= 0.9;
  }
  if (nearKiln) warmthDelta = Math.max(warmthDelta + 8.5, 5.5);
  if (p.hasLantern && p.lanternFuel > 0) {
    warmthDelta += 1.2;
    if (phase === 'night') p.lanternFuel = Math.max(0, p.lanternFuel - 0.45 * dt);
  }

  p.warmth = Math.max(0, Math.min(100, p.warmth + warmthDelta * dt));

  // Health regen under Shade Canopy or lit Kiln when well-fed; drain when starving/parched/freezing
  if (p.hunger <= 0 || p.warmth <= 0 || p.thirst <= 0) {
    p.hp = Math.max(0, p.hp - 3.6 * dt);
  } else if ((underCanopy || nearKiln) && p.hunger > 45 && p.thirst > 35 && p.warmth > 40) {
    p.hp = Math.min(100, p.hp + 1.8 * dt);
  }

  if (p.hp <= 0) {
    state.gameOver = true;
    if (audio) audio.playHurt();
  }
}

export function triggerSpearOrGather(state, audio) {
  const p = state.player;
  if (p.hp <= 0 || p.attackCooldown > 0) return;

  p.attackCooldown = 0.32;
  p.attackSwing = 0.22;
  p.swingAngle = p.aimAngle;
  if (audio) audio.playSpearSwing();

  const reach = p.hasSpear ? 92 : 68;
  const dmg = p.hasSpear ? p.spearDamage : 16;
  let hitSomething = false;

  // Hit creatures in forward arc
  for (const c of state.creatures) {
    if (c.hp <= 0) continue;
    const dx = c.x - p.x;
    const dy = c.y - p.y;
    const dist = Math.hypot(dx, dy);
    if (dist > reach + c.radius) continue;
    const angleDiff = Math.abs(normalizeAngle(Math.atan2(dy, dx) - p.aimAngle));
    if (angleDiff > 1.05 && dist > 38) continue;

    const finalDmg = c.scorchedTimer > 0 ? Math.round(dmg * 1.5) : dmg;
    c.hp -= finalDmg;
    c.hitFlash = 0.18;
    const kb = 190;
    const dir = Math.atan2(dy, dx);
    c.vx += Math.cos(dir) * kb;
    c.vy += Math.sin(dir) * kb;
    state.hitstop = 0.042;
    state.camera.shake = Math.max(state.camera.shake, 7.5);
    hitSomething = true;

    for (let i = 0; i < 10; i++) {
      const a = dir + (Math.random() - 0.5) * 1.4;
      const sp = 75 + Math.random() * 145;
      state.particles.push({
        x: c.x,
        y: c.y - 8,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        life: 0.38,
        maxLife: 0.38,
        size: 3.5 + Math.random() * 3,
        color: c.scorchedTimer > 0 ? '#ffd166' : c.kind === 'stalker' ? '#63f6ff' : '#ff9f5a',
        gravity: 90,
      });
    }

    state.popups.push({
      x: c.x,
      y: c.y - 44,
      text: c.scorchedTimer > 0 ? `-${finalDmg} CRIT!` : `-${finalDmg}`,
      color: '#ffdf6b',
      life: 0.95,
      maxLife: 0.95,
      scale: c.scorchedTimer > 0 ? 1.42 : 1.32,
    });
    if (audio) audio.playHit();
  }

  // Otherwise harvest nearest resource node in front
  if (!hitSomething) {
    const node = findNearestHarvestNode(state, 96);
    if (node) harvestResourceNode(state, node, audio);
  }
}

export function triggerDodgeRoll(state, input) {
  const p = state.player;
  if (p.hp <= 0 || p.dodgeCooldown > 0 || p.stamina < 24) return false;
  let mx = 0;
  let my = 0;
  if (input.keys.has('KeyW') || input.keys.has('ArrowUp')) my -= 1;
  if (input.keys.has('KeyS') || input.keys.has('ArrowDown')) my += 1;
  if (input.keys.has('KeyA') || input.keys.has('ArrowLeft')) mx -= 1;
  if (input.keys.has('KeyD') || input.keys.has('ArrowRight')) mx += 1;
  p.dodgeAngle = mx !== 0 || my !== 0 ? Math.atan2(my, mx) : p.aimAngle;
  p.dodgeTimer = 0.24;
  p.dodgeCooldown = 0.65;
  p.invuln = 0.32;
  p.stamina -= 24;
  return true;
}

export function consumeProvision(state, audio) {
  const p = state.player;
  if ((state.inventory.broth || 0) > 0) {
    state.inventory.broth -= 1;
    p.hunger = Math.min(100, p.hunger + 42);
    p.thirst = Math.min(100, (p.thirst ?? 70) + 34);
    p.hp = Math.min(100, p.hp + 26);
    p.warmth = Math.min(100, p.warmth + 24);
    state.popups.push({
      x: p.x,
      y: p.y - 42,
      text: 'SPICED BROTH +HP +WARM',
      color: '#95f9c3',
      life: 1.3,
      maxLife: 1.3,
      scale: 1.05,
    });
    if (audio) audio.playBuild();
    return true;
  }
  if ((state.inventory.figs || 0) > 0) {
    state.inventory.figs -= 1;
    p.hunger = Math.min(100, p.hunger + 18);
    p.warmth = Math.max(0, p.warmth - 4);
    state.popups.push({
      x: p.x,
      y: p.y - 42,
      text: 'RAW FIG +18 HUNGER',
      color: '#ffad69',
      life: 1.1,
      maxLife: 1.1,
      scale: 1.0,
    });
    if (audio) audio.playGather();
    return true;
  }
  return false;
}

export function findNearestHarvestNode(state, maxDist) {
  let best = null;
  let bestDist = maxDist;
  for (const n of state.world.nodes) {
    if (n.hp <= 0) continue;
    const d = Math.hypot(n.x - state.player.x, n.y - state.player.y);
    if (d < bestDist) {
      bestDist = d;
      best = n;
    }
  }
  return best;
}

function moveWithCollisions(state, p, dx, dy) {
  const nx = p.x + dx;
  const ny = p.y + dy;
  const distFromCenter = Math.hypot(nx, ny);
  if (distFromCenter > state.world.radius - 60) return;
  if (isInsideBrinePool(nx, ny, state.world.brinePools, -12)) return;

  for (const s of state.world.ironstoneSpires) {
    if (Math.hypot(nx - s.x, ny - s.y) < s.r + 14) return;
  }
  for (const st of state.structures) {
    if (st.kind === 'caltrops' || st.kind === 'canopy' || st.kind === 'gate') continue;
    if (Math.hypot(nx - st.x, ny - st.y) < st.radius + 10) return;
  }
  p.x = nx;
  p.y = ny;
}

function normalizeAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

import { getDayPhase } from './weather.js';
import { isInsideBrinePool } from './world.js';

export function updateCreaturesAndCombat(state, dt, audio) {
  const phase = getDayPhase(state.timeOfDay);
  updateNightRaidWave(state, phase, dt);
  applyMirrorLanternScorch(state, dt);

  // Update each creature
  for (let i = state.creatures.length - 1; i >= 0; i--) {
    const c = state.creatures[i];
    if (c.hp <= 0) {
      handleCreatureDeath(state, c);
      state.creatures.splice(i, 1);
      continue;
    }

    if (c.hitFlash > 0) c.hitFlash = Math.max(0, c.hitFlash - dt);
    if (c.trapCooldown > 0) c.trapCooldown = Math.max(0, c.trapCooldown - dt);
    if (c.attackCooldown > 0) c.attackCooldown = Math.max(0, c.attackCooldown - dt);
    if (c.scorchedTimer > 0) c.scorchedTimer = Math.max(0, c.scorchedTimer - dt);
    c.animPhase += dt * 7;

    // Knockback damping
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    c.vx *= Math.pow(0.06, dt);
    c.vy *= Math.pow(0.06, dt);

    if (c.kind === 'moth') {
      updateGiltMoth(state, c, dt);
    } else if (c.kind === 'scarab') {
      updateSunScarab(state, c, dt, audio);
    } else if (c.kind === 'stalker') {
      updatePrismStalker(state, c, dt, audio);
    } else if (c.kind === 'spitter') {
      updateBrineSpitter(state, c, dt, audio);
    } else if (c.kind === 'colossus') {
      updateAlkaliColossus(state, c, dt, audio);
    }

    resolveCaltropsTrapHits(state, c, audio);
  }

  updateAcidProjectiles(state, dt, audio);
}

export function updateAlkaliColossus(state, c, dt, audio) {
  const p = state.player;
  const dx = p.x - c.x;
  const dy = p.y - c.y;
  const dist = Math.hypot(dx, dy);
  c.facing = Math.atan2(dy, dx);

  if (c.telegraphTimer > 0) {
    c.telegraphTimer -= dt;
    if (c.telegraphTimer <= 0) {
      // Heavy radial ground slam
      state.camera.shake = Math.max(state.camera.shake, 11);
      if (p.invuln <= 0 && dist < 110) {
        p.hp = Math.max(0, p.hp - c.dmg);
        p.invuln = 0.75;
        state.popups.push({ x: p.x, y: p.y - 42, text: `-${c.dmg} SLAM`, color: '#ff5d73', life: 1.0, maxLife: 1.0, scale: 1.25 });
        if (audio) audio.playHurt();
      }
      for (const s of state.structures) {
        if (Math.hypot(s.x - c.x, s.y - c.y) < 115) {
          s.hp -= c.dmg;
          s.flash = 0.25;
        }
      }
      c.attackCooldown = 2.6;
    }
    return;
  }

  if (dist < 115 && c.attackCooldown <= 0) {
    c.telegraphTimer = 0.78;
    c.telegraphMax = 0.78;
    c.telegraphAngle = c.facing;
    if (audio) audio.playTelegraph();
  } else {
    c.x += Math.cos(c.facing) * c.speed * dt;
    c.y += Math.sin(c.facing) * c.speed * dt;
    checkStructureImpact(state, c);
  }
}

export function spawnBiomeThreat(state, kind, x, y) {
  const specs = {
    scarab: { hp: 72, radius: 22, speed: 95, dmg: 16 },
    stalker: { hp: 56, radius: 19, speed: 138, dmg: 14 },
    spitter: { hp: 48, radius: 20, speed: 84, dmg: 13 },
    colossus: { hp: 165, radius: 32, speed: 62, dmg: 26 },
    moth: { hp: 18, radius: 13, speed: 112, dmg: 0 },
  };
  const sp = specs[kind] || specs.stalker;
  const entity = {
    id: state.nextEntityId++,
    kind,
    x,
    y,
    vx: 0,
    vy: 0,
    hp: sp.hp,
    maxHp: sp.hp,
    radius: sp.radius,
    speed: sp.speed,
    dmg: sp.dmg,
    facing: 0,
    animPhase: Math.random() * 6,
    hitFlash: 0,
    trapCooldown: 0,
    attackCooldown: 0.9,
    telegraphTimer: 0,
    telegraphMax: 0.55,
    telegraphAngle: 0,
    lungeTimer: 0,
    recoiling: false,
    scorchedTimer: 0,
  };
  state.creatures.push(entity);
  return entity;
}

function updateNightRaidWave(state, phase, dt) {
  state.spawnTimer -= dt;
  if (state.spawnTimer <= 0) {
    state.spawnTimer = phase === 'night' ? 4.6 : 7.5;
    const maxHostiles = phase === 'night' ? 6 + state.day : 3;
    const hostiles = state.creatures.filter((c) => c.kind !== 'moth').length;
    if (hostiles < maxHostiles) {
      const angle = Math.random() * Math.PI * 2;
      const dist = 420 + Math.random() * 210;
      const sx = state.player.x + Math.cos(angle) * dist;
      const sy = state.player.y + Math.sin(angle) * dist;
      if (Math.hypot(sx, sy) < state.world.radius - 120 && !isInsideBrinePool(sx, sy, state.world.brinePools, 10)) {
        const hasBoss = state.creatures.some((c) => c.kind === 'colossus');
        const kind =
          phase === 'night'
            ? !hasBoss && state.day >= 2 ? 'colossus' : Math.random() < 0.62 ? 'stalker' : 'spitter'
            : Math.random() < 0.55 ? 'scarab' : 'moth';
        spawnBiomeThreat(state, kind, sx, sy);
      }
    }
  }
}

function applyMirrorLanternScorch(state, dt) {
  const p = state.player;
  if (!p.hasLantern || p.lanternFuel <= 0) return;
  for (const c of state.creatures) {
    if (c.kind !== 'stalker' && c.kind !== 'colossus') continue;
    const dx = c.x - p.x;
    const dy = c.y - p.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 310) continue;
    let diff = Math.atan2(dy, dx) - p.aimAngle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    if (Math.abs(diff) < 0.42) {
      if (c.scorchedTimer <= 0) state.stats.scorched = (state.stats.scorched || 0) + 1;
      c.scorchedTimer = 1.6;
      c.hp = Math.max(1, c.hp - 4.5 * dt);
    }
  }
}

function updateSunScarab(state, c, dt, audio) {
  const p = state.player;
  const dx = p.x - c.x;
  const dy = p.y - c.y;
  const dist = Math.hypot(dx, dy);

  if (c.telegraphTimer > 0) {
    c.telegraphTimer -= dt;
    if (c.telegraphTimer <= 0) {
      c.lungeTimer = 0.44;
      c.attackCooldown = 2.4;
    }
    return;
  }

  if (c.lungeTimer > 0) {
    c.lungeTimer -= dt;
    c.x += Math.cos(c.telegraphAngle) * 340 * dt;
    c.y += Math.sin(c.telegraphAngle) * 340 * dt;
    checkMeleeHitPlayer(state, c, audio);
    checkStructureImpact(state, c);
    return;
  }

  c.facing = Math.atan2(dy, dx);
  if (dist < 260 && c.attackCooldown <= 0) {
    c.telegraphTimer = 0.62;
    c.telegraphMax = 0.62;
    c.telegraphAngle = c.facing;
    if (audio) audio.playTelegraph();
  } else if (dist < 480) {
    c.x += Math.cos(c.facing) * c.speed * dt;
    c.y += Math.sin(c.facing) * c.speed * dt;
  }
}

function updatePrismStalker(state, c, dt, audio) {
  const p = state.player;
  const dx = p.x - c.x;
  const dy = p.y - c.y;
  const dist = Math.hypot(dx, dy);

  // Recoil from lit Solar Kiln
  const litKiln = state.structures.find((s) => s.kind === 'kiln' && s.fuel > 10 && Math.hypot(s.x - c.x, s.y - c.y) < 138);
  if (litKiln && c.lungeTimer <= 0) {
    c.recoiling = true;
    const away = Math.atan2(c.y - litKiln.y, c.x - litKiln.x);
    c.x += Math.cos(away) * 115 * dt;
    c.y += Math.sin(away) * 115 * dt;
    c.facing = Math.atan2(dy, dx);
    return;
  }
  c.recoiling = false;

  if (c.telegraphTimer > 0) {
    c.telegraphTimer -= dt;
    if (c.telegraphTimer <= 0) {
      c.lungeTimer = 0.28;
      c.attackCooldown = 1.75;
    }
    return;
  }

  if (c.lungeTimer > 0) {
    c.lungeTimer -= dt;
    c.x += Math.cos(c.telegraphAngle) * 380 * dt;
    c.y += Math.sin(c.telegraphAngle) * 380 * dt;
    checkMeleeHitPlayer(state, c, audio);
    checkStructureImpact(state, c);
    return;
  }

  c.facing = Math.atan2(dy, dx);
  if (dist < 175 && c.attackCooldown <= 0) {
    c.telegraphTimer = 0.46;
    c.telegraphMax = 0.46;
    c.telegraphAngle = c.facing;
    if (audio) audio.playTelegraph();
  } else {
    c.x += Math.cos(c.facing) * c.speed * dt;
    c.y += Math.sin(c.facing) * c.speed * dt;
    checkStructureImpact(state, c);
  }
}

function updateBrineSpitter(state, c, dt, audio) {
  const p = state.player;
  const dx = p.x - c.x;
  const dy = p.y - c.y;
  const dist = Math.hypot(dx, dy);
  c.facing = Math.atan2(dy, dx);

  if (dist > 290) {
    c.x += Math.cos(c.facing) * c.speed * dt;
    c.y += Math.sin(c.facing) * c.speed * dt;
  } else if (dist < 165) {
    c.x -= Math.cos(c.facing) * c.speed * 0.7 * dt;
    c.y -= Math.sin(c.facing) * c.speed * 0.7 * dt;
  }

  if (dist < 380 && c.attackCooldown <= 0) {
    c.attackCooldown = 2.8;
    state.projectiles.push({
      x: c.x,
      y: c.y - 12,
      startX: c.x,
      startY: c.y - 12,
      targetX: p.x + (Math.random() - 0.5) * 28,
      targetY: p.y + (Math.random() - 0.5) * 28,
      progress: 0,
      duration: 0.92,
      radius: 46,
      dmg: c.dmg,
    });
    if (audio) audio.playTelegraph();
  }
}

function updateGiltMoth(state, c, dt) {
  const kiln = state.structures.find((s) => s.kind === 'kiln' && s.fuel > 0);
  const cx = kiln ? kiln.x : 0;
  const cy = kiln ? kiln.y : 0;
  const orbitAngle = c.animPhase * 0.35 + c.id;
  const tx = cx + Math.cos(orbitAngle) * 105;
  const ty = cy + Math.sin(orbitAngle) * 80;
  const dir = Math.atan2(ty - c.y, tx - c.x);
  c.facing = dir;
  c.x += Math.cos(dir) * c.speed * dt;
  c.y += Math.sin(dir) * c.speed * dt;
}

function resolveCaltropsTrapHits(state, c, audio) {
  if (c.kind === 'moth' || c.trapCooldown > 0) return;
  for (const s of state.structures) {
    if (s.kind !== 'caltrops') continue;
    if (Math.hypot(c.x - s.x, c.y - s.y) < s.radius + c.radius * 0.8) {
      c.hp -= 22;
      c.hitFlash = 0.2;
      c.trapCooldown = 0.85;
      c.lungeTimer = 0;
      s.hp -= 18;
      s.flash = 0.2;
      state.camera.shake = Math.max(state.camera.shake, 5);
      state.popups.push({
        x: c.x,
        y: c.y - 26,
        text: '-22 CALTROPS',
        color: '#80f5ff',
        life: 1.05,
        maxLife: 1.05,
        scale: 1.15,
      });
      for (let i = 0; i < 8; i++) {
        const a = Math.random() * Math.PI * 2;
        state.particles.push({
          x: c.x,
          y: c.y,
          vx: Math.cos(a) * 115,
          vy: Math.sin(a) * 115,
          life: 0.35,
          maxLife: 0.35,
          size: 3.5,
          color: '#7ef4ff',
          gravity: 110,
        });
      }
      if (audio) audio.playHit();
      break;
    }
  }
}

function updateAcidProjectiles(state, dt, audio) {
  for (let i = state.projectiles.length - 1; i >= 0; i--) {
    const pr = state.projectiles[i];
    pr.progress += dt / pr.duration;
    pr.x = pr.startX + (pr.targetX - pr.startX) * pr.progress;
    pr.y = pr.startY + (pr.targetY - pr.startY) * pr.progress;

    if (pr.progress >= 1) {
      // Impact burst
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2;
        state.particles.push({
          x: pr.targetX,
          y: pr.targetY,
          vx: Math.cos(a) * 95,
          vy: Math.sin(a) * 95,
          life: 0.42,
          maxLife: 0.42,
          size: 4,
          color: '#c77dff',
          gravity: 50,
        });
      }
      const p = state.player;
      if (p.invuln <= 0 && Math.hypot(p.x - pr.targetX, p.y - pr.targetY) < pr.radius) {
        p.hp = Math.max(0, p.hp - pr.dmg);
        p.invuln = 0.65;
        state.camera.shake = Math.max(state.camera.shake, 8);
        state.popups.push({
          x: p.x,
          y: p.y - 34,
          text: `-${pr.dmg}`,
          color: '#ff5d73',
          life: 0.9,
          maxLife: 0.9,
          scale: 1.2,
        });
        if (audio) audio.playHurt();
      }
      for (const s of state.structures) {
        if (Math.hypot(s.x - pr.targetX, s.y - pr.targetY) < pr.radius + s.radius * 0.6) {
          s.hp -= pr.dmg;
          s.flash = 0.2;
        }
      }
      state.projectiles.splice(i, 1);
    }
  }
}

function checkMeleeHitPlayer(state, c, audio) {
  const p = state.player;
  if (p.invuln > 0) return;
  if (Math.hypot(p.x - c.x, p.y - c.y) < p.radius + c.radius + 4) {
    p.hp = Math.max(0, p.hp - c.dmg);
    p.invuln = 0.72;
    state.camera.shake = Math.max(state.camera.shake, 9);
    state.popups.push({
      x: p.x,
      y: p.y - 34,
      text: `-${c.dmg}`,
      color: '#ff5d73',
      life: 0.95,
      maxLife: 0.95,
      scale: 1.25,
    });
    if (audio) audio.playHurt();
  }
}

function checkStructureImpact(state, c) {
  for (const s of state.structures) {
    if (s.kind === 'caltrops' || s.kind === 'canopy') continue;
    const dx = c.x - s.x;
    const dy = c.y - s.y;
    const dist = Math.hypot(dx, dy);
    const minDist = s.radius + c.radius;
    if (dist < minDist && dist > 0.01) {
      c.x = s.x + (dx / dist) * minDist;
      c.y = s.y + (dy / dist) * minDist;
      if (c.lungeTimer > 0) {
        s.hp -= c.dmg;
        s.flash = 0.2;
        c.lungeTimer = 0;
      }
    }
  }
}

function handleCreatureDeath(state, c) {
  state.stats.slain += 1;
  const dropItem = c.kind === 'scarab' ? 'sulfur' : c.kind === 'moth' ? 'figs' : 'saltglass';
  const amount = c.kind === 'scarab' ? 2 : 1;
  state.inventory[dropItem] = (state.inventory[dropItem] || 0) + amount;
  state.popups.push({
    x: c.x,
    y: c.y - 26,
    text: `+${amount} ${dropItem.toUpperCase()}`,
    color: '#ffe082',
    life: 1.2,
    maxLife: 1.2,
    scale: 1.05,
  });
}

export function updateDayNightAndWeather(state, dt) {
  const cycleSeconds = state.config.dayLengthSeconds;
  state.timeOfDay += dt / cycleSeconds;
  if (state.timeOfDay >= 1) {
    state.timeOfDay -= 1;
    state.day += 1;
    state.weatherTimer = 0;
  }

  state.weatherTimer -= dt;
  if (state.weatherTimer <= 0) {
    const phase = getDayPhase(state.timeOfDay);
    if (phase === 'night') {
      state.weather = state.day >= 3 ? 'brine_storm' : 'salt_fog';
    } else if (phase === 'dusk') {
      state.weather = 'dust_squall';
    } else {
      state.weather = state.day >= 2 && state.timeOfDay > 0.36 ? 'dust_squall' : 'clear';
    }
    state.weatherTimer = 28;
  }

  const targetIntensity =
    state.weather === 'brine_storm' ? 1.0 :
    state.weather === 'dust_squall' ? 0.85 :
    state.weather === 'salt_fog' ? 0.72 : 0.12;
  state.weatherIntensity += (targetIntensity - state.weatherIntensity) * Math.min(1, dt * 1.8);

  updateWeatherParticles(state, dt);
}

export function getAmbientLightProfile(state) {
  const t = state.timeOfDay;
  // 0.00-0.46 Day, 0.46-0.62 Dusk, 0.62-0.92 Night, 0.92-1.00 Dawn
  let darkness = 0;
  let warmWash = 0;
  let sunAngle = -0.6 + t * Math.PI * 1.3;
  let phase = 'DAY';
  let skyTint = [11, 21, 40];

  if (t < 0.46) {
    phase = t < 0.18 ? 'MORNING' : 'NOON';
    darkness = 0.02;
    warmWash = 0.08;
  } else if (t < 0.62) {
    phase = 'DUSK';
    const u = (t - 0.46) / 0.16;
    darkness = 0.06 + u * 0.44;
    warmWash = 0.24 * (1 - Math.abs(u - 0.45) * 1.2);
    skyTint = [36, 26, 56];
  } else if (t < 0.92) {
    phase = 'NIGHT';
    const u = (t - 0.62) / 0.30;
    const edge = Math.min(u * 4, (1 - u) * 4, 1);
    darkness = 0.56 + edge * 0.24;
    warmWash = 0;
    skyTint = [10, 20, 42];
  } else {
    phase = 'DAWN';
    const u = (t - 0.92) / 0.08;
    darkness = 0.56 * (1 - u) + 0.04;
    warmWash = 0.16 * u;
    skyTint = [32, 30, 58];
  }

  if (state.weather === 'brine_storm') {
    darkness = Math.min(0.86, darkness + 0.1);
    skyTint = [12, 28, 48];
  }

  return { darkness, warmWash, sunAngle, phase, skyTint };
}

export function getBrineSurgeFactor(state) {
  const phase = getDayPhase(state.timeOfDay);
  if (state.weather === 'brine_storm') return { scale: 1.14, label: 'STORM SURGE' };
  if (phase === 'night') return { scale: 1.09, label: 'HIGH SURGE' };
  if (phase === 'dusk') return { scale: 1.04, label: 'RISING TIDE' };
  return { scale: 1.0, label: 'LOW TIDE' };
}

export function getDayPhase(timeOfDay) {
  if (timeOfDay < 0.46) return 'day';
  if (timeOfDay < 0.62) return 'dusk';
  if (timeOfDay < 0.92) return 'night';
  return 'dawn';
}

function updateWeatherParticles(state, dt) {
  const targetCount =
    state.weather === 'brine_storm' ? 95 :
    state.weather === 'dust_squall' ? 75 :
    state.weather === 'salt_fog' ? 42 : 16;

  while (state.weatherParticles.length < targetCount) {
    state.weatherParticles.push({
      x: Math.random() * 1440 - 80,
      y: Math.random() * 900 - 50,
      vx: -180 - Math.random() * 180,
      vy: 60 + Math.random() * 120,
      size: 1.5 + Math.random() * 3.5,
      alpha: 0.2 + Math.random() * 0.55,
      phase: Math.random() * Math.PI * 2,
    });
  }
  if (state.weatherParticles.length > targetCount) {
    state.weatherParticles.length = targetCount;
  }

  for (const p of state.weatherParticles) {
    p.phase += dt * 1.6;
    if (state.weather === 'brine_storm') {
      p.x += (-340 - p.size * 35) * dt;
      p.y += (260 + p.size * 30) * dt;
    } else if (state.weather === 'dust_squall') {
      p.x += (-280 - p.size * 22) * dt;
      p.y += (42 + Math.sin(p.phase) * 24) * dt;
    } else if (state.weather === 'salt_fog') {
      p.x += (-32 - p.size * 4) * dt;
      p.y += Math.sin(p.phase) * 14 * dt;
    } else {
      p.x += (-24 + Math.cos(p.phase) * 10) * dt;
      p.y += (12 + Math.sin(p.phase) * 8) * dt;
    }

    if (p.x < -120) p.x += 1560;
    if (p.x > 1460) p.x -= 1560;
    if (p.y < -100) p.y += 1000;
    if (p.y > 920) p.y -= 1000;
  }
}

let lightCanvas = null;
let lightCtx = null;

export function renderVolumetricNightLighting(ctx, state, width, height, camX, camY) {
  const profile = getAmbientLightProfile(state);

  if (profile.phase === 'NOON' || profile.phase === 'MORNING') {
    const sunGrad = ctx.createLinearGradient(0, 0, width * 0.75, height * 0.75);
    sunGrad.addColorStop(0, 'rgba(255, 236, 186, 0.14)');
    sunGrad.addColorStop(0.6, 'rgba(255, 224, 158, 0.04)');
    sunGrad.addColorStop(1, 'rgba(30, 74, 96, 0.06)');
    ctx.fillStyle = sunGrad;
    ctx.fillRect(0, 0, width, height);
  } else if (profile.warmWash > 0.01) {
    const grad = ctx.createLinearGradient(0, 0, width, height);
    grad.addColorStop(0, `rgba(255, 138, 56, ${(profile.warmWash * 1.15).toFixed(3)})`);
    grad.addColorStop(0.55, `rgba(176, 68, 72, ${(profile.warmWash * 0.55).toFixed(3)})`);
    grad.addColorStop(1, `rgba(46, 26, 74, ${(profile.warmWash * 0.95).toFixed(3)})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  }

  const toScreenX = (wx) => wx - camX + width / 2;
  const toScreenY = (wy) => wy - camY + height / 2;

  if (profile.darkness > 0.04) {
    if (!lightCanvas || lightCanvas.width !== width || lightCanvas.height !== height) {
      lightCanvas = document.createElement('canvas');
      lightCanvas.width = width;
      lightCanvas.height = height;
      lightCtx = lightCanvas.getContext('2d');
    }

    const lctx = lightCtx;
    lctx.globalCompositeOperation = 'source-over';
    lctx.clearRect(0, 0, width, height);
    const isNight = profile.phase === 'NIGHT';
    const [r, g, b] = isNight ? [8, 19, 44] : profile.skyTint;
    lctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${Math.min(0.86, profile.darkness + (isNight ? 0.06 : 0)).toFixed(3)})`;
    lctx.fillRect(0, 0, width, height);

    lctx.globalCompositeOperation = 'destination-out';
    const flicker = Math.sin(state.clock * 11) * 7 + Math.cos(state.clock * 17) * 4;

    const px = toScreenX(state.player.x);
    const py = toScreenY(state.player.y - 12);
    punchRadialLight(lctx, px, py, state.player.hasLantern ? 172 : 118, 0.96);

    if (state.player.hasLantern && state.player.lanternFuel > 0) {
      punchFeatheredLanternBeam(lctx, px, py, state.player.aimAngle, 345);
    }

    for (const s of state.structures) {
      if ((s.kind === 'kiln' || s.kind === 'brazier' || s.kind === 'beacon' || s.kind === 'turret') && (s.fuel > 0 || s.kind === 'beacon' || s.kind === 'turret')) {
        const sx = toScreenX(s.x);
        const sy = toScreenY(s.y - 10);
        const baseRad = s.kind === 'kiln' ? 195 + (s.fuel / 100) * 125 : s.kind === 'beacon' ? 255 : s.kind === 'turret' ? 135 : 152;
        punchRadialLight(lctx, sx, sy, baseRad + flicker, 1.0);
      }
    }

    for (const pool of state.world.brinePools) {
      if (pool.kind === 'turquoise') {
        punchRadialLight(lctx, toScreenX(pool.x), toScreenY(pool.y), Math.max(pool.rx, pool.ry) * 0.95, 0.36);
      }
    }
    for (const c of state.creatures) {
      const rad = c.kind === 'colossus' ? 105 : c.kind === 'spitter' ? 78 : 56;
      punchRadialLight(lctx, toScreenX(c.x), toScreenY(c.y - 8), rad, 0.68);
    }
    for (const pr of state.projectiles) {
      punchRadialLight(lctx, toScreenX(pr.targetX), toScreenY(pr.targetY), pr.radius + 28, 0.58);
    }

    ctx.drawImage(lightCanvas, 0, 0);
  }

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const flicker = Math.sin(state.clock * 11) * 6;

  for (const s of state.structures) {
    const sx = toScreenX(s.x);
    const sy = toScreenY(s.y - 10);
    if ((s.kind === 'kiln' || s.kind === 'brazier') && s.fuel > 0) {
      const rad = (s.kind === 'kiln' ? 185 + (s.fuel / 100) * 95 : 135) + flicker;
      const g1 = ctx.createRadialGradient(sx, sy, 8, sx, sy, rad);
      g1.addColorStop(0, 'rgba(255, 224, 138, 0.44)');
      g1.addColorStop(0.45, 'rgba(248, 128, 38, 0.22)');
      g1.addColorStop(1, 'rgba(248, 110, 30, 0)');
      ctx.fillStyle = g1;
      ctx.beginPath();
      ctx.arc(sx, sy, rad, 0, Math.PI * 2);
      ctx.fill();
    } else if (s.kind === 'beacon') {
      const beamGrad = ctx.createLinearGradient(sx, sy - 58, sx, 0);
      beamGrad.addColorStop(0, 'rgba(255, 240, 156, 0.52)');
      beamGrad.addColorStop(0.45, 'rgba(130, 244, 255, 0.24)');
      beamGrad.addColorStop(1, 'rgba(130, 244, 255, 0)');
      ctx.fillStyle = beamGrad;
      ctx.beginPath();
      ctx.moveTo(sx - 12, sy - 56);
      ctx.lineTo(sx - 56, 0);
      ctx.lineTo(sx + 56, 0);
      ctx.lineTo(sx + 12, sy - 56);
      ctx.closePath();
      ctx.fill();

      const halo = ctx.createRadialGradient(sx, sy - 52, 6, sx, sy - 52, 135);
      halo.addColorStop(0, 'rgba(255, 245, 180, 0.58)');
      halo.addColorStop(0.5, 'rgba(126, 244, 255, 0.20)');
      halo.addColorStop(1, 'rgba(126, 244, 255, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(sx, sy - 52, 135, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  if (state.player.hasLantern && state.player.lanternFuel > 0 && profile.darkness > 0.15) {
    const px = toScreenX(state.player.x);
    const py = toScreenY(state.player.y - 12);
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(state.player.aimAngle);
    for (const [spread, alpha] of [[0.52, 0.08], [0.38, 0.15], [0.22, 0.22]]) {
      const cone = ctx.createRadialGradient(14, 0, 6, 155, 0, 315);
      cone.addColorStop(0, `rgba(255, 236, 168, ${alpha})`);
      cone.addColorStop(0.65, `rgba(255, 182, 76, ${(alpha * 0.45).toFixed(3)})`);
      cone.addColorStop(1, 'rgba(255, 160, 60, 0)');
      ctx.fillStyle = cone;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, 330, -spread, spread);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  if (profile.darkness > 0.35) {
    for (const pool of state.world.brinePools) {
      if (pool.kind !== 'turquoise') continue;
      const sx = toScreenX(pool.x);
      const sy = toScreenY(pool.y);
      const rad = Math.max(pool.rx, pool.ry);
      const g = ctx.createRadialGradient(sx, sy, rad * 0.15, sx, sy, rad);
      g.addColorStop(0, 'rgba(64, 235, 245, 0.16)');
      g.addColorStop(1, 'rgba(64, 235, 245, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(sx, sy, rad, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

export function renderWeatherAtmosphere(ctx, state, width, height) {
  ctx.save();
  if (state.weather === 'dust_squall') {
    for (let i = 0; i < 12; i++) {
      const yBase = ((i * 84 + state.clock * 22) % (height + 180)) - 90;
      const grad = ctx.createLinearGradient(0, yBase, width, yBase - 140);
      grad.addColorStop(0, 'rgba(244, 194, 126, 0)');
      grad.addColorStop(0.35, 'rgba(244, 194, 126, 0.16)');
      grad.addColorStop(0.7, 'rgba(218, 138, 72, 0.11)');
      grad.addColorStop(1, 'rgba(218, 138, 72, 0)');
      ctx.strokeStyle = grad;
      ctx.lineWidth = 14 + (i % 3) * 10;
      ctx.beginPath();
      ctx.moveTo(-40, yBase + 60);
      ctx.quadraticCurveTo(width * 0.5, yBase - 30 + Math.sin(state.clock + i) * 24, width + 40, yBase - 95);
      ctx.stroke();
    }
  }

  for (const p of state.weatherParticles) {
    const sx = (p.x / 1440) * width;
    const sy = (p.y / 900) * height;
    if (state.weather === 'brine_storm') {
      ctx.strokeStyle = `rgba(195, 242, 255, ${(p.alpha * 0.85).toFixed(3)})`;
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx - 24, sy + 18);
      ctx.stroke();
    } else if (state.weather === 'dust_squall') {
      ctx.strokeStyle = `rgba(255, 218, 152, ${(p.alpha * 0.82).toFixed(3)})`;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx - 68, sy + 16);
      ctx.stroke();
    } else if (state.weather === 'salt_fog') {
      ctx.fillStyle = `rgba(168, 226, 245, ${(p.alpha * 0.14).toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(sx, sy, 66 + p.size * 16, 20 + p.size * 5, -0.1, 0, Math.PI * 2);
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

function punchFeatheredLanternBeam(lctx, px, py, angle, beamLen) {
  lctx.save();
  lctx.translate(px, py);
  lctx.rotate(angle);
  for (const [spread, alpha] of [[0.54, 0.35], [0.40, 0.65], [0.26, 0.96]]) {
    const beamGrad = lctx.createRadialGradient(20, 0, 12, beamLen * 0.5, 0, beamLen * 0.72);
    beamGrad.addColorStop(0, `rgba(0,0,0,${alpha})`);
    beamGrad.addColorStop(0.68, `rgba(0,0,0,${(alpha * 0.65).toFixed(3)})`);
    beamGrad.addColorStop(1, 'rgba(0,0,0,0)');
    lctx.fillStyle = beamGrad;
    lctx.beginPath();
    lctx.moveTo(0, 0);
    lctx.arc(0, 0, beamLen, -spread, spread);
    lctx.closePath();
    lctx.fill();
  }
  lctx.restore();
}

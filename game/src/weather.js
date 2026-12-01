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

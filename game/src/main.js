import { generateSaltFlatWorld, updateWorldNodes, harvestResourceNode } from './world.js';
import { updateDayNightAndWeather } from './weather.js';
import { updatePlayerAndVitals, triggerSpearOrGather, triggerDodgeRoll, consumeProvision, findNearestHarvestNode } from './player.js';
import { updateCreaturesAndCombat, spawnBiomeThreat } from './creatures.js';
import { craftOrPlaceRecipe, stokeKilnOrCookBroth, updateStructures, getRecipeList } from './crafting.js';
import { renderSaltglassWorld } from './render.js';
import { renderDiegeticBrassHud } from './hud.js';
import { createSaltglassAudio } from './audio.js';

export function startSaltglassLoop() {
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const audio = createSaltglassAudio();
  const state = createInitialState();

  const input = {
    keys: new Set(),
    mouseX: 640,
    mouseY: 400,
    worldMouseX: 120,
    worldMouseY: 0,
  };

  function resizeCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(window.innerWidth * dpr);
    canvas.height = Math.floor(window.innerHeight * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resizeCanvas();
  window.addEventListener('resize', resizeCanvas);

  bindInputHandlers(canvas, state, input, audio);

  // Optional deterministic scene setup via URL query (?scene=1|2|3|4) for reproducible play-test snapshots
  const params = new URLSearchParams(window.location.search);
  const sceneId = Number(params.get('scene') || 0);
  if (sceneId >= 1 && sceneId <= 4) {
    configurePlaytestScene(state, input, sceneId);
    state.frozen = true;
  }

  let lastTs = performance.now();
  function frame(now) {
    const rawDt = Math.min(0.05, (now - lastTs) / 1000);
    lastTs = now;

    const w = window.innerWidth;
    const h = window.innerHeight;

    if (!state.frozen && !state.gameOver) {
      if (state.hitstop > 0) {
        state.hitstop = Math.max(0, state.hitstop - rawDt);
      } else {
        stepSimulation(state, input, rawDt, audio, w, h);
      }
    }

    renderSaltglassWorld(ctx, state, w, h);
    renderDiegeticBrassHud(ctx, state, w, h);

    if (sceneId >= 1 && sceneId <= 4) {
      window.__SALTGLASS_READY__ = true;
      return;
    }

    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
}

export function createInitialState() {
  const world = generateSaltFlatWorld(41097);
  return {
    config: { dayLengthSeconds: 110 },
    day: 1,
    timeOfDay: 0.16,
    weather: 'clear',
    weatherTimer: 26,
    weatherIntensity: 0.12,
    weatherParticles: [],
    world,
    nextEntityId: 100,
    player: {
      x: 0,
      y: 24,
      radius: 17,
      speed: 208,
      aimAngle: -0.2,
      walkPhase: 0,
      footprintTimer: 0,
      hp: 100,
      hunger: 88,
      thirst: 86,
      warmth: 92,
      stamina: 100,
      invuln: 0,
      attackCooldown: 0,
      attackSwing: 0,
      swingAngle: 0,
      dodgeTimer: 0,
      dodgeCooldown: 0,
      dodgeAngle: 0,
      hasSpear: false,
      spearDamage: 28,
      hasLantern: false,
      lanternFuel: 0,
    },
    inventory: {
      saltglass: 4,
      sulfur: 3,
      timber: 5,
      figs: 3,
      broth: 1,
    },
    structures: [
      { id: 1, kind: 'kiln', x: -64, y: -18, radius: 26, hp: 140, maxHp: 140, fuel: 84, flash: 0, buildPop: 0 },
    ],
    creatures: [
      {
        id: 2, kind: 'scarab', x: 295, y: -125, vx: 0, vy: 0, hp: 72, maxHp: 72,
        radius: 22, speed: 95, dmg: 16, facing: 2.7, animPhase: 0, hitFlash: 0,
        trapCooldown: 0, attackCooldown: 1.4, telegraphTimer: 0, telegraphMax: 0.62,
        telegraphAngle: 2.7, lungeTimer: 0, recoiling: false,
      },
      {
        id: 3, kind: 'moth', x: -110, y: -86, vx: 0, vy: 0, hp: 18, maxHp: 18,
        radius: 13, speed: 112, dmg: 0, facing: 0.5, animPhase: 1.2, hitFlash: 0,
        trapCooldown: 0, attackCooldown: 1, telegraphTimer: 0, telegraphMax: 0.5,
        telegraphAngle: 0, lungeTimer: 0, recoiling: false,
      },
    ],
    projectiles: [],
    particles: [],
    popups: [],
    footprints: [],
    camera: { x: 0, y: 12, shake: 0 },
    hitstop: 0,
    spawnTimer: 5.5,
    showCraftStrip: true,
    buildGhostIndex: -1,
    stats: { gathered: 0, built: 1, crafted: 0, slain: 0 },
    gameOver: false,
    frozen: false,
    clock: 0,
  };
}

function stepSimulation(state, input, dt, audio, w, h) {
  state.clock += dt;
  input.worldMouseX = state.camera.x + (input.mouseX - w / 2);
  input.worldMouseY = state.camera.y + (input.mouseY - h / 2);

  updateDayNightAndWeather(state, dt);
  updatePlayerAndVitals(state, input, dt, audio);
  updateWorldNodes(state, dt);
  updateStructures(state, dt);
  updateCreaturesAndCombat(state, dt, audio);

  // Aim-lead camera follow
  const leadX = Math.cos(state.player.aimAngle) * 44;
  const leadY = Math.sin(state.player.aimAngle) * 32;
  const targetCamX = state.player.x + leadX;
  const targetCamY = state.player.y + leadY;
  state.camera.x += (targetCamX - state.camera.x) * Math.min(1, dt * 6.5);
  state.camera.y += (targetCamY - state.camera.y) * Math.min(1, dt * 6.5);
  if (state.camera.shake > 0) state.camera.shake = Math.max(0, state.camera.shake - dt * 26);

  // Update particles, popups, footprints
  for (let i = state.particles.length - 1; i >= 0; i--) {
    const pt = state.particles[i];
    pt.life -= dt;
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vy += (pt.gravity || 0) * dt;
    if (pt.life <= 0) state.particles.splice(i, 1);
  }
  for (let i = state.popups.length - 1; i >= 0; i--) {
    const pop = state.popups[i];
    pop.life -= dt;
    pop.y -= 28 * dt;
    if (pop.life <= 0) state.popups.splice(i, 1);
  }
  for (let i = state.footprints.length - 1; i >= 0; i--) {
    state.footprints[i].life -= dt;
    if (state.footprints[i].life <= 0) state.footprints.splice(i, 1);
  }
}

function bindInputHandlers(canvas, state, input, audio) {
  window.addEventListener('keydown', (e) => {
    audio.unlock();
    input.keys.add(e.code);
    if (state.gameOver && e.code === 'KeyR') {
      Object.assign(state, createInitialState());
      return;
    }
    if (e.code === 'Space') {
      e.preventDefault();
      triggerDodgeRoll(state, input);
    } else if (e.code === 'KeyE') {
      const node = findNearestHarvestNode(state, 96);
      if (node) harvestResourceNode(state, node, audio);
    } else if (e.code === 'KeyQ') {
      consumeProvision(state, audio);
    } else if (e.code === 'KeyF') {
      stokeKilnOrCookBroth(state, 'stoke', audio);
    } else if (e.code === 'KeyR') {
      stokeKilnOrCookBroth(state, 'cook', audio);
    } else if (e.code === 'KeyC') {
      state.showCraftStrip = !state.showCraftStrip;
    } else if (e.code === 'Escape') {
      state.buildGhostIndex = -1;
    } else if (e.code >= 'Digit1' && e.code <= 'Digit9') {
      const idx = Number(e.code.slice(5)) - 1;
      const recipe = getRecipeList()[idx];
      if (recipe && recipe.type === 'structure') {
        state.buildGhostIndex = state.buildGhostIndex === idx ? -1 : idx;
      } else {
        craftOrPlaceRecipe(state, idx, input.worldMouseX, input.worldMouseY, audio);
      }
    }
  });

  window.addEventListener('keyup', (e) => {
    input.keys.delete(e.code);
  });

  canvas.addEventListener('mousemove', (e) => {
    input.mouseX = e.clientX;
    input.mouseY = e.clientY;
  });

  canvas.addEventListener('mousedown', (e) => {
    audio.unlock();
    if (state.gameOver) {
      Object.assign(state, createInitialState());
      return;
    }
    if (e.button === 2) {
      state.buildGhostIndex = -1;
      return;
    }
    if (state.buildGhostIndex >= 0) {
      craftOrPlaceRecipe(state, state.buildGhostIndex, input.worldMouseX, input.worldMouseY, audio);
      return;
    }
    triggerSpearOrGather(state, audio);
  });

  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
}

function configurePlaytestScene(state, input, sceneId) {
  state.clock = 18.4;
  if (sceneId === 1) {
    // COVER: DAY 2 · NIGHT · SALT FOG — peak combat + camp + lantern + telegraphs
    state.day = 2;
    state.timeOfDay = 0.76;
    state.weather = 'salt_fog';
    state.weatherIntensity = 0.8;
    state.player.x = 18;
    state.player.y = 14;
    state.player.hp = 78;
    state.player.hunger = 64;
    state.player.thirst = 71;
    state.player.warmth = 72;
    state.player.stamina = 74;
    state.player.hasSpear = true;
    state.player.hasLantern = true;
    state.player.lanternFuel = 78;
    state.player.aimAngle = -0.18;
    state.player.attackSwing = 0.16;
    state.player.swingAngle = -0.18;
    state.inventory = { saltglass: 8, sulfur: 5, timber: 7, figs: 4, broth: 2 };
    state.structures = [
      { id: 1, kind: 'kiln', x: -92, y: -22, radius: 26, hp: 140, maxHp: 140, fuel: 86, flash: 0, buildPop: 0 },
      { id: 2, kind: 'canopy', x: -178, y: -92, radius: 32, hp: 120, maxHp: 120, fuel: 0, flash: 0, buildPop: 0 },
      { id: 3, kind: 'condenser', x: -176, y: 58, radius: 25, hp: 110, maxHp: 110, fuel: 0, waterStored: 3, flash: 0, buildPop: 0 },
      { id: 4, kind: 'wall', x: -24, y: -116, radius: 24, hp: 145, maxHp: 160, fuel: 0, flash: 0, buildPop: 0 },
      { id: 5, kind: 'wall', x: 34, y: -112, radius: 24, hp: 160, maxHp: 160, fuel: 0, flash: 0, buildPop: 0 },
      { id: 6, kind: 'brazier', x: 112, y: -124, radius: 18, hp: 100, maxHp: 100, fuel: 74, flash: 0, buildPop: 0 },
      { id: 7, kind: 'caltrops', x: 84, y: 112, radius: 22, hp: 68, maxHp: 85, fuel: 0, flash: 0.15, buildPop: 0 },
      { id: 8, kind: 'wall', x: -118, y: 118, radius: 24, hp: 160, maxHp: 160, fuel: 0, flash: 0, buildPop: 0 },
    ];
    state.creatures = [];
    const s1 = spawnBiomeThreat(state, 'stalker', 132, -16);
    s1.hp = 28;
    s1.hitFlash = 0;
    s1.telegraphTimer = 0.34;
    s1.telegraphMax = 0.46;
    s1.telegraphAngle = Math.PI - 0.16;
    s1.facing = Math.PI - 0.16;

    const s2 = spawnBiomeThreat(state, 'stalker', 98, 126);
    s2.hp = 34;
    s2.hitFlash = 0;
    s2.trapCooldown = 0.8;
    s2.facing = -2.2;

    const sp = spawnBiomeThreat(state, 'spitter', 298, -118);
    sp.facing = 2.6;

    const offscreenThreat = spawnBiomeThreat(state, 'stalker', -740, 210);
    offscreenThreat.facing = -0.2;

    state.projectiles.push({
      x: 218, y: -62, startX: 298, startY: -118, targetX: 158, targetY: 54,
      progress: 0.62, duration: 0.92, radius: 48, dmg: 13,
    });
    state.popups.push(
      { x: 138, y: -56, text: '-28', color: '#ffdf6b', life: 0.85, maxLife: 0.95, scale: 1.45 },
      { x: 102, y: 88, text: '-22 CALTROPS', color: '#80f5ff', life: 0.9, maxLife: 1.05, scale: 1.15 }
    );
    for (let i = 0; i < 16; i++) {
      const a = -0.7 + i * 0.14;
      state.particles.push({
        x: 112 + Math.cos(a) * (10 + (i % 4) * 9),
        y: -16 + Math.sin(a) * (10 + (i % 3) * 8),
        vx: 0, vy: 0, life: 0.3, maxLife: 0.4, size: 4,
        color: i % 2 === 0 ? '#7ef4ff' : '#ffe082', gravity: 0,
      });
    }
    state.camera.x = 46;
    state.camera.y = -4;
    state.showCraftStrip = true;
  } else if (sceneId === 2) {
    // DAY 1 · SUNLIT NOON · CLEAR — vibrant ivory/turquoise gathering + Sun-Scarab charge telegraph
    state.day = 1;
    state.timeOfDay = 0.28;
    state.weather = 'clear';
    state.weatherIntensity = 0.15;
    state.player.x = 112;
    state.player.y = -46;
    state.player.hp = 94;
    state.player.hunger = 82;
    state.player.thirst = 79;
    state.player.warmth = 95;
    state.player.hasSpear = true;
    state.player.aimAngle = -0.22;
    state.player.attackSwing = 0.15;
    state.player.swingAngle = -0.22;
    state.inventory = { saltglass: 6, sulfur: 4, timber: 7, figs: 5, broth: 1 };
    state.structures = [
      { id: 1, kind: 'kiln', x: -72, y: -12, radius: 26, hp: 140, maxHp: 140, fuel: 74, flash: 0, buildPop: 0 },
      { id: 2, kind: 'canopy', x: -168, y: -74, radius: 32, hp: 120, maxHp: 120, fuel: 0, flash: 0, buildPop: 0 },
      { id: 3, kind: 'condenser', x: -158, y: 42, radius: 25, hp: 110, maxHp: 110, fuel: 0, waterStored: 2, flash: 0, buildPop: 0 },
    ];
    state.creatures = [];
    const sc = spawnBiomeThreat(state, 'scarab', 298, 92);
    sc.telegraphTimer = 0.44;
    sc.telegraphMax = 0.62;
    sc.telegraphAngle = Math.atan2(-46 - 92, 112 - 298);
    sc.facing = sc.telegraphAngle;
    spawnBiomeThreat(state, 'moth', -38, -118);
    state.popups.push(
      { x: 168, y: -96, text: '+2 SALTGLASS', color: '#7ef4ff', life: 1.1, maxLife: 1.35, scale: 1.3 }
    );
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      state.particles.push({
        x: 164 + Math.cos(a) * 18, y: -68 + Math.sin(a) * 14,
        vx: 0, vy: 0, life: 0.4, maxLife: 0.6, size: 4.5, color: '#7ef4ff', gravity: 0,
      });
    }
    state.camera.x = 68;
    state.camera.y = -24;
    state.showCraftStrip = true;
  } else if (sceneId === 3) {
    // DAY 2 · DUSK · DUST SQUALL — building Prism Wall ghost + Sulfur/Broth tradeoff + approaching threat
    state.day = 2;
    state.timeOfDay = 0.54;
    state.weather = 'dust_squall';
    state.weatherIntensity = 0.9;
    state.player.x = -12;
    state.player.y = 32;
    state.player.hp = 84;
    state.player.hunger = 58;
    state.player.thirst = 62;
    state.player.warmth = 66;
    state.player.hasSpear = true;
    state.player.hasLantern = true;
    state.player.lanternFuel = 92;
    state.player.aimAngle = 0.56;
    state.inventory = { saltglass: 7, sulfur: 3, timber: 6, figs: 3, broth: 2 };
    state.structures = [
      { id: 1, kind: 'kiln', x: -102, y: -10, radius: 26, hp: 140, maxHp: 140, fuel: 92, flash: 0, buildPop: 0 },
      { id: 2, kind: 'canopy', x: -206, y: -74, radius: 32, hp: 120, maxHp: 120, fuel: 0, flash: 0, buildPop: 0 },
      { id: 3, kind: 'beacon', x: -24, y: -132, radius: 30, hp: 220, maxHp: 220, fuel: 90, flash: 0, buildPop: 0 },
      { id: 4, kind: 'wall', x: 76, y: -62, radius: 24, hp: 160, maxHp: 160, fuel: 0, flash: 0, buildPop: 0 },
      { id: 5, kind: 'caltrops', x: 168, y: 18, radius: 22, hp: 85, maxHp: 85, fuel: 0, flash: 0, buildPop: 0 },
      { id: 6, kind: 'condenser', x: -182, y: 58, radius: 25, hp: 110, maxHp: 110, fuel: 0, waterStored: 3, flash: 0, buildPop: 0 },
    ];
    state.buildGhostIndex = 1; // Prism Wall blueprint preview
    input.worldMouseX = 76;
    input.worldMouseY = 92;
    state.creatures = [];
    const st = spawnBiomeThreat(state, 'stalker', 274, -22);
    st.facing = Math.PI;
    spawnBiomeThreat(state, 'spitter', 740, 140);
    spawnBiomeThreat(state, 'moth', -92, -88);
    state.popups.push(
      { x: -124, y: 42, text: 'STOKED +35% · -1 SULFUR', color: '#ffd166', life: 1.2, maxLife: 1.5, scale: 1.08 },
      { x: -196, y: -128, text: '+1 SPICED BROTH', color: '#95f9c3', life: 1.1, maxLife: 1.5, scale: 1.02 }
    );
    state.camera.x = 32;
    state.camera.y = -12;
    state.showCraftStrip = true;
  }

  // Seed weather particles across the viewport immediately
  updateDayNightAndWeather(state, 0.016);
  updateDayNightAndWeather(state, 0.016);
}

startSaltglassLoop();

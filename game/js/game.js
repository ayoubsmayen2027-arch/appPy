// Neon Runner 3D - game logic (three.js + TensorFlow.js autopilot)
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const AI = window.RunnerAI;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rand = (a, b) => a + Math.random() * (b - a);
  const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- constants ----------
  const LANE_X = [-2.4, 0, 2.4];
  const STAGES_PER_LEVEL = 3, LEVELS = 5, STAGE_LEN = 400;
  const TOTAL_STAGES = STAGES_PER_LEVEL * LEVELS;
  const GRAVITY = 38, JUMP_V = 14;
  const SPAWN_Z = -110;

  const THEMES = [
    { name: 'Neon City',  sky: 0x0b1020, ground: 0x141b3a, line: 0x5ef2c3, deco: 0x6d28d9, high: 0xff4f8b, low: 0xffd23f },
    { name: 'Candy Land', sky: 0xffc6e0, ground: 0xfff0f7, line: 0xff6fb5, deco: 0x7de2d1, high: 0x8b5cf6, low: 0xff9f1c },
    { name: 'Lava Run',   sky: 0x2a0a05, ground: 0x3b1209, line: 0xff7a1a, deco: 0x7f1d1d, high: 0xfacc15, low: 0x22d3ee },
    { name: 'Ice World',  sky: 0xcfe9ff, ground: 0xeaf6ff, line: 0x38bdf8, deco: 0x93c5fd, high: 0x1d4ed8, low: 0xf472b6 },
    { name: 'Deep Space', sky: 0x02020a, ground: 0x0b0b2b, line: 0xa78bfa, deco: 0x312e81, high: 0x34d399, low: 0xfb7185 },
  ];

  // ---------- renderer / scene ----------
  const canvas = $('scene');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x0b1020, 30, 150);
  const camera = new THREE.PerspectiveCamera(65, 1, 0.1, 400);
  camera.position.set(0, 2, 5);

  scene.add(new THREE.HemisphereLight(0xffffff, 0x445566, 0.85));
  const sun = new THREE.DirectionalLight(0xffffff, 0.9);
  sun.position.set(6, 14, 8);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 10, bottom: -10, near: 1, far: 40 });
  scene.add(sun);

  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);
  resize();

  // ---------- ground ----------
  const groundCanvas = document.createElement('canvas');
  groundCanvas.width = 128; groundCanvas.height = 128;
  const groundTex = new THREE.CanvasTexture(groundCanvas);
  groundTex.wrapS = groundTex.wrapT = THREE.RepeatWrapping;
  groundTex.repeat.set(1, 30);
  const road = new THREE.Mesh(
    new THREE.PlaneGeometry(7.2, 240),
    new THREE.MeshStandardMaterial({ map: groundTex, roughness: 0.8 })
  );
  road.rotation.x = -Math.PI / 2;
  road.position.z = -100;
  road.receiveShadow = true;
  scene.add(road);
  const floorMat = new THREE.MeshStandardMaterial({ color: 0x0b1020, roughness: 1 });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(120, 240), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, -0.03, -100);
  scene.add(floor);

  function paintGround(t) {
    const c = groundCanvas.getContext('2d');
    c.fillStyle = '#' + new THREE.Color(t.ground).getHexString();
    c.fillRect(0, 0, 128, 128);
    c.fillStyle = '#' + new THREE.Color(t.line).getHexString();
    c.fillRect(0, 0, 4, 128);
    c.fillRect(124, 0, 4, 128);
    for (const x of [42, 85]) c.fillRect(x - 1, 0, 3, 56); // dashed lane dividers
    groundTex.needsUpdate = true;
  }

  // ---------- roadside decorations ----------
  const decos = [];
  const decoGeo = new THREE.BoxGeometry(1, 1, 1);
  for (let i = 0; i < 34; i++) {
    const m = new THREE.Mesh(decoGeo, new THREE.MeshStandardMaterial({ color: 0x6d28d9, roughness: 0.7 }));
    m.userData.l = rand(-0.08, 0.1);
    placeDeco(m, rand(-200, 10));
    scene.add(m);
    decos.push(m);
  }
  function placeDeco(m, z) {
    const side = Math.random() < 0.5 ? -1 : 1;
    const w = rand(2, 4), h = rand(3, 14), d = rand(2, 4);
    m.scale.set(w, h, d);
    m.position.set(side * rand(6.5, 16), h / 2, z);
  }

  // ---------- items ----------
  const coinGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.12, 20);
  coinGeo.rotateX(Math.PI / 2);
  const coinMat = new THREE.MeshStandardMaterial({ color: 0xffd23f, emissive: 0x8a6500, emissiveIntensity: 0.8, metalness: 0.7, roughness: 0.3 });
  const highGeo = new THREE.BoxGeometry(1.9, 2.4, 1.2);
  const lowGeo = new THREE.BoxGeometry(2.0, 0.7, 0.8);
  const highMat = new THREE.MeshStandardMaterial({ color: 0xff4f8b, roughness: 0.5 });
  const lowMat = new THREE.MeshStandardMaterial({ color: 0xffd23f, roughness: 0.5 });
  const edgeMat = new THREE.LineBasicMaterial({ color: 0xffffff });
  const highEdges = new THREE.EdgesGeometry(highGeo);
  const lowEdges = new THREE.EdgesGeometry(lowGeo);

  // ---------- game state ----------
  const G = {
    state: 'menu', autopilot: false, avatar: 0,
    lane: 1, x: 0, y: 0, vy: 0,
    dist: 0, speed: 0, coins: 0, coinScore: 0, lives: 3, inv: 0,
    stage: 0, items: [], spawnAcc: 0, lastFree: 1,
    shake: 0, t: 0, lastMove: 0, lastDecide: 0, lastStaySample: 0, themeIdx: -1,
  };
  let avatarGroup = null;
  let particles = [];

  function setAvatar(i) {
    const n = Avatars.LIST.length;
    G.avatar = (i + n) % n;
    if (avatarGroup) scene.remove(avatarGroup);
    avatarGroup = Avatars.build(G.avatar);
    scene.add(avatarGroup);
    const def = Avatars.LIST[G.avatar];
    $('avName').textContent = def.name;
    $('avPerk').textContent = def.perk;
    try { localStorage.setItem('nr_avatar', String(G.avatar)); } catch (e) {}
  }

  function applyTheme(idx) {
    if (idx === G.themeIdx) return;
    G.themeIdx = idx;
    const t = THEMES[idx % THEMES.length];
    scene.background = new THREE.Color(t.sky);
    scene.fog.color.set(t.sky);
    floorMat.color.set(t.ground).multiplyScalar(0.7);
    highMat.color.set(t.high);
    lowMat.color.set(t.low);
    decos.forEach((m) => { m.material.color.set(t.deco).offsetHSL(0, 0, m.userData.l); });
    paintGround(t);
    // light themes need a bit less glare
    sun.intensity = idx === 1 || idx === 3 ? 0.6 : 0.9;
  }

  function addCoin(lane, z, y) {
    const mesh = new THREE.Mesh(coinGeo, coinMat);
    mesh.position.set(LANE_X[lane], y, z);
    scene.add(mesh);
    G.items.push({ type: 'coin', lane, z, prevZ: z, y, hd: 0.1, hw: 0.4, mesh });
  }

  function addObstacle(type, lane, z) {
    // remove coins that would sit inside this obstacle
    G.items = G.items.filter((it) => {
      if (it.type === 'coin' && it.lane === lane && Math.abs(it.z - z) < 2 && it.y < 2) {
        scene.remove(it.mesh);
        return false;
      }
      return true;
    });
    const high = type === 'high';
    const mesh = new THREE.Mesh(high ? highGeo : lowGeo, high ? highMat : lowMat);
    mesh.position.set(LANE_X[lane], high ? 1.2 : 0.35, z);
    mesh.castShadow = true;
    mesh.add(new THREE.LineSegments(high ? highEdges : lowEdges, edgeMat));
    scene.add(mesh);
    G.items.push({ type, lane, z, prevZ: z, hd: high ? 0.6 : 0.4, hw: 0.95, mesh });
    if (!high && Math.random() < 0.5) addCoin(lane, z, 2.3); // reward for jumping
  }

  function spawnRow() {
    const z = SPAWN_Z;
    if (Math.random() < 0.5) {
      let free = G.lastFree + (Math.random() < 0.5 ? 0 : Math.random() < 0.5 ? -1 : 1);
      free = clamp(free, 0, 2);
      for (let l = 0; l < 3; l++) {
        let type = null;
        if (l === free) { if (Math.random() < 0.25) type = 'low'; }
        else type = Math.random() < 0.6 ? 'high' : 'low';
        if (type) addObstacle(type, l, z);
      }
      G.lastFree = free;
    } else {
      const n = 4 + Math.floor(Math.random() * 3);
      for (let i = 0; i < n; i++) addCoin(G.lastFree, z - i * 2.2, 1.1);
    }
  }

  function clearItems() {
    G.items.forEach((it) => scene.remove(it.mesh));
    G.items = [];
    particles.forEach((p) => scene.remove(p.mesh));
    particles = [];
  }

  // ---------- audio ----------
  let actx = null;
  function beep(freq, dur, type, vol) {
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      const o = actx.createOscillator(), g = actx.createGain();
      o.type = type || 'sine'; o.frequency.value = freq; g.gain.value = vol || 0.06;
      o.connect(g); g.connect(actx.destination);
      o.start();
      g.gain.exponentialRampToValueAtTime(0.0001, actx.currentTime + dur);
      o.stop(actx.currentTime + dur);
    } catch (e) { /* audio is optional */ }
  }

  function burst(x, y, z, color) {
    for (let i = 0; i < 8; i++) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.12), new THREE.MeshBasicMaterial({ color }));
      mesh.position.set(x, y, z);
      scene.add(mesh);
      particles.push({ mesh, vx: rand(-4, 4), vy: rand(2, 7), vz: rand(-3, 3), life: 0.5 });
    }
  }

  // ---------- HUD helpers ----------
  const hud = { score: $('hudScore'), coins: $('hudCoins'), dist: $('hudDist'), stage: $('hudStage'), bar: $('hudBar'), lives: $('hudLives') };
  let toastTimer = 0;
  function toast(text) {
    const el = $('toast');
    el.textContent = text;
    el.classList.remove('show');
    void el.offsetWidth;
    el.classList.add('show');
    clearTimeout(toastTimer);
  }
  const score = () => Math.floor(G.dist) + G.coinScore;

  function levelOf(stage) { return Math.floor(stage / STAGES_PER_LEVEL) + 1; }
  function stageInLevel(stage) { return (stage % STAGES_PER_LEVEL) + 1; }

  function refreshHud() {
    hud.score.textContent = String(score());
    hud.coins.textContent = String(G.coins);
    hud.dist.textContent = String(Math.floor(G.dist));
    hud.stage.textContent = 'Level ' + levelOf(G.stage) + ' - Stage ' + stageInLevel(G.stage) + '  (' + THEMES[(levelOf(G.stage) - 1) % THEMES.length].name + ')';
    hud.bar.style.width = ((G.dist % STAGE_LEN) / STAGE_LEN * 100).toFixed(1) + '%';
    hud.lives.innerHTML = '&hearts;'.repeat(Math.max(0, G.lives)) + '<span style="opacity:.25">' + '&hearts;'.repeat(Math.max(0, 3 - G.lives)) + '</span>';
  }

  // ---------- flow ----------
  function showMenu() {
    G.state = 'menu';
    $('menu').classList.remove('hidden');
    $('over').classList.add('hidden');
    $('hud').classList.add('hidden');
    clearItems();
    applyTheme(0);
    loadBoard();
  }

  function startRun(autopilot) {
    clearItems();
    Object.assign(G, {
      state: 'play', autopilot, lane: 1, x: 0, y: 0, vy: 0, dist: 0, speed: 14,
      coins: 0, coinScore: 0, lives: 3, inv: 0, stage: 0, spawnAcc: 0, lastFree: 1,
      shake: 0, t: 0, lastMove: 0, lastDecide: 0, lastStaySample: 0,
    });
    applyTheme(0);
    $('menu').classList.add('hidden');
    $('over').classList.add('hidden');
    $('hud').classList.remove('hidden');
    $('hudAI').classList.toggle('hidden', !autopilot);
    avatarGroup.rotation.set(0, 0, 0);
    avatarGroup.visible = true;
    refreshHud();
    toast('Level 1 - Stage 1');
    beep(520, 0.15, 'square');
  }

  function endRun(win) {
    G.state = 'over';
    $('hud').classList.add('hidden');
    $('over').classList.remove('hidden');
    $('overTitle').textContent = win ? 'You beat all 5 levels!' : 'Game over';
    $('overText').textContent = (G.autopilot ? 'The AI scored ' : 'You scored ') + score() + '  |  ' + G.coins + ' coins  |  ' + Math.floor(G.dist) + ' m';
    const canSave = !G.autopilot;
    $('nameInput').classList.toggle('hidden', !canSave);
    $('saveBtn').classList.toggle('hidden', !canSave);
    $('saveBtn').disabled = false;
    if (canSave) {
      try { $('nameInput').value = localStorage.getItem('nr_name') || ''; } catch (e) {}
    }
    beep(win ? 880 : 140, 0.5, win ? 'triangle' : 'sawtooth', 0.09);
  }

  function onStageChange(newStage) {
    const oldLevel = levelOf(G.stage);
    G.stage = newStage;
    const lvl = levelOf(newStage);
    G.coinScore += 200;
    if (lvl !== oldLevel) {
      applyTheme((lvl - 1) % THEMES.length);
      if (G.lives < 3) G.lives++;
      G.coinScore += 300;
      toast('LEVEL ' + lvl + ' - ' + THEMES[(lvl - 1) % THEMES.length].name);
      beep(660, 0.12, 'triangle'); setTimeout(() => beep(880, 0.2, 'triangle'), 120);
    } else {
      toast('Stage ' + stageInLevel(newStage));
      beep(600, 0.15, 'triangle');
    }
  }

  // ---------- input ----------
  function humanAction(a) {
    if (G.state !== 'play' || G.autopilot) return;
    if (AI) AI.record(sense(), a);
    perform(a);
  }

  function perform(a) {
    const def = Avatars.LIST[G.avatar];
    if (a === 1 && G.lane > 0) { G.lane--; G.lastMove = G.t; }
    else if (a === 2 && G.lane < 2) { G.lane++; G.lastMove = G.t; }
    else if (a === 3 && G.y <= 0.001) { G.vy = JUMP_V * def.jump; beep(440, 0.12, 'square', 0.04); }
  }

  window.addEventListener('keydown', (e) => {
    if (e.target && e.target.tagName === 'INPUT') return;
    const k = e.key;
    if (k === 'p' || k === 'P') { togglePause(); return; }
    if (G.state !== 'play') {
      if ((k === 'Enter') && G.state === 'menu') startRun(false);
      return;
    }
    if (k === 'ArrowLeft' || k === 'a' || k === 'A') humanAction(1);
    else if (k === 'ArrowRight' || k === 'd' || k === 'D') humanAction(2);
    else if (k === 'ArrowUp' || k === 'w' || k === 'W' || k === ' ') { e.preventDefault(); humanAction(3); }
  });

  let touch = null;
  canvas.addEventListener('touchstart', (e) => { const t = e.changedTouches[0]; touch = { x: t.clientX, y: t.clientY }; }, { passive: true });
  canvas.addEventListener('touchend', (e) => {
    if (!touch) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - touch.x, dy = t.clientY - touch.y;
    touch = null;
    if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 30) humanAction(dx < 0 ? 1 : 2);
    else if (dy < -30 || (Math.abs(dx) < 10 && Math.abs(dy) < 10)) humanAction(3);
  }, { passive: true });

  function togglePause() {
    if (G.state === 'play') { G.state = 'pause'; toast('Paused (P)'); }
    else if (G.state === 'pause') { G.state = 'play'; last = performance.now(); }
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden && G.state === 'play') G.state = 'pause'; });

  // ---------- AI sensing ----------
  function sense() {
    const tO = [1, 1, 1], low = [0, 0, 0], tC = [1, 1, 1];
    const dO = [1e9, 1e9, 1e9], dC = [1e9, 1e9, 1e9];
    const spd = Math.max(G.speed, 1);
    for (const it of G.items) {
      if (it.z >= 0) continue;
      const l = it.lane;
      const d = Math.max(0, -it.z - it.hd - 0.4);
      if (it.type === 'coin') {
        if (d < dC[l]) { dC[l] = d; tC[l] = Math.min(1, d / spd / 2); }
      } else if (d < dO[l]) {
        dO[l] = d; tO[l] = Math.min(1, d / spd / 2); low[l] = it.type === 'low' ? 1 : 0;
      }
    }
    const oh = [0, 0, 0]; oh[G.lane] = 1;
    return tO.concat(low, tC, oh);
  }

  // ---------- update ----------
  function update(dt) {
    G.t += dt;
    const def = Avatars.LIST[G.avatar];
    const level = levelOf(G.stage);

    // speed ramps with level and stage
    const targetSpeed = 13 + level * 2.2 + (stageInLevel(G.stage) - 1) * 0.8;
    G.speed += (targetSpeed - G.speed) * Math.min(1, dt * 1.5);
    const step = G.speed * dt;
    G.dist += step;

    // stage progression / victory
    const stageIdx = Math.min(TOTAL_STAGES - 1, Math.floor(G.dist / STAGE_LEN));
    if (stageIdx !== G.stage) onStageChange(stageIdx);
    if (G.dist >= TOTAL_STAGES * STAGE_LEN) { G.coinScore += 2000; endRun(true); return; }

    // AI autopilot
    if (G.autopilot && G.t - G.lastDecide > 0.05) {
      G.lastDecide = G.t;
      const a = AI.decide(sense());
      if (a === 3) perform(3);
      else if ((a === 1 || a === 2) && G.t - G.lastMove > 0.16) perform(a);
    }
    // sample "doing nothing" while a human plays, so the AI also learns to stay put
    if (!G.autopilot && G.t - G.lastStaySample > 0.3) {
      G.lastStaySample = G.t;
      if (AI) AI.record(sense(), 0);
    }

    // player physics
    G.x += (LANE_X[G.lane] - G.x) * Math.min(1, dt * 12 * def.lateral);
    if (G.y > 0 || G.vy > 0) {
      G.vy -= GRAVITY * dt;
      G.y += G.vy * dt;
      if (G.y <= 0) { G.y = 0; G.vy = 0; }
    }
    if (G.inv > 0) G.inv -= dt;

    // spawn
    G.spawnAcc += step;
    const spacing = Math.max(12, 19 - level * 1.2);
    if (G.spawnAcc >= spacing) { G.spawnAcc -= spacing; spawnRow(); }

    // move items + collisions
    for (let i = G.items.length - 1; i >= 0; i--) {
      const it = G.items[i];
      it.prevZ = it.z;
      it.z += step;
      it.mesh.position.z = it.z;
      if (it.type === 'coin') it.mesh.rotation.y += dt * 5;

      const dx = Math.abs(it.mesh.position.x - G.x);
      if (it.type === 'coin') {
        if (Math.abs(it.z) < 1.4 && dx < 0.8 * def.magnet + 0.3 && Math.abs(it.y - (G.y + 1.1)) < 1.4) {
          G.coins++;
          G.coinScore += 10 * def.coinBonus;
          burst(it.mesh.position.x, it.y, it.z, 0xffd23f);
          beep(900 + Math.min(G.coins, 20) * 15, 0.08, 'sine', 0.05);
          scene.remove(it.mesh);
          G.items.splice(i, 1);
          continue;
        }
      } else if (!it.hit && G.inv <= 0) {
        const overlap = Math.abs(it.z) < it.hd + 0.4 || (it.prevZ < 0 && it.z >= 0);
        const top = it.type === 'high' ? 2.4 : 0.7;
        if (overlap && dx < it.hw + 0.35 && G.y < top - 0.05) {
          it.hit = true;
          G.lives--;
          G.inv = 1.6;
          G.shake = reduceMotion ? 0 : 0.5;
          burst(G.x, 1.2, 0, 0xff4f8b);
          beep(120, 0.3, 'sawtooth', 0.09);
          toast(G.lives > 0 ? 'Ouch!' : 'Crash!');
          if (G.lives <= 0) { refreshHud(); endRun(false); return; }
        }
      }
      if (it.z > 9) { scene.remove(it.mesh); G.items.splice(i, 1); }
    }
    refreshHud();
  }

  // ---------- world animation (runs in every state) ----------
  function animateWorld(dt, speed) {
    groundTex.offset.y += (speed * dt) / 8;
    for (const m of decos) {
      m.position.z += speed * dt;
      if (m.position.z > 14) placeDeco(m, -200 - rand(0, 30));
    }
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= dt;
      p.vy -= 20 * dt;
      p.mesh.position.x += p.vx * dt; p.mesh.position.y += p.vy * dt; p.mesh.position.z += p.vz * dt;
      if (p.life <= 0) { scene.remove(p.mesh); p.mesh.geometry.dispose(); p.mesh.material.dispose(); particles.splice(i, 1); }
    }
  }

  function animateAvatar(dt) {
    const g = avatarGroup;
    if (G.state === 'menu') {
      g.position.set(0, Math.sin(performance.now() / 400) * 0.08, 0);
      g.rotation.y += dt * 0.9;
      g.rotation.z = 0;
    } else {
      g.position.set(G.x, G.y, 0);
      g.rotation.z = clamp((G.x - LANE_X[G.lane]) * 0.12, -0.3, 0.3);
      g.rotation.y = 0;
      g.visible = G.inv <= 0 || Math.floor(G.t * 14) % 2 === 0;
    }
    const legs = g.userData.legs;
    if (legs) {
      const air = G.state === 'play' && G.y > 0.01;
      const phase = Math.sin((G.state === 'menu' ? performance.now() / 1000 * 6 : G.t * 16));
      legs[0].rotation.x = air ? 0.6 : phase * 0.8;
      legs[1].rotation.x = air ? -0.6 : -phase * 0.8;
    }
  }

  const camPos = new THREE.Vector3(), camLook = new THREE.Vector3(), lookNow = new THREE.Vector3(0, 1.4, 0);
  function animateCamera(dt) {
    if (G.state === 'menu') {
      camPos.set(0, 2.0, 5.2); camLook.set(0, 1.4, 0);
    } else {
      camPos.set(G.x * 0.5, 4.6, 7.8); camLook.set(G.x * 0.3, 1.6, -10);
    }
    const k = Math.min(1, dt * 4);
    camera.position.lerp(camPos, k);
    lookNow.lerp(camLook, k);
    if (G.shake > 0) {
      G.shake -= dt;
      camera.position.x += rand(-0.15, 0.15) * G.shake * 2;
      camera.position.y += rand(-0.15, 0.15) * G.shake * 2;
    }
    camera.lookAt(lookNow);
  }

  // ---------- main loop ----------
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (G.state === 'play') {
      update(dt);
      animateWorld(dt, G.speed);
    } else if (G.state === 'menu') {
      animateWorld(dt, 7);
    } else if (G.state === 'over') {
      animateWorld(dt, 2);
    }
    animateAvatar(dt);
    animateCamera(dt);
    renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }

  // ---------- leaderboard ----------
  function renderBoard(list) {
    const ol = $('board');
    ol.textContent = '';
    if (!list.length) { const li = document.createElement('li'); li.textContent = 'No scores yet'; ol.appendChild(li); return; }
    list.forEach((s, i) => {
      const li = document.createElement('li');
      const n = document.createElement('span'); n.textContent = (i + 1) + '. ' + s.name;
      const b = document.createElement('b'); b.textContent = String(s.score);
      li.append(n, b);
      ol.appendChild(li);
    });
  }
  function localScores() {
    try { return JSON.parse(localStorage.getItem('nr_scores') || '[]'); } catch (e) { return []; }
  }
  async function loadBoard() {
    try {
      const r = await fetch('/api/scores');
      if (!r.ok) throw new Error('bad status');
      renderBoard(await r.json());
    } catch (e) { renderBoard(localScores().slice(0, 10)); }
  }
  async function saveScore() {
    const name = ($('nameInput').value || 'Player').trim().slice(0, 12) || 'Player';
    const s = score();
    $('saveBtn').disabled = true;
    try { localStorage.setItem('nr_name', name); } catch (e) {}
    try {
      const r = await fetch('/api/scores', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, score: s }) });
      if (!r.ok) throw new Error('bad status');
      renderBoard(await r.json());
    } catch (e) {
      const list = localScores(); list.push({ name, score: s });
      list.sort((a, b) => b.score - a.score);
      try { localStorage.setItem('nr_scores', JSON.stringify(list.slice(0, 10))); } catch (err) {}
      renderBoard(list.slice(0, 10));
    }
    showMenu();
  }

  // ---------- wiring ----------
  $('prevAv').addEventListener('click', () => setAvatar(G.avatar - 1));
  $('nextAv').addEventListener('click', () => setAvatar(G.avatar + 1));
  $('playBtn').addEventListener('click', () => startRun(false));
  $('aiBtn').addEventListener('click', () => startRun(true));
  $('retrainBtn').addEventListener('click', async () => {
    $('retrainBtn').disabled = true;
    await AI.retrain();
    $('retrainBtn').disabled = false;
  });
  $('saveBtn').addEventListener('click', saveScore);
  $('againBtn').addEventListener('click', showMenu);

  AI.onStatus = (t) => { $('aiStatus').textContent = t; };
  AI.init().catch((e) => { console.error(e); $('aiStatus').textContent = 'AI brain: could not start (autopilot uses simple rules)'; });

  let savedAvatar = 0;
  try { savedAvatar = parseInt(localStorage.getItem('nr_avatar') || '0', 10) || 0; } catch (e) {}
  setAvatar(savedAvatar);
  showMenu();
  requestAnimationFrame(frame);
})();

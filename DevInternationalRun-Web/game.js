import * as THREE from 'three';
import { GLTFLoader } from 'https://cdn.jsdelivr.net/npm/three@0.169.0/examples/jsm/loaders/GLTFLoader.js';

// --- DOM Elements ---
const canvas = document.getElementById('game-canvas');
const hud = document.getElementById('hud');
const startScreen = document.getElementById('start-screen');
const gameoverScreen = document.getElementById('gameover-screen');
const playBtn = document.getElementById('play-btn');
const retryBtn = document.getElementById('retry-btn');

const scoreVal = document.getElementById('score-val');
const coinsVal = document.getElementById('coins-val');
const bestVal = document.getElementById('best-val');
const finalScore = document.getElementById('final-score');
const finalCoins = document.getElementById('final-coins');
const finalBest = document.getElementById('final-best');

const dialogueBox = document.getElementById('dialogue-box');
const dialogueFace = document.getElementById('dialogue-face');
const dialogueName = document.getElementById('dialogue-name');
const dialogueText = document.getElementById('dialogue-text');

// --- Save System (localStorage) ---
const SAVE_KEY = 'dev_international_run_save_v1';
let saveData = { version: 1, bestScore: 0, totalCoins: 0 };
try {
  const raw = localStorage.getItem(SAVE_KEY);
  if (raw) saveData = { ...saveData, ...JSON.parse(raw) };
} catch (_) {}
bestVal.textContent = saveData.bestScore;

function persistSave() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(saveData)); } catch (_) {}
}

// --- Dialogue Data ---
let dialogues = {};
fetch('dialogues.json')
  .then(r => r.json())
  .then(d => { dialogues = d; })
  .catch(() => {});

const STAFF = [
  { id: 'john', name: 'John', face: 'assets/faces/john.png', color: 0x3b82f6 },
  { id: 'kata', name: 'Kata', face: 'assets/faces/kata.png', color: 0xef4444 },
  { id: 'bagha', name: 'Bagha', face: 'assets/faces/bagha.png', color: 0xf59e0b },
  { id: 'bomber', name: 'Bomber', face: 'assets/faces/bomber.png', color: 0x8b5cf6 },
  { id: 'doremon_bata', name: 'Doremon / Bata', face: 'assets/faces/doremon_bata.png', color: 0x10b981 },
];

let dialogueTimer = 0;
function showCallout(staff, eventKey = 'chase') {
  const pool = (dialogues[staff.id] && dialogues[staff.id][eventKey]) || [];
  const line = pool.length ? pool[Math.floor(Math.random() * pool.length)] : `${staff.name}: Stop right there!`;
  dialogueName.textContent = staff.name;
  dialogueText.textContent = line;
  dialogueFace.src = staff.face;
  dialogueFace.onerror = () => { dialogueFace.style.visibility = 'hidden'; };
  dialogueFace.onload = () => { dialogueFace.style.visibility = 'visible'; };
  dialogueBox.classList.remove('hidden');
  dialogueTimer = 2.6;
}

// --- Three.js Setup (Grounded 3D + Lighting) ---
const scene = new THREE.Scene();
const skyFallbackColor = new THREE.Color(0x6fb4ff);
scene.background = skyFallbackColor;
scene.fog = new THREE.FogExp2(0x88c2ff, 0.0065);

const camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.1, 220);
camera.position.set(0, 3.8, 10.5);
camera.lookAt(0, 1.8, -10);

let renderer = null;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'default' });
} catch (err) {
  console.error('WebGL unavailable:', err);
}

if (renderer) {
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;

  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    isRunning = false;
  });

  canvas.addEventListener('webglcontextrestored', () => {
    renderer.setSize(window.innerWidth, window.innerHeight);
  });
}

// Equirectangular Sky & Environment Map
const textureLoader = new THREE.TextureLoader();
textureLoader.load(
  'assets/rural_asphalt_road_1k.png',
  (tex) => {
    tex.mapping = THREE.EquirectangularReflectionMapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    scene.background = tex;
    scene.environment = tex;
    if ('environmentIntensity' in scene) {
      scene.environmentIntensity = 0.65;
    }
  },
  undefined,
  (err) => {
    console.error('Sky texture load failed:', err);
    scene.background = skyFallbackColor;
  }
);

function stdMat(color, roughness = 0.55, metalness = 0.08) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

// Procedural Asphalt Texture
function makeRoadTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#252c3a';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle asphalt grain
  for (let i = 0; i < 6500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 28 + Math.floor(Math.random() * 34);
    ctx.fillStyle = `rgb(${v},${v + 4},${v + 10})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Lane dividers (3 lanes)
  ctx.fillStyle = '#facc15';
  ctx.fillRect(166, 0, 8, 512);
  ctx.fillRect(338, 0, 8, 512);

  // Dashed center highlights
  ctx.fillStyle = 'rgba(255,255,255,0.28)';
  for (let y = 16; y < 512; y += 96) {
    ctx.fillRect(82, y, 6, 48);
    ctx.fillRect(252, y, 6, 48);
    ctx.fillRect(422, y, 6, 48);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 14);
  tex.anisotropy = 4;
  return tex;
}

const roadTex = makeRoadTexture();

// Lighting
const hemi = new THREE.HemisphereLight(0xdbeafe, 0x2b362b, 0.95);
scene.add(hemi);

const sun = new THREE.DirectionalLight(0xfff4de, 1.85);
sun.position.set(18, 30, 16);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.near = 2;
sun.shadow.camera.far = 110;
sun.shadow.camera.left = -30;
sun.shadow.camera.right = 30;
sun.shadow.camera.top = 30;
sun.shadow.camera.bottom = -30;
sun.shadow.bias = -0.0005;
scene.add(sun);

const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.45);
rimLight.position.set(-16, 12, -25);
scene.add(rimLight);

// --- Track & Campus Dome Backdrop ---
const LANE_WIDTH = 2.8;
const TRACK_LEN = 150;

const ground = new THREE.Mesh(
  new THREE.BoxGeometry(10.5, 0.6, TRACK_LEN),
  new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.85, metalness: 0.05 })
);
ground.position.set(0, -0.3, -45);
ground.receiveShadow = true;
scene.add(ground);

// Road curbs
[-5.35, 5.35].forEach(x => {
  const curb = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.42, TRACK_LEN),
    stdMat(0xd1d5db, 0.8, 0.02)
  );
  curb.position.set(x, -0.06, -45);
  curb.receiveShadow = true;
  scene.add(curb);
});

// Sidewalks + grass
[-6.7, 6.7].forEach(x => {
  const walk = new THREE.Mesh(
    new THREE.BoxGeometry(2.3, 0.36, TRACK_LEN),
    stdMat(0x9ca3af, 0.88, 0.02)
  );
  walk.position.set(x, -0.14, -45);
  walk.receiveShadow = true;
  scene.add(walk);
});

[-12.5, 12.5].forEach(x => {
  const grass = new THREE.Mesh(
    new THREE.BoxGeometry(10.5, 0.4, TRACK_LEN),
    stdMat(0x2f7d3e, 0.92, 0.0)
  );
  grass.position.set(x, -0.26, -45);
  grass.receiveShadow = true;
  scene.add(grass);
});

// Clouds (optional: set visible = false if they clash with the panorama sky)
const clouds = [];
for (let i = 0; i < 8; i++) {
  const cloud = new THREE.Group();
  const p1 = new THREE.Mesh(new THREE.SphereGeometry(2.3, 12, 10), stdMat(0xffffff, 0.95));
  const p2 = new THREE.Mesh(new THREE.SphereGeometry(1.7, 12, 10), stdMat(0xf1f5f9, 0.95));
  p2.position.set(1.8, -0.3, 0);
  const p3 = new THREE.Mesh(new THREE.SphereGeometry(1.6, 12, 10), stdMat(0xf1f5f9, 0.95));
  p3.position.set(-1.7, -0.4, 0);
  cloud.add(p1, p2, p3);
  cloud.position.set((Math.random() - 0.5) * 60, 14 + Math.random() * 6, -20 - i * 17);
  scene.add(cloud);
  clouds.push(cloud);
}

const domeGroup = new THREE.Group();
const domeBase = new THREE.Mesh(new THREE.BoxGeometry(24, 10, 12), stdMat(0xf8fafc, 0.7));
domeBase.position.y = 5;
domeBase.castShadow = true;
domeBase.receiveShadow = true;
const domeTop = new THREE.Mesh(
  new THREE.SphereGeometry(9.2, 28, 18, 0, Math.PI * 2, 0, Math.PI / 2),
  stdMat(0x3b82f6, 0.4, 0.25)
);
domeTop.position.y = 10;
domeTop.castShadow = true;
domeGroup.add(domeBase, domeTop);
domeGroup.position.set(0, 0, -98);
scene.add(domeGroup);

// --- Player Runner (.glb) ---
const player = new THREE.Group();
scene.add(player);

let mixer = null;
const actions = {};
let activeAction = null;

function playAnim(names, loopOnce = false) {
  if (!mixer) return;
  const list = Array.isArray(names) ? names : [names];
  const key = list.find(n => actions[n]);
  if (!key) return;
  const next = actions[key];
  if (next === activeAction) return;

  next.reset();
  next.setLoop(loopOnce ? THREE.LoopOnce : THREE.LoopRepeat, Infinity);
  next.clampWhenFinished = loopOnce;
  next.fadeIn(0.15).play();
  if (activeAction) activeAction.fadeOut(0.15);
  activeAction = next;
}

const loader = new GLTFLoader();
loader.load(
  'assets/runner.glb',
  (gltf) => {
    const model = gltf.scene;
    model.rotation.y = Math.PI;

    const box = new THREE.Box3().setFromObject(model);
    const size = new THREE.Vector3();
    box.getSize(size);
    if (size.y > 0) {
      model.scale.setScalar(3.2 / size.y);
      box.setFromObject(model);
      model.position.y -= box.min.y;
    }

    model.traverse((obj) => {
      if (obj.isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });
    player.add(model);

    if (gltf.animations && gltf.animations.length) {
      mixer = new THREE.AnimationMixer(model);
      gltf.animations.forEach((clip) => {
        actions[clip.name] = mixer.clipAction(clip);
      });
      playAnim(
        isRunning
          ? ['HumanArmature|Man_Run', 'Man_Run', gltf.animations[0].name]
          : ['HumanArmature|Man_Idle', 'Man_Idle', gltf.animations[0].name]
      );
    }
  },
  undefined,
  (err) => console.error('GLB load failed:', err)
);

// --- State ---
let isRunning = false;
let lane = 0;
let targetX = 0;
let yVel = 0;
let isJumping = false;
let slideTimer = 0;
let speed = 22;
let score = 0;
let coins = 0;
let spawnTimer = 0;
let trafficTimer = 1.4;
let sceneryTimer = 0;
let calloutCooldown = 5;

const obstacles = [];
const coinMeshes = [];
const trafficCars = [];
const sceneryProps = [];

// --- Scenery Builders ---
function createTree() {
  const tree = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.36, 2.2, 10), stdMat(0x6b4423, 0.9));
  trunk.position.y = 1.1;
  trunk.castShadow = true;
  const crown1 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.55, 1), stdMat(0x1f7a3e, 0.85));
  crown1.position.y = 3.0;
  crown1.castShadow = true;
  const crown2 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.1, 1), stdMat(0x2b9348, 0.85));
  crown2.position.set(0.65, 2.55, 0.3);
  crown2.castShadow = true;
  tree.add(trunk, crown1, crown2);
  return tree;
}

function createLampPost(side) {
  const post = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 5.6, 10), stdMat(0x334155, 0.4, 0.75));
  pole.position.y = 2.8;
  pole.castShadow = true;
  const arm = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.15, 0.15), stdMat(0x475569, 0.4, 0.75));
  arm.position.set(side * -0.7, 5.55, 0);
  const bulb = new THREE.Mesh(
    new THREE.BoxGeometry(0.5, 0.16, 0.28),
    new THREE.MeshStandardMaterial({ color: 0xfffbeb, emissive: 0xfde68a, emissiveIntensity: 1.6 })
  );
  bulb.position.set(side * -1.25, 5.44, 0);
  post.add(pole, arm, bulb);
  return post;
}

function spawnSceneryRow() {
  [-1, 1].forEach(side => {
    const useLamp = Math.random() < 0.35;
    const prop = useLamp ? createLampPost(side) : createTree();
    const xPos = useLamp ? side * 6.2 : side * (9.2 + Math.random() * 3.0);
    prop.position.set(xPos, 0, -94);
    scene.add(prop);
    sceneryProps.push(prop);
  });
}

for (let z = -6; z >= -94; z -= 14) {
  [-1, 1].forEach(side => {
    const useLamp = Math.abs(z) % 28 === 6;
    const prop = useLamp ? createLampPost(side) : createTree();
    prop.position.set(side * (useLamp ? 6.2 : 9.8), 0, z);
    scene.add(prop);
    sceneryProps.push(prop);
  });
}

// --- Traffic Car Builder (with headlights, taillights & wheels) ---
const CAR_COLORS = [0xdc2626, 0x2563eb, 0xea580c, 0x059669, 0xd97706, 0x7c3aed];

function spawnTrafficCar(blockedLane = null) {
  const candidates = [-1, 0, 1].filter(l => l !== blockedLane);
  const carLane = candidates[Math.floor(Math.random() * candidates.length)];
  const oncoming = Math.random() < 0.6;
  const color = CAR_COLORS[Math.floor(Math.random() * CAR_COLORS.length)];

  const car = new THREE.Group();

  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.72, 4.1), stdMat(color, 0.25, 0.55));
  chassis.position.y = 0.66;
  chassis.castShadow = true;
  chassis.receiveShadow = true;

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.66, 2.05), stdMat(0x1e293b, 0.15, 0.85));
  cabin.position.set(0, 1.32, oncoming ? 0.18 : -0.18);
  cabin.castShadow = true;

  const headMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfef9c3, emissiveIntensity: 2.2 });
  const tailMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 1.8 });

  const frontZ = oncoming ? 2.07 : -2.07;
  const backZ = oncoming ? -2.07 : 2.07;
  [-0.68, 0.68].forEach(lx => {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.18, 0.08), headMat);
    hl.position.set(lx, 0.68, frontZ);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.18, 0.08), tailMat);
    tl.position.set(lx, 0.68, backZ);
    car.add(hl, tl);
  });

  const wheelGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.3, 14);
  wheelGeo.rotateZ(Math.PI / 2);
  const wheelMat = stdMat(0x111827, 0.85, 0.15);
  const wheels = [];
  [[-1.0, 0.38, 1.28], [1.0, 0.38, 1.28], [-1.0, 0.38, -1.28], [1.0, 0.38, -1.28]].forEach(([wx, wy, wz]) => {
    const w = new THREE.Mesh(wheelGeo, wheelMat);
    w.position.set(wx, wy, wz);
    w.castShadow = true;
    car.add(w);
    wheels.push(w);
  });

  car.add(chassis, cabin);
  car.position.set(carLane * LANE_WIDTH, 0, -88);
  car.userData = {
    oncoming,
    relSpeed: oncoming ? speed * 0.45 + 10 : -speed * 0.25,
    wheels,
    blocksPlayer: true,
    halfLength: 2.15,
    halfWidth: 1.05,
    height: 1.55,
  };
  scene.add(car);
  trafficCars.push(car);
}

function resetGame() {
  obstacles.forEach(o => scene.remove(o));
  coinMeshes.forEach(c => scene.remove(c));
  trafficCars.forEach(t => scene.remove(t));
  obstacles.length = 0;
  coinMeshes.length = 0;
  trafficCars.length = 0;

  lane = 0;
  targetX = 0;
  player.position.set(0, 0, 0);
  player.scale.set(1, 1, 1);
  yVel = 0;
  isJumping = false;
  slideTimer = 0;
  speed = 22;
  score = 0;
  coins = 0;
  spawnTimer = 0.7;
  trafficTimer = 1.3;
  sceneryTimer = 0;
  calloutCooldown = 3.5;

  scoreVal.textContent = '0';
  coinsVal.textContent = '0';
  dialogueBox.classList.add('hidden');
  playAnim(['HumanArmature|Man_Idle', 'Man_Idle']);
}

function startGame() {
  resetGame();
  isRunning = true;
  startScreen.classList.add('hidden');
  gameoverScreen.classList.add('hidden');
  hud.classList.remove('hidden');
  playAnim(['HumanArmature|Man_Run', 'Man_Run']);
  showCallout(STAFF[Math.floor(Math.random() * STAFF.length)], 'start');
}

function endGame() {
  if (!isRunning) return;
  isRunning = false;
  playAnim(['HumanArmature|Man_Death', 'Man_Death'], true);
  if (navigator.vibrate) navigator.vibrate(140);
  const roundedScore = Math.floor(score);
  if (roundedScore > saveData.bestScore) {
    saveData.bestScore = roundedScore;
  }
  saveData.totalCoins += coins;
  persistSave();

  finalScore.textContent = roundedScore;
  finalCoins.textContent = coins;
  finalBest.textContent = saveData.bestScore;
  bestVal.textContent = saveData.bestScore;

  hud.classList.add('hidden');
  gameoverScreen.classList.remove('hidden');
}

// --- Spawners ---
function spawnWave() {
  const chosenLane = Math.floor(Math.random() * 3) - 1;
  const staff = STAFF[Math.floor(Math.random() * STAFF.length)];

  const obs = new THREE.Mesh(
    new THREE.BoxGeometry(1.9, 1.85, 1.4),
    stdMat(staff.color, 0.4, 0.25)
  );
  obs.position.set(chosenLane * LANE_WIDTH, 0.925, -74);
  obs.castShadow = true;
  obs.receiveShadow = true;
  obs.userData = { type: 'obstacle', staff };
  scene.add(obs);
  obstacles.push(obs);

  const coinLane = (chosenLane + 1) > 1 ? -1 : chosenLane + 1;
  for (let i = 0; i < 3; i++) {
    const coin = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.45, 0.16, 16),
      stdMat(0xfacc15, 0.2, 0.85)
    );
    coin.rotation.x = Math.PI / 2;
    coin.position.set(coinLane * LANE_WIDTH, 1.1, -69 - i * 2.6);
    coin.castShadow = true;
    scene.add(coin);
    coinMeshes.push(coin);
  }

  if (Math.random() < 0.65) {
    spawnTrafficCar(chosenLane);
  }
}

// --- Controls (Keyboard + Touch Swipe) ---
function moveLane(dir) {
  if (!isRunning) return;
  lane = Math.max(-1, Math.min(1, lane + dir));
  targetX = lane * LANE_WIDTH;
}

function jump() {
  if (!isRunning || isJumping) return;
  isJumping = true;
  yVel = 13.8;
  slideTimer = 0;
  player.scale.set(0.9, 1.15, 0.9);
  playAnim(['HumanArmature|Man_Jump', 'Man_Jump'], true);
}

function slide() {
  if (!isRunning || slideTimer > 0) return;
  slideTimer = 0.65;
  if (isJumping) yVel = -18;
  player.scale.set(1.15, 0.55, 1.15);
}

window.addEventListener('keydown', e => {
  if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') moveLane(-1);
  if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') moveLane(1);
  if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W' || e.key === ' ') jump();
  if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') slide();
});

let touchStartX = 0, touchStartY = 0;
canvas.addEventListener('touchstart', e => {
  touchStartX = e.touches[0].clientX;
  touchStartY = e.touches[0].clientY;
}, { passive: true });

canvas.addEventListener('touchend', e => {
  const dx = e.changedTouches[0].clientX - touchStartX;
  const dy = e.changedTouches[0].clientY - touchStartY;
  if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 28) {
    moveLane(dx > 0 ? 1 : -1);
  } else if (Math.abs(dy) > 28) {
    if (dy < 0) jump();
    else slide();
  }
}, { passive: true });

playBtn.addEventListener('click', startGame);
retryBtn.addEventListener('click', startGame);

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  if (renderer) renderer.setSize(window.innerWidth, window.innerHeight);
});

// --- Main Loop ---
const clock = new THREE.Clock();
function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  if (mixer) mixer.update(dt);

  if (scene.background && scene.background.isTexture && 'backgroundRotation' in scene) {
    scene.backgroundRotation.y = (scene.backgroundRotation.y || 0) + (isRunning ? dt * 0.015 : 0);
  }

  clouds.forEach(cl => {
    cl.position.x += dt * 1.4;
    if (cl.position.x > 34) cl.position.x = -34;
  });

  if (isRunning) {
    speed = Math.min(44, speed + dt * 0.45);
    roadTex.offset.y -= (speed * dt) / 10;
    score += dt * speed * 0.6;
    scoreVal.textContent = Math.floor(score);

    player.position.x = THREE.MathUtils.lerp(player.position.x, targetX, dt * 14);
    player.rotation.z = THREE.MathUtils.lerp(player.rotation.z, (player.position.x - targetX) * 0.12, dt * 12);

    if (isJumping) {
      player.position.y += yVel * dt;
      yVel -= 34 * dt;
      if (player.position.y <= 0) {
        player.position.y = 0;
        isJumping = false;
        yVel = 0;
        player.scale.set(1, 1, 1);
        if (isRunning) playAnim(['HumanArmature|Man_Run', 'Man_Run']);
      }
    }

    if (slideTimer > 0) {
      slideTimer -= dt;
      if (slideTimer <= 0 && !isJumping) player.scale.set(1, 1, 1);
    }

    if (dialogueTimer > 0) {
      dialogueTimer -= dt;
      if (dialogueTimer <= 0) dialogueBox.classList.add('hidden');
    }

    calloutCooldown -= dt;
    if (calloutCooldown <= 0) {
      showCallout(STAFF[Math.floor(Math.random() * STAFF.length)], 'chase');
      calloutCooldown = 6 + Math.random() * 4;
    }

    spawnTimer -= dt;
    if (spawnTimer <= 0) {
      spawnWave();
      spawnTimer = Math.max(0.8, 1.6 - speed * 0.015);
    }

    trafficTimer -= dt;
    if (trafficTimer <= 0) {
      spawnTrafficCar(lane);
      trafficTimer = 1.7 + Math.random() * 1.4;
    }

    sceneryTimer -= dt;
    if (sceneryTimer <= 0) {
      spawnSceneryRow();
      sceneryTimer = 0.55;
    }

    for (let i = sceneryProps.length - 1; i >= 0; i--) {
      const p = sceneryProps[i];
      p.position.z += speed * dt;
      if (p.position.z > 20) {
        scene.remove(p);
        sceneryProps.splice(i, 1);
      }
    }

    // Traffic movement + full-length hitbox collision
    const playerHalfH = slideTimer > 0 ? 0.85 : 1.55;
    for (let i = trafficCars.length - 1; i >= 0; i--) {
      const t = trafficCars[i];
      const carSpeed = speed + t.userData.relSpeed;
      t.position.z += carSpeed * dt;
      if (t.userData.wheels) {
        t.userData.wheels.forEach(w => { w.rotation.x -= carSpeed * dt * 2.4; });
      }

      if (t.userData.blocksPlayer) {
        const dz = Math.abs(t.position.z - player.position.z);
        const dx = Math.abs(t.position.x - player.position.x);
        const hitZ = dz < (t.userData.halfLength + 0.55);
        const hitX = dx < (t.userData.halfWidth + 0.45);
        const hitY = player.position.y < t.userData.height && (player.position.y + playerHalfH) > 0.1;
        if (hitZ && hitX && hitY) {
          endGame();
          break;
        }
      }

      if (t.position.z > 22 || t.position.z < -120) {
        scene.remove(t);
        trafficCars.splice(i, 1);
      }
    }

    for (let i = obstacles.length - 1; i >= 0; i--) {
      const o = obstacles[i];
      o.position.z += speed * dt;
      if (Math.abs(o.position.z - player.position.z) < 1.15 &&
          Math.abs(o.position.x - player.position.x) < 1.15 &&
          player.position.y < 1.55) {
        endGame();
        break;
      }
      if (o.position.z > 14) {
        scene.remove(o);
        obstacles.splice(i, 1);
      }
    }

    for (let i = coinMeshes.length - 1; i >= 0; i--) {
      const c = coinMeshes[i];
      c.position.z += speed * dt;
      c.rotation.z += dt * 4;
      if (Math.abs(c.position.z - player.position.z) < 1.1 &&
          Math.abs(c.position.x - player.position.x) < 1.0 &&
          player.position.y < 2.2) {
        coins += 1;
        coinsVal.textContent = coins;
        scene.remove(c);
        coinMeshes.splice(i, 1);
        continue;
      }
      if (c.position.z > 14) {
        scene.remove(c);
        coinMeshes.splice(i, 1);
      }
    }
  }

  if (renderer) renderer.render(scene, camera);
}
animate();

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

// --- Three.js Setup (Anime Cel-Shaded Look) ---
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x8ec5ff);
scene.fog = new THREE.Fog(0x8ec5ff, 35, 115);

const camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.1, 200);
camera.position.set(0, 3.8, 10.5);
camera.lookAt(0, 1.8, -10);

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const gradCanvas = document.createElement('canvas');
gradCanvas.width = 4;
gradCanvas.height = 1;
const gctx = gradCanvas.getContext('2d');
[70, 145, 215, 255].forEach((v, i) => {
  gctx.fillStyle = `rgb(${v},${v},${v})`;
  gctx.fillRect(i, 0, 1, 1);
});
const toonGradient = new THREE.CanvasTexture(gradCanvas);
toonGradient.minFilter = THREE.NearestFilter;
toonGradient.magFilter = THREE.NearestFilter;

function toonMat(color) {
  return new THREE.MeshToonMaterial({ color, gradientMap: toonGradient });
}

function addOutline(mesh, scale = 1.06, color = 0x111521) {
  const outlineMat = new THREE.MeshBasicMaterial({ color, side: THREE.BackSide });
  const outline = new THREE.Mesh(mesh.geometry, outlineMat);
  outline.scale.setScalar(scale);
  mesh.add(outline);
}

// Lighting
const hemi = new THREE.HemisphereLight(0xdbeafe, 0x334155, 0.9);
scene.add(hemi);

const sun = new THREE.DirectionalLight(0xfff7ed, 1.35);
sun.position.set(16, 28, 14);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
sun.shadow.camera.near = 1;
sun.shadow.camera.far = 90;
sun.shadow.camera.left = -25;
sun.shadow.camera.right = 25;
sun.shadow.camera.top = 25;
sun.shadow.camera.bottom = -25;
scene.add(sun);

// --- Track & Campus Dome Backdrop ---
const LANE_WIDTH = 2.8;
const TRACK_LEN = 140;

const ground = new THREE.Mesh(
  new THREE.BoxGeometry(10.5, 0.6, TRACK_LEN),
  toonMat(0x2a3142)
);
ground.position.set(0, -0.3, -45);
ground.receiveShadow = true;
scene.add(ground);

[-LANE_WIDTH / 2, LANE_WIDTH / 2].forEach(x => {
  const stripe = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.05, TRACK_LEN),
    new THREE.MeshBasicMaterial({ color: 0xffd166 })
  );
  stripe.position.set(x, 0.02, -45);
  scene.add(stripe);
});

[-8.5, 8.5].forEach(x => {
  const grass = new THREE.Mesh(
    new THREE.BoxGeometry(6.5, 0.4, TRACK_LEN),
    toonMat(0x22c55e)
  );
  grass.position.set(x, -0.25, -45);
  grass.receiveShadow = true;
  scene.add(grass);
});

const domeGroup = new THREE.Group();
const domeBase = new THREE.Mesh(new THREE.BoxGeometry(22, 10, 12), toonMat(0xf8fafc));
domeBase.position.y = 5;
addOutline(domeBase, 1.03);
const domeTop = new THREE.Mesh(
  new THREE.SphereGeometry(8.5, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2),
  toonMat(0x60a5fa)
);
domeTop.position.y = 10;
addOutline(domeTop, 1.03);
domeGroup.add(domeBase, domeTop);
domeGroup.position.set(0, 0, -96);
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
let calloutCooldown = 5;
const obstacles = [];
const coinMeshes = [];

function resetGame() {
  obstacles.forEach(o => scene.remove(o));
  coinMeshes.forEach(c => scene.remove(c));
  obstacles.length = 0;
  coinMeshes.length = 0;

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
  spawnTimer = 0.6;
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
  isRunning = false;
  playAnim(['HumanArmature|Man_Death', 'Man_Death'], true);
  if (navigator.vibrate) navigator.vibrate(120);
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
    new THREE.BoxGeometry(1.9, 1.9, 1.4),
    toonMat(staff.color)
  );
  obs.position.set(chosenLane * LANE_WIDTH, 0.95, -72);
  obs.castShadow = true;
  addOutline(obs, 1.06);
  obs.userData = { type: 'obstacle', staff };
  scene.add(obs);
  obstacles.push(obs);

  const coinLane = (chosenLane + 1) > 1 ? -1 : chosenLane + 1;
  for (let i = 0; i < 3; i++) {
    const coin = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.45, 0.16, 12),
      toonMat(0xffd166)
    );
    coin.rotation.x = Math.PI / 2;
    coin.position.set(coinLane * LANE_WIDTH, 1.1, -68 - i * 2.5);
    addOutline(coin, 1.08);
    scene.add(coin);
    coinMeshes.push(coin);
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
  yVel = 13.5;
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
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// --- Main Loop ---
const clock = new THREE.Clock();
function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  if (mixer) mixer.update(dt);

  if (isRunning) {
    speed = Math.min(44, speed + dt * 0.45);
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
      spawnTimer = Math.max(0.65, 1.45 - speed * 0.018);
    }

    for (let i = obstacles.length - 1; i >= 0; i--) {
      const o = obstacles[i];
      o.position.z += speed * dt;
      if (Math.abs(o.position.z - player.position.z) < 1.05 &&
          Math.abs(o.position.x - player.position.x) < 1.15 &&
          player.position.y < 1.45) {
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

  renderer.render(scene, camera);
}
animate();

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// --- DOM Elements ---
const canvas = document.getElementById('game-canvas');
const hud = document.getElementById('hud');
const startScreen = document.getElementById('start-screen');
const gameoverScreen = document.getElementById('gameover-screen');
const playBtn = document.getElementById('play-btn');
const retryBtn = document.getElementById('retry-btn');
const menuBtn = document.getElementById('menu-btn');
const muteBtn = document.getElementById('mute-btn');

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
const UPGRADE_COSTS = [0, 50, 120, 250];

let saveData = {
  version: 2,
  bestScore: 0,
  totalCoins: 0,
  selectedStaffId: 'all',
  upgrades: { shieldLevel: 0, magnetLevel: 0 },
};

try {
  const raw = localStorage.getItem(SAVE_KEY);
  if (raw) {
    const parsed = JSON.parse(raw);
    saveData = {
      ...saveData,
      ...parsed,
      upgrades: { ...saveData.upgrades, ...(parsed.upgrades || {}) },
    };
  }
} catch (_) {}

bestVal.textContent = saveData.bestScore;
coinsVal.textContent = saveData.totalCoins;

function persistSave() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(saveData)); } catch (_) {}
}

function getUpgradeCost(key) {
  const lvl = saveData.upgrades[key] || 0;
  return UPGRADE_COSTS[lvl + 1] ?? null;
}

function buyUpgrade(key) {
  const cost = getUpgradeCost(key);
  if (!cost || saveData.totalCoins < cost) return false;
  saveData.totalCoins -= cost;
  saveData.upgrades[key] = (saveData.upgrades[key] || 0) + 1;
  persistSave();
  coinsVal.textContent = saveData.totalCoins;
  renderShopButtons();
  return true;
}

// --- Background Music (BGM) ---
const bgmAudio = new Audio('./assets/Sunlit_Pavement.mp3');
bgmAudio.loop = true;
bgmAudio.volume = 0.35;
bgmAudio.preload = 'auto';
let bgmMuted = false;

function startBgm() {
  if (bgmMuted) return;
  bgmAudio.play().catch(() => {});
}

function duckBgm(ducked) {
  bgmAudio.volume = ducked ? 0.12 : 0.35;
}

muteBtn?.addEventListener('click', () => {
  bgmMuted = !bgmMuted;
  bgmAudio.muted = bgmMuted;
  if (!bgmMuted && isRunning) startBgm();
  muteBtn.textContent = bgmMuted ? 'Sound: Off' : 'Sound: On';
});

// --- Superpowers & Dialogue Data ---
const SUPERPOWERS = {
  kata: {
    tag: 'BIG TALK',
    border: '#f97316',
    duration: 4.2,
    lines: {
      start: ['Tum sala khali gap raha hai!', 'Whistle baji gala, line re thaa!'],
      chase: ['Tum sala khali gap raha hai!', 'Double time doud, bunk karibu?', 'PE period re kaha lukauchu?'],
      catch: ['Close call! Whistle sunilu na, next time bachibuni!'],
      gameover: ['Tum sala khali gap raha hai! Detention register re lekha.'],
    },
  },
  john: {
    tag: 'PHYSICS VOLLEY',
    border: '#3b82f6',
    duration: 3.1,
    lines: {
      start: ['Raat mein ayo doubt solve kar dunga.', 'Class chhod ke kahan bhaag raha hai?'],
      chase: ['Raat mein ayo doubt solve kar dunga!', 'Ruk ja, tera physics doubt abhi clear karta hoon.', 'Derivation skip karke kidhar ja raha hai?'],
      catch: ['Nice dodge—momentum bach gaya, par formula yaad rakh!'],
      gameover: ['Raat mein ayo doubt solve kar dunga — par pehle staff room chal.'],
    },
  },
  bomber: {
    tag: 'BOMB DROP',
    border: '#a855f7',
    duration: 2.9,
    lines: {
      start: ['Kone mein ayo.', 'Gate lock kar diya, ab kahan jayega?'],
      chase: ['Kone mein ayo!', 'Idhar aa, warden check chal raha hai.', 'ID card kouthi? Corridor re ruk!'],
      catch: ['Blast radius miss! Next lane check kar.'],
      gameover: ['Kone mein ayo. Aaj tera final check hai.'],
    },
  },
  bagha: {
    tag: 'LASER EYES',
    border: '#f59e0b',
    duration: 2.9,
    lines: {
      start: ['Bagha akhi ru kehi banchi paribeni.', 'Velocity check karuchi, doudile chalibani.'],
      chase: ['Bagha akhi ru kehi banchi paribeni!', 'Frame ru bahar jaibuni, dhari nebi.', 'Friction kam karibi, break lagaa!'],
      catch: ['Beam graze! Thoda bhi rukile lock heijiba.'],
      gameover: ['Bagha akhi ru kehi banchi paribeni.'],
    },
  },
  doremon_bata: {
    tag: 'DEADLY ORGANIC',
    border: '#10b981',
    duration: 3.2,
    lines: {
      start: ['Ee pila chida ho!', 'Lab table chhadi kuade jaichu?'],
      chase: ['Ee pila chida ho!', 'Chalk dust re bharidebi, ruk!', 'Beaker bhangiki palaijibu?'],
      catch: ['Clean slide! Chalk gas ru banchigalu.'],
      gameover: ['Ee pila chida ho! Dhora padigalu na.'],
    },
  },
};

let dialogues = {};
fetch('dialogues.json', { cache: 'no-store' })
  .then(r => r.json())
  .then(d => {
    if (d && typeof d === 'object') dialogues = d;
  })
  .catch(() => {});

const STAFF = [
  { id: 'john', name: 'John', face: 'assets/faces/john.png', color: 0x3b82f6 },
  { id: 'kata', name: 'Kata', face: 'assets/faces/kata.png', color: 0xef4444 },
  { id: 'bagha', name: 'Bagha', face: 'assets/faces/bagha.png', color: 0xf59e0b },
  { id: 'bomber', name: 'Bomber', face: 'assets/faces/bomber.png', color: 0x8b5cf6 },
  { id: 'doremon_bata', name: 'Doremon / Bata', face: 'assets/faces/doremon_bata.png', color: 0x10b981 },
];

const staffGrid = document.getElementById('staff-grid');
const shopGrid = document.getElementById('shop-grid');

function pickStaff() {
  if (saveData.selectedStaffId && saveData.selectedStaffId !== 'all') {
    const found = STAFF.find(s => s.id === saveData.selectedStaffId);
    if (found) return found;
  }
  return STAFF[Math.floor(Math.random() * STAFF.length)];
}

function renderStaffPicker() {
  if (!staffGrid) return;
  staffGrid.innerHTML = '';

  const options = [{ id: 'all', name: 'All (Mix)', isAll: true }, ...STAFF];
  options.forEach(opt => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'staff-card' + (saveData.selectedStaffId === opt.id ? ' active' : '');

    if (opt.isAll) {
      const badge = document.createElement('div');
      badge.className = 'staff-all-badge';
      badge.textContent = 'ALL';
      btn.appendChild(badge);
    } else {
      const img = document.createElement('img');
      img.src = opt.face;
      img.alt = opt.name;
      img.onerror = () => { img.style.display = 'none'; };
      btn.appendChild(img);
    }

    const label = document.createElement('span');
    label.textContent = opt.name;
    btn.appendChild(label);

    btn.addEventListener('click', () => {
      saveData.selectedStaffId = opt.id;
      persistSave();
      renderStaffPicker();
      syncChaserToStaff(pickStaff());
    });

    staffGrid.appendChild(btn);
  });
}

function renderShopButtons() {
  if (!shopGrid) return;
  shopGrid.innerHTML = '';

  const items = [
    { key: 'shieldLevel', title: 'Chalk Shield' },
    { key: 'magnetLevel', title: 'Coin Magnet' },
  ];

  items.forEach(({ key, title }) => {
    const lvl = saveData.upgrades[key] || 0;
    const cost = getUpgradeCost(key);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'shop-btn';
    btn.disabled = !cost || saveData.totalCoins < cost;
    btn.textContent = cost
      ? `${title} Lv.${lvl} (${cost} coins)`
      : `${title} MAX (Lv.${lvl})`;
    btn.addEventListener('click', () => buyUpgrade(key));
    shopGrid.appendChild(btn);
  });
}

// --- Three.js Setup (Cached Materials & Geometries) ---
const scene = new THREE.Scene();
const skyFallbackColor = new THREE.Color(0x6fb4ff);
scene.background = skyFallbackColor;
scene.fog = new THREE.FogExp2(0x7c97a8, 0.0055);

const camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.1, 220);
camera.position.set(0, 4.3, 11.4);
camera.lookAt(0, 1.85, -10);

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
  renderer.toneMappingExposure = 1.05;
}

const matCache = new Map();
function stdMat(color, roughness = 0.65, metalness = 0.05) {
  const key = `${color}_${roughness}_${metalness}`;
  if (!matCache.has(key)) {
    matCache.set(key, new THREE.MeshStandardMaterial({ color, roughness, metalness }));
  }
  return matCache.get(key);
}

const coinGeo = new THREE.CylinderGeometry(0.45, 0.45, 0.16, 16);
const coinMat = stdMat(0xfacc15, 0.22, 0.85);
const volleyOrbGeo = new THREE.SphereGeometry(0.32, 10, 10);
const volleyOrbMat = new THREE.MeshBasicMaterial({ color: 0x60a5fa });

const textureLoader = new THREE.TextureLoader();
textureLoader.load(
  'assets/rural_asphalt_road_1k.png',
  (tex) => {
    tex.mapping = THREE.EquirectangularReflectionMapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    scene.background = tex;
    scene.environment = tex;
    if ('environmentIntensity' in scene) scene.environmentIntensity = 0.6;
  },
  undefined,
  () => { scene.background = skyFallbackColor; }
);

function makeRoadTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#252c3a';
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 6500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 28 + Math.floor(Math.random() * 34);
    ctx.fillStyle = `rgb(${v},${v + 4},${v + 10})`;
    ctx.fillRect(x, y, 2, 2);
  }

  ctx.fillStyle = '#facc15';
  ctx.fillRect(166, 0, 8, 512);
  ctx.fillRect(338, 0, 8, 512);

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

function makeLeafClusterTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);

  const puffs = [
    [128, 130, 72, '#3b662b'],
    [82, 145, 54, '#2d5220'],
    [174, 142, 56, '#335c24'],
    [125, 86, 56, '#4a7a35'],
    [98, 112, 46, '#56883e'],
    [156, 115, 44, '#416e2f'],
    [128, 168, 52, '#244219'],
  ];

  puffs.forEach(([x, y, r, col]) => {
    const grad = ctx.createRadialGradient(x, y - r * 0.2, r * 0.1, x, y, r);
    grad.addColorStop(0, col);
    grad.addColorStop(1, 'rgba(28, 52, 20, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  });

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const sharedLeafMat = new THREE.MeshStandardMaterial({
  map: makeLeafClusterTexture(),
  alphaTest: 0.35,
  side: THREE.DoubleSide,
  roughness: 0.9,
  metalness: 0.0,
});

// Lighting
scene.add(new THREE.HemisphereLight(0xdbeafe, 0x3b4d33, 0.9));
const sun = new THREE.DirectionalLight(0xfff4de, 1.75);
sun.position.set(18, 30, 16);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
sun.shadow.bias = -0.0005;
scene.add(sun);

const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.35);
rimLight.position.set(-16, 12, -25);
scene.add(rimLight);

// --- Track & Backdrop ---
const LANE_WIDTH = 2.8;
const TRACK_LEN = 150;

const ground = new THREE.Mesh(
  new THREE.BoxGeometry(10.5, 0.6, TRACK_LEN),
  new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.88, metalness: 0.04 })
);
ground.position.set(0, -0.3, -45);
ground.receiveShadow = true;
scene.add(ground);

[-5.35, 5.35].forEach(x => {
  const curb = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, TRACK_LEN), stdMat(0xb8bec6, 0.88, 0.02));
  curb.position.set(x, -0.06, -45);
  scene.add(curb);
});

[-6.7, 6.7].forEach(x => {
  const walk = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.36, TRACK_LEN), stdMat(0x8a9199, 0.92, 0.02));
  walk.position.set(x, -0.14, -45);
  scene.add(walk);
});

[-12.5, 12.5].forEach(x => {
  const grass = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.4, TRACK_LEN), stdMat(0x3b5d2b, 0.96, 0.0));
  grass.position.set(x, -0.26, -45);
  scene.add(grass);
});

const domeGroup = new THREE.Group();
const domeBase = new THREE.Mesh(new THREE.BoxGeometry(24, 10, 12), stdMat(0xd6d3cd, 0.85, 0.05));
domeBase.position.y = 5;
const domeTrim = new THREE.Mesh(new THREE.BoxGeometry(24.4, 0.8, 12.4), stdMat(0x475569, 0.75, 0.15));
domeTrim.position.y = 9.8;
const domeTop = new THREE.Mesh(
  new THREE.SphereGeometry(9.2, 28, 18, 0, Math.PI * 2, 0, Math.PI / 2),
  stdMat(0x355c7d, 0.78, 0.1)
);
domeTop.position.y = 10;
domeGroup.add(domeBase, domeTrim, domeTop);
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

new GLTFLoader().load(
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
    model.traverse(obj => {
      if (obj.isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });
    player.add(model);

    if (gltf.animations?.length) {
      mixer = new THREE.AnimationMixer(model);
      gltf.animations.forEach(clip => { actions[clip.name] = mixer.clipAction(clip); });
      playAnim(isRunning ? ['HumanArmature|Man_Run', 'Man_Run', gltf.animations[0].name] : ['HumanArmature|Man_Idle', 'Man_Idle', gltf.animations[0].name]);
    }
  },
  undefined,
  err => console.error('GLB load failed:', err)
);

// --- Chasing Teacher ---
const chaser = new THREE.Group();
scene.add(chaser);

const chaserCoatMat = new THREE.MeshStandardMaterial({ color: 0x3b82f6, roughness: 0.55, metalness: 0.1 });
const chaserTorso = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.44, 1.15, 10), chaserCoatMat);
chaserTorso.position.y = 1.48;
chaserTorso.castShadow = true;

const chaserCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.32, 0.22, 10), stdMat(0xf8fafc, 0.7, 0.05));
chaserCollar.position.y = 2.08;

const chaserLegMat = stdMat(0x1e293b, 0.8, 0.1);
const chaserLegLPivot = new THREE.Group();
chaserLegLPivot.position.set(-0.2, 0.96, 0);
const chaserLegLMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.68, 4, 8), chaserLegMat);
chaserLegLMesh.position.y = -0.46;
chaserLegLPivot.add(chaserLegLMesh);

const chaserLegRPivot = new THREE.Group();
chaserLegRPivot.position.set(0.2, 0.96, 0);
const chaserLegRMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.68, 4, 8), chaserLegMat);
chaserLegRMesh.position.y = -0.46;
chaserLegRPivot.add(chaserLegRMesh);

const chaserArmLPivot = new THREE.Group();
chaserArmLPivot.position.set(-0.5, 1.92, 0);
const chaserArmLMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.095, 0.58, 4, 8), chaserCoatMat);
chaserArmLMesh.position.y = -0.36;
chaserArmLPivot.add(chaserArmLMesh);

const chaserArmRPivot = new THREE.Group();
chaserArmRPivot.position.set(0.5, 1.92, 0);
const chaserArmRMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.095, 0.58, 4, 8), chaserCoatMat);
chaserArmRMesh.position.y = -0.36;
chaserArmRPivot.add(chaserArmRMesh);

const chaserHeadGroup = new THREE.Group();
chaserHeadGroup.position.set(0, 2.48, 0);
const chaserHeadSphere = new THREE.Mesh(new THREE.SphereGeometry(0.36, 16, 14), stdMat(0xe2b899, 0.72, 0.02));
const faceTextureCache = new Map();
const chaserFaceMat = new THREE.MeshBasicMaterial({ transparent: true, side: THREE.DoubleSide });
const chaserBadge = new THREE.Mesh(new THREE.CircleGeometry(0.32, 24), chaserFaceMat);
chaserBadge.position.set(0, 0.02, 0.37);
const chaserRing = new THREE.Mesh(
  new THREE.RingGeometry(0.31, 0.36, 24),
  new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide })
);
chaserRing.position.set(0, 0.02, 0.375);
chaserHeadGroup.add(chaserHeadSphere, chaserBadge, chaserRing);

chaser.add(chaserTorso, chaserCollar, chaserLegLPivot, chaserLegRPivot, chaserArmLPivot, chaserArmRPivot, chaserHeadGroup);
chaser.scale.setScalar(0.92);
chaser.position.set(1.05, 0, 5.4);

// Superpower VFX Meshes
const laserBeam = new THREE.Mesh(
  new THREE.CylinderGeometry(0.07, 0.07, 1, 8),
  new THREE.MeshBasicMaterial({ color: 0xff1e42, transparent: true, opacity: 0.85 })
);
laserBeam.rotation.x = Math.PI / 2;
laserBeam.visible = false;
scene.add(laserBeam);

const chalkCloud = new THREE.Mesh(
  new THREE.SphereGeometry(2.6, 14, 12),
  new THREE.MeshBasicMaterial({ color: 0xd1fae5, transparent: true, opacity: 0.45 })
);
chalkCloud.visible = false;
scene.add(chalkCloud);

let laserTimer = 0;
let chalkCloudTimer = 0;
let volleyTimer = 0;
let chaserFollowX = 0;
let cameraShakeTimer = 0;
let cameraShakePower = 0;
let runShield = 0;

const bombs = [];
const volleyOrbs = [];
const obstacles = [];
const coinMeshes = [];
const sceneryProps = [];

function syncChaserToStaff(staff) {
  chaserCoatMat.color.setHex(staff.color);
  if (faceTextureCache.has(staff.id)) {
    chaserFaceMat.map = faceTextureCache.get(staff.id);
    chaserFaceMat.needsUpdate = true;
    chaserBadge.visible = true;
    chaserRing.visible = true;
    return;
  }
  textureLoader.load(
    staff.face,
    tex => {
      tex.colorSpace = THREE.SRGBColorSpace;
      faceTextureCache.set(staff.id, tex);
      chaserFaceMat.map = tex;
      chaserFaceMat.needsUpdate = true;
      chaserBadge.visible = true;
      chaserRing.visible = true;
    },
    undefined,
    () => {
      chaserBadge.visible = false;
      chaserRing.visible = false;
    }
  );
}

function spawnBomberBomb(targetLaneX) {
  const bomb = new THREE.Group();
  const sphere = new THREE.Mesh(new THREE.SphereGeometry(0.45, 14, 12), stdMat(0x18181b, 0.35, 0.7));
  const fuse = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.32, 6), stdMat(0xfacc15, 0.4, 0.2));
  fuse.position.y = 0.52;
  const spark = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), new THREE.MeshBasicMaterial({ color: 0xff5500 }));
  spark.position.y = 0.7;
  bomb.add(sphere, fuse, spark);
  bomb.position.set(targetLaneX, 2.2, -62);
  scene.add(bomb);
  bombs.push({ mesh: bomb, vy: -4 });
}

function triggerKataShockwave() {
  cameraShakeTimer = 0.35;
  cameraShakePower = 0.3;
  speed = Math.min(44, speed + 3);
  for (let i = obstacles.length - 1; i >= 0; i--) {
    const obs = obstacles[i];
    if (obs.position.z < 0 && obs.position.z > -32 && Math.abs(obs.position.x - player.position.x) < 1.8) {
      scene.remove(obs);
      obstacles.splice(i, 1);
    }
  }
}

function triggerPhysicsVolley() {
  volleyTimer = 1.6;
  const orb = new THREE.Mesh(volleyOrbGeo, volleyOrbMat);
  orb.position.set(chaser.position.x, 1.8, chaser.position.z - 1.5);
  scene.add(orb);
  volleyOrbs.push({ mesh: orb, life: 1.4 });
}

function triggerChalkCloud() {
  chalkCloudTimer = 1.8;
  chalkCloud.position.set(player.position.x, 1.4, -22);
  chalkCloud.visible = true;
}

let dialogueTimer = 0;
function showCallout(staff, eventKey = 'chase') {
  const power = SUPERPOWERS[staff.id] || SUPERPOWERS.kata;
  const jsonPool = dialogues[staff.id]?.[eventKey];
  const powerPool = power.lines[eventKey] || power.lines.chase;
  const pool = Array.isArray(jsonPool) && jsonPool.length ? jsonPool : powerPool;
  const line = pool[Math.floor(Math.random() * pool.length)] || `${staff.name}: Stop right there!`;

  dialogueName.textContent = `${staff.name} • ${power.tag}`;
  dialogueText.textContent = line;
  dialogueFace.src = staff.face;
  dialogueFace.onerror = () => { dialogueFace.style.visibility = 'hidden'; };
  dialogueFace.onload = () => { dialogueFace.style.visibility = 'visible'; };
  dialogueBox.style.borderColor = power.border;
  dialogueBox.classList.remove('hidden');
  dialogueTimer = power.duration;

  if (!isRunning) return;
  if (staff.id === 'kata') triggerKataShockwave();
  else if (staff.id === 'bagha') laserTimer = 0.65, (laserBeam.visible = true);
  else if (staff.id === 'bomber') spawnBomberBomb(lane * LANE_WIDTH);
  else if (staff.id === 'john') triggerPhysicsVolley();
  else if (staff.id === 'doremon_bata') triggerChalkCloud();
}

// --- Game State ---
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
let sceneryTimer = 0;
let calloutCooldown = 5;

if (renderer) {
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); isRunning = false; });
  canvas.addEventListener('webglcontextrestored', () => renderer.setSize(window.innerWidth, window.innerHeight));
}

renderStaffPicker();
renderShopButtons();
syncChaserToStaff(pickStaff());

function createTree() {
  const tree = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.34, 2.8, 8), stdMat(0x523a28, 0.95, 0.0));
  trunk.position.y = 1.4;
  tree.add(trunk);

  const cardGeo = new THREE.PlaneGeometry(3.8, 3.6);
  [0, Math.PI * 0.33, Math.PI * 0.66].forEach((rotY, idx) => {
    const card = new THREE.Mesh(cardGeo, sharedLeafMat);
    card.position.set((idx - 1) * 0.25, 3.55 + (idx === 1 ? 0.35 : 0), 0);
    card.rotation.y = rotY + (Math.random() - 0.5) * 0.3;
    tree.add(card);
  });

  const s = 0.85 + Math.random() * 0.35;
  tree.scale.set(s, s, s);
  return tree;
}

function createLampPost(side) {
  const post = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 5.6, 10), stdMat(0x334155, 0.5, 0.65));
  pole.position.y = 2.8;
  const arm = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.15, 0.15), stdMat(0x475569, 0.5, 0.65));
  arm.position.set(side * -0.7, 5.55, 0);
  const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.16, 0.28), stdMat(0xfffbeb, 0.2, 0.1));
  bulb.position.set(side * -1.25, 5.44, 0);
  post.add(pole, arm, bulb);
  return post;
}

function spawnSceneryRow() {
  [-1, 1].forEach(side => {
    const useLamp = Math.random() < 0.35;
    const prop = useLamp ? createLampPost(side) : createTree();
    prop.position.set(useLamp ? side * 6.2 : side * (9.2 + Math.random() * 3.0), 0, -94);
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

function createSchoolObstacle(kind, staff) {
  const group = new THREE.Group();
  let minY = 0, maxY = 1.5;

  if (kind === 'bag') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.05, 0.9), stdMat(staff.color, 0.65, 0.08));
    body.position.y = 0.525;
    group.add(body);
    minY = 0; maxY = 1.25;
  } else if (kind === 'cone') {
    [-0.55, 0.55].forEach(x => {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.28, 1.1, 12), stdMat(0xf97316, 0.55, 0.05));
      cone.position.set(x, 0.65, 0);
      group.add(cone);
    });
    minY = 0; maxY = 1.2;
  } else if (kind === 'shutter') {
    const board = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.05, 0.38), stdMat(staff.color, 0.45, 0.15));
    board.position.y = 2.45;
    group.add(board);
    minY = 1.9; maxY = 3.1;
  } else {
    const wood = stdMat(0x92400e, 0.8, 0.05);
    const top1 = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.18, 1.2), wood);
    top1.position.y = 1.05;
    const top2 = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.18, 1.1), wood);
    top2.position.y = 2.05;
    group.add(top1, top2);
    minY = 0; maxY = 2.25;
  }

  group.userData = { type: 'obstacle', kind, staff, minY, maxY };
  return group;
}

function resetGame() {
  obstacles.forEach(o => scene.remove(o));
  coinMeshes.forEach(c => scene.remove(c));
  bombs.forEach(b => scene.remove(b.mesh));
  volleyOrbs.forEach(o => scene.remove(o.mesh));
  obstacles.length = coinMeshes.length = bombs.length = volleyOrbs.length = 0;

  laserTimer = chalkCloudTimer = volleyTimer = cameraShakeTimer = 0;
  laserBeam.visible = chalkCloud.visible = false;
  camera.position.x = 0;

  lane = targetX = chaserFollowX = yVel = score = coins = 0;
  player.position.set(0, 0, 0);
  player.scale.set(1, 1, 1);
  chaser.position.set(1.05, 0, 5.4);
  isJumping = false;
  slideTimer = 0;
  speed = 22;
  spawnTimer = 0.7;
  sceneryTimer = 0;
  calloutCooldown = 3.5;

  scoreVal.textContent = '0';
  coinsVal.textContent = String(saveData.totalCoins);
  dialogueBox.classList.add('hidden');
  playAnim(['HumanArmature|Man_Idle', 'Man_Idle']);
}

function startGame() {
  resetGame();
  runShield = saveData.upgrades.shieldLevel > 0 ? 1 : 0;
  const activeStaff = pickStaff();
  syncChaserToStaff(activeStaff);
  isRunning = true;
  startScreen.classList.add('hidden');
  gameoverScreen.classList.add('hidden');
  hud.classList.remove('hidden');
  playAnim(['HumanArmature|Man_Run', 'Man_Run']);
  duckBgm(false);
  startBgm();
  showCallout(activeStaff, 'start');
}

function handleHit(obstacleToRemove = null) {
  if (runShield > 0) {
    runShield -= 1;
    cameraShakeTimer = 0.22;
    cameraShakePower = 0.2;
    if (obstacleToRemove) {
      scene.remove(obstacleToRemove);
      const idx = obstacles.indexOf(obstacleToRemove);
      if (idx !== -1) obstacles.splice(idx, 1);
    }
    return false;
  }
  endGame();
  return true;
}

function endGame() {
  if (!isRunning) return;
  isRunning = false;
  duckBgm(true);
  laserBeam.visible = chalkCloud.visible = false;

  const caughtStaff = pickStaff();
  syncChaserToStaff(caughtStaff);
  chaser.position.set(player.position.x + 0.45, 0, player.position.z + 2.3);
  showCallout(caughtStaff, 'gameover');
  playAnim(['HumanArmature|Man_Death', 'Man_Death'], true);
  if (navigator.vibrate) navigator.vibrate(140);

  const roundedScore = Math.floor(score);
  if (roundedScore > saveData.bestScore) saveData.bestScore = roundedScore;
  saveData.totalCoins += coins;
  persistSave();

  finalScore.textContent = roundedScore;
  finalCoins.textContent = coins;
  finalBest.textContent = saveData.bestScore;
  bestVal.textContent = saveData.bestScore;
  coinsVal.textContent = saveData.totalCoins;
  renderShopButtons();

  hud.classList.add('hidden');
  gameoverScreen.classList.remove('hidden');
}

const OBSTACLE_KINDS = ['bag', 'cone', 'shutter', 'desk'];

function spawnWave() {
  const chosenLane = Math.floor(Math.random() * 3) - 1;
  const staff = pickStaff();
  const kind = OBSTACLE_KINDS[Math.floor(Math.random() * OBSTACLE_KINDS.length)];

  const obs = createSchoolObstacle(kind, staff);
  obs.position.set(chosenLane * LANE_WIDTH, 0, -74);
  scene.add(obs);
  obstacles.push(obs);

  const coinLane = chosenLane + 1 > 1 ? -1 : chosenLane + 1;
  for (let i = 0; i < 3; i++) {
    const coin = new THREE.Mesh(coinGeo, coinMat);
    coin.rotation.x = Math.PI / 2;
    coin.position.set(coinLane * LANE_WIDTH, 1.1, -69 - i * 2.6);
    scene.add(coin);
    coinMeshes.push(coin);
  }
}

function moveLane(dir) {
  if (!isRunning) return;
  startBgm();
  lane = Math.max(-1, Math.min(1, lane + dir));
  targetX = lane * LANE_WIDTH;
}

function jump() {
  if (!isRunning || isJumping) return;
  startBgm();
  isJumping = true;
  yVel = 13.8;
  slideTimer = 0;
  player.scale.set(0.9, 1.15, 0.9);
  playAnim(['HumanArmature|Man_Jump', 'Man_Jump'], true);
}

function slide() {
  if (!isRunning || slideTimer > 0) return;
  startBgm();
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
  if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 28) moveLane(dx > 0 ? 1 : -1);
  else if (Math.abs(dy) > 28) (dy < 0 ? jump() : slide());
}, { passive: true });

playBtn.addEventListener('click', startGame);
retryBtn.addEventListener('click', startGame);
menuBtn?.addEventListener('click', () => {
  bgmAudio.pause();
  bgmAudio.currentTime = 0;
  resetGame();
  renderStaffPicker();
  renderShopButtons();
  syncChaserToStaff(pickStaff());
  gameoverScreen.classList.add('hidden');
  startScreen.classList.remove('hidden');
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  if (renderer) renderer.setSize(window.innerWidth, window.innerHeight);
});

const clock = new THREE.Clock();
const _laserStart = new THREE.Vector3();
const _laserEnd = new THREE.Vector3();

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const elapsed = clock.elapsedTime;
  if (mixer) mixer.update(dt);

  chaserFollowX = THREE.MathUtils.lerp(chaserFollowX, player.position.x + 1.05, Math.min(1, dt * 6.5));
  chaser.position.x = THREE.MathUtils.lerp(chaser.position.x, chaserFollowX, dt * 9);

  if (isRunning) {
    const swing = Math.sin(elapsed * 14) * 0.65;
    chaserLegLPivot.rotation.x = chaserArmRPivot.rotation.x = swing;
    chaserLegRPivot.rotation.x = chaserArmLPivot.rotation.x = -swing;
  } else {
    chaserLegLPivot.rotation.x = chaserLegRPivot.rotation.x = chaserArmLPivot.rotation.x = chaserArmRPivot.rotation.x = 0;
  }

  if (cameraShakeTimer > 0) {
    cameraShakeTimer -= dt;
    camera.position.x = (Math.random() - 0.5) * cameraShakePower;
  } else {
    camera.position.x = THREE.MathUtils.lerp(camera.position.x, 0, dt * 10);
  }

  if (laserTimer > 0) {
    laserTimer -= dt;
    _laserStart.set(chaser.position.x, 2.35, chaser.position.z - 0.2);
    _laserEnd.set(player.position.x, player.position.y + 1.6, player.position.z);
    const dist = _laserStart.distanceTo(_laserEnd);
    laserBeam.scale.set(1, Math.max(0.1, dist), 1);
    laserBeam.position.copy(_laserStart).lerp(_laserEnd, 0.5);
    laserBeam.lookAt(_laserEnd);
    laserBeam.rotateX(Math.PI / 2);
    if (laserTimer <= 0) laserBeam.visible = false;
  }

  if (chalkCloudTimer > 0) {
    chalkCloudTimer -= dt;
    chalkCloud.position.z += speed * 0.45 * dt;
    chalkCloud.rotation.y += dt * 1.5;
    if (chalkCloudTimer <= 0) chalkCloud.visible = false;
  }

  for (let i = volleyOrbs.length - 1; i >= 0; i--) {
    const o = volleyOrbs[i];
    o.life -= dt;
    o.mesh.position.z -= speed * 1.4 * dt;
    o.mesh.position.y = 1.6 + Math.sin(elapsed * 12 + i) * 0.4;
    if (o.life <= 0) {
      scene.remove(o.mesh);
      volleyOrbs.splice(i, 1);
    }
  }

  if (dialogueTimer > 0) {
    dialogueTimer -= dt;
    if (dialogueTimer <= 0) dialogueBox.classList.add('hidden');
  }

  if (isRunning) {
    const spawnPace = chalkCloudTimer > 0 ? 1.25 : 1;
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
        yVel = 0;
        isJumping = false;
        player.scale.set(1, 1, 1);
        playAnim(['HumanArmature|Man_Run', 'Man_Run']);
      }
    }

    if (slideTimer > 0) {
      slideTimer -= dt;
      if (slideTimer <= 0) player.scale.set(1, 1, 1);
    }

    const playerMinY = player.position.y;
    const playerMaxY = player.position.y + (slideTimer > 0 ? 1.55 : 2.9);

    spawnTimer -= dt * spawnPace;
    if (spawnTimer <= 0) {
      spawnWave();
      spawnTimer = Math.max(0.75, 1.55 - (speed - 22) * 0.025);
    }

    sceneryTimer -= dt;
    if (sceneryTimer <= 0) {
      spawnSceneryRow();
      sceneryTimer = 0.55;
    }

    calloutCooldown -= dt;
    if (calloutCooldown <= 0) {
      const nextStaff = pickStaff();
      syncChaserToStaff(nextStaff);
      showCallout(nextStaff, 'chase');
      calloutCooldown = 5 + Math.random() * 4;
    }

    for (let i = sceneryProps.length - 1; i >= 0; i--) {
      const prop = sceneryProps[i];
      prop.position.z += speed * dt;
      if (prop.position.z > 18) {
        scene.remove(prop);
        sceneryProps.splice(i, 1);
      }
    }

    for (let i = obstacles.length - 1; i >= 0; i--) {
      const obs = obstacles[i];
      obs.position.z += speed * dt;
      const dx = Math.abs(obs.position.x - player.position.x);
      const dz = Math.abs(obs.position.z - player.position.z);
      if (dx < 1.15 && dz < 0.95) {
        const { minY, maxY } = obs.userData;
        if (playerMaxY > minY && playerMinY < maxY) {
          if (handleHit(obs)) break;
        }
      }
      if (obs.position.z > 14) {
        scene.remove(obs);
        obstacles.splice(i, 1);
      }
    }

    const magnetLvl = saveData.upgrades.magnetLevel || 0;
    const volleyActive = volleyTimer > 0;

    for (let i = coinMeshes.length - 1; i >= 0; i--) {
      const coin = coinMeshes[i];
      coin.position.z += speed * dt;
      coin.rotation.z += dt * 4.5;

      if ((magnetLvl > 0 && coin.position.z > -12 - magnetLvl * 4) || (volleyActive && coin.position.z > -22)) {
        coin.position.x = THREE.MathUtils.lerp(coin.position.x, player.position.x, dt * 6);
        coin.position.y = THREE.MathUtils.lerp(coin.position.y, player.position.y + 1.1, dt * 6);
      }

      const dx = Math.abs(coin.position.x - player.position.x);
      const dz = Math.abs(coin.position.z - player.position.z);
      const dy = Math.abs(coin.position.y - (player.position.y + 1.1));
      if (dx < 1.25 && dz < 1.25 && dy < 1.5) {
        coins += 1;
        coinsVal.textContent = String(saveData.totalCoins + coins);
        scene.remove(coin);
        coinMeshes.splice(i, 1);
        continue;
      }
      if (coin.position.z > 14) {
        scene.remove(coin);
        coinMeshes.splice(i, 1);
      }
    }

    for (let i = bombs.length - 1; i >= 0; i--) {
      const b = bombs[i];
      b.mesh.position.z += speed * 1.15 * dt;
      b.vy -= 18 * dt;
      b.mesh.position.y += b.vy * dt;
      if (b.mesh.position.y < 0.45) {
        b.mesh.position.y = 0.45;
        b.vy = Math.abs(b.vy) * 0.45;
      }
      const dx = Math.abs(b.mesh.position.x - player.position.x);
      const dz = Math.abs(b.mesh.position.z - player.position.z);
      if (dx < 1.0 && dz < 1.0 && player.position.y < 1.4) {
        scene.remove(b.mesh);
        bombs.splice(i, 1);
        if (handleHit(null)) break;
        continue;
      }
      if (b.mesh.position.z > 14) {
        scene.remove(b.mesh);
        bombs.splice(i, 1);
      }
    }
  }

  if (renderer) renderer.render(scene, camera);
}

animate();

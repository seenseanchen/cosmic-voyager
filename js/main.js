// 主遊戲控制器：整合太陽系 ⇄ 銀河系局部星區雙尺度物理、黑洞事件視界與重力彈弓、入軌掃描、探測器投放、三合一動態 NASA 影片圖鑑
import { PROBE_TYPES } from './solarData.js';
import { HELIOPAUSE_RADIUS } from './galacticData.js';
import {
  createInitialBodies,
  createGalacticBodies,
  createAsteroidBelt,
  updateCelestialBodiesAtTime,
  updateGalacticBodiesAtTime,
  spawnInterstellarComet,
  stepComet,
  computeGravityAt,
  placeShipInOrbit,
  predictTrajectory,
} from './physics.js';
import { CosmicRenderer } from './renderer.js';
import { SpaceAudio } from './audio.js';
import { MISSIONS, UPGRADE_DEFS } from './missions.js';
import { DynamicCodexController } from './codexLab.js';

// Modern Web Guidance Fallback: 支援未原生實作 <dialog closedby="any"> 的瀏覽器點擊背景關閉
function installDialogClosedByFallback() {
  if (!('closedBy' in HTMLDialogElement.prototype)) {
    const isOutside = (e, dialog) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    for (const dialog of document.querySelectorAll('dialog[closedby="any"]')) {
      let pressedOutside = false;
      dialog.addEventListener('pointerdown', (e) => {
        if (e.target === dialog) pressedOutside = isOutside(e, dialog);
        else pressedOutside = false;
      });
      dialog.addEventListener('pointerup', (e) => {
        if (pressedOutside && e.target === dialog && isOutside(e, dialog)) {
          dialog.close();
        }
        pressedOutside = false;
      });
    }
  }
}

installDialogClosedByFallback();

const canvas = document.getElementById('spaceCanvas');
const minimapCanvas = document.getElementById('minimapCanvas');
const renderer = new CosmicRenderer(canvas, minimapCanvas);
const audio = new SpaceAudio();

// 遊戲核心狀態
const state = {
  sector: 'solar', // 'solar' (太陽系行星尺度) | 'galactic' (銀河系局部恆星區尺度)
  simTime: 0,
  timeWarp: 1,
  pausedForRecovery: false,
  hoveringInteractPanel: false,

  showGravityGrid: true,
  showTrajectory: true,

  sciencePoints: 50,
  missionIndex: 0,
  slingshotCount: 0,

  upgrades: {
    thruster: 0,
    fuelTank: 0,
    shield: 0,
    scanner: 0,
  },

  bodies: createInitialBodies(),
  galacticBodies: createGalacticBodies(),
  asteroids: createAsteroidBelt(210),
  comet: null,
  cometRespawnTimer: 0,

  // 掃描與探測紀錄（全宇宙共 18 個天體：太陽系 12 + 銀河星區 6）
  scanProgress: new Map(),
  scannedBodies: new Set(['earth']),
  earthScanRewarded: false,
  probedBodies: new Set(),
  probeFeedbackByBody: new Map(),

  checkpointBodyId: 'earth',
  galacticCheckpointId: 'solar_beacon',

  ship: {
    x: 430,
    y: 0,
    vx: 0,
    vy: 21,
    angle: 0,
    fuel: 100,
    maxFuel: 100,
    hull: 100,
    maxHull: 100,
    thrusting: false,
    retroActive: false,
    heatWarning: false,
  },

  dominantBody: null,
  nearestBody: null,
  nearestDist: Infinity,
  latchedInteractBody: null,
  activeScanningBody: null,

  soiTracker: null,

  aiming: {
    active: false,
    startX: 0,
    startY: 0,
    dvx: 0,
    dvy: 0,
    magnitude: 0,
    fuelCost: 0,
  },

  solarStorm: {
    nextTimer: 75,
    warning: false,
    countdown: 0,
    waveActive: false,
    waveRadius: 60,
    hitShipThisWave: false,
    intensity: 1,
  },

  predictedPath: [],
  predictedSlingshotGain: 0,
  predictedSlingshotPoint: null,
  targetBodyId: 'moon',
};

// 初始化天體貼圖、位置與飛船近地軌道
renderer.buildPlanetTextures(state.bodies);
updateCelestialBodiesAtTime(state.bodies, 0);
updateGalacticBodiesAtTime(state.galacticBodies, 0);
const earthBody = state.bodies.find((b) => b.id === 'earth');
placeShipInOrbit(state.ship, earthBody);
renderer.camera.x = state.ship.x;
renderer.camera.y = state.ship.y;
state.comet = spawnInterstellarComet(-0.78);

// DOM 參照
const el = {
  fuelText: document.getElementById('fuelText'),
  fuelBar: document.getElementById('fuelBar'),
  hullText: document.getElementById('hullText'),
  hullBar: document.getElementById('hullBar'),
  speedReadout: document.getElementById('speedReadout'),
  soiReadout: document.getElementById('soiReadout'),
  spReadout: document.getElementById('spReadout'),
  cameraModeSelect: document.getElementById('cameraModeSelect'),
  btnSwitchSector: document.getElementById('btnSwitchSector'),
  btnAudio: document.getElementById('btnAudio'),
  btnHelp: document.getElementById('btnHelp'),

  missionChapter: document.getElementById('missionChapter'),
  missionReward: document.getElementById('missionReward'),
  missionTitle: document.getElementById('missionTitle'),
  missionDesc: document.getElementById('missionDesc'),
  missionTip: document.getElementById('missionTip'),

  stormBanner: document.getElementById('stormBanner'),
  toastStack: document.getElementById('toastStack'),

  planetInteractPanel: document.getElementById('planetInteractPanel'),
  interactName: document.getElementById('interactName'),
  interactCategory: document.getElementById('interactCategory'),
  interactDist: document.getElementById('interactDist'),
  scanPctText: document.getElementById('scanPctText'),
  scanBarFill: document.getElementById('scanBarFill'),
  scanNote: document.getElementById('scanNote'),
  probeButtonsContainer: document.getElementById('probeButtonsContainer'),
  probeFeedback: document.getElementById('probeFeedback'),
  btnPortalToSolar: document.getElementById('btnPortalToSolar'),
  btnOpenBodyCodex: document.getElementById('btnOpenBodyCodex'),

  btnToggleGrid: document.getElementById('btnToggleGrid'),
  btnToggleTraj: document.getElementById('btnToggleTraj'),
  btnRetroBurn: document.getElementById('btnRetroBurn'),
  btnCodex: document.getElementById('btnCodex'),
  codexCountBadge: document.getElementById('codexCountBadge'),
  btnUpgrades: document.getElementById('btnUpgrades'),
  btnCheckpoint: document.getElementById('btnCheckpoint'),

  btnZoomIn: document.getElementById('btnZoomIn'),
  btnZoomOut: document.getElementById('btnZoomOut'),
  zoomLabel: document.getElementById('zoomLabel'),

  recoveryOverlay: document.getElementById('recoveryOverlay'),
  recoveryTitle: document.getElementById('recoveryTitle'),
  recoveryDesc: document.getElementById('recoveryDesc'),
  btnRespawnCheckpoint: document.getElementById('btnRespawnCheckpoint'),
  btnRespawnEarth: document.getElementById('btnRespawnEarth'),

  codexDialog: document.getElementById('codexDialog'),
  codexNavList: document.getElementById('codexNavList'),
  codexDetailPane: document.getElementById('codexDetailPane'),

  upgradesDialog: document.getElementById('upgradesDialog'),
  dialogSpLabel: document.getElementById('dialogSpLabel'),
  upgradesGrid: document.getElementById('upgradesGrid'),

  briefingDialog: document.getElementById('briefingDialog'),
};

const codexController = new DynamicCodexController(
  el.codexDialog,
  el.codexNavList,
  el.codexDetailPane,
  renderer
);

function isAnyDialogOpen() {
  return el.codexDialog.open || el.upgradesDialog.open || el.briefingDialog.open;
}

function showToast(msg, variant = 'normal', durationMs = 4600) {
  const div = document.createElement('div');
  div.className = `toast-banner ${variant}`;
  div.textContent = msg;
  el.toastStack.appendChild(div);
  while (el.toastStack.children.length > 3) {
    el.toastStack.firstElementChild.remove();
  }
  setTimeout(() => {
    if (div.parentElement) div.remove();
  }, durationMs);
}

function getShipCaps() {
  const u = state.upgrades;
  return {
    thrustMultiplier: 1 + u.thruster * 0.22,
    fuelEfficiency: 1 + u.thruster * 0.16,
    maxFuel: 100 + u.fuelTank * 35,
    solarTrickle: 0.35 + u.fuelTank * 0.55,
    maxHull: 100 + u.shield * 35,
    damageResistance: 1 - u.shield * 0.17,
    scanRangeMult: 1 + u.scanner * 0.15,
    scanSpeedMult: 1 + u.scanner * 0.28,
  };
}

function syncShipMaxCaps() {
  const caps = getShipCaps();
  state.ship.maxFuel = caps.maxFuel;
  state.ship.maxHull = caps.maxHull;
}

// 太陽系 ⇄ 銀河系局部星區 無縫曲速切換！
function updateCameraSelectForSector() {
  if (state.sector === 'solar') {
    el.cameraModeSelect.innerHTML = `
      <option value="ship">🚀 視角：追蹤探測船</option>
      <option value="inner">☀️ 視角：內太陽系全景</option>
      <option value="system">🌌 視角：全太陽系＆太陽風層頂</option>
      <option value="comet">☄️ 視角：追蹤外星系彗星</option>
    `;
    el.btnSwitchSector.textContent = '🌌 前往銀河星區 (M)';
  } else {
    el.cameraModeSelect.innerHTML = `
      <option value="ship">🚀 視角：追蹤探測船</option>
      <option value="galactic_all">🌌 視角：銀河局部星區全景</option>
      <option value="black_hole">🕳️ 視角：聚焦蓋亞 BH1 黑洞</option>
    `;
    el.btnSwitchSector.textContent = '☀️ 返回太陽系星圖 (M)';
  }
}

function switchSector(targetSector, customMsg = null) {
  if (state.sector === targetSector) return;
  audio.resumeIfNeeded();
  state.sector = targetSector;
  state.soiTracker = null;
  state.latchedInteractBody = null;
  state.activeScanningBody = null;
  el.planetInteractPanel.hidden = true;
  el.stormBanner.hidden = true;

  syncShipMaxCaps();
  state.ship.fuel = state.ship.maxFuel;
  state.ship.hull = state.ship.maxHull;

  renderer.triggerWarpFlash();
  audio.playSlingshotBoost();
  updateCameraSelectForSector();

  if (targetSector === 'galactic') {
    const beacon = state.galacticBodies.find((b) => b.id === 'solar_beacon');
    state.scannedBodies.add('solar_beacon');
    state.ship.x = beacon.x + 62;
    state.ship.y = beacon.y - 26;
    state.ship.vx = 17.5;
    state.ship.vy = -6.5;
    state.ship.angle = Math.atan2(state.ship.vy, state.ship.vx);
    renderer.camera.mode = 'ship';
    renderer.camera.x = state.ship.x;
    renderer.camera.y = state.ship.y;
    setZoom(0.62);
    showToast(
      customMsg || '🌌 已跨越太陽風層頂進入【銀河系獵戶座旋臂・局部星區】！前方可探索南門二三合星、獵戶座星雲與蓋亞 BH1 黑洞！',
      'gold',
      6000
    );
  } else {
    const cp = state.bodies.find((b) => b.id === state.checkpointBodyId) || earthBody;
    placeShipInOrbit(state.ship, cp);
    renderer.camera.mode = 'ship';
    renderer.camera.x = state.ship.x;
    renderer.camera.y = state.ship.y;
    setZoom(0.95);
    showToast(customMsg || `☀️ 已曲速折返太陽系【${cp.name}】安全軌道，推進劑與防熱護盾已補滿！`, 'normal', 4800);
  }

  checkMissionProgress();
  updateHUD();
}

el.btnSwitchSector.addEventListener('click', () => {
  switchSector(state.sector === 'solar' ? 'galactic' : 'solar');
});

el.btnPortalToSolar.addEventListener('click', () => {
  switchSector('solar');
});

// 任務介面渲染與完成檢查
function renderMissionCard() {
  if (state.missionIndex >= MISSIONS.length) {
    el.missionChapter.textContent = '全宇宙制霸 GRAND MASTER';
    el.missionReward.textContent = '星際領航宗師';
    el.missionTitle.textContent = '自由探索：完成全太陽系與銀河系 18 天體大滿貫！';
    el.missionDesc.textContent = `目前已掃描 ${state.scannedBodies.size}/18 個天體、完成 ${state.probedBodies.size}/18 項實地探測。隨時打開【動態圖鑑】欣賞 NASA 實拍影片與重力實驗！`;
    el.missionTip.textContent = '挑戰看看在銀河星區利用「蓋亞 BH1 黑洞」做出極限重力彈弓，一舉彈射飛往蟹狀脈衝星！';
    state.targetBodyId = null;
    return;
  }

  const m = MISSIONS[state.missionIndex];
  el.missionChapter.textContent = `${m.chapter} / 0${MISSIONS.length}`;
  el.missionReward.textContent = `獎勵 +${m.reward} SP`;
  el.missionTitle.textContent = m.title;
  el.missionDesc.textContent = m.desc;
  el.missionTip.textContent = `💡 ${m.tip}`;
  state.targetBodyId = m.targetId;
}

function checkMissionProgress() {
  while (state.missionIndex < MISSIONS.length && MISSIONS[state.missionIndex].check(state)) {
    const current = MISSIONS[state.missionIndex];
    state.sciencePoints += current.reward;
    audio.playProbeSuccess();
    showToast(`🏆 完成【${current.title}】！獲得 +${current.reward} SP 科學點數！`, 'gold', 5400);
    state.missionIndex++;
  }
  renderMissionCard();
  updateHUD();
}

// 鍵盤與按鈕輸入管理
const keys = new Set();
let retroButtonHeld = false;

window.addEventListener('keydown', (e) => {
  if (isAnyDialogOpen()) return;

  const code = e.code;
  if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'KeyR'].includes(code)) {
    if (code === 'Space') e.preventDefault();
    keys.add(code);
    audio.resumeIfNeeded();
  } else if (code === 'KeyG') {
    toggleGravityGrid();
  } else if (code === 'KeyT') {
    toggleTrajectory();
  } else if (code === 'KeyC') {
    codexController.open(state);
  } else if (code === 'KeyU') {
    openUpgradesDialog();
  } else if (code === 'KeyM') {
    switchSector(state.sector === 'solar' ? 'galactic' : 'solar');
  } else if (code === 'Escape' && state.aiming.active) {
    state.aiming.active = false;
  }
});

window.addEventListener('keyup', (e) => {
  keys.delete(e.code);
});

// 滑鼠左鍵慢動作拉噴射向量 + 右鍵取消 + 滾輪縮放
canvas.addEventListener('pointerdown', (e) => {
  if (e.button === 2) {
    state.aiming.active = false;
    return;
  }
  if (e.button !== 0 || state.pausedForRecovery) return;
  audio.resumeIfNeeded();
  state.aiming.active = true;
  state.aiming.startX = e.clientX;
  state.aiming.startY = e.clientY;
  state.aiming.dvx = 0;
  state.aiming.dvy = 0;
  state.aiming.magnitude = 0;
  state.aiming.fuelCost = 0;
  canvas.setPointerCapture(e.pointerId);
});

canvas.addEventListener('pointermove', (e) => {
  if (!state.aiming.active) return;
  const dx = e.clientX - state.aiming.startX;
  const dy = e.clientY - state.aiming.startY;
  const rawDist = Math.hypot(dx, dy);

  const caps = getShipCaps();
  const maxDv = 16.5 * caps.thrustMultiplier;
  const dvMag = Math.min(maxDv, rawDist * 0.085);

  const costPerDv = 1.65 / caps.fuelEfficiency;
  const maxAffordableDv = state.ship.fuel / costPerDv;
  const clampedDv = Math.min(dvMag, maxAffordableDv);

  if (rawDist > 2) {
    state.aiming.dvx = (dx / rawDist) * clampedDv;
    state.aiming.dvy = (dy / rawDist) * clampedDv;
    state.aiming.magnitude = clampedDv;
    state.aiming.fuelCost = ((clampedDv * costPerDv) / state.ship.maxFuel) * 100;
  } else {
    state.aiming.dvx = 0;
    state.aiming.dvy = 0;
    state.aiming.magnitude = 0;
    state.aiming.fuelCost = 0;
  }
});

canvas.addEventListener('pointerup', () => {
  if (!state.aiming.active) return;
  state.aiming.active = false;

  if (state.aiming.magnitude >= 0.45 && state.ship.fuel > 0) {
    const caps = getShipCaps();
    const fuelUsed = state.aiming.magnitude * (1.65 / caps.fuelEfficiency);
    state.ship.vx += state.aiming.dvx;
    state.ship.vy += state.aiming.dvy;
    state.ship.angle = Math.atan2(state.aiming.dvy, state.aiming.dvx);
    state.ship.fuel = Math.max(0, state.ship.fuel - fuelUsed);

    if (state.soiTracker) {
      state.soiTracker.fuelDeltaV += state.aiming.magnitude;
    }

    for (let i = 0; i < 16; i++) {
      renderer.addExhaust(
        state.ship.x,
        state.ship.y,
        -state.aiming.dvx * 5,
        -state.aiming.dvy * 5,
        false
      );
    }
    audio.playBurnPulse();
  }

  state.aiming.dvx = 0;
  state.aiming.dvy = 0;
  state.aiming.magnitude = 0;
});

canvas.addEventListener('contextmenu', (e) => {
  e.preventDefault();
  state.aiming.active = false;
});

canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  const factor = e.deltaY < 0 ? 1.14 : 0.88;
  setZoom(renderer.camera.targetZoom * factor);
}, { passive: false });

function setZoom(z) {
  renderer.camera.targetZoom = Math.max(0.16, Math.min(2.4, z));
  el.zoomLabel.textContent = `${Math.round(renderer.camera.targetZoom * 100)}%`;
}

el.btnZoomIn.addEventListener('click', () => setZoom(renderer.camera.targetZoom * 1.22));
el.btnZoomOut.addEventListener('click', () => setZoom(renderer.camera.targetZoom * 0.82));

el.planetInteractPanel.addEventListener('pointerenter', () => {
  state.hoveringInteractPanel = true;
});
el.planetInteractPanel.addEventListener('pointerleave', () => {
  state.hoveringInteractPanel = false;
});

document.querySelectorAll('.seg-btn[data-warp]').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.seg-btn[data-warp]').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    state.timeWarp = parseFloat(btn.dataset.warp);
  });
});

el.cameraModeSelect.addEventListener('change', () => {
  const mode = el.cameraModeSelect.value;
  renderer.camera.mode = mode;
  if (mode === 'ship') setZoom(state.sector === 'galactic' ? 0.65 : 0.95);
  else if (mode === 'inner') setZoom(0.56);
  else if (mode === 'system') setZoom(0.2);
  else if (mode === 'comet') setZoom(0.68);
  else if (mode === 'galactic_all') setZoom(0.42);
  else if (mode === 'black_hole') setZoom(0.85);
});

el.btnAudio.addEventListener('click', () => {
  const on = audio.toggle();
  el.btnAudio.classList.toggle('active', on);
  el.btnAudio.textContent = on ? '🔊 音效' : '🔇 靜音';
});

el.btnHelp.addEventListener('click', () => {
  el.briefingDialog.showModal();
});

function toggleGravityGrid() {
  state.showGravityGrid = !state.showGravityGrid;
  el.btnToggleGrid.classList.toggle('active', state.showGravityGrid);
}

function toggleTrajectory() {
  state.showTrajectory = !state.showTrajectory;
  el.btnToggleTraj.classList.toggle('active', state.showTrajectory);
}

el.btnToggleGrid.addEventListener('click', toggleGravityGrid);
el.btnToggleTraj.addEventListener('click', toggleTrajectory);

el.btnRetroBurn.addEventListener('pointerdown', () => {
  audio.resumeIfNeeded();
  retroButtonHeld = true;
});
window.addEventListener('pointerup', () => {
  retroButtonHeld = false;
});

el.btnCodex.addEventListener('click', () => codexController.open(state));
el.btnOpenBodyCodex.addEventListener('click', () => {
  if (state.latchedInteractBody) {
    codexController.open(state, state.latchedInteractBody.id);
  }
});

el.btnUpgrades.addEventListener('click', () => openUpgradesDialog());

// 友善重試與檢查點補給（自動分辨太陽系或銀河星區）
function respawnInCurrentSector(useHome = false) {
  syncShipMaxCaps();
  state.ship.fuel = state.ship.maxFuel;
  state.ship.hull = state.ship.maxHull;
  state.pausedForRecovery = false;
  state.soiTracker = null;
  el.recoveryOverlay.hidden = true;
  renderer.camera.mode = 'ship';
  el.cameraModeSelect.value = 'ship';

  if (state.sector === 'galactic') {
    if (useHome) {
      switchSector('solar', '🌍 已曲速返回地球母港近地軌道，推進劑與護盾已補滿！');
      return;
    }
    const beacon = state.galacticBodies.find((b) => b.id === 'solar_beacon');
    state.ship.x = beacon.x + 62;
    state.ship.y = beacon.y - 26;
    state.ship.vx = 17.5;
    state.ship.vy = -6.5;
    state.ship.angle = Math.atan2(state.ship.vy, state.ship.vx);
    setZoom(0.62);
    showToast('🔄 已從【太陽系母港星際信標】重新出發，燃料與護盾補滿！');
  } else {
    const targetId = useHome ? 'earth' : state.checkpointBodyId;
    const target = state.bodies.find((b) => b.id === targetId) || earthBody;
    placeShipInOrbit(state.ship, target);
    setZoom(0.95);
    showToast(`🔄 已返回【${target.name}】安全軌道檢查點，燃料與防熱護盾已補滿！`);
  }
}

el.btnCheckpoint.addEventListener('click', () => respawnInCurrentSector(false));
el.btnRespawnCheckpoint.addEventListener('click', () => respawnInCurrentSector(false));
el.btnRespawnEarth.addEventListener('click', () => respawnInCurrentSector(true));

function triggerRecovery(title, desc) {
  state.pausedForRecovery = true;
  audio.setThrusting(false);
  audio.playProbeFail();
  const cpName =
    state.sector === 'galactic'
      ? '太陽系母港信標'
      : (state.bodies.find((b) => b.id === state.checkpointBodyId) || earthBody).name;
  el.recoveryTitle.textContent = title;
  el.recoveryDesc.textContent = `${desc}（你目前已獲得的所有科學點數、圖鑑與升級都會完整保留！）`;
  el.btnRespawnCheckpoint.textContent = `🔄 從【${cpName}】重試`;
  el.recoveryOverlay.hidden = false;
}

// 探測器投放與近距互動面板
let currentInteractRenderedId = null;

function renderInteractPanelForBody(body, dist, relSpeed) {
  el.planetInteractPanel.hidden = false;
  el.interactName.textContent = `${body.name} ${body.en}`;
  el.interactCategory.textContent = body.category;
  el.interactDist.textContent = `相對速度 ${(relSpeed * 1.5).toFixed(1)} km/s`;

  el.btnPortalToSolar.hidden = !body.isSolarPortal;

  const pct = Math.min(
    100,
    Math.floor(state.scanProgress.get(body.id) || (body.id === 'earth' && state.earthScanRewarded ? 100 : 0))
  );
  const isFullyScanned = body.id === 'earth' ? state.earthScanRewarded : state.scannedBodies.has(body.id);
  const displayPct = isFullyScanned ? 100 : pct;

  el.scanPctText.textContent = `${displayPct}%`;
  el.scanBarFill.style.width = `${displayPct}%`;

  if (isFullyScanned) {
    el.scanNote.textContent = '✅ 軌道高解析掃描已完成！可點擊下方開啟 NASA 影片與動態圖鑑。';
  } else if (relSpeed > 24 && !body.isComet && !body.isBlackHole) {
    el.scanNote.textContent = '⚠️ 掠過速度偏快！按住【空白鍵】逆向減速可穩定入軌加速掃描。';
  } else {
    el.scanNote.textContent = '📡 雷達波束鎖定中... 保持在掃描圈內即可完成建檔！';
  }

  const alreadyProbed = state.probedBodies.has(body.id);
  const sig = `${body.id}_${alreadyProbed}`;
  if (currentInteractRenderedId !== sig) {
    currentInteractRenderedId = sig;
    el.probeButtonsContainer.innerHTML = '';

    for (const probe of Object.values(PROBE_TYPES)) {
      const btn = document.createElement('button');
      btn.type = 'button';
      const isBestAndDone = alreadyProbed && body.bestProbe === probe.id;
      btn.className = `probe-btn ${isBestAndDone ? 'completed' : ''}`;
      btn.disabled = alreadyProbed;

      const rightLabel = isBestAndDone
        ? '✅ 探測成功'
        : alreadyProbed
        ? '已結案'
        : `投放 (+${body.probeReward} SP)`;

      btn.innerHTML = `
        <span><strong>${probe.icon} ${probe.name}</strong> <span style="color:#94a3b8;font-size:11px;">${probe.en}</span></span>
        <span style="font-family:var(--font-mono);font-size:11px;color:#7dd3fc;">${rightLabel}</span>
      `;

      btn.addEventListener('click', () => deployProbeOnBody(body, probe.id));
      el.probeButtonsContainer.appendChild(btn);
    }
  }

  const fb = state.probeFeedbackByBody.get(body.id);
  if (fb) {
    el.probeFeedback.hidden = false;
    el.probeFeedback.className = `probe-feedback ${fb.ok ? 'success' : 'fail'}`;
    el.probeFeedback.textContent = fb.text;
  } else {
    el.probeFeedback.hidden = true;
  }
}

function deployProbeOnBody(body, probeId) {
  audio.resumeIfNeeded();
  if (state.probedBodies.has(body.id)) return;

  if (probeId === body.bestProbe) {
    state.probedBodies.add(body.id);
    state.scannedBodies.add(body.id);
    if (body.id === 'earth') state.earthScanRewarded = true;
    state.sciencePoints += body.probeReward;

    if (state.sector === 'solar' && !body.isComet && body.id !== 'sun') {
      state.checkpointBodyId = body.id;
    }

    state.probeFeedbackByBody.set(body.id, {
      ok: true,
      text: `🎉 ${body.probeSuccessMsg}（獲得 +${body.probeReward} SP）`,
    });
    audio.playProbeSuccess();
    showToast(`🛰️ 【${body.name}】實地探測成功！獲得 +${body.probeReward} SP！`, 'gold');
    currentInteractRenderedId = null;
    checkMissionProgress();
    updateHUD();
  } else {
    const reason =
      (body.probeFailMsgs && body.probeFailMsgs[probeId]) ||
      '此探測工具不適合該天體的物理環境，請換一種試試看！';
    state.probeFeedbackByBody.set(body.id, {
      ok: false,
      text: `❌ ${reason}`,
    });
    audio.playProbeFail();
  }
}

// 升級艙 Dialog
function openUpgradesDialog() {
  renderUpgradesDialog();
  if (!el.upgradesDialog.open) {
    el.upgradesDialog.showModal();
  }
}

function renderUpgradesDialog() {
  el.dialogSpLabel.textContent = `⚡ ${state.sciencePoints} SP 可用`;
  el.upgradesGrid.innerHTML = '';

  for (const def of UPGRADE_DEFS) {
    const lvl = state.upgrades[def.id];
    const isMax = lvl >= def.maxLevel;
    const cost = def.baseCost + lvl * def.costStep;
    const canAfford = !isMax && state.sciencePoints >= cost;

    const card = document.createElement('div');
    card.className = 'upgrade-card';
    card.innerHTML = `
      <div>
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
          <h3>${def.icon} ${def.name}</h3>
          <span style="font-family:var(--font-mono);font-size:12px;color:#38bdf8;">Lv.${lvl} / ${def.maxLevel}</span>
        </div>
        <div style="font-size:11px;color:#94a3b8;margin-bottom:6px;">${def.en}</div>
        <p class="upgrade-desc">${def.desc}</p>
      </div>
      <div style="display:flex;justify-content:space-between;align-items:center;margin-top:6px;">
        <span class="upgrade-effect">${def.effectText(lvl)}</span>
        <button type="button" class="${canAfford ? 'primary-btn' : 'hud-btn'}" ${!canAfford ? 'disabled' : ''}>
          ${isMax ? '已滿級 MAX' : `升級 (${cost} SP)`}
        </button>
      </div>
    `;

    const btn = card.querySelector('button');
    btn.addEventListener('click', () => {
      if (state.upgrades[def.id] < def.maxLevel && state.sciencePoints >= cost) {
        state.sciencePoints -= cost;
        state.upgrades[def.id]++;
        syncShipMaxCaps();
        if (def.id === 'fuelTank') state.ship.fuel = Math.min(state.ship.maxFuel, state.ship.fuel + 35);
        if (def.id === 'shield') state.ship.hull = Math.min(state.ship.maxHull, state.ship.hull + 35);
        audio.playScanComplete();
        renderUpgradesDialog();
        updateHUD();
      }
    });

    el.upgradesGrid.appendChild(card);
  }
}

let refuelToastCooldown = 0;
let pulsarBeamCooldown = 0;

function updateHUD() {
  const ship = state.ship;
  const fuelPct = Math.round((ship.fuel / ship.maxFuel) * 100);
  const hullPct = Math.round((ship.hull / ship.maxHull) * 100);

  el.fuelText.textContent = `${Math.round(ship.fuel)} / ${ship.maxFuel}`;
  el.fuelBar.style.width = `${Math.max(0, Math.min(100, fuelPct))}%`;

  el.hullText.textContent = `${Math.round(ship.hull)} / ${ship.maxHull}`;
  el.hullBar.style.width = `${Math.max(0, Math.min(100, hullPct))}%`;
  el.hullBar.classList.toggle('warning', hullPct < 38 || ship.heatWarning);

  const speedMult = state.sector === 'galactic' ? 12.5 : 1.45;
  const speedKms = (Math.hypot(ship.vx, ship.vy) * speedMult).toFixed(1);
  el.speedReadout.textContent = `${speedKms} km/s`;

  if (state.dominantBody) {
    el.soiReadout.textContent = `${state.dominantBody.name}`;
  }

  el.spReadout.textContent = `⚡ ${state.sciencePoints} SP`;
  el.codexCountBadge.textContent = `(${state.scannedBodies.size}/18)`;

  const anyAffordable = UPGRADE_DEFS.some((d) => {
    const lvl = state.upgrades[d.id];
    return lvl < d.maxLevel && state.sciencePoints >= d.baseCost + lvl * d.costStep;
  });
  el.btnUpgrades.classList.toggle('upgrade-pulse', anyAffordable);
}

// 主物理與雙尺度互動更新
function updateSimulation(realDt) {
  if (state.pausedForRecovery || isAnyDialogOpen()) {
    audio.setThrusting(false);
    return;
  }

  let effWarp = state.timeWarp;
  if (state.aiming.active) {
    effWarp = Math.min(effWarp, 0.12);
  } else if (state.hoveringInteractPanel && state.latchedInteractBody) {
    effWarp = Math.min(effWarp, 0.25);
  }

  const dt = realDt * effWarp;
  const caps = getShipCaps();
  const ship = state.ship;
  const activeBodies = state.sector === 'galactic' ? state.galacticBodies : state.bodies;

  if (dt > 0) {
    const subSteps = effWarp > 2 ? 6 : 3;
    const h = dt / subSteps;

    let anyThrustThisFrame = false;
    let isRetroNow = false;

    for (let step = 0; step < subSteps; step++) {
      const grav = computeGravityAt(
        ship.x,
        ship.y,
        activeBodies,
        state.sector === 'solar' ? state.comet : null,
        state.sector
      );
      state.dominantBody = grav.dominantBody;
      state.nearestBody = grav.nearestBody;
      state.nearestDist = grav.nearestDist;

      let thrustAx = 0;
      let thrustAy = 0;
      const thrustPower = 18.5 * caps.thrustMultiplier;

      let kx = 0;
      let ky = 0;
      if (keys.has('KeyW') || keys.has('ArrowUp')) ky -= 1;
      if (keys.has('KeyS') || keys.has('ArrowDown')) ky += 1;
      if (keys.has('KeyA') || keys.has('ArrowLeft')) kx -= 1;
      if (keys.has('KeyD') || keys.has('ArrowRight')) kx += 1;

      const retroPressed = keys.has('Space') || keys.has('KeyR') || retroButtonHeld;

      if (ship.fuel > 0 && (kx !== 0 || ky !== 0)) {
        const kLen = Math.hypot(kx, ky);
        thrustAx = (kx / kLen) * thrustPower;
        thrustAy = (ky / kLen) * thrustPower;
        ship.angle = Math.atan2(thrustAy, thrustAx);
        anyThrustThisFrame = true;
      } else if (ship.fuel > 0 && retroPressed) {
        let refVx = ship.vx;
        let refVy = ship.vy;
        if (grav.nearestBody && grav.nearestDist < (grav.nearestBody.soiRadius || 80) * 1.3) {
          refVx = ship.vx - (grav.nearestBody.vx || 0);
          refVy = ship.vy - (grav.nearestBody.vy || 0);
        }
        const relSpd = Math.hypot(refVx, refVy);
        if (relSpd > 1.0) {
          thrustAx = (-refVx / relSpd) * thrustPower * 1.08;
          thrustAy = (-refVy / relSpd) * thrustPower * 1.08;
          ship.angle = Math.atan2(thrustAy, thrustAx);
          anyThrustThisFrame = true;
          isRetroNow = true;
        }
      }

      if (anyThrustThisFrame) {
        const fuelBurn = (8.2 / caps.fuelEfficiency) * h;
        ship.fuel = Math.max(0, ship.fuel - fuelBurn);
        if (state.soiTracker) {
          state.soiTracker.fuelDeltaV += Math.hypot(thrustAx, thrustAy) * h;
        }
      } else {
        const centerDist = Math.hypot(ship.x, ship.y);
        const solarFactor = state.sector === 'solar' ? Math.max(0.25, Math.min(1.6, 550 / (centerDist + 100))) : 0.45;
        ship.fuel = Math.min(ship.maxFuel, ship.fuel + caps.solarTrickle * solarFactor * h);
      }

      ship.vx += (grav.ax + thrustAx) * h;
      ship.vy += (grav.ay + thrustAy) * h;
      ship.x += ship.vx * h;
      ship.y += ship.vy * h;

      state.simTime += h;
      updateCelestialBodiesAtTime(state.bodies, state.simTime);
      updateGalacticBodiesAtTime(state.galacticBodies, state.simTime);
      if (state.sector === 'solar') {
        stepComet(state.comet, h);
        for (const ast of state.asteroids) {
          ast.angle += ast.omega * h;
          ast.x = Math.cos(ast.angle) * ast.r;
          ast.y = Math.sin(ast.angle) * ast.r;
          ast.rot += ast.rotSpeed * h;
        }
      }

      if (!anyThrustThisFrame && Math.hypot(ship.vx, ship.vy) > 0.5) {
        const targetAng = Math.atan2(ship.vy, ship.vx);
        let diff = targetAng - ship.angle;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        ship.angle += diff * Math.min(1, h * 4);
      }
    }

    ship.thrusting = anyThrustThisFrame;
    ship.retroActive = isRetroNow;
    el.btnRetroBurn.classList.toggle('firing', isRetroNow);
    audio.setThrusting(anyThrustThisFrame);

    if (anyThrustThisFrame) {
      renderer.addExhaust(
        ship.x - Math.cos(ship.angle) * 6,
        ship.y - Math.sin(ship.angle) * 6,
        -Math.cos(ship.angle) * 35,
        -Math.sin(ship.angle) * 35,
        isRetroNow
      );
    }

    if (state.sector === 'solar') {
      handleSolarSystemInteractions(dt, caps);
    } else {
      handleGalacticInteractions(dt, caps);
    }
  } else {
    audio.setThrusting(false);
    ship.thrusting = false;
  }

  if (state.showTrajectory || state.aiming.active) {
    const extraVx = state.aiming.active ? state.aiming.dvx : 0;
    const extraVy = state.aiming.active ? state.aiming.dvy : 0;
    const curBodies = state.sector === 'galactic' ? state.galacticBodies : state.bodies;
    const pred = predictTrajectory(
      state.ship,
      state.simTime,
      curBodies,
      extraVx,
      extraVy,
      state.sector === 'galactic' ? 240 : 320,
      state.sector === 'galactic' ? 0.16 : 0.11,
      state.sector
    );
    state.predictedPath = pred.path;
    state.predictedSlingshotGain = pred.slingshotGain;
    state.predictedSlingshotPoint = pred.slingshotPoint;
  }

  updateHUD();
}

// 太陽系行星尺度互動檢查（含衝破太陽風層頂自動進入銀河星區！）
function handleSolarSystemInteractions(dt, caps) {
  const ship = state.ship;
  const sun = state.bodies[0];
  const distToSun = Math.hypot(ship.x, ship.y);

  // 飛越冥王星外側「太陽風層頂 Heliopause」➔ 無縫進入銀河系局部星區！
  if (distToSun >= HELIOPAUSE_RADIUS) {
    switchSector(
      'galactic',
      '🚀 歷史性突破！航海家號已飛越冥王星並衝破【太陽風層頂 Heliopause】，正式進入銀河系局部星區！'
    );
    return;
  }

  if (distToSun <= sun.radius + 2.5) {
    triggerRecovery(
      '☀️ 探測船墜入太陽高溫光球層',
      '太陽強大的重力將探測船拉入了高達 5,500°C 的電漿表面！下次靠近內太陽系時記得預留足夠的橫向公轉速度。'
    );
    return;
  }

  if (distToSun < sun.dangerRadius) {
    ship.heatWarning = true;
    const heatDmg = ((sun.dangerRadius - distToSun) * 0.48 + 8) * caps.damageResistance * dt;
    ship.hull = Math.max(0, ship.hull - heatDmg);
    audio.playWarningBeep();
    if (ship.hull <= 0) {
      triggerRecovery('🔥 防熱護盾過熱燒穿', '太靠近太陽日冕高溫危險區！升級「碳複合防熱盾」可承受更近距離的日冕飛掠採樣。');
      return;
    }
  } else {
    ship.heatWarning = false;
  }

  if (refuelToastCooldown > 0) refuelToastCooldown -= dt;

  for (const b of state.bodies) {
    if (b.id === 'sun') continue;
    const d = Math.hypot(ship.x - b.x, ship.y - b.y);

    if (d <= b.radius + 2.0) {
      const relV = Math.hypot(ship.vx - b.vx, ship.vy - b.vy);
      triggerRecovery(
        `💥 高速撞擊【${b.name}】`,
        `探測船以 ${(relV * 1.45).toFixed(1)} km/s 的相對速度直接撞上了${b.name}！接近星球時記得按住【空白鍵】逆向減速滑入軌道圈。`
      );
      return;
    }

    if (b.isHomeBase && d <= b.scanRadius * caps.scanRangeMult) {
      const neededRefuel = ship.fuel < ship.maxFuel * 0.85 || ship.hull < ship.maxHull * 0.92;
      ship.fuel = Math.min(ship.maxFuel, ship.fuel + 48 * dt);
      ship.hull = Math.min(ship.maxHull, ship.hull + 48 * dt);
      state.checkpointBodyId = 'earth';
      if (neededRefuel && refuelToastCooldown <= 0) {
        refuelToastCooldown = 14;
        showToast('🌍 已進入地球軌道補給圈：正在自動加滿推進劑與修復防熱護盾！');
      }
    }
  }

  if (distToSun > 670 && distToSun < 795) {
    for (const ast of state.asteroids) {
      const d = Math.hypot(ship.x - ast.x, ship.y - ast.y);
      if (d < ast.rx + 3.8) {
        ship.hull = Math.max(5, ship.hull - 8 * caps.damageResistance);
        ast.angle += 0.08;
        ship.heatWarning = true;
        audio.playWarningBeep();
        showToast('🪨 擦撞小行星帶岩石碎塊！防熱護盾吸收了衝擊！', 'danger', 2600);
        break;
      }
    }
  }

  // 行星重力彈弓偵測
  const curPlanet = state.bodies.find(
    (b) => b.id !== 'sun' && b.gm >= 700 && Math.hypot(ship.x - b.x, ship.y - b.y) <= b.soiRadius
  );
  processSlingshotTracker(curPlanet, 3.0, 70, 1.45);

  // 掃描與面板更新
  const candidates = [...state.bodies];
  if (state.comet && state.comet.active) candidates.push(state.comet);
  processScanningAndPanel(candidates, dt, caps);

  if (state.comet && state.comet.active) {
    if (Math.hypot(state.comet.x, state.comet.y) > 2350) {
      state.comet.active = false;
      state.cometRespawnTimer = 14;
    }
  } else {
    state.cometRespawnTimer -= dt;
    if (state.cometRespawnTimer <= 0) {
      state.comet = spawnInterstellarComet(Math.random() * Math.PI * 2);
      showToast('☄️ 深空雷達通報：偵測到一顆新的「外星系彗星」正從太陽系邊緣高速闖入！', 'normal', 5000);
    }
  }

  updateSolarStormEvent(dt, caps, distToSun);
}

// 銀河局部星區互動檢查（黑洞事件視界、黑洞重力彈弓、獵戶座星雲衝壓補油、脈衝星輻射束、三合星！）
function handleGalacticInteractions(dt, caps) {
  const ship = state.ship;
  ship.heatWarning = false;
  if (refuelToastCooldown > 0) refuelToastCooldown -= dt;
  if (pulsarBeamCooldown > 0) pulsarBeamCooldown -= dt;

  // 若飛太遠超出局部星區邊界，柔和提醒可折返
  if (Math.hypot(ship.x, ship.y) > 1650) {
    const pullBack = 0.04;
    ship.vx -= ship.x * pullBack * dt;
    ship.vy -= ship.y * pullBack * dt;
  }

  for (const b of state.galacticBodies) {
    const d = Math.hypot(ship.x - b.x, ship.y - b.y);

    // 1. 黑洞事件視界與吸積盤潮汐警戒
    if (b.isBlackHole) {
      if (d <= b.eventHorizon) {
        triggerRecovery(
          '🕳️ 跨越蓋亞 BH1 黑洞「事件視界 Event Horizon」',
          '探測船已進入史瓦西半徑內！在事件視界內部，逃逸速度超過每秒 30 萬公里的光速，連光線與無線電訊號都無法逃出，船體遭受劇烈潮汐力「麵條化」！下次請保持在紅色警戒圈外掠過做黑洞重力彈弓！'
        );
        return;
      }
      if (d < b.dangerRadius) {
        ship.heatWarning = true;
        const tidalDmg = ((b.dangerRadius - d) * 0.75 + 9) * caps.damageResistance * dt;
        ship.hull = Math.max(0, ship.hull - tidalDmg);
        audio.playWarningBeep();
        if (ship.hull <= 0) {
          triggerRecovery('🔥 黑洞吸積盤高能 X 射線與潮汐力撕裂', '太靠近黑洞內側吸積盤！請從吸積盤外圍掠過以安全完成掃描與黑洞重力彈弓。');
          return;
        }
      }
      continue;
    }

    // 2. 獵戶座創生星雲：穿行自動收集電離氫氣快速補滿燃料！
    if (b.isNebula) {
      if (d <= b.scanRadius * 1.05) {
        const needed = ship.fuel < ship.maxFuel * 0.9;
        ship.fuel = Math.min(ship.maxFuel, ship.fuel + 42 * dt);
        ship.hull = Math.min(ship.maxHull, ship.hull + 18 * dt);
        if (needed && refuelToastCooldown <= 0) {
          refuelToastCooldown = 14;
          showToast('🌸 穿行【獵戶座創生星雲】：星際衝壓集氣罩已啟動，正在吸收星雲氫氣免費補滿推進劑！', 'gold');
        }
      }
      continue;
    }

    // 3. 太陽系母港信標補給
    if (b.isSolarPortal && d <= b.scanRadius) {
      ship.fuel = Math.min(ship.maxFuel, ship.fuel + 50 * dt);
      ship.hull = Math.min(ship.maxHull, ship.hull + 50 * dt);
    }

    // 4. 蟹狀脈衝星旋轉雙極輻射束判定
    if (b.isPulsar && d < 155) {
      const angToShip = Math.atan2(ship.y - b.y, ship.x - b.x);
      const beam1 = b.beamAngle || 0;
      const diff1 = Math.abs(Math.atan2(Math.sin(angToShip - beam1), Math.cos(angToShip - beam1)));
      const diff2 = Math.abs(Math.atan2(Math.sin(angToShip - beam1 - Math.PI), Math.cos(angToShip - beam1 - Math.PI)));
      if (Math.min(diff1, diff2) < 0.14) {
        ship.heatWarning = true;
        ship.hull = Math.max(8, ship.hull - 20 * caps.damageResistance * dt);
        audio.playWarningBeep();
        if (pulsarBeamCooldown <= 0) {
          pulsarBeamCooldown = 5;
          showToast('⚡ 遭【蟹狀脈衝星】高速旋轉燈塔 X 射線束掃過！抓準光束旋轉空檔接近！', 'danger', 3400);
        }
      }
    }

    // 5. 雙星／三合星與中子星實體碰撞檢查
    if (b.subStars && b.subStars.length > 0) {
      for (const sub of b.subStars) {
        if (sub.gm > 0 && Math.hypot(ship.x - sub.x, ship.y - sub.y) <= sub.r + 2.0) {
          triggerRecovery(`💥 墜入恆星【${sub.name}】`, `探測船直接撞上了炙熱高重力的【${sub.name}】！在多體恆星系統穿梭時請小心雙星移動軌跡。`);
          return;
        }
      }
    } else if (!b.noCollision && !b.isSolarPortal && d <= b.radius + 2.0) {
      triggerRecovery(`💥 墜入極端天體【${b.name}】`, `探測船太靠近【${b.name}】核心而損毀！請保持在安全軌道距離進行飛掠採樣。`);
      return;
    }
  }

  // 黑洞與大質量雙星極限重力彈弓偵測
  const heavyGalactic = state.galacticBodies.find(
    (b) => b.gm >= 60000 && Math.hypot(ship.x - b.x, ship.y - b.y) <= b.soiRadius
  );
  processSlingshotTracker(
    heavyGalactic,
    3.6,
    heavyGalactic && heavyGalactic.isBlackHole ? 150 : 90,
    12.5
  );

  processScanningAndPanel(state.galacticBodies, dt, caps);
}

function processSlingshotTracker(curBody, minGain, spBonus, speedDisplayMult) {
  const ship = state.ship;
  if (curBody) {
    if (!state.soiTracker || state.soiTracker.bodyId !== curBody.id) {
      state.soiTracker = {
        bodyId: curBody.id,
        bodyName: curBody.name,
        entrySpeed: Math.hypot(ship.vx, ship.vy),
        fuelDeltaV: 0,
        awarded: false,
      };
    } else if (!state.soiTracker.awarded) {
      const curSpeed = Math.hypot(ship.vx, ship.vy);
      const freeGain = curSpeed - state.soiTracker.entrySpeed - state.soiTracker.fuelDeltaV;
      if (freeGain >= minGain) {
        state.soiTracker.awarded = true;
        state.slingshotCount++;
        state.sciencePoints += spBonus;
        audio.playSlingshotBoost();
        const prefix = curBody.isBlackHole ? '🕳️ 史詩級黑洞彈弓' : '🚀 重力彈弓成功';
        showToast(
          `${prefix}！【${curBody.name}】引力彎曲免費加速 +${(freeGain * speedDisplayMult).toFixed(1)} km/s（+${spBonus} SP）！`,
          'gold',
          5600
        );
        checkMissionProgress();
      }
    }
  } else if (state.soiTracker) {
    state.soiTracker = null;
  }
}

function processScanningAndPanel(candidates, dt, caps) {
  const ship = state.ship;
  let activeBody = null;
  let activeDist = Infinity;

  for (const b of candidates) {
    const d = Math.hypot(ship.x - b.x, ship.y - b.y);
    const effScanR = b.scanRadius * caps.scanRangeMult;
    if (d <= effScanR && d < activeDist) {
      activeBody = b;
      activeDist = d;
    }
  }

  state.activeScanningBody = activeBody;

  if (activeBody) {
    state.latchedInteractBody = activeBody;
    const relSpeed = Math.hypot(ship.vx - (activeBody.vx || 0), ship.vy - (activeBody.vy || 0));
    const alreadyDone =
      activeBody.id === 'earth' ? state.earthScanRewarded : state.scannedBodies.has(activeBody.id);

    if (!alreadyDone) {
      const prev = state.scanProgress.get(activeBody.id) || 0;
      const speedBonus = relSpeed < 16 ? 1.25 : 0.9;
      const next = Math.min(100, prev + 38 * caps.scanSpeedMult * speedBonus * dt);
      state.scanProgress.set(activeBody.id, next);
      audio.playScanTick(next / 100);

      if (next >= 100) {
        state.scannedBodies.add(activeBody.id);
        if (activeBody.id === 'earth') state.earthScanRewarded = true;
        state.sciencePoints += activeBody.scanReward;
        if (state.sector === 'solar' && !activeBody.isComet && activeBody.id !== 'sun') {
          state.checkpointBodyId = activeBody.id;
        }
        audio.playScanComplete();
        showToast(
          `📡 完成【${activeBody.name}】100% 科學掃描！已更新動態圖鑑（+${activeBody.scanReward} SP）！`,
          'gold'
        );
        checkMissionProgress();
      }
    }

    renderInteractPanelForBody(activeBody, activeDist, relSpeed);
  } else if (state.latchedInteractBody) {
    const lb = state.latchedInteractBody;
    const d = Math.hypot(ship.x - lb.x, ship.y - lb.y);
    if (lb.active === false || d > lb.scanRadius * caps.scanRangeMult * 1.38) {
      state.latchedInteractBody = null;
      el.planetInteractPanel.hidden = true;
    } else {
      const relSpeed = Math.hypot(ship.vx - (lb.vx || 0), ship.vy - (lb.vy || 0));
      renderInteractPanelForBody(lb, d, relSpeed);
    }
  }
}

function updateSolarStormEvent(dt, caps, distToSun) {
  const storm = state.solarStorm;

  if (!storm.warning && !storm.waveActive) {
    if (state.missionIndex < 1) return;
    storm.nextTimer -= dt;
    if (storm.nextTimer <= 0) {
      storm.warning = true;
      storm.countdown = 11;
      audio.playWarningBeep();
    }
    return;
  }

  if (storm.warning) {
    storm.countdown -= dt;
    el.stormBanner.hidden = false;
    el.stormBanner.textContent = `☀️ 太陽風暴預警：日冕物質拋射將於 ${Math.max(1, Math.ceil(storm.countdown))} 秒後掃過內外行星！（可躲進地球/木星/土星藍色磁層圈保護）`;

    if (storm.countdown <= 0) {
      storm.warning = false;
      storm.waveActive = true;
      storm.waveRadius = 65;
      storm.hitShipThisWave = false;
      storm.intensity = 1;
      el.stormBanner.textContent = '☀️ 太陽風暴電漿波正在擴散通過太陽系！';
    }
    return;
  }

  if (storm.waveActive) {
    storm.waveRadius += 310 * dt;
    storm.intensity = Math.max(0.15, 1 - storm.waveRadius / 1650);

    if (!storm.hitShipThisWave && Math.abs(distToSun - storm.waveRadius) < 34) {
      storm.hitShipThisWave = true;

      const magnetosphereBody = state.bodies.find(
        (b) =>
          (b.isHomeBase || b.hasMagnetosphere) &&
          Math.hypot(state.ship.x - b.x, state.ship.y - b.y) <= b.scanRadius * 1.15
      );

      if (magnetosphereBody) {
        state.sciencePoints += 40;
        audio.playScanComplete();
        showToast(`🛡️ 【${magnetosphereBody.name}】強大的行星磁場成功偏折了太陽風暴粒子！毫髮無傷（+40 SP）！`, 'gold');
      } else {
        const dmg = Math.max(6, 22 * storm.intensity * caps.damageResistance);
        state.ship.hull = Math.max(8, state.ship.hull - dmg);
        state.ship.heatWarning = true;
        audio.playWarningBeep();
        showToast(`⚡ 遭受太陽風暴高能帶電粒子衝擊！護盾承受了 ${Math.round(dmg)} 點輻射損耗。`, 'danger');
      }
    }

    if (storm.waveRadius > 1600) {
      storm.waveActive = false;
      storm.nextTimer = 85;
      el.stormBanner.hidden = true;
    }
  }
}

window.addEventListener('resize', () => renderer.resize());

renderMissionCard();
updateHUD();
el.briefingDialog.showModal();

let lastFrameMs = performance.now();

function frame(nowMs) {
  const realDt = Math.min(0.05, (nowMs - lastFrameMs) / 1000);
  lastFrameMs = nowMs;

  updateSimulation(realDt);
  renderer.updateCamera(state, realDt);
  renderer.render(state, nowMs / 1000);

  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);

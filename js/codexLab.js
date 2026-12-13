// 三合一全動態天體圖鑑控制器：
// ① NASA 官方真實探測船／望遠鏡實拍 .mp4 影片播放器
// ② 60fps 動態自轉天體展示台 ＋ 一鍵「切開星球看內部核心剖面圖 (Cutaway)」
// ③ 互動「重力落體 ＆ 體重跳躍實驗室」（輸入孩子體重，即時對比地球 vs 目標星球自由落體快慢！）

import { CELESTIAL_BODIES, INTERSTELLAR_COMET_TEMPLATE } from './solarData.js';
import { GALACTIC_BODIES } from './galacticData.js';
import { CODEX_ENRICHMENT } from './codexMedia.js';

export class DynamicCodexController {
  constructor(dialogEl, navListEl, detailPaneEl, rendererRef) {
    this.dialog = dialogEl;
    this.navList = navListEl;
    this.detailPane = detailPaneEl;
    this.rendererRef = rendererRef;

    this.selectedId = 'earth';
    this.cutawayMode = false;
    this.kidWeightKg = 35; // 預設小學生體重 35 kg，可自由調整

    // 重力落體模擬狀態 (10 公尺高塔自由落體對比)
    this.dropSim = {
      running: true,
      elapsed: 0,
      towerHeightMeters: 10,
    };

    this.animFrameId = null;
    this.lastTickMs = 0;

    this.dialog.addEventListener('close', () => this.stopAnimation());
  }

  getAllEntries() {
    const solar = [...CELESTIAL_BODIES, INTERSTELLAR_COMET_TEMPLATE].map((b) => ({
      ...b,
      ...(CODEX_ENRICHMENT[b.id] || {}),
      group: 'solar',
    }));
    const galactic = GALACTIC_BODIES.map((b) => ({
      ...b,
      ...(CODEX_ENRICHMENT[b.id] || {}),
      group: 'galactic',
    }));
    return { solar, galactic, all: [...solar, ...galactic] };
  }

  open(state, focusId = null) {
    if (focusId) this.selectedId = focusId;
    this.stateRef = state;
    this.resetDropSim();
    this.render();
    if (!this.dialog.open) {
      this.dialog.showModal();
    }
    this.startAnimation();
  }

  resetDropSim() {
    this.dropSim.elapsed = 0;
    this.dropSim.running = true;
  }

  render() {
    const state = this.stateRef;
    const { solar, galactic, all } = this.getAllEntries();
    const current = all.find((x) => x.id === this.selectedId) || all[3];

    // 1. 渲染左側分類導覽列（太陽系 12 天體 ＋ 銀河星區 6 天體）
    this.navList.innerHTML = '';

    const appendSection = (title, items) => {
      const header = document.createElement('div');
      header.className = 'codex-group-label';
      header.textContent = title;
      this.navList.appendChild(header);

      for (const item of items) {
        const scanned = state.scannedBodies.has(item.id);
        const probed = state.probedBodies.has(item.id);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `codex-tab ${this.selectedId === item.id ? 'selected' : ''}`;
        const badge = probed ? '🛰️' : scanned ? '✓' : '🔭';
        btn.innerHTML = `
          <span>${item.name}</span>
          <span title="${probed ? '已完成掃描與實地探測' : scanned ? '已完成軌道掃描' : '遠距望遠鏡觀測檔案'}">${badge}</span>
        `;
        btn.addEventListener('click', () => {
          this.selectedId = item.id;
          this.resetDropSim();
          this.render();
        });
        this.navList.appendChild(btn);
      }
    };

    appendSection('☀️ 太陽系天體 (12)', solar);
    appendSection('🌌 銀河局部星區 (6)', galactic);

    // 2. 渲染右側豐富動態圖鑑內容
    const scanned = state.scannedBodies.has(current.id);
    const probed = state.probedBodies.has(current.id);
    const g = current.gravityG ?? 1.0;

    const weightText = this.formatWeightOnBody(this.kidWeightKg, g, current);
    const jumpText = this.formatJumpOnBody(g, current);

    const layersLegendHtml = (current.cutawayLayers || [])
      .map(
        (ly) => `
        <div class="layer-chip">
          <span class="layer-dot" style="background:${ly.color}"></span>
          <span>${ly.label}</span>
        </div>`
      )
      .join('');

    const factsHtml = (current.scienceFacts || [])
      .map((f) => `<div class="fact-card">🔭 ${f}</div>`)
      .join('');

    const missionStatusHtml = probed
      ? `<div class="fact-card" style="border-left-color:#34d399;background:rgba(6,78,59,0.32);">
           <strong>🛰️ 航海家號實地探測機密報告（已解鎖）：</strong><br>${current.probeSuccessMsg}
         </div>`
      : `<div class="fact-card" style="border-left-color:#fbbf24;background:rgba(120,53,15,0.22);">
           <strong>📡 實地探測任務挑戰（${scanned ? '已掃描・待投放探測器' : '尚未親臨掃描'}）：</strong><br>
           駕駛航海家號親自飛抵 <strong>${current.name}</strong> 完成軌道掃描與正確的探測器投放，即可解鎖專屬實地探測報告並獲得 <strong>+${current.scanReward + current.probeReward} SP</strong>！
         </div>`;

    const videoSectionHtml = current.mp4
      ? `
      <section class="codex-video-card">
        <div class="codex-section-head">
          <span>🎬 NASA 太空望遠鏡／探測船真實觀測影片</span>
          <span class="nasa-pill">OFFICIAL NASA ARCHIVE</span>
        </div>
        <div class="video-frame">
          <video
            id="codexNasaVideo"
            src="${current.mp4}"
            ${current.poster ? `poster="${current.poster}"` : ''}
            controls
            autoplay
            muted
            loop
            playsinline
            preload="metadata"
          ></video>
        </div>
        <p class="video-caption">📽️ ${current.videoCaption || 'NASA 官方深空任務實拍與科學視覺化紀錄（點擊影片右下角喇叭可開啟原音，或全螢幕觀看）。'}</p>
      </section>
    `
      : '';

    this.detailPane.innerHTML = `
      <div class="codex-hero-banner">
        <div>
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
            <h2 style="margin:0;font-size:21px;color:#f8fafc;">${current.name} <span style="font-size:14px;color:#94a3b8;font-weight:500;">${current.en}</span></h2>
            <span class="status-pill ${probed ? 'done' : scanned ? 'scanned' : 'remote'}">
              ${probed ? '🛰️ 已完成實地探測' : scanned ? '✓ 已完成軌道掃描' : '🔭 望遠鏡觀測檔案'}
            </span>
          </div>
          <div style="font-size:12.5px;color:#38bdf8;margin-top:3px;">${current.category}</div>
        </div>
      </div>

      <!-- 動態互動雙實驗台：左＝動態自轉＆內部核心剖面圖，右＝重力落體＆體重跳躍實驗室 -->
      <div class="codex-interactive-row">
        <div class="codex-stage-box">
          <div class="stage-toolbar">
            <span style="font-size:12px;font-weight:700;color:#bae6fd;">
              ${this.cutawayMode ? '🔪 星球內部核心構造剖面' : '🌐 即時動態天體外觀'}
            </span>
            <button type="button" id="btnToggleCutaway" class="hud-btn ${this.cutawayMode ? 'active' : ''}">
              ${this.cutawayMode ? '🌐 恢復完整外觀' : '🔪 切開看內部核心'}
            </button>
          </div>
          <canvas id="codexModelCanvas" width="320" height="200"></canvas>
          <div class="layers-legend" ${this.cutawayMode ? '' : 'hidden'}>
            ${layersLegendHtml}
          </div>
        </div>

        <div class="codex-stage-box">
          <div class="stage-toolbar">
            <span style="font-size:12px;font-weight:700;color:#fde68a;">⚖️ 10 公尺重力落體 ＆ 體重實驗室</span>
            <button type="button" id="btnReplayDrop" class="hud-btn">🏀 重新投球</button>
          </div>
          <canvas id="codexGravityCanvas" width="320" height="142"></canvas>

          <div class="weight-input-row">
            <label for="kidWeightInput">輸入你的地球體重：</label>
            <input id="kidWeightInput" type="number" min="10" max="150" step="1" value="${this.kidWeightKg}" />
            <span>kg</span>
          </div>

          <div class="gravity-results">
            <div>⚖️ 在此天體體重：<strong id="calcWeightVal" style="color:#fde68a;">${weightText}</strong></div>
            <div>🦘 原地起跳高度：<strong id="calcJumpVal" style="color:#67e8f9;">${jumpText}</strong></div>
          </div>
        </div>
      </div>

      ${videoSectionHtml}

      <div class="stats-grid" style="margin-top:14px;">
        <div class="stat-box">
          <div class="stat-box-label">真實尺度 Diameter / Scale</div>
          <div class="stat-box-val">${current.stats.diameter}</div>
        </div>
        <div class="stat-box">
          <div class="stat-box-label">表面重力倍數 Surface Gravity</div>
          <div class="stat-box-val">${current.stats.gravity}</div>
        </div>
        <div class="stat-box">
          <div class="stat-box-label">極端／平均溫度 Temperature</div>
          <div class="stat-box-val">${current.stats.temp}</div>
        </div>
        <div class="stat-box">
          <div class="stat-box-label">週期或距離 Period / Distance</div>
          <div class="stat-box-val">${current.stats.period}</div>
        </div>
        <div class="stat-box" style="grid-column: 1 / -1;">
          <div class="stat-box-label">天體構造與成分 Structure & Composition</div>
          <div class="stat-box-val">${current.stats.composition}</div>
        </div>
      </div>

      <h3 style="font-size:14px;margin:4px 0 8px;color:#bae6fd;">🌌 深度天文科學解密</h3>
      ${factsHtml}
      ${missionStatusHtml}
    `;

    // 綁定剖面切換、重新投球與體重即時計算事件
    const btnCut = document.getElementById('btnToggleCutaway');
    if (btnCut) {
      btnCut.addEventListener('click', () => {
        this.cutawayMode = !this.cutawayMode;
        this.render();
      });
    }

    const btnDrop = document.getElementById('btnReplayDrop');
    if (btnDrop) {
      btnDrop.addEventListener('click', () => this.resetDropSim());
    }

    const weightInput = document.getElementById('kidWeightInput');
    if (weightInput) {
      weightInput.addEventListener('input', () => {
        const val = Math.max(1, Math.min(300, parseFloat(weightInput.value) || 35));
        this.kidWeightKg = val;
        document.getElementById('calcWeightVal').textContent = this.formatWeightOnBody(val, g, current);
      });
    }
  }

  formatWeightOnBody(kg, g, body) {
    if (body.isBlackHole) return '無限大（跨越事件視界前被拉成義大利麵！）';
    if (body.isNebula || body.isComet) return `${(kg * g).toFixed(3)} kg（幾乎無重力漂浮！）`;
    const w = kg * g;
    if (w >= 1000000) return `約 ${(w / 10000).toFixed(0)} 萬 kg（瞬間被壓扁！）`;
    return `${w.toFixed(1)} kg（地球的 ${g} 倍）`;
  }

  formatJumpOnBody(g, body) {
    if (body.isBlackHole) return '0 cm（連光都跳不出來！）';
    if (body.isNebula || body.isComet) return '一跳就直接脫離飛進外太空！';
    if (g >= 1000) return '0.0001 cm（連腳趾都抬不起來！）';
    const earthJumpCm = 40; // 小學生平均垂直起跳約 40 cm
    const jumpCm = earthJumpCm / g;
    if (jumpCm >= 100) return `約 ${(jumpCm / 100).toFixed(2)} 公尺！（地球起跳 40 cm）`;
    return `約 ${jumpCm.toFixed(1)} 公分（地球起跳 40 cm）`;
  }

  startAnimation() {
    if (this.animFrameId) return;
    this.lastTickMs = performance.now();
    const loop = (now) => {
      if (!this.dialog.open) {
        this.animFrameId = null;
        return;
      }
      const dt = Math.min(0.05, (now - this.lastTickMs) / 1000);
      this.lastTickMs = now;
      this.drawInteractiveCanvases(now / 1000, dt);
      this.animFrameId = requestAnimationFrame(loop);
    };
    this.animFrameId = requestAnimationFrame(loop);
  }

  stopAnimation() {
    if (this.animFrameId) {
      cancelAnimationFrame(this.animFrameId);
      this.animFrameId = null;
    }
    const vid = document.getElementById('codexNasaVideo');
    if (vid) vid.pause();
  }

  drawInteractiveCanvases(t, dt) {
    const { all } = this.getAllEntries();
    const body = all.find((x) => x.id === this.selectedId) || all[3];

    const modelCanvas = document.getElementById('codexModelCanvas');
    if (modelCanvas) {
      this.drawModelStage(modelCanvas, body, t);
    }

    const gravCanvas = document.getElementById('codexGravityCanvas');
    if (gravCanvas) {
      this.drawGravityDropStage(gravCanvas, body, dt);
    }
  }

  // 繪製左台：60fps 動態自轉星球 或 內部核心構造剖面圖
  drawModelStage(canvas, body, t) {
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    const cx = w / 2;
    const cy = h / 2;
    const r = 64;

    ctx.clearRect(0, 0, w, h);

    // 深空星點背景
    ctx.fillStyle = '#030712';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 28; i++) {
      const sx = ((i * 97) % w);
      const sy = ((i * 53) % h);
      ctx.fillStyle = 'rgba(226, 232, 240, 0.35)';
      ctx.fillRect(sx, sy, 1.3, 1.3);
    }

    if (this.cutawayMode && body.cutawayLayers && body.cutawayLayers.length > 0) {
      // 剖面解剖模式：外層保留左半邊真實外觀，右上方切開展示每一層同心內部核心！
      const layers = body.cutawayLayers;

      // 先畫完整底球外層光暈
      const glow = ctx.createRadialGradient(cx, cy, r * 0.7, cx, cy, r * 1.35);
      glow.addColorStop(0, body.color + '44');
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, cy, r * 1.35, 0, Math.PI * 2);
      ctx.fill();

      // 由外而內畫出同心結構層
      for (let i = 0; i < layers.length; i++) {
        const ly = layers[i];
        const lr = r * ly.ratio;
        const pulse = i === layers.length - 1 ? 1 + Math.sin(t * 4) * 0.04 : 1;
        ctx.fillStyle = ly.color;
        ctx.beginPath();
        ctx.arc(cx, cy, lr * pulse, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = 'rgba(15, 23, 42, 0.55)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }

      // 左下 235 度保留星球原始貼圖外殼，形成立體「切開四分之一塊」的解剖感！
      const tex = this.rendererRef.planetTextures.get(body.id);
      if (tex) {
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, r + 1, Math.PI * 0.15, Math.PI * 1.45);
        ctx.closePath();
        ctx.clip();
        ctx.drawImage(tex, cx - r, cy - r, r * 2, r * 2);
        ctx.restore();
      }

      // 切口立體邊線
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(Math.PI * 1.45) * r, cy + Math.sin(Math.PI * 1.45) * r);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx + Math.cos(Math.PI * 0.15) * r, cy + Math.sin(Math.PI * 0.15) * r);
      ctx.stroke();
      return;
    }

    // 完整動態外觀模式
    if (body.isBlackHole) {
      // 動態旋轉黑洞吸積盤與重力透鏡環
      const lens = ctx.createRadialGradient(cx, cy, 24, cx, cy, 78);
      lens.addColorStop(0, '#fff7ed');
      lens.addColorStop(0.25, 'rgba(249, 115, 22, 0.85)');
      lens.addColorStop(0.6, 'rgba(234, 88, 12, 0.2)');
      lens.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = lens;
      ctx.beginPath();
      ctx.arc(cx, cy, 78, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-0.22);
      ctx.scale(1, 0.32);
      const disk = ctx.createRadialGradient(-14 + Math.sin(t * 3) * 4, 0, 28, 0, 0, 115);
      disk.addColorStop(0, '#ffffff');
      disk.addColorStop(0.3, '#fde047');
      disk.addColorStop(0.68, '#f97316');
      disk.addColorStop(1, 'rgba(153, 27, 27, 0)');
      ctx.fillStyle = disk;
      ctx.beginPath();
      ctx.arc(0, 0, 115, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.fillStyle = '#000000';
      ctx.beginPath();
      ctx.arc(cx, cy, 28, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fef3c7';
      ctx.lineWidth = 2;
      ctx.stroke();
    } else if (body.id === 'sun') {
      const corona = ctx.createRadialGradient(cx, cy, r * 0.6, cx, cy, r * 1.55);
      corona.addColorStop(0, '#ffffff');
      corona.addColorStop(0.35, '#fbbf24');
      corona.addColorStop(0.7, 'rgba(234, 88, 12, 0.35)');
      corona.addColorStop(1, 'rgba(234, 88, 12, 0)');
      ctx.fillStyle = corona;
      ctx.beginPath();
      ctx.arc(cx, cy, r * 1.55, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(251, 146, 60, 0.75)';
      ctx.lineWidth = 2.5;
      for (let i = 0; i < 5; i++) {
        const a = t * 0.6 + i * 1.25;
        ctx.beginPath();
        ctx.arc(cx + Math.cos(a) * (r * 0.85), cy + Math.sin(a) * (r * 0.85), 10 + Math.sin(t * 3 + i) * 4, a - 1, a + 1);
        ctx.stroke();
      }
    } else if (body.isComet) {
      // 動態雙彗尾展示
      const ionGrad = ctx.createLinearGradient(cx - 45, cy + 10, cx + 115, cy - 35);
      ionGrad.addColorStop(0, 'rgba(103, 232, 249, 0.9)');
      ionGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.strokeStyle = ionGrad;
      ctx.lineWidth = 14;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx - 45, cy + 10);
      ctx.lineTo(cx + 115, cy - 35);
      ctx.stroke();

      const dustGrad = ctx.createLinearGradient(cx - 45, cy + 10, cx + 95, cy + 25);
      dustGrad.addColorStop(0, 'rgba(254, 243, 199, 0.75)');
      dustGrad.addColorStop(1, 'rgba(253, 230, 138, 0)');
      ctx.strokeStyle = dustGrad;
      ctx.lineWidth = 22;
      ctx.beginPath();
      ctx.moveTo(cx - 45, cy + 10);
      ctx.quadraticCurveTo(cx + 25, cy - 2, cx + 95, cy + 25);
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(cx - 45, cy + 10, 12, 0, Math.PI * 2);
      ctx.fill();
    } else if (body.isPulsar) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(t * 3.2);
      const beam = ctx.createLinearGradient(-120, 0, 120, 0);
      beam.addColorStop(0, 'rgba(56, 189, 248, 0)');
      beam.addColorStop(0.5, '#67e8f9');
      beam.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = beam;
      ctx.fillRect(-120, -9, 240, 18);
      ctx.restore();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(cx, cy, 14, 0, Math.PI * 2);
      ctx.fill();
    } else if (body.isNebula) {
      const n1 = ctx.createRadialGradient(cx - 18, cy - 10, 6, cx, cy, 85);
      n1.addColorStop(0, 'rgba(244, 114, 182, 0.8)');
      n1.addColorStop(0.45, 'rgba(192, 38, 211, 0.38)');
      n1.addColorStop(0.8, 'rgba(45, 212, 191, 0.2)');
      n1.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = n1;
      ctx.beginPath();
      ctx.arc(cx, cy, 85, 0, Math.PI * 2);
      ctx.fill();
      for (const [dx, dy] of [[-10, -6], [8, -4], [-2, 9], [11, 8]]) {
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(cx + dx, cy + dy, 2.6, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (body.isTripleStar || body.isSiriusBinary) {
      const a1 = t * 1.2;
      if (body.isTripleStar) {
        for (const [rad, ang, sz, col] of [[24, a1, 16, '#fef08a'], [30, a1 + Math.PI, 12, '#fb923c'], [68, -t * 0.5, 7, '#ef4444']]) {
          const sx = cx + Math.cos(ang) * rad;
          const sy = cy + Math.sin(ang) * rad * 0.7;
          const g = ctx.createRadialGradient(sx, sy, 1, sx, sy, sz * 2);
          g.addColorStop(0, '#ffffff');
          g.addColorStop(0.4, col);
          g.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(sx, sy, sz * 2, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        for (const [rad, ang, sz, col] of [[14, a1, 22, '#93c5fd'], [52, a1 + Math.PI, 6, '#ffffff']]) {
          const sx = cx + Math.cos(ang) * rad;
          const sy = cy + Math.sin(ang) * rad * 0.65;
          const g = ctx.createRadialGradient(sx, sy, 1, sx, sy, sz * 2);
          g.addColorStop(0, '#ffffff');
          g.addColorStop(0.45, col);
          g.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(sx, sy, sz * 2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else {
      // 行星動態平滑自轉模擬（貼圖水平循環滾動 + 土星環 + 立體光影）
      if (body.hasRings) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(-0.28);
        ctx.scale(1, 0.36);
        ctx.strokeStyle = 'rgba(244, 227, 188, 0.72)';
        ctx.lineWidth = 13;
        ctx.beginPath();
        ctx.arc(0, 0, r * 1.65, Math.PI, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      const tex = this.rendererRef.planetTextures.get(body.id);
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.clip();

      if (tex) {
        const shift = ((t * 18) % (r * 2));
        ctx.drawImage(tex, cx - r + shift, cy - r, r * 2, r * 2);
        ctx.drawImage(tex, cx - r + shift - r * 2, cy - r, r * 2, r * 2);
      } else {
        const grad = ctx.createRadialGradient(cx - 18, cy - 18, 6, cx, cy, r);
        grad.addColorStop(0, body.accentColor);
        grad.addColorStop(0.7, body.color);
        grad.addColorStop(1, '#090d16');
        ctx.fillStyle = grad;
        ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
      }

      // 晨昏立體陰影
      const shade = ctx.createLinearGradient(cx - r * 0.4, cy - r * 0.2, cx + r, cy + r * 0.3);
      shade.addColorStop(0, 'rgba(0,0,0,0)');
      shade.addColorStop(0.65, 'rgba(2, 6, 23, 0.35)');
      shade.addColorStop(1, 'rgba(2, 6, 23, 0.86)');
      ctx.fillStyle = shade;
      ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
      ctx.restore();

      if (body.hasRings) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(-0.28);
        ctx.scale(1, 0.36);
        ctx.strokeStyle = 'rgba(244, 227, 188, 0.82)';
        ctx.lineWidth = 13;
        ctx.beginPath();
        ctx.arc(0, 0, r * 1.65, 0, Math.PI);
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  // 繪製右台：10 公尺自由落體雙通道即時物理比較 (地球 1.00g vs 當前天體 g)
  drawGravityDropStage(canvas, body, dt) {
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    ctx.fillStyle = '#050b16';
    ctx.fillRect(0, 0, w, h);

    const topY = 26;
    const floorY = h - 22;
    const trackPx = floorY - topY;
    const towerMeters = this.dropSim.towerHeightMeters; // 10 公尺

    // 地板刻度線
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(18, floorY + 7);
    ctx.lineTo(w - 18, floorY + 7);
    ctx.stroke();

    this.dropSim.elapsed += dt;

    const gEarth = 9.8;
    const targetGMult = body.gravityG ?? 1.0;
    const gTarget = targetGMult * 9.8;

    // d = 1/2 * g * t^2
    const tEarthTotal = Math.sqrt((2 * towerMeters) / gEarth); // 1.428 秒
    const tTargetTotal = gTarget > 0.0001 ? Math.sqrt((2 * towerMeters) / gTarget) : 999;

    const earthDist = Math.min(towerMeters, 0.5 * gEarth * this.dropSim.elapsed * this.dropSim.elapsed);
    const targetDist = Math.min(towerMeters, 0.5 * gTarget * this.dropSim.elapsed * this.dropSim.elapsed);

    // 若兩顆球都落地超過 1.8 秒（或超慢速天體超過 6.5 秒），自動循環重播方便持續觀察！
    const maxWait = Math.min(6.5, Math.max(tEarthTotal, tTargetTotal) + 1.6);
    if (this.dropSim.elapsed > maxWait) {
      this.dropSim.elapsed = 0;
    }

    // 左通道：地球 1.00g
    const leftX = w * 0.27;
    const rightX = w * 0.73;

    ctx.font = '600 11px "Inter", "Noto Sans TC", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#93c5fd';
    ctx.fillText('🌍 地球 (1.00 g)', leftX, 16);

    ctx.fillStyle = '#fde68a';
    const gLabel = targetGMult >= 1000 ? `${(targetGMult / 1000).toFixed(0)}k g!` : `${targetGMult} g`;
    ctx.fillText(`${body.name} (${gLabel})`, rightX, 16);

    // 高度虛線導軌
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.2)';
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(leftX, topY);
    ctx.lineTo(leftX, floorY);
    ctx.moveTo(rightX, topY);
    ctx.lineTo(rightX, floorY);
    ctx.stroke();
    ctx.setLineDash([]);

    // 繪製地球測試球
    const yEarth = topY + (earthDist / towerMeters) * trackPx;
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(leftX, yEarth, 7, 0, Math.PI * 2);
    ctx.fill();

    // 繪製目標星球測試球（若為黑洞／白矮星／中子星加入拉伸麵條化或高速殘影特效！）
    const yTarget = topY + (targetDist / towerMeters) * trackPx;
    if (body.isBlackHole || targetGMult >= 10000) {
      // 超極端重力瞬間墜落雷射殘影與「麵條化」拉伸！
      const grad = ctx.createLinearGradient(rightX, topY, rightX, floorY);
      grad.addColorStop(0, 'rgba(251, 146, 60, 0.15)');
      grad.addColorStop(1, '#f97316');
      ctx.strokeStyle = grad;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(rightX, topY);
      ctx.lineTo(rightX, yTarget);
      ctx.stroke();

      ctx.fillStyle = '#fb923c';
      ctx.beginPath();
      ctx.ellipse(rightX, yTarget, 10, 3.5, 0, 0, Math.PI * 2); // 壓扁特效！
      ctx.fill();
    } else {
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.arc(rightX, yTarget, 7, 0, Math.PI * 2);
      ctx.fill();
    }

    // 落地耗時數據顯示
    ctx.font = '600 10.5px "JetBrains Mono", monospace';
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText(`${tEarthTotal.toFixed(2)} 秒落地`, leftX, h - 5);
    ctx.fillStyle = '#fef08a';
    const timeText =
      tTargetTotal < 0.01
        ? '0.001秒 瞬間壓扁!'
        : tTargetTotal > 99
        ? '微重力漂浮不落地'
        : `${tTargetTotal.toFixed(2)} 秒落地`;
    ctx.fillText(timeText, rightX, h - 5);
  }
}

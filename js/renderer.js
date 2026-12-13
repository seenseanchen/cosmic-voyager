// 寫實宇宙渲染引擎：程序化行星貼圖、日夜晨昏線光影、引力井空間扭曲網格、雙彗尾物理視覺、航海家號探測船

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class CosmicRenderer {
  constructor(canvas, minimapCanvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.minimapCanvas = minimapCanvas;
    this.minimapCtx = minimapCanvas ? minimapCanvas.getContext('2d') : null;

    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = 1280;
    this.height = 720;

    // 鏡頭狀態
    this.camera = {
      x: 430,
      y: 0,
      zoom: 0.95,
      targetZoom: 0.95,
      mode: 'ship', // 'ship' | 'inner' | 'system' | 'comet' | 'free'
    };

    this.stars = this.generateStarfield(750);
    this.planetTextures = new Map();
    this.exhaustParticles = [];
    this.warpFlash = 0;

    this.resize();
  }

  triggerWarpFlash() {
    this.warpFlash = 1.0;
  }

  resize() {
    const rect = this.canvas.parentElement.getBoundingClientRect();
    this.width = Math.max(320, rect.width);
    this.height = Math.max(240, rect.height);
    this.canvas.width = Math.floor(this.width * this.dpr);
    this.canvas.height = Math.floor(this.height * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    if (this.minimapCanvas) {
      const mSize = 168;
      this.minimapCanvas.width = mSize * this.dpr;
      this.minimapCanvas.height = mSize * this.dpr;
      this.minimapCtx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    }
  }

  generateStarfield(count) {
    const rand = mulberry32(20261213);
    // 真實恆星光譜色溫分佈（O/B 藍白、A 純白、F/G 暖白、K/M 淡橘紅）
    const palette = ['#cbd9ff', '#e8eeff', '#ffffff', '#fff9eb', '#ffe6c7', '#ffd1a8'];
    const stars = [];
    for (let i = 0; i < count; i++) {
      stars.push({
        x: rand() * 3600 - 1800,
        y: rand() * 2400 - 1200,
        size: rand() < 0.85 ? 0.55 + rand() * 0.85 : 1.3 + rand() * 1.1,
        alpha: 0.22 + rand() * 0.72,
        parallax: 0.03 + rand() * 0.14,
        twinklePhase: rand() * Math.PI * 2,
        color: palette[Math.floor(rand() * palette.length)],
      });
    }
    return stars;
  }

  // 為每顆行星預先繪製高解析寫實程序貼圖（避免卡通色塊）
  buildPlanetTextures(bodies) {
    for (const b of bodies) {
      if (b.id === 'sun') continue;
      this.planetTextures.set(b.id, this.createBodyTexture(b));
    }
  }

  createBodyTexture(body) {
    const size = 160;
    const off = document.createElement('canvas');
    off.width = size;
    off.height = size;
    const c = off.getContext('2d');
    const cx = size / 2;
    const cy = size / 2;
    const r = size / 2 - 2;
    const rand = mulberry32(body.id.split('').reduce((acc, ch) => acc * 31 + ch.charCodeAt(0), 7));

    c.save();
    c.beginPath();
    c.arc(cx, cy, r, 0, Math.PI * 2);
    c.clip();

    if (body.id === 'mercury' || body.id === 'moon') {
      const base = body.id === 'mercury' ? '#8c8781' : '#b5bcc6';
      const dark = body.id === 'mercury' ? '#58534e' : '#7a828e';
      const grad = c.createRadialGradient(cx - r * 0.25, cy - r * 0.25, r * 0.1, cx, cy, r);
      grad.addColorStop(0, body.accentColor);
      grad.addColorStop(0.7, base);
      grad.addColorStop(1, dark);
      c.fillStyle = grad;
      c.fillRect(0, 0, size, size);

      // 熔岩月海斑塊與撞擊坑
      for (let i = 0; i < 14; i++) {
        c.fillStyle = `rgba(55, 58, 66, ${0.12 + rand() * 0.18})`;
        c.beginPath();
        c.ellipse(rand() * size, rand() * size, 10 + rand() * 24, 8 + rand() * 18, rand() * Math.PI, 0, Math.PI * 2);
        c.fill();
      }
      for (let i = 0; i < 42; i++) {
        const x = rand() * size;
        const y = rand() * size;
        const cr = 2 + rand() * 9;
        c.fillStyle = 'rgba(38, 38, 44, 0.35)';
        c.beginPath();
        c.arc(x, y, cr, 0, Math.PI * 2);
        c.fill();
        c.strokeStyle = 'rgba(235, 235, 240, 0.25)';
        c.lineWidth = 1;
        c.beginPath();
        c.arc(x - 0.7, y - 0.7, cr, -Math.PI * 0.85, -Math.PI * 0.15);
        c.stroke();
      }
    } else if (body.id === 'venus') {
      const grad = c.createLinearGradient(0, 0, 0, size);
      grad.addColorStop(0, '#d8ad66');
      grad.addColorStop(0.3, '#f3d59b');
      grad.addColorStop(0.55, '#e2b76d');
      grad.addColorStop(0.8, '#f1cf90');
      grad.addColorStop(1, '#b88944');
      c.fillStyle = grad;
      c.fillRect(0, 0, size, size);
      // V 字形濃密硫酸雲帶紋理
      for (let i = 0; i < 24; i++) {
        const y = (i / 24) * size;
        c.strokeStyle = i % 2 === 0 ? 'rgba(255, 248, 220, 0.22)' : 'rgba(160, 108, 42, 0.16)';
        c.lineWidth = 3 + rand() * 5;
        c.beginPath();
        c.moveTo(0, y);
        c.quadraticCurveTo(cx + 18, y + (rand() - 0.5) * 18, size, y + (rand() - 0.5) * 8);
        c.stroke();
      }
    } else if (body.id === 'earth') {
      // 深海基底
      const ocean = c.createRadialGradient(cx - 18, cy - 18, 8, cx, cy, r);
      ocean.addColorStop(0, '#2563eb');
      ocean.addColorStop(0.65, '#1742a0');
      ocean.addColorStop(1, '#0c2359');
      c.fillStyle = ocean;
      c.fillRect(0, 0, size, size);

      // 大陸板塊
      const continents = [
        [0.32, 0.36, 0.22, 0.16, '#367c46'],
        [0.42, 0.62, 0.14, 0.22, '#3d8449'],
        [0.68, 0.34, 0.24, 0.17, '#4f8a4b'],
        [0.64, 0.54, 0.15, 0.18, '#b5965b'], // 沙漠帶
        [0.24, 0.45, 0.11, 0.09, '#498b51'],
      ];
      for (const [nx, ny, rx, ry, col] of continents) {
        c.fillStyle = col;
        c.beginPath();
        c.ellipse(nx * size, ny * size, rx * size, ry * size, rand() * 1.4, 0, Math.PI * 2);
        c.fill();
      }
      // 南北極冰冠
      c.fillStyle = 'rgba(245, 250, 255, 0.85)';
      c.fillRect(0, 0, size, 12);
      c.fillRect(0, size - 12, size, 12);
      // 氣旋雲系
      for (let i = 0; i < 20; i++) {
        c.strokeStyle = `rgba(255, 255, 255, ${0.24 + rand() * 0.25})`;
        c.lineWidth = 2 + rand() * 4;
        const y = 14 + rand() * (size - 28);
        const x = rand() * size * 0.7;
        c.beginPath();
        c.moveTo(x, y);
        c.bezierCurveTo(x + 22, y - 8, x + 44, y + 8, x + 65, y - 2);
        c.stroke();
      }
    } else if (body.id === 'mars') {
      const grad = c.createRadialGradient(cx - 20, cy - 20, 10, cx, cy, r);
      grad.addColorStop(0, '#e67c53');
      grad.addColorStop(0.65, '#c74f2d');
      grad.addColorStop(1, '#7c2814');
      c.fillStyle = grad;
      c.fillRect(0, 0, size, size);
      // 玄武岩暗色平原與水手號峽谷暗帶
      for (let i = 0; i < 12; i++) {
        c.fillStyle = `rgba(78, 25, 14, ${0.18 + rand() * 0.22})`;
        c.beginPath();
        c.ellipse(rand() * size, 24 + rand() * (size - 48), 14 + rand() * 26, 6 + rand() * 12, rand(), 0, Math.PI * 2);
        c.fill();
      }
      // 火星南北極冰冠
      c.fillStyle = 'rgba(250, 246, 242, 0.88)';
      c.beginPath();
      c.ellipse(cx, 6, 34, 10, 0, 0, Math.PI * 2);
      c.fill();
      c.beginPath();
      c.ellipse(cx, size - 5, 28, 8, 0, 0, Math.PI * 2);
      c.fill();
    } else if (body.id === 'jupiter') {
      const bands = [
        [0.0, '#7c5d46'],
        [0.12, '#d8b894'],
        [0.22, '#b5744c'],
        [0.34, '#f1dec4'],
        [0.45, '#c97e53'],
        [0.57, '#edd4b4'],
        [0.69, '#a6633f'],
        [0.81, '#e1c39e'],
        [0.92, '#8b684f'],
        [1.0, '#5f4636'],
      ];
      const grad = c.createLinearGradient(0, 0, 0, size);
      for (const [stop, col] of bands) grad.addColorStop(stop, col);
      c.fillStyle = grad;
      c.fillRect(0, 0, size, size);

      // 湍流波紋
      for (let i = 0; i < 28; i++) {
        const y = rand() * size;
        c.strokeStyle = i % 2 ? 'rgba(255, 242, 222, 0.2)' : 'rgba(115, 55, 28, 0.22)';
        c.lineWidth = 1.5 + rand() * 3;
        c.beginPath();
        c.moveTo(0, y);
        c.bezierCurveTo(size * 0.33, y + (rand() - 0.5) * 10, size * 0.66, y + (rand() - 0.5) * 10, size, y);
        c.stroke();
      }
      // 木星大紅斑 Great Red Spot
      c.save();
      c.translate(size * 0.62, size * 0.63);
      c.rotate(-0.08);
      c.fillStyle = '#c8472c';
      c.beginPath();
      c.ellipse(0, 0, 19, 12, 0, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = '#f5cbb7';
      c.lineWidth = 2;
      c.stroke();
      c.fillStyle = '#e56b48';
      c.beginPath();
      c.ellipse(0, 0, 11, 6.5, 0, 0, Math.PI * 2);
      c.fill();
      c.restore();
    } else if (body.id === 'saturn') {
      const grad = c.createLinearGradient(0, 0, 0, size);
      grad.addColorStop(0.0, '#8d7a58');
      grad.addColorStop(0.18, '#d9be8b');
      grad.addColorStop(0.38, '#f3dfb3');
      grad.addColorStop(0.52, '#d5b47c');
      grad.addColorStop(0.7, '#eed6a4');
      grad.addColorStop(0.86, '#bfa06d');
      grad.addColorStop(1.0, '#7c6b4d');
      c.fillStyle = grad;
      c.fillRect(0, 0, size, size);
    } else if (body.id === 'uranus') {
      const grad = c.createLinearGradient(0, 0, size, 0); // 橫躺自轉軸！
      grad.addColorStop(0, '#56b4d3');
      grad.addColorStop(0.35, '#9be7f7');
      grad.addColorStop(0.7, '#76d2ea');
      grad.addColorStop(1, '#3c8dad');
      c.fillStyle = grad;
      c.fillRect(0, 0, size, size);
    } else if (body.id === 'neptune') {
      const grad = c.createLinearGradient(0, 0, 0, size);
      grad.addColorStop(0, '#1d378f');
      grad.addColorStop(0.28, '#2f5ce0');
      grad.addColorStop(0.52, '#4176f6');
      grad.addColorStop(0.76, '#264bc4');
      grad.addColorStop(1, '#16286e');
      c.fillStyle = grad;
      c.fillRect(0, 0, size, size);
      // 大黑斑與白色甲烷高空卷雲
      c.fillStyle = 'rgba(14, 25, 78, 0.55)';
      c.beginPath();
      c.ellipse(size * 0.42, size * 0.56, 16, 10, 0, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = 'rgba(220, 238, 255, 0.55)';
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(size * 0.28, size * 0.5);
      c.quadraticCurveTo(size * 0.44, size * 0.46, size * 0.58, size * 0.51);
      c.stroke();
    } else if (body.id === 'pluto') {
      const grad = c.createRadialGradient(cx - 18, cy - 18, 10, cx, cy, r);
      grad.addColorStop(0, '#e7d7c9');
      grad.addColorStop(0.58, '#b89b84');
      grad.addColorStop(1, '#5e473a');
      c.fillStyle = grad;
      c.fillRect(0, 0, size, size);
      // 冥王星著名的湯博區（愛心形狀氮冰平原 Tombaugh Regio）
      c.fillStyle = 'rgba(250, 244, 236, 0.78)';
      c.beginPath();
      c.ellipse(size * 0.48, size * 0.56, 16, 20, -0.25, 0, Math.PI * 2);
      c.ellipse(size * 0.62, size * 0.55, 14, 18, 0.3, 0, Math.PI * 2);
      c.fill();
    }

    // 球體邊緣立體暗角
    const limb = c.createRadialGradient(cx, cy, r * 0.62, cx, cy, r);
    limb.addColorStop(0, 'rgba(0,0,0,0)');
    limb.addColorStop(1, 'rgba(0,0,0,0.46)');
    c.fillStyle = limb;
    c.fillRect(0, 0, size, size);

    c.restore();
    return off;
  }

  worldToScreen(wx, wy) {
    return {
      x: this.width / 2 + (wx - this.camera.x) * this.camera.zoom,
      y: this.height / 2 + (wy - this.camera.y) * this.camera.zoom,
    };
  }

  screenToWorld(sx, sy) {
    return {
      x: this.camera.x + (sx - this.width / 2) / this.camera.zoom,
      y: this.camera.y + (sy - this.height / 2) / this.camera.zoom,
    };
  }

  updateCamera(state, dt) {
    this.camera.zoom += (this.camera.targetZoom - this.camera.zoom) * Math.min(1, dt * 8);
    if (this.warpFlash > 0) {
      this.warpFlash = Math.max(0, this.warpFlash - dt * 1.6);
    }

    const activeList = state.sector === 'galactic' ? state.galacticBodies : state.bodies;

    if (this.camera.mode === 'ship') {
      this.camera.x += (state.ship.x - this.camera.x) * Math.min(1, dt * 7);
      this.camera.y += (state.ship.y - this.camera.y) * Math.min(1, dt * 7);
    } else if (this.camera.mode === 'inner' || this.camera.mode === 'system' || this.camera.mode === 'galactic_all') {
      this.camera.x += (0 - this.camera.x) * Math.min(1, dt * 5);
      this.camera.y += (0 - this.camera.y) * Math.min(1, dt * 5);
    } else if (this.camera.mode === 'comet' && state.sector === 'solar' && state.comet && state.comet.active) {
      this.camera.x += (state.comet.x - this.camera.x) * Math.min(1, dt * 6);
      this.camera.y += (state.comet.y - this.camera.y) * Math.min(1, dt * 6);
    } else if (this.camera.mode === 'black_hole' && state.sector === 'galactic') {
      const bh = activeList.find((b) => b.isBlackHole);
      if (bh) {
        this.camera.x += (bh.x - this.camera.x) * Math.min(1, dt * 6);
        this.camera.y += (bh.y - this.camera.y) * Math.min(1, dt * 6);
      }
    }
  }

  addExhaust(x, y, vx, vy, isRetro = false) {
    if (this.exhaustParticles.length > 160) return;
    this.exhaustParticles.push({
      x,
      y,
      vx: vx + (Math.random() - 0.5) * 18,
      vy: vy + (Math.random() - 0.5) * 18,
      life: 1.0,
      color: isRetro ? '#fcd34d' : '#67e8f9',
      size: isRetro ? 2.1 : 2.8,
    });
  }

  render(state, realTimeSec) {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);

    // 1. 深邃宇宙背景與微弱銀河塵埃帶（非卡通深藍，而是真實深空黑曜色）
    const bgGrad = ctx.createRadialGradient(
      this.width * 0.45,
      this.height * 0.45,
      50,
      this.width * 0.5,
      this.height * 0.5,
      Math.max(this.width, this.height) * 0.85
    );
    bgGrad.addColorStop(0, '#070d19');
    bgGrad.addColorStop(0.55, '#04070e');
    bgGrad.addColorStop(1, '#020307');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, this.width, this.height);

    this.drawStarfield(ctx, realTimeSec);

    if (state.sector === 'galactic') {
      this.drawMilkyWayBackdrop(ctx);
    }

    ctx.save();
    ctx.translate(this.width / 2, this.height / 2);
    ctx.scale(this.camera.zoom, this.camera.zoom);
    ctx.translate(-this.camera.x, -this.camera.y);

    const activeBodies = state.sector === 'galactic' ? state.galacticBodies : state.bodies;

    // 2. 互動機制 #3：引力井空間扭曲網格 (Spacetime Gravity Grid)
    if (state.showGravityGrid) {
      this.drawGravityGrid(ctx, activeBodies, state.sector === 'solar' ? state.comet : null);
    }

    if (state.sector === 'solar') {
      // 3. 行星公轉軌道線與太陽風層頂邊界圈
      this.drawOrbits(ctx, state.bodies, state.targetBodyId);
      this.drawHeliopauseBoundary(ctx, realTimeSec);

      // 4. 主小行星帶 (火星與木星之間)
      this.drawAsteroidBelt(ctx, state.asteroids);

      // 5. 太陽風暴日冕衝擊波視覺
      if (state.solarStorm && state.solarStorm.waveActive) {
        this.drawSolarStormWave(ctx, state.solarStorm);
      }
    }

    // 6. 預測彎曲軌道線 (含滑鼠慢動作規劃中的噴射向量)
    if (state.showTrajectory && state.predictedPath && state.predictedPath.length > 1) {
      this.drawPredictedTrajectory(ctx, state);
    }

    // 7. 繪製當前尺度的天體（太陽系行星 或 銀河系黑洞／三合星／星雲／脈衝星）
    if (state.sector === 'solar') {
      for (const body of state.bodies) {
        if (body.id === 'sun') {
          this.drawSun(ctx, body, realTimeSec, state.showGravityGrid);
        } else {
          this.drawPlanet(ctx, body, state, realTimeSec);
        }
      }
      if (state.comet && state.comet.active) {
        this.drawInterstellarComet(ctx, state.comet, state, realTimeSec);
      }
    } else {
      for (const gBody of state.galacticBodies) {
        this.drawGalacticBody(ctx, gBody, state, realTimeSec);
      }
    }

    // 9. 推進器尾焰粒子與航海家號探測船
    this.drawExhaustParticles(ctx);
    this.drawSpacecraft(ctx, state, realTimeSec);

    // 10. 滑鼠慢動作拉噴射向量 UI
    if (state.aiming && state.aiming.active) {
      this.drawAimingVector(ctx, state);
    }

    ctx.restore();

    // 曲速尺度躍遷星芒閃光特效
    if (this.warpFlash > 0) {
      const wf = ctx.createRadialGradient(
        this.width / 2,
        this.height / 2,
        10,
        this.width / 2,
        this.height / 2,
        Math.max(this.width, this.height) * 0.7
      );
      wf.addColorStop(0, `rgba(224, 242, 254, ${this.warpFlash * 0.68})`);
      wf.addColorStop(0.45, `rgba(56, 189, 248, ${this.warpFlash * 0.28})`);
      wf.addColorStop(1, 'rgba(2, 6, 23, 0)');
      ctx.fillStyle = wf;
      ctx.fillRect(0, 0, this.width, this.height);
    }

    // 11. 繪製全太陽系／銀河星區戰術雷達縮圖
    if (this.minimapCtx) {
      this.drawMinimap(state);
    }
  }

  drawMilkyWayBackdrop(ctx) {
    ctx.save();
    ctx.translate(this.width * 0.5, this.height * 0.5);
    ctx.rotate(-0.38);
    const mw = ctx.createLinearGradient(0, -this.height * 0.42, 0, this.height * 0.42);
    mw.addColorStop(0, 'rgba(15, 23, 42, 0)');
    mw.addColorStop(0.32, 'rgba(56, 189, 248, 0.045)');
    mw.addColorStop(0.5, 'rgba(217, 119, 6, 0.055)');
    mw.addColorStop(0.68, 'rgba(99, 102, 241, 0.05)');
    mw.addColorStop(1, 'rgba(15, 23, 42, 0)');
    ctx.fillStyle = mw;
    ctx.fillRect(-this.width, -this.height * 0.42, this.width * 2, this.height * 0.84);
    ctx.restore();
  }

  drawHeliopauseBoundary(ctx, t) {
    const r = 2260;
    const invZoom = 1 / this.camera.zoom;
    ctx.save();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.36)';
    ctx.lineWidth = 2.2 * invZoom;
    ctx.setLineDash([14 * invZoom, 10 * invZoom]);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    const glow = ctx.createRadialGradient(0, 0, r - 45, 0, 0, r + 45);
    glow.addColorStop(0, 'rgba(56, 189, 248, 0)');
    glow.addColorStop(0.5, 'rgba(56, 189, 248, 0.08)');
    glow.addColorStop(1, 'rgba(99, 102, 241, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, r + 45, 0, Math.PI * 2);
    ctx.fill();

    const fontSize = Math.max(12, 13.5 * invZoom);
    ctx.font = `700 ${fontSize}px "Inter", "Noto Sans TC", sans-serif`;
    ctx.fillStyle = '#7dd3fc';
    ctx.textAlign = 'center';
    for (const ang of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      const lx = Math.cos(ang) * (r + 24 * invZoom);
      const ly = Math.sin(ang) * (r + 24 * invZoom);
      ctx.fillText('🌌 太陽風層頂 Heliopause（飛越邊界 ➔ 進入銀河星區）', lx, ly);
    }
    ctx.restore();
  }

  drawGalacticBody(ctx, body, state, t) {
    const invZoom = 1 / this.camera.zoom;
    const isScanned = state.scannedBodies.has(body.id);
    const isNear = state.nearestBody && state.nearestBody.id === body.id;

    ctx.save();
    ctx.translate(body.x, body.y);

    if (state.showGravityGrid || isNear) {
      ctx.strokeStyle = body.isBlackHole ? 'rgba(249, 115, 22, 0.25)' : 'rgba(125, 211, 252, 0.16)';
      ctx.lineWidth = 1 * invZoom;
      ctx.setLineDash([5 * invZoom, 5 * invZoom]);
      ctx.beginPath();
      ctx.arc(0, 0, body.soiRadius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    if (isNear || state.targetBodyId === body.id) {
      ctx.strokeStyle = isScanned ? 'rgba(52, 211, 153, 0.6)' : 'rgba(250, 204, 21, 0.55)';
      ctx.lineWidth = 1.5 * invZoom;
      ctx.beginPath();
      ctx.arc(0, 0, body.scanRadius, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (body.isBlackHole) {
      ctx.save();
      ctx.rotate(-0.26);
      const jetGrad = ctx.createLinearGradient(0, -230, 0, 230);
      jetGrad.addColorStop(0, 'rgba(96, 165, 250, 0)');
      jetGrad.addColorStop(0.35, 'rgba(129, 140, 248, 0.24)');
      jetGrad.addColorStop(0.5, 'rgba(255, 255, 255, 0)');
      jetGrad.addColorStop(0.65, 'rgba(129, 140, 248, 0.24)');
      jetGrad.addColorStop(1, 'rgba(96, 165, 250, 0)');
      ctx.fillStyle = jetGrad;
      ctx.fillRect(-7, -230, 14, 460);

      const lensGlow = ctx.createRadialGradient(0, 0, body.radius * 0.95, 0, 0, body.radius * 2.55);
      lensGlow.addColorStop(0, '#fff7ed');
      lensGlow.addColorStop(0.22, 'rgba(251, 146, 60, 0.78)');
      lensGlow.addColorStop(0.55, 'rgba(234, 88, 12, 0.22)');
      lensGlow.addColorStop(1, 'rgba(234, 88, 12, 0)');
      ctx.fillStyle = lensGlow;
      ctx.beginPath();
      ctx.arc(0, 0, body.radius * 2.55, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.scale(1, 0.32);
      const diskGrad = ctx.createRadialGradient(-18, 0, body.radius * 1.1, 0, 0, body.accretionOuter);
      diskGrad.addColorStop(0, '#ffffff');
      diskGrad.addColorStop(0.28, '#fde047');
      diskGrad.addColorStop(0.62, '#f97316');
      diskGrad.addColorStop(0.88, 'rgba(185, 28, 28, 0.45)');
      diskGrad.addColorStop(1, 'rgba(127, 29, 29, 0)');
      ctx.fillStyle = diskGrad;
      ctx.beginPath();
      ctx.arc(0, 0, body.accretionOuter, Math.PI, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.fillStyle = '#000000';
      ctx.beginPath();
      ctx.arc(0, 0, body.radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#fef3c7';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, 0, body.radius + 1.4, 0, Math.PI * 2);
      ctx.stroke();

      ctx.save();
      ctx.scale(1, 0.32);
      ctx.fillStyle = diskGrad;
      ctx.beginPath();
      ctx.arc(0, 0, body.accretionOuter, 0, Math.PI);
      ctx.fill();
      ctx.restore();

      ctx.restore();

      ctx.strokeStyle = 'rgba(239, 68, 68, 0.55)';
      ctx.lineWidth = 1.3 * invZoom;
      ctx.setLineDash([4 * invZoom, 4 * invZoom]);
      ctx.beginPath();
      ctx.arc(0, 0, body.eventHorizon + 4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (body.isNebula) {
      const neb1 = ctx.createRadialGradient(-20, -15, 8, 0, 0, body.radius * 2.1);
      neb1.addColorStop(0, 'rgba(244, 114, 182, 0.52)');
      neb1.addColorStop(0.38, 'rgba(219, 39, 119, 0.28)');
      neb1.addColorStop(0.7, 'rgba(45, 212, 191, 0.14)');
      neb1.addColorStop(1, 'rgba(15, 23, 42, 0)');
      ctx.fillStyle = neb1;
      ctx.beginPath();
      ctx.arc(0, 0, body.radius * 2.1, 0, Math.PI * 2);
      ctx.fill();

      const neb2 = ctx.createRadialGradient(28, 18, 5, 20, 12, body.radius * 1.4);
      neb2.addColorStop(0, 'rgba(103, 232, 249, 0.45)');
      neb2.addColorStop(0.55, 'rgba(168, 85, 247, 0.2)');
      neb2.addColorStop(1, 'rgba(168, 85, 247, 0)');
      ctx.fillStyle = neb2;
      ctx.beginPath();
      ctx.arc(20, 12, body.radius * 1.4, 0, Math.PI * 2);
      ctx.fill();

      for (const [sx, sy, sr] of [[-8, -6, 2.6], [7, -4, 2.2], [-3, 8, 2.0], [9, 7, 1.8]]) {
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(sx, sy, sr, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (body.isTripleStar || body.isSiriusBinary) {
      if (body.isTripleStar) {
        ctx.strokeStyle = 'rgba(253, 224, 71, 0.16)';
        ctx.lineWidth = 1 * invZoom;
        ctx.beginPath();
        ctx.arc(0, 0, 21, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(248, 113, 113, 0.16)';
        ctx.beginPath();
        ctx.arc(0, 0, 64, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.strokeStyle = 'rgba(186, 230, 253, 0.18)';
        ctx.lineWidth = 1 * invZoom;
        ctx.beginPath();
        ctx.arc(0, 0, 38, 0, Math.PI * 2);
        ctx.stroke();
      }

      for (const sub of body.subStars || []) {
        const lx = sub.x - body.x;
        const ly = sub.y - body.y;
        const glow = ctx.createRadialGradient(lx, ly, 1, lx, ly, sub.r * 3.2);
        glow.addColorStop(0, '#ffffff');
        glow.addColorStop(0.35, sub.color);
        glow.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(lx, ly, sub.r * 3.2, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(lx, ly, sub.r * 0.72, 0, Math.PI * 2);
        ctx.fill();

        if (body.isSiriusBinary) {
          ctx.strokeStyle = 'rgba(224, 242, 254, 0.55)';
          ctx.lineWidth = 1.1;
          const sp = sub.r * 2.8;
          ctx.beginPath();
          ctx.moveTo(lx - sp, ly);
          ctx.lineTo(lx + sp, ly);
          ctx.moveTo(lx, ly - sp);
          ctx.lineTo(lx, ly + sp);
          ctx.stroke();
        }
      }
    } else if (body.isPulsar) {
      const rem = ctx.createRadialGradient(0, 0, 4, 0, 0, 62);
      rem.addColorStop(0, 'rgba(56, 189, 248, 0.55)');
      rem.addColorStop(0.5, 'rgba(99, 102, 241, 0.22)');
      rem.addColorStop(1, 'rgba(99, 102, 241, 0)');
      ctx.fillStyle = rem;
      ctx.beginPath();
      ctx.arc(0, 0, 62, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.rotate(body.beamAngle || t * 1.35);
      const beam = ctx.createLinearGradient(-155, 0, 155, 0);
      beam.addColorStop(0, 'rgba(56, 189, 248, 0)');
      beam.addColorStop(0.35, 'rgba(103, 232, 249, 0.45)');
      beam.addColorStop(0.5, '#ffffff');
      beam.addColorStop(0.65, 'rgba(103, 232, 249, 0.45)');
      beam.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = beam;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(155, -15);
      ctx.lineTo(155, 15);
      ctx.closePath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-155, -15);
      ctx.lineTo(-155, 15);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (body.isSolarPortal) {
      const helio = ctx.createRadialGradient(0, 0, 3, 0, 0, 48);
      helio.addColorStop(0, '#ffffff');
      helio.addColorStop(0.28, '#fbbf24');
      helio.addColorStop(0.65, 'rgba(56, 189, 248, 0.25)');
      helio.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = helio;
      ctx.beginPath();
      ctx.arc(0, 0, 48, 0, Math.PI * 2);
      ctx.fill();
    }

    const fontSize = Math.max(11, 12.5 * invZoom);
    ctx.font = `700 ${fontSize}px "Inter", "Noto Sans TC", sans-serif`;
    ctx.textAlign = 'center';
    const labelOffset = (body.isBlackHole ? 74 : body.isNebula ? 95 : 54);
    ctx.fillStyle = isScanned ? '#a7f3d0' : body.isBlackHole ? '#fed7aa' : '#e2e8f0';
    ctx.fillText(`${body.name}${isScanned ? ' ✓' : ''}`, 0, labelOffset + 10 * invZoom);

    ctx.restore();
  }

  drawStarfield(ctx, t) {
    for (const s of this.stars) {
      let sx = ((s.x - this.camera.x * s.parallax) % this.width + this.width) % this.width;
      let sy = ((s.y - this.camera.y * s.parallax) % this.height + this.height) % this.height;
      const flicker = 0.85 + 0.15 * Math.sin(t * 1.7 + s.twinklePhase);
      ctx.globalAlpha = s.alpha * flicker;
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(sx, sy, s.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // 將平坦網格頂點依據天體質量 G*M 向引力中心凹陷拉扯，直觀呈現愛因斯坦廣義相對論「質量扭曲空間」
  drawGravityGrid(ctx, bodies, comet) {
    const step = this.camera.zoom < 0.38 ? 110 : this.camera.zoom < 0.75 ? 75 : 55;
    const halfW = (this.width / 2) / this.camera.zoom + step * 2;
    const halfH = (this.height / 2) / this.camera.zoom + step * 2;

    const minX = Math.floor((this.camera.x - halfW) / step) * step;
    const maxX = Math.ceil((this.camera.x + halfW) / step) * step;
    const minY = Math.floor((this.camera.y - halfH) / step) * step;
    const maxY = Math.ceil((this.camera.y + halfH) / step) * step;

    const heavyBodies = bodies.filter((b) => b.gm >= 250);

    const warpPoint = (px, py) => {
      let dxTotal = 0;
      let dyTotal = 0;
      let strain = 0;
      for (const b of heavyBodies) {
        const dx = b.x - px;
        const dy = b.y - py;
        const distSq = dx * dx + dy * dy + 900;
        const dist = Math.sqrt(distSq);
        // 引力拉扯位移量（限制上限避免網格穿模）
        const pull = Math.min(step * 0.72, (b.gm * 0.28) / (dist + 35));
        dxTotal += (dx / dist) * pull;
        dyTotal += (dy / dist) * pull + pull * 0.28; // 加入一點往下凹陷的 2.5D 立體漏斗感！
        strain += pull / step;
      }
      return { x: px + dxTotal, y: py + dyTotal, strain };
    };

    ctx.lineWidth = 1 / this.camera.zoom;

    const cols = Math.min(64, Math.round((maxX - minX) / step));
    const rows = Math.min(48, Math.round((maxY - minY) / step));
    if (cols <= 1 || rows <= 1) return;

    const grid = [];
    for (let r = 0; r <= rows; r++) {
      const row = [];
      const y = minY + r * step;
      for (let c = 0; c <= cols; c++) {
        const x = minX + c * step;
        row.push(warpPoint(x, y));
      }
      grid.push(row);
    }

    for (let r = 0; r <= rows; r++) {
      for (let c = 0; c < cols; c++) {
        const p1 = grid[r][c];
        const p2 = grid[r][c + 1];
        const s = Math.min(1, (p1.strain + p2.strain) * 0.85);
        ctx.strokeStyle = s > 0.25
          ? `rgba(56, 189, 248, ${0.14 + s * 0.42})`
          : `rgba(71, 115, 168, ${0.11 + s * 0.2})`;
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();
      }
    }

    for (let c = 0; c <= cols; c++) {
      for (let r = 0; r < rows; r++) {
        const p1 = grid[r][c];
        const p2 = grid[r + 1][c];
        const s = Math.min(1, (p1.strain + p2.strain) * 0.85);
        ctx.strokeStyle = s > 0.25
          ? `rgba(56, 189, 248, ${0.14 + s * 0.42})`
          : `rgba(71, 115, 168, ${0.11 + s * 0.2})`;
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();
      }
    }
  }

  drawOrbits(ctx, bodies, targetBodyId) {
    const invZoom = 1 / this.camera.zoom;
    for (const b of bodies) {
      if (b.id === 'sun') continue;
      const isTarget = b.id === targetBodyId;

      ctx.save();
      ctx.lineWidth = (isTarget ? 1.8 : 1.0) * invZoom;
      ctx.strokeStyle = isTarget
        ? 'rgba(56, 189, 248, 0.48)'
        : b.id === 'pluto'
        ? 'rgba(214, 195, 179, 0.19)'
        : 'rgba(148, 163, 184, 0.14)';

      if (b.id === 'pluto') {
        ctx.setLineDash([7 * invZoom, 6 * invZoom]);
      }

      if (b.parentId) {
        const parent = bodies.find((p) => p.id === b.parentId);
        if (parent) {
          ctx.beginPath();
          ctx.arc(parent.x, parent.y, b.orbitRadius, 0, Math.PI * 2);
          ctx.stroke();
        }
      } else {
        const a = b.orbitRadius;
        const e = b.eccentricity || 0;
        const tiltY = b.orbitTiltY || 1;
        const bAxis = a * Math.sqrt(1 - e * e) * tiltY;
        const focusOffset = a * e;
        ctx.beginPath();
        ctx.ellipse(-focusOffset, 0, a, bAxis, b.id === 'pluto' ? 0.22 : 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  drawAsteroidBelt(ctx, asteroids) {
    if (!asteroids) return;
    ctx.fillStyle = '#8b857e';
    for (const ast of asteroids) {
      ctx.save();
      ctx.translate(ast.x, ast.y);
      ctx.rotate(ast.rot);
      ctx.fillStyle = ast.color;
      ctx.beginPath();
      ctx.ellipse(0, 0, ast.rx, ast.ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  drawSolarStormWave(ctx, storm) {
    ctx.save();
    const grad = ctx.createRadialGradient(0, 0, Math.max(10, storm.waveRadius - 65), 0, 0, storm.waveRadius + 20);
    grad.addColorStop(0, 'rgba(251, 146, 60, 0)');
    grad.addColorStop(0.7, `rgba(251, 146, 60, ${0.26 * storm.intensity})`);
    grad.addColorStop(0.92, `rgba(254, 215, 170, ${0.45 * storm.intensity})`);
    grad.addColorStop(1, 'rgba(251, 146, 60, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, storm.waveRadius + 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  drawSun(ctx, sun, t, showGravityGrid) {
    ctx.save();
    // 外層日冕光暈
    const corona = ctx.createRadialGradient(0, 0, sun.radius * 0.7, 0, 0, sun.radius * 4.4);
    corona.addColorStop(0, 'rgba(255, 245, 200, 0.95)');
    corona.addColorStop(0.22, 'rgba(255, 176, 56, 0.55)');
    corona.addColorStop(0.5, 'rgba(234, 88, 12, 0.16)');
    corona.addColorStop(1, 'rgba(234, 88, 12, 0)');
    ctx.fillStyle = corona;
    ctx.beginPath();
    ctx.arc(0, 0, sun.radius * 4.4, 0, Math.PI * 2);
    ctx.fill();

    // 太陽高熱危險警戒線
    ctx.strokeStyle = 'rgba(249, 115, 22, 0.28)';
    ctx.lineWidth = 1.2 / this.camera.zoom;
    ctx.setLineDash([5 / this.camera.zoom, 5 / this.camera.zoom]);
    ctx.beginPath();
    ctx.arc(0, 0, sun.dangerRadius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // 太陽本體沸騰米粒組織光球層
    const core = ctx.createRadialGradient(-sun.radius * 0.2, -sun.radius * 0.2, 4, 0, 0, sun.radius);
    core.addColorStop(0, '#ffffff');
    core.addColorStop(0.45, '#fff0a6');
    core.addColorStop(0.82, '#ff9f1c');
    core.addColorStop(1, '#d9480f');
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.arc(0, 0, sun.radius, 0, Math.PI * 2);
    ctx.fill();

    // 動態日珥弧線
    ctx.strokeStyle = 'rgba(255, 145, 48, 0.5)';
    ctx.lineWidth = 2.2;
    for (let i = 0; i < 4; i++) {
      const ang = t * 0.25 + i * 1.57;
      const px = Math.cos(ang) * sun.radius;
      const py = Math.sin(ang) * sun.radius;
      ctx.beginPath();
      ctx.arc(px, py, 7 + Math.sin(t * 2 + i) * 3, ang - 1.1, ang + 1.1);
      ctx.stroke();
    }
    ctx.restore();
  }

  drawPlanet(ctx, body, state, t) {
    const invZoom = 1 / this.camera.zoom;
    const isScanned = state.scannedBodies.has(body.id);
    const isNear = state.nearestBody && state.nearestBody.id === body.id;

    ctx.save();
    ctx.translate(body.x, body.y);

    // 顯示重力影響圈 (SOI) 或掃描入軌圈
    if (state.showGravityGrid || isNear) {
      ctx.strokeStyle = isNear ? 'rgba(56, 189, 248, 0.35)' : 'rgba(125, 211, 252, 0.13)';
      ctx.lineWidth = 1 * invZoom;
      ctx.setLineDash([4 * invZoom, 4 * invZoom]);
      ctx.beginPath();
      ctx.arc(0, 0, body.soiRadius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    if (isNear || state.targetBodyId === body.id) {
      ctx.strokeStyle = isScanned ? 'rgba(52, 211, 153, 0.55)' : 'rgba(250, 204, 21, 0.55)';
      ctx.lineWidth = 1.4 * invZoom;
      ctx.beginPath();
      ctx.arc(0, 0, body.scanRadius, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 行星磁層防護視覺 (太陽風暴來襲時突顯地球/木星/土星的磁層保護傘！)
    if ((body.isHomeBase || body.hasMagnetosphere) && state.solarStorm && state.solarStorm.warning) {
      ctx.strokeStyle = 'rgba(96, 165, 250, 0.45)';
      ctx.fillStyle = 'rgba(59, 130, 246, 0.08)';
      ctx.lineWidth = 1.8 * invZoom;
      ctx.beginPath();
      ctx.arc(0, 0, body.scanRadius * 1.05, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    const sunAngle = Math.atan2(-body.y, -body.x); // 指向太陽的方向

    // 土星環（後半圈先畫在球體後面）
    if (body.hasRings) {
      this.drawSaturnRings(ctx, body, true);
    }
    if (body.hasFaintVerticalRing) {
      this.drawUranusRing(ctx, body, true);
    }

    // 大氣邊緣散射輝光 (Fresnel atmospheric glow)
    if (['earth', 'venus', 'jupiter', 'saturn', 'uranus', 'neptune', 'mars'].includes(body.id)) {
      const atmo = ctx.createRadialGradient(0, 0, body.radius * 0.88, 0, 0, body.radius * 1.24);
      atmo.addColorStop(0, body.accentColor + '44');
      atmo.addColorStop(1, body.color + '00');
      ctx.fillStyle = atmo;
      ctx.beginPath();
      ctx.arc(0, 0, body.radius * 1.24, 0, Math.PI * 2);
      ctx.fill();
    }

    // 繪製高解析程序貼圖
    const tex = this.planetTextures.get(body.id);
    if (tex) {
      ctx.drawImage(tex, -body.radius, -body.radius, body.radius * 2, body.radius * 2);
    } else {
      ctx.fillStyle = body.color;
      ctx.beginPath();
      ctx.arc(0, 0, body.radius, 0, Math.PI * 2);
      ctx.fill();
    }

    // 真實日夜晨昏線陰影 (背向太陽的半球呈現深邃夜面)
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, body.radius + 0.4, 0, Math.PI * 2);
    ctx.clip();
    ctx.rotate(sunAngle);
    const shadowGrad = ctx.createLinearGradient(body.radius * 0.55, 0, -body.radius * 0.85, 0);
    shadowGrad.addColorStop(0, 'rgba(0, 0, 0, 0)');
    shadowGrad.addColorStop(0.45, 'rgba(2, 6, 16, 0.25)');
    shadowGrad.addColorStop(0.75, 'rgba(2, 5, 14, 0.84)');
    shadowGrad.addColorStop(1, 'rgba(1, 3, 10, 0.94)');
    ctx.fillStyle = shadowGrad;
    ctx.fillRect(-body.radius * 1.2, -body.radius * 1.2, body.radius * 2.4, body.radius * 2.4);
    ctx.restore();

    // 土星環（前半圈蓋在球體前方，形成立體遮擋！）
    if (body.hasRings) {
      this.drawSaturnRings(ctx, body, false);
    }
    if (body.hasFaintVerticalRing) {
      this.drawUranusRing(ctx, body, false);
    }

    // 星球標籤（依縮放倍率自動保持清晰易讀大小，遠距時隱藏月球標籤避免重疊）
    if (!(body.id === 'moon' && this.camera.zoom < 0.55)) {
      const fontSize = Math.max(10.5, Math.min(13.5, 12)) * invZoom;
      ctx.font = `600 ${fontSize}px "Inter", "Noto Sans TC", system-ui, sans-serif`;
      ctx.textAlign = 'center';
      const labelY = (body.hasRings ? body.ringOuter * 0.55 : body.radius) + 14 * invZoom;
      ctx.fillStyle = isScanned ? '#a7f3d0' : '#e2e8f0';
      ctx.fillText(`${body.name}${isScanned ? ' ✓' : ''}`, 0, labelY);
    }

    ctx.restore();
  }

  drawSaturnRings(ctx, body, isBackHalf) {
    ctx.save();
    ctx.rotate(-0.34);
    ctx.scale(1, 0.42);

    ctx.beginPath();
    if (isBackHalf) {
      ctx.rect(-body.ringOuter - 4, -body.ringOuter - 4, (body.ringOuter + 4) * 2, body.ringOuter + 4);
    } else {
      ctx.rect(-body.ringOuter - 4, 0, (body.ringOuter + 4) * 2, body.ringOuter + 4);
    }
    ctx.clip();

    const rings = [
      [body.ringOuter, 5.5, 'rgba(226, 203, 158, 0.48)'],
      [body.ringOuter - 8, 6.5, 'rgba(244, 227, 188, 0.72)'],
      // 卡西尼環縫留空
      [body.ringInner + 6, 5.0, 'rgba(205, 182, 140, 0.52)'],
    ];
    for (const [r, w, col] of rings) {
      ctx.strokeStyle = col;
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  drawUranusRing(ctx, body, isBackHalf) {
    ctx.save();
    ctx.rotate(0.18);
    ctx.scale(0.36, 1); // 98度橫躺自轉的垂直星環！
    ctx.beginPath();
    if (isBackHalf) {
      ctx.rect(-body.radius * 2, -body.radius * 2, body.radius * 2, body.radius * 4);
    } else {
      ctx.rect(0, -body.radius * 2, body.radius * 2, body.radius * 4);
    }
    ctx.clip();
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.42)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, 0, body.radius * 1.65, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // 外星系彗星渲染：核心物理知識——藍白色離子尾永遠背向太陽，暖白塵埃尾向軌道後方微彎！
  drawInterstellarComet(ctx, comet, state, t) {
    const invZoom = 1 / this.camera.zoom;
    const distToSun = Math.hypot(comet.x, comet.y);
    // 越靠近太陽，受熱昇華越劇烈，彗尾越長越亮！
    const heatFactor = Math.max(0.08, Math.min(1.0, (1750 - distToSun) / 1350));
    const tailLen = (55 + heatFactor * 260);

    // 背向太陽單位向量
    const antiSunX = comet.x / Math.max(1, distToSun);
    const antiSunY = comet.y / Math.max(1, distToSun);

    // 反速度方向單位向量
    const speed = Math.hypot(comet.vx, comet.vy) || 1;
    const backVx = -comet.vx / speed;
    const backVy = -comet.vy / speed;

    ctx.save();

    // 彗星預測雙曲線路徑提示
    if (comet.trail && comet.trail.length > 2) {
      ctx.strokeStyle = 'rgba(103, 232, 249, 0.22)';
      ctx.lineWidth = 1.2 * invZoom;
      ctx.beginPath();
      for (let i = 0; i < comet.trail.length; i++) {
        const pt = comet.trail[i];
        if (i === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      }
      ctx.stroke();
    }

    // 1. 彎曲暖白色塵埃尾 (介於背向太陽與飛行反方向之間)
    const dustEndX = comet.x + (antiSunX * 0.62 + backVx * 0.48) * tailLen * 0.92;
    const dustEndY = comet.y + (antiSunY * 0.62 + backVy * 0.48) * tailLen * 0.92;
    const dustCtrlX = comet.x + antiSunX * tailLen * 0.42;
    const dustCtrlY = comet.y + antiSunY * tailLen * 0.42;

    const dustGrad = ctx.createLinearGradient(comet.x, comet.y, dustEndX, dustEndY);
    dustGrad.addColorStop(0, `rgba(254, 243, 199, ${0.65 * heatFactor})`);
    dustGrad.addColorStop(0.45, `rgba(253, 230, 138, ${0.28 * heatFactor})`);
    dustGrad.addColorStop(1, 'rgba(253, 230, 138, 0)');
    ctx.strokeStyle = dustGrad;
    ctx.lineWidth = comet.radius * (2.6 + heatFactor * 2.8);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(comet.x, comet.y);
    ctx.quadraticCurveTo(dustCtrlX, dustCtrlY, dustEndX, dustEndY);
    ctx.stroke();

    // 2. 筆直藍青色離子尾 (嚴格背向太陽，由太陽風高速吹拂！)
    const ionEndX = comet.x + antiSunX * tailLen * 1.18;
    const ionEndY = comet.y + antiSunY * tailLen * 1.18;
    const ionGrad = ctx.createLinearGradient(comet.x, comet.y, ionEndX, ionEndY);
    ionGrad.addColorStop(0, `rgba(103, 232, 249, ${0.88 * heatFactor})`);
    ionGrad.addColorStop(0.5, `rgba(56, 189, 248, ${0.38 * heatFactor})`);
    ionGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.strokeStyle = ionGrad;
    ctx.lineWidth = comet.radius * (1.5 + heatFactor * 1.4);
    ctx.beginPath();
    ctx.moveTo(comet.x, comet.y);
    ctx.lineTo(ionEndX, ionEndY);
    ctx.stroke();

    // 3. 翠綠青色彗髮 (Coma) 與冰岩彗核
    const coma = ctx.createRadialGradient(comet.x, comet.y, 1, comet.x, comet.y, comet.radius * (2.6 + heatFactor * 2.2));
    coma.addColorStop(0, '#ffffff');
    coma.addColorStop(0.32, 'rgba(103, 232, 249, 0.85)');
    coma.addColorStop(0.7, 'rgba(45, 212, 191, 0.25)');
    coma.addColorStop(1, 'rgba(45, 212, 191, 0)');
    ctx.fillStyle = coma;
    ctx.beginPath();
    ctx.arc(comet.x, comet.y, comet.radius * (2.6 + heatFactor * 2.2), 0, Math.PI * 2);
    ctx.fill();

    // 掃描圈標示
    ctx.strokeStyle = state.scannedBodies.has(comet.id) ? 'rgba(52, 211, 153, 0.65)' : 'rgba(103, 232, 249, 0.55)';
    ctx.lineWidth = 1.4 * invZoom;
    ctx.setLineDash([5 * invZoom, 4 * invZoom]);
    ctx.beginPath();
    ctx.arc(comet.x, comet.y, comet.scanRadius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    const fontSize = 12 * invZoom;
    ctx.font = `700 ${fontSize}px "Inter", "Noto Sans TC", sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#67e8f9';
    ctx.fillText(`☄️ ${comet.name}${state.scannedBodies.has(comet.id) ? ' ✓' : ''}`, comet.x, comet.y - comet.radius * 3 - 8 * invZoom);

    ctx.restore();
  }

  drawPredictedTrajectory(ctx, state) {
    const path = state.predictedPath;
    const invZoom = 1 / this.camera.zoom;

    ctx.save();
    ctx.lineWidth = 1.8 * invZoom;

    for (let i = 0; i < path.length - 1; i++) {
      const p1 = path[i];
      const p2 = path[i + 1];
      const alpha = Math.max(0.12, 0.85 * (1 - i / path.length));

      if (p2.danger) {
        ctx.strokeStyle = `rgba(248, 113, 113, ${alpha})`;
      } else if (p2.inPlanetSOI) {
        // 進入行星重力彈弓／捕獲區時顯示醒目琥珀金色！
        ctx.strokeStyle = `rgba(251, 191, 36, ${Math.min(0.95, alpha + 0.2)})`;
      } else {
        ctx.strokeStyle = `rgba(56, 189, 248, ${alpha})`;
      }

      if (i % 2 === 0 || p2.inPlanetSOI) {
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();
      }
    }

    // 標出撞擊預警點（含該星球未來抵達位置的虛線輪廓）或重力彈弓拐點
    const last = path[path.length - 1];
    if (last && last.collision) {
      if (last.bodyR) {
        ctx.strokeStyle = 'rgba(248, 113, 113, 0.45)';
        ctx.lineWidth = 1.2 * invZoom;
        ctx.setLineDash([4 * invZoom, 4 * invZoom]);
        ctx.beginPath();
        ctx.arc(last.bodyX, last.bodyY, last.bodyR, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.strokeStyle = '#ef4444';
      ctx.fillStyle = 'rgba(239, 68, 68, 0.25)';
      ctx.lineWidth = 2 * invZoom;
      ctx.beginPath();
      ctx.arc(last.x, last.y, 7.5 * invZoom, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.font = `700 ${11 * invZoom}px "Inter", "Noto Sans TC", sans-serif`;
      ctx.fillStyle = '#fca5a5';
      ctx.textAlign = 'center';
      ctx.fillText(`⚠️ 預計撞擊${last.collision}`, last.x, last.y - 12 * invZoom);
    } else if (state.predictedSlingshotGain && state.predictedSlingshotGain > 12) {
      const peak = state.predictedSlingshotPoint;
      if (peak) {
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 1.6 * invZoom;
        ctx.beginPath();
        ctx.arc(peak.x, peak.y, 8 * invZoom, 0, Math.PI * 2);
        ctx.stroke();
        ctx.font = `700 ${11 * invZoom}px "Inter", "Noto Sans TC", sans-serif`;
        ctx.fillStyle = '#fde68a';
        ctx.textAlign = 'center';
        ctx.fillText(`🚀 預測重力彈弓 +${Math.round(state.predictedSlingshotGain)} Δv`, peak.x, peak.y - 13 * invZoom);
      }
    }

    ctx.restore();
  }

  drawExhaustParticles(ctx) {
    for (let i = this.exhaustParticles.length - 1; i >= 0; i--) {
      const p = this.exhaustParticles[i];
      p.x += p.vx * 0.016;
      p.y += p.vy * 0.016;
      p.life -= 0.045;
      if (p.life <= 0) {
        this.exhaustParticles.splice(i, 1);
        continue;
      }
      ctx.globalAlpha = p.life * 0.8;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * p.life, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // 寫實航海家／卡西尼風格深空探測船 (Voyager Deep-Space Probe)
  drawSpacecraft(ctx, state, t) {
    const ship = state.ship;
    const invZoom = Math.max(0.75, Math.min(2.6, 1 / this.camera.zoom));

    ctx.save();
    ctx.translate(ship.x, ship.y);

    // 過熱或護盾受擊輝光
    if (ship.heatWarning) {
      const heatGlow = ctx.createRadialGradient(0, 0, 4, 0, 0, 22 * invZoom);
      heatGlow.addColorStop(0, 'rgba(251, 146, 60, 0.55)');
      heatGlow.addColorStop(1, 'rgba(239, 68, 68, 0)');
      ctx.fillStyle = heatGlow;
      ctx.beginPath();
      ctx.arc(0, 0, 22 * invZoom, 0, Math.PI * 2);
      ctx.fill();
    }

    // 掃描雷達波紋動畫
    if (state.activeScanningBody) {
      const pulse = (t * 1.6) % 1;
      ctx.strokeStyle = `rgba(52, 211, 153, ${(1 - pulse) * 0.7})`;
      ctx.lineWidth = 1.6 * invZoom;
      ctx.beginPath();
      ctx.arc(0, 0, (10 + pulse * 26) * invZoom, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.rotate(ship.angle);
    ctx.scale(invZoom, invZoom);

    // 離子推進器電漿噴流
    if (ship.thrusting) {
      const flameLen = 13 + Math.sin(t * 45) * 3.5;
      const flameGrad = ctx.createLinearGradient(-5, 0, -5 - flameLen, 0);
      flameGrad.addColorStop(0, '#ffffff');
      flameGrad.addColorStop(0.35, ship.retroActive ? '#fbbf24' : '#38bdf8');
      flameGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = flameGrad;
      ctx.beginPath();
      ctx.moveTo(-5, -3.2);
      ctx.lineTo(-5 - flameLen, 0);
      ctx.lineTo(-5, 3.2);
      ctx.closePath();
      ctx.fill();
    }

    // 兩側深藍太陽能翼／RTG 核電池支架
    ctx.fillStyle = '#1e3a8a';
    ctx.strokeStyle = '#93c5fd';
    ctx.lineWidth = 0.8;
    ctx.fillRect(-3.5, -13.5, 5.5, 8.5);
    ctx.strokeRect(-3.5, -13.5, 5.5, 8.5);
    ctx.fillRect(-3.5, 5.0, 5.5, 8.5);
    ctx.strokeRect(-3.5, 5.0, 5.5, 8.5);

    // 金色多層隔熱薄膜八角船身 (Gold Mylar Bus)
    ctx.fillStyle = '#d97706';
    ctx.strokeStyle = '#fde68a';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(-5.5, -4.5, 10, 9, 2);
    ctx.fill();
    ctx.stroke();

    // 前方白色高增益拋物面碟型天線與磁力計探針
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.ellipse(4.5, 0, 2.6, 5.5, 0, -Math.PI / 2, Math.PI / 2);
    ctx.fill();

    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(6.5, 0);
    ctx.lineTo(11.5, 0);
    ctx.stroke();

    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(11.8, 0, 1.3, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  drawAimingVector(ctx, state) {
    const { ship, aiming } = state;
    const invZoom = 1 / this.camera.zoom;
    const endX = ship.x + aiming.dvx * 2.2;
    const endY = ship.y + aiming.dvy * 2.2;

    ctx.save();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2.2 * invZoom;
    ctx.beginPath();
    ctx.moveTo(ship.x, ship.y);
    ctx.lineTo(endX, endY);
    ctx.stroke();

    // 箭頭
    const ang = Math.atan2(aiming.dvy, aiming.dvx);
    const head = 8 * invZoom;
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.moveTo(endX, endY);
    ctx.lineTo(endX - Math.cos(ang - 0.45) * head, endY - Math.sin(ang - 0.45) * head);
    ctx.lineTo(endX - Math.cos(ang + 0.45) * head, endY - Math.sin(ang + 0.45) * head);
    ctx.closePath();
    ctx.fill();

    ctx.font = `700 ${11.5 * invZoom}px "JetBrains Mono", monospace`;
    ctx.fillStyle = '#bae6fd';
    ctx.textAlign = 'center';
    ctx.fillText(
      `Δv ${aiming.magnitude.toFixed(1)} | 耗油 ${aiming.fuelCost.toFixed(1)}%`,
      endX,
      endY - 12 * invZoom
    );
    ctx.restore();
  }

  drawMinimap(state) {
    const ctx = this.minimapCtx;
    const size = 168;
    const cx = size / 2;
    const cy = size / 2;
    const isGalactic = state.sector === 'galactic';
    const maxRange = isGalactic ? 1020 : 2300;
    const scale = (size / 2 - 10) / maxRange;

    ctx.clearRect(0, 0, size, size);

    ctx.fillStyle = 'rgba(4, 9, 20, 0.86)';
    ctx.beginPath();
    ctx.arc(cx, cy, size / 2 - 2, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = isGalactic ? 'rgba(168, 85, 247, 0.45)' : 'rgba(56, 189, 248, 0.28)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    const rings = isGalactic ? [320, 640, 940] : [430, 880, 1490, 2260];
    for (const r of rings) {
      ctx.strokeStyle = r === 2260 ? 'rgba(56, 189, 248, 0.28)' : 'rgba(148, 163, 184, 0.14)';
      ctx.beginPath();
      ctx.arc(cx, cy, r * scale, 0, Math.PI * 2);
      ctx.stroke();
    }

    const activeBodies = isGalactic ? state.galacticBodies : state.bodies;
    for (const b of activeBodies) {
      if (b.id === 'moon') continue;
      const mx = cx + b.x * scale;
      const my = cy + b.y * scale;
      ctx.fillStyle = b.isBlackHole ? '#f97316' : b.id === 'sun' ? '#fbbf24' : b.color;
      ctx.beginPath();
      ctx.arc(mx, my, b.isBlackHole ? 4.2 : b.id === 'sun' ? 3.5 : 2.6, 0, Math.PI * 2);
      ctx.fill();
    }

    if (!isGalactic && state.comet && state.comet.active) {
      const mx = cx + state.comet.x * scale;
      const my = cy + state.comet.y * scale;
      if (Math.hypot(mx - cx, my - cy) < size / 2 - 4) {
        ctx.fillStyle = '#67e8f9';
        ctx.beginPath();
        ctx.arc(mx, my, 2.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    const sx = Math.max(8, Math.min(size - 8, cx + state.ship.x * scale));
    const sy = Math.max(8, Math.min(size - 8, cy + state.ship.y * scale));
    ctx.fillStyle = '#34d399';
    ctx.beginPath();
    ctx.arc(sx, sy, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(52, 211, 153, 0.55)';
    ctx.beginPath();
    ctx.arc(sx, sy, 6.2, 0, Math.PI * 2);
    ctx.stroke();
  }
}

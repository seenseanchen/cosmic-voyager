// 多體牛頓引力物理引擎（支援「太陽系行星尺度」與「銀河系局部星區尺度」雙模式無縫模擬與未來軌道預測）
import { PHYSICS_CONSTANTS, CELESTIAL_BODIES, INTERSTELLAR_COMET_TEMPLATE } from './solarData.js';
import { GALACTIC_BODIES } from './galacticData.js';

export function createInitialBodies() {
  return CELESTIAL_BODIES.map((tpl) => ({
    ...tpl,
    angle: tpl.initialAngle || 0,
    x: tpl.orbitRadius || 0,
    y: 0,
    vx: 0,
    vy: 0,
  }));
}

export function createGalacticBodies() {
  return GALACTIC_BODIES.map((tpl) => ({
    ...tpl,
    baseX: tpl.x,
    baseY: tpl.y,
    subStars: [],
    beamAngle: 0,
  }));
}

export function createAsteroidBelt(count = 210) {
  const asteroids = [];
  const colors = ['#78716c', '#8c8279', '#655e57', '#9ca3af', '#71685f'];
  for (let i = 0; i < count; i++) {
    const r = 680 + Math.random() * 105;
    const angle = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.12;
    const omega = Math.sqrt(PHYSICS_CONSTANTS.SUN_GM / (r * r * r));
    const size = 1.3 + Math.random() * 2.5;
    asteroids.push({
      r,
      angle,
      omega,
      x: Math.cos(angle) * r,
      y: Math.sin(angle) * r,
      rx: size * (1 + Math.random() * 0.45),
      ry: size * (0.65 + Math.random() * 0.35),
      rot: Math.random() * Math.PI * 2,
      rotSpeed: (Math.random() - 0.5) * 1.2,
      color: colors[i % colors.length],
    });
  }
  return asteroids;
}

// 更新太陽系內所有行星與天然衛星的克卜勒公轉位置與瞬時速度
export function updateCelestialBodiesAtTime(bodies, simTime) {
  const sunGm = PHYSICS_CONSTANTS.SUN_GM;

  for (const b of bodies) {
    if (b.id === 'sun') {
      b.x = 0;
      b.y = 0;
      b.vx = 0;
      b.vy = 0;
      continue;
    }
    if (b.parentId) continue;

    const a = b.orbitRadius;
    const e = b.eccentricity || 0;
    const tiltY = b.orbitTiltY || 1;
    const bAxis = a * Math.sqrt(1 - e * e) * tiltY;
    const focusOffset = a * e;
    const rot = b.id === 'pluto' ? 0.22 : 0;

    const omega = Math.sqrt(sunGm / (a * a * a));
    const theta = (b.initialAngle || 0) + omega * simTime;
    b.angle = theta;

    const rawX = -focusOffset + a * Math.cos(theta);
    const rawY = bAxis * Math.sin(theta);
    const rawVx = -a * omega * Math.sin(theta);
    const rawVy = bAxis * omega * Math.cos(theta);

    if (rot !== 0) {
      const cr = Math.cos(rot);
      const sr = Math.sin(rot);
      b.x = rawX * cr - rawY * sr;
      b.y = rawX * sr + rawY * cr;
      b.vx = rawVx * cr - rawVy * sr;
      b.vy = rawVx * sr + rawVy * cr;
    } else {
      b.x = rawX;
      b.y = rawY;
      b.vx = rawVx;
      b.vy = rawVy;
    }
  }

  for (const b of bodies) {
    if (!b.parentId) continue;
    const parent = bodies.find((p) => p.id === b.parentId);
    if (!parent) continue;

    const r = b.orbitRadius;
    const omega = Math.sqrt(parent.gm / (r * r * r)) * (b.orbitSpeedMultiplier || 1);
    const theta = (b.initialAngle || 0) + omega * simTime;
    b.angle = theta;

    b.x = parent.x + r * Math.cos(theta);
    b.y = parent.y + r * Math.sin(theta);
    b.vx = parent.vx - r * omega * Math.sin(theta);
    b.vy = parent.vy + r * omega * Math.cos(theta);
  }
}

// 更新銀河系局部星區內的雙星／三合星動態互繞與脈衝星燈塔旋轉角
export function updateGalacticBodiesAtTime(galacticBodies, simTime) {
  for (const b of galacticBodies) {
    if (b.isTripleStar) {
      const angAB = simTime * 0.42;
      const angProx = -simTime * 0.16 + 0.8;
      const proxX = b.baseX + Math.cos(angProx) * 64;
      const proxY = b.baseY + Math.sin(angProx) * 64;
      b.subStars = [
        { name: '南門二 A', x: b.baseX + Math.cos(angAB) * 19, y: b.baseY + Math.sin(angAB) * 19, r: 12, color: '#fef08a', gm: 34000 },
        { name: '南門二 B', x: b.baseX - Math.cos(angAB) * 23, y: b.baseY - Math.sin(angAB) * 23, r: 9.5, color: '#fb923c', gm: 26000 },
        { name: '比鄰星', x: proxX, y: proxY, r: 5.5, color: '#ef4444', gm: 8000 },
        {
          name: '比鄰星 b',
          x: proxX + Math.cos(simTime * 1.5) * 14,
          y: proxY + Math.sin(simTime * 1.5) * 14,
          r: 3.2,
          color: '#34d399',
          gm: 0,
        },
      ];
    } else if (b.isSiriusBinary) {
      const ang = simTime * 0.55;
      b.subStars = [
        { name: '天狼星 A', x: b.baseX + Math.cos(ang) * 11, y: b.baseY + Math.sin(ang) * 11, r: 15, color: '#bae6fd', gm: 46000 },
        { name: '天狼星 B (白矮星)', x: b.baseX - Math.cos(ang) * 38, y: b.baseY - Math.sin(ang) * 38, r: 4.2, color: '#ffffff', gm: 36000 },
      ];
    } else if (b.isPulsar) {
      b.beamAngle = simTime * 1.35;
    }
  }
}

export function spawnInterstellarComet(entryAngle = -0.85) {
  const startDist = 2050;
  const x = Math.cos(entryAngle) * startDist;
  const y = Math.sin(entryAngle) * startDist;

  const escapeSpeed = Math.sqrt((2 * PHYSICS_CONSTANTS.SUN_GM) / startDist);
  const speed = escapeSpeed * 1.16;
  const aimOffsetAngle = entryAngle + Math.PI + 0.24;

  const comet = {
    ...INTERSTELLAR_COMET_TEMPLATE,
    active: true,
    x,
    y,
    vx: Math.cos(aimOffsetAngle) * speed,
    vy: Math.sin(aimOffsetAngle) * speed,
    trail: [],
  };

  comet.trail = computeCometPreviewTrail(comet);
  return comet;
}

function computeCometPreviewTrail(comet) {
  const pts = [];
  let cx = comet.x;
  let cy = comet.y;
  let cvx = comet.vx;
  let cvy = comet.vy;
  const dt = 1.6;
  const sunGm = PHYSICS_CONSTANTS.SUN_GM;

  for (let i = 0; i < 160; i++) {
    pts.push({ x: cx, y: cy });
    const r2 = cx * cx + cy * cy + 200;
    const r = Math.sqrt(r2);
    const acc = -sunGm / r2;
    cvx += (cx / r) * acc * dt;
    cvy += (cy / r) * acc * dt;
    cx += cvx * dt;
    cy += cvy * dt;
    if (r > 2350 && i > 40) break;
  }
  return pts;
}

export function stepComet(comet, dt) {
  if (!comet || !comet.active) return;
  const subSteps = 4;
  const h = dt / subSteps;
  const sunGm = PHYSICS_CONSTANTS.SUN_GM;

  for (let i = 0; i < subSteps; i++) {
    const r2 = comet.x * comet.x + comet.y * comet.y + 180;
    const r = Math.sqrt(r2);
    const acc = -sunGm / r2;
    comet.vx += (comet.x / r) * acc * h;
    comet.vy += (comet.y / r) * acc * h;
    comet.x += comet.vx * h;
    comet.y += comet.vy * h;
  }
}

// 計算某點 (px, py) 受到當前星圖所有天體（含雙星/三合星子恆星與黑洞）的合成重力加速度
export function computeGravityAt(px, py, bodies, comet = null, sector = 'solar') {
  let ax = 0;
  let ay = 0;
  let dominantBody = bodies[0];
  let maxLocalPull = 0;
  let nearestBody = null;
  let nearestDist = Infinity;

  const soft2 = PHYSICS_CONSTANTS.SOFTENING * PHYSICS_CONSTANTS.SOFTENING * 0.45;

  for (const b of bodies) {
    const dx = b.x - px;
    const dy = b.y - py;
    const dist2 = dx * dx + dy * dy;
    const dist = Math.sqrt(dist2);

    // 若為雙星／三合星系統且距離較近，直接由各子恆星真實位置計算多體引力！
    if (sector === 'galactic' && b.subStars && b.subStars.length > 0 && dist < 260) {
      let sysPull = 0;
      for (const sub of b.subStars) {
        if (!sub.gm) continue;
        const sdx = sub.x - px;
        const sdy = sub.y - py;
        const sd2 = sdx * sdx + sdy * sdy;
        const sd = Math.sqrt(sd2);
        const acc = sub.gm / (sd2 + 95);
        if (sd > 0.001) {
          ax += (sdx / sd) * acc;
          ay += (sdy / sd) * acc;
        }
        sysPull += acc;
      }
      if (sysPull > maxLocalPull) {
        maxLocalPull = sysPull;
        dominantBody = b;
      }
    } else {
      const softening = b.id === 'sun' || b.isBlackHole ? 140 : b.isNebula ? 2200 : soft2;
      const accelMag = (PHYSICS_CONSTANTS.G * b.gm) / (dist2 + softening);

      if (dist > 0.001) {
        ax += (dx / dist) * accelMag;
        ay += (dy / dist) * accelMag;
      }

      if (sector === 'galactic') {
        if (accelMag > maxLocalPull) {
          maxLocalPull = accelMag;
          dominantBody = b;
        }
      } else if (b.id === 'sun') {
        if (maxLocalPull === 0) {
          maxLocalPull = accelMag * 0.35;
          dominantBody = b;
        }
      } else if (dist <= b.soiRadius && accelMag > maxLocalPull * 0.45) {
        maxLocalPull = accelMag;
        dominantBody = b;
      }
    }

    if ((sector === 'galactic' || b.id !== 'sun') && dist < nearestDist) {
      nearestDist = dist;
      nearestBody = b;
    }
  }

  if (sector === 'solar' && comet && comet.active) {
    const dx = comet.x - px;
    const dy = comet.y - py;
    const dist = Math.hypot(dx, dy);
    if (dist < nearestDist) {
      nearestDist = dist;
      nearestBody = comet;
    }
    if (dist > 1) {
      const accelMag = comet.gm / (dist * dist + 60);
      ax += (dx / dist) * accelMag;
      ay += (dy / dist) * accelMag;
    }
  }

  return { ax, ay, dominantBody, nearestBody, nearestDist };
}

export function placeShipInOrbit(ship, targetBody) {
  const orbitDist = (targetBody.isBlackHole ? targetBody.accretionOuter + 45 : targetBody.radius + 14.5);
  const launchAngle = Math.atan2(targetBody.y, targetBody.x) + 0.55;
  ship.x = targetBody.x + Math.cos(launchAngle) * orbitDist;
  ship.y = targetBody.y + Math.sin(launchAngle) * orbitDist;

  const soft2 = PHYSICS_CONSTANTS.SOFTENING * PHYSICS_CONSTANTS.SOFTENING * 0.45;
  const vCirc = Math.sqrt((targetBody.gm * orbitDist) / (orbitDist * orbitDist + soft2));
  ship.vx = (targetBody.vx || 0) - Math.sin(launchAngle) * vCirc;
  ship.vy = (targetBody.vy || 0) + Math.cos(launchAngle) * vCirc;
  ship.angle = Math.atan2(ship.vy, ship.vx);
  ship.thrusting = false;
  ship.retroActive = false;
  ship.heatWarning = false;
}

// 預測未來彎曲軌道線（同時支援太陽系行星與銀河系黑洞／三合星重力場！）
export function predictTrajectory(
  ship,
  simTime,
  bodiesTemplate,
  extraDvx = 0,
  extraDvy = 0,
  steps = 320,
  stepDt = 0.11,
  sector = 'solar'
) {
  const futureBodies = bodiesTemplate.map((b) => ({
    ...b,
    subStars: b.subStars ? b.subStars.map((s) => ({ ...s })) : [],
  }));
  let px = ship.x;
  let py = ship.y;
  let pvx = ship.vx + extraDvx;
  let pvy = ship.vy + extraDvy;
  let t = simTime;

  const initialSpeed = Math.hypot(pvx, pvy);
  let maxSlingshotGain = 0;
  let slingshotPoint = null;
  let touchedSOI = false;

  const path = [{ x: px, y: py, inPlanetSOI: false, danger: false }];
  const soft2 = PHYSICS_CONSTANTS.SOFTENING * PHYSICS_CONSTANTS.SOFTENING * 0.45;

  for (let i = 0; i < steps; i++) {
    if (sector === 'solar') {
      updateCelestialBodiesAtTime(futureBodies, t);
    } else {
      updateGalacticBodiesAtTime(futureBodies, t);
    }

    let ax = 0;
    let ay = 0;
    let inPlanetSOI = false;
    let danger = false;
    let collidedBody = null;

    for (const b of futureBodies) {
      const dx = b.x - px;
      const dy = b.y - py;
      const d2 = dx * dx + dy * dy;
      const d = Math.sqrt(d2);

      if (!b.noCollision) {
        const hitR = b.isBlackHole ? b.eventHorizon : b.radius + 1.8;
        if (d <= hitR) {
          collidedBody = b;
          break;
        }
        if (sector === 'galactic' && b.subStars && b.subStars.length > 0) {
          const hitSub = b.subStars.find((s) => s.gm > 0 && Math.hypot(s.x - px, s.y - py) <= s.r + 1.5);
          if (hitSub) {
            collidedBody = { name: hitSub.name, x: hitSub.x, y: hitSub.y, radius: hitSub.r };
            break;
          }
        }
      }

      if ((b.id === 'sun' || b.isBlackHole) && b.dangerRadius && d < b.dangerRadius) {
        danger = true;
      }
      if ((sector === 'galactic' || b.id !== 'sun') && d < b.soiRadius * 0.95) {
        inPlanetSOI = true;
        touchedSOI = true;
      }

      if (sector === 'galactic' && b.subStars && b.subStars.length > 0 && d < 260) {
        for (const sub of b.subStars) {
          if (!sub.gm) continue;
          const sdx = sub.x - px;
          const sdy = sub.y - py;
          const sd2 = sdx * sdx + sdy * sdy;
          const sd = Math.sqrt(sd2);
          const acc = sub.gm / (sd2 + 95);
          ax += (sdx / sd) * acc;
          ay += (sdy / sd) * acc;
        }
      } else {
        const softening = b.id === 'sun' || b.isBlackHole ? 140 : b.isNebula ? 2200 : soft2;
        const acc = b.gm / (d2 + softening);
        ax += (dx / d) * acc;
        ay += (dy / d) * acc;
      }
    }

    if (collidedBody) {
      path.push({
        x: px,
        y: py,
        inPlanetSOI,
        danger: true,
        collision: collidedBody.isBlackHole ? '黑洞事件視界' : collidedBody.name,
        bodyX: collidedBody.x,
        bodyY: collidedBody.y,
        bodyR: collidedBody.isBlackHole ? collidedBody.eventHorizon : collidedBody.radius,
      });
      break;
    }

    pvx += ax * stepDt;
    pvy += ay * stepDt;
    px += pvx * stepDt;
    py += pvy * stepDt;
    t += stepDt;

    if (touchedSOI) {
      const curSpeed = Math.hypot(pvx, pvy);
      const gain = curSpeed - initialSpeed;
      if (gain > maxSlingshotGain) {
        maxSlingshotGain = gain;
        slingshotPoint = { x: px, y: py };
      }
    }

    path.push({ x: px, y: py, inPlanetSOI, danger });
  }

  return {
    path,
    slingshotGain: maxSlingshotGain,
    slingshotPoint,
  };
}

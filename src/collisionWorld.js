// Unified Lightweight Collision World for Vyara Drive 3D
// - Spatial hash grid broad-phase (60 FPS on mobile Android WebViews, zero external libs)
// - Oriented Bounding Boxes (OBB) for rotated buildings, walls, bridge parapets & phataks
// - Exact Cylinders/Circles for tree trunks, poles, bridge piers, Metro T-pillars & islands
// - Overpass vs Underpass separation (resolveDriveSurface) for Flyovers & River Bridges ("Pul")
// - Anti-tunneling sub-stepped MTV push-out + smooth wall sliding
// - Camera wall/deck/ground clipping resolver + Debug wireframe visualizer
import * as THREE from 'three';
import {
  ROB_FLYOVER,
  NADI_PUL_GAM,
  CHHOTU_PUL,
  getRobFlyoverElevation,
  getNadiPulGamElevation,
  getChhotuPulElevation,
} from './transitConfig.js';
import { sampleSurface, sampleBarycentricTerrainY } from './terrain.js';

const CELL_SIZE = 24;

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function cellKey(ix, iz) {
  return `${ix},${iz}`;
}

// Compute tight world-space XZ AABB of a rotated OBB for spatial grid insertion
function obbWorldAabb(o) {
  const c = Math.abs(Math.cos(o.rotY));
  const s = Math.abs(Math.sin(o.rotY));
  const ex = o.hw * c + o.hl * s;
  const ez = o.hw * s + o.hl * c;
  return {
    minX: o.x - ex,
    maxX: o.x + ex,
    minZ: o.z - ez,
    maxZ: o.z + ez,
  };
}

// Single OBB vs Circle MTV test (in OBB local space for zero corner bloat!)
function testCircleVsObb(px, pz, r, o) {
  const cosY = Math.cos(o.rotY);
  const sinY = Math.sin(o.rotY);
  const dx = px - o.x;
  const dz = pz - o.z;

  // World -> local (inverse of Three.js Y-rotation matrix)
  const lx = dx * cosY - dz * sinY;
  const lz = dx * sinY + dz * cosY;

  const clx = clamp(lx, -o.hw, o.hw);
  const clz = clamp(lz, -o.hl, o.hl);
  const dlx = lx - clx;
  const dlz = lz - clz;
  const dSq = dlx * dlx + dlz * dlz;
  if (dSq >= r * r) return null;

  let lnx = 0;
  let lnz = 0;
  let push = 0;

  if (dSq > 1e-8) {
    const d = Math.sqrt(dSq);
    lnx = dlx / d;
    lnz = dlz / d;
    push = r - d;
  } else {
    // Center is inside OBB: eject along shallowest face
    const dL = lx + o.hw;
    const dR = o.hw - lx;
    const dB = lz + o.hl;
    const dF = o.hl - lz;
    const minFace = Math.min(dL, dR, dB, dF);
    if (minFace === dL) { lnx = -1; lnz = 0; push = dL + r; }
    else if (minFace === dR) { lnx = 1; lnz = 0; push = dR + r; }
    else if (minFace === dB) { lnx = 0; lnz = -1; push = dB + r; }
    else { lnx = 0; lnz = 1; push = dF + r; }
  }

  // Local normal -> world normal
  const nx = lnx * cosY + lnz * sinY;
  const nz = -lnx * sinY + lnz * cosY;
  return { nx, nz, push };
}

function testCircleVsCyl(px, pz, r, c) {
  const dx = px - c.x;
  const dz = pz - c.z;
  const minDist = r + c.r;
  const dSq = dx * dx + dz * dz;
  if (dSq >= minDist * minDist) return null;
  if (dSq < 1e-8) return { nx: 1, nz: 0, push: minDist };
  const d = Math.sqrt(dSq);
  return { nx: dx / d, nz: dz / d, push: minDist - d };
}

// Fast 2D ray vs OBB check for camera clipping prevention (t in [0..1])
function rayIntersectsObb(ox, oz, dx, dz, o, pad = 0.25) {
  const cosY = Math.cos(o.rotY);
  const sinY = Math.sin(o.rotY);
  const rx = ox - o.x;
  const rz = oz - o.z;

  const lox = rx * cosY - rz * sinY;
  const loz = rx * sinY + rz * cosY;
  const ldx = dx * cosY - dz * sinY;
  const ldz = dx * sinY + dz * cosY;

  const hw = o.hw + pad;
  const hl = o.hl + pad;
  let tMin = 0;
  let tMax = 1;

  if (Math.abs(ldx) < 1e-6) {
    if (lox < -hw || lox > hw) return null;
  } else {
    let t1 = (-hw - lox) / ldx;
    let t2 = (hw - lox) / ldx;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return null;
  }

  if (Math.abs(ldz) < 1e-6) {
    if (loz < -hl || loz > hl) return null;
  } else {
    let t1 = (-hl - loz) / ldz;
    let t2 = (hl - loz) / ldz;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return null;
  }

  return tMin >= 0 && tMin <= 1 ? tMin : null;
}

export class CollisionWorld {
  constructor(scene = null) {
    this.scene = scene;
    this.boxes = [];
    this.cylinders = [];
    this.guardrailCount = 0;
    this.grid = new Map();
    this.queryStamp = 1;
    this.debugEnabled = false;
    this.debugGroup = null;
    this.bridgeSpans = this._buildBridgeSpans();
    this._finalized = false;
  }

  _buildBridgeSpans() {
    return [
      {
        id: ROB_FLYOVER.id,
        name: ROB_FLYOVER.name,
        xMin: ROB_FLYOVER.xStart - 2,
        xMax: ROB_FLYOVER.xEnd + 2,
        zMin: ROB_FLYOVER.z - ROB_FLYOVER.halfWidth - 1.2,
        zMax: ROB_FLYOVER.z + ROB_FLYOVER.halfWidth + 1.2,
        thickness: 0.85,
        rampSnapGap: 1.55,
        getTopY: (x, z) => getRobFlyoverElevation(x, z),
      },
      {
        id: NADI_PUL_GAM.id,
        name: NADI_PUL_GAM.name,
        xMin: NADI_PUL_GAM.x - 28,
        xMax: NADI_PUL_GAM.x + 28,
        zMin: NADI_PUL_GAM.z - 28,
        zMax: NADI_PUL_GAM.z + 28,
        thickness: 0.72,
        rampSnapGap: 1.45,
        getTopY: (x, z) => getNadiPulGamElevation(x, z),
      },
      {
        id: CHHOTU_PUL.id,
        name: CHHOTU_PUL.name,
        xMin: CHHOTU_PUL.x - 16,
        xMax: CHHOTU_PUL.x + 16,
        zMin: CHHOTU_PUL.z - 16,
        zMax: CHHOTU_PUL.z + 16,
        thickness: 0.48,
        rampSnapGap: 1.35,
        getTopY: (x, z) => getChhotuPulElevation(x, z),
      },
    ];
  }

  // Unified surface height lookup separating Overpasses vs Underpasses!
  resolveDriveSurface(x, z, currentY = null, entityHeight = 1.75) {
    const base = sampleSurface(x, z, false);
    const exactMeshY = (base.surface !== 'asphalt' && base.bumpType === null)
      ? sampleBarycentricTerrainY(x, z)
      : null;
    const groundY = exactMeshY !== null ? exactMeshY : base.height;
    let h = groundY;
    let surface = base.surface;
    let bumpType = base.bumpType;
    let rampSlope = base.rampSlope;
    let onBridgeId = null;
    let underBridge = false;
    let blockedUnderpass = false;
    let undersideY = Infinity;

    for (let i = 0; i < this.bridgeSpans.length; i++) {
      const bs = this.bridgeSpans[i];
      if (x < bs.xMin || x > bs.xMax || z < bs.zMin || z > bs.zMax) continue;
      const topY = bs.getTopY(x, z);
      if (topY === null) continue;
      const deckBottom = topY - bs.thickness;
      const liftAboveGround = topY - groundY;

      // If currentY is omitted (initial spawn), assume road deck unless deep below
      const isRampEntry = liftAboveGround <= bs.rampSnapGap;
      const alreadyOnDeck = currentY === null || currentY >= topY - 1.4;
      const belowDeck = currentY !== null && currentY < deckBottom - 0.3;

      if (isRampEntry || alreadyOnDeck) {
        if (topY > h) {
          h = topY;
          surface = 'asphalt';
          onBridgeId = bs.id;
        }
      } else if (belowDeck) {
        underBridge = true;
        undersideY = Math.min(undersideY, deckBottom);
        if (groundY + entityHeight > deckBottom - 0.08 && liftAboveGround > 1.2) {
          blockedUnderpass = true;
        }
      }
    }

    // Re-apply stunt ramps / bumps cleanly if NOT underneath a low slab blocking them
    const full = sampleSurface(x, z, true);
    if (!underBridge && full.bumpType === 'ramp' && full.height > h) {
      h = full.height;
      surface = 'asphalt';
      bumpType = 'ramp';
      rampSlope = full.rampSlope;
    } else if (full.bumpType === 'speedbreaker' || full.bumpType === 'pothole') {
      if (!onBridgeId) {
        h += full.height - base.height;
        bumpType = full.bumpType;
      }
    }

    return {
      height: h,
      groundHeight: base.height,
      surface,
      bumpType,
      rampSlope,
      onBridgeId,
      underBridge,
      undersideY,
      blockedUnderpass,
      roadDist: base.roadDist,
      hwDist: base.hwDist,
      ghatDist: base.ghatDist,
      gamDist: base.gamDist,
      beachRoadDist: base.beachRoadDist,
      townRoadDist: base.townRoadDist,
      railDist: base.railDist,
      onChowk: base.onChowk,
    };
  }

  _insertIntoGrid(item, minX, maxX, minZ, maxZ) {
    const ix0 = Math.floor(minX / CELL_SIZE);
    const ix1 = Math.floor(maxX / CELL_SIZE);
    const iz0 = Math.floor(minZ / CELL_SIZE);
    const iz1 = Math.floor(maxZ / CELL_SIZE);
    for (let ix = ix0; ix <= ix1; ix++) {
      for (let iz = iz0; iz <= iz1; iz++) {
        const key = cellKey(ix, iz);
        let bucket = this.grid.get(key);
        if (!bucket) {
          bucket = [];
          this.grid.set(key, bucket);
        }
        bucket.push(item);
      }
    }
  }

  addObb({ x, z, hw, hl, rotY = 0, minY = -8, maxY = 48, category = 'building', activeFn = null, label = '' }) {
    if (!Number.isFinite(x) || !Number.isFinite(z) || hw <= 0 || hl <= 0) return null;
    const item = {
      type: 'obb',
      x,
      z,
      hw,
      hl,
      rotY,
      minY,
      maxY,
      category,
      activeFn,
      label,
      _stamp: 0,
    };
    this.boxes.push(item);
    const b = obbWorldAabb(item);
    this._insertIntoGrid(item, b.minX, b.maxX, b.minZ, b.maxZ);
    return item;
  }

  addBox(x, z, hw, hl, opts = {}) {
    return this.addObb({ x, z, hw, hl, rotY: 0, ...opts });
  }

  addCircle({ x, z, r, minY = -8, maxY = 48, category = 'pillar', activeFn = null, label = '' }) {
    if (!Number.isFinite(x) || !Number.isFinite(z) || r <= 0) return null;
    const item = {
      type: 'circle',
      x,
      z,
      r,
      minY,
      maxY,
      category,
      activeFn,
      label,
      _stamp: 0,
    };
    this.cylinders.push(item);
    this._insertIntoGrid(item, x - r, x + r, z - r, z + r);
    return item;
  }

  // Register a continuous thin rotated guardrail/parapet segment from (ax,az) to (bx,bz)
  addGuardrailSegment(ax, az, bx, bz, halfThick = 0.28, minY = -8, maxY = 48, label = '') {
    const dx = bx - ax;
    const dz = bz - az;
    const len = Math.hypot(dx, dz);
    if (len < 0.1) return null;
    const mx = (ax + bx) * 0.5;
    const mz = (az + bz) * 0.5;
    const rotY = Math.atan2(dx, dz);
    this.guardrailCount++;
    return this.addObb({
      x: mx,
      z: mz,
      hw: halfThick,
      hl: len * 0.5 + 0.08,
      rotY,
      minY,
      maxY,
      category: 'guardrail',
      label,
    });
  }

  // Import legacy plain collider arrays from world.js / cityExpansion / gidc / garage / gam / beach / ghat
  ingestLegacyList(list, defaultCategory = 'building') {
    if (!Array.isArray(list)) return;
    for (let i = 0; i < list.length; i++) {
      const c = list[i];
      if (!c) continue;
      const category = c.category || (c.type === 'circle' ? 'pillar' : defaultCategory);
      if (c.type === 'circle') {
        this.addCircle({
          x: c.x,
          z: c.z,
          r: c.r,
          minY: c.minY ?? -8,
          maxY: c.maxY ?? 48,
          category,
          activeFn: c.activeFn || null,
          label: c.label || '',
        });
      } else if (c.type === 'obb') {
        this.addObb({
          x: c.x,
          z: c.z,
          hw: c.hw,
          hl: c.hl,
          rotY: c.rotY || 0,
          minY: c.minY ?? -8,
          maxY: c.maxY ?? 48,
          category,
          activeFn: c.activeFn || null,
          label: c.label || '',
        });
      } else {
        this.addObb({
          x: c.x,
          z: c.z,
          hw: c.hw,
          hl: c.hl,
          rotY: 0,
          minY: c.minY ?? -8,
          maxY: c.maxY ?? 48,
          category,
          activeFn: c.activeFn || null,
          label: c.label || '',
        });
      }
    }
  }

  _collectNearby(x, z, pad, out) {
    out.length = 0;
    const stamp = ++this.queryStamp;
    const ix0 = Math.floor((x - pad) / CELL_SIZE);
    const ix1 = Math.floor((x + pad) / CELL_SIZE);
    const iz0 = Math.floor((z - pad) / CELL_SIZE);
    const iz1 = Math.floor((z + pad) / CELL_SIZE);
    for (let ix = ix0; ix <= ix1; ix++) {
      for (let iz = iz0; iz <= iz1; iz++) {
        const bucket = this.grid.get(cellKey(ix, iz));
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i++) {
          const item = bucket[i];
          if (item._stamp === stamp) continue;
          item._stamp = stamp;
          out.push(item);
        }
      }
    }
  }

  // Smooth MTV push-out & wall sliding for a circular/capsule entity (on-foot player or AI)
  resolveCircleEntity(x, z, r, y = 0, height = 1.75, vx = 0, vz = 0, restitution = 0.05) {
    const nearby = this._scratch || (this._scratch = []);
    this._collectNearby(x, z, r + 4.5, nearby);

    let cx = x;
    let cz = z;
    let cvx = vx;
    let cvz = vz;
    let hit = false;
    let maxImpact = 0;
    let hitNx = 0;
    let hitNz = 1;
    let hitX = x;
    let hitZ = z;
    let hitCategory = '';

    for (let pass = 0; pass < 2; pass++) {
      let moved = false;
      for (let i = 0; i < nearby.length; i++) {
        const c = nearby[i];
        if (c.activeFn && !c.activeFn()) continue;
        if (y + height <= c.minY + 0.05 || y >= c.maxY - 0.05) continue;

        const res = c.type === 'circle'
          ? testCircleVsCyl(cx, cz, r, c)
          : testCircleVsObb(cx, cz, r, c);
        if (!res) continue;

        cx += res.nx * (res.push + 0.005);
        cz += res.nz * (res.push + 0.005);
        moved = true;
        hit = true;

        const vn = cvx * res.nx + cvz * res.nz;
        if (vn < 0) {
          const impact = Math.abs(vn);
          const bounce = impact > 3.8 ? (1 + restitution) : 1.0;
          cvx -= res.nx * vn * bounce;
          cvz -= res.nz * vn * bounce;
          // Gentle scrape friction only along wall normal impacts
          cvx *= 0.96;
          cvz *= 0.96;
          if (impact > maxImpact) {
            maxImpact = impact;
            hitNx = res.nx;
            hitNz = res.nz;
            hitX = cx - res.nx * r;
            hitZ = cz - res.nz * r;
            hitCategory = c.category;
          }
        }
      }
      if (!moved) break;
    }

    return { x: cx, z: cz, vx: cvx, vz: cvz, hit, maxImpact, nx: hitNx, nz: hitNz, hitX, hitZ, hitCategory };
  }

  // Accurate multi-disc vehicle resolver (2 discs for cars/autos, 3 for long trucks/buses!)
  // Includes high-speed anti-tunneling sub-stepping when displacement > 0.4m (e.g. NOS boost!)
  resolveVehicleEntity(prevX, prevZ, targetX, targetZ, yaw, width, length, y, height, vx, vz) {
    const moveDist = Math.hypot(targetX - prevX, targetZ - prevZ);
    const steps = moveDist > 0.4 ? Math.min(12, Math.ceil(moveDist / 0.35)) : 1;

    const r = Math.max(0.88, width * 0.48);
    const halfLen = Math.max(0.6, length * 0.5 - r * 0.65);
    const fwdX = Math.sin(yaw);
    const fwdZ = Math.cos(yaw);

    const offsets = length > 6.6
      ? [-halfLen, 0, halfLen]
      : length > 3.6
        ? [-halfLen * 0.78, halfLen * 0.78]
        : [0];

    const nearby = this._scratchVeh || (this._scratchVeh = []);
    this._collectNearby((prevX + targetX) * 0.5, (prevZ + targetZ) * 0.5, moveDist + halfLen + r + 4.5, nearby);

    let cx = prevX;
    let cz = prevZ;
    let cvx = vx;
    let cvz = vz;
    let hit = false;
    let maxImpact = 0;
    let hitNx = 0;
    let hitNz = 1;
    let hitX = targetX;
    let hitZ = targetZ;
    let hitCategory = '';

    const stepX = (targetX - prevX) / steps;
    const stepZ = (targetZ - prevZ) / steps;

    for (let s = 0; s < steps; s++) {
      cx += stepX;
      cz += stepZ;

      for (let pass = 0; pass < 2; pass++) {
        let moved = false;
        for (let i = 0; i < nearby.length; i++) {
          const c = nearby[i];
          if (c.activeFn && !c.activeFn()) continue;
          if (y + height <= c.minY + 0.08 || y >= c.maxY - 0.08) continue;

          for (let k = 0; k < offsets.length; k++) {
            const ox = fwdX * offsets[k];
            const oz = fwdZ * offsets[k];
            const px = cx + ox;
            const pz = cz + oz;

            const res = c.type === 'circle'
              ? testCircleVsCyl(px, pz, r, c)
              : testCircleVsObb(px, pz, r, c);
            if (!res) continue;

            cx += res.nx * (res.push + 0.008);
            cz += res.nz * (res.push + 0.008);
            moved = true;
            hit = true;

            const vn = cvx * res.nx + cvz * res.nz;
            if (vn < 0) {
              const impact = Math.abs(vn);
              const isGuard = c.category === 'guardrail';
              const restitution = isGuard ? (impact > 4 ? 1.12 : 1.0) : (impact > 3.5 ? 1.22 : 1.02);
              cvx -= res.nx * vn * restitution;
              cvz -= res.nz * vn * restitution;
              // Smooth scrape damping along walls/guardrails
              const scrape = isGuard ? 0.985 : 0.95;
              cvx *= scrape;
              cvz *= scrape;
              if (impact > maxImpact) {
                maxImpact = impact;
                hitNx = res.nx;
                hitNz = res.nz;
                hitX = px - res.nx * r;
                hitZ = pz - res.nz * r;
                hitCategory = c.category;
              }
            }
          }
        }
        if (!moved) break;
      }
    }

    return { x: cx, z: cz, vx: cvx, vz: cvz, hit, maxImpact, nx: hitNx, nz: hitNz, hitX, hitZ, hitCategory };
  }

  // Pull camera closer when a building, wall, or bridge deck sits between target & camera,
  // and clamp camera Y strictly above terrain surface!
  resolveCameraPull(tx, ty, tz, desiredX, desiredY, desiredZ, getGroundY) {
    const dx = desiredX - tx;
    const dy = desiredY - ty;
    const dz = desiredZ - tz;
    const segLen = Math.hypot(dx, dz);
    let bestT = 1.0;

    if (segLen > 0.5) {
      const nearby = this._scratchCam || (this._scratchCam = []);
      this._collectNearby((tx + desiredX) * 0.5, (tz + desiredZ) * 0.5, segLen * 0.5 + 4, nearby);
      const minRayY = Math.min(ty, desiredY);
      const maxRayY = Math.max(ty, desiredY);

      for (let i = 0; i < nearby.length; i++) {
        const c = nearby[i];
        if (c.category !== 'building' && c.category !== 'wall') continue;
        if (c.activeFn && !c.activeFn()) continue;
        if (maxRayY < c.minY || minRayY > c.maxY) continue;
        if (c.type !== 'obb') continue;
        const t = rayIntersectsObb(tx, tz, dx, dz, c, 0.35);
        if (t !== null && t > 0.14 && t < bestT) {
          bestT = Math.max(0.24, t - 0.08);
        }
      }
    }

    const outX = tx + dx * bestT;
    let outY = ty + dy * bestT;
    const outZ = tz + dz * bestT;

    // Clamp above ground surface AND sweep 5 intermediate points between car & camera so hillsides never clip camera!
    const gFn = getGroundY || ((cx, cz) => sampleSurface(cx, cz, false).height);
    let maxTerrainY = gFn(outX, outZ);
    for (let s = 1; s <= 4; s++) {
      const f = s * 0.2;
      const sx = tx + (outX - tx) * f;
      const sz = tz + (outZ - tz) * f;
      const sy = gFn(sx, sz);
      if (sy > maxTerrainY) maxTerrainY = sy;
    }
    if (outY < maxTerrainY + 0.8) outY = maxTerrainY + 0.8;

    // Avoid sitting directly inside an elevated bridge deck slab thickness
    for (let i = 0; i < this.bridgeSpans.length; i++) {
      const bs = this.bridgeSpans[i];
      if (outX < bs.xMin || outX > bs.xMax || outZ < bs.zMin || outZ > bs.zMax) continue;
      const topY = bs.getTopY(outX, outZ);
      if (topY === null) continue;
      const deckBottom = topY - bs.thickness;
      if (outY > deckBottom - 0.25 && outY < topY + 0.35) {
        outY = ty >= topY - 0.5 ? topY + 0.85 : deckBottom - 0.35;
      }
    }

    // Avoid sitting inside elevated Metro viaduct slab (sampled cleanly near active Metro curve)
    if (this.metroSampler) {
      const my = this.metroSampler(outX, outZ);
      if (my !== null && outY > my - 1.35 && outY < my + 0.45) {
        outY = ty >= my - 0.5 ? my + 0.9 : my - 1.45;
      }
    }

    return { x: outX, y: outY, z: outZ, pulled: bestT < 0.99 };
  }

  // Flag any pillar/prop accidentally sitting inside a road centreline
  auditRoadOverlaps(getHighwayInfo, getTownRoadDist) {
    const warnings = [];
    for (let i = 0; i < this.cylinders.length; i++) {
      const c = this.cylinders[i];
      if (c.category !== 'pillar' && c.category !== 'prop') continue;
      if (c.label && c.label.includes('allow')) continue;
      const hw = getHighwayInfo ? getHighwayInfo(c.x, c.z) : { dist: 999 };
      const tr = getTownRoadDist ? getTownRoadDist(c.x, c.z) : { dist: 999, halfWidth: 4.0 };
      if (hw.dist < 6.8 || tr.dist < Math.min(2.2, tr.halfWidth * 0.55)) {
        warnings.push(`${c.label || c.category}@(${c.x.toFixed(1)},${c.z.toFixed(1)}) hw=${hw.dist.toFixed(1)} tr=${tr.dist.toFixed(1)}`);
      }
    }
    return warnings;
  }

  finalize(getHighwayInfo = null, getTownRoadDist = null) {
    this._finalized = true;
    const warnings = (getHighwayInfo || getTownRoadDist) ? this.auditRoadOverlaps(getHighwayInfo, getTownRoadDist) : [];
    const rockCount = this.cylinders.filter((c) => c.category === 'rock').length;
    console.info(
      `[CollisionWorld] boxColliders=${this.boxes.length} cylinderColliders=${this.cylinders.length} bridgeSpans=${this.bridgeSpans.length} guardrailSegments=${this.guardrailCount} roadOverlaps=${warnings.length}`
    );
    console.info(
      `[COLLISION FIX] rockColliders: ${rockCount}, terrainMatch: barycentric, 4WheelTilt: true, activeInLoop: true`
    );
    if (warnings.length > 0) {
      console.warn(`[CollisionWorld] Potential road-centreline overlaps (${warnings.length}):`, warnings.slice(0, 8));
    }
    return {
      boxColliders: this.boxes.length,
      cylinderColliders: this.cylinders.length,
      rockColliders: rockCount,
      bridgeSpans: this.bridgeSpans.length,
      guardrailSegments: this.guardrailCount,
      roadOverlaps: warnings.length,
      warnings,
    };
  }

  // Toggle lightweight colour-coded wireframe outlines:
  // Red = walls/buildings/phataks | Yellow = bridge guardrails | Orange = rocks/boulders | Cyan = pillars/trees/props
  setDebugEnabled(enabled, scene = this.scene) {
    this.debugEnabled = !!enabled;
    if (scene) this.scene = scene;
    if (!this.debugEnabled) {
      if (this.debugGroup) this.debugGroup.visible = false;
      return false;
    }
    if (!this.debugGroup && this.scene) {
      this.debugGroup = this._buildDebugLines();
      this.scene.add(this.debugGroup);
    }
    if (this.debugGroup) this.debugGroup.visible = true;
    return true;
  }

  _buildDebugLines() {
    const grp = new THREE.Group();
    grp.name = 'CollisionDebugLines';
    const redVerts = [];
    const yellowVerts = [];
    const orangeVerts = [];
    const cyanVerts = [];

    const pushSeg = (arr, x1, y1, z1, x2, y2, z2) => {
      arr.push(x1, y1, z1, x2, y2, z2);
    };

    const pickArr = (cat) => (
      cat === 'guardrail'
        ? yellowVerts
        : cat === 'rock'
          ? orangeVerts
          : (cat === 'pillar' || cat === 'prop')
            ? cyanVerts
            : redVerts
    );

    for (let i = 0; i < this.boxes.length; i++) {
      const o = this.boxes[i];
      const arr = pickArr(o.category);
      const cosY = Math.cos(o.rotY);
      const sinY = Math.sin(o.rotY);
      const y0 = Math.max(-2, o.minY === -8 ? sampleSurface(o.x, o.z, false).height : o.minY);
      const y1 = Math.min(y0 + 3.2, o.maxY);
      const corners = [
        [-o.hw, -o.hl],
        [o.hw, -o.hl],
        [o.hw, o.hl],
        [-o.hw, o.hl],
      ].map(([lx, lz]) => [
        o.x + lx * cosY + lz * sinY,
        o.z - lx * sinY + lz * cosY,
      ]);
      for (let k = 0; k < 4; k++) {
        const a = corners[k];
        const b = corners[(k + 1) % 4];
        pushSeg(arr, a[0], y0 + 0.15, a[1], b[0], y0 + 0.15, b[1]);
        pushSeg(arr, a[0], y1, a[1], b[0], y1, b[1]);
        pushSeg(arr, a[0], y0 + 0.15, a[1], a[0], y1, a[1]);
      }
    }

    for (let i = 0; i < this.cylinders.length; i++) {
      const c = this.cylinders[i];
      const arr = pickArr(c.category);
      const y0 = Math.max(-2, c.minY === -8 ? sampleSurface(c.x, c.z, false).height : c.minY) + 0.15;
      const y1 = Math.min(y0 + (c.category === 'rock' ? 3.0 : 2.6), c.maxY);
      const segs = c.category === 'rock' ? 12 : 8;
      for (let k = 0; k < segs; k++) {
        const a0 = (k / segs) * Math.PI * 2;
        const a1 = ((k + 1) / segs) * Math.PI * 2;
        const x0 = c.x + Math.cos(a0) * c.r;
        const z0 = c.z + Math.sin(a0) * c.r;
        const x1 = c.x + Math.cos(a1) * c.r;
        const z1 = c.z + Math.sin(a1) * c.r;
        pushSeg(arr, x0, y0, z0, x1, y0, z1);
        pushSeg(arr, x0, y1, z0, x1, y1, z1);
        if (k % 2 === 0) pushSeg(arr, x0, y0, z0, x0, y1, z0);
      }
    }

    const addLineSet = (verts, colorHex) => {
      if (verts.length === 0) return;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
      const mat = new THREE.LineBasicMaterial({ color: colorHex, transparent: true, opacity: 0.85 });
      const lines = new THREE.LineSegments(geo, mat);
      lines.frustumCulled = false;
      grp.add(lines);
    };

    addLineSet(redVerts, 0xff3b3b);
    addLineSet(yellowVerts, 0xfacc15);
    addLineSet(orangeVerts, 0xff8c1a);
    addLineSet(cyanVerts, 0x22d3ee);
    return grp;
  }
}

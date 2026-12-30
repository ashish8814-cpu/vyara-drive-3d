// Separate Selectable Open-World Map: "Jungle Hill Sanctuary" (Dang / Songadh Forested Ghats)
// Pure Three.js geometry + THREE.InstancedMesh + procedural CanvasTextures + Web Audio hooks
// ZERO external .glb, image, or .mp3 downloads — full clean dispose() for zero RAM leak on mobile APKs!
import * as THREE from 'three';
import { SportsAndFitnessManager } from './sportsAndFitness.js';
import {
  buildDeerRig,
  buildElephantRig,
  buildPeacockRig,
  buildMonkeyRig,
  buildGaurRig,
  buildBigCatRig,
  buildFlappingBird,
  buildRangerJeepMesh,
  buildBoarRig,
  buildNilgaiRig,
  buildFoxRig,
  buildDuckRig,
} from './jungleAnimals.js';
import { resolveObb2D } from './traffic.js';
import { JungleHumanManager } from './jungleHumans.js';

const MAP_SIZE = 620;
const HALF_SIZE = MAP_SIZE * 0.5;
const SEGMENTS = 136;
const CELL_SIZE = 24;

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
function smoothstep(e0, e1, x) {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}
function hash2(ix, iz) {
  const s = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}
function valueNoise(x, z) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}
function fbm(x, z) {
  return (
    0.58 * valueNoise(x * 0.013, z * 0.013) +
    0.28 * valueNoise(x * 0.031 + 11.7, z * 0.031 - 5.3) +
    0.14 * valueNoise(x * 0.068 - 3.9, z * 0.068 + 14.1)
  );
}

// Fast seeded PRNG so tree/rock/animal layouts stay crisp & deterministic
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeSignTexture(lines, bg = '#422006', fg = '#fef3c7', border = '#f59e0b', w = 512, h = 192) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = border;
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, w - 16, h - 16);
  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  lines.forEach((ln, idx) => {
    const y = ((idx + 1) / (lines.length + 1)) * h;
    ctx.font = ln.font || (idx === 0 ? '900 40px system-ui, sans-serif' : '700 28px system-ui, sans-serif');
    ctx.fillStyle = ln.color || fg;
    ctx.fillText(ln.text, w * 0.5, y);
  });
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeForestFloorTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#2d4c24';
  ctx.fillRect(0, 0, 256, 256);
  const rng = mulberry32(42);
  // Mossy grass patches, dark humus & fallen dry leaves
  for (let i = 0; i < 650; i++) {
    const x = rng() * 256;
    const y = rng() * 256;
    const r = 2 + rng() * 14;
    const pick = rng();
    ctx.fillStyle = pick < 0.4 ? 'rgba(54,94,38,0.45)' : pick < 0.72 ? 'rgba(38,58,25,0.42)' : pick < 0.88 ? 'rgba(92,70,40,0.34)' : 'rgba(116,96,54,0.28)';
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(22, 22);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeAsphaltTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#33363c';
  ctx.fillRect(0, 0, 256, 256);
  const rng = mulberry32(99);
  for (let i = 0; i < 1400; i++) {
    const v = 38 + Math.floor(rng() * 34);
    ctx.fillStyle = `rgb(${v},${v},${v + 2})`;
    ctx.fillRect(rng() * 256, rng() * 256, 2, 2);
  }
  // Crisp white edge lines & dashed yellow mountain center divider!
  ctx.fillStyle = 'rgba(241,245,249,0.88)';
  ctx.fillRect(10, 0, 8, 256);
  ctx.fillRect(238, 0, 8, 256);
  ctx.fillStyle = 'rgba(250,204,21,0.92)';
  ctx.fillRect(124, 18, 8, 88);
  ctx.fillRect(124, 146, 8, 88);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeWaterfallTexture() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 128, 0);
  g.addColorStop(0, '#0ea5e9');
  g.addColorStop(0.5, '#38bdf8');
  g.addColorStop(1, '#0284c7');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 256);
  const rng = mulberry32(7);
  for (let i = 0; i < 90; i++) {
    ctx.fillStyle = `rgba(240,249,255,${0.25 + rng() * 0.55})`;
    ctx.fillRect(rng() * 124, rng() * 256, 2 + rng() * 6, 18 + rng() * 44);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Fast 2D Spatial Grid Collision World for Jungle Hill Sanctuary
// Checks tree trunks (radius only!), boulders, cliff crash barriers (rotated OBB), bridge parapets, checkpost, watchtower & dynamic animals!
export class JungleCollisionWorld {
  constructor(map) {
    this.map = map;
    this.isSeparateMap = true;
    this.mapHalfBound = HALF_SIZE - 14;
    this.obbs = [];
    this.cylinders = [];
    this.grid = new Map();
    this.debugEnabled = false;
    this.debugGroup = null;
    this.animalDebugLines = [];
  }

  _key(ix, iz) { return `${ix},${iz}`; }

  _insertBounds(minX, maxX, minZ, maxZ, item) {
    const x0 = Math.floor(minX / CELL_SIZE);
    const x1 = Math.floor(maxX / CELL_SIZE);
    const z0 = Math.floor(minZ / CELL_SIZE);
    const z1 = Math.floor(maxZ / CELL_SIZE);
    for (let ix = x0; ix <= x1; ix++) {
      for (let iz = z0; iz <= z1; iz++) {
        const k = this._key(ix, iz);
        if (!this.grid.has(k)) this.grid.set(k, []);
        this.grid.get(k).push(item);
      }
    }
  }

  addObb(x, z, hw, hl, rotY = 0, minY = -20, maxY = 140, category = 'wall') {
    const o = { kind: 'obb', x, z, hw, hl, rotY, minY, maxY, category };
    this.obbs.push(o);
    const c = Math.abs(Math.cos(rotY));
    const s = Math.abs(Math.sin(rotY));
    const ex = hw * c + hl * s;
    const ez = hw * s + hl * c;
    this._insertBounds(x - ex, x + ex, z - ez, z + ez, o);
  }

  addCylinder(x, z, r, minY = -20, maxY = 140, category = 'tree') {
    const cy = { kind: 'cyl', x, z, r, minY, maxY, category };
    this.cylinders.push(cy);
    this._insertBounds(x - r, x + r, z - r, z + r, cy);
  }

  _queryNear(x, z, pad = 2.5) {
    const out = new Set();
    const x0 = Math.floor((x - pad) / CELL_SIZE);
    const x1 = Math.floor((x + pad) / CELL_SIZE);
    const z0 = Math.floor((z - pad) / CELL_SIZE);
    const z1 = Math.floor((z + pad) / CELL_SIZE);
    for (let ix = x0; ix <= x1; ix++) {
      for (let iz = z0; iz <= z1; iz++) {
        const cell = this.grid.get(this._key(ix, iz));
        if (!cell) continue;
        for (let i = 0; i < cell.length; i++) out.add(cell[i]);
      }
    }
    return out;
  }

  resolveDriveSurface(x, z, currentY = 0) {
    const y = this.map.sampleHeight(x, z, true);
    const r = this.map.nearestRoadSample(x, z);
    const onRoad = r && r.dist <= r.sample.halfWidth + 0.5;
    if (onRoad) {
      return { height: y, surface: r.sample.isBridge ? 'asphalt' : 'ghat', bumpType: null };
    }
    const w = this.map.sampleWaterZone(x, z, y);
    if (w.inWater) return { height: y, surface: 'dirt', bumpType: null };
    return { height: y, surface: y > 55 ? 'dirt' : 'grass', bumpType: null };
  }

  resolveCircleEntity(x, z, r, entityY = 0, entityH = 1.8, vx = 0, vz = 0, restitution = 0.15) {
    let px = x, pz = z, nvx = vx, nvz = vz;
    let maxPush = 0, hitCategory = null;
    let hitNx = 0, hitNz = 0;

    // Static spatial grid (trees, boulders, barriers, checkpost, watchtower)
    const items = this._queryNear(px, pz, r + 4.0);
    for (const item of items) {
      if (entityY > item.maxY || entityY + entityH < item.minY) continue;
      if (item.kind === 'cyl') {
        const dx = px - item.x;
        const dz = pz - item.z;
        const minDist = r + item.r;
        const dSq = dx * dx + dz * dz;
        if (dSq < minDist * minDist) {
          const d = dSq > 1e-6 ? Math.sqrt(dSq) : 1;
          const nx = dSq > 1e-6 ? dx / d : 1;
          const nz = dSq > 1e-6 ? dz / d : 0;
          const push = minDist - d;
          px += nx * push;
          pz += nz * push;
          const vn = nvx * nx + nvz * nz;
          if (vn < 0) {
            nvx -= (1 + restitution) * vn * nx;
            nvz -= (1 + restitution) * vn * nz;
          }
          if (push > maxPush) { maxPush = push; hitNx = nx; hitNz = nz; hitCategory = item.category; }
        }
      } else {
        const hit = resolveObb2D(px, pz, 0, r * 0.72, r * 0.72, item.x, item.z, item.rotY, item.hw, item.hl);
        if (hit) {
          px += hit.nx * hit.overlap;
          pz += hit.nz * hit.overlap;
          const vn = nvx * hit.nx + nvz * hit.nz;
          if (vn < 0) {
            nvx -= (1 + restitution) * vn * hit.nx;
            nvz -= (1 + restitution) * vn * hit.nz;
          }
          if (hit.overlap > maxPush) { maxPush = hit.overlap; hitNx = hit.nx; hitNz = hit.nz; hitCategory = item.category; }
        }
      }
    }

    // Clamp softly within playable mountain bounds
    const bound = HALF_SIZE - 14;
    if (px < -bound) { px = -bound; if (nvx < 0) nvx *= -0.2; }
    if (px > bound) { px = bound; if (nvx > 0) nvx *= -0.2; }
    if (pz < -bound) { pz = -bound; if (nvz < 0) nvz *= -0.2; }
    if (pz > bound) { pz = bound; if (nvz > 0) nvz *= -0.2; }

    return { x: px, z: pz, vx: nvx, vz: nvz, hit: maxPush > 0.001, maxPush, nx: hitNx, nz: hitNz, category: hitCategory };
  }

  resolveVehicleEntity(prevX, prevZ, x, z, yaw, hw, hl, entityY, entityH, vx, vz) {
    const dx = x - prevX;
    const dz = z - prevZ;
    const dist = Math.hypot(dx, dz);
    const steps = Math.min(8, Math.max(1, Math.ceil(dist / 0.85)));
    const r = Math.min(hw + 0.15, Math.max(0.55, hw * 0.92));
    let cx = prevX, cz = prevZ, cvx = vx, cvz = vz;
    let totalHit = false, maxPush = 0, lastCat = null;
    let maxImpact = 0, hitNx = 0, hitNz = 0, hitX = x, hitZ = z;
    for (let s = 1; s <= steps; s++) {
      cx += dx / steps;
      cz += dz / steps;
      const preVx = cvx, preVz = cvz;
      const res = this.resolveCircleEntity(cx, cz, r, entityY, entityH, cvx, cvz, 0.16);
      cx = res.x; cz = res.z; cvx = res.vx; cvz = res.vz;
      if (res.hit) {
        totalHit = true;
        const imp = Math.hypot(cvx - preVx, cvz - preVz);
        if (imp >= maxImpact) {
          maxImpact = imp;
          hitNx = res.nx;
          hitNz = res.nz;
          hitX = cx - res.nx * r;
          hitZ = cz - res.nz * r;
        }
        if (res.maxPush > maxPush) { maxPush = res.maxPush; lastCat = res.category; }
      }
    }
    return { x: cx, z: cz, vx: cvx, vz: cvz, hit: totalHit, maxPush, maxImpact, nx: hitNx, nz: hitNz, hitX, hitZ, hitCategory: lastCat, category: lastCat };
  }

  resolveCameraPull(tx, ty, tz, desiredX, desiredY, desiredZ, heightFn = null) {
    // Support both (tx,ty,tz,dx,dy,dz,heightFn) and legacy Vector3 pair calls
    let outX = desiredX, outY = desiredY, outZ = desiredZ;
    let targetX = tx, targetZ = tz;
    if (typeof tx === 'object' && tx !== null) {
      targetX = tx.x; targetZ = tx.z;
      outX = ty.x; outY = ty.y; outZ = ty.z;
    }

    const hSample = (sx, sz) => {
      const b = this.map.sampleBarycentricTerrainY(sx, sz);
      if (b !== null && Number.isFinite(b)) return b;
      return heightFn ? heightFn(sx, sz) : 0;
    };

    // Keep camera strictly above exact barycentric mountain terrain (5-point sweep)!
    const samples = [
      [outX, outZ],
      [outX + 0.75, outZ],
      [outX - 0.75, outZ],
      [outX, outZ + 0.75],
      [outX, outZ - 0.75],
    ];
    let maxG = -999;
    for (let i = 0; i < samples.length; i++) {
      const sy = hSample(samples[i][0], samples[i][1]);
      if (sy > maxG) maxG = sy;
    }
    if (maxG > -900 && outY < maxG + 0.95) outY = maxG + 0.95;

    // Pull smoothly closer if a thick boulder or guard wall sits between car & camera
    const dirX = outX - targetX;
    const dirZ = outZ - targetZ;
    const dLen = Math.hypot(dirX, dirZ);
    if (dLen > 1.2) {
      const midX = (targetX + outX) * 0.5;
      const midZ = (targetZ + outZ) * 0.5;
      const near = this._queryNear(midX, midZ, dLen * 0.5);
      let bestT = 1.0;
      for (const item of near) {
        if (item.category === 'tree') continue; // allow soft canopy sightlines
        if (item.kind === 'cyl') {
          const toX = item.x - targetX;
          const toZ = item.z - targetZ;
          const proj = (toX * dirX + toZ * dirZ) / (dLen * dLen);
          if (proj > 0.15 && proj < bestT) {
            const perp = Math.hypot(toX - dirX * proj, toZ - dirZ * proj);
            if (perp < item.r + 0.35) bestT = Math.max(0.28, proj - 0.12);
          }
        }
      }
      if (bestT < 0.99) {
        outX = targetX + dirX * bestT;
        outZ = targetZ + dirZ * bestT;
      }
    }
    return { x: outX, y: outY, z: outZ };
  }

  setDebugEnabled(enabled, scene = this.map.scene) {
    this.debugEnabled = !!enabled;
    if (!this.debugEnabled) {
      if (this.debugGroup) this.debugGroup.visible = false;
      return false;
    }
    if (!this.debugGroup) {
      this.debugGroup = new THREE.Group();
      this.debugGroup.name = 'JungleDebugColliders';
      const boxGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1));
      const cylGeo = new THREE.EdgesGeometry(new THREE.CylinderGeometry(1, 1, 1, 8));
      const matWall = new THREE.LineBasicMaterial({ color: 0xef4444 });
      const matRail = new THREE.LineBasicMaterial({ color: 0xfacc15 });
      const matRock = new THREE.LineBasicMaterial({ color: 0xf97316 });
      const matTree = new THREE.LineBasicMaterial({ color: 0x22c55e });
      const matAnim = new THREE.LineBasicMaterial({ color: 0xd946ef });

      for (let i = 0; i < this.obbs.length; i++) {
        const o = this.obbs[i];
        const l = new THREE.LineSegments(boxGeo, o.category === 'rail' ? matRail : matWall);
        const h = Math.max(1.5, Math.min(8, o.maxY - o.minY));
        l.scale.set(o.hw * 2, h, o.hl * 2);
        l.position.set(o.x, o.minY + h * 0.5, o.z);
        l.rotation.y = o.rotY;
        this.debugGroup.add(l);
      }
      for (let i = 0; i < this.cylinders.length; i++) {
        const c = this.cylinders[i];
        const l = new THREE.LineSegments(cylGeo, c.category === 'rock' ? matRock : matTree);
        const gy = this.map.sampleBarycentricTerrainY(c.x, c.z) ?? 0;
        const h = c.category === 'rock' ? Math.max(1.4, c.r * 1.4) : 4.5;
        l.scale.set(c.r, h, c.r);
        l.position.set(c.x, gy + h * 0.5, c.z);
        this.debugGroup.add(l);
      }
      for (let i = 0; i < this.map.animals.length; i++) {
        const l = new THREE.LineSegments(cylGeo, matAnim);
        this.debugGroup.add(l);
        this.animalDebugLines.push(l);
      }
      this.map.root.add(this.debugGroup);
    }
    this.debugGroup.visible = true;
    return true;
  }

  updateAnimalDebugLines() {
    if (!this.debugEnabled || !this.debugGroup?.visible) return;
    for (let i = 0; i < this.animalDebugLines.length; i++) {
      const a = this.map.animals[i];
      const l = this.animalDebugLines[i];
      if (!a || !l) continue;
      l.visible = a.root.visible;
      l.scale.set(a.radius, a.height || 1.4, a.radius);
      l.position.set(a.x, a.y + (a.height || 1.4) * 0.5, a.z);
    }
  }
}

export class JungleHillMap {
  constructor(scene, opts = {}) {
    this.scene = scene;
    this.quality = opts.quality || 'high';
    this.onCoinCollected = opts.onCoinCollected || null;
    this.onSummitReached = opts.onSummitReached || null;
    this.onWildlifeToast = opts.onWildlifeToast || null;
    this.sound = opts.sound || null;

    this.root = new THREE.Group();
    this.root.name = 'JungleHillSanctuaryRoot';
    this.scene.add(this.root);

    this.disposables = []; // tracks geometries, materials, textures for zero-leak dispose()
    this.roadSamples = [];
    this.roadGrid = new Map();
    this.roadTotalLen = 0;
    this.summitY = 84;
    this.animals = [];
    this.birds = [];
    this.rangerJeeps = [];
    this.coins = [];
    this.summitBonusAwarded = false;
    this.toastCooldown = 0;
    this.fireflyMat = null;
    this.waterfallTex = null;
    this.boomPivot = null;
    this.boomAngle = 0;
    this.flagMesh = null;
    this.leafPoints = null;
    this.leafVel = [];
    this.timeSec = 0;

    // Key Landmark Teleport Points
    this.teleports = {
      base: { name: 'Base Checkpost', x: 0, z: 238, yaw: Math.PI },
      waterfall: { name: 'Waterfall Bridge (Zarnu Pul)', x: 0, z: 0, yaw: 0 },
      watchtower: { name: 'Mid-Hill Watchtower', x: 0, z: 0, yaw: 0 },
      summit: { name: 'Summit Viewpoint (920m)', x: 0, z: -148, yaw: 0 },
    };

    // 1. Winding Ghat Road Curve (smooth ~9°–12° climb from y=0 base to y=84m summit!)
    this._buildRoadCurve();
    // 2. Mountain Terrain Mesh + Exact Vertex Carving + Barycentric Grid
    this._buildTerrainMesh();
    // 3. Collision World (uses exact terrain heights)
    this.collisionWorld = new JungleCollisionWorld(this);
    // 4. Asphalt Ghat Road Ribbon, Crash Barriers, Hairpin Chevrons & Landmarks
    this._buildRoadMeshAndBarriers();
    this._buildCheckpost();
    this._buildWaterfallAndBridge();
    this._buildWatchtower();
    this._buildSummitFort();
    // 5. Dense Instanced Multi-Layer Forest + Embedded Boulders
    const forestStats = this._buildDenseForest();
    // 6. Living Atmosphere (Falling Leaves + Night Fireflies + Soft Light Shafts)
    this._buildAtmosphereParticles();
    // 7. Articulated Wild Animals, Flapping Birds & 2 AI Patrol Ranger Jeeps
    this._buildAnimalsAndBirds();
    this._buildRangerJeeps();
    // 8. 15 Glowing Golden Wildlife Coins along climb!
    this._buildWildlifeCoins();
    // 9. Isolated Jungle Rangers, Chai Kiosk, Waterfall Tourists, Watchtower Spotters & Summit Visitors!
    this.humanManager = new JungleHumanManager(this, this.quality);
    this.sports = new SportsAndFitnessManager(this.root, { mode: 'jungle', getHeight: (x, z) => this.sampleBarycentricTerrainY(x, z), summitY: this.summitY });

    console.info(
      `[JUNGLE MAP] trees: ${forestStats.trees}, bushes: ${forestStats.bushes}, rocks: ${forestStats.rocks}, animals: ${this.animals.length}, roadLengthM: ${Math.round(this.roadTotalLen)}, summitY: ${Math.round(this.summitY)}, roadCleared: true, separateMap: true`
    );
  }

  _track(res) {
    if (res) this.disposables.push(res);
    return res;
  }

  _buildRoadCurve() {
    // Carefully engineered Dang/Songadh-style multi-hairpin ghat road:
    // ~1,380m length rising smoothly from y=0.6m to y=84m (~3.5°–8.5° average grade -> climbs effortlessly in ALL vehicles!)
    const ctrl = [
      new THREE.Vector3(0, 0.6, 250),      // Entry approach
      new THREE.Vector3(0, 0.6, 212),      // Base Checkpost Gate
      new THREE.Vector3(-42, 4.5, 178),    // Bamboo tunnel start
      new THREE.Vector3(-128, 12.5, 152),  // Lower forest sweep
      new THREE.Vector3(-164, 19.0, 96),   // Hairpin 1 wide outer bend!
      new THREE.Vector3(-118, 25.5, 62),
      new THREE.Vector3(-22, 31.0, 56),    // Waterfall stream approach
      new THREE.Vector3(36, 33.0, 52),     // Zarnu Pul (Waterfall Bridge!)
      new THREE.Vector3(128, 40.5, 48),
      new THREE.Vector3(172, 48.0, 2),     // Hairpin 2 East wide bend!
      new THREE.Vector3(122, 54.5, -42),
      new THREE.Vector3(44, 59.5, -42),    // Mid-Hill Watchtower Lay-by!
      new THREE.Vector3(-56, 65.5, -36),
      new THREE.Vector3(-136, 72.0, -76),  // Hairpin 3 Upper Ridge bend!
      new THREE.Vector3(-102, 78.5, -138),
      new THREE.Vector3(-34, 83.2, -158),
      new THREE.Vector3(0, 84.0, -148),    // Hilltop Summit Plateau!
    ];
    this.roadCurve = new THREE.CatmullRomCurve3(ctrl, false, 'catmullrom', 0.45);
    this.roadTotalLen = this.roadCurve.getLength();
    this.summitY = 84.0;

    const steps = 380;
    const pts = this.roadCurve.getSpacedPoints(steps);
    let distAcc = 0;
    for (let i = 0; i <= steps; i++) {
      const p = pts[i];
      const prev = pts[Math.max(0, i - 1)];
      const next = pts[Math.min(steps, i + 1)];
      if (i > 0) distAcc += p.distanceTo(prev);
      const dx = next.x - prev.x;
      const dz = next.z - prev.z;
      const dLen = Math.hypot(dx, dz) || 1;
      const tx = dx / dLen;
      const tz = dz / dLen;
      const rx = -tz;
      const rz = tx;

      // Widen road & hairpins gracefully so ST buses & heavy trucks turn without falling off!
      const isWaterfallBridge = distAcc > this.roadTotalLen * 0.40 && distAcc < this.roadTotalLen * 0.44;
      const isHairpin =
        (p.x < -140 && p.z > 75 && p.z < 128) ||
        (p.x > 142 && p.z > -22 && p.z < 30) ||
        (p.x < -112 && p.z < -58 && p.z > -115);
      const halfWidth = isHairpin ? 6.6 : 5.1;

      const s = { x: p.x, y: p.y, z: p.z, tx, tz, rx, rz, halfWidth, isBridge: isWaterfallBridge, isHairpin, distAlong: distAcc };
      this.roadSamples.push(s);

      // Insert into fast 24m spatial lookup grid
      const rad = halfWidth + 18;
      const x0 = Math.floor((p.x - rad) / CELL_SIZE);
      const x1 = Math.floor((p.x + rad) / CELL_SIZE);
      const z0 = Math.floor((p.z - rad) / CELL_SIZE);
      const z1 = Math.floor((p.z + rad) / CELL_SIZE);
      for (let ix = x0; ix <= x1; ix++) {
        for (let iz = z0; iz <= z1; iz++) {
          const k = `${ix},${iz}`;
          if (!this.roadGrid.has(k)) this.roadGrid.set(k, []);
          this.roadGrid.get(k).push(s);
        }
      }
    }

    // Set exact landmark teleport & Vyara border exit gate coordinates straight from the spline!
    const exitS = this.roadSamples[4];
    const baseS = this.roadSamples[14];
    const wfS = this.roadSamples[Math.floor(steps * 0.42)];
    const wtS = this.roadSamples[Math.floor(steps * 0.68)];
    const smS = this.roadSamples[steps - 1];
    this.baseExitGate = { x: exitS.x, z: exitS.z, yaw: Math.atan2(exitS.tx, exitS.tz) + Math.PI };
    this.waterfallSample = wfS;
    this.watchtowerSample = wtS;
    this.ducks = [];
    this.teleports = {
      base: { name: 'Base Checkpost', x: baseS.x, z: baseS.z, yaw: Math.atan2(baseS.tx, baseS.tz) },
      waterfall: { name: 'Waterfall Bridge (Zarnu Pul)', x: wfS.x - wfS.tx * 16, z: wfS.z - wfS.tz * 16, yaw: Math.atan2(wfS.tx, wfS.tz) },
      watchtower: { name: 'Mid-Hill Watchtower', x: wtS.x, z: wtS.z, yaw: Math.atan2(wtS.tx, wtS.tz) },
      summit: { name: 'Summit Viewpoint (920m)', x: smS.x, z: smS.z, yaw: Math.atan2(smS.tx, smS.tz) + Math.PI },
    };
  }

  nearestRoadSample(x, z) {
    const k = `${Math.floor(x / CELL_SIZE)},${Math.floor(z / CELL_SIZE)}`;
    const list = this.roadGrid.get(k);
    if (!list) return null;
    let best = null;
    let bestD2 = Infinity;
    for (let i = 0; i < list.length; i++) {
      const s = list[i];
      const dx = x - s.x;
      const dz = z - s.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestD2) { bestD2 = d2; best = s; }
    }
    return best ? { sample: best, dist: Math.sqrt(bestD2) } : null;
  }

  _rawMountainHeight(x, z) {
    // Broad multi-tiered Dang forested mountain sloping smoothly upward toward North/Summit (0, -148)!
    const baseDist = Math.hypot(x, z - 235);
    const summitDist = Math.hypot(x * 0.92, z + 148);
    const northFactor = smoothstep(235, -155, z);
    const ridge1 = Math.exp(-((x + 150) * (x + 150) + (z - 40) * (z - 40)) / (190 * 190)) * 34;
    const ridge2 = Math.exp(-((x - 160) * (x - 160) + (z + 10) * (z + 10)) / (180 * 180)) * 42;
    const summitBump = Math.exp(-(summitDist * summitDist) / (155 * 155)) * 56;
    const baseFlat = smoothstep(28, 72, baseDist);
    const n = (fbm(x, z) - 0.35) * 18;
    const raw = (northFactor * 36 + ridge1 + ridge2 + summitBump + n) * baseFlat;
    return Math.max(0.4, raw);
  }

  _buildTerrainMesh() {
    const stride = SEGMENTS + 1;
    this.heights = new Float32Array(stride * stride);
    const geo = new THREE.PlaneGeometry(MAP_SIZE, MAP_SIZE, SEGMENTS, SEGMENTS);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const colTmp = new THREE.Color();

    const wt = this.watchtowerSample;
    const wf = this.waterfallSample;

    for (let iz = 0; iz <= SEGMENTS; iz++) {
      for (let ix = 0; ix <= SEGMENTS; ix++) {
        const idx = iz * stride + ix;
        const x = pos.getX(idx);
        const z = pos.getZ(idx);

        let h = this._rawMountainHeight(x, z);

        // Flatten Base Checkpost apron
        const dBase = Math.hypot(x, z - 232);
        if (dBase < 36) {
          const w = 1 - smoothstep(18, 36, dBase);
          h = h * (1 - w) + 0.55 * w;
        }

        // Flatten Summit Fort Plateau (y = 84m)
        const dSum = Math.hypot(x, z + 148);
        if (dSum < 48) {
          const w = 1 - smoothstep(22, 48, dSum);
          h = h * (1 - w) + (this.summitY - 0.1) * w;
        }

        // Flatten Watchtower pullout
        if (wt) {
          const dWt = Math.hypot(x - (wt.x + 14), z - (wt.z - 10));
          if (dWt < 26) {
            const w = 1 - smoothstep(12, 26, dWt);
            h = h * (1 - w) + (wt.y - 0.12) * w;
          }
        }

        // Carve open dramatic waterfall gorge & stream valley under Zarnu Pul bridge!
        if (wf) {
          const dStreamX = Math.abs((x - wf.x) * wf.tx + (z - wf.z) * wf.tz);
          const dStreamLen = (x - wf.x) * wf.rx + (z - wf.z) * wf.rz;
          if (dStreamX < 28 && dStreamLen > -42 && dStreamLen < 46) {
            const sw = (1 - smoothstep(10, 28, dStreamX)) * (1 - smoothstep(32, 46, Math.abs(dStreamLen)));
            const gorgeY = dStreamLen < -10 ? wf.y + 0.5 : (wf.y - 3.4 + dStreamLen * 0.04);
            h = h * (1 - sw) + gorgeY * sw;
          }
        }

        // EXACT vertex carving strictly beneath the ghat road bed & bridge approaches (ZERO grass poking through asphalt!)
        const nr = this.nearestRoadSample(x, z);
        if (nr && nr.dist < nr.sample.halfWidth + 17) {
          const s = nr.sample;
          const rw = 1 - smoothstep(s.halfWidth + 3.4, s.halfWidth + 16.5, nr.dist);
          const targetY = s.isBridge ? (s.y - 3.2) : (s.y - 0.42);
          h = h * (1 - rw) + targetY * rw;
        }

        pos.setY(idx, h);
        this.heights[idx] = h;

        // Lush elevation/slope vertex color shading (mossy green lower, dark pine upper, rocky cliffs!)
        const slopeEst = nr ? clamp(Math.abs(h - nr.sample.y) * 0.08, 0, 1) : 0;
        if (h > 62) colTmp.setHex(0x365b33);
        else if (h > 30) colTmp.setHex(0x2f5a29);
        else colTmp.setHex(0x3c6b2d);
        if (slopeEst > 0.45) colTmp.lerp(new THREE.Color(0x5c5346), clamp((slopeEst - 0.45) * 1.4, 0, 0.7));
        colors[idx * 3] = colTmp.r;
        colors[idx * 3 + 1] = colTmp.g;
        colors[idx * 3 + 2] = colTmp.b;
      }
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    geo.computeBoundingSphere();

    const floorTex = this._track(makeForestFloorTexture());
    const mat = this._track(new THREE.MeshStandardMaterial({
      map: floorTex,
      vertexColors: true,
      roughness: 0.96,
      metalness: 0.0,
    }));
    const mesh = new THREE.Mesh(this._track(geo), mat);
    mesh.receiveShadow = true;
    this.root.add(mesh);
  }

  sampleBarycentricTerrainY(x, z) {
    const cell = MAP_SIZE / SEGMENTS;
    const stride = SEGMENTS + 1;
    const gx = clamp((x + HALF_SIZE) / cell, 0, SEGMENTS - 1e-5);
    const gz = clamp((z + HALF_SIZE) / cell, 0, SEGMENTS - 1e-5);
    const ix = Math.floor(gx);
    const iz = Math.floor(gz);
    const fx = gx - ix;
    const fz = gz - iz;
    const iA = iz * stride + ix;
    const iB = iA + 1;
    const iC = iA + stride;
    const iD = iC + 1;
    const yA = this.heights[iA];
    const yB = this.heights[iB];
    const yC = this.heights[iC];
    const yD = this.heights[iD];
    if (fx + fz <= 1.0) return yA + fx * (yB - yA) + fz * (yC - yA);
    return yD + (1 - fx) * (yC - yD) + (1 - fz) * (yB - yD);
  }

  sampleHeight(x, z) {
    const nr = this.nearestRoadSample(x, z);
    if (nr && nr.dist <= nr.sample.halfWidth + 0.5) {
      return nr.sample.y + 0.02;
    }
    if (Math.hypot(x, z + 148) < 22) return this.summitY;
    return this.sampleBarycentricTerrainY(x, z);
  }

  sampleWaterZone(x, z, groundYOverride = null) {
    const wf = this.waterfallSample;
    if (!wf) return { inWater: false, depth: 0, zone: 'dry', waterLevel: -999, body: null };
    const nr = this.nearestRoadSample(x, z);
    if (nr && nr.sample.isBridge && nr.dist < nr.sample.halfWidth + 0.8) {
      return { inWater: false, depth: 0, zone: 'dry', waterLevel: -999, body: null };
    }
    const dStreamX = Math.abs((x - wf.x) * wf.tx + (z - wf.z) * wf.tz);
    const dStreamLen = (x - wf.x) * wf.rx + (z - wf.z) * wf.rz;
    if (dStreamX < 5.5 && dStreamLen > -32 && dStreamLen < 36) {
      const wl = wf.y - 2.4 + dStreamLen * 0.04;
      const gy = groundYOverride !== null ? groundYOverride : this.sampleBarycentricTerrainY(x, z);
      if (gy < wl - 0.05) {
        return { inWater: true, depth: Math.min(0.45, wl - gy), zone: 'shallow', waterLevel: wl, body: 'stream' };
      }
    }
    return { inWater: false, depth: 0, zone: 'dry', waterLevel: -999, body: null };
  }

  getTerrainDelegate() {
    return {
      sampleBarycentricTerrainY: (x, z) => this.sampleBarycentricTerrainY(x, z),
      sampleHeight: (x, z) => this.sampleHeight(x, z),
      getGroundHeight: (x, z) => this.sampleBarycentricTerrainY(x, z),
      getRoadSurfaceHeight: (x, z) => this.sampleHeight(x, z),
      sampleWaterZone: (x, z, gy) => this.sampleWaterZone(x, z, gy),
      sampleSurface: (x, z) => {
        const nr = this.nearestRoadSample(x, z);
        const onRoad = nr && nr.dist <= nr.sample.halfWidth + 0.5;
        const height = this.sampleHeight(x, z);
        const surface = onRoad ? (nr.sample.isBridge ? 'asphalt' : 'ghat') : (height > 55 ? 'dirt' : 'grass');
        return {
          height,
          surface,
          bumpType: null,
          rampSlope: 0,
          roadDist: nr ? nr.dist : 99,
          hwDist: 999,
          ghatDist: nr ? nr.dist : 99,
          gamDist: 999,
          beachRoadDist: 999,
          townRoadDist: 999,
          railDist: 999,
          onChowk: false,
        };
      },
    };
  }

  _buildRoadMeshAndBarriers() {
    const n = this.roadSamples.length;
    const verts = [];
    const uvs = [];
    const indices = [];
    const shVerts = [];
    const shIndices = [];

    for (let i = 0; i < n; i++) {
      const s = this.roadSamples[i];
      const hw = s.halfWidth;
      const y = s.y + 0.02;
      verts.push(s.x - s.rx * hw, y, s.z - s.rz * hw);
      verts.push(s.x + s.rx * hw, y, s.z + s.rz * hw);
      uvs.push(0, s.distAlong * 0.10);
      uvs.push(1, s.distAlong * 0.10);

      // Smooth beveled dirt/grass shoulder banks extending +2.4m past asphalt edge down into mountain slope!
      const sw = hw + 2.4;
      const yEdge = s.y - 0.02;
      const yDrop = s.isBridge ? (s.y - 0.45) : (s.y - 0.92);
      shVerts.push(s.x - s.rx * sw, yDrop, s.z - s.rz * sw);
      shVerts.push(s.x - s.rx * (hw - 0.15), yEdge, s.z - s.rz * (hw - 0.15));
      shVerts.push(s.x + s.rx * (hw - 0.15), yEdge, s.z + s.rz * (hw - 0.15));
      shVerts.push(s.x + s.rx * sw, yDrop, s.z + s.rz * sw);

      if (i < n - 1) {
        const b = i * 2;
        indices.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
        const sb = i * 4;
        // Left shoulder quad
        shIndices.push(sb, sb + 4, sb + 1, sb + 1, sb + 4, sb + 5);
        // Right shoulder quad
        shIndices.push(sb + 2, sb + 6, sb + 3, sb + 3, sb + 6, sb + 7);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const asphaltTex = this._track(makeAsphaltTexture());
    const roadMat = this._track(new THREE.MeshStandardMaterial({
      map: asphaltTex,
      roughness: 0.88,
      metalness: 0.04,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }));
    const roadMesh = new THREE.Mesh(this._track(geo), roadMat);
    roadMesh.receiveShadow = true;
    this.root.add(roadMesh);

    const shGeo = new THREE.BufferGeometry();
    shGeo.setAttribute('position', new THREE.Float32BufferAttribute(shVerts, 3));
    shGeo.setIndex(shIndices);
    shGeo.computeVertexNormals();
    const shMat = this._track(new THREE.MeshStandardMaterial({
      color: 0x5f5139,
      roughness: 0.96,
      metalness: 0.0,
      side: THREE.DoubleSide,
    }));
    const shMesh = new THREE.Mesh(this._track(shGeo), shMat);
    shMesh.receiveShadow = true;
    this.root.add(shMesh);

    // Cliffside Concrete/Stone Crash Barriers along steep outer drops (SOLID rotated OBB colliders!)
    const railMat = this._track(new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: 0.72 }));
    const stripeMat = this._track(new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.55 }));
    const railGeo = this._track(new THREE.BoxGeometry(0.45, 0.92, 1));
    const chevronTex = this._track(makeSignTexture([{ text: '◄◄◄', font: '900 72px system-ui', color: '#111827' }], '#facc15', '#111827', '#111827', 256, 128));
    const chevronMat = this._track(new THREE.MeshStandardMaterial({ map: chevronTex, roughness: 0.45 }));

    const railTransforms = [];
    for (let i = 10; i < n - 6; i += 2) {
      const a = this.roadSamples[i];
      const b = this.roadSamples[Math.min(n - 1, i + 2)];
      const segLen = Math.hypot(b.x - a.x, b.z - a.z);
      const yaw = Math.atan2(b.x - a.x, b.z - a.z);
      const mx = (a.x + b.x) * 0.5;
      const my = (a.y + b.y) * 0.5;
      const mz = (a.z + b.z) * 0.5;
      const hw = (a.halfWidth + b.halfWidth) * 0.5;

      // Put protective barriers on both sides of the bridge, and on the steeper downhill outer edge everywhere else!
      [-1, 1].forEach((side) => {
        const bx = mx + a.rx * side * (hw + 0.35);
        const bz = mz + a.rz * side * (hw + 0.35);
        const edgeGround = this.sampleBarycentricTerrainY(bx + a.rx * side * 3.5, bz + a.rz * side * 3.5);
        const isDrop = a.isBridge || (my - edgeGround) > 0.65 || a.isHairpin;
        if (!isDrop) return;
        railTransforms.push({ bx, by: my + 0.44, bz, yaw, segLen: segLen + 0.28, isBridge: a.isBridge });
        this.collisionWorld.addObb(bx, bz, 0.36, (segLen + 0.32) * 0.5, yaw, my - 1.0, my + 2.0, 'rail');
      });

      // Yellow-black hairpin chevron warning boards on bends
      if (a.isHairpin && i % 6 === 0) {
        const cx = a.x + a.rx * (hw + 1.1);
        const cz = a.z + a.rz * (hw + 1.1);
        const sign = new THREE.Mesh(this._track(new THREE.BoxGeometry(1.75, 0.85, 0.12)), chevronMat);
        sign.position.set(cx, a.y + 1.7, cz);
        sign.rotation.y = yaw + Math.PI * 0.5;
        this.root.add(sign);
      }
    }

    if (railTransforms.length > 0) {
      const im = new THREE.InstancedMesh(railGeo, railMat, railTransforms.length);
      const dummy = new THREE.Object3D();
      railTransforms.forEach((t, idx) => {
        dummy.position.set(t.bx, t.by, t.bz);
        dummy.rotation.set(0, t.yaw, 0);
        dummy.scale.set(1, 1, t.segLen);
        dummy.updateMatrix();
        im.setMatrixAt(idx, dummy.matrix);
      });
      im.instanceMatrix.needsUpdate = true;
      im.castShadow = false;
      im.receiveShadow = true;
      this.root.add(im);
    }

    // Small yellow/black kilometer marker posts every ~140m
    for (let i = 40; i < n - 20; i += 40) {
      const s = this.roadSamples[i];
      const post = new THREE.Mesh(this._track(new THREE.BoxGeometry(0.42, 0.72, 0.24)), stripeMat);
      post.position.set(s.x - s.rx * (s.halfWidth + 1.05), s.y + 0.36, s.z - s.rz * (s.halfWidth + 1.05));
      this.root.add(post);
    }

    // Two scenic hanging wooden forest arch gates along the bamboo tunnel & mid-hill climb
    const archWood = this._track(new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.9 }));
    [
      { idx: 48, title: 'BAMBOO TUNNEL', sub: 'DRIVE SLOW • WILDLIFE CROSSING' },
      { idx: 224, title: 'UPPER GHAT RESERVE', sub: 'WATCH FOR ELEPHANTS & DEER' },
    ].forEach((cfg) => {
      const s = this.roadSamples[cfg.idx];
      if (!s) return;
      const ayaw = Math.atan2(s.tx, s.tz);
      const ag = new THREE.Group();
      ag.position.set(s.x, s.y, s.z);
      ag.rotation.y = ayaw;
      const pxOff = s.halfWidth + 1.45;
      [-pxOff, pxOff].forEach((px) => {
        const pil = new THREE.Mesh(this._track(new THREE.BoxGeometry(0.68, 6.2, 0.68)), archWood);
        pil.position.set(px, 3.1, 0);
        pil.castShadow = true;
        ag.add(pil);
        this.collisionWorld.addObb(s.x + s.rx * px, s.z + s.rz * px, 0.45, 0.45, ayaw, s.y - 1, s.y + 6.5, 'wall');
      });
      const bTex = this._track(makeSignTexture([
        { text: cfg.title, font: '900 34px system-ui', color: '#fde047' },
        { text: cfg.sub, font: '700 20px system-ui', color: '#fefce8' },
      ], '#3f2e1e', '#fefce8', '#d97706', 560, 136));
      const beam = new THREE.Mesh(
        this._track(new THREE.BoxGeometry(pxOff * 2 + 1.0, 1.45, 0.42)),
        this._track(new THREE.MeshStandardMaterial({ map: bTex, roughness: 0.55 }))
      );
      beam.position.set(0, 5.75, 0);
      ag.add(beam);
      this.root.add(ag);
    });
  }

  _buildCheckpost() {
    const base = this.roadSamples[16];
    const yaw = Math.atan2(base.tx, base.tz);
    const g = new THREE.Group();
    g.position.set(base.x, base.y, base.z);
    g.rotation.y = yaw;

    const wood = this._track(new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.88 }));
    const cabinMat = this._track(new THREE.MeshStandardMaterial({ color: 0xd6c7a1, roughness: 0.82 }));
    const roofMat = this._track(new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.76 }));

    // Wooden arch pillars strictly outside road width!
    [-6.6, 6.6].forEach((px) => {
      const p = new THREE.Mesh(this._track(new THREE.BoxGeometry(0.9, 6.8, 0.9)), wood);
      p.position.set(px, 3.4, 0);
      p.castShadow = true;
      g.add(p);
      const wx = base.x + base.rx * px;
      const wz = base.z + base.rz * px;
      this.collisionWorld.addObb(wx, wz, 0.6, 0.6, yaw, base.y - 1, base.y + 7, 'wall');
    });

    const boardTex = this._track(makeSignTexture([
      { text: 'JUNGLE HILL SANCTUARY', font: '900 34px system-ui', color: '#fde047' },
      { text: 'FOREST CHECKPOST • DANG GHATS', font: '700 22px system-ui', color: '#fefce8' },
    ], '#14532d', '#fefce8', '#facc15', 640, 148));
    const archBeam = new THREE.Mesh(
      this._track(new THREE.BoxGeometry(14.6, 1.9, 0.65)),
      this._track(new THREE.MeshStandardMaterial({ map: boardTex, roughness: 0.45 }))
    );
    archBeam.position.set(0, 6.1, 0);
    g.add(archBeam);

    // Animated lifting wooden boom barrier!
    this.boomPivot = new THREE.Group();
    this.boomPivot.position.set(-5.8, 1.15, 0.45);
    const bar = new THREE.Mesh(
      this._track(new THREE.BoxGeometry(10.8, 0.16, 0.16)),
      this._track(new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.45 }))
    );
    bar.position.x = 5.4;
    this.boomPivot.add(bar);
    g.add(this.boomPivot);
    this.checkpostPos = { x: base.x, z: base.z };

    // Ranger guard cabin + "NO HONKING / WILDLIFE ZONE" signboard
    const cabin = new THREE.Mesh(this._track(new THREE.BoxGeometry(4.4, 3.0, 3.6)), cabinMat);
    cabin.position.set(-9.4, 1.5, -1.2);
    cabin.castShadow = true;
    const roof = new THREE.Mesh(this._track(new THREE.BoxGeometry(5.1, 0.35, 4.2)), roofMat);
    roof.position.set(-9.4, 3.15, -1.2);
    g.add(cabin, roof);
    this.collisionWorld.addObb(base.x - base.rx * 9.4, base.z - base.rz * 9.4, 2.3, 1.9, yaw, base.y - 1, base.y + 4, 'wall');

    const warnTex = this._track(makeSignTexture([
      { text: 'NO HONKING', font: '900 42px system-ui', color: '#dc2626' },
      { text: 'WILDLIFE ZONE', font: '800 30px system-ui', color: '#111827' },
    ], '#fef08a', '#111827', '#dc2626', 384, 192));
    const warnBoard = new THREE.Mesh(
      this._track(new THREE.BoxGeometry(2.6, 1.3, 0.12)),
      this._track(new THREE.MeshStandardMaterial({ map: warnTex, roughness: 0.45 }))
    );
    warnBoard.position.set(8.6, 2.2, 2.2);
    g.add(warnBoard);

    // Parked Forest Ranger Jeep prop beside checkpost
    const jeepProp = buildRangerJeepMesh();
    jeepProp.mesh.position.set(9.8, 0, -2.5);
    jeepProp.mesh.rotation.y = Math.PI * 0.18;
    g.add(jeepProp.mesh);
    this.collisionWorld.addObb(base.x + base.rx * 9.8, base.z + base.rz * 9.8, 1.0, 2.0, yaw + 0.18, base.y - 1, base.y + 2.5, 'wall');

    this.root.add(g);

    // Matching outward-facing "← TO VYARA CITY" border exit gate & glowing green road strip at baseExitGate!
    const ex = this.roadSamples[4];
    if (ex && this.baseExitGate) {
      const eyaw = this.baseExitGate.yaw;
      const eg = new THREE.Group();
      eg.position.set(ex.x, ex.y, ex.z);
      eg.rotation.y = eyaw;
      const px = ex.halfWidth + 1.5;
      [-px, px].forEach((sideX) => {
        const ep = new THREE.Mesh(this._track(new THREE.BoxGeometry(0.85, 6.2, 0.85)), wood);
        ep.position.set(sideX, 3.1, 0);
        ep.castShadow = true;
        eg.add(ep);
        this.collisionWorld.addObb(ex.x + ex.rx * sideX, ex.z + ex.rz * sideX, 0.55, 0.55, eyaw, ex.y - 1, ex.y + 6.5, 'wall');
      });
      const exitTex = this._track(makeSignTexture([
        { text: '← TO VYARA CITY', font: '900 36px system-ui', color: '#fde047' },
        { text: 'DRIVE THROUGH TO RETURN TO NH-53', font: '700 20px system-ui', color: '#fefce8' },
      ], '#14532d', '#fefce8', '#22c55e', 560, 148));
      const exitBoard = new THREE.Mesh(
        this._track(new THREE.BoxGeometry(px * 2 + 1.0, 1.75, 0.52)),
        this._track(new THREE.MeshStandardMaterial({ map: exitTex, roughness: 0.44 }))
      );
      exitBoard.position.set(0, 5.65, 0);
      eg.add(exitBoard);

      const exitPad = new THREE.Mesh(
        this._track(new THREE.PlaneGeometry(ex.halfWidth * 1.92, 4.2).rotateX(-Math.PI / 2)),
        this._track(new THREE.MeshBasicMaterial({ color: 0x22c55e, transparent: true, opacity: 0.36, depthWrite: false }))
      );
      exitPad.position.set(0, 0.09, 0);
      eg.add(exitPad);
      this.root.add(eg);
    }
  }

  _buildWaterfallAndBridge() {
    const wf = this.waterfallSample;
    if (!wf) return;
    const yaw = Math.atan2(wf.tx, wf.tz);
    const g = new THREE.Group();
    g.position.set(wf.x, wf.y, wf.z);
    g.rotation.y = yaw;

    // Towering mossy cliff rock ledge behind waterfall
    const rockMat = this._track(new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.94 }));
    const cliff = new THREE.Mesh(this._track(new THREE.BoxGeometry(18, 28, 10)), rockMat);
    cliff.position.set(-18, 10.5, 0);
    cliff.castShadow = true;
    g.add(cliff);

    // Animated scrolling mountain waterfall cascade!
    this.waterfallTex = this._track(makeWaterfallTexture());
    const wfMat = this._track(new THREE.MeshBasicMaterial({ map: this.waterfallTex, transparent: true, opacity: 0.88 }));
    const falls = new THREE.Mesh(this._track(new THREE.PlaneGeometry(7.2, 25)), wfMat);
    falls.position.set(-12.7, 9.2, 0);
    falls.rotation.y = Math.PI * 0.5;
    g.add(falls);

    // Shallow mountain stream bed flowing underneath Zarnu Pul road bridge!
    const streamMat = this._track(new THREE.MeshStandardMaterial({ map: this.waterfallTex, color: 0x38bdf8, roughness: 0.18, transparent: true, opacity: 0.82 }));
    const stream = new THREE.Mesh(this._track(new THREE.PlaneGeometry(58, 9.6).rotateX(-Math.PI / 2)), streamMat);
    stream.position.set(16, -2.15, 0);
    g.add(stream);

    // Rustic stone & timber bridge slab seated cleanly under sloped asphalt deck + signboard "ZARNU PUL"
    const stoneMat = this._track(new THREE.MeshStandardMaterial({ color: 0x57534e, roughness: 0.9 }));
    const deck = new THREE.Mesh(this._track(new THREE.BoxGeometry(11.4, 0.85, 22)), stoneMat);
    deck.position.set(0, -0.78, 0);
    deck.rotation.x = -0.05;
    deck.receiveShadow = true;
    g.add(deck);

    const signTex = this._track(makeSignTexture([{ text: 'ZARNU PUL • WATERFALL', font: '900 32px system-ui' }], '#0c4a6e', '#e0f2fe', '#38bdf8', 480, 128));
    const sign = new THREE.Mesh(this._track(new THREE.BoxGeometry(3.2, 0.88, 0.14)), this._track(new THREE.MeshStandardMaterial({ map: signTex })));
    sign.position.set(6.2, 2.2, 8.5);
    g.add(sign);

    this.root.add(g);
  }

  _buildWatchtower() {
    const wt = this.watchtowerSample;
    if (!wt) return;
    const gx = wt.x + 14;
    const gz = wt.z - 10;
    const gy = this.sampleBarycentricTerrainY(gx, gz);
    const g = new THREE.Group();
    g.position.set(gx, gy, gz);

    const wood = this._track(new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.88 }));
    const roofMat = this._track(new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.82 }));
    // Four sturdy stilt legs (with solid colliders!)
    [[-2.2, -2.2], [2.2, -2.2], [-2.2, 2.2], [2.2, 2.2]].forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(this._track(new THREE.BoxGeometry(0.45, 9.2, 0.45)), wood);
      leg.position.set(lx, 4.6, lz);
      leg.castShadow = true;
      g.add(leg);
      this.collisionWorld.addCylinder(gx + lx, gz + lz, 0.45, gy - 1, gy + 9.5, 'wall');
    });
    const deck = new THREE.Mesh(this._track(new THREE.BoxGeometry(6.2, 0.35, 6.2)), wood);
    deck.position.y = 8.4;
    const railF = new THREE.Mesh(this._track(new THREE.BoxGeometry(6.2, 1.0, 0.18)), wood);
    railF.position.set(0, 9.0, 3.0);
    const railB = railF.clone(); railB.position.z = -3.0;
    const railL = new THREE.Mesh(this._track(new THREE.BoxGeometry(0.18, 1.0, 6.2)), wood);
    railL.position.set(-3.0, 9.0, 0);
    const railR = railL.clone(); railR.position.x = 3.0;
    const roof = new THREE.Mesh(this._track(new THREE.ConeGeometry(4.9, 2.2, 4).rotateY(Math.PI * 0.25)), roofMat);
    roof.position.y = 12.2;
    g.add(deck, railF, railB, railL, railR, roof);

    // Climbable wooden stairs ramp from ground up toward deck
    const stair = new THREE.Mesh(this._track(new THREE.BoxGeometry(1.4, 0.22, 10.6)), wood);
    stair.position.set(-3.4, 4.2, 0);
    stair.rotation.x = 0.72;
    g.add(stair);

    const signTex = this._track(makeSignTexture([{ text: 'WILDLIFE WATCHTOWER', font: '900 30px system-ui' }], '#422006', '#fde047', '#f59e0b', 420, 110));
    const board = new THREE.Mesh(this._track(new THREE.BoxGeometry(2.8, 0.72, 0.12)), this._track(new THREE.MeshStandardMaterial({ map: signTex })));
    board.position.set(0, 2.6, 3.6);
    g.add(board);

    this.root.add(g);
  }

  _buildSummitFort() {
    const sx = 0, sz = -148, sy = this.summitY;
    const g = new THREE.Group();
    g.position.set(sx, sy, sz);

    const padMat = this._track(new THREE.MeshStandardMaterial({ color: 0x3b3f46, roughness: 0.9 }));
    const pad = new THREE.Mesh(this._track(new THREE.CylinderGeometry(23, 24, 0.5, 28)), padMat);
    pad.position.y = -0.22;
    pad.receiveShadow = true;
    g.add(pad);

    // Decorative stone parapet ring (solid short OBBs around outer rim, auto-open across road entrance!)
    const stone = this._track(new THREE.MeshStandardMaterial({ color: 0x78716c, roughness: 0.92 }));
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const px = Math.cos(a) * 22.6;
      const pz = Math.sin(a) * 22.6;
      const nrEnt = this.nearestRoadSample(sx + px, sz + pz);
      if (nrEnt && nrEnt.dist < nrEnt.sample.halfWidth + 5.2) continue; // Keep road entrance wide open!
      const wall = new THREE.Mesh(this._track(new THREE.BoxGeometry(8.6, 1.15, 0.8)), stone);
      wall.position.set(px, 0.55, pz);
      wall.rotation.y = -a + Math.PI * 0.5;
      wall.castShadow = true;
      g.add(wall);
      this.collisionWorld.addObb(sx + px, sz + pz, 4.3, 0.55, -a + Math.PI * 0.5, sy - 1, sy + 2.5, 'wall');
    }

    // Summit Stone Archway + "SUMMIT 920m" Signboard + Flapping Flagpole!
    const archPillarL = new THREE.Mesh(this._track(new THREE.BoxGeometry(1.6, 7.2, 1.6)), stone);
    archPillarL.position.set(-5.8, 3.6, -15.5);
    const archPillarR = archPillarL.clone(); archPillarR.position.x = 5.8;
    const sumTex = this._track(makeSignTexture([
      { text: 'SUMMIT 920m', font: '900 44px system-ui', color: '#fde047' },
      { text: 'SUNSET VIEWPOINT', font: '700 24px system-ui', color: '#ffffff' },
    ], '#451a03', '#ffffff', '#f59e0b', 512, 152));
    const beam = new THREE.Mesh(this._track(new THREE.BoxGeometry(13.6, 2.2, 0.9)), this._track(new THREE.MeshStandardMaterial({ map: sumTex })));
    beam.position.set(0, 7.1, -15.5);
    g.add(archPillarL, archPillarR, beam);
    this.collisionWorld.addObb(sx - 5.8, sz - 15.5, 0.9, 0.9, 0, sy - 1, sy + 8, 'wall');
    this.collisionWorld.addObb(sx + 5.8, sz - 15.5, 0.9, 0.9, 0, sy - 1, sy + 8, 'wall');

    const pole = new THREE.Mesh(this._track(new THREE.CylinderGeometry(0.11, 0.14, 10.5, 8)), this._track(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.7, roughness: 0.3 })));
    pole.position.set(0, 5.2, -18.8);
    this.flagMesh = new THREE.Mesh(this._track(new THREE.BoxGeometry(2.6, 1.3, 0.06)), this._track(new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.7, side: THREE.DoubleSide })));
    this.flagMesh.position.set(1.35, 9.7, -18.8);
    g.add(pole, this.flagMesh);

    this.root.add(g);
  }

  _buildDenseForest() {
    const rng = mulberry32(2026);
    const treeTarget = this.quality === 'low' ? 320 : (this.quality === 'high' ? 820 : 520);
    const teakList = [];
    const pineList = [];
    const bambooList = [];
    const bushList = [];
    const rockList = [];

    const isClearOfStructures = (x, z, pad = 2.9) => {
      if (Math.hypot(x, z - 232) < 26) return false;
      if (Math.hypot(x + 22, z - 232) < 20) return false;
      if (Math.hypot(x - 23, z - 232) < 16) return false;
      if (Math.hypot(x, z + 148) < 29) return false;
      if (this.watchtowerSample && Math.hypot(x - (this.watchtowerSample.x + 14), z - (this.watchtowerSample.z - 10)) < 11) return false;
      const nr = this.nearestRoadSample(x, z);
      if (nr && nr.dist < nr.sample.halfWidth + pad) return false;
      return true;
    };

    let attempts = 0;
    while ((teakList.length + pineList.length + bambooList.length) < treeTarget && attempts < treeTarget * 12) {
      attempts++;
      const x = (rng() * 2 - 1) * (HALF_SIZE - 18);
      const z = (rng() * 2 - 1) * (HALF_SIZE - 18);
      if (!isClearOfStructures(x, z, 3.1)) continue;
      const y = this.sampleBarycentricTerrainY(x, z);
      const scale = 0.8 + rng() * 0.85;
      const rot = rng() * Math.PI * 2;
      if (y > 52) pineList.push({ x, y, z, scale, rot });
      else if (y < 24 && rng() < 0.34) bambooList.push({ x, y, z, scale, rot });
      else teakList.push({ x, y, z, scale, rot });
      // Register solid trunk collider ONLY (not canopy!) in fast 24m spatial grid
      this.collisionWorld.addCylinder(x, z, 0.38 * Math.min(1.4, scale), y - 1, y + 6.5, 'tree');
    }

    // Dense ferns & forest undergrowth bushes
    const bushTarget = Math.floor(treeTarget * 0.7);
    for (let i = 0; i < bushTarget; i++) {
      const x = (rng() * 2 - 1) * (HALF_SIZE - 16);
      const z = (rng() * 2 - 1) * (HALF_SIZE - 16);
      if (!isClearOfStructures(x, z, 1.8)) continue;
      bushList.push({ x, y: this.sampleBarycentricTerrainY(x, z), z, scale: 0.65 + rng() * 1.1, rot: rng() * Math.PI * 2 });
    }

    // 4-edge-sampled embedded hillside boulders (ZERO floating rocks!)
    const rockTarget = 95;
    for (let i = 0; i < rockTarget; i++) {
      const x = (rng() * 2 - 1) * (HALF_SIZE - 22);
      const z = (rng() * 2 - 1) * (HALF_SIZE - 22);
      if (!isClearOfStructures(x, z, 3.4)) continue;
      const s = 1.2 + rng() * 2.2;
      const yC = this.sampleBarycentricTerrainY(x, z);
      const minEdge = Math.min(
        yC,
        this.sampleBarycentricTerrainY(x + s, z),
        this.sampleBarycentricTerrainY(x - s, z),
        this.sampleBarycentricTerrainY(x, z + s),
        this.sampleBarycentricTerrainY(x, z - s)
      );
      rockList.push({ x, y: minEdge + s * 0.32, z, scale: s, rot: rng() * Math.PI * 2 });
      this.collisionWorld.addCylinder(x, z, s * 0.88, minEdge - 1.5, minEdge + s * 1.6, 'rock');
    }

    const dummy = new THREE.Object3D();
    const trunkMat = this._track(new THREE.MeshStandardMaterial({ color: 0x4a3525, roughness: 0.94 }));
    const leafMat1 = this._track(new THREE.MeshStandardMaterial({ color: 0x2f6b2c, roughness: 0.88 }));
    const leafMat2 = this._track(new THREE.MeshStandardMaterial({ color: 0x1e4d2b, roughness: 0.90 }));
    const bambooMat = this._track(new THREE.MeshStandardMaterial({ color: 0x65a30d, roughness: 0.78 }));
    const bushMat = this._track(new THREE.MeshStandardMaterial({ color: 0x3f6212, roughness: 0.92 }));
    const rockMat = this._track(new THREE.MeshStandardMaterial({ color: 0x6b655c, roughness: 0.94 }));

    if (teakList.length) {
      const trunks = new THREE.InstancedMesh(this._track(new THREE.CylinderGeometry(0.24, 0.38, 7.6, 6)), trunkMat, teakList.length);
      const crowns = new THREE.InstancedMesh(this._track(new THREE.DodecahedronGeometry(3.4, 0)), leafMat1, teakList.length);
      const crowns2 = new THREE.InstancedMesh(this._track(new THREE.DodecahedronGeometry(2.5, 0)), leafMat2, teakList.length);
      teakList.forEach((t, i) => {
        dummy.position.set(t.x, t.y + 3.5 * t.scale, t.z);
        dummy.rotation.set(0, t.rot, 0);
        dummy.scale.setScalar(t.scale);
        dummy.updateMatrix();
        trunks.setMatrixAt(i, dummy.matrix);

        dummy.position.set(t.x, t.y + 7.6 * t.scale, t.z);
        dummy.scale.set(t.scale * 1.15, t.scale * 0.82, t.scale * 1.15);
        dummy.updateMatrix();
        crowns.setMatrixAt(i, dummy.matrix);

        dummy.position.set(t.x + 0.6 * t.scale, t.y + 9.4 * t.scale, t.z - 0.5 * t.scale);
        dummy.scale.setScalar(t.scale * 0.95);
        dummy.updateMatrix();
        crowns2.setMatrixAt(i, dummy.matrix);
      });
      trunks.instanceMatrix.needsUpdate = true;
      crowns.instanceMatrix.needsUpdate = true;
      crowns2.instanceMatrix.needsUpdate = true;
      this.root.add(trunks, crowns, crowns2);
    }

    if (pineList.length) {
      const trunks = new THREE.InstancedMesh(this._track(new THREE.CylinderGeometry(0.2, 0.32, 6.2, 5)), trunkMat, pineList.length);
      const cones = new THREE.InstancedMesh(this._track(new THREE.ConeGeometry(2.8, 9.2, 6)), leafMat2, pineList.length);
      pineList.forEach((t, i) => {
        dummy.position.set(t.x, t.y + 2.8 * t.scale, t.z);
        dummy.rotation.set(0, t.rot, 0);
        dummy.scale.setScalar(t.scale);
        dummy.updateMatrix();
        trunks.setMatrixAt(i, dummy.matrix);

        dummy.position.set(t.x, t.y + 7.8 * t.scale, t.z);
        dummy.scale.setScalar(t.scale);
        dummy.updateMatrix();
        cones.setMatrixAt(i, dummy.matrix);
      });
      trunks.instanceMatrix.needsUpdate = true;
      cones.instanceMatrix.needsUpdate = true;
      this.root.add(trunks, cones);
    }

    if (bambooList.length) {
      const bGeo = this._track(new THREE.CylinderGeometry(0.08, 0.11, 8.8, 5));
      const bMesh = new THREE.InstancedMesh(bGeo, bambooMat, bambooList.length * 3);
      let k = 0;
      bambooList.forEach((t) => {
        for (let c = 0; c < 3; c++) {
          const ang = t.rot + c * 2.09;
          dummy.position.set(t.x + Math.cos(ang) * 0.45, t.y + 4.1 * t.scale, t.z + Math.sin(ang) * 0.45);
          dummy.rotation.set(Math.sin(ang) * 0.14, ang, Math.cos(ang) * 0.14);
          dummy.scale.setScalar(t.scale);
          dummy.updateMatrix();
          bMesh.setMatrixAt(k++, dummy.matrix);
        }
      });
      bMesh.instanceMatrix.needsUpdate = true;
      this.root.add(bMesh);
    }

    if (bushList.length) {
      const bMesh = new THREE.InstancedMesh(this._track(new THREE.DodecahedronGeometry(0.95, 0)), bushMat, bushList.length);
      bushList.forEach((b, i) => {
        dummy.position.set(b.x, b.y + 0.42 * b.scale, b.z);
        dummy.rotation.set(0, b.rot, 0);
        dummy.scale.set(b.scale * 1.2, b.scale * 0.65, b.scale * 1.2);
        dummy.updateMatrix();
        bMesh.setMatrixAt(i, dummy.matrix);
      });
      bMesh.instanceMatrix.needsUpdate = true;
      this.root.add(bMesh);
    }

    if (rockList.length) {
      const rMesh = new THREE.InstancedMesh(this._track(new THREE.DodecahedronGeometry(1.0, 0)), rockMat, rockList.length);
      rockList.forEach((r, i) => {
        dummy.position.set(r.x, r.y, r.z);
        dummy.rotation.set(r.rot * 0.3, r.rot, 0);
        dummy.scale.set(r.scale * 1.1, r.scale * 0.85, r.scale * 0.95);
        dummy.updateMatrix();
        rMesh.setMatrixAt(i, dummy.matrix);
      });
      rMesh.instanceMatrix.needsUpdate = true;
      this.root.add(rMesh);
    }

    return { trees: teakList.length + pineList.length + bambooList.length, bushes: bushList.length, rocks: rockList.length };
  }

  _buildAtmosphereParticles() {
    // Gently drifting falling jungle leaves!
    const count = 90;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 90;
      pos[i * 3 + 1] = Math.random() * 22;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 90;
      this.leafVel.push({ vx: (Math.random() - 0.5) * 1.4, vy: -0.7 - Math.random() * 0.9, vz: (Math.random() - 0.5) * 1.4 });
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = this._track(new THREE.PointsMaterial({ color: 0x84cc16, size: 0.45, transparent: true, opacity: 0.72 }));
    this.leafPoints = new THREE.Points(this._track(geo), mat);
    this.leafPoints.frustumCulled = false;
    this.root.add(this.leafPoints);

    // Night fireflies drifting softly near the bamboo valley & Zarnu Pul waterfall!
    const fCount = 48;
    const fPos = new Float32Array(fCount * 3);
    const wf = this.waterfallSample || { x: 0, y: 32, z: 52 };
    for (let i = 0; i < fCount; i++) {
      const nearFalls = i % 2 === 0;
      fPos[i * 3] = (nearFalls ? wf.x : -60) + (Math.random() - 0.5) * 56;
      fPos[i * 3 + 1] = (nearFalls ? wf.y : 14) + Math.random() * 8;
      fPos[i * 3 + 2] = (nearFalls ? wf.z : 165) + (Math.random() - 0.5) * 56;
    }
    const fGeo = new THREE.BufferGeometry();
    fGeo.setAttribute('position', new THREE.BufferAttribute(fPos, 3));
    this.fireflyMat = this._track(new THREE.PointsMaterial({ color: 0xfef08a, size: 0.65, transparent: true, opacity: 0.0, depthWrite: false, blending: THREE.AdditiveBlending }));
    const ff = new THREE.Points(this._track(fGeo), this.fireflyMat);
    ff.frustumCulled = false;
    this.root.add(ff);
  }

  _spawnAnimal(kind, builder, x, z, opts = {}) {
    const rig = builder();
    const scale = opts.scale || 1.0;
    rig.root.scale.setScalar(scale);
    const y = this.sampleBarycentricTerrainY(x, z);
    rig.root.position.set(x, y, z);
    const yaw = Math.random() * Math.PI * 2;
    rig.root.rotation.y = yaw;
    this.root.add(rig.root);
    this.animals.push({
      ...rig,
      kind,
      x, y, z, yaw,
      homeX: x, homeZ: z,
      radius: (rig.radius || 0.7) * scale,
      height: (rig.height || 1.4) * scale,
      speed: opts.speed || 2.1,
      fleeSpeed: opts.fleeSpeed || 7.5,
      fleeTimer: 0,
      fleeDirX: 0, fleeDirZ: 0,
      phase: Math.random() * 6.28,
      wanderTimer: 1.5 + Math.random() * 4,
      targetX: x, targetZ: z,
      bumpCooldown: 0,
    });
  }

  _buildAnimalsAndBirds() {
    const rng = mulberry32(777);
    const wf = this.waterfallSample || { x: 36, y: 33, z: 52, tx: 1, tz: 0, rx: 0, rz: 1 };

    // 15 Spotted Deer Herds (Haran) — roadside clearings & deeper forest pockets
    for (let i = 0; i < 15; i++) {
      const s = this.roadSamples[26 + Math.floor((i / 15) * 290)];
      const side = i % 2 === 0 ? 1 : -1;
      const off = i % 3 === 0 ? s.halfWidth + 3.4 + rng() * 3.8 : s.halfWidth + 7.5 + rng() * 14;
      this._spawnAnimal('deer', buildDeerRig, s.x + s.rx * side * off, s.z + s.rz * side * off, { scale: 0.9 + rng() * 0.25, speed: 1.8, fleeSpeed: 8.8 });
    }

    // 4 Wild Elephants (Hathi) — 3 adults + 1 calf near Zarnu Pul waterfall valley & lower bend
    [
      { x: wf.x - wf.rx * 18 + wf.tx * 8, z: wf.z - wf.rz * 18 + wf.tz * 8, scale: 1.06 },
      { x: wf.x - wf.rx * 22 + wf.tx * 13, z: wf.z - wf.rz * 22 + wf.tz * 13, scale: 0.56 }, // cute calf!
      { x: -82, z: 168, scale: 1.02 },
      { x: -94, z: 178, scale: 0.96 },
    ].forEach((e) => {
      this._spawnAnimal('elephant', buildElephantRig, e.x, e.z, { scale: e.scale, speed: 1.15, fleeSpeed: 3.2 });
    });

    // 7 Indian Peacocks (Mor) near sunlit clearings & summit bend
    for (let i = 0; i < 7; i++) {
      const s = this.roadSamples[52 + Math.floor((i / 7) * 295)];
      const side = i % 2 === 0 ? -1 : 1;
      this._spawnAnimal('peacock', buildPeacockRig, s.x + s.rx * side * (s.halfWidth + 3.2 + rng() * 2.2), s.z + s.rz * side * (s.halfWidth + 3.2 + rng() * 2.2), { scale: 0.95 + rng() * 0.2, speed: 1.2, fleeSpeed: 5.5 });
    }

    // 11 Monkeys / Langurs (Vandra) perched near barriers & roadside rocks
    for (let i = 0; i < 11; i++) {
      const s = this.roadSamples[38 + Math.floor((i / 11) * 290)];
      const side = i % 2 === 0 ? 1 : -1;
      const off = s.halfWidth + 1.7 + rng() * 1.1;
      this._spawnAnimal('monkey', buildMonkeyRig, s.x + s.rx * side * off, s.z + s.rz * side * off, { scale: 0.9 + rng() * 0.25, speed: 1.4, fleeSpeed: 7.2 });
    }

    // 4 Indian Gaur / Forest Bison
    for (let i = 0; i < 4; i++) {
      const s = this.roadSamples[108 + Math.floor((i / 4) * 195)];
      this._spawnAnimal('gaur', buildGaurRig, s.x + s.rx * (s.halfWidth + 10 + rng() * 5), s.z + s.rz * (s.halfWidth + 10 + rng() * 5), { scale: 0.95 + rng() * 0.15, speed: 1.3, fleeSpeed: 4.5 });
    }

    // 5 Wild Boars
    for (let i = 0; i < 5; i++) {
      const s = this.roadSamples[44 + Math.floor((i / 5) * 255)];
      const side = i % 2 === 0 ? 1 : -1;
      this._spawnAnimal('boar', buildBoarRig, s.x + s.rx * side * (s.halfWidth + 4.8 + rng() * 6), s.z + s.rz * side * (s.halfWidth + 4.8 + rng() * 6), { scale: 0.95 + rng() * 0.2, speed: 2.0, fleeSpeed: 7.4 });
    }

    // 2 Tigers (Vagh) & 2 Leopards / Panthers (Dipdo) in deeper mid-to-upper jungle pockets!
    [
      { x: -75, z: -20, leopard: false },
      { x: -135, z: -120, leopard: false },
      { x: 112, z: -72, leopard: true },
      { x: 86, z: 12, leopard: true },
    ].forEach((p) => {
      this._spawnAnimal(p.leopard ? 'leopard' : 'tiger', () => buildBigCatRig(p.leopard), p.x, p.z, { scale: 1.0, speed: 2.2, fleeSpeed: 6.2 });
    });

    // 4 Nilgai / Forest Antelope
    for (let i = 0; i < 4; i++) {
      const s = this.roadSamples[78 + Math.floor((i / 4) * 215)];
      const side = i % 2 === 0 ? -1 : 1;
      this._spawnAnimal('nilgai', buildNilgaiRig, s.x + s.rx * side * (s.halfWidth + 8 + rng() * 8), s.z + s.rz * side * (s.halfWidth + 8 + rng() * 8), { scale: 0.96 + rng() * 0.14, speed: 1.9, fleeSpeed: 8.6 });
    }

    // 3 Forest Foxes / Jackals
    for (let i = 0; i < 3; i++) {
      const s = this.roadSamples[140 + Math.floor((i / 3) * 165)];
      const side = i % 2 === 0 ? 1 : -1;
      this._spawnAnimal('fox', buildFoxRig, s.x + s.rx * side * (s.halfWidth + 4.2 + rng() * 5), s.z + s.rz * side * (s.halfWidth + 4.2 + rng() * 5), { scale: 1.0, speed: 2.4, fleeSpeed: 9.0 });
    }

    // 20 Circling Eagles / Hornbills / Birds high over canopy & summit
    for (let i = 0; i < 20; i++) {
      const b = buildFlappingBird();
      const cx = (rng() - 0.5) * 190;
      const cz = (rng() - 0.5) * 190;
      const r = 18 + rng() * 30;
      const alt = 30 + rng() * 75;
      this.root.add(b.root);
      this.birds.push({ ...b, cx, cz, r, alt, ang: rng() * 6.28, spd: 0.25 + rng() * 0.28, phase: rng() * 6.28 });
    }

    // 2 Marsh Ducks gently bobbing & gliding inside the Zarnu Pul waterfall pool!
    const poolBaseX = wf.x - 16 * wf.rx;
    const poolBaseZ = wf.z - 16 * wf.rz;
    const poolY = wf.y - 2.08;
    for (let i = 0; i < 2; i++) {
      const d = buildDuckRig();
      this.root.add(d.root);
      this.ducks.push({
        ...d,
        cx: poolBaseX,
        cz: poolBaseZ,
        rx: wf.rx,
        rz: wf.rz,
        tx: wf.tx,
        tz: wf.tz,
        y: poolY,
        ang: i * Math.PI,
        spd: 0.42 + i * 0.12,
        phase: i * 1.7,
      });
    }
  }

  _buildRangerJeeps() {
    [
      { dir: 1, idx: 48, speed: 8.4 },
      { dir: -1, idx: 290, speed: 8.0 },
    ].forEach((cfg) => {
      const jeep = buildRangerJeepMesh();
      this.root.add(jeep.mesh);
      this.rangerJeeps.push({
        ...jeep,
        sIdx: cfg.idx,
        dir: cfg.dir,
        speed: cfg.speed,
        x: 0, y: 0, z: 0, yaw: 0,
        bumpCooldown: 0,
      });
    });
  }

  _buildWildlifeCoins() {
    const coinGeo = this._track(new THREE.CylinderGeometry(0.9, 0.9, 0.22, 12).rotateX(Math.PI * 0.5));
    const coinMat = this._track(new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xd97706, emissiveIntensity: 0.75, metalness: 0.8, roughness: 0.2 }));
    const count = 15;
    for (let i = 0; i < count; i++) {
      const idx = Math.floor(24 + (i / (count - 1)) * (this.roadSamples.length - 36));
      const s = this.roadSamples[idx];
      const mesh = new THREE.Mesh(coinGeo, coinMat);
      mesh.position.set(s.x, s.y + 1.35, s.z);
      this.root.add(mesh);
      const value = i === count - 1 ? 250 : (i % 3 === 0 ? 150 : (i % 2 === 0 ? 100 : 50));
      this.coins.push({ mesh, x: s.x, y: s.y + 1.35, z: s.z, value, collected: false });
    }
  }

  update(dt, focusPos, playerCar, playerOnFoot, hornActive = false, nightFactor = 0, onBump = null) {
    this.timeSec += dt;
    this.toastCooldown = Math.max(0, this.toastCooldown - dt);

    // 1. Scroll waterfall foam texture & wave summit flag
    if (this.waterfallTex) this.waterfallTex.offset.y -= dt * 0.95;
    if (this.flagMesh) this.flagMesh.rotation.y = Math.sin(this.timeSec * 4.2) * 0.28;

    // 2. Lift forest checkpost wooden boom barrier automatically for player!
    if (this.boomPivot && this.checkpostPos && focusPos) {
      const dGate = Math.hypot(focusPos.x - this.checkpostPos.x, focusPos.z - this.checkpostPos.z);
      const targetA = dGate < 20 ? 1.25 : 0;
      this.boomAngle += (targetA - this.boomAngle) * Math.min(1, dt * 4.5);
      this.boomPivot.rotation.z = this.boomAngle;
    }

    // 3. Gently drift falling leaves around player + glow night fireflies
    if (this.leafPoints && focusPos) {
      this.leafPoints.position.set(focusPos.x, focusPos.y, focusPos.z);
      const arr = this.leafPoints.geometry.attributes.position.array;
      for (let i = 0; i < this.leafVel.length; i++) {
        const v = this.leafVel[i];
        arr[i * 3] += (v.vx + Math.sin(this.timeSec + i) * 0.4) * dt;
        arr[i * 3 + 1] += v.vy * dt;
        arr[i * 3 + 2] += v.vz * dt;
        if (arr[i * 3 + 1] < -2) arr[i * 3 + 1] = 20;
      }
      this.leafPoints.geometry.attributes.position.needsUpdate = true;
    }
    if (this.fireflyMat) {
      this.fireflyMat.opacity = nightFactor > 0.2 ? (0.45 + Math.sin(this.timeSec * 3.1) * 0.25) * nightFactor : 0;
    }

    // 4. Update Circling Forest Birds & Waterfall Pool Ducks
    for (let i = 0; i < this.birds.length; i++) {
      const b = this.birds[i];
      b.ang += b.spd * dt;
      b.phase += dt * 7.5;
      const bx = b.cx + Math.cos(b.ang) * b.r;
      const bz = b.cz + Math.sin(b.ang) * b.r;
      b.root.position.set(bx, b.alt, bz);
      b.root.rotation.y = -b.ang;
      const flap = Math.sin(b.phase) * 0.48;
      b.wingL.rotation.z = flap;
      b.wingR.rotation.z = -flap;
    }
    for (let i = 0; i < this.ducks.length; i++) {
      const d = this.ducks[i];
      d.ang += d.spd * dt;
      d.phase += dt * 2.8;
      const lx = Math.cos(d.ang) * 3.8;
      const lz = Math.sin(d.ang) * 2.1;
      const wx = d.cx - d.rx * lx + d.tx * lz;
      const wz = d.cz - d.rz * lx + d.tz * lz;
      const bob = Math.sin(d.phase) * 0.04;
      d.root.position.set(wx, d.y + bob, wz);
      const vx = d.rx * Math.sin(d.ang) * 3.8 + d.tx * Math.cos(d.ang) * 2.1;
      const vz = d.rz * Math.sin(d.ang) * 3.8 + d.tz * Math.cos(d.ang) * 2.1;
      d.root.rotation.y = Math.atan2(vx, vz);
    }

    // 5. Update Wild Animals (with horn scatter, solid dynamic push-out & 100m anim cull!)
    const hasCar = !!(playerCar && (!playerOnFoot || !playerOnFoot.active));
    const pHW = playerCar?.d ? (playerCar.d.width || 2.0) * 0.5 : 1.0;
    const pHL = playerCar?.d ? (playerCar.d.length || 4.4) * 0.5 : 2.2;
    let nearestElephant = Infinity;
    let nearestTiger = Infinity;

    for (let i = 0; i < this.animals.length; i++) {
      const a = this.animals[i];
      a.bumpCooldown = Math.max(0, a.bumpCooldown - dt);
      const dFocus = focusPos ? Math.hypot(a.x - focusPos.x, a.z - focusPos.z) : 999;
      if (a.kind === 'elephant' && dFocus < nearestElephant) nearestElephant = dFocus;
      if ((a.kind === 'tiger' || a.kind === 'leopard') && dFocus < nearestTiger) nearestTiger = dFocus;

      a.root.visible = dFocus < 210;
      if (!a.root.visible) continue;

      // Horn scatter reaction within ~22m
      if (hornActive && dFocus < 22 && a.fleeTimer <= 0.2) {
        const fx = a.x - focusPos.x;
        const fz = a.z - focusPos.z;
        const fl = Math.hypot(fx, fz) || 1;
        a.fleeDirX = fx / fl;
        a.fleeDirZ = fz / fl;
        a.fleeTimer = 3.2;
      }

      // Movement
      let moveSpd = 0;
      if (a.fleeTimer > 0) {
        a.fleeTimer -= dt;
        moveSpd = a.fleeSpeed;
        a.x += a.fleeDirX * moveSpd * dt;
        a.z += a.fleeDirZ * moveSpd * dt;
        a.yaw = Math.atan2(a.fleeDirX, a.fleeDirZ);
      } else {
        a.wanderTimer -= dt;
        if (a.wanderTimer <= 0) {
          a.wanderTimer = 3.0 + Math.random() * 4.5;
          a.targetX = a.homeX + (Math.random() - 0.5) * 20;
          a.targetZ = a.homeZ + (Math.random() - 0.5) * 20;
        }
        const tx = a.targetX - a.x;
        const tz = a.targetZ - a.z;
        const td = Math.hypot(tx, tz);
        if (td > 1.2) {
          moveSpd = a.speed;
          a.x += (tx / td) * moveSpd * dt;
          a.z += (tz / td) * moveSpd * dt;
          a.yaw = Math.atan2(tx, tz);
        }
      }

      a.x = clamp(a.x, -HALF_SIZE + 18, HALF_SIZE - 18);
      a.z = clamp(a.z, -HALF_SIZE + 18, HALF_SIZE - 18);
      a.y = this.sampleBarycentricTerrainY(a.x, a.z);
      a.root.position.set(a.x, a.y, a.z);
      a.root.rotation.y = a.yaw;

      // Distance-cull fine leg/trunk/fan animations beyond 100m for smooth mobile FPS!
      if (dFocus < 100) {
        a.phase += dt * (moveSpd > 0.2 ? 3.5 + moveSpd * 0.9 : 1.4);
        if (a.legs) {
          const swing = moveSpd > 0.2 ? Math.sin(a.phase) * 0.45 : 0;
          a.legs.forEach((leg, li) => {
            leg.rotation.x = li % 2 === 0 ? swing : -swing;
          });
        }
        if (a.trunkPivot) a.trunkPivot.rotation.x = Math.sin(a.phase * 0.55) * 0.28;
        if (a.earL && a.earR) {
          const flap = Math.sin(a.phase * 0.8) * 0.22;
          a.earL.rotation.y = flap;
          a.earR.rotation.y = -flap;
        }
        if (a.fanPivot) a.fanPivot.rotation.x = -0.1 + Math.sin(a.phase * 0.7) * 0.14;
        if (a.neckPivot && moveSpd < 0.2) a.neckPivot.rotation.y = Math.sin(a.phase * 0.5) * 0.24;
      }

      // Solid dynamic animal collider vs. player vehicle
      if (hasCar) {
        const hit = resolveObb2D(playerCar.x, playerCar.z, playerCar.yaw, pHW, pHL, a.x, a.z, a.yaw, a.radius * 0.85, a.radius * 0.95);
        if (hit) {
          playerCar.x += hit.nx * hit.overlap * 0.72;
          playerCar.z += hit.nz * hit.overlap * 0.72;
          a.x -= hit.nx * hit.overlap * 0.6;
          a.z -= hit.nz * hit.overlap * 0.6;
          const impact = playerCar.vx * hit.nx + playerCar.vz * hit.nz;
          if (impact < 0) {
            playerCar.vx += hit.nx * (-impact * 0.85);
            playerCar.vz += hit.nz * (-impact * 0.85);
          }
          a.fleeDirX = -hit.nx;
          a.fleeDirZ = -hit.nz;
          a.fleeTimer = 3.5;
          if (a.bumpCooldown <= 0) {
            a.bumpCooldown = 1.0;
            if (onBump) onBump(Math.min(1, Math.abs(impact) / 15));
            if (this.toastCooldown <= 0 && this.onWildlifeToast) {
              this.toastCooldown = 3.0;
              this.onWildlifeToast('Careful! Wildlife Zone', 'Slow down & watch for animals');
            }
          }
        }
      }

      // Solid separation vs. player on foot (EXIT mode!)
      if (playerOnFoot && playerOnFoot.active) {
        const dx = playerOnFoot.x - a.x;
        const dz = playerOnFoot.z - a.z;
        const minD = a.radius + 0.42;
        const d = Math.hypot(dx, dz);
        if (d < minD && d > 0.001) {
          playerOnFoot.x += (dx / d) * (minD - d);
          playerOnFoot.z += (dz / d) * (minD - d);
        }
      }
    }

    // 6. Update 2 slow AI Forest Patrol Ranger Jeeps (left-hand ghat lanes, yield to deer!)
    for (let i = 0; i < this.rangerJeeps.length; i++) {
      const rj = this.rangerJeeps[i];
      rj.bumpCooldown = Math.max(0, rj.bumpCooldown - dt);
      rj.sIdx += rj.dir * dt * 2.1;
      if (rj.sIdx >= this.roadSamples.length - 8) rj.dir = -1;
      if (rj.sIdx <= 18) rj.dir = 1;
      const idx = clamp(Math.floor(rj.sIdx), 0, this.roadSamples.length - 1);
      const s = this.roadSamples[idx];
      const laneOff = rj.dir > 0 ? -2.2 : 2.2;
      rj.x = s.x + s.rx * laneOff;
      rj.z = s.z + s.rz * laneOff;
      rj.y = s.y;
      rj.yaw = Math.atan2(s.tx * rj.dir, s.tz * rj.dir);
      rj.mesh.position.set(rj.x, rj.y, rj.z);
      rj.mesh.rotation.y = rj.yaw;
      if (rj.spinWheels) rj.spinWheels.forEach((sw) => { sw.mesh.rotation.x += dt * 14; });
      if (hasCar) {
        const hit = resolveObb2D(playerCar.x, playerCar.z, playerCar.yaw, pHW, pHL, rj.x, rj.z, rj.yaw, rj.halfWidth, rj.halfLength);
        if (hit) {
          playerCar.x += hit.nx * hit.overlap * 0.9;
          playerCar.z += hit.nz * hit.overlap * 0.9;
          if (rj.bumpCooldown <= 0 && onBump) { rj.bumpCooldown = 0.4; onBump(0.45); }
        }
      }
    }

    // 7. Collect glowing golden Wildlife Coins & Summit Bonus!
    if (focusPos) {
      for (let i = 0; i < this.coins.length; i++) {
        const c = this.coins[i];
        if (c.collected) continue;
        c.mesh.rotation.y = this.timeSec * 2.4 + i;
        if (Math.hypot(focusPos.x - c.x, focusPos.z - c.z) < 4.5 && Math.abs(focusPos.y - c.y) < 4.0) {
          c.collected = true;
          c.mesh.visible = false;
          this.onCoinCollected?.(c.value);
        }
      }
      if (!this.summitBonusAwarded && Math.hypot(focusPos.x, focusPos.z + 148) < 18 && focusPos.y > this.summitY - 6) {
        this.summitBonusAwarded = true;
        this.onSummitReached?.(500);
      }
    }

    // 8. Refresh animal debug wireframe cylinders if Debug Colliders: ON
    this.collisionWorld.updateAnimalDebugLines();

    // 9. Update isolated Jungle Rangers, Kiosk, Waterfall Tourists, Watchtower & Summit NPCs
    this.humanManager?.update(dt, focusPos, playerCar, playerOnFoot);
    this.sports?.update(dt, focusPos);

    // 10. Feed distances to Web Audio jungle ambient synth
    const wfDist = this.waterfallSample && focusPos
      ? Math.hypot(focusPos.x - this.waterfallSample.x, focusPos.z - this.waterfallSample.z)
      : 999;
    this.sound?.updateJungleAudio?.({
      dt,
      active: true,
      waterfallDist: wfDist,
      elephantDist: nearestElephant,
      tigerDist: nearestTiger,
    });
  }

  setQuality(q) {
    this.quality = q || 'high';
    this.humanManager?.setQuality(this.quality === 'balanced' ? 'medium' : this.quality);
  }

  getRosterCounts() {
    const jCount = (this.humanManager?.getRosterCounts?.() || 0) + (this.sports?.getCount?.() || 0);
    return {
      total: jCount,
      restaurant: 0,
      home: 0,
      work_gidc_market: 0,
      beach_sea: 0,
      walking_chatting: 0,
      transit: 0,
      jungle_roles: jCount,
    };
  }

  getMapDataForHud() {
    return {
      roadSamples: this.roadSamples,
      teleports: this.teleports,
      baseExitGate: this.baseExitGate,
      waterfall: this.waterfallSample,
      watchtower: this.watchtowerSample,
      animals: this.animals,
      ducks: this.ducks,
      coins: this.coins,
      summit: { x: 0, z: -148 },
    };
  }

  dispose() {
    this.sound?.updateJungleAudio?.({ dt: 0.016, active: false, waterfallDist: 999, elephantDist: 999, tigerDist: 999 });
    this.scene.remove(this.root);
    const hasSharedCacheAncestor = (obj) => {
      let cur = obj;
      while (cur) {
        if (cur.userData?.isSharedHumanCache) return true;
        cur = cur.parent;
      }
      return false;
    };
    this.root.traverse((obj) => {
      // NEVER dispose geometries, materials, or textures belonging to the persistent cached human GLB or shared NPC props!
      if (hasSharedCacheAncestor(obj)) return;
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach((m) => {
          if (m.userData?.isSharedHumanCache) return;
          if (m.map) m.map.dispose();
          m.dispose();
        });
      }
    });
    for (let i = 0; i < this.disposables.length; i++) {
      this.disposables[i]?.dispose?.();
    }
    this.disposables = [];
    this.humanManager = null;
    this.sports = null;
    this.animals = [];
    this.birds = [];
    this.ducks = [];
    this.rangerJeeps = [];
    this.coins = [];
    this.roadSamples = [];
    this.roadGrid.clear();
    this.collisionWorld.grid.clear();
  }
}

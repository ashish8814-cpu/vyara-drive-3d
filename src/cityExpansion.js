// Expanded Vyara City Grid, Central Chowk Roundabout, Working 4-Way Traffic Signals,
// Bridges & Flyovers ("Pul"): Nadi Pul (Gam–City), ROB Pul (City Flyover over Rail), Chhotu Pul (Village Canal),
// Peaceful Gam Village Lanes ("Galis") & Farm Tracks, plus ~42 shared-material buildings!
import * as THREE from 'three';
import { WORLD_CONFIG } from './config.js';
import { sampleHeight, getHighwayInfo } from './terrain.js';
import {
  SMOOTH_TOWN_ROADS,
  TOWN_SPEED_BREAKERS,
  ROAD_BRIDGE_2,
  CHOWK_ROUNDABOUT,
  ROB_FLYOVER,
  NADI_PUL_GAM,
  CHHOTU_PUL,
  SMOOTH_GAM_CANAL,
  TRAFFIC_SIGNALS,
  getRailDist,
  getTownRoadDist,
  getRobFlyoverElevation,
  getNadiPulGamElevation,
  getChhotuPulElevation,
} from './transitConfig.js';
import {
  createBuildingFacadeTexture,
  createAwningStripeTexture,
  createShopSignTexture,
  createSpeedBreakerTexture,
  createHighwaySignTexture,
  createDirtTexture,
} from './textures.js';

function createTownRoadTexture(isService = false) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = isService ? '#343840' : '#2b2f36';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 3600; i++) {
    const v = 34 + (i * 19) % 34;
    ctx.fillStyle = `rgba(${v},${v + 2},${v + 4},0.28)`;
    ctx.fillRect((i * 73) % 256, (i * 137) % 256, 2, 2);
  }
  ctx.fillStyle = '#d6d3cd';
  ctx.fillRect(0, 0, 14, 256);
  ctx.fillRect(242, 0, 14, 256);
  ctx.fillStyle = 'rgba(241, 245, 249, 0.85)';
  ctx.fillRect(18, 0, 5, 256);
  ctx.fillRect(233, 0, 5, 256);
  ctx.fillStyle = '#facc15';
  for (let y = 12; y < 256; y += 64) {
    ctx.fillRect(125, y, 6, 34);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  if ('colorSpace' in tex) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCanalWaterTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#1e8db5';
  ctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 24; i++) {
    const x = (i * 31) % 128;
    const y = (i * 23) % 128;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(224,242,254,0.32)' : 'rgba(56,189,248,0.22)';
    ctx.fillRect(x, y, 14 + (i % 4) * 5, 6);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 6);
  if ('colorSpace' in tex) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildTownRoadRibbon(points, width, yOff = 0.09, yFn = null) {
  const count = points.length;
  const pos = new Float32Array(count * 2 * 3);
  const uv = new Float32Array(count * 2 * 2);
  const idx = [];
  let acc = 0;
  for (let i = 0; i < count; i++) {
    const p = points[i];
    const prev = points[Math.max(0, i - 1)];
    const next = points[Math.min(count - 1, i + 1)];
    if (i > 0) acc += Math.hypot(p.x - prev.x, p.z - prev.z);
    let tx = next.x - prev.x;
    let tz = next.z - prev.z;
    const len = Math.hypot(tx, tz) || 1;
    tx /= len;
    tz /= len;
    const rx = -tz;
    const rz = tx;
    const hw = width * 0.5;
    const lx = p.x - rx * hw;
    const lz = p.z - rz * hw;
    const rxp = p.x + rx * hw;
    const rzp = p.z + rz * hw;
    const yL = (yFn ? yFn(lx, lz) : sampleHeight(lx, lz, false)) + yOff;
    const yR = (yFn ? yFn(rxp, rzp) : sampleHeight(rxp, rzp, false)) + yOff;
    const vi = i * 2;
    pos[vi * 3] = lx; pos[vi * 3 + 1] = yL; pos[vi * 3 + 2] = lz;
    pos[vi * 3 + 3] = rxp; pos[vi * 3 + 4] = yR; pos[vi * 3 + 5] = rzp;
    uv[vi * 2] = 0; uv[vi * 2 + 1] = acc / 14;
    uv[vi * 2 + 2] = 1; uv[vi * 2 + 3] = acc / 14;
    if (i < count - 1) idx.push(vi, vi + 1, vi + 2, vi + 1, vi + 3, vi + 2);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

function isPlacementSafe(x, z, radius = 6.0) {
  const hw = getHighwayInfo(x, z);
  if (hw.dist < 11.5 + radius) return false;
  const tr = getTownRoadDist(x, z);
  if (tr.dist < tr.halfWidth + 2.2 + radius) return false;
  if (getRailDist(x, z) < 5.6 + radius) return false;
  if (Math.hypot(x - CHOWK_ROUNDABOUT.x, z - CHOWK_ROUNDABOUT.z) < CHOWK_ROUNDABOUT.outerRadius + radius + 4) return false;
  const lm = WORLD_CONFIG.landmarks;
  if (Math.hypot(x - lm.banyanPond.x, z - lm.banyanPond.z) < 28 + radius) return false;
  if (lm.customGarage && Math.hypot(x - (lm.customGarage.x + 6), z - lm.customGarage.z) < 15 + radius) return false;
  if (Math.hypot(x - lm.station.x, z - lm.station.z) < 20 + radius) return false;
  if (Math.hypot(x - lm.market.x, z - lm.market.z) < 20 + radius) return false;
  if (Math.hypot(x - lm.city.x, z - lm.city.z) < 28) return false;
  if (Math.hypot(x - lm.busStand.x, z - lm.busStand.z) < 15) return false;
  if (Math.hypot(x - lm.statueCircle.x, z - lm.statueCircle.z) < 19) return false;
  if (Math.hypot(x - lm.vyaraFort.x, z - lm.vyaraFort.z) < 18) return false;
  if (lm.safeHouse && Math.hypot(x - lm.safeHouse.x, z - lm.safeHouse.z) < 12) return false;
  if (Math.hypot(x - lm.tollPlaza.x, z - lm.tollPlaza.z) < 20) return false;
  if (Math.hypot(x - lm.petrolPump.x, z - lm.petrolPump.z) < 18) return false;
  if (Math.hypot(x - lm.spawn.x, z - lm.spawn.z) < 16) return false;
  return true;
}

// Curated ~42 varied residential, commercial, rural, hill & beach homes!
export const EXPANSION_BUILDINGS = [
  // --- 1. Vyara City / Market Residential & Commercial (18 buildings) ---
  { kind: 'apt', x: 74, z: 48, rotY: Math.PI * 0.5, w: 9.5, d: 8.5, h: 10.5, floors: 3, wall: '#f8eedc', acc: '#c2410c' },
  { kind: 'apt', x: 74, z: 10, rotY: Math.PI * 0.5, w: 10.2, d: 8.2, h: 11.4, floors: 3, wall: '#e0f2fe', acc: '#0369a1' },
  { kind: 'shop', x: 74, z: -26, rotY: Math.PI * 0.5, w: 8.4, d: 7.2, h: 6.2, wall: '#fef3c7', acc: '#b45309', title: 'VYARA SWEETS', sub: 'PEDHA • FARSAN' },
  { kind: 'apt', x: 64, z: -56, rotY: 0, w: 9.6, d: 8.4, h: 10.0, floors: 3, wall: '#fce7f3', acc: '#be185d' },
  { kind: 'row', x: 42, z: -102, rotY: 0, w: 8.0, d: 7.0, h: 6.6, wall: '#ffedd5', acc: '#ea580c' },
  { kind: 'row', x: 24, z: -102, rotY: 0, w: 8.0, d: 7.0, h: 6.6, wall: '#dcfce7', acc: '#15803d' },
  { kind: 'row', x: 6, z: -102, rotY: 0, w: 8.0, d: 7.0, h: 6.8, wall: '#dbeafe', acc: '#1d4ed8' },
  { kind: 'shop', x: -24, z: -96, rotY: 0, w: 8.8, d: 7.0, h: 5.8, wall: '#fef9c3', acc: '#ca8a04', title: 'PATEL GENERAL', sub: 'GROCERY • DAIRY' },
  { kind: 'apt', x: 64, z: 86, rotY: Math.PI, w: 10.5, d: 8.5, h: 11.2, floors: 3, wall: '#f1f5f9', acc: '#475569' },
  { kind: 'row', x: 54, z: 54, rotY: -Math.PI * 0.5, w: 8.2, d: 7.0, h: 6.8, wall: '#fde68a', acc: '#b45309' },
  { kind: 'apt', x: -56, z: 76, rotY: 0, w: 10.2, d: 8.4, h: 10.4, floors: 3, wall: '#e0e7ff', acc: '#4338ca' },
  { kind: 'row', x: -72, z: 140, rotY: Math.PI, w: 8.4, d: 7.0, h: 6.4, wall: '#ffedd5', acc: '#c2410c' },
  { kind: 'shop', x: -48, z: 138, rotY: Math.PI, w: 8.4, d: 7.2, h: 6.0, wall: '#dcfce7', acc: '#166534', title: 'GOKUL DAIRY', sub: 'MILK • PANEER • GHEE' },
  { kind: 'row', x: 144, z: 146, rotY: Math.PI, w: 8.0, d: 6.8, h: 6.4, wall: '#fae8ff', acc: '#7e22ce' },
  { kind: 'apt', x: 146, z: 90, rotY: 0, w: 9.6, d: 8.0, h: 9.6, floors: 2, wall: '#fef3c7', acc: '#d97706' },
  { kind: 'row', x: 146, z: -26, rotY: -Math.PI * 0.5, w: 8.2, d: 7.2, h: 6.5, wall: '#e0f2fe', acc: '#0284c7' },
  { kind: 'shop', x: 146, z: 6, rotY: -Math.PI * 0.5, w: 8.6, d: 7.0, h: 5.8, wall: '#fee2e2', acc: '#b91c1c', title: 'SHIV HARDWARE', sub: 'TOOLS • PAINTS' },
  { kind: 'apt', x: 20, z: 74, rotY: Math.PI, w: 9.5, d: 8.0, h: 10.2, floors: 3, wall: '#e2e8f0', acc: '#0f766e' },

  // --- 2. Peaceful Gam & Kanpura Village Homes / Barns / Chai Tapris (12 buildings) ---
  { kind: 'kacha', x: 266, z: 184, rotY: -Math.PI * 0.65, w: 7.2, d: 5.4, h: 3.1 },
  { kind: 'kacha', x: 268, z: 214, rotY: -Math.PI * 0.5, w: 6.8, d: 5.2, h: 3.0 },
  { kind: 'barn', x: 218, z: 230, rotY: 0.25, w: 8.0, d: 5.6, h: 3.4 },
  { kind: 'tapri', x: 228, z: 176, rotY: 0.4, w: 4.8, d: 3.4, h: 2.6, title: 'GAM CHAI TAPRI', sub: 'MASALA CHAI' },
  { kind: 'kacha', x: 234, z: 168, rotY: 0, w: 6.6, d: 5.0, h: 2.9 },
  { kind: 'pucca', x: 262, z: 152, rotY: -0.4, w: 7.4, d: 6.0, h: 3.8, wall: '#fef3c7', acc: '#15803d' },
  { kind: 'kacha', x: -132, z: -48, rotY: 0.4, w: 6.8, d: 5.0, h: 3.0 },
  { kind: 'kacha', x: -64, z: -38, rotY: -0.25, w: 6.6, d: 5.2, h: 3.0 },
  { kind: 'barn', x: -58, z: 18, rotY: 1.4, w: 7.6, d: 5.4, h: 3.2 },
  { kind: 'pucca', x: -96, z: -42, rotY: 0.1, w: 7.4, d: 6.0, h: 3.9, wall: '#ffedd5', acc: '#b45309' },
  { kind: 'tapri', x: -126, z: 18, rotY: 1.2, w: 4.6, d: 3.4, h: 2.6, title: 'KANPURA CHAI', sub: 'FRESH TEA' },
  { kind: 'kacha', x: -126, z: -4, rotY: 1.55, w: 6.4, d: 4.8, h: 2.9 },

  // --- 3. Hill Station Cottages & Homestays (6 buildings) ---
  { kind: 'cottage', x: -242, z: 88, rotY: 0.85, w: 6.6, d: 5.2, h: 3.2 },
  { kind: 'cottage', x: -310, z: 80, rotY: -0.5, w: 6.8, d: 5.2, h: 3.3 },
  { kind: 'cottage', x: -270, z: 14, rotY: 1.35, w: 6.2, d: 4.8, h: 3.1 },
  { kind: 'cottage', x: -348, z: -38, rotY: -1.1, w: 6.8, d: 5.0, h: 3.3 },
  { kind: 'cottage', x: -308, z: -94, rotY: 0.9, w: 6.6, d: 5.0, h: 3.2 },
  { kind: 'cottage', x: -282, z: -138, rotY: -0.45, w: 7.0, d: 5.4, h: 3.4 },

  // --- 4. Coastal Beach Homes & Shacks (6 buildings) ---
  { kind: 'beach_home', x: -96, z: -256, rotY: Math.PI, w: 7.6, d: 5.6, h: 3.5, wall: '#e0f2fe', acc: '#0284c7' },
  { kind: 'beach_home', x: -64, z: -256, rotY: Math.PI, w: 7.4, d: 5.6, h: 3.6, wall: '#fef3c7', acc: '#f97316' },
  { kind: 'beach_home', x: 34, z: -256, rotY: Math.PI, w: 7.8, d: 5.6, h: 3.5, wall: '#fce7f3', acc: '#db2777' },
  { kind: 'beach_home', x: 68, z: -256, rotY: Math.PI, w: 7.6, d: 5.6, h: 3.6, wall: '#dcfce7', acc: '#059669' },
  { kind: 'beach_home', x: 104, z: -256, rotY: Math.PI, w: 7.4, d: 5.4, h: 3.4, wall: '#ffedd5', acc: '#ea580c' },
  { kind: 'beach_home', x: -124, z: -256, rotY: Math.PI, w: 7.0, d: 5.4, h: 3.4, wall: '#ede9fe', acc: '#7c3aed' },
];

export function buildCityExpansion(scene, nightMaterials, colliders) {
  const placedBuildings = [];
  const bridgeGuardrails = []; // Legacy point list retained for backwards safety
  const bridgeGuardrailSegments = []; // Continuous thin rotated OBB spans!
  const signals = [];          // Cycling 4-way traffic signals
  let canalTex = null;

  const concMat = new THREE.MeshStandardMaterial({ color: 0xd6d3cd, roughness: 0.86 });
  const darkConc = new THREE.MeshStandardMaterial({ color: 0x6b7280, roughness: 0.9 });
  const yellowMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.55 });
  const blackMat = new THREE.MeshStandardMaterial({ color: 0x1e2024, roughness: 0.85 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.45, metalness: 0.65 });

  // 1. Render ALL connected Town Roads (City Grid, Service Lanes, Village Paved, & Mud Alleys/Galis!)
  const roadMat = new THREE.MeshStandardMaterial({
    map: createTownRoadTexture(false),
    roughness: 0.88,
    metalness: 0.04,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const serviceMat = new THREE.MeshStandardMaterial({
    map: createTownRoadTexture(true),
    roughness: 0.9,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const galiMat = new THREE.MeshStandardMaterial({
    map: createDirtTexture(),
    color: 0xd2b086,
    roughness: 0.98,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });

  SMOOTH_TOWN_ROADS.forEach((tr) => {
    // Skip elevated deck segment on ROB Flyover — rendered smoothly by ROB builder below!
    if (tr.id === 'city_station_blvd') {
      const mesh = new THREE.Mesh(
        buildTownRoadRibbon(tr.points, tr.halfWidth * 2, 0.085, (x, z) => {
          const r = getRobFlyoverElevation(x, z);
          return r !== null ? Math.max(0.42, sampleHeight(x, z, false)) : sampleHeight(x, z, false);
        }),
        roadMat
      );
      mesh.receiveShadow = true;
      scene.add(mesh);
      return;
    }
    const mat = tr.kind === 'gali' ? galiMat : tr.kind === 'service' ? serviceMat : roadMat;
    const mesh = new THREE.Mesh(buildTownRoadRibbon(tr.points, tr.halfWidth * 2, tr.kind === 'gali' ? 0.065 : 0.09), mat);
    mesh.receiveShadow = true;
    scene.add(mesh);
  });

  // Town road speed breakers near stations & village entry
  const sbTex = createSpeedBreakerTexture();
  const sbMat = new THREE.MeshStandardMaterial({ map: sbTex, roughness: 0.72 });
  TOWN_SPEED_BREAKERS.forEach((sb) => {
    const geo = new THREE.PlaneGeometry(sb.width, sb.length, 1, 8).rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const u = pos.getZ(i) / (sb.length * 0.5);
      const hump = Math.cos(u * Math.PI * 0.5);
      pos.setY(i, hump * hump * sb.height + 0.12);
    }
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, sbMat);
    m.position.set(sb.x, sampleHeight(sb.x, sb.z, false), sb.z);
    m.rotation.y = sb.angle;
    scene.add(m);
  });

  // 2. CENTRAL VYARA CITY ROUNDABOUT ("CHOWK") AT (42, 48)
  const cw = CHOWK_ROUNDABOUT;
  const cwY = 0.42;
  const cwGrp = new THREE.Group();
  cwGrp.position.set(cw.x, cwY, cw.z);
  const tarmacRing = new THREE.Mesh(
    new THREE.RingGeometry(cw.islandRadius, cw.outerRadius + 1.2, 36).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0x33373f, roughness: 0.88, polygonOffset: true, polygonOffsetFactor: -1 })
  );
  tarmacRing.position.y = 0.10;
  tarmacRing.receiveShadow = true;
  const island = new THREE.Mesh(
    new THREE.CylinderGeometry(cw.islandRadius, cw.islandRadius + 0.35, 0.58, 32),
    new THREE.MeshStandardMaterial({ color: 0x3f7a2d, roughness: 0.92 })
  );
  island.position.y = 0.29;
  const kerbRing = new THREE.Mesh(new THREE.TorusGeometry(cw.islandRadius, 0.28, 6, 36).rotateX(Math.PI / 2), yellowMat);
  kerbRing.position.y = 0.42;
  // Center monument fountain basin + water + spire!
  const basin = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.6, 0.85, 20), concMat);
  basin.position.y = 0.72;
  const fWater = new THREE.Mesh(
    new THREE.CircleGeometry(2.85, 20).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.1, metalness: 0.5 })
  );
  fWater.position.y = 1.16;
  const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.9, 3.8, 12), new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.5 }));
  spire.position.y = 2.6;
  const globe = new THREE.Mesh(new THREE.SphereGeometry(0.75, 12, 10), yellowMat);
  globe.position.y = 4.95;
  cwGrp.add(tarmacRing, island, kerbRing, basin, fWater, spire, globe);

  // Zebra crossings on all 4 radiating approaches
  const zMat = new THREE.MeshBasicMaterial({ color: 0xf1f5f9, polygonOffset: true, polygonOffsetFactor: -2 });
  [0, Math.PI * 0.5, Math.PI, -Math.PI * 0.5].forEach((ang) => {
    const cg = new THREE.Group();
    cg.rotation.y = ang;
    for (let zx = -3.0; zx <= 3.0; zx += 1.5) {
      const bar = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 3.2).rotateX(-Math.PI / 2), zMat);
      bar.position.set(zx, 0.14, cw.outerRadius + 1.8);
      cg.add(bar);
    }
    cwGrp.add(cg);
  });
  scene.add(cwGrp);
  if (colliders) {
    colliders.push({ type: 'circle', x: cw.x, z: cw.z, r: cw.islandRadius + 0.3 });
  }

  // 3. WORKING 4-WAY TRAFFIC SIGNALS (cycling Green 7s -> Amber 2s -> Red 9s!)
  const makeLampMat = (hex) => new THREE.MeshBasicMaterial({ color: hex });
  TRAFFIC_SIGNALS.forEach((sig) => {
    const sy = sampleHeight(sig.x, sig.z, false);
    const sGrp = new THREE.Group();
    sGrp.position.set(sig.x, sy, sig.z);

    // Painted white stop lines on approaches
    [-7.5, 7.5].forEach((off) => {
      const sl1 = new THREE.Mesh(new THREE.PlaneGeometry(8.2, 0.48).rotateX(-Math.PI / 2), zMat);
      sl1.position.set(0, 0.12, off);
      const sl2 = new THREE.Mesh(new THREE.PlaneGeometry(0.48, 8.2).rotateX(-Math.PI / 2), zMat);
      sl2.position.set(off, 0.12, 0);
      sGrp.add(sl1, sl2);
    });

    const nsMats = [];
    const ewMats = [];
    [
      { px: 6.2, pz: 6.2, ry: 0, list: nsMats },
      { px: -6.2, pz: -6.2, ry: Math.PI, list: nsMats },
      { px: -6.2, pz: 6.2, ry: -Math.PI * 0.5, list: ewMats },
      { px: 6.2, pz: -6.2, ry: Math.PI * 0.5, list: ewMats },
    ].forEach((c) => {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 5.2, 6), steelMat);
      pole.position.set(c.px, 2.6, c.pz);
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.55, 0.42), blackMat);
      head.position.set(c.px, 5.15, c.pz);
      head.rotation.y = c.ry;
      const rMat = makeLampMat(0x3b0a0a);
      const aMat = makeLampMat(0x422006);
      const gMat = makeLampMat(0x052e16);
      const mkBulb = (dy, mat) => {
        const b = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 8), mat);
        b.position.set(c.px, 5.15 + dy, c.pz);
        return b;
      };
      sGrp.add(pole, head, mkBulb(0.45, rMat), mkBulb(0, aMat), mkBulb(-0.45, gMat));
      c.list.push({ r: rMat, a: aMat, g: gMat });
    });

    scene.add(sGrp);
    signals.push({ ...sig, nsMats, ewMats, nsState: 'green', ewState: 'red' });
  });

  // 4. CITY FLYOVER / ROAD OVERBRIDGE ("ROB PUL") OVER RAILWAY AT (111.4, 118)!
  const f = ROB_FLYOVER;
  const fSteps = 28;
  const fPts = [];
  for (let i = 0; i <= fSteps; i++) {
    const x = f.xStart + (f.xEnd - f.xStart) * (i / fSteps);
    fPts.push({ x, z: f.z });
  }
  const fDeckGeo = buildTownRoadRibbon(fPts, f.halfWidth * 2, 0.04, (x, z) => getRobFlyoverElevation(x, z) ?? 0.42);
  const fDeckMesh = new THREE.Mesh(fDeckGeo, roadMat);
  fDeckMesh.receiveShadow = true;
  scene.add(fDeckMesh);

  // Underside concrete soffit & retaining ramp walls + side crash barriers (solid colliders!)
  const fSoffitGeo = buildTownRoadRibbon(fPts, f.halfWidth * 2 - 0.3, -0.78, (x, z) => getRobFlyoverElevation(x, z) ?? 0.42);
  scene.add(new THREE.Mesh(fSoffitGeo, concMat));

  [-f.halfWidth - 0.3, f.halfWidth + 0.3].forEach((sideZ) => {
    const wallPts = fPts.map((p) => ({ x: p.x, z: p.z + sideZ }));
    // Concrete parapet walls along full elevated deck
    for (let i = 0; i < wallPts.length - 1; i++) {
      const a = wallPts[i];
      const b = wallPts[i + 1];
      const mx = (a.x + b.x) * 0.5;
      const my = getRobFlyoverElevation(mx, f.z) ?? 0.42;
      const segLen = Math.hypot(b.x - a.x, b.z - a.z);
      const yA = getRobFlyoverElevation(a.x, f.z) ?? 0.42;
      const yB = getRobFlyoverElevation(b.x, f.z) ?? 0.42;
      const slope = Math.atan2(yB - yA, segLen);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(segLen + 0.12, 1.08, 0.46), concMat);
      bar.position.set(mx, my + 0.48, f.z + sideZ);
      bar.rotation.z = slope;
      scene.add(bar);
      // Black/yellow reflectors along flyover parapet
      if (i % 3 === 0) {
        const refl = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.25, 0.52), i % 6 === 0 ? yellowMat : blackMat);
        refl.position.set(mx, my + 0.92, f.z + sideZ);
        scene.add(refl);
      }
      // Continuous thin rotated OBB guardrail segment (only catches entities ON the flyover deck!)
      const minWallY = Math.min(yA, yB) - 0.15;
      const maxWallY = Math.max(yA, yB) + 1.55;
      bridgeGuardrailSegments.push({ ax: a.x, az: f.z + sideZ, bx: b.x, bz: f.z + sideZ, halfThick: 0.28, minY: minWallY, maxY: maxWallY, label: 'rob_pul_rail' });
      bridgeGuardrails.push({ x: mx, z: f.z + sideZ, minY: my - 1.2, r: 0.72 });
    }
  });

  // Heavy concrete piers supporting ROB Flyover (strictly OFF railway track at x=111.4 & OHE!)
  [74, 94, 128, 148].forEach((px) => {
    const topY = getRobFlyoverElevation(px, f.z) ?? 7.0;
    const h = Math.max(2.0, topY - 0.8);
    [-2.8, 2.8].forEach((pz) => {
      const pier = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.82, h, 8), concMat);
      pier.position.set(px, h * 0.5, f.z + pz);
      scene.add(pier);
      if (colliders) colliders.push({ type: 'circle', x: px, z: f.z + pz, r: 0.82, minY: -2, maxY: topY - 0.5, category: 'pillar', label: 'allow_rob_pier' });
    });
  });

  // Overhead Indian Highway Direction Signboards at both Flyover entries!
  const makeFlyoverSign = (sx, ry, lines) => {
    const sg = new THREE.Group();
    sg.position.set(sx, 0.42, f.z);
    sg.rotation.y = ry;
    [-f.halfWidth - 0.5, f.halfWidth + 0.5].forEach((pz) => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 6.2, 6), steelMat);
      post.position.set(0, 3.1, pz);
      sg.add(post);
    });
    const tex = createHighwaySignTexture(lines, 'ROB PUL');
    const sMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.4, emissive: 0x064e3b, emissiveMap: tex, emissiveIntensity: 0.14 });
    nightMaterials.push({ mat: sMat, day: 0.1, night: 0.7 });
    const board = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.3, 8.8), sMat);
    board.position.set(0, 5.7, 0);
    sg.add(board);
    scene.add(sg);
  };
  makeFlyoverSign(f.xStart - 2, 0, [{ name: '↑ VYARA CITY', dist: 'FLYOVER' }, { name: '↙ VILLAGE / MKT', dist: 'SERVICE RD' }]);
  makeFlyoverSign(f.xEnd + 2, Math.PI, [{ name: '↑ CITY / BUS STN', dist: 'FLYOVER' }, { name: '↘ NH-53 / GAM', dist: 'SERVICE RD' }]);

  // 5. VILLAGE–CITY RIVER BRIDGE ("NADI PUL") AT (198, 168)
  const np = NADI_PUL_GAM;
  const npGrp = new THREE.Group();
  npGrp.position.set(np.x, 0, np.z);
  npGrp.rotation.y = np.yaw;
  const npDeck = new THREE.Mesh(new THREE.BoxGeometry(np.halfWidth * 2 + 0.8, 0.72, np.length), darkConc);
  npDeck.position.y = np.deckY - 0.34;
  npDeck.receiveShadow = true;
  npGrp.add(npDeck);
  [-np.halfWidth - 0.25, np.halfWidth + 0.25].forEach((rx) => {
    // Footpath + raised concrete parapet + black/white kerbs + bridge street lamps!
    const path = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.24, np.length), concMat);
    path.position.set(rx + Math.sign(rx) * 0.4, np.deckY + 0.12, 0);
    const wall = new THREE.Mesh(new THREE.BoxGeometry(0.38, 1.05, np.length), concMat);
    wall.position.set(rx + Math.sign(rx) * 0.82, np.deckY + 0.54, 0);
    npGrp.add(path, wall);
    [-12, 0, 12].forEach((lz) => {
      const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 4.2, 6), steelMat);
      lamp.position.set(rx + Math.sign(rx) * 0.82, np.deckY + 2.6, lz);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.18, 6, 6), yellowMat);
      bulb.position.set(rx + Math.sign(rx) * 0.65, np.deckY + 4.7, lz);
      npGrp.add(lamp, bulb);
    });
    const wxA = np.x + (rx + Math.sign(rx) * 0.82) * Math.cos(np.yaw) - (np.length * 0.5) * Math.sin(np.yaw);
    const wzA = np.z - (rx + Math.sign(rx) * 0.82) * Math.sin(np.yaw) - (np.length * 0.5) * Math.cos(np.yaw);
    const wxB = np.x + (rx + Math.sign(rx) * 0.82) * Math.cos(np.yaw) + (np.length * 0.5) * Math.sin(np.yaw);
    const wzB = np.z - (rx + Math.sign(rx) * 0.82) * Math.sin(np.yaw) + (np.length * 0.5) * Math.cos(np.yaw);
    bridgeGuardrailSegments.push({ ax: wxA, az: wzA, bx: wxB, bz: wzB, halfThick: 0.28, minY: np.deckY - 0.6, maxY: np.deckY + 1.8, label: 'nadi_pul_gam_rail' });
    for (let az = -14; az <= 14; az += 4) {
      const wx = np.x + (rx + Math.sign(rx) * 0.5) * Math.cos(np.yaw) + az * Math.sin(np.yaw);
      const wz = np.z - (rx + Math.sign(rx) * 0.5) * Math.sin(np.yaw) + az * Math.cos(np.yaw);
      bridgeGuardrails.push({ x: wx, z: wz, minY: np.deckY - 1.0, r: 0.65 });
    }
  });
  [-3.8, 3.8].forEach((px) => {
    [-10, 0, 10].forEach((pz) => {
      const pier = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.68, 4.4, 8), concMat);
      pier.position.set(px, np.deckY - 2.35, pz);
      npGrp.add(pier);
    });
  });
  scene.add(npGrp);

  // 6. RUSTIC VILLAGE IRRIGATION CANAL + "CHHOTU PUL" CULVERT BRIDGE (260, 188)
  canalTex = createCanalWaterTexture();
  const canalMat = new THREE.MeshStandardMaterial({ map: canalTex, roughness: 0.18, metalness: 0.4, transparent: true, opacity: 0.86 });
  scene.add(new THREE.Mesh(buildTownRoadRibbon(SMOOTH_GAM_CANAL, 6.2, 0.0, () => -0.32), canalMat));

  const cp = CHHOTU_PUL;
  const cpGrp = new THREE.Group();
  cpGrp.position.set(cp.x, 0, cp.z);
  cpGrp.rotation.y = cp.yaw;
  const cpDeck = new THREE.Mesh(new THREE.BoxGeometry(cp.halfWidth * 2 + 0.6, 0.45, cp.length), concMat);
  cpDeck.position.y = cp.deckY - 0.2;
  cpGrp.add(cpDeck);
  [-cp.halfWidth - 0.2, cp.halfWidth + 0.2].forEach((rx) => {
    const stoneRail = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.68, cp.length), new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.94 }));
    stoneRail.position.set(rx, cp.deckY + 0.34, 0);
    cpGrp.add(stoneRail);
    const cxA = cp.x + rx * Math.cos(cp.yaw) - (cp.length * 0.5) * Math.sin(cp.yaw);
    const czA = cp.z - rx * Math.sin(cp.yaw) - (cp.length * 0.5) * Math.cos(cp.yaw);
    const cxB = cp.x + rx * Math.cos(cp.yaw) + (cp.length * 0.5) * Math.sin(cp.yaw);
    const czB = cp.z - rx * Math.sin(cp.yaw) + (cp.length * 0.5) * Math.cos(cp.yaw);
    bridgeGuardrailSegments.push({ ax: cxA, az: czA, bx: cxB, bz: czB, halfThick: 0.24, minY: cp.deckY - 0.4, maxY: cp.deckY + 1.2, label: 'chhotu_pul_rail' });
  });
  scene.add(cpGrp);

  // 7. Existing Concrete Road Bridge #2 over Nadi River at (24, 176)
  const br2 = ROAD_BRIDGE_2;
  const br2Grp = new THREE.Group();
  const br2DeckY = sampleHeight(br2.x, br2.z, false);
  const br2Yaw = Math.atan2(12 - 24, 210 - 176);
  br2Grp.position.set(br2.x, 0, br2.z);
  const br2Slab = new THREE.Mesh(new THREE.BoxGeometry(br2.width + 1.4, 0.75, br2.halfSpan * 1.9), darkConc);
  br2Slab.position.set(0, br2DeckY - 0.35, 0);
  br2Slab.receiveShadow = true;
  br2Grp.add(br2Slab);
  [-5.2, 5.2].forEach((rz) => {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.48, 1.05, br2.halfSpan * 1.85), concMat);
    rail.position.set(rz, br2DeckY + 0.5, 0);
    br2Grp.add(rail);
    const hLen = br2.halfSpan * 0.925;
    const bxA = br2.x + rz * Math.cos(br2Yaw) - hLen * Math.sin(br2Yaw);
    const bzA = br2.z - rz * Math.sin(br2Yaw) - hLen * Math.cos(br2Yaw);
    const bxB = br2.x + rz * Math.cos(br2Yaw) + hLen * Math.sin(br2Yaw);
    const bzB = br2.z - rz * Math.sin(br2Yaw) + hLen * Math.cos(br2Yaw);
    bridgeGuardrailSegments.push({ ax: bxA, az: bzA, bx: bxB, bz: bzB, halfThick: 0.3, minY: br2DeckY - 0.6, maxY: br2DeckY + 1.8, label: 'south_pul_rail' });
  });
  [-4.2, 4.2].forEach((px) => {
    [-8, 0, 8].forEach((pz) => {
      const pier = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.65, 3.6, 8), concMat);
      pier.position.set(px, br2DeckY - 2.1, pz);
      br2Grp.add(pier);
    });
  });
  br2Grp.rotation.y = br2Yaw;
  scene.add(br2Grp);

  // 8. Instanced Streetlights along key town road junctions
  const lampPositions = [];
  SMOOTH_TOWN_ROADS.forEach((tr) => {
    if (tr.kind === 'gali' || tr.id === 'city_station_blvd') return;
    for (let i = 3; i < tr.points.length - 3; i += 6) {
      const p = tr.points[i];
      const next = tr.points[Math.min(tr.points.length - 1, i + 1)];
      const tx = next.x - p.x;
      const tz = next.z - p.z;
      const len = Math.hypot(tx, tz) || 1;
      const rx = -tz / len;
      const rz = tx / len;
      const lx = p.x + rx * (tr.halfWidth + 1.35);
      const lz = p.z + rz * (tr.halfWidth + 1.35);
      if (getHighwayInfo(lx, lz).dist < 11.2 || getRailDist(lx, lz) < 4.5) continue;
      if (Math.hypot(lx - cw.x, lz - cw.z) < cw.outerRadius + 2) continue;
      lampPositions.push({ x: lx, y: sampleHeight(lx, lz, false), z: lz, rotY: Math.atan2(tx, tz) });
    }
  });
  if (lampPositions.length > 0) {
    const poleGeo = new THREE.CylinderGeometry(0.1, 0.14, 6.2, 6);
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.55, metalness: 0.6 });
    const bulbGeo = new THREE.BoxGeometry(0.55, 0.14, 0.28);
    const bulbMat = new THREE.MeshStandardMaterial({ color: 0xe5e7eb, emissive: 0xffc66b, emissiveIntensity: 0 });
    nightMaterials.push({ mat: bulbMat, day: 0, night: 2.0 });
    const poles = new THREE.InstancedMesh(poleGeo, poleMat, lampPositions.length);
    const bulbs = new THREE.InstancedMesh(bulbGeo, bulbMat, lampPositions.length);
    const dummy = new THREE.Object3D();
    lampPositions.forEach((lp, i) => {
      dummy.position.set(lp.x, lp.y + 3.1, lp.z);
      dummy.rotation.set(0, lp.rotY, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      poles.setMatrixAt(i, dummy.matrix);
      dummy.position.set(lp.x - Math.cos(lp.rotY) * 0.45, lp.y + 6.1, lp.z + Math.sin(lp.rotY) * 0.45);
      dummy.updateMatrix();
      bulbs.setMatrixAt(i, dummy.matrix);
    });
    scene.add(poles, bulbs);
  }

  // 9. Shared lightweight materials for ~42 buildings + Instanced rooftop water tanks!
  const roofGrey = new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.9 });
  const tileRed = new THREE.MeshStandardMaterial({ color: 0xa24428, roughness: 0.86 });
  const mudWall = new THREE.MeshStandardMaterial({ color: 0xe2c79d, roughness: 0.94 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.9 });
  const barnWall = new THREE.MeshStandardMaterial({ color: 0xb97a4b, roughness: 0.92 });
  const cottageWall = new THREE.MeshStandardMaterial({ color: 0xf4eee1, roughness: 0.88 });
  const hillRoof = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.65 });
  const wallCompound = new THREE.MeshStandardMaterial({ color: 0xd6d3cd, roughness: 0.92 });
  const tankPositions = [];
  const facadeCache = new Map();
  const getFacadeMat = (wall, acc, floors) => {
    const key = `${wall}_${acc}_${floors}`;
    if (!facadeCache.has(key)) {
      const tex = createBuildingFacadeTexture(wall, acc, floors);
      facadeCache.set(key, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8 }));
    }
    return facadeCache.get(key);
  };

  EXPANSION_BUILDINGS.forEach((b) => {
    const checkR = b.kind === 'cottage' || b.kind === 'beach_home' ? 2.5 : Math.max(b.w, b.d) * 0.45;
    if (b.kind !== 'cottage' && b.kind !== 'beach_home' && !isPlacementSafe(b.x, b.z, checkR)) {
      if (getHighwayInfo(b.x, b.z).dist < 10.5 || getRailDist(b.x, b.z) < 4.5 || getTownRoadDist(b.x, b.z).dist < 4.8) return;
      if (Math.hypot(b.x - CHOWK_ROUNDABOUT.x, b.z - CHOWK_ROUNDABOUT.z) < CHOWK_ROUNDABOUT.outerRadius + 5) return;
    }

    const gy = sampleHeight(b.x, b.z, false);
    const g = new THREE.Group();
    g.position.set(b.x, gy, b.z);
    g.rotation.y = b.rotY || 0;

    if (b.kind === 'apt' || b.kind === 'row') {
      const fMat = getFacadeMat(b.wall, b.acc, b.floors || 2);
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(b.w, b.h, b.d),
        [fMat, fMat, roofGrey, roofGrey, fMat, fMat]
      );
      body.position.y = b.h * 0.5;
      body.castShadow = b.kind === 'apt';
      body.receiveShadow = true;
      g.add(body);
      const balc = new THREE.Mesh(new THREE.BoxGeometry(b.w * 0.72, 0.35, 1.05), wallCompound);
      balc.position.set(0, Math.min(b.h - 2.6, 3.6), b.d * 0.5 + 0.45);
      g.add(balc);
      if (b.kind === 'row') {
        const cwWall = new THREE.Mesh(new THREE.BoxGeometry(b.w + 1.2, 1.05, 0.28), wallCompound);
        cwWall.position.set(0, 0.52, b.d * 0.5 + 1.5);
        g.add(cwWall);
      }
      tankPositions.push({ x: b.x - 1.4, y: gy + b.h + 0.72, z: b.z - 1.1 });
    } else if (b.kind === 'shop' || b.kind === 'tapri') {
      const fMat = b.kind === 'tapri'
        ? mudWall
        : new THREE.MeshStandardMaterial({ color: b.wall, roughness: 0.85 });
      const body = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, b.d), fMat);
      body.position.y = b.h * 0.5;
      g.add(body);
      const awning = new THREE.Mesh(
        new THREE.BoxGeometry(b.w + 0.5, 0.16, 1.8),
        new THREE.MeshStandardMaterial({ map: createAwningStripeTexture(b.acc || '#dc2626', '#fef9c3'), roughness: 0.82 })
      );
      awning.position.set(0, Math.min(b.h - 1.0, 2.75), b.d * 0.5 + 0.7);
      awning.rotation.x = 0.22;
      g.add(awning);
      if (b.title) {
        const sTex = createShopSignTexture(b.title, b.sub || '', b.acc || '#1e3a8a', '#facc15');
        const sMat = new THREE.MeshStandardMaterial({ map: sTex, roughness: 0.4, emissive: b.acc || '#1e3a8a', emissiveMap: sTex, emissiveIntensity: 0.16 });
        nightMaterials.push({ mat: sMat, day: 0.12, night: 0.85 });
        const sign = new THREE.Mesh(new THREE.BoxGeometry(Math.min(b.w, 6.2), 1.25, 0.16), sMat);
        sign.position.set(0, b.h - 0.85, b.d * 0.5 + 0.18);
        g.add(sign);
      }
      if (b.kind === 'shop') tankPositions.push({ x: b.x, y: gy + b.h + 0.72, z: b.z });
    } else if (b.kind === 'kacha' || b.kind === 'barn' || b.kind === 'cottage') {
      const wMat = b.kind === 'barn' ? barnWall : b.kind === 'cottage' ? cottageWall : mudWall;
      const rMat = b.kind === 'cottage' ? hillRoof : tileRed;
      const body = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, b.d), wMat);
      body.position.y = b.h * 0.5;
      g.add(body);
      const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(b.w, b.d) * 0.78, 2.0, 4), rMat);
      roof.rotation.y = Math.PI * 0.25;
      roof.position.y = b.h + 0.95;
      const door = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.9, 0.12), woodMat);
      door.position.set(0, 0.95, b.d * 0.5 + 0.04);
      g.add(roof, door);
      if (b.kind === 'barn') {
        const hay = new THREE.Mesh(new THREE.ConeGeometry(1.3, 1.7, 8), new THREE.MeshStandardMaterial({ color: 0xd4a34f, roughness: 0.96 }));
        hay.position.set(b.w * 0.5 + 1.8, 0.85, 0.4);
        g.add(hay);
      }
    } else if (b.kind === 'pucca' || b.kind === 'beach_home') {
      const fMat = getFacadeMat(b.wall || '#fef3c7', b.acc || '#0284c7', 1);
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(b.w, b.h, b.d),
        [fMat, fMat, roofGrey, roofGrey, fMat, fMat]
      );
      body.position.y = b.h * 0.5;
      g.add(body);
      const roofAccent = new THREE.Mesh(
        new THREE.BoxGeometry(b.w + 0.6, 0.35, b.d + 0.8),
        new THREE.MeshStandardMaterial({ color: b.acc || '#0284c7', roughness: 0.55 })
      );
      roofAccent.position.y = b.h + 0.16;
      const porch = new THREE.Mesh(new THREE.BoxGeometry(b.w + 0.4, 0.26, 1.8), wallCompound);
      porch.position.set(0, 0.13, b.d * 0.5 + 0.7);
      g.add(roofAccent, porch);
      tankPositions.push({ x: b.x - 1.2, y: gy + b.h + 0.9, z: b.z });
    }

    scene.add(g);
    if (colliders) {
      colliders.push({
        type: 'obb',
        x: b.x,
        z: b.z,
        hw: b.w * 0.5,
        hl: b.d * 0.5,
        rotY: b.rotY || 0,
        minY: gy - 0.5,
        maxY: gy + (b.h || 4) + 1.5,
        category: 'building',
        label: b.title || b.kind,
      });
    }
    placedBuildings.push(b);
  });

  if (tankPositions.length > 0) {
    const tGeo = new THREE.CylinderGeometry(0.75, 0.75, 1.4, 8);
    const tMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.65 });
    const tanks = new THREE.InstancedMesh(tGeo, tMat, tankPositions.length);
    const dummy = new THREE.Object3D();
    tankPositions.forEach((tp, i) => {
      dummy.position.set(tp.x, tp.y, tp.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      tanks.setMatrixAt(i, dummy.matrix);
    });
    scene.add(tanks);
  }

  let sigTime = 0;
  const update = (dt) => {
    sigTime += dt;
    if (canalTex) {
      canalTex.offset.y -= dt * 0.28;
    }
    for (let i = 0; i < signals.length; i++) {
      const s = signals[i];
      const phase = ((sigTime + s.offsetSec) % s.cycleSec + s.cycleSec) % s.cycleSec;
      // 0..7s: NS green / EW red | 7..9s: NS amber / EW red | 9..16s: NS red / EW green | 16..18s: NS red / EW amber
      const ns = phase < 7 ? 'green' : phase < 9 ? 'amber' : 'red';
      const ew = phase >= 9 && phase < 16 ? 'green' : phase >= 16 ? 'amber' : 'red';
      s.nsState = ns;
      s.ewState = ew;
      const paint = (list, state) => {
        for (let k = 0; k < list.length; k++) {
          const lm = list[k];
          lm.r.color.setHex(state === 'red' ? 0xef4444 : 0x3b0a0a);
          lm.a.color.setHex(state === 'amber' ? 0xfacc15 : 0x422006);
          lm.g.color.setHex(state === 'green' ? 0x22c55e : 0x052e16);
        }
      };
      paint(s.nsMats, ns);
      paint(s.ewMats, ew);
    }
  };

  return {
    buildings: placedBuildings,
    count: placedBuildings.length,
    bridgeGuardrails,
    bridgeGuardrailSegments,
    signals,
    update,
  };
}

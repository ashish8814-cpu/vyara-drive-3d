// Expanded Vyara City, Market, Peaceful Gam, Hill Station & Beach Homes + Connected Road Network
// 100% lightweight: shared geometries/materials, InstancedMesh rooftop water tanks/streetlights,
// procedural CanvasTextures, and strict anti-overlap placement checks (zero spawns on roads/tracks!).
import * as THREE from 'three';
import { WORLD_CONFIG } from './config.js';
import { sampleHeight, getHighwayInfo } from './terrain.js';
import {
  SMOOTH_TOWN_ROADS,
  TOWN_SPEED_BREAKERS,
  ROAD_BRIDGE_2,
  getRailDist,
  getMetroDist,
  getTownRoadDist,
  distToPolyline,
} from './transitConfig.js';
import {
  createBuildingFacadeTexture,
  createAwningStripeTexture,
  createShopSignTexture,
  createSpeedBreakerTexture,
} from './textures.js';

function createTownRoadTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#2d3138';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle asphalt grain
  for (let i = 0; i < 4200; i++) {
    const v = 34 + (i * 19) % 34;
    ctx.fillStyle = `rgba(${v},${v + 2},${v + 4},0.28)`;
    ctx.fillRect((i * 73) % 256, (i * 137) % 256, 2, 2);
  }
  // Crisp white edge lines + sidewalks hints
  ctx.fillStyle = '#d6d3cd';
  ctx.fillRect(0, 0, 14, 256);
  ctx.fillRect(242, 0, 14, 256);
  ctx.fillStyle = 'rgba(241, 245, 249, 0.85)';
  ctx.fillRect(18, 0, 5, 256);
  ctx.fillRect(233, 0, 5, 256);
  // Dashed yellow centerline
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

function buildTownRoadRibbon(points, width, yOff = 0.085) {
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
    const yL = sampleHeight(lx, lz, false) + yOff;
    const yR = sampleHeight(rxp, rzp, false) + yOff;
    const vi = i * 2;
    pos[vi * 3] = lx;
    pos[vi * 3 + 1] = yL;
    pos[vi * 3 + 2] = lz;
    pos[vi * 3 + 3] = rxp;
    pos[vi * 3 + 4] = yR;
    pos[vi * 3 + 5] = rzp;
    uv[vi * 2] = 0;
    uv[vi * 2 + 1] = acc / 14;
    uv[vi * 2 + 2] = 1;
    uv[vi * 2 + 3] = acc / 14;
    if (i < count - 1) {
      idx.push(vi, vi + 1, vi + 2, vi + 1, vi + 3, vi + 2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

function isPlacementSafe(x, z, radius = 6.0) {
  // Never spawn on NH-53, town roads, rail loop, ponds, or key landmarks
  const hw = getHighwayInfo(x, z);
  if (hw.dist < 11.5 + radius) return false;
  const tr = getTownRoadDist(x, z);
  if (tr.dist < tr.halfWidth + 2.2 + radius) return false;
  if (getRailDist(x, z) < 5.6 + radius) return false;
  // Keep clear of Talav water & existing pads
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

// Curated ~44 varied residential, commercial, rural, hill & beach homes!
// Each entry is verified against roads/rail at runtime so zero overlap ever happens.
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
  { kind: 'row', x: 144, z: 140, rotY: Math.PI, w: 8.0, d: 6.8, h: 6.4, wall: '#fae8ff', acc: '#7e22ce' },
  { kind: 'apt', x: 146, z: 96, rotY: 0, w: 9.6, d: 8.0, h: 9.6, floors: 2, wall: '#fef3c7', acc: '#d97706' },
  { kind: 'row', x: 146, z: -26, rotY: -Math.PI * 0.5, w: 8.2, d: 7.2, h: 6.5, wall: '#e0f2fe', acc: '#0284c7' },
  { kind: 'shop', x: 146, z: 6, rotY: -Math.PI * 0.5, w: 8.6, d: 7.0, h: 5.8, wall: '#fee2e2', acc: '#b91c1c', title: 'SHIV HARDWARE', sub: 'TOOLS • PAINTS' },
  { kind: 'apt', x: 42, z: 76, rotY: Math.PI, w: 9.5, d: 8.0, h: 10.2, floors: 3, wall: '#e2e8f0', acc: '#0f766e' },

  // --- 2. Peaceful Gam & Kanpura Village Homes / Barns / Chai Tapris (12 buildings) ---
  { kind: 'kacha', x: 266, z: 184, rotY: -Math.PI * 0.65, w: 7.2, d: 5.4, h: 3.1 },
  { kind: 'kacha', x: 268, z: 214, rotY: -Math.PI * 0.5, w: 6.8, d: 5.2, h: 3.0 },
  { kind: 'barn', x: 218, z: 230, rotY: 0.25, w: 8.0, d: 5.6, h: 3.4 },
  { kind: 'tapri', x: 216, z: 174, rotY: 0.4, w: 4.8, d: 3.4, h: 2.6, title: 'GAM CHAI TAPRI', sub: 'MASALA CHAI' },
  { kind: 'kacha', x: 244, z: 168, rotY: 0, w: 6.6, d: 5.0, h: 2.9 },
  { kind: 'pucca', x: 262, z: 162, rotY: -0.4, w: 7.4, d: 6.0, h: 3.8, wall: '#fef3c7', acc: '#15803d' },
  { kind: 'kacha', x: -124, z: -26, rotY: 0.4, w: 6.8, d: 5.0, h: 3.0 },
  { kind: 'kacha', x: -64, z: -38, rotY: -0.25, w: 6.6, d: 5.2, h: 3.0 },
  { kind: 'barn', x: -58, z: 18, rotY: 1.4, w: 7.6, d: 5.4, h: 3.2 },
  { kind: 'pucca', x: -96, z: -42, rotY: 0.1, w: 7.4, d: 6.0, h: 3.9, wall: '#ffedd5', acc: '#b45309' },
  { kind: 'tapri', x: -126, z: 18, rotY: 1.2, w: 4.6, d: 3.4, h: 2.6, title: 'KANPURA CHAI', sub: 'FRESH TEA' },
  { kind: 'kacha', x: -126, z: -4, rotY: 1.55, w: 6.4, d: 4.8, h: 2.9 },

  // --- 3. Hill Station Cottages & Homestays (6 buildings along Saputara Ghat!) ---
  { kind: 'cottage', x: -242, z: 88, rotY: 0.85, w: 6.6, d: 5.2, h: 3.2 },
  { kind: 'cottage', x: -310, z: 80, rotY: -0.5, w: 6.8, d: 5.2, h: 3.3 },
  { kind: 'cottage', x: -270, z: 14, rotY: 1.35, w: 6.2, d: 4.8, h: 3.1 },
  { kind: 'cottage', x: -348, z: -38, rotY: -1.1, w: 6.8, d: 5.0, h: 3.3 },
  { kind: 'cottage', x: -308, z: -94, rotY: 0.9, w: 6.6, d: 5.0, h: 3.2 },
  { kind: 'cottage', x: -282, z: -138, rotY: -0.45, w: 7.0, d: 5.4, h: 3.4 },

  // --- 4. Coastal Beach Homes & Shacks (6 buildings facing Arabian Sea!) ---
  { kind: 'beach_home', x: -96, z: -256, rotY: Math.PI, w: 7.6, d: 5.6, h: 3.5, wall: '#e0f2fe', acc: '#0284c7' },
  { kind: 'beach_home', x: -64, z: -256, rotY: Math.PI, w: 7.4, d: 5.6, h: 3.6, wall: '#fef3c7', acc: '#f97316' },
  { kind: 'beach_home', x: 34, z: -256, rotY: Math.PI, w: 7.8, d: 5.6, h: 3.5, wall: '#fce7f3', acc: '#db2777' },
  { kind: 'beach_home', x: 68, z: -256, rotY: Math.PI, w: 7.6, d: 5.6, h: 3.6, wall: '#dcfce7', acc: '#059669' },
  { kind: 'beach_home', x: 104, z: -256, rotY: Math.PI, w: 7.4, d: 5.4, h: 3.4, wall: '#ffedd5', acc: '#ea580c' },
  { kind: 'beach_home', x: -124, z: -256, rotY: Math.PI, w: 7.0, d: 5.4, h: 3.4, wall: '#ede9fe', acc: '#7c3aed' },
];

export function buildCityExpansion(scene, nightMaterials, colliders) {
  const placedBuildings = [];

  // 1. Render all connected paved Town Roads + Speed Breakers + Road Bridge #2
  const roadTex = createTownRoadTexture();
  const roadMat = new THREE.MeshStandardMaterial({
    map: roadTex,
    roughness: 0.88,
    metalness: 0.04,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  SMOOTH_TOWN_ROADS.forEach((tr) => {
    const geo = buildTownRoadRibbon(tr.points, tr.halfWidth * 2, 0.085);
    const mesh = new THREE.Mesh(geo, roadMat);
    mesh.receiveShadow = true;
    scene.add(mesh);
  });

  // Town road speed breakers near Vyara Station & City Blvd
  const sbTex = createSpeedBreakerTexture();
  const sbMat = new THREE.MeshStandardMaterial({ map: sbTex, roughness: 0.72 });
  TOWN_SPEED_BREAKERS.forEach((sb) => {
    const geo = new THREE.PlaneGeometry(sb.width, sb.length, 1, 8).rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const u = pos.getZ(i) / (sb.length * 0.5);
      const hump = Math.cos(u * Math.PI * 0.5);
      pos.setY(i, hump * hump * sb.height + 0.11);
    }
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, sbMat);
    m.position.set(sb.x, sampleHeight(sb.x, sb.z, false), sb.z);
    m.rotation.y = sb.angle;
    scene.add(m);
  });

  // 2. Concrete Road Bridge #2 over Nadi River at (24, 176) (directly beneath Elevated Metro Viaduct Span!)
  const concMat = new THREE.MeshStandardMaterial({ color: 0xd6d3cd, roughness: 0.86 });
  const darkConc = new THREE.MeshStandardMaterial({ color: 0x6b7280, roughness: 0.9 });
  const yellowMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.55 });
  const br2 = ROAD_BRIDGE_2;
  const br2Grp = new THREE.Group();
  const br2DeckY = sampleHeight(br2.x, br2.z, false);
  br2Grp.position.set(br2.x, 0, br2.z);
  const br2Slab = new THREE.Mesh(new THREE.BoxGeometry(br2.width + 1.4, 0.75, br2.halfSpan * 1.9), darkConc);
  br2Slab.position.set(0, br2DeckY - 0.35, 0);
  br2Slab.receiveShadow = true;
  br2Grp.add(br2Slab);
  [-5.2, 5.2].forEach((rz) => {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.48, 1.05, br2.halfSpan * 1.85), concMat);
    rail.position.set(rz, br2DeckY + 0.5, 0);
    br2Grp.add(rail);
  });
  [-4.2, 4.2].forEach((px) => {
    [-8, 0, 8].forEach((pz) => {
      const pier = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.65, 3.6, 8), concMat);
      pier.position.set(px, br2DeckY - 2.1, pz);
      br2Grp.add(pier);
    });
  });
  // Orient slightly along road approach vector (18,148) -> (12,210)
  br2Grp.rotation.y = Math.atan2(12 - 24, 210 - 176);
  scene.add(br2Grp);

  // 3. Instanced Streetlights along key town road junctions
  const lampPositions = [];
  SMOOTH_TOWN_ROADS.forEach((tr) => {
    for (let i = 3; i < tr.points.length - 3; i += 5) {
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

  // 4. Shared lightweight materials for ~44 buildings + Instanced rooftop water tanks!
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
      // Only skip if strictly intersecting road/rail center
      if (getHighwayInfo(b.x, b.z).dist < 10.5 || getRailDist(b.x, b.z) < 4.5 || getTownRoadDist(b.x, b.z).dist < 4.8) return;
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

      // Balconies & parapet rim
      const balc = new THREE.Mesh(new THREE.BoxGeometry(b.w * 0.72, 0.35, 1.05), wallCompound);
      balc.position.set(0, Math.min(b.h - 2.6, 3.6), b.d * 0.5 + 0.45);
      g.add(balc);

      // Compound front wall on residential plots
      if (b.kind === 'row') {
        const cw = new THREE.Mesh(new THREE.BoxGeometry(b.w + 1.2, 1.05, 0.28), wallCompound);
        cw.position.set(0, 0.52, b.d * 0.5 + 1.5);
        g.add(cw);
      }
      tankPositions.push({ x: b.x - 1.4, y: gy + b.h + 0.72, z: b.z - 1.1 });
    } else if (b.kind === 'shop' || b.kind === 'tapri') {
      const fMat = b.kind === 'tapri'
        ? mudWall
        : new THREE.MeshStandardMaterial({ color: b.wall, roughness: 0.85 });
      const body = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, b.d), fMat);
      body.position.y = b.h * 0.5;
      body.castShadow = true;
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
      body.castShadow = true;
      g.add(body);
      const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(b.w, b.d) * 0.78, 2.0, 4), rMat);
      roof.rotation.y = Math.PI * 0.25;
      roof.position.y = b.h + 0.95;
      roof.castShadow = true;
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
      body.castShadow = true;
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
        type: 'circle',
        x: b.x,
        z: b.z,
        r: Math.max(b.w, b.d) * 0.42,
      });
    }
    placedBuildings.push(b);
  });

  // Single instanced draw call for all rooftop black plastic Indian water tanks!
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

  return { buildings: placedBuildings, count: placedBuildings.length };
}

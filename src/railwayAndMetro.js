// Ground Indian Railways Loop (4 Stations, 2 Animated Phataks, Steel Truss River Bridge, Running Express Train)
// + Elevated Metro Rail Viaduct Loop (3 Elevated Glass-Canopy Stations, Running 4-Car Articulated Metro Train)
// 100% lightweight: InstancedMesh sleepers/OHE poles, shared materials, procedural CanvasTextures, zero external downloads.
import * as THREE from 'three';
import { WORLD_CONFIG } from './config.js';
import { sampleHeight, getHighwayInfo } from './terrain.js';
import {
  RAIL_LOOP,
  RAIL_TABLE,
  RAIL_BRIDGE,
  RAILWAY_STATIONS,
  PHATAKS,
  METRO_LOOP,
  METRO_TABLE,
  METRO_CLEARANCE,
  METRO_STATIONS,
  ROAD_BRIDGE_2,
  sampleClosedSplineAtS,
  getTownRoadDist,
  getRailDist,
} from './transitConfig.js';
import { createRailwaySignTexture, createShopSignTexture, createHazardStripeTexture } from './textures.js';

function shortestCircularDist(a, b, L) {
  let d = b - a;
  while (d > L * 0.5) d -= L;
  while (d < -L * 0.5) d += L;
  return d;
}

function getRailHeightAt(x, z) {
  const bDist = Math.hypot(x - RAIL_BRIDGE.x, z - RAIL_BRIDGE.z);
  const baseY = sampleHeight(x, z, false);
  if (bDist < RAIL_BRIDGE.halfSpan + 14) {
    const t = Math.max(0, Math.min(1, 1 - (bDist - RAIL_BRIDGE.halfSpan * 0.5) / 22));
    const smooth = t * t * (3 - 2 * t);
    return Math.max(baseY, baseY * (1 - smooth) + RAIL_BRIDGE.deckY * smooth);
  }
  return Math.max(0.32, baseY);
}

// Precompute smooth elevated Metro viaduct elevation profile (always >= 9.0m above ground/bridges!)
function buildMetroProfile() {
  const raw = METRO_LOOP.map((p) => {
    const gy = Math.max(0, sampleHeight(p.x, p.z, false));
    const br2Boost = Math.hypot(p.x - ROAD_BRIDGE_2.x, p.z - ROAD_BRIDGE_2.z) < 28 ? 1.55 : 0;
    const hwBrBoost = Math.hypot(p.x - 12, p.z - 210) < 35 ? 2.6 : 0;
    const rBrBoost = Math.hypot(p.x - RAIL_BRIDGE.x, p.z - RAIL_BRIDGE.z) < 26 ? 2.2 : 0;
    return Math.max(gy, br2Boost, hwBrBoost, rBrBoost) + METRO_CLEARANCE;
  });
  // Gentle 2-pass smoothing filter so viaduct glides cleanly without bumpy dips
  const smooth = raw.slice();
  const n = raw.length;
  for (let pass = 0; pass < 3; pass++) {
    const src = smooth.slice();
    for (let i = 0; i < n; i++) {
      smooth[i] =
        src[(i - 2 + n) % n] * 0.12 +
        src[(i - 1 + n) % n] * 0.22 +
        src[i] * 0.32 +
        src[(i + 1) % n] * 0.22 +
        src[(i + 2) % n] * 0.12;
    }
  }
  // Enforce hard minimum clearance of 8.75m above ground & bridges everywhere
  for (let i = 0; i < n; i++) {
    const p = METRO_LOOP[i];
    const minReq = Math.max(0, sampleHeight(p.x, p.z, false)) + 8.75;
    if (smooth[i] < minReq) smooth[i] = minReq;
  }
  return METRO_LOOP.map((p, i) => ({ x: p.x, z: p.z, y: smooth[i] }));
}

function buildTrackRibbon(points, width, yFn, yOff, closed = true, uvScale = 10) {
  const count = closed ? points.length + 1 : points.length;
  const pos = new Float32Array(count * 2 * 3);
  const uv = new Float32Array(count * 2 * 2);
  const idx = [];
  let acc = 0;
  for (let i = 0; i < count; i++) {
    const p = points[i % points.length];
    const prev = points[(i - 1 + points.length) % points.length];
    const next = points[(i + 1) % points.length];
    if (i > 0) acc += Math.hypot(p.x - prev.x, p.z - prev.z);
    let tx = next.x - prev.x;
    let tz = next.z - prev.z;
    const len = Math.hypot(tx, tz) || 1;
    tx /= len;
    tz /= len;
    const rx = -tz;
    const rz = tx;
    const hw = width * 0.5;
    const y = (yFn ? yFn(p, i % points.length) : (p.y ?? 0)) + yOff;
    const vi = i * 2;
    pos[vi * 3] = p.x - rx * hw;
    pos[vi * 3 + 1] = y;
    pos[vi * 3 + 2] = p.z - rz * hw;
    pos[vi * 3 + 3] = p.x + rx * hw;
    pos[vi * 3 + 4] = y;
    pos[vi * 3 + 5] = p.z + rz * hw;
    uv[vi * 2] = 0;
    uv[vi * 2 + 1] = acc / uvScale;
    uv[vi * 2 + 2] = 1;
    uv[vi * 2 + 3] = acc / uvScale;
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

function createBallastTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#5c5852';
  ctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 1800; i++) {
    const v = 58 + (i * 29) % 62;
    ctx.fillStyle = `rgb(${v},${v - 2},${v - 5})`;
    ctx.fillRect((i * 47) % 128, (i * 89) % 128, 3, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  if ('colorSpace' in tex) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createMetroSignTexture(title, sub = 'VYARA METRO RAIL') {
  const c = document.createElement('canvas');
  c.width = 384;
  c.height = 112;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#0c4a6e';
  ctx.fillRect(0, 0, 384, 112);
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 6;
  ctx.strokeRect(6, 6, 372, 100);
  // Crisp "M" badge
  ctx.fillStyle = '#06b6d4';
  ctx.beginPath();
  ctx.arc(54, 56, 32, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#0f172a';
  ctx.font = '900 38px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('M', 54, 58);

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 28px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(title.toUpperCase(), 102, 42);
  ctx.fillStyle = '#7dd3fc';
  ctx.font = '700 18px system-ui, sans-serif';
  ctx.fillText(sub, 102, 78);
  const tex = new THREE.CanvasTexture(c);
  if ('colorSpace' in tex) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createLhbSideTexture(isLoco = false) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (isLoco) {
    ctx.fillStyle = '#b91c1c';
    ctx.fillRect(0, 0, 512, 128);
    ctx.fillStyle = '#fef3c7';
    ctx.fillRect(0, 62, 512, 26);
    ctx.fillStyle = '#facc15';
    ctx.font = '900 28px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('WAP-7  •  INDIAN RAILWAYS', 256, 44);
  } else {
    // Classic Red & Silver LHB Express coach livery!
    ctx.fillStyle = '#991b1b';
    ctx.fillRect(0, 0, 512, 128);
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(0, 92, 512, 36);
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(0, 42, 512, 42);
    ctx.fillStyle = '#1e293b';
    ctx.font = '800 14px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('WESTERN RAILWAY  •  VYARA EXPRESS', 256, 114);
  }
  const tex = new THREE.CanvasTexture(c);
  if ('colorSpace' in tex) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class RailwayAndMetroSystem {
  constructor(scene, nightMaterials, nightLights, colliders) {
    this.scene = scene;
    this.nightMaterials = nightMaterials;
    this.nightLights = nightLights;
    this.colliders = colliders;

    // Smooth elevated Metro profile with exact Y at every sample point
    this.metroPoints = buildMetroProfile();

    // Runtime state for Train (ground) & Metro (elevated)
    this.trainState = {
      s: RAILWAY_STATIONS[0].s - 36, // Starts approaching Vyara Junction right away!
      speed: 14,
      maxSpeed: 21,
      dwellTimer: 0,
      haltedStation: null,
      lastStationId: null,
      hornFiredForStop: false,
      x: 0, y: 0, z: 0, yaw: 0,
      cars: [],
      carAnchors: [],
    };
    this.metroState = {
      s: METRO_STATIONS[0].s - 28,
      speed: 16,
      maxSpeed: 24,
      dwellTimer: 0,
      haltedStation: null,
      lastStationId: null,
      chimeFiredForStop: false,
      x: 0, y: 0, z: 0, yaw: 0,
      cars: [],
      carAnchors: [],
    };

    this.phataks = [];
    this.chimeCooldown = 0;

    // Build all static & dynamic structures
    this.buildGroundRailwayTrack();
    this.buildSteelTrussRailBridge();
    this.buildRailwayStations();
    this.buildPhataks();
    this.buildExpressTrain();

    this.buildMetroViaduct();
    this.buildMetroStations();
    this.buildMetroTrain();

    // Snap trains once on init so first frame has valid coordinates
    this.syncTrainMeshes();
    this.syncMetroMeshes();
  }

  buildGroundRailwayTrack() {
    const ballastMat = new THREE.MeshStandardMaterial({
      map: createBallastTexture(),
      roughness: 0.96,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    const railMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.36, metalness: 0.8 });
    const sleeperMat = new THREE.MeshStandardMaterial({ color: 0x6b5a49, roughness: 0.92 });
    const oheMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.5, metalness: 0.7 });

    // Ballast bed ribbon
    const ballastGeo = buildTrackRibbon(RAIL_LOOP, 4.4, (p) => getRailHeightAt(p.x, p.z), 0.08, true, 6);
    const ballast = new THREE.Mesh(ballastGeo, ballastMat);
    ballast.receiveShadow = true;
    this.scene.add(ballast);

    // Twin steel rails (offset ±0.84m -> broad gauge Indian Railways look!)
    [-0.84, 0.84].forEach((off) => {
      const shifted = RAIL_LOOP.map((p, i) => {
        const prev = RAIL_LOOP[(i - 1 + RAIL_LOOP.length) % RAIL_LOOP.length];
        const next = RAIL_LOOP[(i + 1) % RAIL_LOOP.length];
        const tx = next.x - prev.x;
        const tz = next.z - prev.z;
        const l = Math.hypot(tx, tz) || 1;
        return { x: p.x + (-tz / l) * off, z: p.z + (tx / l) * off };
      });
      const rGeo = buildTrackRibbon(shifted, 0.16, (p) => getRailHeightAt(p.x, p.z), 0.24, true, 8);
      this.scene.add(new THREE.Mesh(rGeo, railMat));
    });

    // Instanced concrete/wooden sleepers every 2.8m (1 draw call!)
    const slpPositions = [];
    let acc = 0;
    let nextS = 0;
    for (let i = 0; i < RAIL_LOOP.length; i++) {
      const p = RAIL_LOOP[i];
      const next = RAIL_LOOP[(i + 1) % RAIL_LOOP.length];
      if (acc >= nextS) {
        const tx = next.x - p.x;
        const tz = next.z - p.z;
        slpPositions.push({ x: p.x, y: getRailHeightAt(p.x, p.z) + 0.13, z: p.z, yaw: Math.atan2(tx, tz) });
        nextS = acc + 2.8;
      }
      acc += Math.hypot(next.x - p.x, next.z - p.z);
    }
    const slpGeo = new THREE.BoxGeometry(2.8, 0.11, 0.28);
    const sleepers = new THREE.InstancedMesh(slpGeo, sleeperMat, slpPositions.length);
    const dummy = new THREE.Object3D();
    slpPositions.forEach((sp, i) => {
      dummy.position.set(sp.x, sp.y, sp.z);
      dummy.rotation.set(0, sp.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      sleepers.setMatrixAt(i, dummy.matrix);
    });
    this.scene.add(sleepers);

    // Instanced Overhead Electric (OHE) masts every ~34m (skipping phataks & road lanes!)
    const ohePositions = [];
    acc = 0;
    nextS = 8;
    for (let i = 0; i < RAIL_LOOP.length; i++) {
      const p = RAIL_LOOP[i];
      const next = RAIL_LOOP[(i + 1) % RAIL_LOOP.length];
      if (acc >= nextS) {
        const tx = next.x - p.x;
        const tz = next.z - p.z;
        const l = Math.hypot(tx, tz) || 1;
        const rx = -tz / l;
        const rz = tx / l;
        const mx = p.x + rx * 2.9;
        const mz = p.z + rz * 2.9;
        if (getHighwayInfo(mx, mz).dist > 11.2 && getTownRoadDist(mx, mz).dist > 5.8) {
          ohePositions.push({ x: mx, y: getRailHeightAt(p.x, p.z), z: mz, yaw: Math.atan2(tx, tz) });
        }
        nextS = acc + 34;
      }
      acc += Math.hypot(next.x - p.x, next.z - p.z);
    }
    if (ohePositions.length > 0) {
      const mastGeo = new THREE.BoxGeometry(0.22, 6.2, 0.22);
      const armGeo = new THREE.BoxGeometry(3.2, 0.14, 0.14);
      const masts = new THREE.InstancedMesh(mastGeo, oheMat, ohePositions.length);
      const arms = new THREE.InstancedMesh(armGeo, oheMat, ohePositions.length);
      ohePositions.forEach((op, i) => {
        dummy.position.set(op.x, op.y + 3.1, op.z);
        dummy.rotation.set(0, op.yaw, 0);
        dummy.updateMatrix();
        masts.setMatrixAt(i, dummy.matrix);
        dummy.position.set(op.x - Math.cos(op.yaw) * 1.5, op.y + 5.75, op.z + Math.sin(op.yaw) * 1.5);
        dummy.updateMatrix();
        arms.setMatrixAt(i, dummy.matrix);
      });
      this.scene.add(masts, arms);
    }
  }

  buildSteelTrussRailBridge() {
    const { x, z, deckY, halfSpan } = RAIL_BRIDGE;
    const hit = sampleClosedSplineAtS(RAIL_LOOP, RAIL_TABLE.cum, RAIL_TABLE.total,
      RAILWAY_STATIONS[0].s); // dummy init
    void hit;
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    // Align truss cleanly along rail heading near (54, 168)
    let bi = 0;
    let bd = Infinity;
    RAIL_LOOP.forEach((p, i) => {
      const d = Math.hypot(p.x - x, p.z - z);
      if (d < bd) { bd = d; bi = i; }
    });
    const a = RAIL_LOOP[(bi - 2 + RAIL_LOOP.length) % RAIL_LOOP.length];
    const b = RAIL_LOOP[(bi + 2) % RAIL_LOOP.length];
    g.rotation.y = Math.atan2(b.x - a.x, b.z - a.z);

    const steel = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.42, metalness: 0.72 });
    const darkSteel = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5, metalness: 0.7 });
    const conc = new THREE.MeshStandardMaterial({ color: 0xcbc7bf, roughness: 0.9 });

    const len = halfSpan * 2.1;
    const deck = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.55, len), darkSteel);
    deck.position.y = deckY - 0.25;
    deck.receiveShadow = true;
    g.add(deck);

    // Concrete river abutments/piers
    [-halfSpan * 0.85, halfSpan * 0.85].forEach((pz) => {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(6.0, 4.4, 2.6), conc);
      pier.position.set(0, deckY - 2.3, pz);
      g.add(pier);
    });

    // Classic Indian Railways Warren Steel Through-Truss panels on both sides!
    const trussH = 4.6;
    [-2.5, 2.5].forEach((sx) => {
      const topChord = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.34, len - 2), steel);
      topChord.position.set(sx, deckY + trussH, 0);
      const botChord = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.36, len), steel);
      botChord.position.set(sx, deckY + 0.15, 0);
      g.add(topChord, botChord);

      const bays = 6;
      const bayLen = (len - 2) / bays;
      for (let i = 0; i <= bays; i++) {
        const bz = -len * 0.5 + 1 + i * bayLen;
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.24, trussH, 0.24), steel);
        post.position.set(sx, deckY + trussH * 0.5, bz);
        g.add(post);
        if (i < bays) {
          const diagLen = Math.hypot(bayLen, trussH);
          const diag = new THREE.Mesh(new THREE.BoxGeometry(0.18, diagLen, 0.18), steel);
          diag.position.set(sx, deckY + trussH * 0.5, bz + bayLen * 0.5);
          diag.rotation.x = (i % 2 === 0 ? 1 : -1) * Math.atan2(bayLen, trussH);
          g.add(diag);
        }
      }
    });
    // Top cross-beams connecting left & right trusses (clear overhead above locomotive!)
    for (let bz = -14; bz <= 14; bz += 7) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.22, 0.24), steel);
      beam.position.set(0, deckY + trussH, bz);
      g.add(beam);
    }

    this.scene.add(g);
  }

  buildRailwayStations() {
    const concMat = new THREE.MeshStandardMaterial({ color: 0xd6d3cd, roughness: 0.88 });
    const yellowMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.55 });
    const darkSteel = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.42, metalness: 0.72 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.58, metalness: 0.45 });
    const wallMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.86 });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x6b4226, roughness: 0.9 });
    const roofRed = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.65 });

    RAILWAY_STATIONS.forEach((st) => {
      const baseY = getRailHeightAt(st.trackX, st.trackZ);
      const grp = new THREE.Group();
      grp.position.set(st.trackX, baseY, st.trackZ);
      grp.rotation.y = st.yaw;

      const addPlatform = (sideSign, length, includeOffice = false) => {
        const px = sideSign * 6.0;
        const pw = 6.8;
        const plat = new THREE.Mesh(new THREE.BoxGeometry(pw, 0.96, length), concMat);
        plat.position.set(px, 0.48, 0);
        plat.receiveShadow = true;
        grp.add(plat);

        // Yellow safety tactile line facing track
        const tac = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.99, length), yellowMat);
        tac.position.set(sideSign * 2.95, 0.495, 0);
        grp.add(tac);

        // Corrugated canopy shelter & pillars
        const cLen = length * 0.62;
        const canopy = new THREE.Mesh(new THREE.BoxGeometry(pw - 0.8, 0.24, cLen), roofMat);
        canopy.position.set(px, 4.35, 0);
        canopy.castShadow = true;
        grp.add(canopy);
        [-cLen * 0.4, 0, cLen * 0.4].forEach((cz) => {
          const col = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 3.5, 8), darkSteel);
          col.position.set(px + sideSign * 0.8, 2.65, cz);
          grp.add(col);
        });

        // Platform benches
        [-7, 7].forEach((bz) => {
          const b = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.48, 3.0), woodMat);
          b.position.set(px + sideSign * 0.4, 1.2, bz);
          grp.add(b);
        });

        // Iconic yellow concrete Indian Railways nameboards at platform ends
        const signTex = createRailwaySignTexture(st.name.replace(' Station', '').replace(' Halt', '').toUpperCase(), st.guName, st.code);
        const signMat = new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.42, emissive: 0x713f12, emissiveMap: signTex, emissiveIntensity: 0.18 });
        this.nightMaterials.push({ mat: signMat, day: 0.14, night: 0.85 });
        const bZ = length * 0.42;
        const board = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.75, 4.5), signMat);
        board.position.set(px, 2.75, bZ);
        const p1 = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.1, 0.18), darkSteel);
        p1.position.set(px, 1.8, bZ - 2.0);
        const p2 = p1.clone();
        p2.position.z = bZ + 2.0;
        grp.add(board, p1, p2);

        if (includeOffice) {
          const office = new THREE.Mesh(new THREE.BoxGeometry(3.4, 3.1, 8.2), wallMat);
          office.position.set(px + sideSign * 1.4, 2.5, -length * 0.25);
          office.castShadow = true;
          const kioskTex = createShopSignTexture(st.isMajor ? 'VYARA JUNCTION' : 'TEA & TICKETS', st.code, '#1e3a8a', '#facc15');
          const kioskSign = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.95, 5.2), new THREE.MeshStandardMaterial({ map: kioskTex, roughness: 0.42 }));
          kioskSign.position.set(px - sideSign * 0.35, 3.55, -length * 0.25);
          grp.add(office, kioskSign);
        }

        // Subtle platform light (major stations get warm PointLight)
        if (st.isMajor && sideSign < 0) {
          const pt = new THREE.PointLight(0xffdfb0, 0, 38, 1.3);
          pt.position.set(px, 4.0, 0);
          grp.add(pt);
          this.nightLights.push({ light: pt, nightIntensity: 6.5 });
        }
      };

      // Primary platform
      addPlatform(st.side, st.length, true);

      // Vyara Junction extras: 2nd Platform, Foot-Over-Bridge (FOB) & Clock Tower Entrance!
      if (st.isMajor) {
        addPlatform(-st.side, st.length - 4, false);

        // Foot-Over-Bridge arching cleanly above the OHE & train (y = 6.2m)
        const fobDeck = new THREE.Mesh(new THREE.BoxGeometry(14.5, 0.36, 3.4), darkSteel);
        fobDeck.position.set(0, 6.2, 11.5);
        fobDeck.castShadow = true;
        const fobRoof = new THREE.Mesh(new THREE.BoxGeometry(14.6, 0.16, 3.6), roofMat);
        fobRoof.position.set(0, 8.85, 11.5);
        [-6.5, 6.5].forEach((fx) => {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(0.5, 5.4, 2.8), darkSteel);
          leg.position.set(fx, 3.5, 11.5);
          grp.add(leg);
        });
        [-1.6, 1.6].forEach((fz) => {
          const rail = new THREE.Mesh(new THREE.BoxGeometry(14.4, 1.15, 0.12), roofMat);
          rail.position.set(0, 6.9, 11.5 + fz);
          grp.add(rail);
        });
        grp.add(fobDeck, fobRoof);

        // Iconic Clock Tower Entrance on West Forecourt (facing Station Ave!)
        const tower = new THREE.Mesh(new THREE.BoxGeometry(3.4, 9.2, 3.4), wallMat);
        tower.position.set(-10.8, 4.6, -15.5);
        tower.castShadow = true;
        const spire = new THREE.Mesh(new THREE.ConeGeometry(2.6, 2.6, 4), roofRed);
        spire.position.set(-10.8, 10.5, -15.5);
        spire.rotation.y = Math.PI * 0.25;
        const clockMat = new THREE.MeshBasicMaterial({ color: 0xfef9c3 });
        const clock = new THREE.Mesh(new THREE.CircleGeometry(0.95, 16), clockMat);
        clock.position.set(-12.54, 7.2, -15.5);
        clock.rotation.y = -Math.PI * 0.5;
        grp.add(tower, spire, clock);
      }

      this.scene.add(grp);
    });
  }

  buildPhataks() {
    const hazardTex = createHazardStripeTexture();
    hazardTex.repeat.set(4, 1);
    const armMat = new THREE.MeshStandardMaterial({ map: hazardTex, roughness: 0.45 });
    const postMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5, metalness: 0.65 });
    const cabinMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.85 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.65 });

    PHATAKS.forEach((ph) => {
      const gy = getRailHeightAt(ph.trackX, ph.trackZ);
      const grp = new THREE.Group();
      grp.position.set(ph.trackX, gy, ph.trackZ);
      grp.rotation.y = ph.railYaw;

      const arms = [];
      const lights = [];

      // Twin animated boom barrier posts on BOTH sides of the railway track!
      [-4.2, 4.2].forEach((sideX) => {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.45, 2.6, 0.45), postMat);
        post.position.set(sideX, 1.3, 9.8);
        grp.add(post);

        const pivot = new THREE.Group();
        pivot.position.set(sideX, 1.35, 9.8);
        // Barrier spans straight across the highway width (-Z when lowered!)
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.22, 16.5), armMat);
        bar.position.set(0, 0, -8.25);
        pivot.add(bar);
        grp.add(pivot);
        arms.push(pivot);

        // Flashing red warning beacon above each barrier post
        const beaconMat = new THREE.MeshBasicMaterial({ color: 0x450a0a });
        const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 10), beaconMat);
        beacon.position.set(sideX, 2.9, 9.8);
        grp.add(beacon);
        lights.push(beaconMat);
      });

      // Small yellow Indian Railways Phatak Cabin beside the road
      const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.8, 3.0), cabinMat);
      cabin.position.set(-7.6, 1.4, -12.4);
      const cRoof = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.3, 3.4), roofMat);
      cRoof.position.set(-7.6, 2.9, -12.4);
      grp.add(cabin, cRoof);

      this.scene.add(grp);
      this.phataks.push({
        ...ph,
        arms,
        lights,
        angle: 1.38, // Raised open (1.38 rad up) -> 0 rad horizontal closed!
        closed: false,
      });
    });
  }

  buildExpressTrain() {
    const locoTex = createLhbSideTexture(true);
    const coachTex = createLhbSideTexture(false);
    const locoMat = new THREE.MeshStandardMaterial({ map: locoTex, roughness: 0.38, metalness: 0.28 });
    const coachMat = new THREE.MeshStandardMaterial({ map: coachTex, roughness: 0.4, metalness: 0.24 });
    const redMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.42, metalness: 0.25 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.65 });
    const bogieMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.85 });
    const winGlass = new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: 0xfde68a,
      emissiveIntensity: 0.25,
      transparent: true,
      opacity: 0.42,
      roughness: 0.14,
      metalness: 0.55,
    });
    this.nightMaterials.push({ mat: winGlass, day: 0.15, night: 1.2 });

    // Locomotive + 5 LHB Express Passenger Coaches!
    const offsets = [0, 12.2, 24.4, 36.6, 48.8, 61.0];
    offsets.forEach((off, idx) => {
      const car = new THREE.Group();
      const isLoco = idx === 0;
      const bodyLen = isLoco ? 11.2 : 11.6;
      const bodyH = isLoco ? 3.25 : 3.05;
      const bodyW = 2.98;

      const body = new THREE.Mesh(
        new THREE.BoxGeometry(bodyW, bodyH, bodyLen),
        isLoco
          ? [locoMat, locoMat, roofMat, bogieMat, redMat, redMat]
          : [coachMat, coachMat, roofMat, bogieMat, redMat, redMat]
      );
      body.position.y = 2.1;
      body.castShadow = false;
      car.add(body);

      // Bogies / Wheel frames beneath each car
      [-3.4, 3.4].forEach((bz) => {
        const bogie = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.58, 2.2), bogieMat);
        bogie.position.set(0, 0.52, bz);
        car.add(bogie);
      });

      if (isLoco) {
        // Cab windshield, twin headlights & pantograph diamond
        const glass = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.72, 0.12), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.1, metalness: 0.85 }));
        glass.position.set(0, 2.75, 5.62);
        const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.12, 10).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xfff8d6 }));
        lamp.position.set(0, 3.35, 5.64);
        const panto = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.65, 1.8), bogieMat);
        panto.position.set(0, 4.05, 1.5);
        car.add(glass, lamp, panto);
      } else {
        // Semi-transparent lit window strip & coach doorway markers
        [-1.51, 1.51].forEach((wx) => {
          const strip = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.72, bodyLen - 2.2), winGlass);
          strip.position.set(wx, 2.48, 0);
          car.add(strip);
        });
        // Subtle seated rider silhouettes visible through every coach window!
        const riderMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85 });
        for (let rz = -3.6; rz <= 3.6; rz += 2.4) {
          [-0.85, 0.85].forEach((rx) => {
            const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 6, 6), riderMat);
            head.position.set(rx, 2.48, rz);
            const torso = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.56, 0.36), riderMat);
            torso.position.set(rx, 2.08, rz);
            car.add(head, torso);
          });
        }
      }

      this.scene.add(car);
      this.trainState.cars.push({ mesh: car, offset: off, isLoco });
      this.trainState.carAnchors.push({ x: 0, y: 0, z: 0, yaw: 0, isLoco });
    });
  }

  buildMetroViaduct() {
    const conc = new THREE.MeshStandardMaterial({ color: 0xd8dbe0, roughness: 0.82 });
    const darkConc = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.88 });
    const cyanStripe = new THREE.MeshStandardMaterial({ color: 0x06b6d4, roughness: 0.42, emissive: 0x0891b2, emissiveIntensity: 0.2 });
    this.nightMaterials.push({ mat: cyanStripe, day: 0.14, night: 0.8 });

    // Concrete deck top & underside soffit
    const deckGeo = buildTrackRibbon(this.metroPoints, 6.2, (p) => p.y, 0.0, true, 12);
    const soffitGeo = buildTrackRibbon(this.metroPoints, 5.4, (p) => p.y, -1.05, true, 12);
    const deck = new THREE.Mesh(deckGeo, darkConc);
    deck.receiveShadow = true;
    const soffit = new THREE.Mesh(soffitGeo, conc);
    this.scene.add(deck, soffit);

    // Side parapet walls + subtle cyan architectural stripe along full elevated loop!
    [-3.1, 3.1].forEach((side) => {
      const shifted = this.metroPoints.map((p, i) => {
        const prev = this.metroPoints[(i - 1 + this.metroPoints.length) % this.metroPoints.length];
        const next = this.metroPoints[(i + 1) % this.metroPoints.length];
        const tx = next.x - prev.x;
        const tz = next.z - prev.z;
        const l = Math.hypot(tx, tz) || 1;
        return { x: p.x + (-tz / l) * side, z: p.z + (tx / l) * side, y: p.y };
      });
      const wall = new THREE.Mesh(buildTrackRibbon(shifted, 0.36, (p) => p.y, 0.65, true, 12), conc);
      const stripe = new THREE.Mesh(buildTrackRibbon(shifted, 0.4, (p) => p.y, 0.32, true, 12), cyanStripe);
      this.scene.add(wall, stripe);
    });

    // Spaced concrete T-pillars positioned safely OFF road lanes, railway track & river!
    const pillarSpots = [];
    let acc = 0;
    let nextP = 0;
    const lm = WORLD_CONFIG.landmarks;
    for (let i = 0; i < this.metroPoints.length; i++) {
      const p = this.metroPoints[i];
      const next = this.metroPoints[(i + 1) % this.metroPoints.length];
      if (acc >= nextP) {
        const hd = getHighwayInfo(p.x, p.z).dist;
        const td = getTownRoadDist(p.x, p.z).dist;
        const rd = getRailDist(p.x, p.z);
        const clearOfToll = Math.hypot(p.x - lm.tollPlaza.x, p.z - lm.tollPlaza.z) > 19;
        const clearOfGarage = !lm.customGarage || Math.hypot(p.x - lm.customGarage.x, p.z - lm.customGarage.z) > 15;
        const clearOfDhaba = Math.hypot(p.x - lm.dhabaEast.x, p.z - lm.dhabaEast.z) > 13 && Math.hypot(p.x - lm.dhabaWest.x, p.z - lm.dhabaWest.z) > 13;
        if (hd >= 11.4 && td >= 6.0 && rd >= 4.4 && clearOfToll && clearOfGarage && clearOfDhaba) {
          const gy = Math.max(-1.0, sampleHeight(p.x, p.z, false));
          const h = p.y - 1.0 - gy;
          if (h > 2.5) {
            pillarSpots.push({ x: p.x, z: p.z, gy, h, yaw: Math.atan2(next.x - p.x, next.z - p.z) });
          }
        }
        nextP = acc + 32;
      }
      acc += Math.hypot(next.x - p.x, next.z - p.z);
    }

    pillarSpots.forEach((ps) => {
      const pGrp = new THREE.Group();
      pGrp.position.set(ps.x, ps.gy, ps.z);
      pGrp.rotation.y = ps.yaw;
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.05, ps.h, 10), conc);
      col.position.y = ps.h * 0.5;
      col.castShadow = true;
      const cap = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.9, 1.9), conc);
      cap.position.y = ps.h;
      pGrp.add(col, cap);
      this.scene.add(pGrp);
      if (this.colliders) {
        this.colliders.push({ type: 'circle', x: ps.x, z: ps.z, r: 1.05 });
      }
    });
  }

  buildMetroStations() {
    const conc = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.78 });
    const steel = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4, metalness: 0.72 });
    const glassCanopy = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.52,
      roughness: 0.14,
      metalness: 0.5,
      side: THREE.DoubleSide,
    });
    const yellowMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.5 });

    METRO_STATIONS.forEach((ms) => {
      // Sample exact viaduct elevation at station
      const hitIdx = this.metroPoints.reduce((best, p, i) => {
        const d = Math.hypot(p.x - ms.trackX, p.z - ms.trackZ);
        return d < best.d ? { d, i } : best;
      }, { d: Infinity, i: 0 }).i;
      const deckY = this.metroPoints[hitIdx].y;
      const groundY = Math.max(0, sampleHeight(ms.trackX + ms.rx * 5.2, ms.trackZ + ms.rz * 5.2, false));
      ms.deckY = deckY;

      const grp = new THREE.Group();
      grp.position.set(ms.trackX, deckY, ms.trackZ);
      grp.rotation.y = ms.yaw;

      // Elevated side platform + yellow safety edge
      const px = ms.side * 4.4;
      const plat = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.85, 28), conc);
      plat.position.set(px, 0.35, 0);
      const yellowLine = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.88, 28), yellowMat);
      yellowLine.position.set(ms.side * 2.52, 0.37, 0);
      grp.add(plat, yellowLine);

      // Modern curved glass canopy roof & steel ribs
      const canopy = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.2, 24), glassCanopy);
      canopy.position.set(ms.side * 1.4, 4.9, 0);
      grp.add(canopy);
      [-10, 0, 10].forEach((cz) => {
        const rib = new THREE.Mesh(new THREE.BoxGeometry(9.8, 0.28, 0.28), steel);
        rib.position.set(ms.side * 1.4, 4.85, cz);
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 4.3, 8), steel);
        col.position.set(ms.side * 5.6, 2.7, cz);
        grp.add(rib, col);
      });

      // Glowing station signboard facing outward toward roads!
      const sTex = createMetroSignTexture(ms.short);
      const sMat = new THREE.MeshStandardMaterial({ map: sTex, roughness: 0.3, emissive: 0x0ea5e9, emissiveMap: sTex, emissiveIntensity: 0.45 });
      this.nightMaterials.push({ mat: sMat, day: 0.25, night: 1.3 });
      const sign = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.85, 7.6), sMat);
      sign.position.set(ms.side * 6.45, 4.5, 0);
      grp.add(sign);

      // Street-level staircase dropping neatly from platform edge down to ground!
      const dropH = Math.max(4.0, deckY - groundY);
      const stairLen = Math.hypot(dropH, 10.5);
      const stair = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.45, stairLen), conc);
      stair.position.set(px + ms.side * 1.2, -dropH * 0.5, 19.0);
      stair.rotation.x = Math.atan2(dropH, 10.5);
      grp.add(stair);

      this.scene.add(grp);
    });
  }

  buildMetroTrain() {
    // Build true closed THREE.CatmullRomCurve3 from smooth elevated viaduct points!
    this.metroCurve = new THREE.CatmullRomCurve3(
      this.metroPoints.map((p) => new THREE.Vector3(p.x, p.y, p.z)),
      true,
      'catmullrom',
      0.5
    );
    this.metroCurveLen = this.metroCurve.getLength();
    this._metroPos = new THREE.Vector3();
    this._metroTan = new THREE.Vector3();
    this.metroHumTimer = 0;

    // Resync station arc-lengths to exact CatmullRomCurve3 parameter so doors align flush with platforms!
    const tmpP = new THREE.Vector3();
    METRO_STATIONS.forEach((ms) => {
      let bestU = 0;
      let bestD = Infinity;
      const samples = 240;
      for (let k = 0; k < samples; k++) {
        const u = k / samples;
        this.metroCurve.getPointAt(u, tmpP);
        const d = Math.hypot(tmpP.x - ms.trackX, tmpP.z - ms.trackZ);
        if (d < bestD) { bestD = d; bestU = u; }
      }
      ms.s = bestU * this.metroCurveLen;
    });
    // Start Metro gliding smoothly right toward NH-53 Plaza Metro (visible near player spawn!)
    this.metroState.s = (METRO_STATIONS[0].s - 65 + this.metroCurveLen) % this.metroCurveLen;
    this.metroState.speed = 18;
    this.metroState.dwellTimer = 0;
    this.metroState.haltedStation = null;

    const silverMat = new THREE.MeshStandardMaterial({ color: 0xecf2f8, roughness: 0.22, metalness: 0.78 });
    const cyanMat = new THREE.MeshStandardMaterial({ color: 0x06b6d4, roughness: 0.28, emissive: 0x0891b2, emissiveIntensity: 0.26 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.28 });
    const doorMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.26, metalness: 0.65 });
    const bellowsMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.92 });
    const winGlass = new THREE.MeshStandardMaterial({
      color: 0xbae6fd,
      emissive: 0xe0f2fe,
      emissiveIntensity: 0.5,
      transparent: true,
      opacity: 0.44,
      roughness: 0.12,
      metalness: 0.55,
    });
    this.nightMaterials.push({ mat: winGlass, day: 0.26, night: 1.4 });
    const headBeamMat = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });

    // 4-car sleek articulated Metro Train (each coach follows CatmullRomCurve3 independently!)
    const offsets = [0, 9.9, 19.8, 29.7];
    offsets.forEach((off, idx) => {
      const car = new THREE.Group();
      const isFront = idx === 0;
      const isRear = idx === offsets.length - 1;
      const body = new THREE.Mesh(new THREE.BoxGeometry(2.78, 2.72, 9.15), silverMat);
      body.position.y = 1.66;
      body.castShadow = false;
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.82, 0.46, 9.18), cyanMat);
      stripe.position.y = 1.15;
      const roof = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.22, 8.9), darkMat);
      roof.position.y = 3.08;
      car.add(body, stripe, roof);

      // Rubber articulated gangway bellows joining coaches
      if (!isRear) {
        const bellows = new THREE.Mesh(new THREE.BoxGeometry(2.1, 2.3, 0.8), bellowsMat);
        bellows.position.set(0, 1.65, -4.92);
        car.add(bellows);
      }

      // Semi-transparent glowing side windows revealing seated passengers
      [-1.4, 1.4].forEach((wx) => {
        const win = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.92, 7.6), winGlass);
        win.position.set(wx, 2.04, 0);
        car.add(win);
      });

      // Sliding platform-side doors (both sides animate smoothly open during 7s station halt!)
      const doors = [];
      [-1.41, 1.41].forEach((wx) => {
        [-1.8, 1.8].forEach((dz) => {
          const dLeft = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.9, 0.62), doorMat);
          dLeft.position.set(wx, 1.5, dz - 0.31);
          const dRight = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.9, 0.62), doorMat);
          dRight.position.set(wx, 1.5, dz + 0.31);
          car.add(dLeft, dRight);
          doors.push({ dLeft, dRight, baseZ: dz, side: Math.sign(wx) });
        });
      });

      // Seated silhouettes visible inside Metro cars
      const riderMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85 });
      for (let rz = -2.6; rz <= 2.6; rz += 2.6) {
        [-0.76, 0.76].forEach((rx) => {
          const h = new THREE.Mesh(new THREE.SphereGeometry(0.15, 6, 6), riderMat);
          h.position.set(rx, 2.04, rz);
          const t = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.48, 0.34), riderMat);
          t.position.set(rx, 1.68, rz);
          car.add(h, t);
        });
      }

      // Front & Rear Destination LEDs + Headlight / Beam Cone
      if (isFront || isRear) {
        const zFace = isFront ? 4.6 : -4.6;
        const led = new THREE.Mesh(
          new THREE.BoxGeometry(1.75, 0.34, 0.08),
          new THREE.MeshBasicMaterial({ color: isFront ? 0x22d3ee : 0xf43f5e })
        );
        led.position.set(0, 2.66, zFace);
        const noseGlass = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.05, 0.08), darkMat);
        noseGlass.position.set(0, 1.95, zFace);
        const lamp = new THREE.Mesh(
          new THREE.BoxGeometry(0.95, 0.22, 0.08),
          new THREE.MeshBasicMaterial({ color: isFront ? 0xfefce8 : 0xef4444 })
        );
        lamp.position.set(0, 0.96, zFace + (isFront ? 0.02 : -0.02));
        car.add(led, noseGlass, lamp);

        if (isFront) {
          const cone = new THREE.Mesh(new THREE.ConeGeometry(2.2, 16, 10, 1, true).rotateX(Math.PI * 0.5), headBeamMat);
          cone.position.set(0, 0.96, 12.6);
          car.add(cone);
        }
      }

      this.scene.add(car);
      this.metroState.cars.push({ mesh: car, offset: off, isFront, isRear, doors });
      this.metroState.carAnchors.push({ x: 0, y: 0, z: 0, yaw: 0, isFront });
    });
    this.metroState.doorOpenAmt = 0;
  }

  stepLineVehicle(st, totalLen, stations, dt, focusPos, onHorn) {
    if (st.dwellTimer > 0) {
      st.dwellTimer -= dt;
      st.speed = 0;
      if (st.dwellTimer <= 1.2 && !st.hornFiredForStop && onHorn && focusPos) {
        st.hornFiredForStop = true;
        onHorn(Math.hypot(st.x - focusPos.x, st.z - focusPos.z));
      }
      if (st.dwellTimer <= 0) {
        st.lastStationId = st.haltedStation?.id || null;
        st.haltedStation = null;
        st.hornFiredForStop = false;
      }
      return;
    }

    // Check distance to next station along loop direction
    let nextDist = Infinity;
    let targetSt = null;
    for (let i = 0; i < stations.length; i++) {
      const s = stations[i];
      if (s.id === st.lastStationId) continue;
      let ahead = s.s - st.s;
      while (ahead < -2) ahead += totalLen;
      while (ahead > totalLen) ahead -= totalLen;
      if (ahead >= -2 && ahead < nextDist) {
        nextDist = ahead;
        targetSt = s;
      }
    }

    let targetSpeed = st.maxSpeed;
    if (targetSt && nextDist < 62) {
      if (nextDist < 1.8) {
        st.s = targetSt.s;
        st.speed = 0;
        st.dwellTimer = targetSt.dwellSec;
        st.haltedStation = targetSt;
        st.hornFiredForStop = false;
        return;
      }
      targetSpeed = Math.max(2.8, Math.sqrt(Math.max(0, nextDist)) * 2.55);
    }
    const accel = targetSpeed < st.speed ? 6.8 : 4.2;
    st.speed += (targetSpeed - st.speed) * Math.min(1, dt * accel * 0.35);
    st.s = (st.s + st.speed * dt + totalLen) % totalLen;

    // Clear lastStationId once safely departed (>18m away)
    if (st.lastStationId) {
      const last = stations.find((x) => x.id === st.lastStationId);
      if (last && Math.abs(shortestCircularDist(st.s, last.s, totalLen)) > 18) {
        st.lastStationId = null;
      }
    }
  }

  syncTrainMeshes() {
    const st = this.trainState;
    for (let i = 0; i < st.cars.length; i++) {
      const c = st.cars[i];
      const cs = (st.s - c.offset + RAIL_TABLE.total) % RAIL_TABLE.total;
      const samp = sampleClosedSplineAtS(RAIL_LOOP, RAIL_TABLE.cum, RAIL_TABLE.total, cs);
      const y = getRailHeightAt(samp.x, samp.z) + 0.14;
      c.mesh.position.set(samp.x, y, samp.z);
      c.mesh.rotation.y = Number.isFinite(samp.yaw) ? samp.yaw : 0;
      st.carAnchors[i] = { x: samp.x, y, z: samp.z, yaw: samp.yaw, isLoco: c.isLoco };
      if (i === 0) {
        st.x = samp.x;
        st.y = y;
        st.z = samp.z;
        st.yaw = samp.yaw;
      }
    }
  }

  syncMetroMeshes(dt = 0) {
    const st = this.metroState;
    const L = this.metroCurveLen || METRO_TABLE.total || 1;
    // Animate sliding platform-side doors smoothly when halted at an elevated station!
    const targetOpen = (st.haltedStation && st.dwellTimer > 0.8 && st.dwellTimer < (st.haltedStation.dwellSec - 0.4)) ? 0.56 : 0.0;
    st.doorOpenAmt = (st.doorOpenAmt || 0) + (targetOpen - (st.doorOpenAmt || 0)) * Math.min(1, Math.max(0.08, dt * 4.5));
    const platSide = st.haltedStation?.side ?? 1;

    for (let i = 0; i < st.cars.length; i++) {
      const c = st.cars[i];
      const cs = ((st.s - c.offset) % L + L) % L;
      const u = Math.max(0, Math.min(1, cs / L));

      if (this.metroCurve) {
        this.metroCurve.getPointAt(u, this._metroPos);
        this.metroCurve.getTangentAt(u, this._metroTan);
        const hx = this._metroTan.x;
        const hz = this._metroTan.z;
        // Flat horizontal tangent prevents flipping, twisting, or NaN orientation!
        const yaw = (Math.hypot(hx, hz) > 1e-4 && Number.isFinite(hx) && Number.isFinite(hz))
          ? Math.atan2(hx, hz)
          : 0;
        const y = Number.isFinite(this._metroPos.y) ? this._metroPos.y + 0.14 : 10.0;
        c.mesh.position.set(this._metroPos.x, y, this._metroPos.z);
        c.mesh.rotation.set(0, yaw, 0);
        st.carAnchors[i] = { x: this._metroPos.x, y, z: this._metroPos.z, yaw, isFront: c.isFront };
        if (i === 0) {
          st.x = this._metroPos.x;
          st.y = y;
          st.z = this._metroPos.z;
          st.yaw = yaw;
        }
      }

      // Slide doors smoothly on platform side
      if (c.doors) {
        for (let d = 0; d < c.doors.length; d++) {
          const dr = c.doors[d];
          const slide = dr.side === platSide ? st.doorOpenAmt : 0;
          dr.dLeft.position.z = dr.baseZ - 0.31 - slide;
          dr.dRight.position.z = dr.baseZ + 0.31 + slide;
        }
      }
    }
  }

  update(dt, focusPos, soundEngine) {
    const safeDt = Math.min(0.05, Math.max(0.001, Number.isFinite(dt) ? dt : 0.016));
    this.chimeCooldown = Math.max(0, this.chimeCooldown - safeDt);
    this.metroHumTimer = Math.max(0, (this.metroHumTimer || 0) - safeDt);

    // 1. Update Ground Express Train & Station Halts
    this.stepLineVehicle(
      this.trainState,
      RAIL_TABLE.total,
      RAILWAY_STATIONS,
      safeDt,
      focusPos,
      (dist) => soundEngine?.playTrainHorn?.(dist)
    );
    this.syncTrainMeshes();

    // 2. Update Elevated Metro Train & Station Halts (always running from frame 1!)
    this.stepLineVehicle(
      this.metroState,
      this.metroCurveLen || METRO_TABLE.total,
      METRO_STATIONS,
      safeDt,
      focusPos,
      (dist) => soundEngine?.playMetroChime?.(dist)
    );
    this.syncMetroMeshes(safeDt);

    // Subtle electric drive hum when elevated Metro glides near the player
    if (this.metroState.speed > 1.5 && this.metroHumTimer <= 0 && focusPos) {
      const mDist = Math.hypot(this.metroState.x - focusPos.x, this.metroState.z - focusPos.z);
      if (mDist < 85) {
        soundEngine?.playMetroHum?.(mDist, this.metroState.speed / this.metroState.maxSpeed);
        this.metroHumTimer = 0.55;
      }
    }

    // 3. Animate Railway Level Crossings (Phataks): close when ANY coach is within 90m!
    const nowFlash = Math.sin(performance.now() * 0.014) >= 0;
    for (let i = 0; i < this.phataks.length; i++) {
      const ph = this.phataks[i];
      let trainNear = false;
      for (let c = 0; c < this.trainState.carAnchors.length; c++) {
        const ca = this.trainState.carAnchors[c];
        const d = Math.hypot(ca.x - ph.trackX, ca.z - ph.trackZ);
        if (d < 90) {
          trainNear = true;
          break;
        }
      }
      ph.closed = trainNear;
      const targetAngle = trainNear ? 0.0 : 1.38;
      ph.angle += (targetAngle - ph.angle) * Math.min(1, dt * 3.8);
      for (let a = 0; a < ph.arms.length; a++) {
        ph.arms[a].rotation.x = ph.angle;
      }
      for (let l = 0; l < ph.lights.length; l++) {
        ph.lights[l].color.setHex(trainNear ? (nowFlash ? 0xef4444 : 0x7f1d1d) : 0x262626);
      }
      if (trainNear && this.chimeCooldown <= 0 && focusPos) {
        const dPlayer = Math.hypot(focusPos.x - ph.trackX, focusPos.z - ph.trackZ);
        if (dPlayer < 105) {
          soundEngine?.playCrossingChime?.(dPlayer);
          this.chimeCooldown = 1.15;
        }
      }
    }
  }

  // Query used by TrafficManager so AI traffic stops smoothly behind closed phatak boom barriers!
  isBlockedByPhatak(vx, vz, fwdX, fwdZ) {
    for (let i = 0; i < this.phataks.length; i++) {
      const ph = this.phataks[i];
      if (!ph.closed) continue;
      const dx = ph.trackX - vx;
      const dz = ph.trackZ - vz;
      const dist = Math.hypot(dx, dz);
      if (dist > 4 && dist < 26) {
        const ahead = dx * fwdX + dz * fwdZ;
        if (ahead > 4 && ahead < 24) {
          return true;
        }
      }
    }
    return false;
  }

  getMapState() {
    return {
      train: { x: this.trainState.x, z: this.trainState.z, yaw: this.trainState.yaw, halted: !!this.trainState.haltedStation },
      metro: { x: this.metroState.x, z: this.metroState.z, yaw: this.metroState.yaw, halted: !!this.metroState.haltedStation },
      phataks: this.phataks.map((p) => ({ x: p.trackX, z: p.trackZ, closed: p.closed })),
    };
  }
}

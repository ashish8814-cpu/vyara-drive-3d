// Expanded Ground Indian Railways 25 kV AC Electrified Loop (~1,604m)
//  - Double-track passing section (+4.8m) through Vyara Junction w/ curved turnouts
//  - 5 Named Stations (Vyara Junction, Coastal/East View, Songadh Rd, Bardoli, Peaceful Gam)
//  - 5 Animated Phataks (110m close radius) + W/L whistle boards + live colour-light block signals
//  - 25 kV AC OHE: instanced H-beam masts, Vyara twin-track portal gantries, cantilevers, insulators,
//    contact wire (+5.4m), catenary wire (+6.3m) & vertical droppers (merged LineSegments)
//  - Live WAP-7 Electric Locomotive (raised pantograph @ +5.4m, twin LED headlights, sparks, horn, hum)
//    + 6 Red-Silver LHB Coaches (gangways, sliding platform doors, seated riders, blinking tail lamp + "X")
//  - Parked white-blue MEMU / Vande Bharat–style electric train on Vyara Junction platform track 2
//  - Elevated Metro Rail Viaduct Loop (cleared >= 8.8m above roads, raised 8.85m ROB & OHE!)
// 100% lightweight: InstancedMesh, merged LineSegments, shared materials, CanvasTextures, zero external downloads.
import * as THREE from 'three';
import { WORLD_CONFIG } from './config.js';
import { sampleHeight, getHighwayInfo } from './terrain.js';
import {
  RAIL_LOOP,
  RAIL_TABLE,
  RAIL_BRIDGE,
  RAIL_OHE,
  DOUBLE_TRACK_SECTION,
  RAILWAY_STATIONS,
  PHATAKS,
  ROB_FLYOVER,
  METRO_LOOP,
  METRO_TABLE,
  METRO_CLEARANCE,
  METRO_BRIDGES,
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

// Rail top surface elevation (top of steel rails sitting on ballast bed)
function getRailTopY(x, z) {
  return getRailHeightAt(x, z) + 0.25;
}

// Smooth elevated Metro viaduct elevation profile:
// Clears roads, rivers, bridges, raised 9.15m ROB Flyover & 6.3m rail OHE catenary everywhere!
function buildMetroProfile() {
  const raw = METRO_LOOP.map((p) => {
    const gy = Math.max(0, sampleHeight(p.x, p.z, false));
    const br2Boost = Math.hypot(p.x - ROAD_BRIDGE_2.x, p.z - ROAD_BRIDGE_2.z) < 28 ? 2.2 : 0;
    const hwBrBoost = Math.hypot(p.x - 12, p.z - 210) < 35 ? 2.8 : 0;
    const rBrBoost = Math.hypot(p.x - RAIL_BRIDGE.x, p.z - RAIL_BRIDGE.z) < 26 ? 2.4 : 0;
    const nhBowBoost = Math.hypot(p.x - 168, p.z + 158) < 28 ? 2.2 : 0;
    const nearRob = (p.x >= ROB_FLYOVER.xStart - 14 && p.x <= ROB_FLYOVER.xEnd + 14 && Math.abs(p.z - ROB_FLYOVER.z) < 22)
      ? ROB_FLYOVER.deckY + 8.85
      : 0;
    const nearRail = getRailDist(p.x, p.z) < 12 ? (getRailTopY(p.x, p.z) + 9.2) : 0;
    return Math.max(
      gy + METRO_CLEARANCE,
      br2Boost + METRO_CLEARANCE,
      hwBrBoost + METRO_CLEARANCE,
      rBrBoost + METRO_CLEARANCE,
      nhBowBoost + METRO_CLEARANCE,
      nearRob,
      nearRail
    );
  });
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
  // Hard minimum clearances after smoothing
  for (let i = 0; i < n; i++) {
    const p = METRO_LOOP[i];
    let minReq = Math.max(0, sampleHeight(p.x, p.z, false)) + 9.2;
    if (getRailDist(p.x, p.z) < 9.5) minReq = Math.max(minReq, getRailTopY(p.x, p.z) + 9.0);
    if (p.x >= ROB_FLYOVER.xFlatStart - 8 && p.x <= ROB_FLYOVER.xFlatEnd + 8 && Math.abs(p.z - ROB_FLYOVER.z) < 16) {
      minReq = Math.max(minReq, ROB_FLYOVER.deckY + 8.85);
    }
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
    const prev = points[closed ? (i - 1 + points.length) % points.length : Math.max(0, i - 1)];
    const next = points[closed ? (i + 1) % points.length : Math.min(points.length - 1, i + 1)];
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

// Tapered trapezoidal crushed-stone ballast bed for realistic raised Indian Railways embankment!
function buildTaperedBallast(points, topWidth, botWidth, height, yFn, closed = true) {
  const count = closed ? points.length + 1 : points.length;
  const vertsPerRow = 4; // botL, topL, topR, botR
  const pos = new Float32Array(count * vertsPerRow * 3);
  const uv = new Float32Array(count * vertsPerRow * 2);
  const idx = [];
  let acc = 0;
  for (let i = 0; i < count; i++) {
    const p = points[i % points.length];
    const prev = points[closed ? (i - 1 + points.length) % points.length : Math.max(0, i - 1)];
    const next = points[closed ? (i + 1) % points.length : Math.min(points.length - 1, i + 1)];
    if (i > 0) acc += Math.hypot(p.x - prev.x, p.z - prev.z);
    let tx = next.x - prev.x;
    let tz = next.z - prev.z;
    const len = Math.hypot(tx, tz) || 1;
    tx /= len; tz /= len;
    const rx = -tz;
    const rz = tx;
    const base = yFn(p);
    const bHW = botWidth * 0.5;
    const tHW = topWidth * 0.5;
    const row = [
      [p.x - rx * bHW, base - 0.14, p.z - rz * bHW, 0.0],
      [p.x - rx * tHW, base + height, p.z - rz * tHW, 0.28],
      [p.x + rx * tHW, base + height, p.z + rz * tHW, 0.72],
      [p.x + rx * bHW, base - 0.14, p.z + rz * bHW, 1.0],
    ];
    for (let k = 0; k < 4; k++) {
      const vi = i * 4 + k;
      pos[vi * 3] = row[k][0];
      pos[vi * 3 + 1] = row[k][1];
      pos[vi * 3 + 2] = row[k][2];
      uv[vi * 2] = row[k][3];
      uv[vi * 2 + 1] = acc / 6.0;
    }
    if (i < count - 1) {
      const a = i * 4;
      const b = (i + 1) * 4;
      for (let k = 0; k < 3; k++) {
        idx.push(a + k, a + k + 1, b + k, a + k + 1, b + k + 1, b + k);
      }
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
  for (let i = 0; i < 2000; i++) {
    const v = 54 + (i * 29) % 72;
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

function createWap7SideTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d');
  // Iconic Indian Railways WAP-7 white/silver livery with crisp crimson belt stripe!
  ctx.fillStyle = '#f1f5f9';
  ctx.fillRect(0, 0, 512, 128);
  ctx.fillStyle = '#b91c1c';
  ctx.fillRect(0, 62, 512, 24);
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(0, 0, 512, 10);
  ctx.fillStyle = '#334155';
  ctx.fillRect(0, 108, 512, 20);
  // Subtle cooling louver slats along body
  ctx.fillStyle = '#cbd5e1';
  for (let x = 110; x < 400; x += 28) ctx.fillRect(x, 22, 16, 30);
  ctx.fillStyle = '#0f172a';
  ctx.font = '900 26px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('INDIAN RAILWAYS', 256, 46);
  ctx.fillStyle = '#fefce8';
  ctx.font = '900 20px system-ui, sans-serif';
  ctx.fillText('WAP-7  •  30245  •  BRC ELECTRIC', 256, 80);
  const tex = new THREE.CanvasTexture(c);
  if ('colorSpace' in tex) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createWap7FrontTexture() {
  const c = document.createElement('canvas');
  c.width = 160;
  c.height = 160;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f1f5f9';
  ctx.fillRect(0, 0, 160, 160);
  ctx.fillStyle = '#b91c1c';
  ctx.fillRect(0, 82, 160, 28);
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(22, 34, 52, 34);
  ctx.fillRect(86, 34, 52, 34);
  ctx.fillStyle = '#fefce8';
  ctx.font = '900 22px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('WAP-7', 80, 103);
  ctx.fillStyle = '#b91c1c';
  ctx.font = '800 14px system-ui, sans-serif';
  ctx.fillText('30245 • WR', 80, 134);
  const tex = new THREE.CanvasTexture(c);
  if ('colorSpace' in tex) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createLhbSideTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d');
  // Classic Red-Silver LHB Express coach livery!
  ctx.fillStyle = '#991b1b';
  ctx.fillRect(0, 0, 512, 128);
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(0, 42, 512, 42);
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(0, 96, 512, 32);
  ctx.fillStyle = '#1e293b';
  ctx.font = '800 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('WESTERN RAILWAY  •  VYARA SF EXPRESS  •  LHB', 256, 117);
  const tex = new THREE.CanvasTexture(c);
  if ('colorSpace' in tex) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createTailXTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#991b1b';
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 16;
  ctx.beginPath();
  ctx.moveTo(14, 14); ctx.lineTo(114, 114);
  ctx.moveTo(114, 14); ctx.lineTo(14, 114);
  ctx.stroke();
  ctx.fillStyle = '#f8fafc';
  ctx.font = '900 18px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('LV', 64, 118);
  const tex = new THREE.CanvasTexture(c);
  if ('colorSpace' in tex) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createVandeBharatSideTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 512, 128);
  ctx.fillStyle = '#1d4ed8';
  ctx.fillRect(0, 74, 512, 24);
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 34, 512, 34);
  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(0, 98, 512, 6);
  ctx.fillStyle = '#1e3a8a';
  ctx.font = '900 16px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('VANDE BHARAT / MEMU  •  GUJARAT EXPRESS', 256, 119);
  const tex = new THREE.CanvasTexture(c);
  if ('colorSpace' in tex) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createWhistleBoardTexture() {
  const c = document.createElement('canvas');
  c.width = 96;
  c.height = 96;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#facc15';
  ctx.fillRect(0, 0, 96, 96);
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 88, 88);
  ctx.fillStyle = '#0f172a';
  ctx.font = '900 38px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('W/L', 48, 50);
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

    // 1. Build closed THREE.CatmullRomCurve3 for expanded ground Indian Railways loop!
    this.railCurve = new THREE.CatmullRomCurve3(
      RAIL_LOOP.map((p) => new THREE.Vector3(p.x, getRailHeightAt(p.x, p.z), p.z)),
      true,
      'catmullrom',
      0.5
    );
    this.railCurveLen = this.railCurve.getLength();
    this._railPos = new THREE.Vector3();
    this._railTan = new THREE.Vector3();
    this._syncSplineAnchors(this.railCurve, this.railCurveLen, RAILWAY_STATIONS, 360);
    this._syncSplineAnchors(this.railCurve, this.railCurveLen, PHATAKS, 360);

    // Smooth elevated Metro profile + single shared closed CatmullRomCurve3 for pillars, deck, rails, bridges, stations & train!
    this.metroPoints = buildMetroProfile();
    this.metroCurve = new THREE.CatmullRomCurve3(
      this.metroPoints.map((p) => new THREE.Vector3(p.x, p.y, p.z)),
      true,
      'catmullrom',
      0.5
    );
    this.metroCurveLen = this.metroCurve.getLength();
    this._metroPos = new THREE.Vector3();
    this._metroTan = new THREE.Vector3();
    this._syncSplineAnchors(this.metroCurve, this.metroCurveLen, METRO_STATIONS, 360);
    this._syncSplineAnchors(this.metroCurve, this.metroCurveLen, METRO_BRIDGES, 360);
    this.metroPillarCount = 0;
    this.metroDeckSpanCount = 0;
    this.metroRailCount = 0;
    this.metroDeckYMin = Math.min(...this.metroPoints.map((p) => p.y));
    this.metroDeckYMax = Math.max(...this.metroPoints.map((p) => p.y));
    this.metroRailHeight = 0.25;

    // Runtime state for Live Electric Train (ground) & Elevated Metro
    this.trainState = {
      s: (RAILWAY_STATIONS[0].s - 48 + this.railCurveLen) % this.railCurveLen,
      speed: 17,
      maxSpeed: 22,
      dwellTimer: 0,
      haltedStation: null,
      lastStationId: null,
      hornFiredForStop: false,
      doorOpenAmt: 0,
      wheelSpin: 0,
      x: 0, y: 0, z: 0, yaw: 0,
      cars: [],
      carAnchors: [],
    };
    this.metroState = {
      s: (METRO_STATIONS[0].s - 36 + this.metroCurveLen) % this.metroCurveLen,
      speed: 18,
      maxSpeed: 24,
      dwellTimer: 0,
      haltedStation: null,
      lastStationId: null,
      chimeFiredForStop: false,
      doorOpenAmt: 0,
      x: 0, y: 0, z: 0, yaw: 0,
      cars: [],
      carAnchors: [],
    };

    this.phataks = [];
    this.signals = [];
    this.chimeCooldown = 0;
    this.metroHumTimer = 0;
    this.trainHumTimer = 0;
    this.clickClackTimer = 0;
    this.sparkTimer = 2.4;
    this.sparkFlash = 0;
    this.oheMastCount = 0;
    this.portalGantryCount = 0;
    this.tailLampMat = null;
    this.pantoSparkMesh = null;

    // Build all Ground Indian Railways structures
    this.buildGroundRailwayTrack();
    this.buildDoubleTrackPassingSection();
    this.buildOverheadElectrification();
    this.buildSignalsAndWhistleBoards();
    this.buildSteelTrussRailBridge();
    this.buildRailwayStations();
    this.buildPhataks();
    this.buildExpressTrain();
    this.buildParkedVandeBharat();

    // Build Elevated Metro Rail structures (solid closed BoxGeometry spans + bridges + stations + live 4-car train!)
    this.buildMetroViaduct();
    this.buildMetroStations();
    this.buildMetroTrain();

    // Snap trains once on init so frame 1 is live and aligned
    this.syncTrainMeshes(0);
    this.syncMetroMeshes(0);

    // Single clean verification console logs
    const coachCount = this.trainState.cars.filter((c) => !c.isLoco).length;
    console.info(
      `[Vyara Electric Rail] loopLength=${Math.round(this.railCurveLen)}m | stations=${RAILWAY_STATIONS.length} | doubleTrack=true | oheMasts=${this.oheMastCount} (+${this.portalGantryCount} portals) | phataks=${this.phataks.length} | coaches=${coachCount} | parkedMEMU=true | metroLength=${Math.round(this.metroCurveLen)}m | isLiveRunning=true`
    );
    console.info(
      `[METRO CHECK] pillars: ${this.metroPillarCount}, deckSpans: ${this.metroDeckSpanCount}, rails: ${this.metroRailCount}, stations: ${METRO_STATIONS.length}, metroCars: ${this.metroState.cars.length}, deckYRange: [${this.metroDeckYMin.toFixed(2)}.. ${this.metroDeckYMax.toFixed(2)}], loopActive: true`
    );
  }

  _syncSplineAnchors(curve, totalLen, list, samples = 360) {
    const tmpP = new THREE.Vector3();
    const tmpT = new THREE.Vector3();
    list.forEach((item) => {
      const targetX = item.trackX ?? item.x;
      const targetZ = item.trackZ ?? item.z;
      let bestU = 0;
      let bestD = Infinity;
      for (let k = 0; k < samples; k++) {
        const u = k / samples;
        curve.getPointAt(u, tmpP);
        const d = Math.hypot(tmpP.x - targetX, tmpP.z - targetZ);
        if (d < bestD) { bestD = d; bestU = u; }
      }
      curve.getPointAt(bestU, tmpP);
      curve.getTangentAt(bestU, tmpT);
      item.s = bestU * totalLen;
      item.trackX = tmpP.x;
      item.trackZ = tmpP.z;
      const hLen = Math.hypot(tmpT.x, tmpT.z) || 1;
      item.tx = tmpT.x / hLen;
      item.tz = tmpT.z / hLen;
      item.rx = -item.tz;
      item.rz = item.tx;
      const yaw = Math.atan2(item.tx, item.tz);
      item.yaw = Number.isFinite(yaw) ? yaw : 0;
      if ('railYaw' in item) item.railYaw = item.yaw;
    });
  }

  // Uniform arc-length samples along this.railCurve (reused for ballast, rails, sleepers, OHE!)
  _getRailSamples(spacing = 4.2) {
    const count = Math.max(120, Math.round(this.railCurveLen / spacing));
    const arr = [];
    const p = new THREE.Vector3();
    const t = new THREE.Vector3();
    for (let i = 0; i < count; i++) {
      const u = i / count;
      this.railCurve.getPointAt(u, p);
      this.railCurve.getTangentAt(u, t);
      const hLen = Math.hypot(t.x, t.z) || 1;
      const tx = t.x / hLen;
      const tz = t.z / hLen;
      arr.push({ x: p.x, z: p.z, tx, tz, rx: -tz, rz: tx, s: u * this.railCurveLen, y: getRailHeightAt(p.x, p.z) });
    }
    return arr;
  }

  buildGroundRailwayTrack() {
    this._railSamples = this._getRailSamples(4.0);
    const ballastMat = new THREE.MeshStandardMaterial({
      map: createBallastTexture(),
      roughness: 0.96,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const railMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.28, metalness: 0.85 });
    const sleeperMat = new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.9 }); // Concrete PSC sleepers!

    this._sharedBallastMat = ballastMat;
    this._sharedRailMat = railMat;
    this._sharedSleeperMat = sleeperMat;

    // Tapered crushed-stone ballast embankment
    const ballastGeo = buildTaperedBallast(this._railSamples, 3.6, 5.2, 0.14, (p) => getRailHeightAt(p.x, p.z), true);
    const ballast = new THREE.Mesh(ballastGeo, ballastMat);
    ballast.receiveShadow = true;
    this.scene.add(ballast);

    // Twin reflective steel broad-gauge rails (±0.84m -> 1.68m broad gauge)
    [-0.84, 0.84].forEach((off) => {
      const shifted = this._railSamples.map((p) => ({
        x: p.x + p.rx * off,
        z: p.z + p.rz * off,
      }));
      const rGeo = buildTrackRibbon(shifted, 0.16, (p) => getRailHeightAt(p.x, p.z), 0.25, true, 8);
      this.scene.add(new THREE.Mesh(rGeo, railMat));
    });

    // Instanced concrete sleepers every 2.4m (single draw call!)
    const slpStep = 2.4;
    const slpCount = Math.floor(this.railCurveLen / slpStep);
    const slpGeo = new THREE.BoxGeometry(2.75, 0.12, 0.28);
    const sleepers = new THREE.InstancedMesh(slpGeo, sleeperMat, slpCount);
    const dummy = new THREE.Object3D();
    const pt = new THREE.Vector3();
    const tn = new THREE.Vector3();
    for (let i = 0; i < slpCount; i++) {
      const u = i / slpCount;
      this.railCurve.getPointAt(u, pt);
      this.railCurve.getTangentAt(u, tn);
      dummy.position.set(pt.x, getRailHeightAt(pt.x, pt.z) + 0.15, pt.z);
      dummy.rotation.set(0, Math.atan2(tn.x, tn.z), 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      sleepers.setMatrixAt(i, dummy.matrix);
    }
    this.scene.add(sleepers);
  }

  // Double-track passing loop (+4.8m east) through Vyara Junction with smooth curved turnouts!
  buildDoubleTrackPassingSection() {
    const dtCfg = DOUBLE_TRACK_SECTION;
    const xMain = dtCfg.xMain;
    const xSide = xMain + dtCfg.spacing;
    const z0 = dtCfg.zStart - dtCfg.turnoutLen;
    const z1 = dtCfg.zEnd + dtCfg.turnoutLen;
    const steps = 64;
    const pts = [];
    for (let i = 0; i <= steps; i++) {
      const z = z0 + (z1 - z0) * (i / steps);
      let blend = 1;
      if (z < dtCfg.zStart) {
        const u = (z - z0) / dtCfg.turnoutLen;
        blend = u * u * (3 - 2 * u);
      } else if (z > dtCfg.zEnd) {
        const u = (z1 - z) / dtCfg.turnoutLen;
        blend = u * u * (3 - 2 * u);
      }
      pts.push({ x: xMain + dtCfg.spacing * blend, z });
    }
    this._doubleTrackPts = pts;

    // Tapered ballast bed for passing line
    const ballastGeo = buildTaperedBallast(pts, 3.4, 4.9, 0.13, (p) => getRailHeightAt(p.x, p.z), false);
    const bMesh = new THREE.Mesh(ballastGeo, this._sharedBallastMat);
    bMesh.receiveShadow = true;
    this.scene.add(bMesh);

    // Twin steel rails along curved turnouts & straight passing track
    [-0.84, 0.84].forEach((off) => {
      const shifted = pts.map((p, i) => {
        const prev = pts[Math.max(0, i - 1)];
        const next = pts[Math.min(pts.length - 1, i + 1)];
        const tx = next.x - prev.x;
        const tz = next.z - prev.z;
        const l = Math.hypot(tx, tz) || 1;
        return { x: p.x + (-tz / l) * off, z: p.z + (tx / l) * off };
      });
      this.scene.add(new THREE.Mesh(buildTrackRibbon(shifted, 0.16, (p) => getRailHeightAt(p.x, p.z), 0.25, false, 8), this._sharedRailMat));
    });

    // Instanced concrete sleepers along passing track + turnouts
    const dummy = new THREE.Object3D();
    const slpSpots = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const d = Math.hypot(b.x - a.x, b.z - a.z);
      const yaw = Math.atan2(b.x - a.x, b.z - a.z);
      const sub = Math.max(1, Math.round(d / 2.4));
      for (let k = 0; k < sub; k++) {
        const t = k / sub;
        const sx = a.x + (b.x - a.x) * t;
        const sz = a.z + (b.z - a.z) * t;
        slpSpots.push({ x: sx, y: getRailHeightAt(sx, sz) + 0.145, z: sz, yaw });
      }
    }
    const slpMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(2.65, 0.11, 0.26), this._sharedSleeperMat, slpSpots.length);
    slpSpots.forEach((sp, i) => {
      dummy.position.set(sp.x, sp.y, sp.z);
      dummy.rotation.set(0, sp.yaw, 0);
      dummy.updateMatrix();
      slpMesh.setMatrixAt(i, dummy.matrix);
    });
    this.scene.add(slpMesh);
    this._doubleTrackMidX = xSide;
  }

  // Authentic 25 kV AC Overhead Electrification (OHE):
  // - Instanced steel H-beam masts + cantilever arms + ceramic suspension insulators
  // - Twin-track portal gantries spanning double-line Vyara Junction section
  // - Merged LineSegments contact wire (+5.4m), catenary wire (+6.3m), and vertical droppers
  buildOverheadElectrification() {
    const oheSteel = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.45, metalness: 0.78 });
    const insulMat = new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.3, metalness: 0.15 }); // Brown porcelain insulators!
    const contactMat = new THREE.LineBasicMaterial({ color: 0x1e293b, transparent: true, opacity: 0.92 });
    const catenaryMat = new THREE.LineBasicMaterial({ color: 0x334155, transparent: true, opacity: 0.78 });
    const dropperMat = new THREE.LineBasicMaterial({ color: 0x475569, transparent: true, opacity: 0.65 });

    const contactYOff = RAIL_OHE.contactOffsetY;   // 5.4m above rail top
    const catenaryYOff = RAIL_OHE.catenaryOffsetY; // 6.3m above rail top
    const mastPositions = [];

    const step = RAIL_OHE.mastSpacing;
    const count = Math.floor(this.railCurveLen / step);
    const pt = new THREE.Vector3();
    const tn = new THREE.Vector3();

    for (let i = 0; i < count; i++) {
      const s = i * step + 10;
      const u = (s % this.railCurveLen) / this.railCurveLen;
      this.railCurve.getPointAt(u, pt);
      this.railCurve.getTangentAt(u, tn);
      // Skip masts inside Vyara double-track zone (uses twin-track portal gantries!)
      if (Math.abs(pt.x - DOUBLE_TRACK_SECTION.xMain) < 8 && pt.z > DOUBLE_TRACK_SECTION.zStart - 8 && pt.z < DOUBLE_TRACK_SECTION.zEnd + 8) {
        continue;
      }
      // Keep masts safely off ROB Flyover centre, highways, town roads & station canopies
      if (Math.abs(pt.z - ROB_FLYOVER.z) < 8 && Math.abs(pt.x - 111.4) < 12) continue;
      const hLen = Math.hypot(tn.x, tn.z) || 1;
      const tx = tn.x / hLen;
      const tz = tn.z / hLen;
      const rx = -tz;
      const rz = tx;
      // Place mast outside track envelope (3.1m side offset)
      const sideSign = (i % 2 === 0) ? 1 : 1; // Consistent outer side
      const mx = pt.x + rx * 3.1 * sideSign;
      const mz = pt.z + rz * 3.1 * sideSign;
      if (getHighwayInfo(mx, mz).dist < 11.4) continue;
      if (getTownRoadDist(mx, mz).dist < 5.6) continue;
      const tooCloseToPhatak = PHATAKS.some((ph) => Math.hypot(mx - ph.trackX, mz - ph.trackZ) < 12);
      if (tooCloseToPhatak) continue;
      const inStationPlat = RAILWAY_STATIONS.some((st) => Math.hypot(pt.x - st.trackX, pt.z - st.trackZ) < st.length * 0.48);
      if (inStationPlat) continue;

      mastPositions.push({
        mx, mz, tx: pt.x, tz: pt.z,
        y: getRailTopY(pt.x, pt.z),
        yaw: Math.atan2(tx, tz),
        dirSign: sideSign,
      });
    }
    this.oheMastCount = mastPositions.length;

    const dummy = new THREE.Object3D();
    if (mastPositions.length > 0) {
      const mastGeo = new THREE.BoxGeometry(0.24, 7.1, 0.24);
      const braceGeo = new THREE.BoxGeometry(3.45, 0.13, 0.13);
      const diagGeo = new THREE.BoxGeometry(3.2, 0.09, 0.09);
      const insulGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.42, 7).rotateZ(Math.PI * 0.5);

      const masts = new THREE.InstancedMesh(mastGeo, oheSteel, mastPositions.length);
      const topArms = new THREE.InstancedMesh(braceGeo, oheSteel, mastPositions.length);
      const diagArms = new THREE.InstancedMesh(diagGeo, oheSteel, mastPositions.length);
      const insuls = new THREE.InstancedMesh(insulGeo, insulMat, mastPositions.length);

      mastPositions.forEach((op, i) => {
        // Vertical H-beam mast
        dummy.position.set(op.mx, op.y + 3.5, op.mz);
        dummy.rotation.set(0, op.yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        masts.setMatrixAt(i, dummy.matrix);

        // Horizontal cantilever stay tube @ catenary height (6.3m)
        const midX = (op.mx + op.tx) * 0.5;
        const midZ = (op.mz + op.tz) * 0.5;
        dummy.position.set(midX, op.y + catenaryYOff, midZ);
        dummy.rotation.set(0, op.yaw, 0);
        dummy.updateMatrix();
        topArms.setMatrixAt(i, dummy.matrix);

        // Angled lower register arm sloping up toward track centre @ contact height (5.4m)
        dummy.position.set(midX, op.y + (contactYOff + 4.95) * 0.5, midZ);
        dummy.rotation.set(0, op.yaw, 0.28);
        dummy.updateMatrix();
        diagArms.setMatrixAt(i, dummy.matrix);

        // Brown ceramic suspension insulator near mast collar
        const ix = op.mx + (op.tx - op.mx) * 0.24;
        const iz = op.mz + (op.tz - op.mz) * 0.24;
        dummy.position.set(ix, op.y + catenaryYOff, iz);
        dummy.rotation.set(0, op.yaw, 0);
        dummy.updateMatrix();
        insuls.setMatrixAt(i, dummy.matrix);
      });
      this.scene.add(masts, topArms, diagArms, insuls);
    }

    // Twin-track Portal Gantries spanning across BOTH main & passing line through Vyara Junction!
    const portalZs = [-22, -4, 14, 34, 52, 72];
    this.portalGantryCount = portalZs.length;
    const pLegGeo = new THREE.BoxGeometry(0.32, 7.6, 0.32);
    const pBeamGeo = new THREE.BoxGeometry(DOUBLE_TRACK_SECTION.spacing + 6.4, 0.38, 0.36);
    const pLegs = new THREE.InstancedMesh(pLegGeo, oheSteel, portalZs.length * 2);
    const pBeams = new THREE.InstancedMesh(pBeamGeo, oheSteel, portalZs.length);
    const pMidX = DOUBLE_TRACK_SECTION.xMain + DOUBLE_TRACK_SECTION.spacing * 0.5;

    portalZs.forEach((pz, i) => {
      const py = getRailTopY(DOUBLE_TRACK_SECTION.xMain, pz);
      const legOff = DOUBLE_TRACK_SECTION.spacing * 0.5 + 3.0;
      [-legOff, legOff].forEach((lx, k) => {
        dummy.position.set(pMidX + lx, py + 3.7, pz);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        pLegs.setMatrixAt(i * 2 + k, dummy.matrix);
      });
      dummy.position.set(pMidX, py + 6.95, pz);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      pBeams.setMatrixAt(i, dummy.matrix);
    });
    this.scene.add(pLegs, pBeams);

    // Continuous merged LineSegments for main loop contact (+5.4m), catenary (+6.3m), and vertical droppers!
    const contactVerts = [];
    const catenaryVerts = [];
    const dropperVerts = [];
    const samples = this._railSamples;
    const n = samples.length;
    let dropAcc = 0;

    for (let i = 0; i < n; i++) {
      const a = samples[i];
      const b = samples[(i + 1) % n];
      const ay = getRailTopY(a.x, a.z);
      const by = getRailTopY(b.x, b.z);
      const stagA = Math.sin(i * 0.25) * RAIL_OHE.staggerAmp;
      const stagB = Math.sin((i + 1) * 0.25) * RAIL_OHE.staggerAmp;
      contactVerts.push(
        a.x + a.rx * stagA, ay + contactYOff, a.z + a.rz * stagA,
        b.x + b.rx * stagB, by + contactYOff, b.z + b.rz * stagB
      );
      catenaryVerts.push(
        a.x, ay + catenaryYOff, a.z,
        b.x, by + catenaryYOff, b.z
      );
      dropAcc += Math.hypot(b.x - a.x, b.z - a.z);
      if (dropAcc >= RAIL_OHE.dropperSpacing) {
        dropAcc = 0;
        dropperVerts.push(
          a.x + a.rx * stagA, ay + contactYOff, a.z + a.rz * stagA,
          a.x, ay + catenaryYOff, a.z
        );
      }
    }

    // Add 25 kV OHE wires over the double-track Vyara Junction passing line too!
    const dtPts = this._doubleTrackPts || [];
    for (let i = 0; i < dtPts.length - 1; i++) {
      const a = dtPts[i];
      const b = dtPts[i + 1];
      const ay = getRailTopY(a.x, a.z);
      const by = getRailTopY(b.x, b.z);
      contactVerts.push(a.x, ay + contactYOff, a.z, b.x, by + contactYOff, b.z);
      catenaryVerts.push(a.x, ay + catenaryYOff, a.z, b.x, by + catenaryYOff, b.z);
      if (i % 4 === 0) {
        dropperVerts.push(a.x, ay + contactYOff, a.z, a.x, ay + catenaryYOff, a.z);
      }
    }

    const mkLines = (verts, mat) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
      return new THREE.LineSegments(g, mat);
    };
    this.scene.add(
      mkLines(contactVerts, contactMat),
      mkLines(catenaryVerts, catenaryMat),
      mkLines(dropperVerts, dropperMat)
    );
  }

  // Whistle/speed boards ("W/L") before every crossing + live colour-light block signals!
  buildSignalsAndWhistleBoards() {
    const postMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.55, metalness: 0.65 });
    const wlMat = new THREE.MeshStandardMaterial({ map: createWhistleBoardTexture(), roughness: 0.45 });
    const darkBox = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.55 });
    const dummy = new THREE.Object3D();

    // Instanced "W/L" whistle boards ~38m ahead of each phatak!
    const wlSpots = [];
    const pt = new THREE.Vector3();
    const tn = new THREE.Vector3();
    PHATAKS.forEach((ph) => {
      [-38, 38].forEach((off) => {
        const s = ((ph.s + off) % this.railCurveLen + this.railCurveLen) % this.railCurveLen;
        this.railCurve.getPointAt(s / this.railCurveLen, pt);
        this.railCurve.getTangentAt(s / this.railCurveLen, tn);
        const hLen = Math.hypot(tn.x, tn.z) || 1;
        const rx = -tn.z / hLen;
        const rz = tn.x / hLen;
        const bx = pt.x + rx * 3.4;
        const bz = pt.z + rz * 3.4;
        if (getTownRoadDist(bx, bz).dist < 4.5) return;
        wlSpots.push({ x: bx, y: getRailHeightAt(pt.x, pt.z), z: bz, yaw: Math.atan2(tn.x, tn.z) });
      });
    });
    if (wlSpots.length > 0) {
      const pMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.06, 0.07, 2.3, 6), postMat, wlSpots.length);
      const bMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.85, 0.85, 0.08), wlMat, wlSpots.length);
      wlSpots.forEach((ws, i) => {
        dummy.position.set(ws.x, ws.y + 1.15, ws.z);
        dummy.rotation.set(0, ws.yaw, 0);
        dummy.updateMatrix();
        pMesh.setMatrixAt(i, dummy.matrix);
        dummy.position.set(ws.x, ws.y + 2.35, ws.z);
        dummy.updateMatrix();
        bMesh.setMatrixAt(i, dummy.matrix);
      });
      this.scene.add(pMesh, bMesh);
    }

    // Trackside colour-light block signals around loop (auto-switching Green / Amber / Red!)
    const signalCount = 8;
    for (let i = 0; i < signalCount; i++) {
      const s = (i / signalCount) * this.railCurveLen;
      this.railCurve.getPointAt(i / signalCount, pt);
      this.railCurve.getTangentAt(i / signalCount, tn);
      const hLen = Math.hypot(tn.x, tn.z) || 1;
      const rx = -tn.z / hLen;
      const rz = tn.x / hLen;
      const sx = pt.x - rx * 3.1;
      const sz = pt.z - rz * 3.1;
      const sy = getRailHeightAt(pt.x, pt.z);
      const yaw = Math.atan2(tn.x, tn.z);

      const g = new THREE.Group();
      g.position.set(sx, sy, sz);
      g.rotation.y = yaw;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 4.6, 6), postMat);
      pole.position.y = 2.3;
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.46, 1.25, 0.3), darkBox);
      head.position.y = 4.4;
      const rMat = new THREE.MeshBasicMaterial({ color: 0x3b0a0a });
      const aMat = new THREE.MeshBasicMaterial({ color: 0x422006 });
      const gMat = new THREE.MeshBasicMaterial({ color: 0x22c55e });
      const bR = new THREE.Mesh(new THREE.SphereGeometry(0.11, 7, 7), rMat);
      bR.position.set(0, 4.78, -0.16);
      const bA = new THREE.Mesh(new THREE.SphereGeometry(0.11, 7, 7), aMat);
      bA.position.set(0, 4.4, -0.16);
      const bG = new THREE.Mesh(new THREE.SphereGeometry(0.11, 7, 7), gMat);
      bG.position.set(0, 4.02, -0.16);
      g.add(pole, head, bR, bA, bG);
      this.scene.add(g);
      this.signals.push({ s, rMat, aMat, gMat });
    }
  }

  buildSteelTrussRailBridge() {
    const { x, z, deckY, halfSpan } = RAIL_BRIDGE;
    const g = new THREE.Group();
    g.position.set(x, 0, z);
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

    [-halfSpan * 0.85, halfSpan * 0.85].forEach((pz) => {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(6.0, 4.4, 2.6), conc);
      pier.position.set(0, deckY - 2.3, pz);
      g.add(pier);
    });

    // Raised Warren Steel Through-Truss (6.95m top beams -> clears 6.3m OHE catenary wire cleanly!)
    const trussH = 6.95;
    [-2.75, 2.75].forEach((sx) => {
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
    for (let bz = -14; bz <= 14; bz += 7) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.22, 0.24), steel);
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

      const addPlatform = (sideSign, length, includeOffice = false, extraOffset = 0) => {
        const px = sideSign * 6.0 + extraOffset;
        const pw = 6.8;
        const plat = new THREE.Mesh(new THREE.BoxGeometry(pw, 0.96, length), concMat);
        plat.position.set(px, 0.48, 0);
        plat.receiveShadow = true;
        grp.add(plat);

        // Yellow safety tactile line facing track
        const tac = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.99, length), yellowMat);
        tac.position.set(sideSign * 2.95 + extraOffset, 0.495, 0);
        grp.add(tac);

        // Corrugated canopy shelter & pillars
        const cLen = length * 0.62;
        const canopy = new THREE.Mesh(new THREE.BoxGeometry(pw - 0.8, 0.24, cLen), roofMat);
        canopy.position.set(px, 4.45, 0);
        canopy.castShadow = true;
        grp.add(canopy);
        [-cLen * 0.4, 0, cLen * 0.4].forEach((cz) => {
          const col = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 3.6, 8), darkSteel);
          col.position.set(px + sideSign * 0.8, 2.7, cz);
          grp.add(col);
        });

        // Platform benches
        [-8, 8].forEach((bz) => {
          const b = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.48, 3.0), woodMat);
          b.position.set(px + sideSign * 0.4, 1.2, bz);
          grp.add(b);
        });

        // Iconic yellow Indian Railways concrete nameboards
        const signTex = createRailwaySignTexture(st.name.replace(' Station', '').replace(' Halt', '').toUpperCase(), st.guName, st.code);
        const signMat = new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.42, emissive: 0x713f12, emissiveMap: signTex, emissiveIntensity: 0.18 });
        this.nightMaterials.push({ mat: signMat, day: 0.14, night: 0.85 });
        const bZ = length * 0.42;
        const board = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.75, 4.6), signMat);
        board.position.set(px, 2.75, bZ);
        const p1 = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.1, 0.18), darkSteel);
        p1.position.set(px, 1.8, bZ - 2.05);
        const p2 = p1.clone();
        p2.position.z = bZ + 2.05;
        grp.add(board, p1, p2);

        if (includeOffice) {
          const office = new THREE.Mesh(new THREE.BoxGeometry(3.4, 3.1, 8.6), wallMat);
          office.position.set(px + sideSign * 1.4, 2.5, -length * 0.25);
          office.castShadow = true;
          const kioskTex = createShopSignTexture(st.isMajor ? 'VYARA JUNCTION' : 'TEA & TICKETS', st.code, '#1e3a8a', '#facc15');
          const kioskSign = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.95, 5.4), new THREE.MeshStandardMaterial({ map: kioskTex, roughness: 0.42 }));
          kioskSign.position.set(px - sideSign * 0.35, 3.55, -length * 0.25);
          grp.add(office, kioskSign);
        }

        if (st.isMajor && sideSign === st.side) {
          const pt = new THREE.PointLight(0xffdfb0, 0, 42, 1.3);
          pt.position.set(px, 4.1, 0);
          grp.add(pt);
          this.nightLights.push({ light: pt, nightIntensity: 6.5 });
        }
      };

      // Primary platform (PF-1: west side at x=105.4 facing Station Avenue!)
      addPlatform(st.side, st.length, true, 0);

      // Vyara Junction extras: 2nd Platform EAST of double-track (x=122.2), wide FOB clearing OHE (+7.35m), Clock Tower!
      if (st.isMajor) {
        // With st.yaw ≈ -PI, cos(st.yaw) ≈ -1 -> local -4.8 is world +4.8 (east passing track @ x=116.2)!
        const sideTrackLocalX = Math.cos(st.yaw) >= 0 ? DOUBLE_TRACK_SECTION.spacing : -DOUBLE_TRACK_SECTION.spacing;
        addPlatform(-st.side, st.length - 2, false, sideTrackLocalX);

        const spanCenter = sideTrackLocalX * 0.5;
        const fobSpan = 19.8;
        const fobY = 7.35; // Clears 6.3m OHE catenary wire cleanly!
        const fobDeck = new THREE.Mesh(new THREE.BoxGeometry(fobSpan, 0.38, 3.4), darkSteel);
        fobDeck.position.set(spanCenter, fobY, 11.5);
        fobDeck.castShadow = true;
        const fobRoof = new THREE.Mesh(new THREE.BoxGeometry(fobSpan, 0.16, 3.6), roofMat);
        fobRoof.position.set(spanCenter, fobY + 2.6, 11.5);
        [-fobSpan * 0.45, fobSpan * 0.45].forEach((fx) => {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(0.5, fobY - 0.5, 2.8), darkSteel);
          leg.position.set(spanCenter + fx, (fobY - 0.5) * 0.5 + 0.5, 11.5);
          grp.add(leg);
        });
        [-1.6, 1.6].forEach((fz) => {
          const rail = new THREE.Mesh(new THREE.BoxGeometry(fobSpan - 0.2, 1.15, 0.12), roofMat);
          rail.position.set(spanCenter, fobY + 0.72, 11.5 + fz);
          grp.add(rail);
        });
        grp.add(fobDeck, fobRoof);

        // Iconic Clock Tower Entrance facing Station Avenue forecourt (west side, x≈100.6)
        const tower = new THREE.Mesh(new THREE.BoxGeometry(3.4, 9.2, 3.4), wallMat);
        tower.position.set(st.side * 10.8, 4.6, -15.5);
        tower.castShadow = true;
        const spire = new THREE.Mesh(new THREE.ConeGeometry(2.6, 2.6, 4), roofRed);
        spire.position.set(st.side * 10.8, 10.5, -15.5);
        spire.rotation.y = Math.PI * 0.25;
        const clock = new THREE.Mesh(new THREE.CircleGeometry(0.95, 16), new THREE.MeshBasicMaterial({ color: 0xfef9c3 }));
        clock.position.set(st.side * 12.54, 7.2, -15.5);
        clock.rotation.y = st.side * Math.PI * 0.5;
        grp.add(tower, spire, clock);
      }

      // Register solid rotated colliders for station platform edges/office/clock tower (aligned to st.yaw)
      if (this.colliders) {
        const sCos = Math.cos(st.yaw);
        const sSin = Math.sin(st.yaw);
        const toW = (lx, lz) => ({
          x: st.trackX + lx * sCos + lz * sSin,
          z: st.trackZ - lx * sSin + lz * sCos,
        });
        const pf1 = toW(st.side * 6.0, 0);
        this.colliders.push({ type: 'obb', x: pf1.x, z: pf1.z, hw: 3.4, hl: st.length * 0.5, rotY: st.yaw, minY: baseY, maxY: baseY + 1.1, category: 'building', label: `${st.id}_pf1` });
        const off1 = toW(st.side * 7.4, -st.length * 0.25);
        this.colliders.push({ type: 'obb', x: off1.x, z: off1.z, hw: 1.75, hl: 4.35, rotY: st.yaw, minY: baseY, maxY: baseY + 4.4, category: 'building', label: `${st.id}_office` });
        if (st.isMajor) {
          const sideTrackLocalX = Math.cos(st.yaw) >= 0 ? DOUBLE_TRACK_SECTION.spacing : -DOUBLE_TRACK_SECTION.spacing;
          const pf2 = toW(-st.side * 6.0 + sideTrackLocalX, 0);
          this.colliders.push({ type: 'obb', x: pf2.x, z: pf2.z, hw: 3.4, hl: (st.length - 2) * 0.5, rotY: st.yaw, minY: baseY, maxY: baseY + 1.1, category: 'building', label: `${st.id}_pf2` });
          const tow = toW(st.side * 10.8, -15.5);
          this.colliders.push({ type: 'obb', x: tow.x, z: tow.z, hw: 1.75, hl: 1.75, rotY: st.yaw, minY: baseY, maxY: baseY + 10, category: 'building', label: `${st.id}_clock` });
        }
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
      const barLen = Math.max(9.6, ph.roadWidth || 14.5);
      const grp = new THREE.Group();
      grp.position.set(ph.trackX, gy, ph.trackZ);
      grp.rotation.y = ph.railYaw;

      const arms = [];
      const lights = [];

      [-4.2, 4.2].forEach((sideX) => {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.45, 2.6, 0.45), postMat);
        post.position.set(sideX, 1.3, barLen * 0.52);
        grp.add(post);

        const pivot = new THREE.Group();
        pivot.position.set(sideX, 1.35, barLen * 0.52);
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.22, barLen), armMat);
        bar.position.set(0, 0, -barLen * 0.5);
        pivot.add(bar);
        grp.add(pivot);
        arms.push(pivot);

        const beaconMat = new THREE.MeshBasicMaterial({ color: 0x450a0a });
        const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 10), beaconMat);
        beacon.position.set(sideX, 2.9, barLen * 0.52);
        grp.add(beacon);
        lights.push(beaconMat);
      });

      const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.7, 2.8), cabinMat);
      cabin.position.set(-7.6, 1.35, -barLen * 0.56 - 2.0);
      const cRoof = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.28, 3.2), roofMat);
      cRoof.position.set(-7.6, 2.82, -barLen * 0.56 - 2.0);
      grp.add(cabin, cRoof);

      this.scene.add(grp);
      const phRec = {
        ...ph,
        arms,
        lights,
        angle: 1.38,
        closed: false,
      };
      this.phataks.push(phRec);

      if (this.colliders) {
        const pCos = Math.cos(ph.railYaw);
        const pSin = Math.sin(ph.railYaw);
        const toW = (lx, lz) => ({
          x: ph.trackX + lx * pCos + lz * pSin,
          z: ph.trackZ - lx * pSin + lz * pCos,
        });
        // Gate cabin (always solid)
        const cabW = toW(-7.6, -barLen * 0.56 - 2.0);
        this.colliders.push({ type: 'obb', x: cabW.x, z: cabW.z, hw: 1.3, hl: 1.5, rotY: ph.railYaw, minY: gy, maxY: gy + 3.0, category: 'building', label: `${ph.id}_cabin` });
        // Side posts (always solid, outside driving lane edges!)
        [-4.2, 4.2].forEach((sideX) => {
          const postW = toW(sideX, barLen * 0.52);
          this.colliders.push({ type: 'circle', x: postW.x, z: postW.z, r: 0.34, minY: gy, maxY: gy + 3.0, category: 'pillar', label: `${ph.id}_post` });
          // Dynamic boom barrier OBB active ONLY while lowered/closing!
          const barW = toW(sideX, 0);
          this.colliders.push({
            type: 'obb',
            x: barW.x,
            z: barW.z,
            hw: 0.32,
            hl: barLen * 0.5,
            rotY: ph.railYaw,
            minY: gy,
            maxY: gy + 2.2,
            category: 'phatak',
            activeFn: () => phRec.closed || phRec.angle < 1.1,
            label: `${ph.id}_barrier`,
          });
        });
      }
    });
  }

  // Live Indian Railways WAP-7 Electric Locomotive + 6 Red-Silver LHB Passenger Coaches!
  buildExpressTrain() {
    const locoSideMat = new THREE.MeshStandardMaterial({ map: createWap7SideTexture(), roughness: 0.3, metalness: 0.32 });
    const locoFrontMat = new THREE.MeshStandardMaterial({ map: createWap7FrontTexture(), roughness: 0.3, metalness: 0.28 });
    const coachMat = new THREE.MeshStandardMaterial({ map: createLhbSideTexture(), roughness: 0.38, metalness: 0.26 });
    const redMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.42, metalness: 0.25 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.62 });
    const bogieMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.85 });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.35, metalness: 0.8 });
    const pantoArmMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.4, metalness: 0.6 });
    const doorMat = new THREE.MeshStandardMaterial({ color: 0x7f1d1d, roughness: 0.42, metalness: 0.3 });
    const gangwayMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.92 });
    const tailXMat = new THREE.MeshStandardMaterial({ map: createTailXTexture(), roughness: 0.45 });
    this.tailLampMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });

    const winGlass = new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: 0xfde68a,
      emissiveIntensity: 0.28,
      transparent: true,
      opacity: 0.44,
      roughness: 0.14,
      metalness: 0.55,
    });
    this.nightMaterials.push({ mat: winGlass, day: 0.18, night: 1.3 });

    const headBeamMat = new THREE.MeshBasicMaterial({
      color: 0xfffce8,
      transparent: true,
      opacity: 0.18,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });

    // Locomotive + 6 LHB Passenger Coaches (exact 12.1m centre spacing = connected vestibule gangways!)
    const offsets = [0, 12.2, 24.3, 36.4, 48.5, 60.6, 72.7];
    offsets.forEach((off, idx) => {
      const car = new THREE.Group();
      const isLoco = idx === 0;
      const isLast = idx === offsets.length - 1;
      const bodyLen = isLoco ? 11.4 : 11.5;
      const bodyH = isLoco ? 3.25 : 3.05;
      const bodyW = 3.0;
      const wheelSets = [];
      const doors = [];

      const body = new THREE.Mesh(
        new THREE.BoxGeometry(bodyW, bodyH, bodyLen),
        isLoco
          ? [locoSideMat, locoSideMat, roofMat, bogieMat, locoFrontMat, locoFrontMat]
          : [coachMat, coachMat, roofMat, bogieMat, isLast ? tailXMat : redMat, redMat]
      );
      body.position.y = 2.15;
      body.castShadow = false;
      car.add(body);

      // Detailed bogies + spinning wheelsets!
      [-3.5, 3.5].forEach((bz) => {
        const bogie = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.56, 2.3), bogieMat);
        bogie.position.set(0, 0.54, bz);
        car.add(bogie);
        [-0.78, 0.78].forEach((wz) => {
          const axle = new THREE.Group();
          axle.position.set(0, 0.4, bz + wz);
          const wMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 1.92, 10).rotateZ(Math.PI * 0.5), steelMat);
          axle.add(wMesh);
          car.add(axle);
          wheelSets.push(axle);
        });
      });

      // Dark rubber vestibule gangway bellows connecting loco/coaches
      if (!isLast) {
        const gangway = new THREE.Mesh(new THREE.BoxGeometry(2.05, 2.35, 0.86), gangwayMat);
        gangway.position.set(0, 2.05, -bodyLen * 0.5 - 0.36);
        car.add(gangway);
      }

      if (isLoco) {
        // Sloped cowcatcher & buffer couplers
        const catcher = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.55, 0.72), bogieMat);
        catcher.position.set(0, 0.62, 5.88);
        catcher.rotation.x = 0.42;
        [-0.9, 0.9].forEach((bx) => {
          const buf = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.55, 8).rotateX(Math.PI * 0.5), steelMat);
          buf.position.set(bx, 0.95, 5.88);
          car.add(buf);
        });
        car.add(catcher);

        // Twin bright LED headlights (top cab + lower dual lamps) + additive light cone!
        const ledMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
        const topLamp = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.12, 10).rotateX(Math.PI / 2), ledMat);
        topLamp.position.set(0, 3.42, 5.74);
        [-0.85, 0.85].forEach((lx) => {
          const lowLamp = new THREE.Mesh(new THREE.CircleGeometry(0.18, 10), ledMat);
          lowLamp.position.set(lx, 1.38, 5.74);
          car.add(lowLamp);
        });
        const beam = new THREE.Mesh(new THREE.ConeGeometry(2.6, 22, 10, 1, true).rotateX(Math.PI * 0.5), headBeamMat);
        beam.position.set(0, 1.65, 16.5);
        car.add(topLamp, beam);

        // Raised High-Reach Diamond Pantograph riding RIGHT AT contact wire (+5.4m above rail top!)
        // Note: loco car root sits at railHeight + 0.14 => target Y in car-local = 0.11 + 5.4 = 5.51m!
        const pantoBaseY = 3.78;
        const pantoTopY = RAIL_OHE.contactOffsetY + 0.11; // Exact match to contact wire height!
        const pantoGrp = new THREE.Group();
        pantoGrp.position.set(0, 0, -2.0);
        const frame = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.18, 1.6), bogieMat);
        frame.position.y = pantoBaseY;
        pantoGrp.add(frame);
        // Diamond knee arms reaching up cleanly to carbon collector bar
        const lowerArm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.05, 0.1), pantoArmMat);
        lowerArm.position.set(0, pantoBaseY + 0.45, -0.35);
        lowerArm.rotation.x = 0.58;
        const upperArm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.05, 0.1), pantoArmMat);
        upperArm.position.set(0, pantoTopY - 0.45, -0.35);
        upperArm.rotation.x = -0.58;
        const lowerArmR = lowerArm.clone(); lowerArmR.position.x = 0.36;
        const upperArmR = upperArm.clone(); upperArmR.position.x = 0.36;
        lowerArm.position.x = -0.36; upperArm.position.x = -0.36;
        // Carbon graphite collector bow strip gliding directly beneath the contact wire
        const collector = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.08, 0.22), bogieMat);
        collector.position.set(0, pantoTopY - 0.04, 0);
        // Blue-white occasional pantograph arc spark flash!
        this.pantoSparkMesh = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.38, 1),
          new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false })
        );
        this.pantoSparkMesh.position.set(0, pantoTopY + 0.02, 0);
        this.pantoSparkMesh.visible = false;
        pantoGrp.add(lowerArm, upperArm, lowerArmR, upperArmR, collector, this.pantoSparkMesh);
        car.add(pantoGrp);
      } else {
        // Lit semi-transparent coach window strip
        [-1.51, 1.51].forEach((wx) => {
          const strip = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.78, bodyLen - 2.6), winGlass);
          strip.position.set(wx, 2.52, 0);
          car.add(strip);

          // Sliding platform-side passenger doors near both ends of every coach
          [-4.75, 4.75].forEach((dz) => {
            const dLeft = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.95, 0.48), doorMat);
            dLeft.position.set(wx, 1.85, dz - 0.24);
            const dRight = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.95, 0.48), doorMat);
            dRight.position.set(wx, 1.85, dz + 0.24);
            car.add(dLeft, dRight);
            doors.push({ dLeft, dRight, baseZ: dz, side: Math.sign(wx) });
          });
        });

        // Subtle seated rider shapes inside windows (lightweight!)
        const riderMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85 });
        for (let rz = -3.4; rz <= 3.4; rz += 2.25) {
          [-0.86, 0.86].forEach((rx) => {
            const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 6, 6), riderMat);
            head.position.set(rx, 2.52, rz);
            const torso = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.56, 0.34), riderMat);
            torso.position.set(rx, 2.1, rz);
            car.add(head, torso);
          });
        }

        // Rear blinking red tail lamp ("LV" / "X" board already on texture!)
        if (isLast) {
          const tailLamp = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), this.tailLampMat);
          tailLamp.position.set(0, 1.45, -bodyLen * 0.5 - 0.1);
          car.add(tailLamp);
        }
      }

      this.scene.add(car);
      this.trainState.cars.push({ mesh: car, offset: off, isLoco, wheelSets, doors });
      this.trainState.carAnchors.push({ x: 0, y: 0, z: 0, yaw: 0, isLoco });
    });
  }

  // Parked white-blue MEMU / Vande Bharat–style electric train resting cleanly on Vyara Junction Track 2!
  buildParkedVandeBharat() {
    const xPos = DOUBLE_TRACK_SECTION.xMain + DOUBLE_TRACK_SECTION.spacing;
    const zCenter = 26;
    const baseY = getRailHeightAt(xPos, zCenter) + 0.14;
    const grp = new THREE.Group();
    grp.position.set(xPos, baseY, zCenter);

    const sideMat = new THREE.MeshStandardMaterial({ map: createVandeBharatSideTexture(), roughness: 0.24, metalness: 0.42 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.24, metalness: 0.35 });
    const blueMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.28, metalness: 0.3 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.3 });
    const winLit = new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      emissive: 0xbae6fd,
      emissiveIntensity: 0.48,
      roughness: 0.14,
      metalness: 0.5,
    });
    this.nightMaterials.push({ mat: winLit, day: 0.2, night: 1.25 });

    [-11.8, 0, 11.8].forEach((cz, idx) => {
      const cGrp = new THREE.Group();
      cGrp.position.set(0, 0, cz);
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(2.92, 2.95, 11.1),
        [sideMat, sideMat, whiteMat, darkMat, whiteMat, whiteMat]
      );
      body.position.y = 2.0;
      const bogie = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.55, 8.6), darkMat);
      bogie.position.y = 0.5;
      cGrp.add(body, bogie);

      // Sleek aerodynamic nose cones on both ends
      if (idx === 0 || idx === 2) {
        const dir = idx === 2 ? 1 : -1;
        const nose = new THREE.Mesh(new THREE.BoxGeometry(2.8, 2.05, 1.8), whiteMat);
        nose.position.set(0, 1.55, dir * 6.2);
        nose.rotation.x = dir * 0.28;
        const strip = new THREE.Mesh(new THREE.BoxGeometry(2.84, 0.42, 1.9), blueMat);
        strip.position.set(0, 1.15, dir * 6.25);
        const lamp = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.22, 0.12), new THREE.MeshBasicMaterial({ color: idx === 2 ? 0xfefce8 : 0xef4444 }));
        lamp.position.set(0, 1.0, dir * 7.12);
        cGrp.add(nose, strip, lamp);
      } else {
        // Middle car lowered pantograph resting neatly under the portal wire
        const p = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.55, 1.8), darkMat);
        p.position.y = 3.72;
        cGrp.add(p);
      }
      // Subtle lit window highlight strip
      [-1.47, 1.47].forEach((wx) => {
        const ws = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.72, 9.6), winLit);
        ws.position.set(wx, 2.38, 0);
        cGrp.add(ws);
      });
      grp.add(cGrp);
    });

    this.scene.add(grp);
  }

  // Lightweight deck elevation lookup so 3rd-person camera avoids sitting inside the solid Metro viaduct slab!
  sampleMetroDeckY(x, z) {
    const pts = this.metroPoints;
    if (!pts || pts.length === 0) return null;
    let bestSq = 49; // Only within 7m of viaduct centerline
    let bestY = null;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const dx = x - p.x;
      const dz = z - p.z;
      const dSq = dx * dx + dz * dz;
      if (dSq < bestSq) {
        bestSq = dSq;
        bestY = p.y;
      }
    }
    return bestY;
  }

  buildMetroViaduct() {
    // 100% bulletproof closed BoxGeometry / InstancedMesh viaduct built directly from shared this.metroCurve!
    // Every face has outward normals — 100% solid from underneath, sides, and above (never back-face culled!).
    const conc = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.78 });
    const girderMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.82 });
    const deckTopMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.88 });
    const ballastMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.94 });
    const railMat = new THREE.MeshStandardMaterial({ color: 0xdbeafe, roughness: 0.25, metalness: 0.88 });
    const sleeperMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.92 });
    const cyanStripe = new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      emissive: 0x06b6d4,
      emissiveIntensity: 0.42,
      roughness: 0.28,
    });
    this.nightMaterials.push({ mat: cyanStripe, day: 0.22, night: 1.45 });

    const curve = this.metroCurve;
    const L = this.metroCurveLen;
    const segCount = Math.max(120, Math.round(L / 4.8));
    const overlap = 0.24; // Eliminates any hairline cracks on curves!

    // Helper: check if arc-length s falls along a station platform side so we leave boarding gap open
    const getOpenStationSide = (sMid) => {
      for (let k = 0; k < METRO_STATIONS.length; k++) {
        const ms = METRO_STATIONS[k];
        if (Math.abs(shortestCircularDist(sMid, ms.s, L)) < 14.5) {
          return ms.side;
        }
      }
      return 0;
    };

    const deckMats = [];
    const girderMats = [];
    const ballastMats = [];
    const railMats = [];
    const parapetMats = [];
    const cyanMats = [];
    const sleeperMats = [];

    const pA = new THREE.Vector3();
    const pB = new THREE.Vector3();
    const mid = new THREE.Vector3();
    const localObj = new THREE.Object3D();
    localObj.rotation.order = 'YXZ';
    const childObj = new THREE.Object3D();
    const composed = new THREE.Matrix4();

    const addPart = (list, lx, ly, lz, sx, sy, sz) => {
      childObj.position.set(lx, ly, lz);
      childObj.rotation.set(0, 0, 0);
      childObj.scale.set(sx, sy, sz);
      childObj.updateMatrix();
      composed.multiplyMatrices(localObj.matrix, childObj.matrix);
      list.push(composed.clone());
    };

    for (let i = 0; i < segCount; i++) {
      const u0 = i / segCount;
      const u1 = ((i + 1) % segCount) / segCount;
      curve.getPointAt(u0, pA);
      curve.getPointAt(u1, pB);
      if (!Number.isFinite(pA.x) || !Number.isFinite(pA.y) || !Number.isFinite(pB.x) || !Number.isFinite(pB.y)) continue;

      mid.addVectors(pA, pB).multiplyScalar(0.5);
      const dx = pB.x - pA.x;
      const dy = pB.y - pA.y;
      const dz = pB.z - pA.z;
      const horizLen = Math.hypot(dx, dz) || 1;
      const fullLen = Math.hypot(dx, dy, dz) || 1;
      const yaw = Math.atan2(dx, dz);
      const pitch = -Math.atan2(dy, horizLen);
      const spanLen = fullLen + overlap;

      localObj.position.copy(mid);
      localObj.rotation.set(pitch, yaw, 0);
      localObj.scale.set(1, 1, 1);
      localObj.updateMatrix();

      // Vertical stack flush relative to deckTopY = mid.y (rail top sits at mid.y + 0.25!):
      // Box-Girder Belly: y = -1.14 .. -0.52 (sits squarely ON T-pillar cross-beam cap!)
      addPart(girderMats, 0, -0.83, 0, 4.4, 0.62, spanLen);
      // Main Concrete Deck Slab: y = -0.56 .. 0.00 (7.2m wide, 0.56m thick, all 6 faces solid!)
      addPart(deckMats, 0, -0.28, 0, 7.2, 0.56, spanLen);
      // Dark Track Bed Strip: y = 0.00 .. +0.12
      addPart(ballastMats, 0, 0.06, 0, 3.3, 0.12, spanLen);
      // Twin Metallic Steel Rails (top at exact deckTopY + 0.25!)
      addPart(railMats, -0.72, 0.18, 0, 0.18, 0.14, spanLen);
      addPart(railMats, 0.72, 0.18, 0, 0.18, 0.14, spanLen);

      // Concrete sleeper ties every ~2.4m (2 per 4.8m span)
      addPart(sleeperMats, 0, 0.12, -fullLen * 0.25, 2.35, 0.08, 0.28);
      addPart(sleeperMats, 0, 0.12, fullLen * 0.25, 2.35, 0.08, 0.28);

      // Solid Left & Right Concrete Parapet Walls + glowing cyan outer accent strip!
      const sMid = ((i + 0.5) / segCount) * L;
      const openSide = getOpenStationSide(sMid);
      if (openSide !== -1) {
        addPart(parapetMats, -3.42, 0.56, 0, 0.36, 1.12, spanLen);
        addPart(cyanMats, -3.64, 0.44, 0, 0.14, 0.34, spanLen);
      }
      if (openSide !== 1) {
        addPart(parapetMats, 3.42, 0.56, 0, 0.36, 1.12, spanLen);
        addPart(cyanMats, 3.64, 0.44, 0, 0.14, 0.34, spanLen);
      }
    }

    const buildInst = (matrices, mat, castShadow = false) => {
      if (matrices.length === 0) return null;
      const geo = new THREE.BoxGeometry(1, 1, 1);
      geo.computeBoundingSphere();
      const mesh = new THREE.InstancedMesh(geo, mat, matrices.length);
      for (let i = 0; i < matrices.length; i++) {
        mesh.setMatrixAt(i, matrices[i]);
      }
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
      mesh.frustumCulled = false; // NEVER disappear when looking up from underneath!
      mesh.castShadow = castShadow;
      mesh.receiveShadow = true;
      this.scene.add(mesh);
      return mesh;
    };

    buildInst(girderMats, girderMat, true);
    buildInst(deckMats, deckTopMat, true);
    buildInst(ballastMats, ballastMat, false);
    buildInst(railMats, railMat, false);
    buildInst(sleeperMats, sleeperMat, false);
    buildInst(parapetMats, conc, false);
    buildInst(cyanMats, cyanStripe, false);

    this.metroDeckSpanCount = deckMats.length;
    this.metroRailCount = railMats.length;

    // White Concrete T-Shaped Pillars flush under girder belly (strictly OFF road lanes!)
    const pillarSpots = [];
    const lm = WORLD_CONFIG.landmarks;
    const pillarStep = 30;
    const pCount = Math.max(24, Math.round(L / pillarStep));
    const tmpP = new THREE.Vector3();
    const tmpT = new THREE.Vector3();
    for (let i = 0; i < pCount; i++) {
      const u = i / pCount;
      curve.getPointAt(u, tmpP);
      curve.getTangentAt(u, tmpT);
      const hd = getHighwayInfo(tmpP.x, tmpP.z).dist;
      const td = getTownRoadDist(tmpP.x, tmpP.z).dist;
      const rd = getRailDist(tmpP.x, tmpP.z);
      const clearOfToll = Math.hypot(tmpP.x - lm.tollPlaza.x, tmpP.z - lm.tollPlaza.z) > 19;
      const clearOfGarage = !lm.customGarage || Math.hypot(tmpP.x - lm.customGarage.x, tmpP.z - lm.customGarage.z) > 15;
      const clearOfDhaba = Math.hypot(tmpP.x - lm.dhabaEast.x, tmpP.z - lm.dhabaEast.z) > 13 && Math.hypot(tmpP.x - lm.dhabaWest.x, tmpP.z - lm.dhabaWest.z) > 13;
      if (hd >= 11.4 && td >= 6.0 && rd >= 4.4 && clearOfToll && clearOfGarage && clearOfDhaba) {
        const gy = sampleHeight(tmpP.x, tmpP.z, false);
        const capTopY = tmpP.y - 1.12; // Flush with underside of Box-Girder Belly (-1.14 .. -0.52)!
        const capBottomY = capTopY - 0.85;
        const baseBottomY = Math.min(gy - 2.0, -2.5); // Buried deep into sloped Tapi Plains terrain!
        const stemH = capBottomY - baseBottomY;
        if (stemH > 2.2) {
          pillarSpots.push({
            x: tmpP.x,
            z: tmpP.z,
            baseBottomY,
            stemH,
            capTopY,
            deckY: tmpP.y,
            yaw: Math.atan2(tmpT.x, tmpT.z),
          });
        }
      }
    }

    pillarSpots.forEach((ps) => {
      const pGrp = new THREE.Group();
      pGrp.position.set(ps.x, 0, ps.z);
      pGrp.rotation.y = ps.yaw;
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 1.12, ps.stemH, 10), conc);
      col.position.y = ps.baseBottomY + ps.stemH * 0.5;
      col.castShadow = true;
      col.receiveShadow = true;
      // Wide T-pillar cross-beam cap resting squarely underneath the concrete box-girder belly!
      const cap = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.85, 2.2), conc);
      cap.position.y = ps.capTopY - 0.425;
      cap.castShadow = true;
      pGrp.add(col, cap);
      this.scene.add(pGrp);
      // Ground-level stem collider ONLY — cars, trucks & buses pass freely under the elevated deck!
      if (this.colliders) {
        this.colliders.push({
          type: 'circle',
          x: ps.x,
          z: ps.z,
          r: 1.1,
          minY: ps.baseBottomY,
          maxY: ps.capTopY,
          category: 'pillar',
          label: 'metro_tpillar',
        });
      }
    });
    this.metroPillarCount = pillarSpots.length;

    // Build all 3 dramatic Metro Bridges ("Pul") anchored squarely onto the solid viaduct deck!
    this.buildMetroBridges();
  }

  buildMetroBridges() {
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.36, metalness: 0.25 });
    const steelBlue = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.35, metalness: 0.62 });
    const darkSteel = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.72 });
    const cyanGlow = new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      emissive: 0x06b6d4,
      emissiveIntensity: 0.45,
      roughness: 0.25,
    });
    this.nightMaterials.push({ mat: cyanGlow, day: 0.28, night: 1.65 });
    const cableMat = new THREE.LineBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.95 });

    const tmpP = new THREE.Vector3();
    const tmpT = new THREE.Vector3();

    METRO_BRIDGES.forEach((mb) => {
      const u = Math.max(0, Math.min(1, (mb.s || 0) / this.metroCurveLen));
      this.metroCurve.getPointAt(u, tmpP);
      this.metroCurve.getTangentAt(u, tmpT);
      const deckY = tmpP.y;
      const yaw = Math.atan2(tmpT.x, tmpT.z);
      const gy = Math.min(sampleHeight(tmpP.x, tmpP.z, false), -1.5);
      const grp = new THREE.Group();
      grp.position.set(tmpP.x, 0, tmpP.z);
      grp.rotation.y = yaw;

      // Glowing cyan/white edge LED trim strips anchored along both sides of the bridge deck!
      [-3.72, 3.72].forEach((sx) => {
        const strip = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.32, mb.halfLen * 2), cyanGlow);
        strip.position.set(sx, deckY + 0.14, 0);
        grp.add(strip);
      });

      if (mb.kind === 'cable_stayed') {
        // 1. Dramatic River Cable-Stayed Metro Pul: Twin white A-frame pylons + taut diagonal stay cables!
        const pylonH = 22.5;
        const stayVerts = [];
        [-14, 14].forEach((pz) => {
          const baseY = gy - 2.0;
          const totalH = (deckY + pylonH) - baseY;
          [-3.95, 3.95].forEach((lx) => {
            const leg = new THREE.Mesh(new THREE.BoxGeometry(0.95, totalH + 1.2, 1.1), whiteMat);
            leg.position.set(lx * 0.64, baseY + totalH * 0.5, pz);
            leg.rotation.z = Math.sign(lx) * 0.125;
            grp.add(leg);
          });
          const crossHi = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.95, 1.05), whiteMat);
          crossHi.position.set(0, deckY + pylonH - 2.4, pz);
          const crossMid = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.9, 1.15), whiteMat);
          crossMid.position.set(0, deckY + 7.2, pz);
          const crownGlow = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.4, 1.0), cyanGlow);
          crownGlow.position.set(0, deckY + pylonH + 0.15, pz);
          grp.add(crossHi, crossMid, crownGlow);

          [-3.55, 3.55].forEach((sideX) => {
            for (let k = 1; k <= 5; k++) {
              const anchorZ = pz + (pz < 0 ? 1 : -1) * (k * 2.55);
              const outerZ = pz + (pz < 0 ? -1 : 1) * (k * 2.25);
              const topY = deckY + pylonH - 1.2 - k * 1.1;
              stayVerts.push(sideX * 0.48, topY, pz, sideX, deckY + 0.35, anchorZ);
              stayVerts.push(sideX * 0.48, topY, pz, sideX, deckY + 0.35, outerZ);
            }
          });
        });
        const stayGeo = new THREE.BufferGeometry();
        stayGeo.setAttribute('position', new THREE.Float32BufferAttribute(stayVerts, 3));
        stayGeo.computeBoundingSphere();
        const stayLines = new THREE.LineSegments(stayGeo, cableMat);
        stayLines.frustumCulled = false;
        grp.add(stayLines);
      } else if (mb.kind === 'bowstring') {
        // 2. NH-53 Steel Bowstring Arch Metro Pul soaring cleanly above NH-53 & rail OHE!
        const archH = 10.6;
        const span = mb.halfLen * 1.95;
        const segs = 12;
        const hangerVerts = [];
        [-3.72, 3.72].forEach((sx) => {
          for (let i = 0; i < segs; i++) {
            const u0 = (i / segs) * 2 - 1;
            const u1 = ((i + 1) / segs) * 2 - 1;
            const z0 = u0 * span * 0.5;
            const z1 = u1 * span * 0.5;
            const y0 = deckY + archH * (1 - u0 * u0);
            const y1 = deckY + archH * (1 - u1 * u1);
            const len = Math.hypot(z1 - z0, y1 - y0);
            const rib = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.78, len + 0.16), steelBlue);
            rib.position.set(sx, (y0 + y1) * 0.5, (z0 + z1) * 0.5);
            rib.rotation.x = -Math.atan2(y1 - y0, z1 - z0);
            grp.add(rib);
            if (i > 0) {
              hangerVerts.push(sx, deckY + 0.1, z0, sx, y0, z0);
            }
          }
          const girder = new THREE.Mesh(new THREE.BoxGeometry(0.48, 1.55, span + 1.6), darkSteel);
          girder.position.set(sx, deckY - 0.15, 0);
          grp.add(girder);
        });
        [-10, -4, 4, 10].forEach((bz) => {
          const uB = bz / (span * 0.5);
          const ay = deckY + archH * (1 - uB * uB);
          const br = new THREE.Mesh(new THREE.BoxGeometry(7.8, 0.4, 0.48), steelBlue);
          br.position.set(0, ay, bz);
          grp.add(br);
        });
        const hGeo = new THREE.BufferGeometry();
        hGeo.setAttribute('position', new THREE.Float32BufferAttribute(hangerVerts, 3));
        hGeo.computeBoundingSphere();
        const hLines = new THREE.LineSegments(hGeo, cableMat);
        hLines.frustumCulled = false;
        grp.add(hLines);
      } else {
        // 3. GIDC Industrial Approach Metro Pul: heavy steel side-truss girders + cyan-trimmed portal frames!
        const span = mb.halfLen * 2.05;
        [-3.72, 3.72].forEach((sx) => {
          const topChord = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.46, span), steelBlue);
          topChord.position.set(sx, deckY + 1.65, 0);
          const botChord = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.25, span), darkSteel);
          botChord.position.set(sx, deckY - 0.25, 0);
          grp.add(topChord, botChord);
          for (let dz = -span * 0.45; dz <= span * 0.45; dz += 4.5) {
            const post = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.75, 0.28), steelBlue);
            post.position.set(sx, deckY + 0.85, dz);
            grp.add(post);
          }
        });
        [-13, 0, 13].forEach((pz) => {
          const pColL = new THREE.Mesh(new THREE.BoxGeometry(0.5, 5.6, 0.5), steelBlue);
          pColL.position.set(-3.8, deckY + 2.75, pz);
          const pColR = pColL.clone();
          pColR.position.x = 3.8;
          const beam = new THREE.Mesh(new THREE.BoxGeometry(8.1, 0.56, 0.52), darkSteel);
          beam.position.set(0, deckY + 5.45, pz);
          const light = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.16, 0.28), cyanGlow);
          light.position.set(0, deckY + 5.14, pz);
          grp.add(pColL, pColR, beam, light);
        });
      }

      this.scene.add(grp);
    });
    this.metroBridgeCount = METRO_BRIDGES.length;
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

    const tmpP = new THREE.Vector3();
    const tmpT = new THREE.Vector3();

    METRO_STATIONS.forEach((ms) => {
      const u = Math.max(0, Math.min(1, (ms.s || 0) / this.metroCurveLen));
      this.metroCurve.getPointAt(u, tmpP);
      this.metroCurve.getTangentAt(u, tmpT);
      const deckY = tmpP.y;
      const yaw = Math.atan2(tmpT.x, tmpT.z);
      const groundY = Math.max(0, sampleHeight(tmpP.x + ms.rx * 5.2, tmpP.z + ms.rz * 5.2, false));
      ms.deckY = deckY;
      ms.trackX = tmpP.x;
      ms.trackZ = tmpP.z;
      ms.yaw = yaw;

      const grp = new THREE.Group();
      grp.position.set(tmpP.x, deckY, tmpP.z);
      grp.rotation.y = yaw;

      // Flush platform deck meeting the viaduct slab edge cleanly (open boarding gap on ms.side!)
      const px = ms.side * 4.5;
      const plat = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.96, 29), conc);
      plat.position.set(px, 0.2, 0);
      const yellowLine = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.99, 29), yellowMat);
      yellowLine.position.set(ms.side * 2.45, 0.215, 0);
      grp.add(plat, yellowLine);

      const canopy = new THREE.Mesh(new THREE.BoxGeometry(9.8, 0.22, 25), glassCanopy);
      canopy.position.set(ms.side * 1.6, 5.05, 0);
      grp.add(canopy);
      [-10, 0, 10].forEach((cz) => {
        const rib = new THREE.Mesh(new THREE.BoxGeometry(10.0, 0.3, 0.3), steel);
        rib.position.set(ms.side * 1.6, 5.0, cz);
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 4.4, 8), steel);
        col.position.set(ms.side * 5.8, 2.8, cz);
        grp.add(rib, col);
      });

      const sTex = createMetroSignTexture(ms.short);
      const sMat = new THREE.MeshStandardMaterial({ map: sTex, roughness: 0.3, emissive: 0x0ea5e9, emissiveMap: sTex, emissiveIntensity: 0.5 });
      this.nightMaterials.push({ mat: sMat, day: 0.28, night: 1.4 });
      const sign = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.85, 7.8), sMat);
      sign.position.set(ms.side * 6.75, 4.5, 0);
      grp.add(sign);

      // Solid descending staircase connecting platform down to ground level!
      const dropH = Math.max(4.0, deckY - groundY);
      const stairLen = Math.hypot(dropH, 11.2);
      const stair = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.48, stairLen), conc);
      stair.position.set(px + ms.side * 1.25, -dropH * 0.5, 19.8);
      stair.rotation.x = Math.atan2(dropH, 11.2);
      grp.add(stair);

      if (this.colliders) {
        const mCos = Math.cos(yaw);
        const mSin = Math.sin(yaw);
        const toW = (lx, lz) => ({
          x: tmpP.x + lx * mCos + lz * mSin,
          z: tmpP.z - lx * mSin + lz * mCos,
        });
        const stairBot = toW(px + ms.side * 1.25, 25.0);
        this.colliders.push({ type: 'obb', x: stairBot.x, z: stairBot.z, hw: 1.25, hl: 1.6, rotY: yaw, minY: groundY, maxY: groundY + 3.2, category: 'building', label: `${ms.id}_stair_base` });
        [-10, 0, 10].forEach((cz) => {
          const cw = toW(ms.side * 5.8, cz);
          this.colliders.push({ type: 'circle', x: cw.x, z: cw.z, r: 0.28, minY: deckY, maxY: deckY + 5.0, category: 'pillar', label: `${ms.id}_col` });
        });
      }

      this.scene.add(grp);
    });
  }

  buildMetroTrain() {
    const silverMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.22, metalness: 0.72 });
    const cyanMat = new THREE.MeshStandardMaterial({ color: 0x06b6d4, roughness: 0.26, emissive: 0x0891b2, emissiveIntensity: 0.35 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.28 });
    const doorMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.26, metalness: 0.65 });
    const bellowsMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.92 });
    const winGlass = new THREE.MeshStandardMaterial({
      color: 0xbae6fd,
      emissive: 0xe0f2fe,
      emissiveIntensity: 0.62,
      transparent: true,
      opacity: 0.52,
      roughness: 0.12,
      metalness: 0.55,
    });
    this.nightMaterials.push({ mat: winGlass, day: 0.34, night: 1.5 });
    const headBeamMat = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.18,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });

    const offsets = [0, 9.9, 19.8, 29.7];
    offsets.forEach((off, idx) => {
      const car = new THREE.Group();
      const isFront = idx === 0;
      const isRear = idx === offsets.length - 1;
      // Wheels / underframe bogie resting flush on top of steel rails (local y = 0!)
      const bogie = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.42, 7.6), darkMat);
      bogie.position.y = 0.21;
      const body = new THREE.Mesh(new THREE.BoxGeometry(2.78, 2.74, 9.15), silverMat);
      body.position.y = 1.72;
      body.castShadow = false;
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.84, 0.48, 9.2), cyanMat);
      stripe.position.y = 1.18;
      const roof = new THREE.Mesh(new THREE.BoxGeometry(2.58, 0.24, 8.95), darkMat);
      roof.position.y = 3.16;
      car.add(bogie, body, stripe, roof);

      if (!isRear) {
        const bellows = new THREE.Mesh(new THREE.BoxGeometry(2.1, 2.3, 0.85), bellowsMat);
        bellows.position.set(0, 1.72, -4.92);
        car.add(bellows);
      }

      [-1.41, 1.41].forEach((wx) => {
        const win = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.94, 7.6), winGlass);
        win.position.set(wx, 2.1, 0);
        car.add(win);
      });

      const doors = [];
      [-1.42, 1.42].forEach((wx) => {
        [-1.8, 1.8].forEach((dz) => {
          const dLeft = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.92, 0.62), doorMat);
          dLeft.position.set(wx, 1.56, dz - 0.31);
          const dRight = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.92, 0.62), doorMat);
          dRight.position.set(wx, 1.56, dz + 0.31);
          car.add(dLeft, dRight);
          doors.push({ dLeft, dRight, baseZ: dz, side: Math.sign(wx) });
        });
      });

      const riderMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85 });
      for (let rz = -2.6; rz <= 2.6; rz += 2.6) {
        [-0.76, 0.76].forEach((rx) => {
          const h = new THREE.Mesh(new THREE.SphereGeometry(0.15, 6, 6), riderMat);
          h.position.set(rx, 2.1, rz);
          const t = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.48, 0.34), riderMat);
          t.position.set(rx, 1.74, rz);
          car.add(h, t);
        });
      }

      if (isFront || isRear) {
        const zFace = isFront ? 4.62 : -4.62;
        const led = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.36, 0.08), new THREE.MeshBasicMaterial({ color: isFront ? 0x22d3ee : 0xf43f5e }));
        led.position.set(0, 2.74, zFace);
        const noseGlass = new THREE.Mesh(new THREE.BoxGeometry(2.34, 1.08, 0.08), darkMat);
        noseGlass.position.set(0, 2.0, zFace);
        const lamp = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.24, 0.08), new THREE.MeshBasicMaterial({ color: isFront ? 0xfefce8 : 0xef4444 }));
        lamp.position.set(0, 1.0, zFace + (isFront ? 0.02 : -0.02));
        car.add(led, noseGlass, lamp);

        if (isFront) {
          const cone = new THREE.Mesh(new THREE.ConeGeometry(2.2, 16, 10, 1, true).rotateX(Math.PI * 0.5), headBeamMat);
          cone.position.set(0, 1.0, 12.6);
          car.add(cone);
        }
      }

      car.frustumCulled = false;
      this.scene.add(car);
      this.metroState.cars.push({ mesh: car, offset: off, isFront, isRear, doors });
      this.metroState.carAnchors.push({ x: 0, y: 0, z: 0, yaw: 0, isFront });
    });
  }

  stepLineVehicle(st, totalLen, stations, dt, focusPos, onHorn) {
    if (st.dwellTimer > 0) {
      st.dwellTimer -= dt;
      st.speed = 0;
      if (st.dwellTimer <= 1.4 && !st.hornFiredForStop && onHorn && focusPos) {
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
    if (targetSt && nextDist < 68) {
      if (nextDist < 1.9) {
        st.s = targetSt.s;
        st.speed = 0;
        st.dwellTimer = targetSt.dwellSec;
        st.haltedStation = targetSt;
        st.hornFiredForStop = false;
        return;
      }
      targetSpeed = Math.max(2.6, Math.sqrt(Math.max(0, nextDist)) * 2.55);
    }
    const accel = targetSpeed < st.speed ? 6.8 : 4.2;
    st.speed += (targetSpeed - st.speed) * Math.min(1, dt * accel * 0.35);
    st.s = (st.s + st.speed * dt + totalLen) % totalLen;

    if (st.lastStationId) {
      const last = stations.find((x) => x.id === st.lastStationId);
      if (last && Math.abs(shortestCircularDist(st.s, last.s, totalLen)) > 20) {
        st.lastStationId = null;
      }
    }
  }

  syncTrainMeshes(dt = 0) {
    const st = this.trainState;
    const L = this.railCurveLen || RAIL_TABLE.total || 1;
    st.wheelSpin = (st.wheelSpin || 0) + (st.speed * dt) / 0.4;

    const targetOpen = (st.haltedStation && st.dwellTimer > 0.9 && st.dwellTimer < (st.haltedStation.dwellSec - 0.5)) ? 0.44 : 0.0;
    st.doorOpenAmt = (st.doorOpenAmt || 0) + (targetOpen - (st.doorOpenAmt || 0)) * Math.min(1, Math.max(0.08, dt * 4.5));
    const platSide = st.haltedStation?.side ?? -1;

    for (let i = 0; i < st.cars.length; i++) {
      const c = st.cars[i];
      const cs = ((st.s - c.offset) % L + L) % L;
      const u = Math.max(0, Math.min(1, cs / L));
      this.railCurve.getPointAt(u, this._railPos);
      this.railCurve.getTangentAt(u, this._railTan);
      const hx = this._railTan.x;
      const hz = this._railTan.z;
      const yaw = (Math.hypot(hx, hz) > 1e-4 && Number.isFinite(hx) && Number.isFinite(hz)) ? Math.atan2(hx, hz) : 0;
      const y = getRailHeightAt(this._railPos.x, this._railPos.z) + 0.14;
      c.mesh.position.set(this._railPos.x, y, this._railPos.z);
      c.mesh.rotation.set(0, yaw, 0);
      st.carAnchors[i] = { x: this._railPos.x, y, z: this._railPos.z, yaw, isLoco: c.isLoco };
      if (i === 0) {
        st.x = this._railPos.x;
        st.y = y;
        st.z = this._railPos.z;
        st.yaw = yaw;
      }

      if (c.wheelSets) {
        for (let w = 0; w < c.wheelSets.length; w++) {
          c.wheelSets[w].rotation.x = st.wheelSpin;
        }
      }
      if (c.doors && c.doors.length) {
        for (let d = 0; d < c.doors.length; d++) {
          const dr = c.doors[d];
          const slide = dr.side === platSide ? st.doorOpenAmt : 0;
          dr.dLeft.position.z = dr.baseZ - 0.24 - slide;
          dr.dRight.position.z = dr.baseZ + 0.24 + slide;
        }
      }
    }
  }

  syncMetroMeshes(dt = 0) {
    const st = this.metroState;
    const L = this.metroCurveLen || METRO_TABLE.total || 1;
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
        const yaw = (Math.hypot(hx, hz) > 1e-4 && Number.isFinite(hx) && Number.isFinite(hz)) ? Math.atan2(hx, hz) : 0;
        // Exact rail top height: carBaseY = deckTopY + railHeight (0.25m)!
        const y = Number.isFinite(this._metroPos.y) ? this._metroPos.y + this.metroRailHeight : 10.5;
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
    this.metroHumTimer = Math.max(0, this.metroHumTimer - safeDt);
    this.trainHumTimer = Math.max(0, this.trainHumTimer - safeDt);
    this.clickClackTimer = Math.max(0, this.clickClackTimer - safeDt);

    // 1. Update Live WAP-7 Electric Train & Station Halts (always running from frame 1!)
    this.stepLineVehicle(
      this.trainState,
      this.railCurveLen,
      RAILWAY_STATIONS,
      safeDt,
      focusPos,
      (dist) => soundEngine?.playTrainHorn?.(dist)
    );
    this.syncTrainMeshes(safeDt);

    // Blinking red tail lamp on rear LHB coach
    if (this.tailLampMat) {
      this.tailLampMat.color.setHex(Math.sin(performance.now() * 0.008) >= 0 ? 0xff2222 : 0x450a0a);
    }

    // Distance-culled electric traction hum, rhythmic click-clack & occasional pantograph sparks!
    const tDist = focusPos ? Math.hypot(this.trainState.x - focusPos.x, this.trainState.z - focusPos.z) : 999;
    const tSpdRatio = this.trainState.speed / this.trainState.maxSpeed;
    if (this.trainState.speed > 1.8 && tDist < 95) {
      if (this.trainHumTimer <= 0) {
        soundEngine?.playElectricTrainHum?.(tDist, tSpdRatio);
        this.trainHumTimer = 0.45;
      }
      if (this.clickClackTimer <= 0 && tSpdRatio > 0.14) {
        soundEngine?.playRailClickClack?.(tDist, tSpdRatio);
        this.clickClackTimer = Math.max(0.32, 0.72 - tSpdRatio * 0.36);
      }
    }
    if (this.pantoSparkMesh) {
      if (this.sparkFlash > 0) {
        this.sparkFlash -= safeDt;
        this.pantoSparkMesh.visible = this.sparkFlash > 0;
        this.pantoSparkMesh.rotation.y += safeDt * 18;
      } else {
        this.pantoSparkMesh.visible = false;
        this.sparkTimer -= safeDt;
        if (this.sparkTimer <= 0 && tDist < 120 && this.trainState.speed > 6) {
          this.sparkFlash = 0.11;
          this.sparkTimer = 2.6 + Math.random() * 4.2;
          soundEngine?.playPantographSpark?.(tDist);
        }
      }
    }

    // 2. Update colour-light block signals dynamically around loop!
    for (let i = 0; i < this.signals.length; i++) {
      const sg = this.signals[i];
      let behind = sg.s - this.trainState.s;
      while (behind < 0) behind += this.railCurveLen;
      while (behind > this.railCurveLen) behind -= this.railCurveLen;
      // If train just passed signal (0..180m ahead of it) -> Red; 180..360m -> Amber; else Green
      const distPast = this.railCurveLen - behind;
      const isRed = distPast >= 0 && distPast < 180;
      const isAmber = !isRed && distPast >= 180 && distPast < 360;
      sg.rMat.color.setHex(isRed ? 0xef4444 : 0x3b0a0a);
      sg.aMat.color.setHex(isAmber ? 0xf59e0b : 0x422006);
      sg.gMat.color.setHex(!isRed && !isAmber ? 0x22c55e : 0x052e16);
    }

    // 3. Update Elevated Metro Train & Station Halts
    this.stepLineVehicle(
      this.metroState,
      this.metroCurveLen || METRO_TABLE.total,
      METRO_STATIONS,
      safeDt,
      focusPos,
      (dist) => soundEngine?.playMetroChime?.(dist)
    );
    this.syncMetroMeshes(safeDt);

    if (this.metroState.speed > 1.5 && this.metroHumTimer <= 0 && focusPos) {
      const mDist = Math.hypot(this.metroState.x - focusPos.x, this.metroState.z - focusPos.z);
      if (mDist < 85) {
        soundEngine?.playMetroHum?.(mDist, this.metroState.speed / this.metroState.maxSpeed);
        this.metroHumTimer = 0.55;
      }
    }

    // 4. Animate all 5 Railway Level Crossings (Phataks): close when ANY coach is within 110m!
    const nowFlash = Math.sin(performance.now() * 0.014) >= 0;
    const closeDist = RAIL_OHE.phatakCloseDist;
    for (let i = 0; i < this.phataks.length; i++) {
      const ph = this.phataks[i];
      let trainNear = false;
      for (let c = 0; c < this.trainState.carAnchors.length; c++) {
        const ca = this.trainState.carAnchors[c];
        if (Math.hypot(ca.x - ph.trackX, ca.z - ph.trackZ) < closeDist) {
          trainNear = true;
          break;
        }
      }
      ph.closed = trainNear;
      const targetAngle = trainNear ? 0.0 : 1.38;
      ph.angle += (targetAngle - ph.angle) * Math.min(1, safeDt * 3.8);
      for (let a = 0; a < ph.arms.length; a++) ph.arms[a].rotation.x = ph.angle;
      for (let l = 0; l < ph.lights.length; l++) {
        ph.lights[l].color.setHex(trainNear ? (nowFlash ? 0xef4444 : 0x7f1d1d) : 0x262626);
      }
      if (trainNear && this.chimeCooldown <= 0 && focusPos) {
        const dPlayer = Math.hypot(focusPos.x - ph.trackX, focusPos.z - ph.trackZ);
        if (dPlayer < 110) {
          soundEngine?.playCrossingChime?.(dPlayer);
          this.chimeCooldown = 1.15;
        }
      }
    }
  }

  isBlockedByPhatak(vx, vz, fwdX, fwdZ) {
    for (let i = 0; i < this.phataks.length; i++) {
      const ph = this.phataks[i];
      if (!ph.closed) continue;
      const dx = ph.trackX - vx;
      const dz = ph.trackZ - vz;
      const dist = Math.hypot(dx, dz);
      if (dist > 4 && dist < 26) {
        const ahead = dx * fwdX + dz * fwdZ;
        if (ahead > 4 && ahead < 24) return true;
      }
    }
    return false;
  }

  getMapState() {
    return {
      train: {
        x: this.trainState.x,
        z: this.trainState.z,
        yaw: this.trainState.yaw,
        speed: this.trainState.speed,
        halted: !!this.trainState.haltedStation,
        haltedName: this.trainState.haltedStation?.name || null,
      },
      metro: { x: this.metroState.x, z: this.metroState.z, yaw: this.metroState.yaw, halted: !!this.metroState.haltedStation },
      phataks: this.phataks.map((p) => ({ x: p.trackX, z: p.trackZ, closed: p.closed })),
    };
  }
}

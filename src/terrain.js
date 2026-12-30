// Single source of truth for Mini-India terrain height, NH-48 loop, dirt trail, ghat road, speed breakers, & potholes
import { WORLD_CONFIG, SPEED_BREAKERS, POTHOLES, STUNT_RAMPS } from './config.js';
import {
  SMOOTH_TOWN_ROADS,
  TOWN_SPEED_BREAKERS,
  ROAD_BRIDGE_2,
  CHOWK_ROUNDABOUT,
  SMOOTH_GAM_CANAL,
  getRailDist,
  getCanalDist,
  getRobFlyoverElevation,
  getNadiPulGamElevation,
  getChhotuPulElevation,
  distToPolyline,
} from './transitConfig.js';

const { hx, hz, radius, halfWidth, curbWidth, shoulderWidth } = WORLD_CONFIG.highway;

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

// Fast smooth deterministic value noise for rolling plains & ghats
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
  let v = 0;
  v += 0.58 * valueNoise(x * 0.011, z * 0.011);
  v += 0.28 * valueNoise(x * 0.025 + 17.3, z * 0.025 - 9.1);
  v += 0.14 * valueNoise(x * 0.055 - 4.2, z * 0.055 + 21.7);
  return v;
}

// Exact analytical closest point on the NH-48 rounded-rectangle centerline
export function getHighwayInfo(x, z) {
  // Clamp point to inner rectangle [-hx..hx, -hz..hz]
  const cx = clamp(x, -hx, hx);
  const cz = clamp(z, -hz, hz);

  let dx = x - cx;
  let dz = z - cz;
  let len = Math.hypot(dx, dz);

  // If strictly inside the inner straight box, project to nearest edge
  if (len < 1e-5) {
    const distX = hx - Math.abs(x);
    const distZ = hz - Math.abs(z);
    if (distX < distZ) {
      dx = x >= 0 ? 1 : -1;
      dz = 0;
      const signedDist = -distX - radius;
      return {
        dist: Math.abs(signedDist),
        signedDist,
        nx: dx,
        nz: dz,
        px: (x >= 0 ? hx + radius : -hx - radius),
        pz: z,
      };
    } else {
      dx = 0;
      dz = z >= 0 ? 1 : -1;
      const signedDist = -distZ - radius;
      return {
        dist: Math.abs(signedDist),
        signedDist,
        nx: dx,
        nz: dz,
        px: x,
        pz: (z >= 0 ? hz + radius : -hz - radius),
      };
    }
  }

  const nx = dx / len;
  const nz = dz / len;
  const signedDist = len - radius; // negative = inside loop, positive = outside loop
  return {
    dist: Math.abs(signedDist),
    signedDist,
    nx,
    nz,
    px: cx + nx * radius,
    pz: cz + nz * radius,
  };
}

// Precomputed spline points for the Off-Road Red-Soil Dirt Trail (cuts across interior valley)
export const DIRT_TRAIL_POINTS = [
  { x: 132, z: 146 },
  { x: 105, z: 108 },
  { x: 76, z: 68 },
  { x: 52, z: 22 },
  { x: 56, z: -26 },
  { x: 34, z: -64 },
  { x: -12, z: -76 },
  { x: -58, z: -62 },
  { x: -96, z: -88 },
  { x: -128, z: -132 },
];

// Branch spur connecting South-West side to central dirt trail
export const DIRT_SPUR_POINTS = [
  { x: -125, z: 142 },
  { x: -82, z: 106 },
  { x: -46, z: 54 },
  { x: -12, z: 26 },
  { x: 24, z: 32 },
  { x: 52, z: 22 },
];

// Winding Saputara / Songadh Mountain Ghat Road branching off NH-53 West straightaway
// Climbs smoothly from 0m to 40.5m (~15.3% max grade) with wide sweeping hairpin U-turns!
export const GHAT_ROAD_POINTS = [
  { x: -180, z: 46, y: 0.0 },
  { x: -206, z: 46, y: 1.5 },
  { x: -236, z: 60, y: 5.8 },
  { x: -256, z: 92, y: 10.6 },
  { x: -286, z: 98, y: 14.4 },  // Hairpin Bend 1 (apex)
  { x: -298, z: 64, y: 18.8 },
  { x: -282, z: 16, y: 23.8 },  // Mid-ghat S-curve
  { x: -296, z: -26, y: 28.4 },
  { x: -332, z: -22, y: 31.8 }, // Hairpin Bend 2 (apex)
  { x: -338, z: -64, y: 35.6 },
  { x: -322, z: -108, y: 38.6 },
  { x: -330, z: -144, y: 40.2 }, // Hairpin Bend 3 (viewpoint turn)
  { x: -300, z: -158, y: 40.5 }, // Saputara Valley Viewpoint & Parking Area
];

// Fast polyline helper returning closest distance & interpolated elevation
function samplePolyline(points, x, z) {
  let bestDistSq = Infinity;
  let bestY = 0;
  let bestT = 0;
  const totalSegs = points.length - 1;
  for (let i = 0; i < totalSegs; i++) {
    const a = points[i];
    const b = points[i + 1];
    const abx = b.x - a.x;
    const abz = b.z - a.z;
    const abLenSq = abx * abx + abz * abz;
    const t = clamp(((x - a.x) * abx + (z - a.z) * abz) / abLenSq, 0, 1);
    const px = a.x + abx * t;
    const pz = a.z + abz * t;
    const dSq = (x - px) * (x - px) + (z - pz) * (z - pz);
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      bestT = (i + t) / totalSegs;
      if (a.y !== undefined && b.y !== undefined) {
        bestY = a.y + (b.y - a.y) * t;
      }
    }
  }
  return { dist: Math.sqrt(bestDistSq), y: bestY, t: bestT };
}

// Smooth densified Ghat polyline for rendering & physics
function buildSmoothPolyline(ctrlPts, stepsPerSeg = 6) {
  const out = [];
  for (let i = 0; i < ctrlPts.length - 1; i++) {
    const p0 = ctrlPts[Math.max(0, i - 1)];
    const p1 = ctrlPts[i];
    const p2 = ctrlPts[i + 1];
    const p3 = ctrlPts[Math.min(ctrlPts.length - 1, i + 2)];
    for (let s = 0; s < stepsPerSeg; s++) {
      const t = s / stepsPerSeg;
      const t2 = t * t;
      const t3 = t2 * t;
      const cr = (a, b, c, d) =>
        0.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push({
        x: cr(p0.x, p1.x, p2.x, p3.x),
        z: cr(p0.z, p1.z, p2.z, p3.z),
        y: (p1.y !== undefined) ? cr(p0.y, p1.y, p2.y, p3.y) : undefined,
      });
    }
  }
  out.push(ctrlPts[ctrlPts.length - 1]);
  return out;
}

// Quiet narrow countryside dirt road branching off NH-53 SE curve to the peaceful Gam village
export const GAM_ROAD_POINTS = [
  { x: 168, z: 140 },
  { x: 189, z: 151 },
  { x: 209, z: 166 },
  { x: 225, z: 182 },
  { x: 242, z: 202 },
];

// Coastal Highway Road branching straight North off NH-53 into the palm-lined Sea Beach Boulevard
export const BEACH_CONN_POINTS = [
  { x: -12, z: -210 },
  { x: -12, z: -242 },
  { x: -12, z: -274 },
];
export const BEACH_BLVD_POINTS = [
  { x: -130, z: -274 },
  { x: -12, z: -274 },
  { x: 130, z: -274 },
];

export const SMOOTH_DIRT_MAIN = buildSmoothPolyline(DIRT_TRAIL_POINTS, 6);
export const SMOOTH_DIRT_SPUR = buildSmoothPolyline(DIRT_SPUR_POINTS, 5);
export const SMOOTH_GHAT_ROAD = buildSmoothPolyline(GHAT_ROAD_POINTS, 8);
export const SMOOTH_GAM_ROAD = buildSmoothPolyline(GAM_ROAD_POINTS, 6);
export const SMOOTH_BEACH_CONN = buildSmoothPolyline(BEACH_CONN_POINTS, 4);
export const SMOOTH_BEACH_BLVD = buildSmoothPolyline(BEACH_BLVD_POINTS, 6);

// Flower-lined scenic boulevard branching straight East off NH-53 (180,74) -> Vyara Flower Garden (315,74)
export const GARDEN_ROAD_POINTS = [
  { x: 180, z: 74 },
  { x: 242, z: 74 },
  { x: 306, z: 74 },
  { x: 318, z: 74 },
];
export const SMOOTH_GARDEN_ROAD = buildSmoothPolyline(GARDEN_ROAD_POINTS, 5);

// Grand Outer Ring Scenic Highway looping around the expanded valley (clear of river, rail, metro, gam & GIDC!)
export const OUTER_RING_POINTS = [
  { x: 306, z: 74 },
  { x: 342, z: 148 },
  { x: 368, z: 248 },
  { x: 342, z: 322 },
  { x: 205, z: 344 },
  { x: 12, z: 350 },
  { x: -195, z: 342 },
  { x: -332, z: 274 },
  { x: -368, z: 148 },
  { x: -366, z: 20 },
  { x: -338, z: -138 },
  { x: -242, z: -206 },
  { x: -175, z: -196 },
];
export const SMOOTH_OUTER_RING = buildSmoothPolyline(OUTER_RING_POINTS, 7);

// Airport Approach Road branching straight South off Grand Outer Ring (12, 350 -> 12, 400)
export const AIRPORT_ROAD_POINTS = [
  { x: 12, z: 348 },
  { x: 12, z: 374 },
  { x: 12, z: 396 },
];
export const SMOOTH_AIRPORT_ROAD = buildSmoothPolyline(AIRPORT_ROAD_POINTS, 4);

// Winding Indian River (Nadi) flowing between Peaceful Gam & Vyara City underneath Nadi Pul Gam (198,168), Rail Bridge (54,168), & NH-53 Pull (12,210)!
export const RIVER_POINTS = [
  { x: 232, z: 138 },
  { x: 198, z: 168 },   // passes cleanly beneath Village–City River Bridge (Nadi Pul)!
  { x: 158, z: 168 },
  { x: 112, z: 168 },
  { x: 64, z: 168 },
  { x: 24, z: 176 },
  { x: 12, z: 210 },    // passes cleanly beneath NH-53 Bridge (Pull)!
  { x: -16, z: 248 },
  { x: -82, z: 266 },
  { x: -165, z: 278 },
  { x: -248, z: 262 },
];
export const SMOOTH_RIVER = buildSmoothPolyline(RIVER_POINTS, 7);

// Gentle natural highway elevation (keeps Toll Plaza flat, gently arches up over the River Pull!)
export function getHighwayBaseHeight(x, z) {
  const nwFactor = smoothstep(-20, -175, x) * smoothstep(20, -160, z);
  const sFactor = smoothstep(80, 210, z) * smoothstep(140, -140, Math.abs(x));
  const bridgeDist = Math.hypot(x - 12, z - 210);
  const bridgeArch = (1 - smoothstep(12, 54, bridgeDist)) * 1.45;
  return nwFactor * 2.2 + sFactor * 1.1 + bridgeArch;
}

// Natural rolling terrain base (excluding road beds)
function getNaturalGroundHeight(x, z) {
  const n = fbm(x, z);
  let h = (n - 0.44) * 4.2;

  // Scenic dip for the expanded Talav (Village Lake) in the interior valley
  const pondDist = Math.hypot(x - WORLD_CONFIG.landmarks.banyanPond.x, z - WORLD_CONFIG.landmarks.banyanPond.z);
  if (pondDist < 36) {
    h -= (1 - smoothstep(14, 36, pondDist)) * 2.45;
  }

  // Carve winding Nadi (River) channel below water surface (water level = -0.68m)
  const riverSample = samplePolyline(SMOOTH_RIVER, x, z);
  if (riverSample.dist < 24) {
    const rBlend = 1 - smoothstep(8.5, 24, riverSample.dist);
    h = h * (1 - rBlend) + (-2.35) * rBlend;
  }

  // Carve narrow rustic irrigation canal / stream beneath Chhotu Pul (260, 188) in Peaceful Gam
  const canalDist = getCanalDist(x, z);
  if (canalDist < 9.5) {
    const cBlend = 1 - smoothstep(2.6, 9.5, canalDist);
    h = h * (1 - cBlend) + (-0.95) * cBlend;
  }

  // Expanded Western Ghats mountain ring (1840x1840 world) with huge open Arabian Sea bay!
  const edgeDist = Math.max(Math.abs(x) - 565, z - 510, -z - 620, 0);
  if (edgeDist > 0) {
    const hillWave = 0.62 + 0.38 * valueNoise(x * 0.0064 + 3.1, z * 0.0064 - 2.4);
    const ridge = smoothstep(0, 260, edgeDist) * (62 + 54 * hillWave) * (0.65 + 0.55 * n);
    let bayOpen = 0;
    if (z < -235) {
      const zOpen = smoothstep(-235, -268, z);
      const xMask = 1 - smoothstep(320, 440, Math.abs(x));
      bayOpen = zOpen * xMask;
    }
    h += ridge * (1 - bayOpen);
  }

  return h;
}

// Combined height & surface query used by BOTH 3D geometry & 4-wheel suspension physics
export function sampleSurface(x, z, includeRamps = true) {
  if (_terrainOverride?.sampleSurface) {
    return _terrainOverride.sampleSurface(x, z, includeRamps);
  }
  const hw = getHighwayInfo(x, z);
  const dirtMain = samplePolyline(SMOOTH_DIRT_MAIN, x, z);
  const dirtSpur = samplePolyline(SMOOTH_DIRT_SPUR, x, z);
  const gamRoad = samplePolyline(SMOOTH_GAM_ROAD, x, z);
  const beachConn = samplePolyline(SMOOTH_BEACH_CONN, x, z);
  const beachBlvd = samplePolyline(SMOOTH_BEACH_BLVD, x, z);
  const gardenRoad = samplePolyline(SMOOTH_GARDEN_ROAD, x, z);
  const outerRing = samplePolyline(SMOOTH_OUTER_RING, x, z);
  const airportRoad = samplePolyline(SMOOTH_AIRPORT_ROAD, x, z);
  const beachRoadDist = Math.min(beachConn.dist, beachBlvd.dist);
  const dirtDist = Math.min(dirtMain.dist, dirtSpur.dist, gamRoad.dist);
  const ghat = samplePolyline(SMOOTH_GHAT_ROAD, x, z);

  // Start with natural rolling terrain height
  let h = getNaturalGroundHeight(x, z);
  let surface = 'grass';
  let bumpType = null;

  // Blend in the scenic Saputara Ghat road & its supporting mountain bench
  const ghatWidth = 6.4;
  if (ghat.dist < 24) {
    const gBlend = 1 - smoothstep(ghatWidth, 23, ghat.dist);
    h = h * (1 - gBlend) + ghat.y * gBlend;
    if (ghat.dist < ghatWidth) {
      surface = 'ghat';
    } else if (ghat.dist < ghatWidth + 2.6 && surface !== 'asphalt') {
      surface = 'dirt';
    }
  }

  // Blend in off-road dirt trail (keep undulating rally bumps for fun suspension action!)
  const dirtHalfWidth = 4.6;
  if (dirtDist < 14) {
    const rallyWave = Math.sin(x * 0.22 + z * 0.19) * 0.22 + Math.cos(x * 0.39 - z * 0.27) * 0.12;
    const baseDirtH = getNaturalGroundHeight(x, z) * 0.55 + rallyWave;
    const dBlend = 1 - smoothstep(dirtHalfWidth, 13.5, dirtDist);
    const nearHw = smoothstep(halfWidth + 1, halfWidth + 16, hw.dist);
    const targetH = baseDirtH * nearHw + getHighwayBaseHeight(x, z) * (1 - nearHw);
    h = h * (1 - dBlend) + targetH * dBlend;
    if (dirtDist < dirtHalfWidth + 0.6 && hw.dist > halfWidth + 0.8) {
      surface = 'dirt';
    }
  }

  // Flatten highway corridor cleanly (asphalt + curbs + dusty shoulders; tighter near river bridge so river cuts cleanly underneath!)
  const bridgeDist = Math.hypot(x - 12, z - 210);
  const flatEnd = bridgeDist < 26 ? halfWidth + curbWidth + 0.8 : halfWidth + curbWidth + shoulderWidth + 1.8;
  const blendOut = bridgeDist < 26 ? 4.5 : 16;
  if (hw.dist < flatEnd + blendOut) {
    const hwH = getHighwayBaseHeight(x, z);
    const hwBlend = 1 - smoothstep(flatEnd, flatEnd + blendOut, hw.dist);
    h = h * (1 - hwBlend) + hwH * hwBlend;
    if (hw.dist <= halfWidth + curbWidth) {
      surface = 'asphalt';
    } else if (hw.dist <= flatEnd) {
      surface = 'dirt';
    }
  }

  // Flatten Landmark pads (Dhabas, Petrol Pump, Village, Market, City, Vyara Landmarks, Saputara Viewpoint)
  const { dhabaEast, dhabaWest, petrolPump, village, market, city, busStand, station, statueCircle, vyaraFort, ghatViewpoint } = WORLD_CONFIG.landmarks;
  const flattenPad = (px, pz, rad, targetY, surf = 'dirt', edge = 12) => {
    const d = Math.hypot(x - px, z - pz);
    if (d < rad + edge) {
      const b = 1 - smoothstep(rad, rad + edge, d);
      h = h * (1 - b) + targetY * b;
      if (d < rad - 2) surface = surf;
    }
  };
  flattenPad(dhabaEast.x, dhabaEast.z, 17, getHighwayBaseHeight(180, dhabaEast.z), 'dirt');
  flattenPad(dhabaWest.x, dhabaWest.z, 17, getHighwayBaseHeight(-180, dhabaWest.z), 'dirt');
  flattenPad(petrolPump.x, petrolPump.z, 16, getHighwayBaseHeight(petrolPump.x, -210), 'dirt');
  flattenPad(village.x, village.z, 30, 0.45, 'dirt', 14);
  flattenPad(market.x, market.z, 26, 0.35, 'dirt', 12);
  flattenPad(city.x, city.z, 34, 0.4, 'asphalt', 12);
  flattenPad(busStand.x, busStand.z, 18, 0.4, 'asphalt', 10);
  flattenPad(station.x, station.z, 24, 0.45, 'dirt', 12);
  flattenPad(statueCircle.x, statueCircle.z, 20, 0.4, 'asphalt', 10);
  flattenPad(vyaraFort.x, vyaraFort.z, 18, 1.35, 'dirt', 14);
  // Hilltop Saputara Valley Viewpoint & Parking Area
  if (ghatViewpoint) {
    flattenPad(ghatViewpoint.x, ghatViewpoint.z, 19, ghatViewpoint.y, 'ghat', 18);
  }
  // Peaceful countryside Gam village & Safe House meadow pad
  const gam = WORLD_CONFIG.landmarks.gam;
  if (gam) {
    flattenPad(gam.x, gam.z, 34, gam.y, 'dirt', 18);
  }
  // Vyara GIDC Industrial Area flat paved terrace (x=236..350, z=-106..+10 -> 114m x 116m!)
  const gidc = WORLD_CONFIG.landmarks.gidc;
  if (gidc) {
    const dx = Math.max(0, Math.abs(x - gidc.x) - 56);
    const dz = Math.max(0, Math.abs(z - gidc.z) - 56);
    const boxD = Math.hypot(dx, dz);
    if (boxD < 26) {
      const b = 1 - smoothstep(0, 26, boxD);
      h = h * (1 - b) + gidc.y * b;
      if (boxD < 3) surface = 'dirt';
    }
    // Smooth approach corridor linking NH-53 East (180,12) -> GIDC Gate (238,-48)
    const ax = 180, az = 12, bx = 238, bz = -48;
    const abx = bx - ax, abz = bz - az;
    const l2 = abx * abx + abz * abz;
    const t = Math.max(0, Math.min(1, ((x - ax) * abx + (z - az) * abz) / l2));
    const cd = Math.hypot(x - (ax + abx * t), z - (az + abz * t));
    if (cd < 16) {
      const rb = 1 - smoothstep(5.5, 16, cd);
      h = h * (1 - rb) + 0.62 * rb;
      if (cd < 5.4 && hw.dist > halfWidth + 0.8) surface = 'asphalt';
    }
  }

  // Wide golden Sea Beach sloping gently from coastal boulevard (Z=-280, y=0.52m) down into the ocean floor (Z<-342, y=-1.9m)
  const inBeachX = Math.abs(x) < 310;
  if (inBeachX && z < -258) {
    const xFade = 1 - smoothstep(255, 310, Math.abs(x));
    const zFade = smoothstep(-258, -280, z);
    const bBlend = xFade * zFade;
    let targetY = 0.52;
    if (z < -280) {
      // Smooth dry sand (+0.52) -> wet shoreline (-0.12 at z=-318) -> deep ocean bed (-1.95 at z=-348)
      if (z >= -318) {
        const t = (-280 - z) / 38; // 0..1
        targetY = 0.52 - t * 0.64;
      } else {
        const t = Math.min(1, (-318 - z) / 30);
        targetY = -0.12 - t * 1.83;
      }
    }
    h = h * (1 - bBlend) + targetY * bBlend;
    if (bBlend > 0.45 && z < -278) {
      surface = 'sand';
    }
  }

  // Paved Palm-Lined Coastal Highway Road (connector X=-12 & boulevard Z=-274)
  if (beachRoadDist < 12.5) {
    const bRoadBlend = 1 - smoothstep(5.6, 12.5, beachRoadDist);
    h = h * (1 - bRoadBlend) + 0.52 * bRoadBlend;
    if (beachRoadDist <= 5.6 && hw.dist > halfWidth + 0.8) {
      surface = 'asphalt';
    } else if (beachRoadDist <= 7.4 && surface === 'grass') {
      surface = 'sand';
    }
  }

  // Central Vyara City Roundabout (Chowk) flat paved pad
  const cw = CHOWK_ROUNDABOUT;
  const cwDist = Math.hypot(x - cw.x, z - cw.z);
  if (cwDist < cw.outerRadius + 10) {
    const cb = 1 - smoothstep(cw.outerRadius, cw.outerRadius + 10, cwDist);
    h = h * (1 - cb) + 0.42 * cb;
    if (cwDist <= cw.outerRadius + 0.6) surface = 'asphalt';
  }

  // New connected paved town roads (Chowk Avenues, City Grid, Service Lanes, Bypass, Village Web)
  let townRoadDist = Infinity;
  let townHalfW = 4.2;
  let townRoadKind = 'city';
  for (let i = 0; i < SMOOTH_TOWN_ROADS.length; i++) {
    const tr = SMOOTH_TOWN_ROADS[i];
    const d = distToPolyline(tr.points, x, z, false);
    if (d < townRoadDist) {
      townRoadDist = d;
      townHalfW = tr.halfWidth;
      townRoadKind = tr.kind || 'city';
    }
  }
  const br2Dist = Math.hypot(x - ROAD_BRIDGE_2.x, z - ROAD_BRIDGE_2.z);
  const br2Ramp = br2Dist < 34 ? (1 - smoothstep(10, 34, br2Dist)) * ROAD_BRIDGE_2.deckY : 0;
  if (townRoadDist < townHalfW + 8.5) {
    const nearHwBlend = smoothstep(halfWidth + 0.5, halfWidth + 14, hw.dist);
    const flatTownY = Math.max(0.42, getHighwayBaseHeight(x, z) * (1 - nearHwBlend) + 0.42 * nearHwBlend) + br2Ramp * nearHwBlend;
    // Keep tighter blend over the Nadi River channel so water flows cleanly beneath Bridge #2!
    const edgeOut = br2Dist < 22 ? townHalfW + 1.1 : townHalfW + 8.2;
    const trBlend = 1 - smoothstep(townHalfW + 0.5, edgeOut, townRoadDist);
    if (hw.dist > halfWidth + 0.6) {
      h = h * (1 - trBlend) + flatTownY * trBlend;
      if (townRoadDist <= townHalfW + 0.35) {
        surface = townRoadKind === 'gali' ? 'dirt' : 'asphalt';
      } else if (townRoadDist <= townHalfW + 1.8 && surface === 'grass') {
        surface = 'dirt';
      }
    }
  }

  // Unified elevated bridge/flyover surfaces (Pul)!
  // NOTE: When includeRamps === true (vehicles & NPCs on deck), return smooth bridge/flyover height.
  // Terrain mesh calls sampleSurface(x, z, false) so the ground underneath ROB Flyover & Railway stays unobstructed!
  if (includeRamps) {
    const robY = getRobFlyoverElevation(x, z);
    if (robY !== null && robY > h) {
      h = robY;
      surface = 'asphalt';
    }
    const npGamY = getNadiPulGamElevation(x, z);
    if (npGamY !== null && npGamY > h) {
      h = npGamY;
      surface = 'asphalt';
    }
    const cpY = getChhotuPulElevation(x, z);
    if (cpY !== null && cpY > h) {
      h = cpY;
      surface = 'asphalt';
    }
  }

  // Add authentic yellow-black Speed Breakers (smooth sinusoidal hump)
  const allSpeedBreakers = SPEED_BREAKERS.concat(TOWN_SPEED_BREAKERS);
  for (let i = 0; i < allSpeedBreakers.length; i++) {
    const sb = allSpeedBreakers[i];
    const cosA = Math.cos(sb.angle);
    const sinA = Math.sin(sb.angle);
    const dx = x - sb.x;
    const dz = z - sb.z;
    // Transform into speed breaker local space (lx across road, lz along travel)
    const lx = dx * cosA - dz * sinA;
    const lz = dx * sinA + dz * cosA;
    if (Math.abs(lx) <= sb.width * 0.5 && Math.abs(lz) <= sb.length * 0.5) {
      const u = (lz / (sb.length * 0.5)); // -1..1
      const hump = Math.cos(u * Math.PI * 0.5);
      h += hump * hump * sb.height;
      bumpType = 'speedbreaker';
    }
  }

  // Add authentic Potholes (smooth recessed dip)
  for (let i = 0; i < POTHOLES.length; i++) {
    const p = POTHOLES[i];
    const d = Math.hypot(x - p.x, z - p.z);
    if (d < p.radius) {
      const t = 1 - d / p.radius;
      h -= Math.sin(t * Math.PI * 0.5) * p.depth;
      bumpType = 'pothole';
    }
  }

  // Add Hazard-Striped Stunt Jump Ramps (smooth linear/curved launch surface matching 3D wedge mesh!)
  let rampSlope = 0;
  if (includeRamps) {
    for (let i = 0; i < STUNT_RAMPS.length; i++) {
      const r = STUNT_RAMPS[i];
      const sinA = Math.sin(r.angle);
      const cosA = Math.cos(r.angle);
      const dx = x - r.x;
      const dz = z - r.z;
      const along = dx * sinA + dz * cosA;   // -length/2 (entry) -> +length/2 (high launch lip)
      const across = dx * cosA - dz * sinA;
      if (Math.abs(across) <= r.width * 0.5 && Math.abs(along) <= r.length * 0.5) {
        const t = (along + r.length * 0.5) / r.length; // 0..1
        // Smooth concave kicker lip for awesome high-clearance supercar jumps!
        const profile = t * t * 0.35 + t * 0.65;
        h += profile * r.height;
        surface = 'asphalt';
        bumpType = 'ramp';
        rampSlope = (r.height / r.length) * (0.65 + 0.7 * t);
      }
    }
  }

  // Flower-lined Garden Boulevard (180,74 -> 318,74) & Grand Outer Ring Scenic Highway
  const grBlendDist = gardenRoad.dist;
  if (grBlendDist < 12.0) {
    const gBlend = 1 - smoothstep(5.4, 12.0, grBlendDist);
    h = h * (1 - gBlend) + 0.56 * gBlend;
    if (grBlendDist <= 5.4 && hw.dist > halfWidth + 0.6) surface = 'asphalt';
    else if (grBlendDist <= 7.8 && surface === 'grass') surface = 'dirt';
  }
  const orDist = outerRing.dist;
  if (orDist < 13.5) {
    const oBlend = 1 - smoothstep(6.2, 13.5, orDist);
    h = h * (1 - oBlend) + 0.62 * oBlend;
    if (orDist <= 6.2 && hw.dist > halfWidth + 0.6) surface = 'asphalt';
    else if (orDist <= 8.6 && surface === 'grass') surface = 'dirt';
  }
  // Flat manicured Vyara Flower Garden (Ful Baug) pad (358, 74, 88m x 88m)
  const fg = WORLD_CONFIG.landmarks.flowerGarden;
  const fgPadDist = Math.max(Math.abs(x - fg.x), Math.abs(z - fg.z));
  if (fgPadDist < 54) {
    const fBlend = 1 - smoothstep(42, 54, fgPadDist);
    h = h * (1 - fBlend) + 0.56 * fBlend;
    if (fgPadDist < 42) surface = 'grass';
  }

  // Flat Vyara Regional Airport plateau (Runway X:-158..+182, Z:436..460 + Apron/Terminal Z:374..436)
  const ap = WORLD_CONFIG.landmarks.airport;
  let apExclude = 999;
  const apRoadDist = airportRoad.dist;
  if (apRoadDist < 12.5) {
    const arBlend = 1 - smoothstep(5.8, 12.5, apRoadDist);
    h = h * (1 - arBlend) + 0.65 * arBlend;
    if (apRoadDist <= 5.8) surface = "asphalt";
  }
  if (ap) {
    const dxAp = Math.max(0, Math.abs(x - ap.x) - 186);
    const dzAp = Math.max(0, Math.abs(z - 426) - 48);
    apExclude = Math.hypot(dxAp, dzAp);
    if (apExclude < 24) {
      const aBlend = 1 - smoothstep(0, 24, apExclude);
      h = h * (1 - aBlend) + ap.runwayY * aBlend;
      if (apExclude < 1.5 && Math.abs(z - ap.z) < 13 && Math.abs(x - ap.x) < 172) {
        surface = "asphalt";
      } else if (apExclude < 2.0) {
        surface = "grass";
      }
    }
  }

  // Combine highway, town roads, Chowk, rail track, Saputara Ghat, peaceful Gam, Sea Beach, Garden, Airport & Outer Ring distances!
  const railDist = getRailDist(x, z);
  const fgExclude = Math.max(0, fgPadDist - 40);
  return {
    height: h,
    surface,
    bumpType,
    rampSlope,
    roadDist: Math.min(
      hw.dist,
      ghat.dist + 2.6,
      gamRoad.dist + 4.0,
      beachRoadDist + 1.8,
      grBlendDist + 3.2,
      orDist + 2.4,
      fgExclude,
      apExclude,
      apRoadDist + 2.4,
      townRoadDist + (9.0 - townHalfW),
      Math.max(0, cwDist - cw.outerRadius + 4.0),
      railDist + 4.2
    ),
    hwDist: hw.dist,
    ghatDist: ghat.dist,
    gamDist: gamRoad.dist,
    beachRoadDist,
    gardenRoadDist: grBlendDist,
    outerRingDist: orDist,
    airportRoadDist: apRoadDist,
    airportDist: apExclude,
    townRoadDist,
    railDist,
    onChowk: cwDist <= cw.outerRadius + 1.2,
  };
}

// Exact rendered terrain mesh height grid (barycentric interpolation matching PlaneGeometry.rotateX(-PI/2)!)
// First quad indices verified: [0, 3, 1, 3, 4, 1] -> triangles (a, c, b) and (c, d, b)
let _terrainGrid = null;
let _terrainOverride = null;

export function setActiveTerrainOverride(overrideObj = null) {
  _terrainOverride = overrideObj;
}

export function getActiveTerrainOverride() {
  return _terrainOverride;
}

export function registerTerrainGrid(size, segments, heightsFloat32) {
  _terrainGrid = {
    size,
    half: size * 0.5,
    segments,
    stride: segments + 1,
    cell: size / segments,
    heights: heightsFloat32,
  };
}

export function hasBarycentricTerrain() {
  return _terrainOverride ? true : _terrainGrid !== null;
}

export function sampleBarycentricTerrainY(x, z) {
  if (_terrainOverride?.sampleBarycentricTerrainY) {
    return _terrainOverride.sampleBarycentricTerrainY(x, z);
  }
  const g = _terrainGrid;
  if (!g) return null;
  const gx = clamp((x + g.half) / g.cell, 0, g.segments - 1e-5);
  const gz = clamp((z + g.half) / g.cell, 0, g.segments - 1e-5);
  const ix = Math.floor(gx);
  const iz = Math.floor(gz);
  const fx = gx - ix;
  const fz = gz - iz;

  const h = g.heights;
  const iA = iz * g.stride + ix;         // (ix, iz)
  const iB = iA + 1;                     // (ix+1, iz)
  const iC = iA + g.stride;              // (ix, iz+1)
  const iD = iC + 1;                     // (ix+1, iz+1)
  const yA = h[iA];
  const yB = h[iB];
  const yC = h[iC];
  const yD = h[iD];

  if (fx + fz <= 1.0) {
    // Upper-left triangle (A, C, B)
    return yA + fx * (yB - yA) + fz * (yC - yA);
  }
  // Lower-right triangle (C, D, B)
  return yD + (1 - fx) * (yC - yD) + (1 - fz) * (yB - yD);
}

// Fast exact terrain-aware height query:
// When barycentric grid is registered, ground/grass/dirt/hill heights match the rendered triangles to 0.000m!
export function sampleHeight(x, z, includeRamps = true) {
  if (_terrainOverride?.sampleHeight) {
    return _terrainOverride.sampleHeight(x, z, includeRamps);
  }
  const base = sampleSurface(x, z, includeRamps);
  if (_terrainGrid && base.bumpType === null && base.surface !== 'asphalt') {
    const exactY = sampleBarycentricTerrainY(x, z);
    if (exactY !== null) return exactY;
  }
  return base.height;
}

// Unified aliases requested for players, AI traffic, and walking NPCs crossing roads & bridges ("pul")
export function getGroundHeight(x, z) {
  if (_terrainOverride?.getGroundHeight) {
    return _terrainOverride.getGroundHeight(x, z);
  }
  if (_terrainGrid) {
    const exactY = sampleBarycentricTerrainY(x, z);
    if (exactY !== null) return exactY;
  }
  return sampleSurface(x, z, false).height;
}

export function getRoadSurfaceHeight(x, z) {
  if (_terrainOverride?.getRoadSurfaceHeight) {
    return _terrainOverride.getRoadSurfaceHeight(x, z);
  }
  return sampleSurface(x, z, true).height;
}

// Smooth 0..1 factor for how deep the player is inside the peaceful Gam countryside zone
export function getGamPeaceFactor(x, z) {
  if (_terrainOverride) return 0;
  const gam = WORLD_CONFIG.landmarks.gam;
  if (!gam) return 0;
  const d = Math.hypot(x - gam.x, z - gam.z);
  return 1 - smoothstep(38, 86, d);
}

// Smooth 0..1 factor for relaxing ambient ocean waves sound near Sea Beach Coast
export function getBeachWaveFactor(x, z) {
  if (_terrainOverride) return 0;
  if (Math.abs(x) > 195) return 0;
  const xFade = 1 - smoothstep(130, 195, Math.abs(x));
  const zFade = smoothstep(-225, -285, z);
  return xFade * zFade;
}

// Single source of truth for all water bodies on the Vyara map (Talav Lake + winding Nadi River + Arabian Sea).
// Elevated bridge deck at NH-53 (12, 210) naturally stays dry because groundY > waterLevel!
export function sampleWaterZone(x, z, groundYOverride = null) {
  if (_terrainOverride?.sampleWaterZone) {
    return _terrainOverride.sampleWaterZone(x, z, groundYOverride);
  }
  const groundY = groundYOverride !== null ? groundYOverride : sampleHeight(x, z, false);
  let waterLevel = -999;
  let body = null;
  let forceShallow = false;

  // 1. Vyara Lake (Talav) — outer ring (13..19m) is shallow wading water, center (<13m) stalls engine
  const talav = WORLD_CONFIG.landmarks.banyanPond;
  const talavDist = Math.hypot(x - talav.x, z - talav.z);
  if (talavDist < 19.0) {
    waterLevel = Math.max(waterLevel, -0.58);
    body = 'talav';
    if (talavDist >= 13.0) forceShallow = true;
  }

  // 2. Winding Nadi River (bridges stay dry since NH-53 road deck is > +0.5m)
  const rSample = samplePolyline(SMOOTH_RIVER, x, z);
  if (rSample.dist < 13.0) {
    if (-0.68 > waterLevel) {
      waterLevel = -0.68;
      body = 'river';
      forceShallow = rSample.dist >= 9.0;
    }
  }

  // 3. Arabian Sea / Ocean off Sea Beach Coast (shoreline Z=-318; shallow surf -314..-332, deep ocean <-332)
  const sea = WORLD_CONFIG.landmarks.seaBeach;
  if (sea && Math.abs(x) < 360 && z < -314) {
    if (sea.seaLevel > waterLevel) {
      waterLevel = sea.seaLevel;
      body = 'sea';
      forceShallow = z >= -332;
    }
  }

  if (waterLevel < -100 || groundY >= waterLevel - 0.04) {
    return { inWater: false, depth: 0, zone: 'dry', waterLevel: -999, body: null };
  }

  const rawDepth = waterLevel - groundY;
  const depth = forceShallow ? Math.min(rawDepth, 0.48) : rawDepth;
  // Shallow: tire splash & heavy drag; Deep: engine stalls & vehicle sinks slightly!
  const zone = (!forceShallow && depth > 0.62) ? 'deep' : 'shallow';
  return { inWater: true, depth, zone, waterLevel, body };
}

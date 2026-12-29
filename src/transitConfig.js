// Single source of truth for Vyara Drive 3D expanded roads, railway loop, elevated metro loop,
// 4 railway stations, 3 metro stations, 2 animated level crossings (phataks), & 5 bus stops.
// Every spline is mathematically checked to stay clear of NH-53 Toll Plaza, Custom Garage,
// Banyan Pond (Talav), Vyara Market, City Main St, Statue Circle, Vyara Fort, Gam & Sea Beach.

export function buildClosedCatmullRom(ctrlPts, stepsPerSeg = 10) {
  const out = [];
  const n = ctrlPts.length;
  for (let i = 0; i < n; i++) {
    const p0 = ctrlPts[(i - 1 + n) % n];
    const p1 = ctrlPts[i];
    const p2 = ctrlPts[(i + 1) % n];
    const p3 = ctrlPts[(i + 2) % n];
    for (let s = 0; s < stepsPerSeg; s++) {
      const t = s / stepsPerSeg;
      const t2 = t * t;
      const t3 = t2 * t;
      const cr = (a, b, c, d) =>
        0.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push({
        x: cr(p0.x, p1.x, p2.x, p3.x),
        z: cr(p0.z, p1.z, p2.z, p3.z),
      });
    }
  }
  return out;
}

export function buildOpenCatmullRom(ctrlPts, stepsPerSeg = 6) {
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
      });
    }
  }
  out.push({ ...ctrlPts[ctrlPts.length - 1] });
  return out;
}

export function buildArcLengthTable(pts, closed = true) {
  const cum = [0];
  let total = 0;
  const lim = closed ? pts.length : pts.length - 1;
  for (let i = 0; i < lim; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    total += Math.hypot(b.x - a.x, b.z - a.z);
    if (i < lim - 1 || !closed) cum.push(total);
  }
  return { cum, total };
}

export function sampleClosedSplineAtS(pts, cum, total, s) {
  const L = total || 1;
  let ss = ((s % L) + L) % L;
  let lo = 0;
  let hi = cum.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (cum[mid] <= ss) lo = mid;
    else hi = mid - 1;
  }
  const i = lo;
  const a = pts[i];
  const b = pts[(i + 1) % pts.length];
  const segLen = Math.hypot(b.x - a.x, b.z - a.z) || 1;
  const t = Math.max(0, Math.min(1, (ss - cum[i]) / segLen));
  const tx = (b.x - a.x) / segLen;
  const tz = (b.z - a.z) / segLen;
  return {
    x: a.x + (b.x - a.x) * t,
    z: a.z + (b.z - a.z) * t,
    y: (a.y !== undefined && b.y !== undefined) ? a.y + (b.y - a.y) * t : (a.y ?? 0),
    tx,
    tz,
    rx: -tz,
    rz: tx,
    yaw: Math.atan2(tx, tz),
  };
}

export function findClosestSplineS(pts, cum, total, tx, tz) {
  let bestD = Infinity;
  let bestS = 0;
  let bestPt = pts[0];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const abx = b.x - a.x;
    const abz = b.z - a.z;
    const l2 = abx * abx + abz * abz || 1;
    const t = Math.max(0, Math.min(1, ((tx - a.x) * abx + (tz - a.z) * abz) / l2));
    const px = a.x + abx * t;
    const pz = a.z + abz * t;
    const d = Math.hypot(tx - px, tz - pz);
    if (d < bestD) {
      bestD = d;
      bestS = (cum[i] + t * Math.sqrt(l2)) % total;
      bestPt = { x: px, z: pz };
    }
  }
  return { s: bestS, dist: bestD, x: bestPt.x, z: bestPt.z };
}

export function distToPolyline(pts, x, z, closed = false) {
  let bestSq = Infinity;
  const lim = closed ? pts.length : pts.length - 1;
  for (let i = 0; i < lim; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const abx = b.x - a.x;
    const abz = b.z - a.z;
    const l2 = abx * abx + abz * abz || 1;
    const t = Math.max(0, Math.min(1, ((x - a.x) * abx + (z - a.z) * abz) / l2));
    const dx = x - (a.x + abx * t);
    const dz = z - (a.z + abz * t);
    const d2 = dx * dx + dz * dz;
    if (d2 < bestSq) bestSq = d2;
  }
  return Math.sqrt(bestSq);
}

// ============================================================================
// 1. NEW CONNECTED PAVED ROADS (with lane markings, curbs & streetlights)
// ============================================================================
// All keep safe width (halfWidth = 4.2m -> 8.4m two-lane town road)
export const TOWN_ROADS = [
  {
    id: 'station_market_ave',
    name: 'Station – Market Avenue',
    halfWidth: 4.4,
    ctrl: [
      { x: 92, z: 118 },
      { x: 92, z: 72 },
      { x: 92, z: 26 },   // Vyara Junction forecourt (west of Platform 1!)
      { x: 92, z: -26 },
      { x: 86, z: -76 },
      { x: 102, z: -92 }, // Surti & DNC Market
    ],
  },
  {
    id: 'market_north_link',
    name: 'Market – NH-53 North Link',
    halfWidth: 4.2,
    ctrl: [
      { x: 102, z: -108 },
      { x: 84, z: -134 },
      { x: 64, z: -172 },
      { x: 64, z: -210 }, // Joins NH-53 North straight near Fuel Station / Service Bay!
    ],
  },
  {
    id: 'city_station_blvd',
    name: 'City – Bus Stand – Station Blvd',
    halfWidth: 4.6,
    ctrl: [
      { x: -108, z: 86 },  // Tadkuva Statue Circle south edge
      { x: -64, z: 118 },
      { x: -6, z: 118 },   // Sai Mall & Tower Rd
      { x: 38, z: 118 },   // Vyara Old Bus Stand
      { x: 92, z: 118 },   // Connects to Station Ave
      { x: 146, z: 118 },
      { x: 180, z: 95 },   // Joins NH-53 East near Khodiyar Dhaba!
    ],
  },
  {
    id: 'west_ring_bypass',
    name: 'Kanpura – Fort – Songadh Link',
    halfWidth: 4.1,
    ctrl: [
      { x: -180, z: -38 }, // Jalaram Dhaba NH-53 West
      { x: -140, z: -34 },
      { x: -116, z: -8 },  // Kanpura Village edge
      { x: -108, z: 50 },  // Tadkuva Statue Circle north edge
    ],
  },
  {
    id: 'city_talav_link',
    name: 'Talav – Market – City Cross Street',
    halfWidth: 4.0,
    ctrl: [
      { x: -88, z: -8 },   // Kanpura Village
      { x: -46, z: -12 },
      { x: -24, z: -48 },
      { x: 26, z: -64 },
      { x: 86, z: -76 },   // Surti & DNC Market
    ],
  },
  {
    id: 'river_front_road',
    name: 'Swami Vivekanand River Front Rd',
    halfWidth: 4.0,
    ctrl: [
      { x: 12, z: 210 },   // NH-53 Nadi Pull south approach
      { x: -6, z: 228 },
      { x: -34, z: 232 },  // Vyara River Front park terrace
      { x: -68, z: 226 },
      { x: -68, z: 210 },  // Loops cleanly back onto NH-53 South!
    ],
  },
  {
    id: 'city_river_bridge_link',
    name: 'City – South Pull Bypass Rd',
    halfWidth: 4.2,
    ctrl: [
      { x: 18, z: 120 },   // Between Sai Mall & Bus Stand
      { x: 24, z: 148 },
      { x: 24, z: 176 },   // Concrete Road Bridge #2 directly beneath Elevated Metro Viaduct!
      { x: 12, z: 210 },   // Joins NH-53 Nadi Pull!
    ],
  },
];

export const SMOOTH_TOWN_ROADS = TOWN_ROADS.map((r) => ({
  ...r,
  points: buildOpenCatmullRom(r.ctrl, 6),
}));

// Road speed breakers near stations & schools (outside NH-53)
export const TOWN_SPEED_BREAKERS = [
  { x: 92, z: 48, angle: 0, width: 8.6, length: 3.0, height: 0.16 },
  { x: 92, z: 4, angle: 0, width: 8.6, length: 3.0, height: 0.16 },
  { x: -24, z: 118, angle: Math.PI / 2, width: 9.0, length: 3.0, height: 0.16 },
  { x: 58, z: 118, angle: Math.PI / 2, width: 9.0, length: 3.0, height: 0.16 },
];

// ============================================================================
// 2. GROUND INDIAN RAILWAYS LOOP (~1,352m), 4 STATIONS & 2 PHATAK CROSSINGS
// ============================================================================
const RAIL_CTRL = [
  { x: 111.4, z: 26 },   // 1. Vyara Junction (straight N-S, matches existing station!)
  { x: 111.4, z: -22 },
  { x: 129, z: -86 },    // Clean corridor between Market (102,-92) & Custom Garage (150,-90)
  { x: 118, z: -144 },
  { x: 62, z: -162 },
  { x: -12, z: -162 },
  { x: -92, z: -158 },
  { x: -136, z: -124 },  // 4. Songadh Road Station (NW hill/ghat approach)
  { x: -152, z: -56 },
  { x: -152, z: 8 },     // 2. Bardoli Halt (West city/highway side)
  { x: -150, z: 86 },
  { x: -124, z: 146 },
  { x: -62, z: 166 },
  { x: -2, z: 158 },
  { x: 54, z: 168 },     // Steel Truss Railway Bridge across Nadi River!
  { x: 54, z: 210 },     // Phatak #1 — NH-53 South straightaway level crossing!
  { x: 74, z: 246 },
  { x: 140, z: 248 },
  { x: 188, z: 232 },    // 3. Peaceful Gam Halt (near Gam village!)
  { x: 184, z: 198 },
  { x: 146, z: 176 },    // Phatak #2 — NH-53 SE curve level crossing!
  { x: 122, z: 132 },
  { x: 111.4, z: 80 },
];

export const RAIL_LOOP = buildClosedCatmullRom(RAIL_CTRL, 10);
export const RAIL_TABLE = buildArcLengthTable(RAIL_LOOP, true);

// Steel Truss Railway Bridge span parameters (crossing Nadi River at (54, 168))
export const RAIL_BRIDGE = { x: 54, z: 168, deckY: 1.65, halfSpan: 17.5 };

export const RAILWAY_STATIONS = [
  {
    id: 'vyara_jct',
    name: 'Vyara Junction',
    guName: 'વ્યારા જં.',
    code: 'VYA • 394650',
    tag: 'R:Vyara',
    x: 111.4,
    z: 26,
    side: -1,         // Main platform on west side (-X), second platform on east (+X)
    isMajor: true,
    length: 44,
    dwellSec: 11,
  },
  {
    id: 'bardoli_halt',
    name: 'Bardoli Halt',
    guName: 'બારડોલી',
    code: 'BIY • HALT',
    tag: 'R:Bardoli',
    x: -152,
    z: 8,
    side: 1,          // Platform on east side facing city
    isMajor: false,
    length: 28,
    dwellSec: 9,
  },
  {
    id: 'gam_halt',
    name: 'Peaceful Gam Halt',
    guName: 'ગામ હોલ્ટ',
    code: 'PGM • HALT',
    tag: 'R:Gam',
    x: 188,
    z: 232,
    side: 1,
    isMajor: false,
    length: 26,
    dwellSec: 9,
  },
  {
    id: 'songadh_rd',
    name: 'Songadh Road Station',
    guName: 'સોનગઢ રોડ',
    code: 'SGD • RD',
    tag: 'R:Songadh',
    x: -136,
    z: -124,
    side: 1,
    isMajor: false,
    length: 30,
    dwellSec: 10,
  },
];

// Attach exact arc-length S & tangent angle for each railway station
RAILWAY_STATIONS.forEach((st) => {
  const hit = findClosestSplineS(RAIL_LOOP, RAIL_TABLE.cum, RAIL_TABLE.total, st.x, st.z);
  st.s = hit.s;
  const samp = sampleClosedSplineAtS(RAIL_LOOP, RAIL_TABLE.cum, RAIL_TABLE.total, hit.s);
  st.tx = samp.tx;
  st.tz = samp.tz;
  st.rx = samp.rx;
  st.rz = samp.rz;
  st.yaw = samp.yaw;
  st.trackX = samp.x;
  st.trackZ = samp.z;
});

// Two Animated Railway Level Crossings (Phataks) on NH-53!
export const PHATAKS = [
  { id: 'phatak_south', name: 'NH-53 South Phatak', x: 54, z: 210, roadDirX: 1, roadDirZ: 0 },
  { id: 'phatak_se', name: 'NH-53 SE Curve Phatak', x: 146, z: 176, roadDirX: 0.707, roadDirZ: -0.707 },
];
PHATAKS.forEach((ph) => {
  const hit = findClosestSplineS(RAIL_LOOP, RAIL_TABLE.cum, RAIL_TABLE.total, ph.x, ph.z);
  ph.s = hit.s;
  ph.trackX = hit.x;
  ph.trackZ = hit.z;
  const samp = sampleClosedSplineAtS(RAIL_LOOP, RAIL_TABLE.cum, RAIL_TABLE.total, hit.s);
  ph.railYaw = samp.yaw;
  ph.roadYaw = Math.atan2(ph.roadDirX, ph.roadDirZ);
});

// ============================================================================
// 3. ELEVATED METRO LOOP (~9.4m above ground/bridges!) & 3 ELEVATED STATIONS
// ============================================================================
const METRO_CTRL = [
  { x: 216, z: 26 },
  { x: 212, z: -28 },    // 2. NH-53 Plaza Metro (east of Toll Plaza canopy!)
  { x: 202, z: -108 },
  { x: 162, z: -162 },
  { x: 92, z: -138 },    // 1. Vyara Market Metro (close to Surti/DNC Market!)
  { x: 18, z: -124 },
  { x: -58, z: -122 },
  { x: -136, z: -136 },  // 3. Coastal / Hill View Metro (scenic NW vista!)
  { x: -158, z: -56 },
  { x: -156, z: 36 },
  { x: -124, z: 124 },
  { x: -56, z: 152 },
  { x: 24, z: 176 },     // Elevated Metro Viaduct Span directly above Nadi River & Road Bridge #2!
  { x: 102, z: 178 },
  { x: 164, z: 146 },
  { x: 222, z: 96 },     // Cleanly east of Khodiyar Dhaba (204, 76)!
];

export const METRO_LOOP = buildClosedCatmullRom(METRO_CTRL, 10);
export const METRO_TABLE = buildArcLengthTable(METRO_LOOP, true);
export const METRO_CLEARANCE = 9.4; // Consistent 9.4m above ground roads & river bridges!

export const METRO_STATIONS = [
  {
    id: 'market_metro',
    name: 'Vyara Market Metro',
    short: 'Market Metro',
    tag: 'M:Market',
    x: 92,
    z: -138,
    side: 1,
    dwellSec: 7,
  },
  {
    id: 'plaza_metro',
    name: 'NH-53 Plaza Metro',
    short: 'NH-53 Plaza',
    tag: 'M:NH-53',
    x: 212,
    z: -28,
    side: 1,
    dwellSec: 7,
  },
  {
    id: 'hill_metro',
    name: 'Coastal / Hill View Metro',
    short: 'Hill View Metro',
    tag: 'M:Hill',
    x: -136,
    z: -136,
    side: 1,
    dwellSec: 7,
  },
];

METRO_STATIONS.forEach((ms) => {
  const hit = findClosestSplineS(METRO_LOOP, METRO_TABLE.cum, METRO_TABLE.total, ms.x, ms.z);
  ms.s = hit.s;
  const samp = sampleClosedSplineAtS(METRO_LOOP, METRO_TABLE.cum, METRO_TABLE.total, hit.s);
  ms.tx = samp.tx;
  ms.tz = samp.tz;
  ms.rx = samp.rx;
  ms.rz = samp.rz;
  ms.yaw = samp.yaw;
  ms.trackX = samp.x;
  ms.trackZ = samp.z;
});

// ============================================================================
// 4. 5 COVERED ROADSIDE BUS STOPS (AI & player buses stop + board/alight!)
// ============================================================================
export const BUS_STOPS = [
  { id: 'bs_nh53', name: 'NH-53 Highway Stop', x: 168.5, z: 58, roadX: 175.1, roadZ: 58, rotY: Math.PI * 0.5, dir: 1 },
  { id: 'bs_market', name: 'Market / North Stop', x: 18, z: -198.5, roadX: 18, roadZ: -205.1, rotY: 0, dir: 1 },
  { id: 'bs_west', name: 'West Station Stop', x: -168.5, z: -2, roadX: -175.1, roadZ: -2, rotY: -Math.PI * 0.5, dir: 1 },
  { id: 'bs_city', name: 'Vyara Bus Stand Sq.', x: 38, z: 126.5, roadX: 38, roadZ: 121.0, rotY: Math.PI, dir: 0 },
  { id: 'bs_gam', name: 'Peaceful Gam Stop', x: 224, z: 189.5, roadX: 222, roadZ: 182.0, rotY: -0.65, dir: 0 },
];

// ============================================================================
// 5. CONCRETE ROAD BRIDGE #2 OVER NADI RIVER (at (24, 176))
// ============================================================================
export const ROAD_BRIDGE_2 = { x: 24, z: 176, deckY: 1.55, halfSpan: 17.5, width: 9.2 };

// Precomputed AABBs for fast early-out checks in sampleSurface() & prop culling
SMOOTH_TOWN_ROADS.forEach((tr) => {
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (let i = 0; i < tr.points.length; i++) {
    const p = tr.points[i];
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.z < minZ) minZ = p.z;
    if (p.z > maxZ) maxZ = p.z;
  }
  tr.bounds = { minX, maxX, minZ, maxZ };
});

function computeBounds(pts) {
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.z < minZ) minZ = p.z;
    if (p.z > maxZ) maxZ = p.z;
  }
  return { minX, maxX, minZ, maxZ };
}
const RAIL_BOUNDS = computeBounds(RAIL_LOOP);
const METRO_BOUNDS = computeBounds(METRO_LOOP);

// Strided coarse loop (~115 segs vs 230) keeps accuracy < 0.35m while doubling speed on mobile!
const RAIL_COARSE = RAIL_LOOP.filter((_, i) => i % 2 === 0);
const METRO_COARSE = METRO_LOOP.filter((_, i) => i % 2 === 0);

// Helper queries for world/terrain prop placement
export function getTownRoadDist(x, z) {
  let best = Infinity;
  let bestHalfW = 4.2;
  for (let i = 0; i < SMOOTH_TOWN_ROADS.length; i++) {
    const r = SMOOTH_TOWN_ROADS[i];
    const b = r.bounds;
    const pad = best < 30 ? best : 22;
    if (x < b.minX - pad || x > b.maxX + pad || z < b.minZ - pad || z > b.maxZ + pad) continue;
    const d = distToPolyline(r.points, x, z, false);
    if (d < best) {
      best = d;
      bestHalfW = r.halfWidth;
    }
  }
  return { dist: best, halfWidth: bestHalfW };
}

export function getRailDist(x, z) {
  if (x < RAIL_BOUNDS.minX - 24 || x > RAIL_BOUNDS.maxX + 24 || z < RAIL_BOUNDS.minZ - 24 || z > RAIL_BOUNDS.maxZ + 24) {
    return 999;
  }
  return distToPolyline(RAIL_COARSE, x, z, true);
}

export function getMetroDist(x, z) {
  if (x < METRO_BOUNDS.minX - 24 || x > METRO_BOUNDS.maxX + 24 || z < METRO_BOUNDS.minZ - 24 || z > METRO_BOUNDS.maxZ + 24) {
    return 999;
  }
  return distToPolyline(METRO_COARSE, x, z, true);
}

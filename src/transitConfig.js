// Single source of truth for Vyara Drive 3D expanded roads, bridges ("pul"/flyovers),
// Central Roundabout (Chowk), Traffic Signals, Peaceful Gam alleys/farm tracks,
// ground Indian Railways loop (4 stations, 2 phataks), elevated Metro viaduct (3 stations),
// and 5 covered bus stops.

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

// ============================================================================
// 1. CENTRAL ROUNDABOUT (CHOWK), BRIDGES ("PUL"/FLYOVERS) & TRAFFIC SIGNALS
// ============================================================================
export const CHOWK_ROUNDABOUT = {
  x: 42,
  z: 48,
  islandRadius: 7.4,
  outerRadius: 15.8,
  roadHalfWidth: 4.4,
};

// City Flyover / Road Overbridge ("ROB Pul") lifting City–Bus Stand–Station Blvd
// cleanly OVER the ground railway track & 25 kV AC OHE catenary at x=111.4, z=118!
// Deck Y = 9.15m, soffit Y ≈ 8.37m, rail top ≈ 0.67m -> 7.70m headroom (≥ 7.6m required!).
export const ROB_FLYOVER = {
  id: 'rob_pul',
  name: 'Vyara ROB Flyover',
  z: 118,
  xStart: 56,
  xEnd: 166,
  xFlatStart: 94,
  xFlatEnd: 128,
  halfWidth: 4.6, // 9.2m wide 2-lane elevated deck
  deckY: 9.15,
};

// Village–City River Bridge ("Nadi Pul") connecting Peaceful Gam to Vyara City/NH-53
export const NADI_PUL_GAM = {
  id: 'nadi_pul_gam',
  name: 'Nadi Pul (Gam–City)',
  x: 198,
  z: 168,
  yaw: 0.72, // Aligned along Village–City entry corridor (182,152) -> (218,186)
  length: 34,
  halfSpan: 17,
  halfWidth: 4.6,
  deckY: 2.05,
};

// Narrow rustic irrigation stream / canal crossing Peaceful Gam outer fields
export const GAM_CANAL_POINTS = [
  { x: 252, z: 146 },
  { x: 256, z: 168 },
  { x: 260, z: 188 },
  { x: 266, z: 210 },
  { x: 274, z: 234 },
];
export const SMOOTH_GAM_CANAL = buildOpenCatmullRom(GAM_CANAL_POINTS, 6);

// Rustic concrete culvert / stone-rail Village Canal Bridge ("Chhotu Pul")
export const CHHOTU_PUL = {
  id: 'chhotu_pul',
  name: 'Chhotu Pul (Farm Bridge)',
  x: 260,
  z: 188,
  yaw: Math.PI * 0.5 - 0.14,
  length: 14,
  halfSpan: 7,
  halfWidth: 3.0,
  deckY: 1.25,
};

// Concrete Road Bridge #2 over Nadi River directly beneath Elevated Metro Viaduct
export const ROAD_BRIDGE_2 = {
  id: 'south_bypass_pul',
  name: 'South Pull (River Bridge)',
  x: 24,
  z: 176,
  deckY: 1.55,
  halfSpan: 17.5,
  width: 9.2,
  halfWidth: 4.6,
};

// Unified Bridge registry for minimap rendering, guardrail collision & debug logging
export const BRIDGES_META = [
  { id: 'nadi_pull_nh53', name: 'NH-53 Nadi Pull', kind: 'road_bridge', x: 12, z: 210, x0: -6, z0: 210, x1: 30, z1: 210, width: 18, deckY: 1.95 },
  { id: ROAD_BRIDGE_2.id, name: ROAD_BRIDGE_2.name, kind: 'road_bridge', x: 24, z: 176, x0: 24, z0: 159, x1: 18, z1: 193, width: 9.2, deckY: ROAD_BRIDGE_2.deckY },
  { id: NADI_PUL_GAM.id, name: NADI_PUL_GAM.name, kind: 'village_bridge', x: NADI_PUL_GAM.x, z: NADI_PUL_GAM.z, x0: 185, z0: 155, x1: 211, z1: 181, width: 9.2, deckY: NADI_PUL_GAM.deckY },
  { id: ROB_FLYOVER.id, name: ROB_FLYOVER.name, kind: 'flyover', x: 111.4, z: 118, x0: ROB_FLYOVER.xStart, z0: 118, x1: ROB_FLYOVER.xEnd, z1: 118, width: 9.2, deckY: ROB_FLYOVER.deckY },
  { id: CHHOTU_PUL.id, name: CHHOTU_PUL.name, kind: 'culvert_bridge', x: CHHOTU_PUL.x, z: CHHOTU_PUL.z, x0: 253, z0: 188, x1: 267, z1: 188, width: 6.0, deckY: CHHOTU_PUL.deckY },
  { id: 'rail_truss_bridge', name: 'Steel Truss Rail Bridge', kind: 'rail_bridge', x: 54, z: 168, x0: 54, z0: 151, x1: 54, z1: 185, width: 5.2, deckY: 1.65 },
];

// Working 4-way traffic signal intersections in Vyara City (cycled by traffic.js!)
export const TRAFFIC_SIGNALS = [
  { id: 'sig_market', name: 'Market Cross', x: 42, z: -52, offsetSec: 0, cycleSec: 18 },
  { id: 'sig_bus', name: 'Bus Stand Cross', x: 42, z: 92, offsetSec: 6, cycleSec: 18 },
  { id: 'sig_station', name: 'Station Square', x: 92, z: 48, offsetSec: 12, cycleSec: 18 },
];

// ============================================================================
// 2. COMPLEX INTERCONNECTED ROAD NETWORK (City Grid + Service Lanes + Village Web)
// ============================================================================
export const TOWN_ROADS = [
  // --- Vyara City Core & Radiating Chowk Avenues ---
  {
    id: 'chowk_ns_ave',
    name: 'Central Chowk N–S Avenue',
    kind: 'city',
    halfWidth: 4.4,
    ctrl: [
      { x: 42, z: 118 },  // Joins Bus Stand Blvd
      { x: 42, z: 92 },   // Signal #2
      { x: 42, z: 48 },   // Central Chowk Roundabout!
      { x: 42, z: 0 },
      { x: 42, z: -52 },  // Signal #1
      { x: 42, z: -108 },
      { x: 42, z: -172 },
      { x: 40, z: -210 }, // Straight to NH-53 Petrol Pump!
    ],
  },
  {
    id: 'chowk_ew_ave',
    name: 'Central Chowk E–W Avenue',
    kind: 'city',
    halfWidth: 4.4,
    ctrl: [
      { x: -108, z: 68 }, // Statue Circle
      { x: -64, z: 48 },
      { x: -8, z: 48 },
      { x: 42, z: 48 },   // Central Chowk Roundabout!
      { x: 92, z: 48 },   // Signal #3 (Station Square)
    ],
  },
  {
    id: 'station_market_ave',
    name: 'Station – Market Avenue',
    kind: 'city',
    halfWidth: 4.4,
    ctrl: [
      { x: 92, z: 106 },
      { x: 92, z: 72 },
      { x: 92, z: 48 },   // Signal #3
      { x: 92, z: 26 },   // Vyara Junction Forecourt
      { x: 92, z: -26 },
      { x: 86, z: -76 },
      { x: 102, z: -92 }, // Surti & DNC Market
    ],
  },
  {
    id: 'market_north_link',
    name: 'Market – NH-53 North Link',
    kind: 'city',
    halfWidth: 4.2,
    ctrl: [
      { x: 102, z: -108 },
      { x: 84, z: -134 },
      { x: 64, z: -172 },
      { x: 64, z: -210 }, // Joins NH-53 Service Bay!
    ],
  },
  {
    id: 'city_station_blvd',
    name: 'City – Bus Stand – ROB Flyover Blvd',
    kind: 'city',
    halfWidth: 4.6,
    ctrl: [
      { x: -108, z: 86 },  // Tadkuva Statue Circle south edge
      { x: -64, z: 118 },
      { x: -6, z: 118 },   // Sai Mall & Tower Rd
      { x: 38, z: 118 },   // Vyara Old Bus Stand
      { x: 64, z: 118 },   // ROB Flyover West ramp start
      { x: 111.4, z: 118 }, // ROB Flyover apex over railway!
      { x: 158, z: 118 },  // ROB Flyover East ramp end
      { x: 180, z: 95 },   // Joins NH-53 East near Khodiyar Dhaba!
    ],
  },
  // Parallel Ground-Level Service Roads beside ROB Flyover + Underpass Connectors!
  {
    id: 'rob_service_north',
    name: 'Flyover Service Rd (North)',
    kind: 'service',
    halfWidth: 3.1,
    ctrl: [
      { x: 62, z: 118 },
      { x: 68, z: 104 },
      { x: 111.4, z: 104 },
      { x: 154, z: 104 },
      { x: 162, z: 118 },
    ],
  },
  {
    id: 'rob_service_south',
    name: 'Flyover Service Rd (South)',
    kind: 'service',
    halfWidth: 3.1,
    ctrl: [
      { x: 62, z: 118 },
      { x: 68, z: 132 },
      { x: 111.4, z: 132 },
      { x: 154, z: 132 },
      { x: 162, z: 118 },
    ],
  },
  // City grid cross-streets weaving between apartments, market, Garage & Station
  {
    id: 'city_grid_mid_south',
    name: 'Sai Cross Street',
    kind: 'city',
    halfWidth: 3.8,
    ctrl: [
      { x: -58, z: 92 },
      { x: -6, z: 92 },
      { x: 42, z: 92 },   // Signal #2
      { x: 92, z: 92 },
    ],
  },
  {
    id: 'city_grid_market_west',
    name: 'DNC Market Cross Street',
    kind: 'city',
    halfWidth: 3.8,
    ctrl: [
      { x: 42, z: -52 },  // Signal #1
      { x: 92, z: -52 },
      { x: 138, z: -52 },
      { x: 150, z: -76 }, // Direct link toward Vyara Custom Garage!
    ],
  },
  {
    id: 'city_talav_link',
    name: 'Talav – Market – City Cross Street',
    kind: 'city',
    halfWidth: 4.0,
    ctrl: [
      { x: -88, z: -8 },  // Kanpura Village
      { x: -46, z: -12 },
      { x: -24, z: -48 },
      { x: 42, z: -52 },  // Joins Signal #1!
      { x: 86, z: -76 },  // Surti & DNC Market
    ],
  },
  {
    id: 'west_ring_bypass',
    name: 'Kanpura – Fort – Songadh Link',
    kind: 'city',
    halfWidth: 4.1,
    ctrl: [
      { x: -180, z: -38 }, // Jalaram Dhaba NH-53 West
      { x: -140, z: -34 },
      { x: -116, z: -8 },  // Kanpura Village edge
      { x: -108, z: 50 },  // Tadkuva Statue Circle north edge
    ],
  },
  // Curved City Outskirts Bypass linking toward Saputara Ghat / Sea Beach approach!
  {
    id: 'outskirts_ghat_bypass',
    name: 'Ghat – Beach Outskirts Bypass',
    kind: 'bypass',
    halfWidth: 3.9,
    ctrl: [
      { x: -64, z: 48 },   // Branches off Chowk West Ave
      { x: -68, z: -12 },
      { x: -58, z: -88 },
      { x: -32, z: -158 },
      { x: -12, z: -210 }, // Direct link to Sea Beach Coastal Highway!
    ],
  },
  {
    id: 'river_front_road',
    name: 'Swami Vivekanand River Front Rd',
    kind: 'city',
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
    kind: 'city',
    halfWidth: 4.2,
    ctrl: [
      { x: 18, z: 120 },   // Between Sai Mall & Bus Stand
      { x: 24, z: 148 },
      { x: 24, z: 176 },   // Concrete Road Bridge #2 directly beneath Elevated Metro Viaduct!
      { x: 12, z: 210 },   // Joins NH-53 Nadi Pull!
    ],
  },

  // --- Peaceful Gam (Village) Paved Entry + Loop + Narrow Alleys ("Galis") + Farm Tracks ---
  {
    id: 'gam_entry_paved',
    name: 'Peaceful Gam Main Road (Nadi Pul)',
    kind: 'village_paved',
    halfWidth: 3.9,
    ctrl: [
      { x: 168, z: 140 }, // NH-53 SE exit
      { x: 184, z: 154 },
      { x: 198, z: 168 }, // Nadi Pul (Village–City River Bridge!)
      { x: 218, z: 186 },
      { x: 236, z: 194 }, // Central village square
    ],
  },
  {
    id: 'gam_central_loop',
    name: 'Gam Kuvo (Well) Loop',
    kind: 'village_paved',
    halfWidth: 3.2,
    ctrl: [
      { x: 234, z: 194 },
      { x: 244, z: 184 },
      { x: 254, z: 194 },
      { x: 250, z: 208 },
      { x: 236, z: 208 },
      { x: 234, z: 194 },
    ],
  },
  {
    id: 'gam_gali_east',
    name: 'Gam East Gali (Mud Alley)',
    kind: 'gali',
    halfWidth: 2.3,
    ctrl: [
      { x: 254, z: 194 },
      { x: 260, z: 188 }, // Crosses Chhotu Pul (Rustic Canal Bridge!)
      { x: 274, z: 186 },
      { x: 276, z: 208 },
      { x: 262, z: 224 },
      { x: 242, z: 224 }, // Connects behind Safe House courtyard
    ],
  },
  {
    id: 'gam_gali_north',
    name: 'Gam North Farm Track',
    kind: 'gali',
    halfWidth: 2.3,
    ctrl: [
      { x: 244, z: 184 },
      { x: 246, z: 168 },
      { x: 264, z: 162 },
      { x: 274, z: 186 },
    ],
  },
  {
    id: 'gam_halt_track',
    name: 'Gam – Railway Halt Track',
    kind: 'gali',
    halfWidth: 2.6,
    ctrl: [
      { x: 236, z: 208 },
      { x: 218, z: 214 },
      { x: 196, z: 226 }, // Peaceful Gam Railway Halt!
    ],
  },
  // --- Vyara GIDC Industrial Area Wide 2-Lane Approach Road + Internal Truck Turning Loop ---
  {
    id: 'gidc_approach_road',
    name: 'GIDC Industrial Approach Road',
    kind: 'city',
    halfWidth: 4.8,
    ctrl: [
      { x: 180, z: 12 },   // Clean exit off NH-53 East (40m south of Toll Plaza!)
      { x: 206, z: -10 },
      { x: 224, z: -34 },  // Passes cleanly under GIDC Approach Metro Pul!
      { x: 238, z: -48 },  // GIDC Main Gate & Security Cabin!
      { x: 266, z: -48 },
    ],
  },
  {
    id: 'gidc_internal_loop',
    name: 'GIDC Factory Turning Loop',
    kind: 'city',
    halfWidth: 4.4,
    ctrl: [
      { x: 258, z: -48 },
      { x: 258, z: -76 },
      { x: 294, z: -80 },
      { x: 326, z: -76 },
      { x: 328, z: -48 },
      { x: 326, z: -18 },
      { x: 294, z: -16 },
      { x: 258, z: -20 },
      { x: 258, z: -48 },
    ],
  },
];

export const GIDC_CONFIG = {
  centerX: 294,
  centerZ: -48,
  y: 0.62,
  minX: 238,
  maxX: 348,
  minZ: -102,
  maxZ: 6,
  gateX: 238,
  gateZ: -48,
  securityX: 241.5,
  securityZ: -40.5,
  busStop: { x: 227.5, z: -39.5 },
  units: [
    { id: 'gidc_textile', name: 'Unit 1: Textile Mill', short: 'Textile Mill', code: 'UNIT 01', x: 274, z: -94, rotY: 0, w: 22, d: 14, h: 8.4, accent: '#0284c7', wall: '#cbd5e1', hasChimney: true, workMode: 'inspect' },
    { id: 'gidc_packaging', name: 'Unit 2: Packaging Plant', short: 'Packaging Plant', code: 'UNIT 02', x: 312, z: -94, rotY: 0, w: 22, d: 14, h: 7.8, accent: '#f59e0b', wall: '#e2e8f0', hasChimney: false, workMode: 'carry' },
    { id: 'gidc_steel', name: 'Unit 3: Steel & Fabrication', short: 'Steel Works', code: 'UNIT 03', x: 338, z: -48, rotY: -Math.PI * 0.5, w: 26, d: 14, h: 9.2, accent: '#ef4444', wall: '#94a3b8', hasChimney: true, workMode: 'weld', hasSparks: true },
    { id: 'gidc_dairy', name: 'Unit 4: Dairy & Agro Plant', short: 'Dairy Plant', code: 'UNIT 04', x: 274, z: -2, rotY: Math.PI, w: 22, d: 14, h: 7.6, accent: '#10b981', wall: '#f1f5f9', hasChimney: false, workMode: 'inspect' },
    { id: 'gidc_auto', name: 'Unit 5: Auto Assembly Workshop', short: 'Auto Workshop', code: 'UNIT 05', x: 312, z: -2, rotY: Math.PI, w: 22, d: 14, h: 8.0, accent: '#6366f1', wall: '#cbd5e1', hasChimney: false, workMode: 'weld', hasSparks: true },
  ],
};

export const SMOOTH_TOWN_ROADS = TOWN_ROADS.map((r) => ({
  ...r,
  points: buildOpenCatmullRom(r.ctrl, r.kind === 'gali' ? 5 : 6),
}));

// Road speed breakers near stations, school & village entry
export const TOWN_SPEED_BREAKERS = [
  { x: 92, z: 48, angle: 0, width: 8.6, length: 3.0, height: 0.16 },
  { x: 92, z: 4, angle: 0, width: 8.6, length: 3.0, height: 0.16 },
  { x: -24, z: 118, angle: Math.PI / 2, width: 9.0, length: 3.0, height: 0.16 },
  { x: 58, z: 118, angle: Math.PI / 2, width: 9.0, length: 3.0, height: 0.16 },
  { x: 42, z: -28, angle: 0, width: 8.4, length: 2.8, height: 0.15 },
  { x: 222, z: 189, angle: 0.72, width: 7.4, length: 2.6, height: 0.14 },
];

// ============================================================================
// 3. EXPANDED INDIAN RAILWAYS BROAD-GAUGE LOOP (~1,604m), DOUBLE TRACK, 5 STATIONS & 5 PHATAKS
// ============================================================================
export const RAIL_OHE = {
  contactOffsetY: 5.4,   // 25 kV AC lower contact wire above rail top (pantograph collector rides here!)
  catenaryOffsetY: 6.3,  // Upper messenger/catenary wire above rail top
  mastSpacing: 38,       // H-beam OHE mast spacing along single-track sections
  dropperSpacing: 9.5,   // Vertical dropper wires linking catenary -> contact wire
  phatakCloseDist: 110,  // Auto-close boom barriers when any coach is within 110m
  staggerAmp: 0.16,      // Subtle authentic zig-zag contact wire stagger across collector carbon strip
};

// Double-track passing section (+4.8m east centre-to-centre) running through Vyara Junction!
export const DOUBLE_TRACK_SECTION = {
  xMain: 111.4,
  spacing: 4.8,
  zStart: -26,
  zEnd: 78,
  turnoutLen: 18,
};

const RAIL_CTRL = [
  { x: 111.4, z: 26 },   // 1. Vyara Junction (straight N-S double-track z=-26..+78!)
  { x: 111.4, z: -28 },
  { x: 129, z: -86 },    // Clean gap between Surti/DNC Market & Custom Garage
  { x: 118, z: -148 },
  { x: 64, z: -166 },
  { x: 10, z: -166 },    // 5. Coastal / East View Halt (wide-open north straight facing Beach approach!)
  { x: -12, z: -166 },
  { x: -92, z: -160 },
  { x: -136, z: -124 },  // 4. Songadh Road Station (near Hill/Ghat foot)
  { x: -152, z: -56 },
  { x: -152, z: 8 },     // 2. Bardoli Halt
  { x: -150, z: 86 },
  { x: -124, z: 146 },
  { x: -62, z: 166 },
  { x: -2, z: 158 },
  { x: 54, z: 168 },     // Steel Truss Railway Bridge across Nadi River!
  { x: 54, z: 210 },     // Phatak #1 — NH-53 South straightaway!
  { x: 76, z: 248 },
  { x: 142, z: 254 },
  { x: 196, z: 240 },    // 3. Peaceful Gam Halt
  { x: 256, z: 248 },    // Outer Farm / Greenfield straight!
  { x: 294, z: 214 },
  { x: 292, z: 156 },
  { x: 246, z: 144 },    // Stays cleanly south of ROB service road (z=132)!
  { x: 174, z: 146 },    // Phatak #2 — NH-53 East (near Gam entry)!
  { x: 132, z: 152 },
  { x: 111.4, z: 142 },  // Turns straight north perpendicular under ROB Flyover!
  { x: 111.4, z: 118 },  // Perpendicular UNDER Vyara ROB Flyover (deckY=8.85m, >=7.6m headroom!)
  { x: 111.4, z: 78 },
];

export const RAIL_LOOP = buildClosedCatmullRom(RAIL_CTRL, 10);
export const RAIL_TABLE = buildArcLengthTable(RAIL_LOOP, true);
export const RAIL_BRIDGE = { x: 54, z: 168, deckY: 1.65, halfSpan: 17.5 };

export const RAILWAY_STATIONS = [
  { id: 'vyara_jct', name: 'Vyara Junction', guName: 'વ્યારા જં.', code: 'VYA • 394650', tag: 'R:Vyara', x: 111.4, z: 26, side: 1, isMajor: true, length: 50, dwellSec: 10 },
  { id: 'coastal_east_halt', name: 'Coastal / East View Halt', guName: 'કોસ્ટલ વ્યૂ', code: 'CEV • HALT', tag: 'R:Coast', x: 10, z: -166, side: 1, isMajor: false, length: 28, dwellSec: 8 },
  { id: 'songadh_rd', name: 'Songadh Road Station', guName: 'સોનગઢ રોડ', code: 'SGD • RD', tag: 'R:Songadh', x: -136, z: -124, side: 1, isMajor: false, length: 30, dwellSec: 9 },
  { id: 'bardoli_halt', name: 'Bardoli Halt', guName: 'બારડોલી', code: 'BIY • HALT', tag: 'R:Bardoli', x: -152, z: 8, side: 1, isMajor: false, length: 28, dwellSec: 8 },
  { id: 'gam_halt', name: 'Peaceful Gam Halt', guName: 'ગામ હોલ્ટ', code: 'PGM • HALT', tag: 'R:Gam', x: 196, z: 240, side: 1, isMajor: false, length: 28, dwellSec: 9 },
];

RAILWAY_STATIONS.forEach((st) => {
  const hit = findClosestSplineS(RAIL_LOOP, RAIL_TABLE.cum, RAIL_TABLE.total, st.x, st.z);
  st.s = hit.s;
  const samp = sampleClosedSplineAtS(RAIL_LOOP, RAIL_TABLE.cum, RAIL_TABLE.total, hit.s);
  st.tx = samp.tx; st.tz = samp.tz; st.rx = samp.rx; st.rz = samp.rz; st.yaw = samp.yaw;
  st.trackX = samp.x; st.trackZ = samp.z;
});

export const PHATAKS = [
  { id: 'phatak_south', name: 'NH-53 South Phatak', x: 54, z: 210, roadDirX: 1, roadDirZ: 0, roadWidth: 16.5 },
  { id: 'phatak_se', name: 'NH-53 East / Gam Phatak', x: 170, z: 146, roadDirX: 0.707, roadDirZ: 0.707, roadWidth: 15.5 },
  { id: 'phatak_north', name: 'Pump Road Phatak', x: 42.1, z: -166.5, roadDirX: 0, roadDirZ: 1, roadWidth: 9.8 },
  { id: 'phatak_market', name: 'Market Cross Phatak', x: 118.4, z: -50.5, roadDirX: 1, roadDirZ: 0, roadWidth: 8.8 },
  { id: 'phatak_west', name: 'Kanpura Ring Phatak', x: -153.2, z: -37.0, roadDirX: 0.45, roadDirZ: 0.89, roadWidth: 9.2 },
];
PHATAKS.forEach((ph) => {
  const hit = findClosestSplineS(RAIL_LOOP, RAIL_TABLE.cum, RAIL_TABLE.total, ph.x, ph.z);
  ph.s = hit.s; ph.trackX = hit.x; ph.trackZ = hit.z;
  const samp = sampleClosedSplineAtS(RAIL_LOOP, RAIL_TABLE.cum, RAIL_TABLE.total, hit.s);
  ph.railYaw = samp.yaw;
  ph.roadYaw = Math.atan2(ph.roadDirX, ph.roadDirZ);
});

// ============================================================================
// 4. ELEVATED METRO LOOP — 3 ICONIC METRO BRIDGES ("PUL") & 4 ELEVATED STATIONS
// ============================================================================
const METRO_CTRL = [
  { x: 204, z: 26 },
  { x: 208, z: -12 },    // 1. NH-53 Plaza Metro (visible right from spawn!)
  { x: 226, z: -34 },    // Metro Pul #3: GIDC Industrial Approach Metro Pul (over GIDC entrance road!)
  { x: 244, z: -68 },    // 4. GIDC Industrial Metro Station (stairs right outside GIDC Main Gate!)
  { x: 226, z: -130 },
  { x: 168, z: -158 },   // Metro Pul #2: NH-53 Steel Bowstring / Girder Metro Pul (high above NH-53 & rail OHE!)
  { x: 102, z: -144 },   // 2. Vyara Market Metro
  { x: 18, z: -124 },
  { x: -58, z: -122 },
  { x: -136, z: -136 },  // 3. Coastal / Hill View Metro
  { x: -158, z: -56 },
  { x: -156, z: 36 },
  { x: -124, z: 124 },
  { x: -56, z: 152 },
  { x: 24, z: 176 },     // Metro Pul #1: River Cable-Stayed Metro Pul (twin A-frame pylons + stay cables!)
  { x: 102, z: 178 },
  { x: 164, z: 146 },
  { x: 218, z: 96 },
];

export const METRO_LOOP = buildClosedCatmullRom(METRO_CTRL, 10);
export const METRO_TABLE = buildArcLengthTable(METRO_LOOP, true);
export const METRO_CLEARANCE = 10.2; // Always >= 10.2m above ground roads & bridges!

export const METRO_BRIDGES = [
  { id: 'river_cable_pul', name: 'River Cable-Stayed Metro Pul', kind: 'cable_stayed', x: 24, z: 176, halfLen: 26 },
  { id: 'nh53_bowstring_pul', name: 'NH-53 Steel Bowstring Metro Pul', kind: 'bowstring', x: 168, z: -158, halfLen: 22 },
  { id: 'gidc_approach_pul', name: 'GIDC Approach Metro Pul', kind: 'gidc_girder', x: 226, z: -34, halfLen: 18 },
];

export const METRO_STATIONS = [
  { id: 'plaza_metro', name: 'NH-53 Plaza Metro', short: 'NH-53 Plaza', tag: 'M:NH-53', x: 208, z: -12, side: 1, dwellSec: 7 },
  { id: 'gidc_metro', name: 'GIDC Industrial Metro', short: 'GIDC Metro', tag: 'M:GIDC', x: 244, z: -68, side: -1, dwellSec: 7 },
  { id: 'market_metro', name: 'Vyara Market Metro', short: 'Market Metro', tag: 'M:Market', x: 102, z: -144, side: 1, dwellSec: 7 },
  { id: 'hill_metro', name: 'Coastal / Hill View Metro', short: 'Hill View Metro', tag: 'M:Hill', x: -136, z: -136, side: 1, dwellSec: 7 },
];

METRO_STATIONS.forEach((ms) => {
  const hit = findClosestSplineS(METRO_LOOP, METRO_TABLE.cum, METRO_TABLE.total, ms.x, ms.z);
  ms.s = hit.s;
  const samp = sampleClosedSplineAtS(METRO_LOOP, METRO_TABLE.cum, METRO_TABLE.total, hit.s);
  ms.tx = samp.tx; ms.tz = samp.tz; ms.rx = samp.rx; ms.rz = samp.rz; ms.yaw = samp.yaw;
  ms.trackX = samp.x; ms.trackZ = samp.z;
});

METRO_BRIDGES.forEach((mb) => {
  const hit = findClosestSplineS(METRO_LOOP, METRO_TABLE.cum, METRO_TABLE.total, mb.x, mb.z);
  const samp = sampleClosedSplineAtS(METRO_LOOP, METRO_TABLE.cum, METRO_TABLE.total, hit.s);
  mb.s = hit.s;
  mb.trackX = samp.x;
  mb.trackZ = samp.z;
  mb.yaw = samp.yaw;
  mb.x0 = samp.x - samp.tx * mb.halfLen;
  mb.z0 = samp.z - samp.tz * mb.halfLen;
  mb.x1 = samp.x + samp.tx * mb.halfLen;
  mb.z1 = samp.z + samp.tz * mb.halfLen;
});

// ============================================================================
// 5. 6 COVERED ROADSIDE BUS STOPS (incl. GIDC Main Gate Bus Stop!)
// ============================================================================
export const BUS_STOPS = [
  { id: 'bs_nh53', name: 'NH-53 Highway Stop', x: 168.5, z: 58, roadX: 175.1, roadZ: 58, rotY: Math.PI * 0.5, dir: 1 },
  { id: 'bs_gidc', name: 'GIDC Main Gate Bus Stop', x: 227.5, z: -39.5, roadX: 224.0, roadZ: -34.0, rotY: -Math.PI * 0.25, dir: 0, isGidc: true },
  { id: 'bs_market', name: 'Market / North Stop', x: 18, z: -198.5, roadX: 18, roadZ: -205.1, rotY: 0, dir: 1 },
  { id: 'bs_west', name: 'West Station Stop', x: -168.5, z: -2, roadX: -175.1, roadZ: -2, rotY: -Math.PI * 0.5, dir: 1 },
  { id: 'bs_city', name: 'Vyara Bus Stand Sq.', x: 38, z: 126.5, roadX: 38, roadZ: 121.0, rotY: Math.PI, dir: 0 },
  { id: 'bs_gam', name: 'Peaceful Gam Stop', x: 224, z: 189.5, roadX: 222, roadZ: 182.0, rotY: -0.65, dir: 0 },
];

// ============================================================================
// 6. PRECOMPUTED AABBS & FAST DISTANCE QUERIES (60 FPS Mobile Optimization!)
// ============================================================================
SMOOTH_TOWN_ROADS.forEach((tr) => {
  tr.bounds = computeBounds(tr.points);
});
const RAIL_BOUNDS = computeBounds(RAIL_LOOP);
const METRO_BOUNDS = computeBounds(METRO_LOOP);
const RAIL_COARSE = RAIL_LOOP.filter((_, i) => i % 2 === 0);
const METRO_COARSE = METRO_LOOP.filter((_, i) => i % 2 === 0);

export function getTownRoadDist(x, z) {
  let best = Infinity;
  let bestHalfW = 4.2;
  let bestRoad = null;
  for (let i = 0; i < SMOOTH_TOWN_ROADS.length; i++) {
    const r = SMOOTH_TOWN_ROADS[i];
    const b = r.bounds;
    const pad = best < 30 ? best : 22;
    if (x < b.minX - pad || x > b.maxX + pad || z < b.minZ - pad || z > b.maxZ + pad) continue;
    const d = distToPolyline(r.points, x, z, false);
    if (d < best) {
      best = d;
      bestHalfW = r.halfWidth;
      bestRoad = r;
    }
  }
  return { dist: best, halfWidth: bestHalfW, road: bestRoad };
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

export function getCanalDist(x, z) {
  return distToPolyline(SMOOTH_GAM_CANAL, x, z, false);
}

// Compute smooth bridge/flyover surface elevation directly above ground if player/AI is ON a bridge deck!
export function getRobFlyoverElevation(x, z) {
  const f = ROB_FLYOVER;
  if (Math.abs(z - f.z) > f.halfWidth + 0.6 || x < f.xStart || x > f.xEnd) return null;
  let t = 0;
  if (x >= f.xFlatStart && x <= f.xFlatEnd) {
    t = 1;
  } else if (x < f.xFlatStart) {
    const u = (x - f.xStart) / (f.xFlatStart - f.xStart);
    t = u * u * (3 - 2 * u); // Smooth cosine-like ramp with zero harsh lip!
  } else {
    const u = (f.xEnd - x) / (f.xEnd - f.xFlatEnd);
    t = u * u * (3 - 2 * u);
  }
  return 0.42 + t * (f.deckY - 0.42);
}

export function getNadiPulGamElevation(x, z) {
  const b = NADI_PUL_GAM;
  const dx = x - b.x;
  const dz = z - b.z;
  const sinA = Math.sin(b.yaw);
  const cosA = Math.cos(b.yaw);
  const along = dx * sinA + dz * cosA;
  const across = dx * cosA - dz * sinA;
  if (Math.abs(across) > b.halfWidth + 0.8 || Math.abs(along) > b.halfSpan + 10) return null;
  const t = Math.max(0, Math.min(1, 1 - (Math.abs(along) - b.halfSpan * 0.45) / (b.halfSpan * 0.55 + 10)));
  const smooth = t * t * (3 - 2 * t);
  return 0.52 + smooth * (b.deckY - 0.52);
}

export function getChhotuPulElevation(x, z) {
  const b = CHHOTU_PUL;
  const dx = x - b.x;
  const dz = z - b.z;
  const sinA = Math.sin(b.yaw);
  const cosA = Math.cos(b.yaw);
  const along = dx * sinA + dz * cosA;
  const across = dx * cosA - dz * sinA;
  if (Math.abs(across) > b.halfWidth + 0.6 || Math.abs(along) > b.halfSpan + 5) return null;
  const t = Math.max(0, Math.min(1, 1 - (Math.abs(along) - b.halfSpan * 0.4) / (b.halfSpan * 0.6 + 5)));
  const smooth = t * t * (3 - 2 * t);
  return 0.6 + smooth * (b.deckY - 0.6);
}

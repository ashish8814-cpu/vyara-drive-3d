// Scenic Sea Beach Coastal Area (Daman / Dumas Style)
// Wide golden sandy beach, palm-lined coastal highway, shacks, umbrellas, benches,
// animated rolling turquoise ocean waves, white shoreline foam & sun reflections.
import * as THREE from 'three';
import { WORLD_CONFIG } from './config.js';
import { SMOOTH_BEACH_CONN, SMOOTH_BEACH_BLVD, sampleHeight } from './terrain.js';

function createSandTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  // Gradient from warm dry golden sand (top = inland) to darker firm wet shoreline sand (bottom = sea edge)
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, '#e3c389');
  grad.addColorStop(0.58, '#d9b574');
  grad.addColorStop(0.84, '#b89258');
  grad.addColorStop(1.0, '#8f6f42');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle wind-rippled sand grain
  for (let i = 0; i < 620; i++) {
    const x = (i * 47) % 256;
    const y = (i * 73) % 256;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,245,220,0.14)' : 'rgba(130,92,48,0.1)';
    ctx.fillRect(x, y, 2 + (i % 5), 1 + (i % 2));
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(6, 1);
  if ('colorSpace' in tex) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createAwningTexture(stripeA = '#ef4444', stripeB = '#fff7ed') {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = i % 2 === 0 ? stripeA : stripeB;
    ctx.fillRect(i * 16, 0, 16, 128);
  }
  const tex = new THREE.CanvasTexture(c);
  if ('colorSpace' in tex) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBeachSignTexture(title = 'SEA BEACH', sub = '← Coastal Road  •  1 km') {
  const c = document.createElement('canvas');
  c.width = 320;
  c.height = 128;
  const ctx = c.getContext('2d');
  // Authentic green Indian National Highway directional board
  ctx.fillStyle = '#0d6b3d';
  ctx.fillRect(0, 0, 320, 128);
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, 304, 112);
  ctx.fillStyle = '#facc15';
  ctx.font = '900 38px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 160, 48);
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 22px system-ui, sans-serif';
  ctx.fillText(sub, 160, 90);
  const tex = new THREE.CanvasTexture(c);
  if ('colorSpace' in tex) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildRoadRibbon(points, halfW, mat) {
  const geo = new THREE.BufferGeometry();
  const pos = [];
  const idx = [];
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    const prev = points[Math.max(0, i - 1)];
    const next = points[Math.min(points.length - 1, i + 1)];
    const dx = next.x - prev.x;
    const dz = next.z - prev.z;
    const len = Math.hypot(dx, dz) || 1;
    const nx = -dz / len;
    const nz = dx / len;
    const lx = p.x + nx * halfW;
    const lz = p.z + nz * halfW;
    const rx = p.x - nx * halfW;
    const rz = p.z - nz * halfW;
    pos.push(lx, sampleHeight(lx, lz, false) + 0.08, lz);
    pos.push(rx, sampleHeight(rx, rz, false) + 0.08, rz);
    if (i < points.length - 1) {
      const b = i * 2;
      idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
    }
  }
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  return mesh;
}

function buildCoconutPalm(trunkMat, frondMat, leanYaw = 0) {
  const g = new THREE.Group();
  const segs = [
    [0, 1.4, 0, 0.08, 0.24, 0.3],
    [0.24, 3.8, 0, 0.14, 0.19, 0.24],
    [0.62, 6.1, 0, 0.18, 0.14, 0.19],
  ];
  segs.forEach(([x, y, z, rz, rt, rb]) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, 2.7, 6), trunkMat);
    m.position.set(x, y, z);
    m.rotation.z = -rz;
    g.add(m);
  });
  const top = new THREE.Group();
  top.position.set(0.82, 7.25, 0);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const frond = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.06, 2.95), frondMat);
    frond.position.set(Math.sin(a) * 1.25, -0.25, Math.cos(a) * 1.25);
    frond.rotation.y = a;
    frond.rotation.x = 0.42;
    top.add(frond);
  }
  g.add(top);
  g.rotation.y = leanYaw;
  return g;
}

function buildBeachShack(stripeA, stripeB, label, woodMat, bulbMat) {
  const g = new THREE.Group();
  const awMat = new THREE.MeshLambertMaterial({ map: createAwningTexture(stripeA, stripeB) });
  // Wooden base deck & serving counter
  const counter = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.15, 2.2), woodMat);
  counter.position.set(0, 0.58, 0);
  counter.castShadow = true;
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(5.6, 2.55, 0.25), new THREE.MeshLambertMaterial({ color: 0xfef3c7 }));
  backWall.position.set(0, 1.28, 1.0);
  const sign = new THREE.Mesh(
    new THREE.BoxGeometry(4.2, 0.85, 0.14),
    new THREE.MeshLambertMaterial({ map: createBeachSignTexture(label, 'Chilled Drinks • Snacks') })
  );
  sign.position.set(0, 2.75, -0.95);
  // 4 corner bamboo posts
  [[-2.6, -1.0], [2.6, -1.0], [-2.6, 1.0], [2.6, 1.0]].forEach(([px, pz]) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 2.65, 6), woodMat);
    post.position.set(px, 1.32, pz);
    g.add(post);
  });
  // Striped pitched canopy roof
  const awning = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.16, 3.8), awMat);
  awning.position.set(0, 2.62, -0.25);
  awning.rotation.x = 0.2;
  // Warm hanging shack bulb
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), bulbMat);
  bulb.position.set(0, 2.15, -1.1);
  g.add(counter, backWall, sign, awning, bulb);
  return g;
}

function buildUmbrella(colorA, colorB) {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.06, 2.5, 6),
    new THREE.MeshLambertMaterial({ color: 0xe5e7eb })
  );
  pole.position.y = 1.25;
  const canopy = new THREE.Mesh(
    new THREE.ConeGeometry(2.05, 0.65, 8),
    new THREE.MeshLambertMaterial({ map: createAwningTexture(colorA, colorB) })
  );
  canopy.position.y = 2.5;
  g.add(pole, canopy);
  return g;
}

function buildWoodBench(woodMat) {
  const g = new THREE.Group();
  const seat = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.12, 0.65), woodMat);
  seat.position.y = 0.48;
  const back = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.52, 0.1), woodMat);
  back.position.set(0, 0.85, 0.28);
  back.rotation.x = -0.12;
  [-0.95, 0.95].forEach((lx) => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.5, 0.6), woodMat);
    leg.position.set(lx, 0.25, 0);
    g.add(leg);
  });
  g.add(seat, back);
  return g;
}

function createWakeMesh(width = 6, length = 26) {
  const geo = new THREE.PlaneGeometry(width, length);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    color: 0xe0f7ff,
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
  });
  const m = new THREE.Mesh(geo, mat);
  m.position.set(0, 0.14, -length * 0.55);
  return m;
}

// 1. Giant Cargo Container Ship (~46m long, stacked colorful containers, bridge & funnel)
function buildCargoShip(nightBulbs) {
  const ship = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55, metalness: 0.35 });
  const redBottom = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.65 });
  const deckMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.8 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45 });
  const cCols = [0xdc2626, 0x0284c7, 0x16a34a, 0xf59e0b, 0x7c3aed, 0xec4899];

  const keel = new THREE.Mesh(new THREE.BoxGeometry(10.6, 2.2, 42), redBottom);
  keel.position.y = 0.2;
  const hull = new THREE.Mesh(new THREE.BoxGeometry(11.2, 3.8, 44), hullMat);
  hull.position.y = 2.6;
  hull.castShadow = true;
  // Tapered bow pointing +Z
  const bow = new THREE.Mesh(new THREE.ConeGeometry(7.9, 10.5, 4).rotateX(Math.PI / 2).rotateZ(Math.PI / 4), hullMat);
  bow.scale.set(1.0, 0.48, 1.0);
  bow.position.set(0, 2.6, 26.8);
  const deck = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.35, 42), deckMat);
  deck.position.y = 4.55;
  ship.add(keel, hull, bow, deck);

  // Stacked shipping containers
  for (let row = 0; row < 4; row++) {
    for (let col = -1; col <= 1; col++) {
      const tiers = 2 + ((row + col + 4) % 2);
      for (let t = 0; t < tiers; t++) {
        const cm = new THREE.MeshStandardMaterial({ color: cCols[(row * 3 + col + t + 6) % cCols.length], roughness: 0.62 });
        const box = new THREE.Mesh(new THREE.BoxGeometry(2.85, 2.2, 6.2), cm);
        box.position.set(col * 3.1, 5.8 + t * 2.28, -4 + row * 6.9);
        ship.add(box);
      }
    }
  }
  // Aft White Bridge Superstructure & Funnel
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(9.2, 9.6, 6.4), whiteMat);
  bridge.position.set(0, 9.2, -15.6);
  const glass = new THREE.Mesh(new THREE.BoxGeometry(9.4, 1.6, 2.4), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.15, metalness: 0.8 }));
  glass.position.set(0, 12.6, -13.1);
  const funnel = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.35, 4.4, 8), new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.5 }));
  funnel.position.set(0, 15.8, -16.8);
  const mastBulb = new THREE.Mesh(new THREE.SphereGeometry(0.42, 6, 6), nightBulbs);
  mastBulb.position.set(0, 18.2, -15.0);
  ship.add(bridge, glass, funnel, mastBulb, createWakeMesh(13.5, 44));
  return ship;
}

// 2. Sleek White Luxury Cruise / Passenger Ferry (~32m long!)
function buildCruiseShip(nightBulbs) {
  const ship = new THREE.Group();
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3, metalness: 0.18 });
  const blueMat = new THREE.MeshStandardMaterial({ color: 0x0369a1, roughness: 0.22, metalness: 0.55 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.45 });

  const hull = new THREE.Mesh(new THREE.BoxGeometry(9.2, 3.6, 30), whiteMat);
  hull.position.y = 1.9;
  const bow = new THREE.Mesh(new THREE.ConeGeometry(6.5, 8.5, 4).rotateX(Math.PI / 2).rotateZ(Math.PI / 4), whiteMat);
  bow.scale.set(1.0, 0.55, 1.0);
  bow.position.set(0, 2.0, 19.0);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(9.4, 0.65, 30.2), blueMat);
  stripe.position.y = 2.45;
  const deck1 = new THREE.Mesh(new THREE.BoxGeometry(8.2, 2.8, 22), whiteMat);
  deck1.position.set(0, 5.0, -1.5);
  const win1 = new THREE.Mesh(new THREE.BoxGeometry(8.4, 0.95, 20.5), blueMat);
  win1.position.set(0, 5.2, -1.5);
  const deck2 = new THREE.Mesh(new THREE.BoxGeometry(6.8, 2.5, 14.5), whiteMat);
  deck2.position.set(0, 7.6, -2.5);
  const win2 = new THREE.Mesh(new THREE.BoxGeometry(7.0, 0.85, 13.0), blueMat);
  win2.position.set(0, 7.8, -2.5);
  const funnel = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.25, 3.8, 10), goldMat);
  funnel.position.set(0, 10.4, -5.8);
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.38, 6, 6), nightBulbs);
  beacon.position.set(0, 12.6, -5.8);
  ship.add(hull, bow, stripe, deck1, win1, deck2, win2, funnel, beacon, createWakeMesh(10.8, 32));
  return ship;
}

// 3. Colorful Indian Fishing Trawler / Boat (~16m long)
function buildFishingBoat(hullHex, cabinHex, nightBulbs) {
  const b = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({ color: hullHex, roughness: 0.68 });
  const cabMat = new THREE.MeshStandardMaterial({ color: cabinHex, roughness: 0.55 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x7c4a21, roughness: 0.85 });

  const hull = new THREE.Mesh(new THREE.BoxGeometry(4.6, 2.0, 14.0), hullMat);
  hull.position.y = 0.8;
  const bow = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 2.35, 3.6, 4).rotateX(Math.PI / 2).rotateZ(Math.PI / 4), hullMat);
  bow.scale.set(1.0, 0.62, 1.0);
  bow.position.set(0, 0.85, 8.6);
  const rail = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.45, 14.2), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 }));
  rail.position.y = 1.95;
  b.add(rail);
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(3.3, 2.9, 4.5), cabMat);
  cabin.position.set(0, 3.0, -2.4);
  const win = new THREE.Mesh(new THREE.BoxGeometry(3.45, 0.85, 2.2), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.15, metalness: 0.8 }));
  win.position.set(0, 3.65, -1.6);
  b.add(win);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 8.2, 6), woodMat);
  mast.position.set(0, 5.4, 2.0);
  const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 5.8, 5).rotateX(1.2), woodMat);
  boom.position.set(0, 5.6, -0.5);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.26, 6, 6), nightBulbs);
  bulb.position.set(0, 9.6, 2.0);
  b.add(hull, bow, cabin, mast, boom, bulb, createWakeMesh(5.6, 18));
  return b;
}

export function buildSeaBeachCoast(scene) {
  const grp = new THREE.Group();
  const colliders = [];
  const sea = WORLD_CONFIG.landmarks.seaBeach;
  const seaY = sea.seaLevel; // -0.12

  const asphaltMat = new THREE.MeshLambertMaterial({ color: 0x3b3f46, side: THREE.DoubleSide });
  const trunkMat = new THREE.MeshLambertMaterial({ color: 0x6b4c32 });
  const frondMat = new THREE.MeshLambertMaterial({ color: 0x2f7a2c });
  const woodMat = new THREE.MeshLambertMaterial({ color: 0x6b4226 });
  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.9,
    roughness: 0.3,
  });

  // 1. Coastal Highway Connector & Palm-Lined Boulevard
  grp.add(buildRoadRibbon(SMOOTH_BEACH_CONN, 5.4, asphaltMat));
  grp.add(buildRoadRibbon(SMOOTH_BEACH_BLVD, 5.6, asphaltMat));

  // Green NH-53 Highway Signboard pointing toward "SEA BEACH" right at the junction!
  const jSign = new THREE.Group();
  const pL = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 4.8, 6), new THREE.MeshLambertMaterial({ color: 0x9ca3af }));
  pL.position.set(-2.0, 2.4, 0);
  const pR = pL.clone();
  pR.position.set(2.0, 2.4, 0);
  const board = new THREE.Mesh(
    new THREE.BoxGeometry(5.8, 2.2, 0.18),
    new THREE.MeshLambertMaterial({ map: createBeachSignTexture('SEA BEACH →', 'Coastal Highway  •  250 m') })
  );
  board.position.set(0, 4.2, 0);
  jSign.add(pL, pR, board);
  jSign.position.set(-23.5, sampleHeight(-23.5, -217, false), -217);
  jSign.rotation.y = Math.PI * 0.5;
  grp.add(jSign);

  // Also a welcoming "WELCOME TO SEA BEACH" arch sign at the boulevard T-junction (-12, -274)
  const bSign = new THREE.Group();
  const bp = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 4.0, 6), woodMat);
  bp.position.y = 2.0;
  const bb = new THREE.Mesh(
    new THREE.BoxGeometry(4.8, 1.8, 0.16),
    new THREE.MeshLambertMaterial({ map: createBeachSignTexture('SEA BEACH', 'Drive on Sand • Swim Safe') })
  );
  bb.position.y = 3.8;
  bSign.add(bp, bb);
  bSign.position.set(-24, sampleHeight(-24, -280, false), -280);
  grp.add(bSign);

  // 2. Wide Golden Sandy Beach Surface (dry sand transitioning into darker firm wet shoreline sand!)
  const sandGeo = new THREE.PlaneGeometry(520, 46, 52, 8);
  sandGeo.rotateX(-Math.PI / 2);
  const sPos = sandGeo.attributes.position;
  for (let i = 0; i < sPos.count; i++) {
    const wx = sPos.getX(i);
    const wz = -301 + sPos.getZ(i); // spans -278 to -324
    sPos.setY(i, sampleHeight(wx, wz, false) + 0.06);
    sPos.setZ(i, wz);
  }
  sandGeo.computeVertexNormals();
  const sandMat = new THREE.MeshLambertMaterial({ map: createSandTexture() });
  const sandMesh = new THREE.Mesh(sandGeo, sandMat);
  sandMesh.receiveShadow = true;
  grp.add(sandMesh);

  // 3. Animated Blue-Turquoise Ocean / Sea stretching smoothly past fog horizon!
  const oceanW = 1520;
  const oceanD = 880;
  const oceanGeo = new THREE.PlaneGeometry(oceanW, oceanD, 48, 26);
  oceanGeo.rotateX(-Math.PI / 2);
  const oPos = oceanGeo.attributes.position;
  const baseZ = -754; // spans -314 (shoreline) out to -1194 past horizon fog!
  const baseOceanPos = new Float32Array(oPos.array.length);
  for (let i = 0; i < oPos.count; i++) {
    const wz = baseZ + oPos.getZ(i);
    oPos.setZ(i, wz);
    baseOceanPos[i * 3] = oPos.getX(i);
    baseOceanPos[i * 3 + 1] = seaY;
    baseOceanPos[i * 3 + 2] = wz;
  }
  const oceanMat = new THREE.MeshStandardMaterial({
    color: 0x0284a8,
    emissive: 0x033c54,
    emissiveIntensity: 0.28,
    roughness: 0.16,
    metalness: 0.46,
    transparent: true,
    opacity: 0.95,
    side: THREE.DoubleSide,
  });
  const oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
  oceanMesh.position.y = seaY;
  grp.add(oceanMesh);

  // 4. White Shoreline Foam Ribbon lapping smoothly back and forth along the surf edge!
  const foamGeo = new THREE.PlaneGeometry(520, 4.8, 36, 1);
  foamGeo.rotateX(-Math.PI / 2);
  const foamMat = new THREE.MeshBasicMaterial({
    color: 0xe0f7ff,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });
  const foamMesh = new THREE.Mesh(foamGeo, foamMat);
  foamMesh.position.set(0, seaY + 0.09, -317.8);
  grp.add(foamMesh);

  // 5. Coconut Palm Trees lining the Coastal Boulevard (keep beach driving strip clear!)
  for (let x = -124; x <= 124; x += 22) {
    if (Math.abs(x + 12) < 11) continue; // Keep T-junction wide open!
    const palm = buildCoconutPalm(trunkMat, frondMat, (x * 0.17) % (Math.PI * 2));
    const pz = -266.2;
    palm.position.set(x, sampleHeight(x, pz, false), pz);
    grp.add(palm);
    colliders.push({ type: 'circle', x, z: pz, r: 0.36 });
  }
  for (let x = -114; x <= 114; x += 38) {
    const palm = buildCoconutPalm(trunkMat, frondMat, ((x + 19) * 0.23) % (Math.PI * 2));
    const pz = -282.5;
    palm.position.set(x, sampleHeight(x, pz, false), pz);
    grp.add(palm);
    colliders.push({ type: 'circle', x, z: pz, r: 0.36 });
  }

  // 6. Colorful Beach Shacks / Stalls tucked cleanly along upper dry edge (Z=-285)
  const shacks = [
    { x: -72, a: '#ef4444', b: '#fff7ed', label: 'GOA CHAI' },
    { x: -34, a: '#06b6d4', b: '#fefce8', label: 'NARIYAL' },
    { x: 26, a: '#f97316', b: '#fffbeb', label: 'BHUTTA' },
    { x: 68, a: '#22c55e', b: '#f0fdf4', label: 'SEA SHACK' },
  ];
  shacks.forEach((sc) => {
    const sh = buildBeachShack(sc.a, sc.b, sc.label, woodMat, bulbMat);
    const sz = -285.5;
    sh.position.set(sc.x, sampleHeight(sc.x, sz, false), sz);
    sh.rotation.y = Math.PI; // Faces ocean!
    grp.add(sh);
    colliders.push({ type: 'box', x: sc.x, z: sz, hw: 2.9, hl: 1.3 });
  });

  // 7. Colorful Beach Umbrellas & Wooden Seaside Benches facing the rolling waves
  const umbPairs = [
    ['#ef4444', '#facc15'],
    ['#0ea5e9', '#ffffff'],
    ['#f97316', '#fef3c7'],
    ['#10b981', '#ffffff'],
    ['#ec4899', '#fff7ed'],
  ];
  [-92, -62, -46, -24, 14, 42, 58, 86, 104, -108].forEach((ux, i) => {
    const [ca, cb] = umbPairs[i % umbPairs.length];
    const umb = buildUmbrella(ca, cb);
    const uz = -290.5 + (i % 2) * 3.0;
    umb.position.set(ux, sampleHeight(ux, uz, false), uz);
    grp.add(umb);
  });

  [-54, -28, 2, 34, 62, 92].forEach((bx) => {
    const bench = buildWoodBench(woodMat);
    const bz = -283.2;
    bench.position.set(bx, sampleHeight(bx, bz, false), bz);
    grp.add(bench);
  });

  // Extra coconut palms extending across widened coastal flanks (-220..-140 & +140..+220)
  [-218, -186, -154, 152, 184, 216].forEach((fx) => {
    const p = buildCoconutPalm(trunkMat, frondMat, (fx * 0.21) % (Math.PI * 2));
    const pz = -282.5;
    p.position.set(fx, sampleHeight(fx, pz, false), pz);
    grp.add(p);
    colliders.push({ type: "circle", x: fx, z: pz, r: 0.36 });
  });

  // 5 LIVE Cruising Big Boats / Ships in the expanded Arabian Sea!
  const shipSpecs = [
    { mesh: buildCargoShip(bulbMat), rx: 220, rz: 48, cz: -468, cx: 0, speed: 0.042, phase: 0.4, scale: 1.05, name: "MV Gujarat Cargo" },
    { mesh: buildCruiseShip(bulbMat), rx: 120, rz: 24, cz: -386, cx: 12, speed: -0.055, phase: 1.6, scale: 1.08, name: "Arabian Queen Ferry" },
    { mesh: buildFishingBoat(0x0284c7, 0xf8fafc, bulbMat), rx: 118, rz: 22, cz: -358, cx: -40, speed: 0.095, phase: 0.9, scale: 1.0, name: "Matsya 1" },
    { mesh: buildFishingBoat(0xdc2626, 0xfef3c7, bulbMat), rx: 132, rz: 26, cz: -368, cx: 45, speed: -0.088, phase: 3.8, scale: 0.95, name: "Sagar Rani" },
    { mesh: buildFishingBoat(0x16a34a, 0xf8fafc, bulbMat), rx: 185, rz: 34, cz: -432, cx: -10, speed: 0.078, phase: 5.2, scale: 1.1, name: "Daman Express" },
  ];
  const liveShips = [];
  shipSpecs.forEach((sp) => {
    sp.mesh.scale.setScalar(sp.scale);
    grp.add(sp.mesh);
    liveShips.push(sp);
  });

  // Beach crowd pedestrians are now managed by NpcCrowdManager (realistic Avaturn GLB clones)
  scene.add(grp);

  let waveAccum = 0;
  return {
    colliders,
    getShipPositions() {
      return liveShips.map((s) => ({ x: s.mesh.position.x, z: s.mesh.position.z, yaw: s.mesh.rotation.y, name: s.name }));
    },
    update(timeSec, nightFactor) {
      // Move & bob all 5 live big ships smoothly across the Arabian Sea!
      for (let i = 0; i < liveShips.length; i++) {
        const s = liveShips[i];
        const a = timeSec * s.speed + s.phase;
        const x = s.cx + Math.cos(a) * s.rx;
        const z = s.cz + Math.sin(a) * s.rz;
        const vx = -Math.sin(a) * s.rx * s.speed;
        const vz = Math.cos(a) * s.rz * s.speed;
        s.mesh.position.set(x, seaY + Math.sin(timeSec * 1.4 + s.phase) * 0.24, z);
        s.mesh.rotation.set(
          Math.sin(timeSec * 1.1 + s.phase) * 0.025,
          Math.atan2(vx, vz),
          Math.cos(timeSec * 1.35 + s.phase) * 0.035
        );
      }
      // Gentle rolling vertex waves (throttled ~30Hz for super smooth mobile FPS!)
      waveAccum += 1;
      if (waveAccum % 2 === 0) {
        for (let i = 0; i < oPos.count; i++) {
          const bx = baseOceanPos[i * 3];
          const bz = baseOceanPos[i * 3 + 2];
          // Taller gentle rollers far from shore, delicate lap near sand
          const shoreFade = Math.min(1, Math.max(0.15, (-314 - bz) / 36));
          const yOff =
            (Math.sin(bz * 0.14 + timeSec * 1.45) * 0.28 +
             Math.cos(bx * 0.08 + timeSec * 0.95) * 0.14) * shoreFade;
          oPos.setY(i, yOff);
        }
        oPos.needsUpdate = true;
      }

      // Lapping white foam strip along the wet shoreline!
      foamMesh.position.z = -317.8 + Math.sin(timeSec * 1.35) * 2.1;
      foamMat.opacity = 0.45 + Math.max(0, Math.sin(timeSec * 1.35)) * 0.38;

      // Subtle dusk/night deep-blue ocean tint & warm shack bulbs
      oceanMat.color.setHex(nightFactor > 0.5 ? 0x0b4f6e : 0x0ea5c6);
      oceanMat.emissiveIntensity = 0.22 + (1 - nightFactor) * 0.14;
      bulbMat.emissiveIntensity = 0.55 + nightFactor * 2.6;
    },
  };
}

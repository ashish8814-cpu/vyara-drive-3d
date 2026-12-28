// Peaceful Countryside Indian Village ("Gam") & Playable Safe House
// Lightweight procedural CanvasTextures & MeshLambertMaterial for silky 60 FPS mobile performance.
import * as THREE from 'three';
import { WORLD_CONFIG } from './config.js';
import { SMOOTH_GAM_ROAD, sampleHeight } from './terrain.js';

function createNaliyaRoofTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#a8472a';
  ctx.fillRect(0, 0, 256, 256);

  // Scalloped curved clay Desi Naliya roof tiles
  for (let row = 0; row < 16; row++) {
    const y = row * 16;
    const shade = (row % 2 === 0) ? 0 : 12;
    for (let col = 0; col < 16; col++) {
      const x = col * 16;
      const r = 152 + ((col * 17 + row * 11) % 28) - shade;
      const g = 66 + ((col * 7 + row * 5) % 20);
      const b = 40 + ((col * 5 + row * 3) % 14);
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.fillRect(x + 1, y + 1, 14, 15);
      // Curved highlight ridge on each half-barrel tile
      ctx.fillStyle = 'rgba(255, 210, 175, 0.22)';
      ctx.fillRect(x + 4, y + 1, 4, 14);
      // Deep shadow trough between rows
      ctx.fillStyle = 'rgba(42, 16, 10, 0.42)';
      ctx.fillRect(x, y + 14, 16, 2);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 1.5);
  if ('colorSpace' in tex) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createMudWallTexture(tint = '#dcc29e') {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = tint;
  ctx.fillRect(0, 0, 128, 128);
  // Subtle organic clay-plaster (mitti-lipan) trowel texture
  for (let i = 0; i < 240; i++) {
    const x = (i * 37) % 128;
    const y = (i * 53) % 128;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(130, 92, 54, 0.08)' : 'rgba(255, 246, 224, 0.1)';
    ctx.fillRect(x, y, 10 + (i % 8), 4 + (i % 5));
  }
  // Authentic terracotta plinth skirt along bottom
  ctx.fillStyle = '#9c5234';
  ctx.fillRect(0, 104, 128, 24);
  ctx.fillStyle = '#efe3cc';
  ctx.fillRect(0, 100, 128, 4);
  const tex = new THREE.CanvasTexture(c);
  if ('colorSpace' in tex) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createFarmFieldTexture(kind = 'paddy') {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = kind === 'mustard' ? '#a39a2b' : '#3a6f2d';
  ctx.fillRect(0, 0, 128, 128);
  for (let row = 0; row < 16; row++) {
    ctx.fillStyle = kind === 'mustard'
      ? (row % 2 === 0 ? '#caae2e' : '#5e7a28')
      : (row % 2 === 0 ? '#4d8b35' : '#2c5422');
    ctx.fillRect(0, row * 8, 128, 5);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  if ('colorSpace' in tex) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createWoodSignTexture(title, sub, bg = '#166534') {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 112;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 112);
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 240, 96);
  ctx.fillStyle = '#fef08a';
  ctx.font = '900 30px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 128, 42);
  ctx.fillStyle = '#f8fafc';
  ctx.font = '700 20px system-ui, sans-serif';
  ctx.fillText(sub, 128, 78);
  const tex = new THREE.CanvasTexture(c);
  if ('colorSpace' in tex) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildKachaGhar({ w, d, h, wallMat, roofMat, woodMat, plinthMat, isSafeHouse = false, lanternMat = null }) {
  const g = new THREE.Group();

  // Raised village veranda / otla platform
  const otla = new THREE.Mesh(new THREE.BoxGeometry(w + 1.4, 0.42, d + 2.6), plinthMat);
  otla.position.set(0, 0.21, 0.9);
  g.add(otla);

  // Main mud-plaster house box
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
  body.position.set(0, 0.42 + h * 0.5, 0);
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  // Traditional sloped Desi Naliya terracotta roof (wide eaves for shade!)
  const roofH = 1.9 + (isSafeHouse ? 0.35 : 0);
  const roofGeo = new THREE.ConeGeometry(Math.max(w, d) * 0.86, roofH, 4);
  roofGeo.rotateY(Math.PI * 0.25);
  const roof = new THREE.Mesh(roofGeo, roofMat);
  roof.scale.set((w + 2.2) / (Math.max(w, d) * 1.2), 1, (d + 3.4) / (Math.max(w, d) * 1.2));
  roof.position.set(0, 0.42 + h + roofH * 0.44, 0.5);
  roof.castShadow = true;
  g.add(roof);

  // Bamboo veranda support posts supporting front overhang
  const postXs = [-w * 0.42, w * 0.42];
  if (isSafeHouse) postXs.splice(1, 0, -2.25, 2.25);
  postXs.forEach((px) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, h - 0.1, 7), woodMat);
    post.position.set(px, 0.42 + (h - 0.1) * 0.5, d * 0.5 + 1.75);
    g.add(post);
  });

  // Carved wooden entrance door facing +Z
  const doorW = isSafeHouse ? 1.45 : 1.1;
  const doorH = isSafeHouse ? 2.15 : 1.85;
  const door = new THREE.Mesh(new THREE.BoxGeometry(doorW, doorH, 0.14), woodMat);
  door.position.set(0, 0.42 + doorH * 0.5, d * 0.5 + 0.04);
  g.add(door);

  // Shuttered front windows
  [-w * 0.3, w * 0.3].forEach((wx) => {
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.82, 0.1), woodMat);
    win.position.set(wx, 0.42 + h * 0.58, d * 0.5 + 0.04);
    g.add(win);
  });

  // Safe House extras: whitewashed doorway arch, warm hanging lantern, step mat
  if (isSafeHouse) {
    const archMat = new THREE.MeshLambertMaterial({ color: 0xfef9c3 });
    const archTop = new THREE.Mesh(new THREE.BoxGeometry(doorW + 0.55, 0.24, 0.22), archMat);
    archTop.position.set(0, 0.42 + doorH + 0.12, d * 0.5 + 0.1);
    g.add(archTop);

    const step = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.22, 0.85), plinthMat);
    step.position.set(0, 0.11, d * 0.5 + 2.55);
    g.add(step);

    const mat = new THREE.Mesh(
      new THREE.BoxGeometry(1.8, 0.05, 0.9),
      new THREE.MeshLambertMaterial({ color: 0x16a34a })
    );
    mat.position.set(0, 0.44, d * 0.5 + 1.15);
    g.add(mat);

    if (lanternMat) {
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), lanternMat);
      lamp.position.set(doorW * 0.72, 0.42 + 1.85, d * 0.5 + 0.35);
      g.add(lamp);
    }
  }

  return g;
}

export function buildPeacefulGamVillage(scene) {
  const grp = new THREE.Group();
  const colliders = [];
  const gam = WORLD_CONFIG.landmarks.gam;
  const sh = WORLD_CONFIG.landmarks.safeHouse;
  const baseY = gam.y;

  // Shared materials & textures
  const roofMat = new THREE.MeshLambertMaterial({ map: createNaliyaRoofTexture() });
  const mudCreamMat = new THREE.MeshLambertMaterial({ map: createMudWallTexture('#e3cfa8') });
  const mudOchreMat = new THREE.MeshLambertMaterial({ map: createMudWallTexture('#d9ab7c') });
  const mudPeachMat = new THREE.MeshLambertMaterial({ map: createMudWallTexture('#e0be9f') });
  const woodMat = new THREE.MeshLambertMaterial({ color: 0x4d2e19 });
  const plinthMat = new THREE.MeshLambertMaterial({ color: 0x9b5a3c });
  const strawMat = new THREE.MeshLambertMaterial({ color: 0xd4a94d });
  const stoneMat = new THREE.MeshLambertMaterial({ color: 0x8b867b });
  const leafDark = new THREE.MeshLambertMaterial({ color: 0x2f6829 });
  const leafMid = new THREE.MeshLambertMaterial({ color: 0x3f8233 });
  const trunkMat = new THREE.MeshLambertMaterial({ color: 0x5c4028 });
  const lanternMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.85,
    roughness: 0.3,
  });

  // 1. Narrow Countryside Dirt Road Ribbon leading from NH-53 SE curve to Gam courtyard
  const roadGeo = new THREE.BufferGeometry();
  const rPos = [];
  const rIdx = [];
  const halfW = 3.2;
  for (let i = 0; i < SMOOTH_GAM_ROAD.length; i++) {
    const p = SMOOTH_GAM_ROAD[i];
    const prev = SMOOTH_GAM_ROAD[Math.max(0, i - 1)];
    const next = SMOOTH_GAM_ROAD[Math.min(SMOOTH_GAM_ROAD.length - 1, i + 1)];
    const dx = next.x - prev.x;
    const dz = next.z - prev.z;
    const len = Math.hypot(dx, dz) || 1;
    const nx = -dz / len;
    const nz = dx / len;
    const lx = p.x + nx * halfW;
    const lz = p.z + nz * halfW;
    const rx = p.x - nx * halfW;
    const rz = p.z - nz * halfW;
    rPos.push(lx, sampleHeight(lx, lz, false) + 0.08, lz);
    rPos.push(rx, sampleHeight(rx, rz, false) + 0.08, rz);
    if (i < SMOOTH_GAM_ROAD.length - 1) {
      const b = i * 2;
      rIdx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
    }
  }
  roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(rPos, 3));
  roadGeo.setIndex(rIdx);
  roadGeo.computeVertexNormals();
  const roadMat = new THREE.MeshLambertMaterial({ color: 0xa0774e, side: THREE.DoubleSide });
  const roadMesh = new THREE.Mesh(roadGeo, roadMat);
  roadMesh.receiveShadow = true;
  grp.add(roadMesh);

  // Wooden signboard at NH-53 turnoff inviting players into the quiet village
  const turnSign = new THREE.Group();
  const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 3.2, 6), woodMat);
  sp.position.y = 1.6;
  const sb = new THREE.Mesh(
    new THREE.BoxGeometry(3.4, 1.5, 0.14),
    new THREE.MeshLambertMaterial({ map: createWoodSignTexture('SHANT GAM', 'Safe House →', '#166534') })
  );
  sb.position.y = 3.0;
  turnSign.add(sp, sb);
  turnSign.position.set(179, sampleHeight(179, 144, false), 144);
  turnSign.rotation.y = -Math.PI * 0.35;
  grp.add(turnSign);

  // 2. Player's Designated Safe House ("My Home") facing North onto courtyard!
  const safeHouseMesh = buildKachaGhar({
    w: 7.4,
    d: 5.8,
    h: 3.1,
    wallMat: mudCreamMat,
    roofMat,
    woodMat,
    plinthMat,
    isSafeHouse: true,
    lanternMat,
  });
  safeHouseMesh.position.set(sh.x, baseY, sh.z);
  safeHouseMesh.rotation.y = Math.PI; // Door faces North toward courtyard (doorZ = sh.z - 2.9 - 2.5)
  grp.add(safeHouseMesh);
  colliders.push({ type: 'box', x: sh.x, z: sh.z, hw: 4.1, hl: 3.4 });

  // Cozy "MY HOME" wooden plaque right beside the Safe House courtyard
  const homeSign = new THREE.Group();
  const hp = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.1, 2.5, 6), woodMat);
  hp.position.y = 1.25;
  const hb = new THREE.Mesh(
    new THREE.BoxGeometry(2.6, 1.15, 0.12),
    new THREE.MeshLambertMaterial({ map: createWoodSignTexture('MY HOME', 'Enter / Rest', '#15803d') })
  );
  hb.position.y = 2.45;
  homeSign.add(hp, hb);
  homeSign.position.set(sh.x + 5.2, baseY, sh.z - 5.4);
  homeSign.rotation.y = Math.PI;
  grp.add(homeSign);

  // Subtle emerald-green pulsing door trigger ring for "Enter Home / Rest"
  const doorRing = new THREE.Mesh(
    new THREE.RingGeometry(1.15, 1.65, 28).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0x22c55e, transparent: true, opacity: 0.78, side: THREE.DoubleSide, depthWrite: false })
  );
  doorRing.position.set(sh.doorX, baseY + 0.16, sh.doorZ);
  grp.add(doorRing);

  // Soft courtyard parking pad where player can park their favorite car/truck
  const parkPad = new THREE.Mesh(
    new THREE.PlaneGeometry(7.2, 10.2).rotateX(-Math.PI / 2),
    new THREE.MeshLambertMaterial({ color: 0xb99a74 })
  );
  parkPad.position.set(sh.yardX, baseY + 0.09, sh.yardZ);
  parkPad.receiveShadow = true;
  grp.add(parkPad);

  // 3. Four neighboring traditional Kacha Ghar mud houses around the peaceful village square
  const houses = [
    { x: 261, z: 207, rot: -Math.PI * 0.62, w: 6.0, d: 4.8, h: 2.7, mat: mudOchreMat },
    { x: 258, z: 185, rot: -Math.PI * 0.25, w: 5.6, d: 4.6, h: 2.6, mat: mudPeachMat },
    { x: 222, z: 213, rot: Math.PI * 0.62, w: 5.8, d: 4.8, h: 2.7, mat: mudOchreMat },
    { x: 221, z: 193, rot: Math.PI * 0.35, w: 5.4, d: 4.4, h: 2.5, mat: mudCreamMat },
  ];
  houses.forEach((hc) => {
    const hMesh = buildKachaGhar({
      w: hc.w,
      d: hc.d,
      h: hc.h,
      wallMat: hc.mat,
      roofMat,
      woodMat,
      plinthMat,
    });
    hMesh.position.set(hc.x, baseY, hc.z);
    hMesh.rotation.y = hc.rot;
    grp.add(hMesh);
    colliders.push({ type: 'box', x: hc.x, z: hc.z, hw: 3.1, hl: 3.1 });
  });

  // 4. Traditional Village Well (Kuvo) in the center square with pulley beam & bucket
  const well = new THREE.Group();
  const wellRing = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.9, 1.1, 14, 1, false), stoneMat);
  wellRing.position.y = 0.55;
  const wellWater = new THREE.Mesh(
    new THREE.CircleGeometry(1.42, 14).rotateX(-Math.PI / 2),
    new THREE.MeshLambertMaterial({ color: 0x164e63 })
  );
  wellWater.position.y = 1.02;
  const pL = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 3.0, 6), woodMat);
  pL.position.set(-1.55, 1.85, 0);
  const pR = pL.clone();
  pR.position.set(1.55, 1.85, 0);
  const beam = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.16, 0.18), woodMat);
  beam.position.set(0, 3.25, 0);
  const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.2, 0.42, 8), new THREE.MeshLambertMaterial({ color: 0x64748b }));
  bucket.position.set(0, 2.05, 0);
  well.add(wellRing, wellWater, pL, pR, beam, bucket);
  well.position.set(244, baseY, 196);
  grp.add(well);
  colliders.push({ type: 'circle', x: 244, z: 196, r: 1.95 });

  // 5. Lush Green Paddy & Golden Mustard Farm Fields surrounding the village
  const paddyMat = new THREE.MeshLambertMaterial({ map: createFarmFieldTexture('paddy') });
  const mustardMat = new THREE.MeshLambertMaterial({ map: createFarmFieldTexture('mustard') });
  const fields = [
    { x: 274, z: 170, w: 26, d: 22, mat: paddyMat },
    { x: 280, z: 224, w: 24, d: 26, mat: mustardMat },
    { x: 204, z: 228, w: 24, d: 20, mat: paddyMat },
    { x: 242, z: 162, w: 22, d: 16, mat: mustardMat },
  ];
  fields.forEach((f) => {
    const fm = new THREE.Mesh(new THREE.PlaneGeometry(f.w, f.d).rotateX(-Math.PI / 2), f.mat);
    fm.position.set(f.x, sampleHeight(f.x, f.z, false) + 0.08, f.z);
    fm.receiveShadow = true;
    grp.add(fm);
  });

  // 6. Golden Haystacks (Chara) beside the farms
  [
    [264, 178],
    [267, 174],
    [216, 222],
    [272, 218],
  ].forEach(([hx, hz]) => {
    const hs = new THREE.Mesh(new THREE.ConeGeometry(1.75, 2.25, 10), strawMat);
    hs.position.set(hx, sampleHeight(hx, hz, false) + 1.05, hz);
    grp.add(hs);
    colliders.push({ type: 'circle', x: hx, z: hz, r: 1.45 });
  });

  // 7. Signature Banyan Tree (Vad) near the well + outer village shade trees
  const banyan = new THREE.Group();
  const bTrunk = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 1.05, 4.6, 8), trunkMat);
  bTrunk.position.y = 2.3;
  banyan.add(bTrunk);
  [
    [0, 5.6, 0, 4.8, leafDark],
    [-2.4, 5.0, 1.2, 3.3, leafMid],
    [2.3, 5.2, -1.0, 3.4, leafMid],
    [0.8, 6.4, 1.6, 3.0, leafDark],
  ].forEach(([cx, cy, cz, cr, m]) => {
    const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(cr, 0), m);
    puff.scale.set(1.2, 0.72, 1.2);
    puff.position.set(cx, cy, cz);
    banyan.add(puff);
  });
  // Hanging aerial banyan roots
  [[-2.2, 0.5], [2.1, -0.8], [0.9, 1.8]].forEach(([rx, rz]) => {
    const root = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 4.6, 5), trunkMat);
    root.position.set(rx, 2.3, rz);
    banyan.add(root);
  });
  banyan.position.set(249, baseY, 193);
  grp.add(banyan);
  colliders.push({ type: 'circle', x: 249, z: 193, r: 0.95 });

  // Outer neem/mango shade trees
  [
    [230, 174], [254, 169], [270, 194], [268, 212],
    [254, 232], [228, 232], [208, 206], [210, 184],
  ].forEach(([tx, tz]) => {
    const t = new THREE.Group();
    const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, 3.4, 6), trunkMat);
    tr.position.y = 1.7;
    const cn = new THREE.Mesh(new THREE.DodecahedronGeometry(2.55, 0), leafMid);
    cn.scale.set(1.1, 0.8, 1.1);
    cn.position.y = 4.2;
    t.add(tr, cn);
    t.position.set(tx, sampleHeight(tx, tz, false), tz);
    grp.add(t);
    colliders.push({ type: 'circle', x: tx, z: tz, r: 0.42 });
  });

  scene.add(grp);
  return {
    colliders,
    doorRing,
    lanternMat,
    safeHouse: sh,
    update(timeSec, nightFactor) {
      doorRing.scale.setScalar(0.95 + Math.sin(timeSec * 3.2) * 0.08);
      lanternMat.emissiveIntensity = 0.65 + nightFactor * 2.4;
    },
  };
}

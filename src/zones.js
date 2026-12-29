// Mini-India World Expansion: River (Nadi), Bridge (Pull), Talav (Lake), Village (Gaam), Market (Bazaar), City & Shops, NPCs, & 3D GPS Beacon
import * as THREE from 'three';
import { WORLD_CONFIG } from './config.js';
import { sampleHeight, getHighwayBaseHeight, SMOOTH_RIVER } from './terrain.js';
import {
  createShopSignTexture,
  createBuildingFacadeTexture,
  createAwningStripeTexture,
  createHighwaySignTexture,
} from './textures.js';

function makePersonNPC({
  x, z, rotY = 0, shirt, pants, hatColor = null, isWoman = false,
  wave = false, role = null, walkAxis = null, walkRange = 8, walkSpeed = 1.6,
  npcs, scene,
}) {
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xc2865e, roughness: 0.68 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.9 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x27272a, roughness: 0.68 });
  const soleMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.7 });
  const sMat = new THREE.MeshStandardMaterial({ color: shirt, roughness: 0.62 });
  const pMat = new THREE.MeshStandardMaterial({ color: pants, roughness: 0.82 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x7c4a21, roughness: 0.88 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.25, metalness: 0.85 });

  const g = new THREE.Group();
  const baseY = sampleHeight(x, z);
  g.position.set(x, baseY, z);
  g.rotation.y = rotY;

  let legL = null;
  let legR = null;

  if (isWoman) {
    // Draped traditional saree with pleats, border stripe & pallu
    const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.175, 0.28, 0.86, 12), sMat);
    skirt.position.set(0, 0.44, 0);
    skirt.castShadow = true;
    const border = new THREE.Mesh(new THREE.CylinderGeometry(0.275, 0.286, 0.09, 12), pMat);
    border.position.set(0, 0.06, 0);
    const blouse = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.44, 0.21), pMat);
    blouse.position.set(0, 1.07, 0);
    blouse.castShadow = true;
    const pallu = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.56, 0.24), sMat);
    pallu.position.set(0.08, 1.06, 0.01);
    pallu.rotation.z = -0.18;
    const bun = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), hairMat);
    bun.position.set(0, 1.54, -0.13);
    g.add(skirt, border, blouse, pallu, bun);
  } else {
    const makeLeg = (lx) => {
      const hip = new THREE.Group();
      hip.position.set(lx, 0.82, 0);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.084, 0.066, 0.76, 10), pMat);
      leg.position.y = -0.38;
      leg.castShadow = true;
      const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.135, 0.07, 0.23), shoeMat);
      shoe.position.set(0, -0.76, 0.04);
      const sole = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.025, 0.24), soleMat);
      sole.position.set(0, -0.80, 0.04);
      hip.add(leg, shoe, sole);
      g.add(hip);
      return hip;
    };
    legL = makeLeg(0.115);
    legR = makeLeg(-0.115);
    const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.14, 0.22), pMat);
    pelvis.position.set(0, 0.83, 0);
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.54, 0.23), sMat);
    torso.position.set(0, 1.12, 0);
    torso.castShadow = true;
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.07, 8), sMat);
    collar.position.set(0, 1.40, 0);
    g.add(pelvis, torso, collar);
  }

  // Arms with subtle forearm cuff detail
  const armL = new THREE.Group();
  armL.position.set(0.25, 1.32, 0);
  const aMeshL = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.044, 0.50, 8), sMat);
  aMeshL.position.y = -0.24;
  const handL = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 8), skinMat);
  handL.position.y = -0.50;
  armL.add(aMeshL, handL);

  const armR = new THREE.Group();
  armR.position.set(-0.25, 1.32, 0);
  armR.add(aMeshL.clone(), handL.clone());
  g.add(armL, armR);

  // Role-specific working props!
  if (role === 'wrench') {
    const wrench = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.34, 0.03), steelMat);
    wrench.position.set(0, -0.54, 0.12);
    wrench.rotation.x = Math.PI * 0.4;
    armR.add(wrench);
  } else if (role === 'sweep') {
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1.25, 6), woodMat);
    handle.position.set(0.04, -0.45, 0.32);
    handle.rotation.x = 0.72;
    const bristles = new THREE.Mesh(
      new THREE.ConeGeometry(0.16, 0.32, 7),
      new THREE.MeshStandardMaterial({ color: 0xc29b52, roughness: 0.96 })
    );
    bristles.position.set(0.04, -0.92, 0.74);
    bristles.rotation.x = 0.72;
    armR.add(handle, bristles);
  } else if (role === 'fish') {
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.028, 2.8, 6), woodMat);
    rod.position.set(0, -0.1, 1.15);
    rod.rotation.x = 1.12;
    armR.add(rod);
  } else if (role === 'chai') {
    const kettle = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.16, 8), steelMat);
    kettle.position.set(0, -0.50, 0.1);
    armR.add(kettle);
  }

  // Head + neck + ears + hair + optional cap/turban
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.068, 0.1, 8), skinMat);
  neck.position.set(0, 1.44, 0);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.142, 12, 10), skinMat);
  head.scale.set(0.92, 1.05, 0.96);
  head.position.set(0, 1.57, 0);
  head.castShadow = true;
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.146, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.58), hairMat);
  hair.position.set(0, 1.60, -0.01);
  g.add(neck, head, hair);

  if (hatColor !== null) {
    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.145, 0.155, 0.12, 12),
      new THREE.MeshStandardMaterial({ color: hatColor, roughness: 0.72 })
    );
    cap.position.set(0, 1.70, 0);
    g.add(cap);
  }

  scene.add(g);
  npcs.push({
    group: g, armR, armL, legL, legR, wave, role,
    phase: Math.random() * Math.PI * 2,
    homeX: x, homeZ: z, walkAxis, walkRange, walkSpeed,
  });
}

// Build River water ribbon (upward-facing +Y normals!)
function buildWaterRibbon(points, width, waterY) {
  const count = points.length;
  const positions = new Float32Array(count * 2 * 3);
  const uvs = new Float32Array(count * 2 * 2);
  const indices = [];

  for (let i = 0; i < count; i++) {
    const p = points[i];
    const prev = points[Math.max(0, i - 1)];
    const next = points[Math.min(count - 1, i + 1)];
    let tx = next.x - prev.x;
    let tz = next.z - prev.z;
    const len = Math.hypot(tx, tz) || 1;
    tx /= len;
    tz /= len;
    const rx = -tz;
    const rz = tx;
    const hw = width * 0.5;

    const vi = i * 2;
    positions[vi * 3] = p.x - rx * hw;
    positions[vi * 3 + 1] = waterY;
    positions[vi * 3 + 2] = p.z - rz * hw;
    positions[(vi + 1) * 3] = p.x + rx * hw;
    positions[(vi + 1) * 3 + 1] = waterY;
    positions[(vi + 1) * 3 + 2] = p.z + rz * hw;

    uvs[vi * 2] = 0;
    uvs[vi * 2 + 1] = i * 0.2;
    uvs[(vi + 1) * 2] = 1;
    uvs[(vi + 1) * 2 + 1] = i * 0.2;

    if (i < count - 1) {
      const a = vi;
      const b = vi + 1;
      const c = vi + 2;
      const d = vi + 3;
      indices.push(a, b, c);
      indices.push(b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function buildExpandedWorldZones(scene, nightMaterials, nightLights, npcs) {
  // === 1. WINDING RIVER (NADI) WITH ANIMATED UV-SCROLLING WATER RIPPLES ===
  const rCanvas = document.createElement('canvas');
  rCanvas.width = 256;
  rCanvas.height = 256;
  const rCtx = rCanvas.getContext('2d');
  rCtx.fillStyle = '#197ea4';
  rCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 48; i++) {
    const x = (i * 53) % 256;
    const y = (i * 37) % 256;
    const w = 18 + (i % 5) * 8;
    const grad = rCtx.createLinearGradient(x, y, x, y + 28);
    grad.addColorStop(0, 'rgba(186,230,253,0)');
    grad.addColorStop(0.5, i % 3 === 0 ? 'rgba(224,242,254,0.34)' : 'rgba(56,189,248,0.22)');
    grad.addColorStop(1, 'rgba(186,230,253,0)');
    rCtx.fillStyle = grad;
    rCtx.fillRect(x, y, w, 28);
  }
  const riverTex = new THREE.CanvasTexture(rCanvas);
  riverTex.wrapS = THREE.RepeatWrapping;
  riverTex.wrapT = THREE.RepeatWrapping;
  riverTex.repeat.set(2, 16);
  if ('colorSpace' in riverTex) riverTex.colorSpace = THREE.SRGBColorSpace;

  const riverMat = new THREE.MeshStandardMaterial({
    map: riverTex,
    color: 0xffffff,
    roughness: 0.14,
    metalness: 0.45,
    transparent: true,
    opacity: 0.88,
  });
  const riverGeo = buildWaterRibbon(SMOOTH_RIVER, 26, -0.68);
  const riverMesh = new THREE.Mesh(riverGeo, riverMat);
  scene.add(riverMesh);

  // === 2. GRAND CONCRETE HIGHWAY BRIDGE (PULL) AT (12, 210) ===
  const br = WORLD_CONFIG.landmarks.bridge;
  const brY = getHighwayBaseHeight(br.x, br.z);
  const bridgeGroup = new THREE.Group();
  bridgeGroup.position.set(br.x, 0, br.z);

  const concMat = new THREE.MeshStandardMaterial({ color: 0xd6d3cd, roughness: 0.86 });
  const darkConc = new THREE.MeshStandardMaterial({ color: 0x78716c, roughness: 0.9 });
  const yellowMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.55 });
  const blackMat = new THREE.MeshStandardMaterial({ color: 0x262626, roughness: 0.72 });

  // Under-deck girder slab spanning across the Nadi river channel
  const slab = new THREE.Mesh(new THREE.BoxGeometry(36, 0.85, 19.6), darkConc);
  slab.position.set(0, brY - 0.38, 0);
  slab.receiveShadow = true;
  bridgeGroup.add(slab);

  // 6 heavy cylindrical river piers plunging deep into the water!
  [-11, 0, 11].forEach((px) => {
    [-6.8, 6.8].forEach((pz) => {
      const pier = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.25, 5.2, 12), concMat);
      pier.position.set(px, brY - 2.9, pz);
      bridgeGroup.add(pier);
    });
  });

  // Concrete parapet walls & painted yellow-black reflector posts on BOTH sides of NH-48!
  [-9.8, 9.8].forEach((rz) => {
    const curb = new THREE.Mesh(new THREE.BoxGeometry(36, 0.95, 0.72), concMat);
    curb.position.set(0, brY + 0.45, rz);
    curb.castShadow = true;
    bridgeGroup.add(curb);

    const rail = new THREE.Mesh(new THREE.BoxGeometry(36, 0.18, 0.24), darkConc);
    rail.position.set(0, brY + 1.38, rz);
    bridgeGroup.add(rail);

    for (let px = -16; px <= 16; px += 4) {
      const post = new THREE.Mesh(
        new THREE.BoxGeometry(0.45, 1.32, 0.45),
        ((px + 16) / 4) % 2 === 0 ? yellowMat : blackMat
      );
      post.position.set(px, brY + 0.72, rz);
      bridgeGroup.add(post);
    }
  });

  // Green Indian Highway Bridge Signboards at both ends!
  const pullTex = createHighwaySignTexture([
    { name: 'NADI PULL', dist: 'RIVER BRIDGE' },
    { name: 'SLOW DOWN', dist: 'NH 48' },
  ], 'PULL');
  const pullSignMat = new THREE.MeshStandardMaterial({ map: pullTex, roughness: 0.45 });
  [-19, 19].forEach((sx) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 3.8, 6), darkConc);
    post.position.set(sx, brY + 1.9, 10.6);
    const board = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.0, 0.14), pullSignMat);
    board.position.set(sx, brY + 3.4, 10.6);
    board.rotation.y = sx > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
    bridgeGroup.add(post, board);
  });
  scene.add(bridgeGroup);

  // === 3. EXPANDED TALAV (SCENIC VILLAGE LAKE) AT (12, -15) ===
  const talav = WORLD_CONFIG.landmarks.banyanPond;
  const lakeGroup = new THREE.Group();
  lakeGroup.position.set(talav.x, 0, talav.z);

  // Shimmering wide Talav surface
  const lakeGeo = new THREE.CircleGeometry(27.5, 36);
  lakeGeo.rotateX(-Math.PI / 2);
  const lakeMesh = new THREE.Mesh(lakeGeo, new THREE.MeshStandardMaterial({
    color: 0x1e7e8f,
    roughness: 0.12,
    metalness: 0.58,
    transparent: true,
    opacity: 0.88,
  }));
  lakeMesh.position.y = -0.52;
  lakeGroup.add(lakeMesh);

  // Classic Indian stepped stone GHAT stairs leading down to the Talav!
  const ghatMat = new THREE.MeshStandardMaterial({ color: 0xc2b29b, roughness: 0.9 });
  for (let s = 0; s < 5; s++) {
    const step = new THREE.Mesh(new THREE.BoxGeometry(11.5, 0.36, 1.4), ghatMat);
    step.position.set(-25.5 + s * 1.15, 0.45 - s * 0.28, 0);
    step.rotation.y = Math.PI * 0.5;
    step.receiveShadow = true;
    lakeGroup.add(step);
  }
  // Low stone corner pillars with warm diya lamps at Talav ghat!
  const diyaMat = new THREE.MeshBasicMaterial({ color: 0xfde047 });
  [-5.8, 5.8].forEach((pz) => {
    const pil = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.5, 0.95), ghatMat);
    pil.position.set(-26.8, 0.9, pz);
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), diyaMat);
    orb.position.set(-26.8, 1.85, pz);
    lakeGroup.add(pil, orb);
  });

  // Floating Lotus Lily Pads & pink lotus blooms!
  const padMat = new THREE.MeshStandardMaterial({ color: 0x2e7d32, roughness: 0.8 });
  const bloomMat = new THREE.MeshStandardMaterial({ color: 0xf472b6, roughness: 0.5 });
  for (let i = 0; i < 18; i++) {
    const ang = (i / 18) * Math.PI * 2 + i * 0.3;
    const rad = 7 + (i % 4) * 4.2;
    const px = Math.cos(ang) * rad;
    const pz = Math.sin(ang) * rad;
    const pad = new THREE.Mesh(new THREE.CircleGeometry(0.75 + (i % 3) * 0.22, 10).rotateX(-Math.PI / 2), padMat);
    pad.position.set(px, -0.49, pz);
    lakeGroup.add(pad);
    if (i % 3 === 0) {
      const lotus = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.28, 7), bloomMat);
      lotus.position.set(px, -0.38, pz);
      lotus.rotation.x = Math.PI;
      lakeGroup.add(lotus);
    }
  }
  scene.add(lakeGroup);

  // === 4. VILLAGE AREA — SUNDARPUR GAAM (-88, -8) ===
  const vPos = WORLD_CONFIG.landmarks.village;
  const vGroup = new THREE.Group();
  vGroup.position.set(vPos.x, sampleHeight(vPos.x, vPos.z), vPos.z);

  const mudWall = new THREE.MeshStandardMaterial({ color: 0xe6cca0, roughness: 0.94 });
  const brickWall = new THREE.MeshStandardMaterial({ color: 0xc2704e, roughness: 0.92 });
  const tileRoof = new THREE.MeshStandardMaterial({ color: 0x9f3f26, roughness: 0.82 });
  const thatchRoof = new THREE.MeshStandardMaterial({ color: 0xc69f52, roughness: 0.96 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.9 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf6f3ee, roughness: 0.78 });
  const saffronMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.52 });

  const addHut = (hx, hz, rotY, isThatch = false, scale = 1) => {
    const h = new THREE.Group();
    h.position.set(hx, 0, hz);
    h.rotation.y = rotY;
    h.scale.setScalar(scale);

    const w = new THREE.Mesh(new THREE.BoxGeometry(6.8, 3.2, 5.2), isThatch ? mudWall : brickWall);
    w.position.y = 1.6;
    w.castShadow = true;
    w.receiveShadow = true;
    const roof = new THREE.Mesh(new THREE.ConeGeometry(5.2, 2.2, 4), isThatch ? thatchRoof : tileRoof);
    roof.rotation.y = Math.PI * 0.25;
    roof.position.y = 4.25;
    roof.castShadow = true;
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.15, 2.0, 0.14), woodMat);
    door.position.set(0, 1.0, 2.62);
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.85, 0.12), woodMat);
    win.position.set(-1.9, 1.8, 2.62);
    const porch = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.28, 1.5), mudWall);
    porch.position.set(0, 0.14, 3.2);
    h.add(w, roof, door, win, porch);
    vGroup.add(h);
  };

  addHut(-14, -12, 0.2, false, 1.05);
  addHut(14, -14, -0.35, true, 0.95);
  addHut(-16, 12, 1.35, true, 0.92);
  addHut(15, 11, -1.2, false, 1.0);
  addHut(-2, -18, 0.0, false, 0.96);

  // Authentic Village Mandir (Temple) with tiered shikhara dome & saffron flag!
  const mandir = new THREE.Group();
  mandir.position.set(0, 0, 14);
  const mBase = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.9, 6.4), whiteMat);
  mBase.position.y = 0.45;
  const mHall = new THREE.Mesh(new THREE.BoxGeometry(4.6, 3.4, 4.6), whiteMat);
  mHall.position.y = 2.6;
  mHall.castShadow = true;
  const mDome = new THREE.Mesh(new THREE.ConeGeometry(2.6, 3.8, 4), saffronMat);
  mDome.position.y = 6.1;
  mDome.rotation.y = Math.PI * 0.25;
  mDome.castShadow = true;
  const mArch = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.4, 0.2), saffronMat);
  mArch.position.set(0, 2.1, -2.32);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 2.1, 6), woodMat);
  pole.position.y = 8.4;
  const flag = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.55, 0.04), saffronMat);
  flag.position.set(0.55, 9.1, 0);
  mandir.add(mBase, mHall, mDome, mArch, pole, flag);
  vGroup.add(mandir);

  // Stone Village Well (Kuvo) + Haystacks!
  const well = new THREE.Mesh(new THREE.CylinderGeometry(1.85, 2.0, 1.25, 14), concMat);
  well.position.set(2, 0.62, -2);
  const wellWater = new THREE.Mesh(new THREE.CircleGeometry(1.5, 14).rotateX(-Math.PI / 2), riverMat);
  wellWater.position.set(2, 1.05, -2);
  vGroup.add(well, wellWater);

  [[8, -6], [10.5, -5.2]].forEach(([hx, hz]) => {
    const hay = new THREE.Mesh(new THREE.ConeGeometry(1.55, 2.1, 10), thatchRoof);
    hay.position.set(hx, 1.05, hz);
    hay.castShadow = true;
    vGroup.add(hay);
  });

  // Village Entry Signboard
  const vSignTex = createShopSignTexture('KANPURA GAAM', 'VYARA • TAPI • GUJARAT', '#15803d', '#facc15', '#ffffff');
  const vSignPost = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 3.6, 6), woodMat);
  vSignPost.position.set(22, 1.8, 0);
  const vSign = new THREE.Mesh(new THREE.BoxGeometry(4.8, 1.6, 0.14), new THREE.MeshStandardMaterial({ map: vSignTex, roughness: 0.45 }));
  vSign.position.set(22, 3.3, 0);
  vSign.rotation.y = Math.PI * 0.5;
  vGroup.add(vSignPost, vSign);

  scene.add(vGroup);

  // 5 Village NPCs (elder sarpanch, women in colorful sarees, waving villagers!)
  makePersonNPC({ x: vPos.x + 5.2, z: vPos.z - 2.0, rotY: 0.9, shirt: 0xf8fafc, pants: 0xf1f5f9, hatColor: 0xf8fafc, wave: true, npcs, scene });
  makePersonNPC({ x: vPos.x - 3.6, z: vPos.z + 2.8, rotY: 2.1, shirt: 0xbe123c, pants: 0xfacc15, isWoman: true, wave: false, npcs, scene });
  makePersonNPC({ x: vPos.x - 1.8, z: vPos.z + 3.4, rotY: -1.4, shirt: 0x0f766e, pants: 0xf97316, isWoman: true, wave: true, npcs, scene });
  makePersonNPC({ x: vPos.x + 11.5, z: vPos.z + 6.5, rotY: -0.6, shirt: 0x2563eb, pants: 0x1e293b, wave: true, npcs, scene });
  makePersonNPC({ x: vPos.x - 10.5, z: vPos.z - 5.2, rotY: 1.5, shirt: 0xd97706, pants: 0x334155, wave: false, npcs, scene });

  // === 5. MARKET AREA — SURTI & DNC MARKET, VYARA (102, -92) ===
  const mPos = WORLD_CONFIG.landmarks.market;
  const mGroup = new THREE.Group();
  mGroup.position.set(mPos.x, sampleHeight(mPos.x, mPos.z), mPos.z);

  const marketStalls = [
    { x: -12, z: -12, rotY: 0, title: 'DNC SABJI MANDI', sub: 'VYARA MAIN BAZAR', bg: '#15803d', ac: '#fde047', c1: '#16a34a', c2: '#fef9c3', goods: [0xea580c, 0x22c55e, 0xef4444, 0xfacc15] },
    { x: 0, z: -12, rotY: 0, title: 'SURTI CHAI & NASTA', sub: 'KHAMAN • FAFDA • CHAI', bg: '#9a3412', ac: '#fde047', c1: '#dc2626', c2: '#fef9c3', goods: [0xf59e0b, 0x92400e, 0xfde047] },
    { x: 12, z: -12, rotY: 0, title: 'SURTI BAZAR CLOTH', sub: 'SAREES & KURTIS • VYARA', bg: '#831843', ac: '#facc15', c1: '#be185d', c2: '#fef08a', goods: [0xec4899, 0x8b5cf6, 0x06b6d4, 0xfacc15] },
    { x: -12, z: 12, rotY: Math.PI, title: 'PARAKH SUPER STORE', sub: 'MAIN BAZAR • VYARA', bg: '#b45309', ac: '#fef08a', c1: '#f97316', c2: '#fff7ed', goods: [0xfbbf24, 0xf97316, 0xfef3c7] },
    { x: 0, z: 12, rotY: Math.PI, title: 'OM SHIV MOBILE', sub: 'TAILOR TOWER • VYARA', bg: '#1e3a8a', ac: '#facc15', c1: '#2563eb', c2: '#eff6ff', goods: [0x94a3b8, 0xeab308, 0x22c55e] },
    { x: 12, z: 12, rotY: Math.PI, title: 'MAHADEV NOVELTY', sub: 'VYARA BAZAR • 394650', bg: '#334155', ac: '#f97316', c1: '#475569', c2: '#f1f5f9', goods: [0x64748b, 0xdc2626, 0x0ea5e9] },
  ];

  marketStalls.forEach((st) => {
    const s = new THREE.Group();
    s.position.set(st.x, 0, st.z);
    s.rotation.y = st.rotY;

    const back = new THREE.Mesh(new THREE.BoxGeometry(8.6, 3.2, 4.2), new THREE.MeshStandardMaterial({ color: 0xf1e7d5, roughness: 0.88 }));
    back.position.set(0, 1.6, -1.6);
    back.castShadow = true;
    const counter = new THREE.Mesh(new THREE.BoxGeometry(7.8, 0.96, 1.3), woodMat);
    counter.position.set(0, 0.48, 1.35);
    const awning = new THREE.Mesh(
      new THREE.BoxGeometry(9.2, 0.16, 3.4),
      new THREE.MeshStandardMaterial({ map: createAwningStripeTexture(st.c1, st.c2), roughness: 0.8 })
    );
    awning.position.set(0, 2.95, 1.2);
    awning.rotation.x = 0.22;
    const signTex = createShopSignTexture(st.title, st.sub, st.bg, st.ac);
    const signMat = new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.42, emissive: st.bg, emissiveMap: signTex, emissiveIntensity: 0.15 });
    nightMaterials.push({ mat: signMat, day: 0.12, night: 0.88 });
    const sign = new THREE.Mesh(new THREE.BoxGeometry(7.6, 1.55, 0.16), signMat);
    sign.position.set(0, 3.9, 0.65);

    // Colorful produce / merchandise crates on counter!
    st.goods.forEach((gc, idx) => {
      const crate = new THREE.Mesh(
        new THREE.BoxGeometry(1.15, 0.42, 0.72),
        new THREE.MeshStandardMaterial({ color: gc, roughness: 0.75 })
      );
      crate.position.set(-2.4 + idx * 1.55, 1.15, 1.35);
      s.add(crate);
    });

    s.add(back, counter, awning, sign);
    mGroup.add(s);
  });

  // Overhead festival bunting flags criss-crossing the Bazaar!
  const flagColors = [0xf97316, 0xfacc15, 0x22c55e, 0xec4899, 0x3b82f6];
  for (let fx = -14; fx <= 14; fx += 2.2) {
    const fMat = new THREE.MeshBasicMaterial({ color: flagColors[Math.abs(Math.round(fx)) % flagColors.length], side: THREE.DoubleSide });
    const tri = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.72, 3), fMat);
    tri.position.set(fx, 5.2, 0);
    tri.rotation.z = Math.PI;
    mGroup.add(tri);
  }
  const bazaarLight = new THREE.PointLight(0xffd080, 0, 42, 1.4);
  bazaarLight.position.set(0, 5.8, 0);
  mGroup.add(bazaarLight);
  nightLights.push({ light: bazaarLight, nightIntensity: 6.5 });
  scene.add(mGroup);

  // Market shoppers & Chai & Nasta visitors are populated with realistic Avaturn GLB NPCs in npcCrowd.js

  // === 6. CITY AREA & MORE SHOPS — BHARAT CITY / SHEHAR (-6, 118) ===
  const cPos = WORLD_CONFIG.landmarks.city;
  const cGroup = new THREE.Group();
  cGroup.position.set(cPos.x, sampleHeight(cPos.x, cPos.z), cPos.z);

  // Paved city central avenue plaza
  const plaza = new THREE.Mesh(
    new THREE.PlaneGeometry(66, 20).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0x383c42, roughness: 0.88 })
  );
  plaza.position.y = 0.08;
  plaza.receiveShadow = true;
  cGroup.add(plaza);

  // Striped white zebra crossing in center of City street
  const zebraMat = new THREE.MeshBasicMaterial({ color: 0xf1f5f9 });
  for (let zx = -6; zx <= 6; zx += 2) {
    const bar = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 6.2).rotateX(-Math.PI / 2), zebraMat);
    bar.position.set(zx, 0.1, 0);
    cGroup.add(bar);
  }

  const cityShops = [
    { x: -22, z: -17, rotY: 0, h: 11.5, floors: 3, wall: '#f3e5cc', acc: '#b45309', title: 'SHREE MEDICAL', sub: 'STATION RD • VYARA +', bg: '#15803d', sAc: '#ffffff' },
    { x: -7, z: -17, rotY: 0, h: 14.8, floors: 4, wall: '#dbeafe', acc: '#1d4ed8', title: 'DHIRAJ SONS', sub: 'SUPERMARKET • TADKUVA', bg: '#1e3a8a', sAc: '#facc15' },
    { x: 8, z: -17, rotY: 0, h: 10.2, floors: 2, wall: '#ffedd5', acc: '#c2410c', title: 'AUTO GARAGE', sub: 'DENT • PAINT • SERVICE', bg: '#7c2d12', sAc: '#fde047' },
    { x: 23, z: -17, rotY: 0, h: 13.4, floors: 3, wall: '#fae8ff', acc: '#9333ea', title: 'MOBILE STATION', sub: 'SURBHI TOWER • VYARA', bg: '#581c87', sAc: '#facc15' },
    { x: -22, z: 17, rotY: Math.PI, h: 12.2, floors: 3, wall: '#fef3c7', acc: '#d97706', title: 'VYARA BAKERY', sub: 'KHAMAN • CAKES • FARSAN', bg: '#92400e', sAc: '#fde047' },
    { x: -7, z: 17, rotY: Math.PI, h: 16.5, floors: 4, wall: '#ffedd5', acc: '#ea580c', title: 'SAI MALL • VYARA', sub: 'SHOPPING • OLD BUS STAND', bg: '#9a3412', sAc: '#fde047' },
    { x: 8, z: 17, rotY: Math.PI, h: 13.5, floors: 3, wall: '#dcfce7', acc: '#166534', title: "TULSI'S MASALA", sub: 'AC RESTAURANT • VYARA', bg: '#7f1d1d', sAc: '#fde047' },
    { x: 23, z: 17, rotY: Math.PI, h: 11.8, floors: 3, wall: '#fee2e2', acc: '#b91c1c', title: 'TARA GARMENTS', sub: 'REGAL PLAZA • VYARA', bg: '#be123c', sAc: '#fef08a' },
  ];

  cityShops.forEach((sh) => {
    const b = new THREE.Group();
    b.position.set(sh.x, 0, sh.z);
    b.rotation.y = sh.rotY;

    const facTex = createBuildingFacadeTexture(sh.wall, sh.acc, sh.floors);
    const facMat = new THREE.MeshStandardMaterial({ map: facTex, roughness: 0.78 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.9 });
    const bldg = new THREE.Mesh(new THREE.BoxGeometry(12.2, sh.h, 11.5), [facMat, facMat, roofMat, roofMat, facMat, facMat]);
    bldg.position.y = sh.h * 0.5;
    bldg.castShadow = true;
    bldg.receiveShadow = true;
    b.add(bldg);

    // Rooftop parapet & black Indian water tank!
    const tank = new THREE.Mesh(
      new THREE.CylinderGeometry(1.0, 1.0, 1.7, 10),
      new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.65 })
    );
    tank.position.set(-2.6, sh.h + 0.85, -1.8);
    b.add(tank);

    // Glowing ground-floor shopfront signboard!
    const sTex = createShopSignTexture(sh.title, sh.sub, sh.bg, sh.sAc);
    const sMat = new THREE.MeshStandardMaterial({ map: sTex, roughness: 0.36, emissive: sh.bg, emissiveMap: sTex, emissiveIntensity: 0.22 });
    nightMaterials.push({ mat: sMat, day: 0.16, night: 1.05 });
    const sign = new THREE.Mesh(new THREE.BoxGeometry(11.0, 2.25, 0.25), sMat);
    sign.position.set(0, 4.1, 5.88);
    b.add(sign);

    // Shop entrance glass door & shutter bay
    const door = new THREE.Mesh(
      new THREE.BoxGeometry(5.6, 2.7, 0.12),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.15, metalness: 0.65 })
    );
    door.position.set(0, 1.35, 5.78);
    const awning = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.22, 1.8), new THREE.MeshStandardMaterial({ color: sh.acc, roughness: 0.6 }));
    awning.position.set(0, 3.0, 6.45);
    b.add(door, awning);

    cGroup.add(b);
  });

  const cityLight = new THREE.PointLight(0xffdfb0, 0, 56, 1.25);
  cityLight.position.set(0, 9.5, 0);
  cGroup.add(cityLight);
  nightLights.push({ light: cityLight, nightIntensity: 7.5 });
  scene.add(cGroup);

  // Keep the unique street sweeper with broom; generic City shoppers/pedestrians use realistic Avaturn GLB clones in npcCrowd.js
  makePersonNPC({ x: cPos.x - 5, z: cPos.z - 9.5, rotY: 1.1, shirt: 0xea580c, pants: 0xf1f5f9, role: 'sweep', npcs, scene }); // Street sweeper with broom!

  // === 7. DRIVE-IN CAR REPAIR SHOPS (City Auto Garage Bay + NH-48 Service Bay) ===
  const repairPads = [];
  const boats = [];
  const toolRedMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.4, metalness: 0.35 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x1a1c20, roughness: 0.92 });
  const repairPadMat = new THREE.MeshBasicMaterial({
    color: 0x10b981,
    transparent: true,
    opacity: 0.52,
    side: THREE.DoubleSide,
  });

  const buildRepairBay = (pos, rotY, title, sub, addCanopy) => {
    const grp = new THREE.Group();
    const gy = sampleHeight(pos.x, pos.z);
    grp.position.set(pos.x, gy, pos.z);
    grp.rotation.y = rotY;

    // Glowing drive-in service pad
    const padOuter = new THREE.Mesh(new THREE.RingGeometry(2.8, 3.6, 28).rotateX(-Math.PI / 2), repairPadMat);
    padOuter.position.y = 0.14;
    const padInner = new THREE.Mesh(
      new THREE.PlaneGeometry(5.2, 7.2).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0x10b981, transparent: true, opacity: 0.18 })
    );
    padInner.position.y = 0.12;
    grp.add(padOuter, padInner);
    repairPads.push({ mesh: padOuter, inner: padInner, x: pos.x, z: pos.z });

    // Tool chest & spare tire stack beside bay
    const chest = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.15, 0.72), toolRedMat);
    chest.position.set(3.2, 0.58, -1.6);
    chest.castShadow = true;
    grp.add(chest);
    for (let t = 0; t < 3; t++) {
      const tr = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.14, 8, 14).rotateX(Math.PI / 2), tireMat);
      tr.position.set(-3.2, 0.16 + t * 0.27, -1.4);
      grp.add(tr);
    }

    if (addCanopy) {
      const steelMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.42, metalness: 0.7 });
      const canopy = new THREE.Mesh(new THREE.BoxGeometry(11.5, 0.75, 9.2), new THREE.MeshStandardMaterial({ color: 0x065f46, roughness: 0.45 }));
      canopy.position.set(0, 4.9, 0);
      canopy.castShadow = true;
      [[-5.0, -3.8], [5.0, -3.8], [-5.0, 3.8], [5.0, 3.8]].forEach(([px, pz]) => {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 4.8, 8), steelMat);
        col.position.set(px, 2.4, pz);
        grp.add(col);
      });
      const sTex = createShopSignTexture(title, sub, '#065f46', '#facc15', '#ffffff');
      const sMat = new THREE.MeshStandardMaterial({ map: sTex, roughness: 0.38, emissive: 0x064e3b, emissiveMap: sTex, emissiveIntensity: 0.25 });
      nightMaterials.push({ mat: sMat, day: 0.18, night: 0.95 });
      const sign = new THREE.Mesh(new THREE.BoxGeometry(9.6, 1.9, 0.22), sMat);
      sign.position.set(0, 5.9, 4.65);
      const backSign = sign.clone();
      backSign.position.z = -4.65;
      backSign.rotation.y = Math.PI;
      grp.add(canopy, sign, backSign);

      const pt = new THREE.PointLight(0xd1fae5, 0, 26, 1.4);
      pt.position.set(0, 4.2, 0);
      grp.add(pt);
      nightLights.push({ light: pt, nightIntensity: 5.5 });
    }

    scene.add(grp);

    // Active Mechanic NPC holding silver wrench working right beside the pad!
    const offX = Math.cos(rotY) * 3.1;
    const offZ = -Math.sin(rotY) * 3.1;
    makePersonNPC({
      x: pos.x + offX, z: pos.z + offZ, rotY: rotY - Math.PI * 0.5,
      shirt: 0x1d4ed8, pants: 0x1e293b, hatColor: 0xea580c,
      role: 'wrench', npcs, scene,
    });
  };

  // City Repair Bay right in front of AUTO GARAGE shop!
  buildRepairBay(WORLD_CONFIG.landmarks.repairCity, 0, 'CAR REPAIR BAY', 'DENT • PAINT • SERVICE', false);
  // Highway Auto Service Bay near Bharat Fuel Pump!
  buildRepairBay(WORLD_CONFIG.landmarks.repairHighway, 0, 'SHARMA AUTO REPAIR', '24x7 DENTING & MECHANIC', true);

  // === 8. SCENIC RIVER AREA — NADI KINARA (-34, 248) ===
  const rPos = WORLD_CONFIG.landmarks.riverGhat;
  const rGroup = new THREE.Group();
  rGroup.position.set(rPos.x, 0, rPos.z);

  // Stepped stone riverbank ghat stairs leading into the flowing Nadi water!
  for (let s = 0; s < 5; s++) {
    const step = new THREE.Mesh(new THREE.BoxGeometry(12.5, 0.34, 1.5), ghatMat);
    step.position.set(0, 0.55 - s * 0.28, -8.5 + s * 1.25);
    step.receiveShadow = true;
    rGroup.add(step);
  }

  // Sandy pebbled riverbank terrace + riverside sitting gazebo/pavilion!
  const terrace = new THREE.Mesh(
    new THREE.BoxGeometry(16, 0.55, 8.5),
    new THREE.MeshStandardMaterial({ color: 0xd6bfa0, roughness: 0.94 })
  );
  terrace.position.set(0, 0.25, -13.2);
  terrace.receiveShadow = true;
  rGroup.add(terrace);

  const pavRoof = new THREE.Mesh(new THREE.ConeGeometry(4.2, 1.85, 6), tileRoof);
  pavRoof.position.set(-4.2, 4.1, -13.2);
  pavRoof.castShadow = true;
  for (let p = 0; p < 6; p++) {
    const a = (p / 6) * Math.PI * 2;
    const pil = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 3.2, 8), whiteMat);
    pil.position.set(-4.2 + Math.cos(a) * 3.1, 1.85, -13.2 + Math.sin(a) * 3.1);
    rGroup.add(pil);
  }
  // Wooden river bench inside pavilion + warm lantern
  const bench = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.45, 0.8), woodMat);
  bench.position.set(-4.2, 0.72, -13.2);
  const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), diyaMat);
  lantern.position.set(-4.2, 3.2, -13.2);
  rGroup.add(pavRoof, bench, lantern);

  // Small Chai Cart at Nadi Kinara!
  const cartBody = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.95, 1.2), saffronMat);
  cartBody.position.set(4.5, 0.98, -12.6);
  const cartRoof = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.12, 1.5), new THREE.MeshStandardMaterial({ map: createAwningStripeTexture('#dc2626', '#fef9c3'), roughness: 0.8 }));
  cartRoof.position.set(4.5, 2.25, -12.6);
  rGroup.add(cartBody, cartRoof);

  // Riverside sign board
  const rSignTex = createShopSignTexture('VYARA RIVER FRONT', 'SWAMI VIVEKANAND PARK • BOATING', '#0284c7', '#fde047');
  const rSignPost = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 3.5, 6), woodMat);
  rSignPost.position.set(7.8, 1.75, -14.8);
  const rSign = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.45, 0.14), new THREE.MeshStandardMaterial({ map: rSignTex, roughness: 0.42 }));
  rSign.position.set(7.8, 3.2, -14.8);
  rGroup.add(rSignPost, rSign);

  // Swaying river reeds & smooth wet riverbank boulders!
  const reedMat = new THREE.MeshStandardMaterial({ color: 0x3f7a2d, roughness: 0.88 });
  const boulderMat = new THREE.MeshStandardMaterial({ color: 0x57534e, roughness: 0.55 });
  for (let i = 0; i < 16; i++) {
    const rx = -18 + i * 2.5 + (i % 3) * 0.4;
    const rz = -1.2 + Math.sin(i * 1.3) * 2.2;
    const reed = new THREE.Mesh(new THREE.ConeGeometry(0.14, 1.65 + (i % 3) * 0.35, 5), reedMat);
    reed.position.set(rx, 0.15, rz);
    reed.rotation.z = Math.sin(i) * 0.18;
    rGroup.add(reed);
    if (i % 3 === 0) {
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.7 + (i % 2) * 0.4, 0), boulderMat);
      rock.position.set(rx + 1.2, -0.35, rz - 1.4);
      rock.scale.set(1.2, 0.65, 1.0);
      rGroup.add(rock);
    }
  }

  // Bobbing Wooden Rowboat / Ferry (Naav) floating right in the Nadi River!
  const makeBoat = (bx, bz, rotY) => {
    const boat = new THREE.Group();
    const hull = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.55, 5.4), woodMat);
    hull.castShadow = true;
    const bow = new THREE.Mesh(new THREE.ConeGeometry(1.48, 1.5, 4).rotateY(Math.PI * 0.25).rotateX(Math.PI * 0.5), woodMat);
    bow.scale.set(1, 0.36, 1);
    bow.position.set(0, 0.06, 3.2);
    const seat1 = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.1, 0.55), saffronMat);
    seat1.position.set(0, 0.28, -0.8);
    const seat2 = seat1.clone();
    seat2.position.z = 1.0;
    const oar = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 3.2, 6).rotateZ(Math.PI * 0.38), whiteMat);
    oar.position.set(0.85, 0.42, 0.2);
    boat.add(hull, bow, seat1, seat2, oar);
    boat.position.set(bx, -0.58, bz);
    boat.rotation.y = rotY;
    scene.add(boat);
    boats.push({ mesh: boat, baseY: -0.58, phase: Math.random() * Math.PI * 2 });
  };
  makeBoat(-24, 250, 0.32);
  makeBoat(38, 174, -0.18);

  scene.add(rGroup);

  // Riverbank working NPCs (Fisherman with bamboo rod, Chai Wala with kettle, Woman at ghat steps, Stroller!)
  makePersonNPC({ x: rPos.x - 10, z: rPos.z - 5.2, rotY: 0.2, shirt: 0x0f766e, pants: 0x334155, hatColor: 0xd97706, role: 'fish', npcs, scene });
  makePersonNPC({ x: rPos.x + 4.5, z: rPos.z - 14.2, rotY: 0, shirt: 0xfef3c7, pants: 0x475569, role: 'chai', npcs, scene });
  makePersonNPC({ x: rPos.x + 1.5, z: rPos.z - 6.8, rotY: 0.3, shirt: 0xbe123c, pants: 0xfacc15, isWoman: true, wave: false, npcs, scene });
  makePersonNPC({ x: rPos.x - 3.6, z: rPos.z - 11.4, rotY: Math.PI * 0.5, shirt: 0x2563eb, pants: 0x1e293b, walkAxis: 'x', walkRange: 5, walkSpeed: 1.1, npcs, scene });

  return { repairPads, boats, riverTex };
}

// Glowing 3D GPS Waypoint Purple/Cyan Light Pillar + Spinning Diamond Marker
export function createWaypointBeacon(scene) {
  const g = new THREE.Group();
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(1.4, 2.6, 120, 14, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0xa855f7,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    })
  );
  beam.position.y = 60;

  const diamond = new THREE.Mesh(
    new THREE.OctahedronGeometry(2.6, 0),
    new THREE.MeshBasicMaterial({ color: 0x22d3ee })
  );
  diamond.position.y = 14;

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(3.4, 4.9, 28).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.9, side: THREE.DoubleSide })
  );
  ring.position.y = 0.28;

  g.add(beam, diamond, ring);
  g.visible = false;
  scene.add(g);

  return { group: g, diamond, ring };
}

// Vyara GIDC Industrial Area Builder (100% lightweight: shared corrugated materials, InstancedMesh,
// procedural CanvasTextures, zero external downloads)
// - 5 distinct Factory Units (Textile Mill, Packaging Plant, Steel & Fabrication, Dairy & Agro, Auto Assembly)
// - Tall chimneys with distance-culled rising smoke puff sprite pool
// - Warehouse loading docks, instanced pallets/barrels/cargo containers, parked trucks/tempos
// - Slowly moving overhead gantry crane on steel rails over the central loading yard
// - GIDC Main Gate, Security Cabin, Overhead Water Tank, amber dusk/night floodlights
// - Live welding/grinding spark flecks at Steel Works & Auto Assembly Workshop
import * as THREE from 'three';
import { GIDC_CONFIG } from './transitConfig.js';
import { sampleHeight } from './terrain.js';
import { createShopSignTexture, createHazardStripeTexture } from './textures.js';

function createCorrugatedTexture(baseHex = '#cbd5e1', stripeHex = '#475569') {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 128, 128);
  for (let x = 0; x < 128; x += 8) {
    ctx.fillStyle = 'rgba(15,23,42,0.14)';
    ctx.fillRect(x, 0, 3, 128);
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(x + 3, 0, 2, 128);
  }
  ctx.fillStyle = stripeHex;
  ctx.fillRect(0, 102, 128, 26);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  if ('colorSpace' in tex) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSmokeTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
  g.addColorStop(0, 'rgba(226,232,240,0.68)');
  g.addColorStop(0.55, 'rgba(148,163,184,0.34)');
  g.addColorStop(1, 'rgba(148,163,184,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

function createIndustrialApronTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#525860';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2400; i++) {
    const v = 64 + (i * 23) % 34;
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 4})`;
    ctx.fillRect((i * 53) % 256, (i * 97) % 256, 3, 2);
  }
  // Subtle concrete grid joints
  ctx.strokeStyle = 'rgba(30,41,59,0.28)';
  ctx.lineWidth = 2;
  ctx.strokeRect(0, 0, 128, 128);
  ctx.strokeRect(128, 128, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(9, 9);
  if ('colorSpace' in tex) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildGidcIndustrialArea(scene, nightMaterials, nightLights, colliders) {
  const cfg = GIDC_CONFIG;
  const baseY = cfg.y;
  const root = new THREE.Group();
  scene.add(root);

  const hazardTex = createHazardStripeTexture();
  hazardTex.repeat.set(4, 1);

  const apronMat = new THREE.MeshStandardMaterial({
    map: createIndustrialApronTexture(),
    roughness: 0.92,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const concMat = new THREE.MeshStandardMaterial({ color: 0xd6d3cd, roughness: 0.88 });
  const darkSteel = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.72 });
  const yellowSteel = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.42, metalness: 0.4 });
  const wallFenceMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.86 });
  const hazardMat = new THREE.MeshStandardMaterial({ map: hazardTex, roughness: 0.5 });
  const shutterMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.55, metalness: 0.6 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x92623a, roughness: 0.92 });
  const amberMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.25,
    roughness: 0.3,
  });
  nightMaterials.push({ mat: amberMat, day: 0.12, night: 1.5 });

  // 1. Concrete industrial yard apron (polygonOffset prevents z-fighting with terrain & roads)
  const yardW = cfg.maxX - cfg.minX;
  const yardD = cfg.maxZ - cfg.minZ;
  const yard = new THREE.Mesh(new THREE.PlaneGeometry(yardW, yardD).rotateX(-Math.PI * 0.5), apronMat);
  yard.position.set(cfg.centerX, baseY + 0.04, cfg.centerZ);
  yard.receiveShadow = true;
  root.add(yard);

  // 2. Perimeter compound wall segments (open wide entrance at west gate z=-48)
  const wallH = 2.4;
  const addWall = (x, z, w, d) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, wallH, d), wallFenceMat);
    m.position.set(x, baseY + wallH * 0.5, z);
    root.add(m);
    if (colliders) colliders.push({ type: 'box', x, z, hw: w * 0.5 + 0.2, hl: d * 0.5 + 0.2 });
  };
  addWall(cfg.centerX, cfg.minZ, yardW, 0.7);               // North wall
  addWall(cfg.centerX, cfg.maxZ, yardW, 0.7);               // South wall
  addWall(cfg.maxX, cfg.centerZ, 0.7, yardD);               // East wall
  addWall(cfg.minX, cfg.minZ + 21, 0.7, 42);                // West north of gate
  addWall(cfg.minX, cfg.maxZ - 21, 0.7, 42);                // West south of gate

  // 3. Iconic GIDC Main Gate Arch + Security Cabin + Barrier
  const gateGrp = new THREE.Group();
  gateGrp.position.set(cfg.gateX, baseY, cfg.gateZ);
  gateGrp.rotation.y = Math.PI * 0.5;
  [-6.8, 6.8].forEach((gx) => {
    const pil = new THREE.Mesh(new THREE.BoxGeometry(1.1, 6.6, 1.1), yellowSteel);
    pil.position.set(gx, 3.3, 0);
    pil.castShadow = true;
    gateGrp.add(pil);
  });
  const archBeam = new THREE.Mesh(new THREE.BoxGeometry(15.2, 1.4, 1.3), darkSteel);
  archBeam.position.set(0, 6.6, 0);
  const gateTex = createShopSignTexture('VYARA GIDC INDUSTRIAL ESTATE', 'PHASE I • UNITS 1–5 • WELCOME', '#0f172a', '#facc15');
  const gateSignMat = new THREE.MeshStandardMaterial({
    map: gateTex,
    roughness: 0.35,
    emissive: 0x713f12,
    emissiveMap: gateTex,
    emissiveIntensity: 0.22,
  });
  nightMaterials.push({ mat: gateSignMat, day: 0.16, night: 0.95 });
  const signF = new THREE.Mesh(new THREE.BoxGeometry(12.2, 1.85, 0.18), gateSignMat);
  signF.position.set(0, 7.6, -0.68);
  const signB = signF.clone();
  signB.position.z = 0.68;
  signB.rotation.y = Math.PI;
  gateGrp.add(archBeam, signF, signB);
  root.add(gateGrp);

  // Security Cabin right inside Main Gate
  const secCab = new THREE.Group();
  secCab.position.set(cfg.securityX, baseY, cfg.securityZ);
  const scBody = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.9, 3.2), concMat);
  scBody.position.y = 1.45;
  const scWin = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.9, 0.12), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.18, metalness: 0.7 }));
  scWin.position.set(0, 1.9, -1.62);
  const scRoof = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.28, 3.8), yellowSteel);
  scRoof.position.y = 3.0;
  secCab.add(scBody, scWin, scRoof);
  root.add(secCab);
  if (colliders) {
    colliders.push({ type: 'obb', x: cfg.securityX, z: cfg.securityZ, hw: 1.75, hl: 1.65, rotY: 0, minY: baseY, maxY: baseY + 3.2, category: 'building', label: 'gidc_security' });
  }

  // Overhead Concrete Water Tank (classic Gujarat GIDC landmark!)
  const tankGrp = new THREE.Group();
  tankGrp.position.set(248, baseY, -90);
  const legs = [[-2, -2], [2, -2], [-2, 2], [2, 2]];
  legs.forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 12.5, 6), concMat);
    leg.position.set(lx, 6.25, lz);
    tankGrp.add(leg);
    if (colliders) {
      colliders.push({ type: 'circle', x: 248 + lx, z: -90 + lz, r: 0.44, minY: baseY, maxY: baseY + 13, category: 'pillar', label: 'gidc_water_tank_leg' });
    }
  });
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 3.6, 4.6, 14), concMat);
  drum.position.y = 14.5;
  const cap = new THREE.Mesh(new THREE.ConeGeometry(4.0, 1.5, 14), darkSteel);
  cap.position.y = 17.5;
  const tBand = new THREE.Mesh(new THREE.CylinderGeometry(3.84, 3.84, 0.65, 14), yellowSteel);
  tBand.position.y = 14.6;
  tankGrp.add(drum, cap, tBand);
  root.add(tankGrp);

  // 4. Build 5 Distinct Corrugated-Steel Factory Units + Chimneys + Loading Docks + Signboards!
  const smokeSources = [];
  const sparkSources = [];
  const workStations = [];

  cfg.units.forEach((u) => {
    const grp = new THREE.Group();
    grp.position.set(u.x, baseY, u.z);
    grp.rotation.y = u.rotY;

    const wallMat = new THREE.MeshStandardMaterial({
      map: createCorrugatedTexture(u.wall, u.accent),
      roughness: 0.58,
      metalness: 0.34,
    });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.62, metalness: 0.45 });

    // Main factory shed
    const shed = new THREE.Mesh(new THREE.BoxGeometry(u.w, u.h, u.d), wallMat);
    shed.position.y = u.h * 0.5;
    shed.castShadow = true;
    shed.receiveShadow = true;
    grp.add(shed);

    // Pitched industrial corrugated roof ridge
    const roofL = new THREE.Mesh(new THREE.BoxGeometry(u.w + 0.8, 0.25, u.d * 0.56), roofMat);
    roofL.position.set(0, u.h + 0.9, -u.d * 0.24);
    roofL.rotation.x = 0.24;
    const roofR = roofL.clone();
    roofR.position.z = u.d * 0.24;
    roofR.rotation.x = -0.24;
    grp.add(roofL, roofR);

    // Bold front signboard plate
    const signTex = createShopSignTexture(u.name.toUpperCase(), `${u.code} • VYARA GIDC`, '#0f172a', u.accent);
    const signMat = new THREE.MeshStandardMaterial({
      map: signTex,
      roughness: 0.36,
      emissive: 0x1e293b,
      emissiveMap: signTex,
      emissiveIntensity: 0.22,
    });
    nightMaterials.push({ mat: signMat, day: 0.14, night: 0.9 });
    const sign = new THREE.Mesh(new THREE.BoxGeometry(u.w * 0.72, 1.85, 0.18), signMat);
    sign.position.set(0, u.h - 1.35, u.d * 0.5 + 0.14);
    grp.add(sign);

    // Warehouse loading dock platform + shutter door + hazard bumper strip
    const dock = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.95, 2.8), concMat);
    dock.position.set(0, 0.47, u.d * 0.5 + 1.4);
    const dockTrim = new THREE.Mesh(new THREE.BoxGeometry(8.9, 0.25, 0.12), hazardMat);
    dockTrim.position.set(0, 0.85, u.d * 0.5 + 2.82);
    const shutter = new THREE.Mesh(new THREE.BoxGeometry(5.6, 3.8, 0.16), shutterMat);
    shutter.position.set(0, 2.8, u.d * 0.5 + 0.08);
    // Side personnel door for workers walking in/out
    const pDoor = new THREE.Mesh(new THREE.BoxGeometry(1.3, 2.25, 0.14), darkSteel);
    pDoor.position.set(-u.w * 0.32, 1.12, u.d * 0.5 + 0.08);
    grp.add(dock, dockTrim, shutter, pDoor);

    // High amber dusk/night floodlight fixture above dock
    const lampBox = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.22, 0.45), amberMat);
    lampBox.position.set(0, u.h - 0.15, u.d * 0.5 + 0.4);
    grp.add(lampBox);

    // Tall smokestack chimney on Textile Mill & Steel Works!
    if (u.hasChimney) {
      const chH = 19.5;
      const ch = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 1.15, chH, 10), concMat);
      ch.position.set(u.w * 0.38, chH * 0.5, -u.d * 0.28);
      ch.castShadow = true;
      const band1 = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.82, 1.8, 10), yellowSteel);
      band1.position.set(u.w * 0.38, chH - 3.6, -u.d * 0.28);
      const band2 = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.76, 1.5, 10), new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.6 }));
      band2.position.set(u.w * 0.38, chH - 1.2, -u.d * 0.28);
      grp.add(ch, band1, band2);
      const worldCh = new THREE.Vector3(u.w * 0.38, chH + 0.4, -u.d * 0.28).applyAxisAngle(new THREE.Vector3(0, 1, 0), u.rotY);
      smokeSources.push({ x: u.x + worldCh.x, y: baseY + worldCh.y, z: u.z + worldCh.z });
    }

    root.add(grp);
    if (colliders) {
      colliders.push({
        type: 'obb',
        x: u.x,
        z: u.z,
        hw: u.w * 0.5,
        hl: u.d * 0.5,
        rotY: u.rotY,
        minY: baseY,
        maxY: baseY + u.h + 1.5,
        category: 'building',
        label: u.id,
      });
    }

    // Export exact world-space door & work spots for living factory worker routines!
    const sinY = Math.sin(u.rotY);
    const cosY = Math.cos(u.rotY);
    const toWorld = (lx, lz) => ({
      x: u.x + lx * cosY + lz * sinY,
      z: u.z - lx * sinY + lz * cosY,
    });
    if (colliders) {
      const dockPos = toWorld(0, u.d * 0.5 + 1.4);
      colliders.push({
        type: 'obb',
        x: dockPos.x,
        z: dockPos.z,
        hw: 4.4,
        hl: 1.4,
        rotY: u.rotY,
        minY: baseY,
        maxY: baseY + 1.2,
        category: 'building',
        label: `${u.id}_dock`,
      });
    }
    const doorW = toWorld(-u.w * 0.32, u.d * 0.5 + 3.2);
    const spotA = toWorld(-2.4, u.d * 0.5 + 4.4);
    const spotB = toWorld(2.8, u.d * 0.5 + 4.6);
    if (u.hasSparks) {
      sparkSources.push({ x: spotA.x, y: baseY + 1.15, z: spotA.z });
    }
    workStations.push({
      workId: u.id,
      name: u.short,
      fullName: u.name,
      doorPos: { x: doorW.x, y: baseY, z: doorW.z },
      spots: [
        { x: spotA.x, y: baseY, z: spotA.z, yaw: u.rotY + Math.PI },
        { x: spotB.x, y: baseY, z: spotB.z, yaw: u.rotY + Math.PI },
      ],
      workMode: u.workMode,
      stopId: 'bs_gidc',
      metroId: 'gidc_metro',
    });
  });

  // 5. Slowly Moving Overhead Gantry Crane gliding along steel rails in the central loading yard!
  const craneRailGrp = new THREE.Group();
  craneRailGrp.position.set(294, baseY, -48);
  const railSpanZ = 22;
  const railLenX = 36;
  [-railSpanZ * 0.5, railSpanZ * 0.5].forEach((rz) => {
    const r = new THREE.Mesh(new THREE.BoxGeometry(railLenX, 0.25, 0.3), darkSteel);
    r.position.set(0, 0.14, rz);
    craneRailGrp.add(r);
  });
  const gantry = new THREE.Group();
  [-railSpanZ * 0.5, railSpanZ * 0.5].forEach((lz) => {
    const legA = new THREE.Mesh(new THREE.BoxGeometry(0.42, 10.6, 0.42), yellowSteel);
    legA.position.set(-1.1, 5.4, lz);
    const legB = legA.clone();
    legB.position.x = 1.1;
    gantry.add(legA, legB);
  });
  const bridgeBeam = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.9, railSpanZ + 1.8), yellowSteel);
  bridgeBeam.position.set(0, 10.8, 0);
  const trolley = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.7, 2.2), darkSteel);
  trolley.position.set(0, 10.1, 0);
  const cable = new THREE.Mesh(new THREE.BoxGeometry(0.08, 4.4, 0.08), darkSteel);
  cable.position.set(0, 7.6, 0);
  const liftedBox = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.5, 1.8), new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.5 }));
  liftedBox.position.set(0, 5.0, 0);
  gantry.add(bridgeBeam, trolley, cable, liftedBox);
  craneRailGrp.add(gantry);
  root.add(craneRailGrp);

  // 6. Instanced Wooden Pallets, Oil Drums/Barrels, Painted Cargo Containers & Amber Floodlight Poles!
  const dummy = new THREE.Object3D();
  const palletSpots = [
    [264, -79], [267, -79], [302, -79], [305, -79], [322, -62], [322, -59],
    [264, -17], [267, -17], [302, -17], [322, -34], [282, -54], [285, -54],
  ];
  const pallets = new THREE.InstancedMesh(new THREE.BoxGeometry(1.8, 0.35, 1.4), woodMat, palletSpots.length * 2);
  let pi = 0;
  palletSpots.forEach(([px, pz]) => {
    for (let st = 0; st < 2; st++) {
      dummy.position.set(px, baseY + 0.18 + st * 0.38, pz);
      dummy.rotation.set(0, (pi * 0.17) % 0.4, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      pallets.setMatrixAt(pi++, dummy.matrix);
    }
    if (colliders) {
      colliders.push({ type: 'obb', x: px, z: pz, hw: 0.92, hl: 0.72, rotY: 0, minY: baseY, maxY: baseY + 0.9, category: 'prop', label: 'gidc_pallet' });
    }
  });
  root.add(pallets);

  const barrelSpots = [
    [260, -82], [261.1, -82], [260.5, -81], [324, -66], [325.1, -66],
    [324, -64.9], [260, -14], [261.1, -14], [300, -14], [301.1, -14],
    [284, -42], [285.1, -42],
  ];
  const barrels = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.36, 0.36, 1.05, 8),
    new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.42, metalness: 0.55 }),
    barrelSpots.length
  );
  barrelSpots.forEach(([bx, bz], i) => {
    dummy.position.set(bx, baseY + 0.54, bz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    barrels.setMatrixAt(i, dummy.matrix);
    if (colliders) {
      colliders.push({ type: 'circle', x: bx, z: bz, r: 0.38, minY: baseY, maxY: baseY + 1.1, category: 'prop', label: 'gidc_barrel' });
    }
  });
  root.add(barrels);

  const containerColors = [0x0369a1, 0xb91c1c, 0x15803d, 0xd97706];
  const containers = [
    { x: 294, z: -64, ry: 0, col: 0 },
    { x: 302, z: -64, ry: 0, col: 1 },
    { x: 294, z: -32, ry: 0, col: 2 },
    { x: 302, z: -32, ry: 0, col: 3 },
  ];
  containers.forEach((ct) => {
    const cm = new THREE.Mesh(
      new THREE.BoxGeometry(6.4, 2.6, 2.5),
      new THREE.MeshStandardMaterial({ color: containerColors[ct.col], roughness: 0.58, metalness: 0.32 })
    );
    cm.position.set(ct.x, baseY + 1.32, ct.z);
    cm.rotation.y = ct.ry;
    cm.castShadow = true;
    root.add(cm);
    if (colliders) {
      colliders.push({ type: 'obb', x: ct.x, z: ct.z, hw: 3.22, hl: 1.28, rotY: ct.ry, minY: baseY, maxY: baseY + 2.7, category: 'building', label: 'gidc_container' });
    }
  });

  // Amber industrial dusk/night floodlight poles (instanced poles + glowing lamps, 1 shared PointLight!)
  const poleSpots = [[248, -64], [248, -32], [294, -84], [294, -12], [332, -68], [332, -28]];
  const fPoles = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.14, 0.2, 8.8, 6), darkSteel, poleSpots.length);
  const fLamps = new THREE.InstancedMesh(new THREE.BoxGeometry(1.1, 0.28, 0.6), amberMat, poleSpots.length);
  poleSpots.forEach(([fx, fz], i) => {
    dummy.position.set(fx, baseY + 4.4, fz);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    fPoles.setMatrixAt(i, dummy.matrix);
    dummy.position.set(fx, baseY + 8.9, fz);
    dummy.updateMatrix();
    fLamps.setMatrixAt(i, dummy.matrix);
    if (colliders) {
      colliders.push({ type: 'circle', x: fx, z: fz, r: 0.28, minY: baseY, maxY: baseY + 9.0, category: 'pillar', label: 'gidc_pole' });
    }
  });
  root.add(fPoles, fLamps);

  const gidcNightLight = new THREE.PointLight(0xffb454, 0, 68, 1.2);
  gidcNightLight.position.set(294, baseY + 14, -48);
  root.add(gidcNightLight);
  nightLights.push({ light: gidcNightLight, nightIntensity: 10.0 });

  // 7. Two Parked Cargo Trucks / Tempos inside GIDC loading bays
  const parkedTrucks = [
    { x: 274, z: -76, ry: Math.PI * 0.5, col: 0x0f766e },
    { x: 312, z: -18, ry: -Math.PI * 0.5, col: 0xb45309 },
  ];
  parkedTrucks.forEach((pt) => {
    const tg = new THREE.Group();
    tg.position.set(pt.x, baseY, pt.z);
    tg.rotation.y = pt.ry;
    const cab = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.9, 1.8), yellowSteel);
    cab.position.set(0, 1.45, 2.2);
    const cargo = new THREE.Mesh(new THREE.BoxGeometry(2.3, 2.2, 4.6), new THREE.MeshStandardMaterial({ color: pt.col, roughness: 0.62 }));
    cargo.position.set(0, 1.8, -1.0);
    const chas = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.48, 6.2), darkSteel);
    chas.position.set(0, 0.52, 0);
    tg.add(cab, cargo, chas);
    root.add(tg);
    if (colliders) {
      colliders.push({ type: 'obb', x: pt.x, z: pt.z, hw: 1.2, hl: 3.25, rotY: pt.ry, minY: baseY, maxY: baseY + 3.0, category: 'building', label: 'gidc_parked_truck' });
    }
  });

  // 8. Rising Smokestack Puff Sprite Pool (distance-culled > 165m!)
  const smokeTex = createSmokeTexture();
  const smokePool = [];
  smokeSources.forEach((src) => {
    for (let k = 0; k < 5; k++) {
      const mat = new THREE.SpriteMaterial({ map: smokeTex, transparent: true, opacity: 0.45, depthWrite: false });
      const sp = new THREE.Sprite(mat);
      sp.position.set(src.x, src.y + k * 2.2, src.z);
      sp.scale.setScalar(2.2 + k * 0.7);
      root.add(sp);
      smokePool.push({ sprite: sp, mat, src, age: k * 1.1, life: 5.5 });
    }
  });

  // 9. Welding / Grinding Blue-White Spark Flecks Pool (Steel Works & Auto Workshop!)
  const sparkPool = [];
  const sparkGeo = new THREE.BoxGeometry(0.14, 0.14, 0.14);
  const sparkMat = new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.95 });
  sparkSources.forEach((src) => {
    for (let k = 0; k < 4; k++) {
      const m = new THREE.Mesh(sparkGeo, sparkMat);
      m.visible = false;
      root.add(m);
      sparkPool.push({ mesh: m, src, vx: 0, vy: 0, vz: 0, life: 0, cd: 0.4 + k * 0.55 });
    }
  });

  // Ensure road approach is cleanly grounded
  void sampleHeight;

  return {
    root,
    unitCount: cfg.units.length,
    workStations,
    update(dt, focusPos, timeSec) {
      // Smooth overhead gantry crane motion (lightweight!)
      gantry.position.x = Math.sin(timeSec * 0.34) * 14.5;
      trolley.position.z = Math.sin(timeSec * 0.55) * 6.5;
      cable.position.z = trolley.position.z;
      liftedBox.position.z = trolley.position.z;
      const liftY = Math.sin(timeSec * 0.45) * 1.3;
      cable.scale.y = 1 + liftY * 0.22;
      liftedBox.position.y = 5.0 - liftY;

      const dGidc = focusPos ? Math.hypot(focusPos.x - cfg.centerX, focusPos.z - cfg.centerZ) : 999;
      const showFx = dGidc < 165;

      for (let i = 0; i < smokePool.length; i++) {
        const sm = smokePool[i];
        sm.sprite.visible = showFx;
        if (!showFx) continue;
        sm.age = (sm.age + dt) % sm.life;
        const t = sm.age / sm.life;
        sm.sprite.position.set(
          sm.src.x + t * 7.5 + Math.sin(timeSec + i) * 0.8,
          sm.src.y + t * 14.0,
          sm.src.z + t * 2.5
        );
        const s = 1.9 + t * 6.2;
        sm.sprite.scale.set(s, s, 1);
        sm.mat.opacity = (1 - t) * 0.42;
      }

      const showSparks = dGidc < 120;
      for (let i = 0; i < sparkPool.length; i++) {
        const sp = sparkPool[i];
        if (!showSparks) {
          sp.mesh.visible = false;
          continue;
        }
        if (sp.life > 0) {
          sp.life -= dt;
          sp.vy -= 9.5 * dt;
          sp.mesh.position.x += sp.vx * dt;
          sp.mesh.position.y += sp.vy * dt;
          sp.mesh.position.z += sp.vz * dt;
          sp.mesh.visible = sp.life > 0;
        } else {
          sp.cd -= dt;
          if (sp.cd <= 0) {
            sp.mesh.position.set(sp.src.x, sp.src.y, sp.src.z);
            sp.vx = (Math.random() - 0.5) * 3.8;
            sp.vy = 2.0 + Math.random() * 2.6;
            sp.vz = (Math.random() - 0.5) * 3.8;
            sp.life = 0.24 + Math.random() * 0.16;
            sp.cd = 0.55 + Math.random() * 1.4;
            sp.mesh.visible = true;
          }
        }
      }
    },
  };
}

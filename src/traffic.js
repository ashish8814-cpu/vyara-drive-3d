// Detailed Authentic Indian Highway Traffic System (NH-48 keeping LEFT in both directions)
import * as THREE from 'three';
import { sampleHeight } from './terrain.js';
import { TRAFFIC_VEHICLE_SPECS } from './config.js';
import { BUS_STOPS } from './transitConfig.js';
import {
  createLicensePlateTexture,
  createTruckRearTexture,
  createTruckSideTexture,
  createTruckCrownTexture,
  createBusLiveryTexture,
  createBusFrontBoardTexture,
  createHazardStripeTexture,
} from './textures.js';
import {
  makeMotorcycleMesh,
  makeScootyMesh,
  makeBicycleMesh,
  makeSuvMesh,
  makeDeliveryTempoMesh,
  makeTractorTrolleyMesh,
  upgradeAnchorWithGLBRider,
  getRandomBikeColor,
  getRandomScootyColor,
  getRandomHelmetColor,
  getRandomRiderTint,
} from './twoWheelers.js';
import { loadCachedNpcTemplate, LOCAL_MODEL_URLS } from './modelLoader.js';

let sharedHazardTex = null;
function getHazardTex() {
  if (!sharedHazardTex) sharedHazardTex = createHazardStripeTexture();
  return sharedHazardTex;
}

function makeSpinningWheel(radius, width, rimColor = 0xcbd5e1, tireColor = 0x1a1c20, spokeCount = 5) {
  const spin = new THREE.Group();
  const tireMat = new THREE.MeshStandardMaterial({ color: tireColor, roughness: 0.9 });
  const rimMat = new THREE.MeshStandardMaterial({ color: rimColor, roughness: 0.28, metalness: 0.72 });

  const tire = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, width, 14).rotateZ(Math.PI / 2), tireMat);
  tire.castShadow = false;
  spin.add(tire);

  const rim = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.56, radius * 0.56, width + 0.02, 12).rotateZ(Math.PI / 2), rimMat);
  spin.add(rim);

  for (let i = 0; i < spokeCount; i++) {
    const sp = new THREE.Mesh(new THREE.BoxGeometry(width + 0.032, radius * 0.98, 0.045), rimMat);
    sp.rotation.x = (i / spokeCount) * Math.PI;
    spin.add(sp);
  }

  const hub = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.22, radius * 0.22, width + 0.045, 8).rotateZ(Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0x1e2228, roughness: 0.5, metalness: 0.6 })
  );
  spin.add(hub);

  return spin;
}

function makePlateMesh(text, isCommercial, w = 0.58, h = 0.14) {
  const tex = createLicensePlateTexture(text, isCommercial);
  return new THREE.Mesh(
    new THREE.BoxGeometry(w, h, 0.03),
    new THREE.MeshStandardMaterial({ map: tex, roughness: 0.35 })
  );
}

function makeAutoRickshawMesh(headMat, tailMat, plateNum) {
  const g = new THREE.Group();
  const spinWheels = [];
  const green = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.44, metalness: 0.18 });
  const yellow = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.40, metalness: 0.15 });
  const canopyMat = new THREE.MeshStandardMaterial({ color: 0x1e2024, roughness: 0.9 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x181a1e, roughness: 0.85 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xd4d8de, roughness: 0.2, metalness: 0.88 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x7dd3fc, roughness: 0.12, metalness: 0.4, transparent: true, opacity: 0.62 });

  // Lower green body + rounded yellow waist belt
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.52, 2.48), green);
  base.position.set(0, 0.50, -0.05);
  base.castShadow = true;
  const frontCowling = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.66, 0.62, 12, 1, false, 0, Math.PI), green);
  frontCowling.position.set(0, 0.54, 0.92);
  frontCowling.rotation.y = Math.PI * 0.5;
  const band = new THREE.Mesh(new THREE.BoxGeometry(1.39, 0.22, 2.42), yellow);
  band.position.set(0, 0.78, -0.08);
  g.add(base, frontCowling, band);

  // Open passenger cabin: dark bench seat + backrest + brass/chrome side grab rails!
  const seat = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.14, 0.62), darkMat);
  seat.position.set(0, 0.68, -0.78);
  const back = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.48, 0.14), darkMat);
  back.position.set(0, 0.98, -1.06);
  const driverSeat = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.14, 0.44), darkMat);
  driverSeat.position.set(0, 0.66, 0.22);
  g.add(seat, back, driverSeat);

  // Roof support poles & curved black canvas canopy with ribs
  [[-0.62, 0.64], [0.62, 0.64], [-0.62, -1.16], [0.62, -1.16]].forEach(([px, pz]) => {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.86, 6), yellow);
    pole.position.set(px, 1.18, pz);
    g.add(pole);
  });
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.26, 2.02), canopyMat);
  roof.position.set(0, 1.56, -0.22);
  roof.castShadow = true;
  const roofTop = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 1.98, 10, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateY(Math.PI / 2), canopyMat);
  roofTop.scale.set(1, 0.28, 1);
  roofTop.position.set(0, 1.66, -0.22);
  g.add(roof, roofTop);

  // Slanted front windshield + wiper + AUTO roof badge
  const wind = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.56, 0.05), glassMat);
  wind.position.set(0, 1.24, 0.78);
  wind.rotation.x = -0.24;
  const badge = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.12, 0.12), new THREE.MeshBasicMaterial({ color: 0xfde047 }));
  badge.position.set(0, 1.84, 0.56);
  g.add(wind, badge);

  // Front mudguard & steering fork + chrome mirrors
  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.48), green);
  guard.position.set(0, 0.46, 1.06);
  [-0.72, 0.72].forEach((mx) => {
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.09, 0.04), chromeMat);
    mirror.position.set(mx, 1.08, 0.62);
    g.add(mirror);
  });
  g.add(guard);

  // Rear bumper & reflective red/white strip + yellow plate
  const bumper = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.12, 0.1), new THREE.MeshStandardMaterial({ map: getHazardTex(), roughness: 0.4 }));
  bumper.position.set(0, 0.32, -1.32);
  const plateF = makePlateMesh(plateNum, true, 0.44, 0.12);
  plateF.position.set(0, 0.40, 1.48);
  const plateR = makePlateMesh(plateNum, true, 0.44, 0.12);
  plateR.position.set(0, 0.52, -1.32);
  plateR.rotation.y = Math.PI;
  g.add(bumper, plateF, plateR);

  // 3 spinning small wheels
  [[0, 0.24, 1.02], [-0.62, 0.24, -0.82], [0.62, 0.24, -0.82]].forEach(([x, y, z]) => {
    const w = makeSpinningWheel(0.24, 0.16, 0x9ca3af, 0x181a1e, 4);
    w.position.set(x, y, z);
    g.add(w);
    spinWheels.push({ mesh: w, r: 0.24 });
  });

  // Headlight + taillights
  const hl = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.08, 10).rotateX(Math.PI / 2), headMat);
  hl.position.set(0, 0.58, 1.50);
  g.add(hl);
  [-0.48, 0.48].forEach((tx) => {
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.06), tailMat);
    tl.position.set(tx, 0.56, -1.32);
    g.add(tl);
  });

  // Driver seat anchor so cached model.glb human driver sits inside every Auto-Rickshaw!
  const driverAnchor = new THREE.Group();
  driverAnchor.position.set(0, 0.22, 0.20);
  g.add(driverAnchor);

  return { mesh: g, spinWheels, driverAnchor, radius: 1.45, length: 2.65, height: 1.85 };
}

function makeIndianTruckMesh(headMat, tailMat, sideHex, rearHex, plateNum) {
  const g = new THREE.Group();
  const spinWheels = [];
  const cabMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.40, metalness: 0.2 });
  const sideTex = createTruckSideTexture(sideHex);
  const rearTex = createTruckRearTexture(rearHex);
  const crownTex = createTruckCrownTexture();

  const woodMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.85 });
  const sideMat = new THREE.MeshStandardMaterial({ map: sideTex, roughness: 0.62 });
  const rearMat = new THREE.MeshStandardMaterial({ map: rearTex, roughness: 0.58 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.88 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e2228, roughness: 0.84 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xd4d8de, roughness: 0.2, metalness: 0.9 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x1d3557, roughness: 0.14, metalness: 0.72 });
  const amberMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });

  // Detailed multi-face Cargo Box (side tricolor permit + HORN OK PLEASE rear art!)
  const cargoMats = [sideMat, sideMat, roofMat, darkMat, woodMat, rearMat];
  const cargo = new THREE.Mesh(new THREE.BoxGeometry(2.48, 2.38, 5.18), cargoMats);
  cargo.position.set(0, 2.02, -1.26);
  cargo.castShadow = true;
  g.add(cargo);

  // Tarp bungee crown arch over cargo front
  const tarp = new THREE.Mesh(new THREE.BoxGeometry(2.42, 0.22, 5.0), new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.95 }));
  tarp.position.set(0, 3.24, -1.26);
  g.add(tarp);

  // Ornate painted forehead crown above cab: GOODS CARRIER!
  const crownMat = new THREE.MeshStandardMaterial({ map: crownTex, roughness: 0.46 });
  const crown = new THREE.Mesh(new THREE.BoxGeometry(2.46, 0.62, 0.78), [cabMat, cabMat, cabMat, darkMat, crownMat, darkMat]);
  crown.position.set(0, 2.94, 1.98);
  g.add(crown);

  // Classic Saffron Cabin + split windshield + wipers + twin side mirrors
  const cab = new THREE.Mesh(new THREE.BoxGeometry(2.28, 1.88, 1.96), cabMat);
  cab.position.set(0, 1.66, 2.26);
  cab.castShadow = true;
  g.add(cab);

  const wind = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.72, 0.08), glassMat);
  wind.position.set(0, 2.04, 3.26);
  const centerDiv = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.74, 0.1), cabMat);
  centerDiv.position.set(0, 2.04, 3.27);
  const sideWinL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.64, 1.0), glassMat);
  sideWinL.position.set(1.14, 2.04, 2.48);
  const sideWinR = sideWinL.clone();
  sideWinR.position.x = -1.14;
  g.add(wind, centerDiv, sideWinL, sideWinR);

  // Side mirrors on twin steel arms
  [-1.32, 1.32].forEach((mx) => {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.04, 0.04), chromeMat);
    arm.position.set(mx * 0.92, 2.08, 2.92);
    const mir = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.34, 0.18), darkMat);
    mir.position.set(mx, 2.0, 2.96);
    g.add(arm, mir);
  });

  // Heavy front chrome grille, steel bull bar, fog lamps & hazard bumper
  const grille = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.68, 0.08), darkMat);
  grille.position.set(0, 1.18, 3.26);
  g.add(grille);
  for (let s = -2; s <= 2; s++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.045, 0.1), chromeMat);
    slat.position.set(0, 0.96 + (s + 2) * 0.12, 3.27);
    g.add(slat);
  }
  const frontBumper = new THREE.Mesh(
    new THREE.BoxGeometry(2.46, 0.34, 0.24),
    new THREE.MeshStandardMaterial({ map: getHazardTex(), roughness: 0.45 })
  );
  frontBumper.position.set(0, 0.62, 3.30);
  const rearBumper = frontBumper.clone();
  rearBumper.position.set(0, 0.62, -3.86);
  g.add(frontBumper, rearBumper);

  // Chassis rails + side diesel fuel tank + air cylinders + vertical exhaust stack!
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.36, 6.85), darkMat);
  chassis.position.set(0, 0.68, -0.2);
  const fuelTank = new THREE.Mesh(
    new THREE.BoxGeometry(0.55, 0.48, 1.38),
    new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.65, roughness: 0.42 })
  );
  fuelTank.position.set(1.02, 0.66, 0.68);
  const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.55, 8), chromeMat);
  exhaust.position.set(-1.12, 2.15, 1.28);
  const airTank = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.85, 8).rotateX(Math.PI / 2), darkMat);
  airTank.position.set(-0.98, 0.62, 0.58);
  g.add(chassis, fuelTank, exhaust, airTank);

  // Rear hanging mudflaps
  [-1.02, 1.02].forEach((fx) => {
    const flap = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.48, 0.04), darkMat);
    flap.position.set(fx, 0.38, -3.28);
    g.add(flap);
  });

  // Top amber clearance marker lights
  [-1.08, 0, 1.08].forEach((lx) => {
    const mk = new THREE.Mesh(new THREE.SphereGeometry(0.065, 6, 6), amberMat);
    mk.position.set(lx, 3.26, 2.38);
    g.add(mk);
  });

  // 6 spinning heavy truck wheels
  [[-1.08, 2.25], [1.08, 2.25], [-1.08, -1.15], [1.08, -1.15], [-1.08, -2.65], [1.08, -2.65]].forEach(([x, z]) => {
    const w = makeSpinningWheel(0.48, 0.36, 0xd97706, 0x16181c, 6);
    w.position.set(x, 0.48, z);
    g.add(w);
    spinWheels.push({ mesh: w, r: 0.48 });
  });

  // Yellow commercial IND plates
  const plateF = makePlateMesh(plateNum, true, 0.66, 0.16);
  plateF.position.set(0, 0.62, 3.44);
  const plateR = makePlateMesh(plateNum, true, 0.66, 0.16);
  plateR.position.set(0, 0.62, -3.99);
  plateR.rotation.y = Math.PI;
  g.add(plateF, plateR);

  // Headlights & Taillights
  [-0.86, 0.86].forEach((lx) => {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, 0.08), headMat);
    hl.position.set(lx, 0.96, 3.28);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.22, 0.08), tailMat);
    tl.position.set(lx, 0.94, -3.86);
    g.add(hl, tl);
  });

  return { mesh: g, spinWheels, radius: 2.35, length: 7.2, height: 3.35 };
}

function makeBusMesh(headMat, tailMat, brand, route, baseHex, stripeHex, plateNum) {
  const g = new THREE.Group();
  const spinWheels = [];
  const sideTex = createBusLiveryTexture(brand, route, baseHex, stripeHex);
  const ledTex = createBusFrontBoardTexture(route);

  const sideMat = new THREE.MeshStandardMaterial({ map: sideTex, roughness: 0.38, metalness: 0.22 });
  const bodyMat = new THREE.MeshStandardMaterial({ color: baseHex, roughness: 0.38, metalness: 0.2 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.55 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x181a1f, roughness: 0.85 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x111d2b, roughness: 0.1, metalness: 0.78 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xd4d8de, roughness: 0.18, metalness: 0.9 });
  const amberMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });

  // Lower bus shell (leaves upper window bay open so seated GLB passengers are clearly visible inside!)
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(2.44, 1.32, 8.4),
    [bodyMat, bodyMat, darkMat, darkMat, bodyMat, bodyMat]
  );
  body.position.set(0, 1.14, 0);
  body.castShadow = true;
  g.add(body);

  // Side livery stripe belt below windows
  const sideStripe = new THREE.Mesh(
    new THREE.BoxGeometry(2.46, 0.24, 8.42),
    new THREE.MeshStandardMaterial({ color: stripeHex, roughness: 0.42 })
  );
  sideStripe.position.set(0, 1.24, 0);
  g.add(sideStripe);

  // Interior floor & seat row benches for seated passengers
  const intFloor = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.12, 8.0), darkMat);
  intFloor.position.set(0, 0.88, 0);
  g.add(intFloor);
  [2.05, 0.35, -1.35, -2.95].forEach((sz) => {
    const bench = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.32, 0.54), new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85 }));
    const bl = bench.clone();
    bl.position.set(-0.72, 1.04, sz);
    const br = bench.clone();
    br.position.set(0.72, 1.04, sz);
    g.add(bl, br);
  });

  // Upper roof canopy & thin window pillars framing semi-transparent glass
  const roofCap = new THREE.Mesh(new THREE.BoxGeometry(2.44, 0.32, 8.4), roofMat);
  roofCap.position.set(0, 2.82, 0);
  roofCap.castShadow = true;
  g.add(roofCap);
  [-4.0, -2.2, -0.4, 1.4, 3.2, 4.0].forEach((pz) => {
    [-1.18, 1.18].forEach((px) => {
      const pil = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.96, 0.14), bodyMat);
      pil.position.set(px, 2.24, pz);
      g.add(pil);
    });
  });

  // Semi-transparent tinted side windows revealing seated humans inside!
  const sideGlassMat = new THREE.MeshStandardMaterial({
    color: 0x1e3a5f,
    roughness: 0.12,
    metalness: 0.45,
    transparent: true,
    opacity: 0.32,
    depthWrite: false,
  });
  [-1.22, 1.22].forEach((wx) => {
    const sWin = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.92, 7.9), sideGlassMat);
    sWin.position.set(wx, 2.24, 0);
    g.add(sWin);
  });

  // Panoramic split front windshield + twin wiper blades + LED destination marquee!
  const frontGlass = new THREE.Mesh(new THREE.BoxGeometry(2.26, 1.08, 0.08), sideGlassMat);
  frontGlass.position.set(0, 2.18, 4.22);
  const ledBoard = new THREE.Mesh(
    new THREE.BoxGeometry(1.76, 0.28, 0.09),
    new THREE.MeshBasicMaterial({ map: ledTex })
  );
  ledBoard.position.set(0, 2.84, 4.22);
  const rearGlass = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.82, 0.08), glassMat);
  rearGlass.position.set(0, 2.22, -4.22);
  g.add(frontGlass, ledBoard, rearGlass);

  [-0.52, 0.52].forEach((wx) => {
    const wiper = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.65, 0.04), darkMat);
    wiper.position.set(wx, 1.66, 4.27);
    wiper.rotation.z = -0.32;
    g.add(wiper);
  });

  // Roof-mounted AC unit + luggage carrier with colorful suitcases!
  const acUnit = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.34, 2.55), new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.48 }));
  acUnit.position.set(0, 3.12, 1.2);
  const acVent = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.06, 0.85), darkMat);
  acVent.position.set(0, 3.31, 1.2);
  const rack = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.14, 3.2), chromeMat);
  rack.position.set(0, 3.04, -2.0);
  const bag1 = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.34, 0.55), new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.8 }));
  bag1.position.set(-0.42, 3.26, -1.6);
  const bag2 = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.3, 0.52), new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.85 }));
  bag2.position.set(0.38, 3.24, -2.2);
  g.add(acUnit, acVent, rack, bag1, bag2);

  // Extended bus side mirrors on chrome stalks
  [-1.4, 1.4].forEach((mx) => {
    const stalk = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.05, 0.05), chromeMat);
    stalk.position.set(mx * 0.9, 2.38, 4.18);
    const mir = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.44, 0.2), darkMat);
    mir.position.set(mx, 2.18, 4.24);
    g.add(stalk, mir);
  });

  // Reflective hazard bumpers + plates
  const fBump = new THREE.Mesh(new THREE.BoxGeometry(2.48, 0.22, 0.16), new THREE.MeshStandardMaterial({ map: getHazardTex(), roughness: 0.42 }));
  fBump.position.set(0, 0.54, 4.24);
  const rBump = fBump.clone();
  rBump.position.set(0, 0.54, -4.24);
  const pF = makePlateMesh(plateNum, true, 0.66, 0.16);
  pF.position.set(0, 0.72, 4.23);
  const pR = makePlateMesh(plateNum, true, 0.66, 0.16);
  pR.position.set(0, 0.78, -4.23);
  pR.rotation.y = Math.PI;
  g.add(fBump, rBump, pF, pR);

  // Marker lights
  [-1.08, 1.08].forEach((lx) => {
    const fm = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 6), amberMat);
    fm.position.set(lx, 2.94, 4.24);
    g.add(fm);
  });

  // Animated front-left boarding door (slides open during 6s Bus Stop dwell so riders visibly step down/up!)
  const busDoor = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 1.88, 0.92),
    new THREE.MeshStandardMaterial({ color: stripeHex, roughness: 0.35, metalness: 0.35 })
  );
  busDoor.position.set(-1.24, 1.56, 2.85);
  g.add(busDoor);

  // 4 spinning wheels
  [[-1.12, 2.5], [1.12, 2.5], [-1.12, -2.5], [1.12, -2.5]].forEach(([x, z]) => {
    const w = makeSpinningWheel(0.46, 0.32, 0xcbd5e1, 0x181a1f, 6);
    w.position.set(x, 0.46, z);
    g.add(w);
    spinWheels.push({ mesh: w, r: 0.46 });
  });

  // Headlights & Taillights
  [-0.86, 0.86].forEach((lx) => {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, 0.08), headMat);
    hl.position.set(lx, 0.96, 4.22);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.22, 0.08), tailMat);
    tl.position.set(lx, 0.94, -4.22);
    g.add(hl, tl);
  });

  return { mesh: g, spinWheels, busDoor, radius: 2.55, length: 8.5, height: 3.15 };
}

function makeCityCarMesh(headMat, tailMat, colorHex, plateNum, isTaxi = false) {
  const g = new THREE.Group();
  const spinWheels = [];
  const paint = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.24, metalness: 0.56 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x181a20, roughness: 0.72 });
  const chrome = new THREE.MeshStandardMaterial({ color: 0xd4d8de, roughness: 0.2, metalness: 0.9 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x142230, roughness: 0.09, metalness: 0.76, transparent: true, opacity: 0.72 });

  const lower = new THREE.Mesh(new THREE.BoxGeometry(1.80, 0.62, 4.18), paint);
  lower.position.set(0, 0.62, 0);
  lower.castShadow = true;
  g.add(lower);

  // Sculpted sloped windshield, side glass, roof & pillars
  const frontWin = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.58, 0.05), glass);
  frontWin.position.set(0, 1.15, 0.88);
  frontWin.rotation.x = -0.62;
  const sideGlass = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.46, 1.88), glass);
  sideGlass.position.set(0, 1.15, -0.18);
  const rearWin = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.52, 0.05), glass);
  rearWin.position.set(0, 1.15, -1.16);
  rearWin.rotation.x = 0.58;
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.09, 1.72), paint);
  roof.position.set(0, 1.41, -0.18);
  roof.castShadow = true;
  g.add(frontWin, sideGlass, rearWin, roof);

  // Interior silhouette headrest seats
  const seatMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.9 });
  [-0.36, 0.36].forEach((sx) => {
    const s = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.48, 0.14), seatMat);
    s.position.set(sx, 0.96, -0.18);
    g.add(s);
  });

  // Side mirrors & door handles
  [-0.95, 0.95].forEach((mx) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.10, 0.12), paint);
    m.position.set(mx, 0.96, 0.62);
    const h = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.2), chrome);
    h.position.set(Math.sign(mx) * 0.91, 0.78, -0.05);
    g.add(m, h);
  });

  // Front chrome grille & lower air dam
  const grille = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.22, 0.06), darkMat);
  grille.position.set(0, 0.62, 2.09);
  const gBar = new THREE.Mesh(new THREE.BoxGeometry(0.90, 0.04, 0.07), chrome);
  gBar.position.set(0, 0.66, 2.10);
  g.add(grille, gBar);

  // Taxi roof rack & glowing TAXI badge!
  if (isTaxi) {
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(0.62, 0.17, 0.24),
      new THREE.MeshBasicMaterial({ color: 0xfacc15 })
    );
    sign.position.set(0, 1.54, 0.24);
    const carrier = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.08, 0.85), chrome);
    carrier.position.set(0, 1.49, -0.58);
    g.add(sign, carrier);
  }

  // IND license plates
  const pF = makePlateMesh(plateNum, isTaxi, 0.54, 0.13);
  pF.position.set(0, 0.42, 2.10);
  const pR = makePlateMesh(plateNum, isTaxi, 0.54, 0.13);
  pR.position.set(0, 0.48, -2.10);
  pR.rotation.y = Math.PI;
  g.add(pF, pR);

  // 4 spinning alloy wheels
  [[-0.86, 1.32], [0.86, 1.32], [-0.86, -1.32], [0.86, -1.32]].forEach(([x, z]) => {
    const w = makeSpinningWheel(0.32, 0.22, 0xd1d5db, 0x1a1c20, 5);
    w.position.set(x, 0.32, z);
    g.add(w);
    spinWheels.push({ mesh: w, r: 0.32 });
  });

  [-0.64, 0.64].forEach((lx) => {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.08), headMat);
    hl.position.set(lx, 0.68, 2.10);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.15, 0.08), tailMat);
    tl.position.set(lx, 0.70, -2.10);
    g.add(hl, tl);
  });

  return { mesh: g, spinWheels, radius: 1.8, length: 4.2, height: 1.5 };
}

const TWO_WHEELER_TYPES = new Set(['bike', 'scooty', 'sportbike', 'bicycle']);

// Accurate rotated half-extents (halfWidth, halfLength) in meters for solid 2D OBB collisions
function getFootprint(type) {
  switch (type) {
    case 'bike':
    case 'scooty':
    case 'sportbike':
    case 'bicycle':
      return { hw: 0.45, hl: 1.05 };
    case 'auto':
      return { hw: 0.75, hl: 1.35 };
    case 'truck':
      return { hw: 1.28, hl: 3.65 };
    case 'bus':
      return { hw: 1.32, hl: 4.30 };
    case 'tractor':
      return { hw: 1.12, hl: 3.40 };
    case 'suv':
    case 'tempo':
      return { hw: 0.96, hl: 2.20 };
    default:
      return { hw: 0.95, hl: 2.15 };
  }
}

// Fast exact 2D Separating Axis Theorem (SAT) for two rotated rectangles (A and B)
// Returns minimum translation vector (nx, nz, overlap) pushing A OUT of B, or null if separated.
export function resolveObb2D(ax, az, aYaw, aHW, aHL, bx, bz, bYaw, bHW, bHL) {
  const sa = Math.sin(aYaw), ca = Math.cos(aYaw);
  const sb = Math.sin(bYaw), cb = Math.cos(bYaw);
  const dx = ax - bx;
  const dz = az - bz;
  // Fast broad-phase circle reject
  const maxR = Math.hypot(aHW, aHL) + Math.hypot(bHW, bHL);
  if (dx * dx + dz * dz > maxR * maxR) return null;

  // Axes: A right (ca, -sa), A fwd (sa, ca), B right (cb, -sb), B fwd (sb, cb)
  const axes = [
    [ca, -sa],
    [sa, ca],
    [cb, -sb],
    [sb, cb],
  ];
  let minOverlap = Infinity;
  let bestNx = 1;
  let bestNz = 0;

  for (let i = 0; i < 4; i++) {
    const ux = axes[i][0];
    const uz = axes[i][1];
    const dist = dx * ux + dz * uz;
    const rA = Math.abs(ca * ux - sa * uz) * aHW + Math.abs(sa * ux + ca * uz) * aHL;
    const rB = Math.abs(cb * ux - sb * uz) * bHW + Math.abs(sb * ux + cb * uz) * bHL;
    const overlap = rA + rB - Math.abs(dist);
    if (overlap <= 0) return null;
    if (overlap < minOverlap) {
      minOverlap = overlap;
      const sgn = dist >= 0 ? 1 : -1;
      bestNx = ux * sgn;
      bestNz = uz * sgn;
    }
  }
  return { nx: bestNx, nz: bestNz, overlap: minOverlap };
}

export class TrafficManager {
  constructor(scene, highwayLoopPoints) {
    this.scene = scene;
    this.loop = highwayLoopPoints;
    this.vehicles = [];
    this.commuterBikes = [];
    this.density = 'medium'; // 'low' | 'medium' | 'high'
    this.debugEnabled = false;
    this.debugGroup = null;
    this.debugLines = [];
    this.cumulative = [];
    this.totalLength = 0;

    let acc = 0;
    for (let i = 0; i < this.loop.length; i++) {
      this.cumulative.push(acc);
      const p = this.loop[i];
      const next = this.loop[(i + 1) % this.loop.length];
      acc += Math.hypot(next.x - p.x, next.z - p.z);
    }
    this.totalLength = acc;

    this.headMat = new THREE.MeshStandardMaterial({
      color: 0xfefce8,
      emissive: 0xfff3c4,
      emissiveIntensity: 0.45,
      roughness: 0.2,
    });
    this.tailMat = new THREE.MeshStandardMaterial({
      color: 0x991b1b,
      emissive: 0xef4444,
      emissiveIntensity: 0.45,
      roughness: 0.2,
    });

    this.spawnTraffic();
    this._upgradeTwoWheelerRidersAsync();
  }

  _upgradeTwoWheelerRidersAsync() {
    loadCachedNpcTemplate(LOCAL_MODEL_URLS.player, 1.72).then((tpl) => {
      if (!tpl) return;
      for (let i = 0; i < this.vehicles.length; i++) {
        const v = this.vehicles[i];
        if (v.type === 'auto' && v.driverAnchor && !v._driverUpgraded) {
          v._driverUpgraded = true;
          upgradeAnchorWithGLBRider(v.driverAnchor, tpl, {
            helmetColor: 0x1e293b,
            clothingTint: i % 2 === 0 ? 0xf8d7a8 : 0xb9d8f2,
            isScooty: true,
            noHelmet: true,
          });
          continue;
        }
        if (!v.riderAnchor) continue;
        const isScooty = v.type === 'scooty';
        const isCycle = v.type === 'bicycle';
        upgradeAnchorWithGLBRider(v.riderAnchor, tpl, {
          helmetColor: getRandomHelmetColor(i),
          clothingTint: getRandomRiderTint(i),
          isScooty,
          isCycle,
          hasBag: !isCycle && i % 3 === 0,
          noHelmet: isCycle,
        });
        if (v.pillionAnchor) {
          upgradeAnchorWithGLBRider(v.pillionAnchor, tpl, {
            helmetColor: getRandomHelmetColor(i + 2),
            clothingTint: getRandomRiderTint(i + 3),
            isScooty,
            isPillion: true,
          });
        }
      }
    }).catch(() => {});
  }

  setCommuterBikes(list = []) {
    this.commuterBikes = list;
  }

  getDensity() {
    return this.density;
  }

  setDensity(mode) {
    const next = mode === 'low' || mode === 'high' ? mode : 'medium';
    this.density = next;
    const activeTarget = next === 'low' ? 14 : (next === 'high' ? this.vehicles.length : 22);
    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      if (v.mode !== 'ai') {
        v.activeByDensity = true;
        continue;
      }
      // Always keep buses and core variety active in Low/Medium!
      v.activeByDensity = (v.densityRank ?? i) < activeTarget;
      v.mesh.visible = v.activeByDensity;
    }
    return this.density;
  }

  getTrafficStats(bikeCommuterCount = 0) {
    let cruisingBikes = 0;
    let autos = 0;
    let carsSUVs = 0;
    let temposTrucks = 0;
    let buses = 0;
    let tractors = 0;
    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      if (v.activeByDensity === false) continue;
      if (v.type === 'bike' || v.type === 'scooty' || v.type === 'sportbike' || v.type === 'bicycle') cruisingBikes++;
      else if (v.type === 'auto') autos++;
      else if (v.type === 'car' || v.type === 'taxi' || v.type === 'suv') carsSUVs++;
      else if (v.type === 'tempo' || v.type === 'truck') temposTrucks++;
      else if (v.type === 'bus') buses++;
      else if (v.type === 'tractor') tractors++;
    }
    return {
      bikeCommuters: bikeCommuterCount,
      cruisingBikes,
      autos,
      carsSUVs,
      temposTrucks,
      buses,
      tractors,
      playerBikeInSwitchCar: true,
      aiSolidSeparation: true,
      leftHandTraffic: true,
    };
  }

  logTrafficSummary(bikeCommuterCount = 0) {
    const s = this.getTrafficStats(bikeCommuterCount);
    console.info(
      `[TRAFFIC & BIKES] bikeCommuters: ${s.bikeCommuters}, cruisingBikes: ${s.cruisingBikes}, autos: ${s.autos}, carsSUVs: ${s.carsSUVs}, temposTrucks: ${s.temposTrucks}, buses: ${s.buses}, tractors: ${s.tractors}, playerBikeInSwitchCar: true, aiSolidSeparation: true, leftHandTraffic: true`
    );
  }

  updateDebugWireframes(enabled, scene = this.scene) {
    this.debugEnabled = !!enabled;
    if (!this.debugEnabled) {
      if (this.debugGroup) this.debugGroup.visible = false;
      return;
    }
    if (!this.debugGroup) {
      this.debugGroup = new THREE.Group();
      this.debugGroup.name = 'TrafficDebugOBBs';
      scene.add(this.debugGroup);
    }
    this.debugGroup.visible = true;
    const mat = new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.9 });
    const ensureLine = (idx) => {
      if (!this.debugLines[idx]) {
        const geo = new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1));
        const line = new THREE.LineSegments(geo, mat);
        line.frustumCulled = false;
        this.debugGroup.add(line);
        this.debugLines[idx] = line;
      }
      return this.debugLines[idx];
    };
    let k = 0;
    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      if (v.mode === 'player' || v.activeByDensity === false || !v.mesh.visible) continue;
      const l = ensureLine(k++);
      l.visible = true;
      l.scale.set(v.halfWidth * 2, Math.max(1.2, v.height || 1.6), v.halfLength * 2);
      l.position.set(v.x, (v.y || 0) + Math.max(0.6, (v.height || 1.6) * 0.5), v.z);
      l.rotation.set(0, v.yaw || 0, 0);
    }
    for (let i = 0; i < this.commuterBikes.length; i++) {
      const b = this.commuterBikes[i];
      if (!b.visible || !b.mesh?.visible) continue;
      const l = ensureLine(k++);
      l.visible = true;
      l.scale.set(0.9, 1.35, 2.1);
      l.position.set(b.colX ?? b.x, (b.y || 0) + 0.68, b.colZ ?? b.z);
      l.rotation.set(0, b.yaw || 0, 0);
    }
    for (let j = k; j < this.debugLines.length; j++) {
      this.debugLines[j].visible = false;
    }
  }

  buildCustomRoute(ctrlPts) {
    const cum = [0];
    let total = 0;
    for (let i = 0; i < ctrlPts.length; i++) {
      const a = ctrlPts[i];
      const b = ctrlPts[(i + 1) % ctrlPts.length];
      total += Math.hypot(b.x - a.x, b.z - a.z);
      if (i < ctrlPts.length - 1) cum.push(total);
    }
    return { loop: ctrlPts, cumulative: cum, totalLength: total };
  }

  sampleLoop(s, route = null) {
    const loop = route ? route.loop : this.loop;
    const cum = route ? route.cumulative : this.cumulative;
    const L = (route ? route.totalLength : this.totalLength) || 1;
    s = ((s % L) + L) % L;
    let lo = 0;
    let hi = cum.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (cum[mid] <= s) lo = mid;
      else hi = mid - 1;
    }
    const i = lo;
    const p = loop[i];
    const next = loop[(i + 1) % loop.length];
    const segStart = cum[i];
    const segLen = Math.hypot(next.x - p.x, next.z - p.z) || 1;
    const t = (s - segStart) / segLen;

    const tx = (next.x - p.x) / segLen;
    const tz = (next.z - p.z) / segLen;
    return {
      x: p.x + (next.x - p.x) * t,
      z: p.z + (next.z - p.z) * t,
      tx,
      tz,
      rx: -tz,
      rz: tx,
    };
  }

  spawnTraffic() {
    // Connected Vyara City Roundabout (Chowk) + Station + ROB Flyover loop (left-hand lanes ±2.1m)
    const cityRoute = this.buildCustomRoute([
      { x: 42, z: 92 },
      { x: 42, z: 59 },
      { x: 52, z: 48 },
      { x: 92, z: 48 },
      { x: 92, z: 104 },
      { x: 64, z: 118 },
      { x: 111.4, z: 118 },
      { x: 158, z: 118 },
      { x: 154, z: 104 },
      { x: 92, z: 104 },
      { x: 92, z: 92 },
      { x: 42, z: 92 },
    ]);

    // Village–City River Bridge (Nadi Pul Gam) paved loop (bikes/scooties/autos/bicycles only — NO heavy trucks!)
    const gamRoute = this.buildCustomRoute([
      { x: 168, z: 140 },
      { x: 198, z: 168 },
      { x: 236, z: 194 },
      { x: 244, z: 184 },
      { x: 254, z: 194 },
      { x: 250, z: 208 },
      { x: 236, z: 208 },
      { x: 218, z: 186 },
      { x: 198, z: 168 },
    ]);

    // Peaceful Gam Farm Track & Chhotu Pul (Tractor+Trolley & Bicycle!)
    const gamFarmRoute = this.buildCustomRoute([
      { x: 234, z: 208 },
      { x: 258, z: 218 },
      { x: 274, z: 232 },
      { x: 266, z: 246 },
      { x: 242, z: 240 },
      { x: 222, z: 226 },
      { x: 216, z: 202 },
    ]);

    // Delivery Tempo ("Chhota Hathi") route: Market <-> NH-53 <-> GIDC Main Gate <-> Station!
    const marketGidcTempoRoute = this.buildCustomRoute([
      { x: 102, z: -86 },
      { x: 146, z: -86 },
      { x: 175.2, z: -62 },
      { x: 175.2, z: 12 },
      { x: 206, z: -10 },
      { x: 224, z: -34 },
      { x: 246, z: -48 },
      { x: 224, z: -34 },
      { x: 206, z: -10 },
      { x: 180, z: 12 },
      { x: 175.2, z: 48 },
      { x: 96, z: 48 },
      { x: 96, z: -50 },
    ]);

    // Village–City–GIDC Commuter Bus Loop (Gam -> Nadi Pul -> NH-53 East -> GIDC Main Gate!)
    const gidcBusRoute = this.buildCustomRoute([
      { x: 224, z: 186 },
      { x: 198, z: 168 },
      { x: 175.1, z: 140 },
      { x: 175.1, z: 58 },
      { x: 180, z: 12 },
      { x: 206, z: -10 },
      { x: 224, z: -34 },
      { x: 248, z: -48 },
      { x: 224, z: -34 },
      { x: 206, z: -10 },
      { x: 180, z: 12 },
      { x: 175.1, z: 86 },
      { x: 175.1, z: 140 },
      { x: 198, z: 168 },
    ]);

    // Coastal Sea Beach Boulevard (strictly along paved palm-lined asphalt road Z = -274!)
    const coastalRoute = this.buildCustomRoute([
      { x: -112, z: -274 },
      { x: -12, z: -274 },
      { x: 112, z: -274 },
      { x: -12, z: -274 },
    ]);

    // Full varied Indian traffic pack (52 total pooled; Low=22, Medium=38, High=52!)
    // Ordered so first 22 & first 38 always keep rich variety across every class & zone!
    const roster = [
      // === CORE 22 (Low + Medium + High) ===
      { type: 'bus', dir: 1, frac: 0.56, speed: 13.8, brand: 'GSRTC EXPRESS', route: 'VYARA • SURAT', color: '#c2410c', stripe: '#fef3c7', plate: 'GJ 18 Z 9901', isCommuterBus: true },
      { type: 'bus', dir: -1, frac: 0.39, speed: 13.5, brand: 'GSRTC VOLVO', route: 'SONGADH • BARDOLI', color: '#991b1b', stripe: '#e2e8f0', plate: 'GJ 18 BT 4402', isCommuterBus: true },
      { type: 'bus', dir: 1, frac: 0.34, speed: 11.2, brand: 'GIDC SHUTTLE', route: 'GAM • VYARA • GIDC', color: '#0369a1', stripe: '#facc15', plate: 'GJ 26 G 2026', customRoute: gidcBusRoute, laneOff: -2.1, isCommuterBus: true },
      { type: 'truck', dir: 1, frac: 0.38, speed: 12.2, side: '#1e40af', rear: '#9a1c1c', plate: 'GJ 03 TR 8812' },
      { type: 'auto', dir: 1, frac: 0.08, speed: 10.5, plate: 'GJ 26 AU 4821' },
      { type: 'car', dir: 1, frac: 0.22, speed: 16.5, color: 0xf4f4f5, plate: 'GJ 26 CD 1209' },
      { type: 'bike', dir: 1, frac: 0.02, speed: 14.5, plate: 'GJ 26 BK 1044', laneOff: -6.3 },
      { type: 'scooty', dir: -1, frac: 0.14, speed: 11.2, plate: 'GJ 26 SC 4421', laneOff: 6.3 },
      { type: 'suv', dir: -1, frac: 0.52, speed: 16.8, color: 0x1e293b, plate: 'GJ 26 SU 8801' },
      { type: 'tempo', dir: 1, frac: 0.12, speed: 11.0, color: 0xf8fafc, plate: 'GJ 26 TM 3102', customRoute: marketGidcTempoRoute, laneOff: -2.1 },
      { type: 'tractor', dir: 1, frac: 0.18, speed: 5.8, color: 0x15803d, plate: 'GJ 26 TR 0918', customRoute: gamFarmRoute, laneOff: -1.1 },
      { type: 'bicycle', dir: 1, frac: 0.55, speed: 4.4, color: 0x0f766e, customRoute: gamRoute, laneOff: -2.6 },
      { type: 'sportbike', dir: 1, frac: 0.68, speed: 20.5, color: 0xdc2626, plate: 'GJ 26 SB 9991', laneOff: -3.2 },
      { type: 'truck', dir: -1, frac: 0.04, speed: 11.8, side: '#0f766e', rear: '#7c2d12', plate: 'RJ 14 GC 4520' },
      { type: 'taxi', dir: 1, frac: 0.74, speed: 15.8, color: 0xf8fafc, plate: 'MH 01 TX 3304' },
      { type: 'auto', dir: -1, frac: 0.21, speed: 10.2, plate: 'GJ 06 AU 2099' },
      { type: 'car', dir: -1, frac: 0.57, speed: 17.0, color: 0x2563eb, plate: 'GJ 26 AQ 8190' },
      { type: 'suv', dir: 1, frac: 0.84, speed: 16.4, color: 0xf8fafc, plate: 'GJ 05 SU 2219' },
      { type: 'auto', dir: 1, frac: 0.15, speed: 8.6, plate: 'GJ 26 CT 1104', customRoute: cityRoute, laneOff: -2.0 },
      { type: 'car', dir: 1, frac: 0.58, speed: 10.2, color: 0xfbbf24, plate: 'GJ 26 CT 7721', customRoute: cityRoute, laneOff: -2.0 },
      { type: 'truck', dir: 1, frac: 0.94, speed: 11.6, side: '#b45309', rear: '#7f1d1d', plate: 'GJ 05 TR 7729' },
      { type: 'auto', dir: 1, frac: 0.12, speed: 9.2, plate: 'GJ 26 CB 4401', customRoute: coastalRoute, laneOff: -2.0 },

      // === MEDIUM EXTRA +16 (Total 38) ===
      { type: 'bike', dir: 1, frac: 0.28, speed: 13.8, customRoute: cityRoute, laneOff: -2.8 },
      { type: 'scooty', dir: 1, frac: 0.72, speed: 10.6, customRoute: cityRoute, laneOff: -2.9 },
      { type: 'auto', dir: 1, frac: 0.25, speed: 7.4, plate: 'GJ 26 GM 0412', customRoute: gamRoute, laneOff: -1.9 },
      { type: 'scooty', dir: 1, frac: 0.64, speed: 9.2, customRoute: gamRoute, laneOff: -2.2 },
      { type: 'tempo', dir: 1, frac: 0.60, speed: 10.8, color: 0xe2e8f0, plate: 'GJ 26 TM 7711', customRoute: marketGidcTempoRoute, laneOff: -2.1 },
      { type: 'truck', dir: -1, frac: 0.74, speed: 12.0, side: '#7c2d12', rear: '#1e3a8a', plate: 'GJ 01 TR 5540' },
      { type: 'car', dir: 1, frac: 0.45, speed: 16.0, color: 0xdc2626, plate: 'GJ 26 CD 5510' },
      { type: 'car', dir: -1, frac: 0.88, speed: 15.6, color: 0x0f766e, plate: 'GJ 05 CD 9031' },
      { type: 'bus', dir: 1, frac: 0.14, speed: 12.6, brand: 'GSRTC LOCAL', route: 'VYARA • NAVSARI', color: '#15803d', stripe: '#fef9c3', plate: 'GJ 18 Z 3307', isCommuterBus: true },
      { type: 'suv', dir: 1, frac: 0.44, speed: 11.4, color: 0x334155, plate: 'GJ 26 CB 8820', customRoute: coastalRoute, laneOff: -2.0 },
      { type: 'bike', dir: 1, frac: 0.78, speed: 12.8, plate: 'GJ 26 CB 2104', customRoute: coastalRoute, laneOff: -2.8 },
      { type: 'auto', dir: 1, frac: 0.62, speed: 10.4, plate: 'GJ 26 AU 7105' },
      { type: 'tempo', dir: -1, frac: 0.48, speed: 11.6, color: 0xfef08a, plate: 'GJ 26 TM 2208', laneOff: 5.1 },
      { type: 'bike', dir: 1, frac: 0.82, speed: 14.0, plate: 'GJ 26 BK 6612', laneOff: -6.3 },
      { type: 'suv', dir: -1, frac: 0.66, speed: 16.2, color: 0x475569, plate: 'GJ 05 SU 7742' },
      { type: 'taxi', dir: -1, frac: 0.30, speed: 15.2, color: 0xf8fafc, plate: 'GJ 26 TX 5091' },

      // === HIGH EXTRA +14 (Total 52) ===
      { type: 'auto', dir: 1, frac: 0.90, speed: 10.8, plate: 'GJ 05 AU 6120' },
      { type: 'taxi', dir: -1, frac: 0.89, speed: 15.4, color: 0xfef9c3, plate: 'GJ 01 TX 1122' },
      { type: 'bike', dir: -1, frac: 0.30, speed: 14.8, laneOff: 6.3 },
      { type: 'sportbike', dir: -1, frac: 0.78, speed: 21.0, color: 0x2563eb, laneOff: 3.4 },
      { type: 'scooty', dir: 1, frac: 0.45, speed: 11.4, laneOff: -6.3 },
      { type: 'bike', dir: 1, frac: 0.38, speed: 10.2, customRoute: marketGidcTempoRoute, laneOff: -2.8 },
      { type: 'bicycle', dir: 1, frac: 0.42, speed: 4.2, color: 0x111827, customRoute: cityRoute, laneOff: -3.4 },
      { type: 'suv', dir: 1, frac: 0.42, speed: 11.0, color: 0x3b5239, plate: 'GJ 26 SU 5102', customRoute: cityRoute, laneOff: -2.0 },
      { type: 'bike', dir: -1, frac: 0.62, speed: 13.6, laneOff: 6.3 },
      { type: 'tempo', dir: 1, frac: 0.16, speed: 11.2, color: 0xfef08a, plate: 'GJ 26 TM 9012', laneOff: -5.1 },
      { type: 'truck', dir: 1, frac: 0.70, speed: 11.2, side: '#4c1d95', rear: '#9a3412', plate: 'MH 04 TR 6621' },
      { type: 'scooty', dir: 1, frac: 0.25, speed: 10.4, plate: 'GJ 26 CB 9914', customRoute: coastalRoute, laneOff: -2.8 },
      { type: 'car', dir: -1, frac: 0.09, speed: 16.0, color: 0xe2e8f0, plate: 'GJ 26 CD 4092' },
      { type: 'bus', dir: -1, frac: 0.80, speed: 12.8, brand: 'VYARA EXPRESS', route: 'SURAT • AHWA', color: '#0f766e', stripe: '#facc15', plate: 'GJ 18 Z 5518', isCommuterBus: true },
    ];

    const displayNames = {
      auto: 'Auto-Rickshaw',
      truck: 'Indian Truck',
      bus: 'ST Bus',
      taxi: 'Highway Taxi',
      car: 'City Car',
      bike: 'Commuter Bike',
      scooty: 'City Scooty',
      sportbike: 'Sport Bike',
      suv: 'Indian SUV',
      tempo: 'Delivery Tempo',
      tractor: 'Farm Tractor',
      bicycle: 'Roadster Bicycle',
    };

    const classMass = {
      bus: 12.0,
      truck: 10.5,
      tractor: 7.0,
      tempo: 3.4,
      suv: 2.3,
      car: 1.5,
      taxi: 1.5,
      auto: 0.85,
      bike: 0.35,
      sportbike: 0.35,
      scooty: 0.3,
      bicycle: 0.15,
    };

    roster.forEach((spec, idx) => {
      let built;
      if (spec.type === 'auto') built = makeAutoRickshawMesh(this.headMat, this.tailMat, spec.plate);
      else if (spec.type === 'truck') built = makeIndianTruckMesh(this.headMat, this.tailMat, spec.side, spec.rear, spec.plate);
      else if (spec.type === 'bus') built = makeBusMesh(this.headMat, this.tailMat, spec.brand, spec.route, spec.color, spec.stripe, spec.plate);
      else if (spec.type === 'taxi') built = makeCityCarMesh(this.headMat, this.tailMat, spec.color, spec.plate, true);
      else if (spec.type === 'bike') built = makeMotorcycleMesh(this.headMat, this.tailMat, spec.color || getRandomBikeColor(idx), {
        sportStyle: false, hasRider: true, helmetColor: getRandomHelmetColor(idx), riderTint: getRandomRiderTint(idx),
        hasPillion: idx % 5 === 0, hasBag: idx % 3 === 0,
      });
      else if (spec.type === 'sportbike') built = makeMotorcycleMesh(this.headMat, this.tailMat, spec.color || 0xdc2626, {
        sportStyle: true, hasRider: true, helmetColor: 0x111827, riderTint: getRandomRiderTint(idx), hasPillion: false,
      });
      else if (spec.type === 'scooty') built = makeScootyMesh(this.headMat, this.tailMat, spec.color || getRandomScootyColor(idx), {
        hasRider: true, helmetColor: getRandomHelmetColor(idx + 1), riderTint: getRandomRiderTint(idx + 2),
        hasPillion: idx % 5 === 1, hasBag: idx % 4 === 0,
      });
      else if (spec.type === 'bicycle') built = makeBicycleMesh(spec.color || 0x0f766e);
      else if (spec.type === 'suv') built = makeSuvMesh(this.headMat, this.tailMat, spec.color || 0x1e293b, spec.plate);
      else if (spec.type === 'tempo') built = makeDeliveryTempoMesh(this.headMat, this.tailMat, spec.color || 0xf8fafc, spec.plate);
      else if (spec.type === 'tractor') built = makeTractorTrolleyMesh(this.headMat, this.tailMat, spec.color || 0x15803d, spec.plate);
      else built = makeCityCarMesh(this.headMat, this.tailMat, spec.color, spec.plate, false);

      const fp = getFootprint(spec.type);
      const routeLen = spec.customRoute ? spec.customRoute.totalLength : this.totalLength;
      // Strict Indian LEFT-hand lane offset!
      const laneOff = spec.laneOff !== undefined ? spec.laneOff : (spec.dir > 0 ? -4.9 : 4.9);
      let initS = spec.frac * routeLen;
      const initSample = this.sampleLoop(initS, spec.customRoute || null);
      let ix = initSample.x + initSample.rx * laneOff;
      let iz = initSample.z + initSample.rz * laneOff;
      let iyaw = Math.atan2(initSample.tx * spec.dir, initSample.tz * spec.dir);

      // De-overlap initial spawn along route so NO two vehicles start clipped inside each other!
      for (let attempt = 0; attempt < 8; attempt++) {
        let overlaps = false;
        for (let prev = 0; prev < this.vehicles.length; prev++) {
          const o = this.vehicles[prev];
          if (resolveObb2D(ix, iz, iyaw, built.halfWidth ?? fp.hw, built.halfLength ?? fp.hl, o.x, o.z, o.yaw, o.halfWidth, o.halfLength)) {
            overlaps = true;
            break;
          }
        }
        if (!overlaps) break;
        initS = (initS - spec.dir * 12 + routeLen) % routeLen;
        const sm = this.sampleLoop(initS, spec.customRoute || null);
        ix = sm.x + sm.rx * laneOff;
        iz = sm.z + sm.rz * laneOff;
        iyaw = Math.atan2(sm.tx * spec.dir, sm.tz * spec.dir);
      }

      this.scene.add(built.mesh);
      this.vehicles.push({
        ...built,
        halfWidth: built.halfWidth ?? fp.hw,
        halfLength: built.halfLength ?? fp.hl,
        mass: classMass[spec.type] || 1.5,
        densityRank: idx,
        activeByDensity: idx < 38, // default Medium = 38 lively vehicles!
        type: spec.type,
        isTwoWheeler: TWO_WHEELER_TYPES.has(spec.type),
        plate: spec.plate || '',
        isCommuterBus: !!spec.isCommuterBus,
        doorOpenAmt: 0,
        busDwellTimer: 0,
        busStopCooldown: 0,
        displayName: displayNames[spec.type] || 'Vehicle',
        spec: TRAFFIC_VEHICLE_SPECS[spec.type] || TRAFFIC_VEHICLE_SPECS.car,
        mode: 'ai', // 'ai' | 'parked' | 'player'
        dir: spec.dir,
        customRoute: spec.customRoute || null,
        s: initS,
        baseSpeed: spec.speed,
        speed: spec.speed,
        baseLaneOffset: laneOff,
        laneOffset: laneOff,
        sepX: 0,
        sepZ: 0,
        yieldTimer: 0,
        stuckTimer: 0,
        deadlockReverseTimer: 0,
        wobbleTimer: 0,
        leanAngle: 0,
        prevYaw: iyaw,
        x: ix,
        y: sampleHeight(ix, iz, false),
        z: iz,
        yaw: iyaw,
        pitch: 0,
        bumpCooldown: 0,
      });
    });

    this.setDensity(this.density);
  }

  findNearestVehicle(px, pz, maxDist = 5.4) {
    let best = null;
    let bestClearDist = maxDist;
    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      if (v.mode === 'player' || v.activeByDensity === false || !v.mesh.visible) continue;
      const centerDist = Math.hypot(px - v.x, pz - v.z);
      const hullPad = Math.min(2.3, v.radius * 0.82);
      const edgeDist = Math.max(0, centerDist - hullPad);
      if (edgeDist < bestClearDist) {
        bestClearDist = edgeDist;
        best = v;
      }
    }
    return best ? { vehicle: best, dist: bestClearDist } : null;
  }

  hijackVehicle(v) {
    if (!v) return null;
    const prevSpeed = v.mode === 'ai' ? v.speed : 0;
    v.mode = 'player';
    v.activeByDensity = true;
    v.speed = 0;
    v.mesh.visible = true;
    return {
      x: v.x,
      y: v.y,
      z: v.z,
      yaw: v.yaw,
      pitch: v.pitch || 0,
      speed: prevSpeed * 0.25,
      spec: v.spec,
      displayName: v.displayName,
    };
  }

  acquireMissionVehicle(type, x, z, yaw) {
    let v = this.vehicles.find((item) => item.type === type && item.mode !== 'player');
    if (!v) v = this.vehicles.find((item) => item.type === type);
    if (!v) return null;
    const gh = sampleHeight(x, z, false);
    v.mode = 'player';
    v.activeByDensity = true;
    v.speed = 0;
    v.x = x; v.y = gh; v.z = z; v.yaw = yaw; v.pitch = 0;
    v.mesh.visible = true;
    v.mesh.position.set(x, gh, z);
    v.mesh.rotation.order = 'YXZ';
    v.mesh.rotation.set(0, yaw, 0);
    return {
      vehicle: v,
      handoff: { x, y: gh, z, yaw, pitch: 0, speed: 0, spec: v.spec, displayName: v.displayName },
    };
  }

  parkVehicle(v, physics) {
    if (!v) return;
    v.mode = 'parked';
    v.speed = 0;
    v.x = physics.x; v.y = physics.y; v.z = physics.z; v.yaw = physics.yaw;
    v.pitch = physics.bodyPitch || 0;
    v.mesh.visible = true;
    v.mesh.position.set(v.x, v.y, v.z);
    v.mesh.rotation.order = 'YXZ';
    v.mesh.rotation.set(v.pitch, v.yaw, physics.bodyRoll || 0);
  }

  syncPlayerDrivenVehicle(v, physics, dt) {
    if (!v || v.mode !== 'player') return;
    v.x = physics.x; v.y = physics.y; v.z = physics.z; v.yaw = physics.yaw;
    v.pitch = physics.bodyPitch || 0;
    v.speed = physics.forwardSpeed || 0;
    v.mesh.visible = true;
    v.mesh.position.set(v.x, v.y, v.z);
    v.mesh.rotation.order = 'YXZ';
    const lean = v.isTwoWheeler ? Math.max(-0.42, Math.min(0.42, -(physics.steer || 0) * Math.min(1, Math.abs(v.speed) / 14) * 0.42)) : (physics.bodyRoll || 0);
    v.mesh.rotation.set(v.pitch, v.yaw, lean);
    if (v.spinWheels) {
      for (let k = 0; k < v.spinWheels.length; k++) {
        v.spinWheels[k].mesh.rotation.x += (v.speed / v.spinWheels[k].r) * dt;
      }
    }
  }

  update(dt, nightFactor, playerCar, playerOnFoot, hornActive, onCollision, parkedPersonalPos = null, onHorn = null, railwaySystem = null, npcPhysics = null, prevCarX = null, prevCarZ = null) {
    this.headMat.emissiveIntensity = 0.4 + nightFactor * 2.5;
    this.tailMat.emissiveIntensity = 0.4 + nightFactor * 1.9;

    const focus = (playerOnFoot && playerOnFoot.active) ? playerOnFoot : playerCar;
    const L = this.totalLength;
    const pHW = playerCar?.d ? (playerCar.d.width || 2.0) * 0.5 : 1.0;
    const pHL = playerCar?.d ? (playerCar.d.length || 4.4) * 0.5 : 2.2;
    const hasPlayerCar = !!(playerCar && (!playerOnFoot || !playerOnFoot.active));
    const pMass = playerCar?.spec?.id === 'bus' ? 12 : (playerCar?.spec?.id === 'truck' ? 10.5 : (playerCar?.spec?.id === 'thar' ? 2.4 : (playerCar?.spec?.isTwoWheeler ? 0.4 : 1.65)));

    // --- PASS 1: AI steering, traffic rules, look-ahead braking & spline step ---
    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      v.bumpCooldown = Math.max(0, v.bumpCooldown - dt);
      v.wobbleTimer = Math.max(0, (v.wobbleTimer || 0) - dt);
      v._collidedThisFrame = false;

      if (v.mode === 'player') continue;
      if (v.activeByDensity === false && v.mode === 'ai') {
        v.mesh.visible = false;
        continue;
      }
      if (v.mode === 'parked') continue;

      v.hornCooldown = Math.max(0, (v.hornCooldown || 0) - dt);
      v.overtakeHold = Math.max(0, (v.overtakeHold || 0) - dt);
      const vRoute = v.customRoute;
      const vL = vRoute ? vRoute.totalLength : L;
      const sampleNow = this.sampleLoop(v.s, vRoute);
      const fwdXNow = sampleNow.tx * v.dir;
      const fwdZNow = sampleNow.tz * v.dir;
      const rightXNow = -fwdZNow;
      const rightZNow = fwdXNow;

      let targetSpeed = v.baseSpeed;
      let laneShift = 0;
      let shouldHonk = false;
      const lookAhead = (v.type === 'truck' || v.type === 'bus' || v.type === 'tractor') ? 22.0 : (v.isTwoWheeler ? 14.0 : 18.0);

      // Stop behind closed railway phatak gates
      if (railwaySystem?.isBlockedByPhatak?.(v.x, v.z, fwdXNow, fwdZNow)) {
        targetSpeed = 0;
      }

      // Yield politely to pedestrians crossing/standing in lane
      if (npcPhysics && targetSpeed > 0) {
        const halfW = v.halfWidth + 0.25;
        const humDist = npcPhysics.getBlockingHumanAhead(v.x, v.z, v.y, fwdXNow, fwdZNow, halfW, 13.0);
        if (humDist !== null) {
          if (humDist <= 5.2) {
            targetSpeed = 0;
            if (humDist <= 4.5 && v.hornCooldown <= 0) shouldHonk = true;
          } else {
            targetSpeed = Math.min(targetSpeed, (humDist - 3.2) * 1.15);
          }
        }
      }

      // Live Commuter Bus 6-second Bus Stop dwell & animated door
      if (v.type === 'bus' && v.isCommuterBus) {
        v.busStopCooldown = Math.max(0, (v.busStopCooldown || 0) - dt);
        if ((v.busDwellTimer || 0) > 0) {
          v.busDwellTimer -= dt;
          targetSpeed = 0;
          v.speed = 0;
          if (v.busDwellTimer <= 0) v.busStopCooldown = 14.0;
        } else if (v.busStopCooldown <= 0) {
          for (let bsIdx = 0; bsIdx < BUS_STOPS.length; bsIdx++) {
            const bs = BUS_STOPS[bsIdx];
            if (Math.hypot(v.x - bs.x, v.z - bs.z) < 10.5) {
              v.busDwellTimer = 6.0;
              targetSpeed = 0;
              v.speed = 0;
              break;
            }
          }
        }
        const targetDoor = (v.busDwellTimer || 0) > 0.6 && (v.busDwellTimer || 0) < 5.6 ? 0.86 : 0;
        v.doorOpenAmt = (v.doorOpenAmt || 0) + (targetDoor - (v.doorOpenAmt || 0)) * Math.min(1, dt * 4.2);
        if (v.busDoor) v.busDoor.position.z = 2.85 - v.doorOpenAmt;
      }

      // Slow smoothly near Central Chowk Roundabout
      if (Math.hypot(v.x - 42, v.z - 48) < 22) {
        targetSpeed = Math.min(targetSpeed, 8.2);
      }

      // Stop politely for cycling red traffic signals on city cross-streets
      if (this.citySignals && this.citySignals.length > 0) {
        for (let s = 0; s < this.citySignals.length; s++) {
          const sig = this.citySignals[s];
          const dx = sig.x - v.x;
          const dz = sig.z - v.z;
          const d = Math.hypot(dx, dz);
          if (d > 4 && d < 20) {
            const ahead = dx * fwdXNow + dz * fwdZNow;
            if (ahead > 4 && ahead < 18) {
              const isNS = Math.abs(fwdZNow) >= Math.abs(fwdXNow);
              const light = isNS ? sig.nsState : sig.ewState;
              if (light === 'red') targetSpeed = 0;
              else if (light === 'amber') targetSpeed = Math.min(targetSpeed, 5.0);
            }
          }
        }
      }

      const pickPassSide = (obsSide) => {
        const towardCenter = v.dir > 0 ? 4.4 : -4.4;
        const towardShoulder = v.dir > 0 ? -2.8 : 2.8;
        return obsSide * (v.dir > 0 ? 1 : -1) > 0.35 ? towardShoulder : towardCenter;
      };

      // CROSS-ROUTE AI-vs-AI forward look-ahead braking & smart overtaking (height-aware!)
      let blockedByVehicle = false;
      for (let j = 0; j < this.vehicles.length; j++) {
        if (i === j) continue;
        const other = this.vehicles[j];
        if (other.activeByDensity === false && other.mode === 'ai') continue;
        if (Math.abs((v.y || 0) - (other.y || 0)) > 3.0) continue;
        const odx = other.x - v.x;
        const odz = other.z - v.z;
        const oAhead = odx * fwdXNow + odz * fwdZNow;
        if (oAhead < -1.5 || oAhead > v.halfLength + other.halfLength + lookAhead) continue;
        const oSide = odx * rightXNow + odz * rightZNow;
        const lateralPad = v.halfWidth + other.halfWidth + 0.78;
        if (Math.abs(oSide) > lateralPad) continue;

        const gap = oAhead - (v.halfLength + other.halfLength);
        const stopBuffer = v.isTwoWheeler ? 2.6 : 4.2;
        if (gap <= stopBuffer) {
          targetSpeed = 0;
          blockedByVehicle = true;
          if (v.hornCooldown <= 0 && other.mode !== 'ai') shouldHonk = true;
        } else if (other.mode === 'ai' && other.customRoute === v.customRoute && other.dir === v.dir) {
          if (other.speed < v.baseSpeed * 0.78 && gap < 13) {
            laneShift = pickPassSide(oSide);
            v.overtakeHold = 1.1;
            targetSpeed = Math.min(targetSpeed, Math.max(other.speed + 1.8, v.baseSpeed * 0.75));
          } else {
            targetSpeed = Math.min(targetSpeed, Math.max(0, other.speed * 0.92));
          }
        } else {
          if (other.speed < 2.2) {
            laneShift = pickPassSide(oSide);
            v.overtakeHold = 1.25;
            if (gap < 10) shouldHonk = true;
          }
          targetSpeed = Math.min(targetSpeed, Math.max(0, (gap - stopBuffer) * 0.85));
          if (gap < stopBuffer + 1.8) blockedByVehicle = true;
        }
      }

      // Forward look-ahead for commuter motorcycles/scooties so buses/trucks don't plow straight through them!
      if (this.commuterBikes.length > 0 && targetSpeed > 0) {
        for (let bIdx = 0; bIdx < this.commuterBikes.length; bIdx++) {
          const b = this.commuterBikes[bIdx];
          if (!b.visible) continue;
          const bx = b.colX ?? b.x;
          const bz = b.colZ ?? b.z;
          if (Math.abs((v.y || 0) - (b.y || 0)) > 2.5) continue;
          const bdx = bx - v.x;
          const bdz = bz - v.z;
          const bAhead = bdx * fwdXNow + bdz * fwdZNow;
          if (bAhead < 0 || bAhead > v.halfLength + 1.1 + lookAhead * 0.85) continue;
          const bSide = bdx * rightXNow + bdz * rightZNow;
          if (Math.abs(bSide) > v.halfWidth + 0.95) continue;
          const bGap = bAhead - (v.halfLength + 1.1);
          if (bGap <= 3.0) {
            targetSpeed = 0;
            blockedByVehicle = true;
            shouldHonk = true;
          } else {
            laneShift = pickPassSide(bSide);
            v.overtakeHold = 0.8;
            targetSpeed = Math.min(targetSpeed, Math.max(0, bGap * 0.9));
          }
        }
      }

      // Anti-deadlock timer: if nose-to-nose blocked > 3.6s, yield sideways & reverse briefly
      if (blockedByVehicle && v.speed < 0.8 && (v.busDwellTimer || 0) <= 0) {
        v.stuckTimer = (v.stuckTimer || 0) + dt;
        if (v.stuckTimer > 3.6) {
          v.deadlockReverseTimer = 1.05;
          v.stuckTimer = 0;
          v.laneOffset += v.dir > 0 ? -1.4 : 1.4;
        }
      } else {
        v.stuckTimer = Math.max(0, (v.stuckTimer || 0) - dt * 2);
      }

      // Detect & overtake parked personal car
      if (parkedPersonalPos && (playerOnFoot?.active || playerCar?.spec?.isTraffic)) {
        const pdx = parkedPersonalPos.x - v.x;
        const pdz = parkedPersonalPos.z - v.z;
        const pAhead = pdx * fwdXNow + pdz * fwdZNow;
        const pSide = pdx * rightXNow + pdz * rightZNow;
        if (pAhead > -3.0 && pAhead < lookAhead + 4 && Math.abs(pSide) < v.halfWidth + 2.2) {
          laneShift = pickPassSide(pSide);
          v.overtakeHold = 1.2;
          if (pAhead > 0 && pAhead < 14) {
            shouldHonk = true;
            targetSpeed = Math.min(targetSpeed, v.baseSpeed * 0.55);
          }
        }
      }

      // Forward obstacle detection for the player's active vehicle
      if (hasPlayerCar) {
        const pdx = playerCar.x - v.x;
        const pdz = playerCar.z - v.z;
        const pAhead = pdx * fwdXNow + pdz * fwdZNow;
        const pSide = pdx * rightXNow + pdz * rightZNow;
        const absSide = Math.abs(pSide);
        const stopGap = v.halfLength + pHL + 3.4;
        const detectDist = v.halfLength + pHL + lookAhead;
        if (pAhead > -2.5 && pAhead < detectDist && absSide < v.halfWidth + pHW + 1.4) {
          if ((playerCar.speed || 0) < v.baseSpeed * 0.85) {
            laneShift = pickPassSide(pSide);
            v.overtakeHold = 1.25;
            if (pAhead > 0 && pAhead < detectDist * 0.82) shouldHonk = true;
            if (pAhead > 0 && pAhead <= stopGap && absSide < v.halfWidth + pHW + 0.35) targetSpeed = 0;
            else if (pAhead > 0) targetSpeed = Math.min(targetSpeed, v.baseSpeed * 0.58);
          }
        }
      }

      if (shouldHonk && v.hornCooldown <= 0 && onHorn) {
        v.hornCooldown = 3.2;
        const dFocus = focus ? Math.hypot(v.x - focus.x, v.z - focus.z) : 99;
        onHorn(v.type, dFocus);
      }

      // Stop politely for player on foot
      if (playerOnFoot && playerOnFoot.active) {
        const dx = playerOnFoot.x - v.x;
        const dz = playerOnFoot.z - v.z;
        if (Math.hypot(dx, dz) < 12) {
          const pAhead = dx * fwdXNow + dz * fwdZNow;
          const pSide = Math.abs(dx * rightXNow + dz * rightZNow);
          if (pAhead > 0 && pSide < v.halfWidth + 1.8) targetSpeed = 0;
        }
      }

      // Horn nudge: honking near bikes/autos/bicycles nudges them politely left toward kerb!
      if (hornActive && playerCar) {
        const dist = Math.hypot(v.x - playerCar.x, v.z - playerCar.z);
        if (dist < (v.isTwoWheeler || v.type === 'auto' ? 24 : 30)) {
          v.yieldTimer = 1.9;
        }
      }

      if (Math.abs(laneShift) > 0.1) v.lastLaneShift = laneShift;
      if (Math.abs(laneShift) > 0.1 || v.overtakeHold > 0) {
        const activeShift = Math.abs(laneShift) > 0.1 ? laneShift : (v.lastLaneShift || 0);
        const targetOff = Math.max(-7.5, Math.min(7.5, v.baseLaneOffset + activeShift));
        v.laneOffset += (targetOff - v.laneOffset) * Math.min(1, dt * 3.0);
      } else if (v.yieldTimer > 0) {
        v.yieldTimer -= dt;
        const nudge = (v.isTwoWheeler || v.type === 'auto') ? -1.85 : -1.25;
        const targetOff = Math.max(-7.6, Math.min(7.6, v.baseLaneOffset + (v.dir > 0 ? nudge : -nudge)));
        v.laneOffset += (targetOff - v.laneOffset) * Math.min(1, dt * 2.8);
        targetSpeed *= 0.88;
      } else {
        v.laneOffset += (v.baseLaneOffset - v.laneOffset) * Math.min(1, dt * 1.85);
      }

      if (v.wobbleTimer > 0) targetSpeed *= 0.35;

      if (v.deadlockReverseTimer > 0) {
        v.deadlockReverseTimer -= dt;
        v.speed = -2.2;
      } else {
        const accelRate = targetSpeed < v.speed ? 7.2 : 2.8;
        v.speed += (targetSpeed - v.speed) * Math.min(1, dt * accelRate);
      }
      v.s = (v.s + v.dir * v.speed * dt + vL) % vL;

      const sample = this.sampleLoop(v.s, vRoute);
      // Apply persistent damped separation offset so collisions NEVER snap back next frame!
      v.sepX = (v.sepX || 0) * Math.exp(-2.4 * dt);
      v.sepZ = (v.sepZ || 0) * Math.exp(-2.4 * dt);
      v.x = sample.x + sample.rx * v.laneOffset + v.sepX;
      v.z = sample.z + sample.rz * v.laneOffset + v.sepZ;
      const fwdX = sample.tx * v.dir;
      const fwdZ = sample.tz * v.dir;
      v.fwdX = fwdX;
      v.fwdZ = fwdZ;
      v.prevYaw = v.yaw || Math.atan2(fwdX, fwdZ);
      v.yaw = Math.atan2(fwdX, fwdZ);

      if (v.brakeMat) {
        const isBrakingNow = targetSpeed < v.speed - 0.8 || v.speed < 0.6;
        v.brakeMat.emissiveIntensity = isBrakingNow ? 3.0 : (0.38 + nightFactor * 1.5);
      }
    }

    // Helper: persistently push an AI vehicle so next frame does NOT snap back into overlap!
    const pushAiPersist = (veh, dx, dz) => {
      if (veh.mode !== 'ai') return;
      veh.x += dx;
      veh.z += dz;
      const vL = veh.customRoute ? veh.customRoute.totalLength : L;
      const along = (dx * (veh.fwdX || Math.sin(veh.yaw)) + dz * (veh.fwdZ || Math.cos(veh.yaw))) * veh.dir;
      veh.s = (veh.s + along * 0.72 + vL) % vL;
      // Only store the lateral/residual displacement in sepX/sepZ (clamped safely)
      const perpX = dx - (veh.fwdX || 0) * (along * veh.dir * 0.72);
      const perpZ = dz - (veh.fwdZ || 0) * (along * veh.dir * 0.72);
      veh.sepX = Math.max(-5.5, Math.min(5.5, (veh.sepX || 0) + perpX));
      veh.sepZ = Math.max(-5.5, Math.min(5.5, (veh.sepZ || 0) + perpZ));
      veh._collidedThisFrame = true;
    };

    // --- PASS 2: 2-Iteration Solid Rotated 2D OBB Separation (AI-vs-AI, AI-vs-Parked, AI-vs-CommuterBikes) ---
    for (let iter = 0; iter < 2; iter++) {
      for (let i = 0; i < this.vehicles.length; i++) {
        const v = this.vehicles[i];
        if (v.mode === 'player' || (v.activeByDensity === false && v.mode === 'ai')) continue;

        for (let j = i + 1; j < this.vehicles.length; j++) {
          const o = this.vehicles[j];
          if (o.mode === 'player' || (o.activeByDensity === false && o.mode === 'ai')) continue;
          if (v.mode === 'parked' && o.mode === 'parked') continue;
          if (Math.abs((v.y || 0) - (o.y || 0)) > 3.0) continue;

          const hit = resolveObb2D(v.x, v.z, v.yaw, v.halfWidth + 0.08, v.halfLength + 0.08, o.x, o.z, o.yaw, o.halfWidth + 0.08, o.halfLength + 0.08);
          if (!hit) continue;

          let shareV = 0.5;
          let shareO = 0.5;
          if (v.mode === 'parked') { shareV = 0; shareO = 1; }
          else if (o.mode === 'parked') { shareV = 1; shareO = 0; }
          else {
            const mv = v.mass || 1.5;
            const mo = o.mass || 1.5;
            shareV = mo / (mv + mo);
            shareO = mv / (mv + mo);
          }
          const push = hit.overlap * 1.04;
          if (shareV > 0) pushAiPersist(v, hit.nx * push * shareV, hit.nz * push * shareV);
          if (shareO > 0) pushAiPersist(o, -hit.nx * push * shareO, -hit.nz * push * shareO);

          if (iter === 0) {
            const vInto = ((v.fwdX || 0) * v.speed * -hit.nx) + ((v.fwdZ || 0) * v.speed * -hit.nz);
            const oInto = ((o.fwdX || 0) * o.speed * hit.nx) + ((o.fwdZ || 0) * o.speed * hit.nz);
            if (v.mode === 'ai' && vInto > 0) v.speed = Math.max(0, Math.min(v.speed, o.speed * 0.65));
            if (o.mode === 'ai' && oInto > 0) o.speed = Math.max(0, Math.min(o.speed, v.speed * 0.65));
          }
        }

        // Solid AI-vs-CommuterBike separation (moving or parked!)
        if (v.mode === 'ai' && this.commuterBikes.length > 0 && iter === 0) {
          for (let bIdx = 0; bIdx < this.commuterBikes.length; bIdx++) {
            const b = this.commuterBikes[bIdx];
            if (!b.visible) continue;
            const bx = b.colX ?? b.x;
            const bz = b.colZ ?? b.z;
            if (Math.abs((v.y || 0) - (b.y || 0)) > 2.5) continue;
            const hit = resolveObb2D(v.x, v.z, v.yaw, v.halfWidth + 0.06, v.halfLength + 0.06, bx, bz, b.yaw || 0, 0.48, 1.08);
            if (hit) {
              pushAiPersist(v, hit.nx * hit.overlap * 0.4, hit.nz * hit.overlap * 0.4);
              v.speed *= 0.45;
              b.x -= hit.nx * hit.overlap * 0.65;
              b.z -= hit.nz * hit.overlap * 0.65;
              b.colX = b.x;
              b.colZ = b.z;
              b.wobbleTimer = 1.0;
            }
          }
        }
      }
    }

    // --- PASS 3: Swept Player-vs-ALL AI & Parked Traffic (prevents high-speed NOS tunneling!) ---
    if (hasPlayerCar) {
      const startX = prevCarX !== null ? prevCarX : playerCar.x;
      const startZ = prevCarZ !== null ? prevCarZ : playerCar.z;
      const endX = playerCar.x;
      const endZ = playerCar.z;
      const travel = Math.hypot(endX - startX, endZ - startZ);
      const subSteps = Math.max(1, Math.min(4, Math.ceil(travel / 1.15)));

      let curX = startX;
      let curZ = startZ;
      for (let st = 1; st <= subSteps; st++) {
        const f = st / subSteps;
        const stepX = startX + (endX - startX) * f - (startX + (endX - startX) * ((st - 1) / subSteps));
        const stepZ = startZ + (endZ - startZ) * f - (startZ + (endZ - startZ) * ((st - 1) / subSteps));
        curX += stepX;
        curZ += stepZ;

        for (let i = 0; i < this.vehicles.length; i++) {
          const v = this.vehicles[i];
          if (v.mode === 'player' || (v.activeByDensity === false && v.mode === 'ai')) continue;
          if (Math.abs((playerCar.y || 0) - (v.y || 0)) > 3.0) continue;

          const hit = resolveObb2D(curX, curZ, playerCar.yaw, pHW, pHL, v.x, v.z, v.yaw, v.halfWidth + 0.05, v.halfLength + 0.05);
          if (!hit) continue;

          const mv = v.mode === 'parked' ? 999 : (v.mass || 1.5);
          const pShare = v.mode === 'parked' ? 1.0 : Math.max(0.28, Math.min(0.92, mv / (pMass + mv)));
          const vShare = 1.0 - pShare;
          const push = hit.overlap * 1.05;

          curX += hit.nx * push * pShare;
          curZ += hit.nz * push * pShare;
          if (vShare > 0) pushAiPersist(v, -hit.nx * push * vShare, -hit.nz * push * vShare);

          const vFwdX = v.fwdX ?? Math.sin(v.yaw);
          const vFwdZ = v.fwdZ ?? Math.cos(v.yaw);
          const relVx = playerCar.vx - (v.mode === 'parked' ? 0 : vFwdX * v.speed);
          const relVz = playerCar.vz - (v.mode === 'parked' ? 0 : vFwdZ * v.speed);
          const impact = relVx * hit.nx + relVz * hit.nz;
          if (impact < 0) {
            const bounce = v.isTwoWheeler ? 0.65 : (v.mode === 'parked' ? 1.15 : 1.18 + pShare * 0.14);
            playerCar.vx += hit.nx * (-impact * bounce);
            playerCar.vz += hit.nz * (-impact * bounce);
            if (v.mode === 'ai') {
              if (v.isTwoWheeler) {
                v.wobbleTimer = 1.4;
                v.speed *= 0.25;
              } else {
                v.speed *= Math.max(0.2, 0.72 - vShare * 0.65);
              }
            }
            if (v.bumpCooldown <= 0 && onCollision) {
              v.bumpCooldown = 0.28;
              const pFwdX = Math.sin(playerCar.yaw);
              const pFwdZ = Math.cos(playerCar.yaw);
              const pRightX = -pFwdZ;
              const pRightZ = pFwdX;
              const hx = v.x - curX;
              const hz = v.z - curZ;
              const fDot = hx * pFwdX + hz * pFwdZ;
              const rDot = hx * pRightX + hz * pRightZ;
              let side = 'front';
              if (Math.abs(fDot) >= Math.abs(rDot)) side = fDot >= 0 ? 'front' : 'rear';
              else side = rDot >= 0 ? 'right' : 'left';
              onCollision({
                strength: Math.min(1, Math.abs(impact) / (v.isTwoWheeler ? 22 : 16)),
                impactSpeed: Math.abs(impact),
                side,
                hitX: (curX + v.x) * 0.5,
                hitY: playerCar.y + 0.55,
                hitZ: (curZ + v.z) * 0.5,
              });
            }
          }
        }
      }
      playerCar.x = curX;
      playerCar.z = curZ;

      // Solid Player vs. Parked/Moving Commuter Bikes (from livingHumans.js!)
      if (this.commuterBikes.length > 0) {
        for (let i = 0; i < this.commuterBikes.length; i++) {
          const b = this.commuterBikes[i];
          if (!b.visible) continue;
          const bx = b.colX ?? b.x;
          const bz = b.colZ ?? b.z;
          const hit = resolveObb2D(playerCar.x, playerCar.z, playerCar.yaw, pHW, pHL, bx, bz, b.yaw || 0, 0.45, 1.05);
          if (hit) {
            playerCar.x += hit.nx * hit.overlap * 0.88;
            playerCar.z += hit.nz * hit.overlap * 0.88;
            b.x -= hit.nx * hit.overlap * 0.25;
            b.z -= hit.nz * hit.overlap * 0.25;
            b.colX = b.x;
            b.colZ = b.z;
            const impact = playerCar.vx * hit.nx + playerCar.vz * hit.nz;
            if (impact < 0) {
              playerCar.vx += hit.nx * (-impact * 0.85);
              playerCar.vz += hit.nz * (-impact * 0.85);
              b.wobbleTimer = 1.1;
              if (b.bumpCooldown <= 0 && onCollision) {
                b.bumpCooldown = 0.35;
                onCollision({
                  strength: Math.min(0.6, Math.abs(impact) / 24),
                  impactSpeed: Math.abs(impact),
                  side: 'front',
                  hitX: bx,
                  hitY: (b.y || 0) + 0.5,
                  hitZ: bz,
                });
              }
            }
          }
          if ((b.bumpCooldown || 0) > 0) b.bumpCooldown -= dt;
          if ((b.wobbleTimer || 0) > 0) b.wobbleTimer -= dt;
        }
      }
    }

    // --- PASS 4: Sync ALL visible vehicle meshes strictly AFTER separation so zero overlap ever renders! ---
    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      if (v.mode === 'player') continue;
      if (v.activeByDensity === false && v.mode === 'ai') {
        v.mesh.visible = false;
        continue;
      }
      const distToFocus = focus ? Math.hypot(v.x - focus.x, v.z - focus.z) : 0;
      const visible = distToFocus < (v.mode === 'parked' ? 320 : 290);
      v.mesh.visible = visible;
      if (!visible || v.mode === 'parked') continue;

      const fwdX = v.fwdX ?? Math.sin(v.yaw);
      const fwdZ = v.fwdZ ?? Math.cos(v.yaw);
      const closeDetail = distToFocus < 58;
      if (closeDetail && v.spinWheels) {
        for (let k = 0; k < v.spinWheels.length; k++) {
          const sw = v.spinWheels[k];
          sw.mesh.rotation.x += (v.speed / sw.r) * dt;
        }
      }
      const span = v.isTwoWheeler ? Math.max(0.65, v.halfLength * 0.72) : 1.5;
      const hC = sampleHeight(v.x, v.z, false);
      const hF = sampleHeight(v.x + fwdX * span, v.z + fwdZ * span, false);
      const hB = sampleHeight(v.x - fwdX * span, v.z - fwdZ * span, false);
      v.y = v.isTwoWheeler ? (hF + hB) * 0.5 : hC;
      v.pitch = -Math.atan2(hF - hB, span * 2);

      let roll = 0;
      if (v.isTwoWheeler && closeDetail) {
        let dyaw = v.yaw - (v.prevYaw || v.yaw);
        if (dyaw > Math.PI) dyaw -= Math.PI * 2;
        if (dyaw < -Math.PI) dyaw += Math.PI * 2;
        const targetLean = Math.max(-0.34, Math.min(0.34, -(dyaw / Math.max(0.016, dt)) * 0.22));
        v.leanAngle = (v.leanAngle || 0) + (targetLean - (v.leanAngle || 0)) * Math.min(1, dt * 6);
        const wob = v.wobbleTimer > 0 ? Math.sin(v.wobbleTimer * 28) * 0.24 * Math.min(1, v.wobbleTimer) : 0;
        roll = v.leanAngle + wob;
      }

      v.mesh.position.set(v.x, v.y, v.z);
      v.mesh.rotation.order = 'YXZ';
      v.mesh.rotation.set(v.pitch, v.yaw, 0);
      if (v.leanGroup) v.leanGroup.rotation.z = roll;
    }

    // Refresh aqua wireframe debug boxes if toggled ON
    if (this.debugEnabled) {
      this.updateDebugWireframes(true, this.scene);
    }
  }
}

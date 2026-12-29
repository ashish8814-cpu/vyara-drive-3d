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
  tire.castShadow = true;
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

  return { mesh: g, spinWheels, radius: 1.45, length: 2.65, height: 1.85 };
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

export class TrafficManager {
  constructor(scene, highwayLoopPoints) {
    this.scene = scene;
    this.loop = highwayLoopPoints;
    this.vehicles = [];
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
    // Connected Vyara City Roundabout (Chowk) + Station + ROB Flyover loop (cars & autos only!)
    const cityRoute = this.buildCustomRoute([
      { x: 42, z: 92 },   // Signal #2
      { x: 42, z: 59 },   // Enter Central Chowk Roundabout
      { x: 52, z: 48 },   // Circle island!
      { x: 92, z: 48 },   // Signal #3 (Station Square)
      { x: 92, z: 104 },
      { x: 64, z: 118 },  // ROB Flyover West ramp
      { x: 111.4, z: 118 }, // ROB Flyover apex over Railway!
      { x: 158, z: 118 }, // East ramp
      { x: 154, z: 104 }, // Return via ground Service Road!
      { x: 92, z: 104 },
      { x: 92, z: 92 },
      { x: 42, z: 92 },
    ]);
    // Village–City River Bridge (Nadi Pul Gam) paved loop (auto-rickshaw only — never heavy trucks/buses!)
    const gamRoute = this.buildCustomRoute([
      { x: 168, z: 140 },
      { x: 198, z: 168 }, // Crosses Nadi Pul (Gam–City River Bridge!)
      { x: 236, z: 194 }, // Central village square
      { x: 244, z: 184 },
      { x: 254, z: 194 },
      { x: 250, z: 208 },
      { x: 236, z: 208 },
      { x: 218, z: 186 },
      { x: 198, z: 168 },
    ]);

    // Village–City–GIDC Commuter Bus Loop (connects Peaceful Gam -> Nadi Pul -> NH-53 East -> GIDC Main Gate Bus Stop!)
    const gidcBusRoute = this.buildCustomRoute([
      { x: 224, z: 186 },   // Peaceful Gam Bus Stop
      { x: 198, z: 168 },   // Nadi Pul (Gam–City River Bridge!)
      { x: 175.1, z: 140 }, // NH-53 SE entry
      { x: 175.1, z: 58 },  // NH-53 Highway Stop
      { x: 180, z: 12 },    // GIDC Approach Road turnoff (40m south of Toll Plaza!)
      { x: 206, z: -10 },
      { x: 224, z: -34 },   // GIDC Main Gate Bus Stop (under GIDC Approach Metro Pul!)
      { x: 248, z: -48 },   // Brief loop inside GIDC gate apron
      { x: 224, z: -34 },
      { x: 206, z: -10 },
      { x: 180, z: 12 },
      { x: 175.1, z: 86 },
      { x: 175.1, z: 140 },
      { x: 198, z: 168 },
    ]);

    // Capped at 16 active Indian AI vehicles (12 NH-53 + 2 City/ROB/Chowk + 1 Gam/Nadi Pul + 1 GIDC Commuter Bus = 3 active AI buses!)
    const roster = [
      // Counter-clockwise lane (same direction as player spawn!)
      { type: 'auto', dir: 1, frac: 0.08, speed: 10.5, plate: 'GJ 26 AU 4821' },
      { type: 'car', dir: 1, frac: 0.22, speed: 16.5, color: 0xf4f4f5, plate: 'GJ 26 CD 1209' },
      { type: 'truck', dir: 1, frac: 0.38, speed: 12.2, side: '#1e40af', rear: '#9a1c1c', plate: 'GJ 03 TR 8812' },
      { type: 'bus', dir: 1, frac: 0.56, speed: 13.8, brand: 'GSRTC EXPRESS', route: 'VYARA • SURAT', color: '#c2410c', stripe: '#fef3c7', plate: 'GJ 18 Z 9901', isCommuterBus: true },
      { type: 'taxi', dir: 1, frac: 0.74, speed: 15.8, color: 0xf8fafc, plate: 'MH 01 TX 3304' },
      { type: 'auto', dir: 1, frac: 0.90, speed: 10.8, plate: 'GJ 05 AU 6120' },
      // Clockwise oncoming lane
      { type: 'truck', dir: -1, frac: 0.04, speed: 11.8, side: '#0f766e', rear: '#7c2d12', plate: 'RJ 14 GC 4520' },
      { type: 'auto', dir: -1, frac: 0.21, speed: 10.2, plate: 'GJ 06 AU 2099' },
      { type: 'bus', dir: -1, frac: 0.39, speed: 13.5, brand: 'GSRTC VOLVO', route: 'SONGADH • BARDOLI', color: '#991b1b', stripe: '#e2e8f0', plate: 'GJ 18 BT 4402', isCommuterBus: true },
      { type: 'car', dir: -1, frac: 0.57, speed: 17.0, color: 0x2563eb, plate: 'GJ 26 AQ 8190' },
      { type: 'truck', dir: -1, frac: 0.74, speed: 12.0, side: '#7c2d12', rear: '#1e3a8a', plate: 'GJ 01 TR 5540' },
      { type: 'taxi', dir: -1, frac: 0.89, speed: 15.4, color: 0xfef9c3, plate: 'GJ 01 TX 1122' },
      // City Grid + Chowk Roundabout + ROB Flyover + Village–City River Bridge (Nadi Pul)!
      { type: 'auto', dir: 1, frac: 0.15, speed: 8.6, plate: 'GJ 26 CT 1104', customRoute: cityRoute, laneOff: 0 },
      { type: 'car', dir: 1, frac: 0.58, speed: 10.2, color: 0xfbbf24, plate: 'GJ 26 CT 7721', customRoute: cityRoute, laneOff: 0 },
      { type: 'auto', dir: 1, frac: 0.25, speed: 7.4, plate: 'GJ 26 GM 0412', customRoute: gamRoute, laneOff: 0 },
      // Dedicated GIDC Commuter Bus (Gam -> Nadi Pul -> NH-53 -> GIDC Main Gate!)
      { type: 'bus', dir: 1, frac: 0.34, speed: 11.2, brand: 'GIDC SHUTTLE', route: 'GAM • VYARA • GIDC', color: '#0369a1', stripe: '#facc15', plate: 'GJ 26 G 2026', customRoute: gidcBusRoute, laneOff: 0, isCommuterBus: true },
    ];

    const displayNames = {
      auto: 'Auto-Rickshaw',
      truck: 'Indian Truck',
      bus: 'ST Bus',
      taxi: 'Highway Taxi',
      car: 'City Car',
    };

    roster.forEach((spec) => {
      let built;
      if (spec.type === 'auto') built = makeAutoRickshawMesh(this.headMat, this.tailMat, spec.plate);
      else if (spec.type === 'truck') built = makeIndianTruckMesh(this.headMat, this.tailMat, spec.side, spec.rear, spec.plate);
      else if (spec.type === 'bus') built = makeBusMesh(this.headMat, this.tailMat, spec.brand, spec.route, spec.color, spec.stripe, spec.plate);
      else if (spec.type === 'taxi') built = makeCityCarMesh(this.headMat, this.tailMat, spec.color, spec.plate, true);
      else built = makeCityCarMesh(this.headMat, this.tailMat, spec.color, spec.plate, false);

      const routeLen = spec.customRoute ? spec.customRoute.totalLength : this.totalLength;
      const laneOff = spec.laneOff !== undefined ? spec.laneOff : (spec.dir > 0 ? -4.9 : 4.9);

      this.scene.add(built.mesh);
      this.vehicles.push({
        ...built,
        type: spec.type,
        plate: spec.plate,
        isCommuterBus: !!spec.isCommuterBus,
        doorOpenAmt: 0,
        busDwellTimer: 0,
        busStopCooldown: 0,
        displayName: displayNames[spec.type] || 'Vehicle',
        spec: TRAFFIC_VEHICLE_SPECS[spec.type] || TRAFFIC_VEHICLE_SPECS.car,
        mode: 'ai', // 'ai' | 'parked' | 'player'
        dir: spec.dir,
        customRoute: spec.customRoute || null,
        s: spec.frac * routeLen,
        baseSpeed: spec.speed,
        speed: spec.speed,
        baseLaneOffset: laneOff,
        laneOffset: laneOff,
        yieldTimer: 0,
        x: 0,
        y: 0,
        z: 0,
        yaw: 0,
        pitch: 0,
        bumpCooldown: 0,
      });
    });
  }

  findNearestVehicle(px, pz, maxDist = 5.4) {
    let best = null;
    let bestClearDist = maxDist;
    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      if (v.mode === 'player' || !v.mesh.visible) continue;
      const centerDist = Math.hypot(px - v.x, pz - v.z);
      // Account for body footprint so walking right beside an 8.4m ST Bus or 7.2m Truck side door always triggers cleanly!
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
    v.speed = 0;
    v.mesh.visible = true;
    return {
      x: v.x,
      y: v.y,
      z: v.z,
      yaw: v.yaw,
      pitch: v.pitch || 0,
      speed: prevSpeed * 0.25, // Smooth handoff stop-and-transfer!
      spec: v.spec,
      displayName: v.displayName,
    };
  }

  acquireMissionVehicle(type, x, z, yaw) {
    // Reuse an existing AI or parked vehicle of the requested type (keeps roster capped at 12 for 60 FPS!)
    let v = this.vehicles.find((item) => item.type === type && item.mode !== 'player');
    if (!v) v = this.vehicles.find((item) => item.type === type);
    if (!v) return null;
    const gh = sampleHeight(x, z, false);
    v.mode = 'player';
    v.speed = 0;
    v.x = x;
    v.y = gh;
    v.z = z;
    v.yaw = yaw;
    v.pitch = 0;
    v.mesh.visible = true;
    v.mesh.position.set(x, gh, z);
    v.mesh.rotation.order = 'YXZ';
    v.mesh.rotation.set(0, yaw, 0);
    return {
      vehicle: v,
      handoff: {
        x,
        y: gh,
        z,
        yaw,
        pitch: 0,
        speed: 0,
        spec: v.spec,
        displayName: v.displayName,
      },
    };
  }

  parkVehicle(v, physics) {
    if (!v) return;
    v.mode = 'parked';
    v.speed = 0;
    v.x = physics.x;
    v.y = physics.y;
    v.z = physics.z;
    v.yaw = physics.yaw;
    v.pitch = physics.bodyPitch || 0;
    v.mesh.visible = true;
    v.mesh.position.set(v.x, v.y, v.z);
    v.mesh.rotation.order = 'YXZ';
    v.mesh.rotation.set(v.pitch, v.yaw, physics.bodyRoll || 0);
  }

  syncPlayerDrivenVehicle(v, physics, dt) {
    if (!v || v.mode !== 'player') return;
    v.x = physics.x;
    v.y = physics.y;
    v.z = physics.z;
    v.yaw = physics.yaw;
    v.pitch = physics.bodyPitch || 0;
    v.speed = physics.forwardSpeed || 0;
    v.mesh.visible = true;
    v.mesh.position.set(v.x, v.y, v.z);
    v.mesh.rotation.order = 'YXZ';
    v.mesh.rotation.set(v.pitch, v.yaw, physics.bodyRoll || 0);

    if (v.spinWheels) {
      for (let k = 0; k < v.spinWheels.length; k++) {
        const sw = v.spinWheels[k];
        sw.mesh.rotation.x += (v.speed / sw.r) * dt;
      }
    }
  }

  update(dt, nightFactor, playerCar, playerOnFoot, hornActive, onCollision, parkedPersonalPos = null, onHorn = null, railwaySystem = null, npcPhysics = null) {
    this.headMat.emissiveIntensity = 0.4 + nightFactor * 2.5;
    this.tailMat.emissiveIntensity = 0.4 + nightFactor * 1.9;

    const focus = (playerOnFoot && playerOnFoot.active) ? playerOnFoot : playerCar;
    const L = this.totalLength;
    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      v.bumpCooldown = Math.max(0, v.bumpCooldown - dt);

      // Skip AI & self-collision for the vehicle currently driven by the player!
      if (v.mode === 'player') {
        continue;
      }

      // Parked hijacked vehicle stays right where the player left it!
      if (v.mode === 'parked') {
        const distToFocus = focus ? Math.hypot(v.x - focus.x, v.z - focus.z) : 0;
        v.mesh.visible = distToFocus < 320;
        if (playerCar && (!playerOnFoot || !playerOnFoot.active)) {
          const dx = playerCar.x - v.x;
          const dz = playerCar.z - v.z;
          const minDist = v.radius + Math.max(1.3, (playerCar.d?.width || 2.0) * 0.65);
          const dist = Math.hypot(dx, dz);
          if (dist < minDist && dist > 0.001) {
            const nx = dx / dist;
            const nz = dz / dist;
            const overlap = minDist - dist;
            playerCar.x += nx * overlap * 0.9;
            playerCar.z += nz * overlap * 0.9;
            const impact = playerCar.vx * nx + playerCar.vz * nz;
            if (impact < 0) {
              playerCar.vx += nx * (-impact * 1.25);
              playerCar.vz += nz * (-impact * 1.25);
              if (v.bumpCooldown <= 0 && onCollision) {
                v.bumpCooldown = 0.3;
                onCollision({
                  strength: Math.min(1, Math.abs(impact) / 16),
                  impactSpeed: Math.abs(impact),
                  side: 'front',
                  hitX: (playerCar.x + v.x) * 0.5,
                  hitY: playerCar.y + 0.65,
                  hitZ: (playerCar.z + v.z) * 0.5,
                });
              }
            }
          }
        }
        continue;
      }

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
      const lookAhead = (v.type === 'truck' || v.type === 'bus') ? 23.0 : 18.5;

      // Stop AI traffic smoothly behind closed railway level crossing (phatak) gates!
      if (railwaySystem?.isBlockedByPhatak?.(v.x, v.z, fwdXNow, fwdZNow)) {
        targetSpeed = 0;
      }

      // AI Traffic yields politely to pedestrians crossing/standing in lane (~2.5m gap + gentle honk!)
      if (npcPhysics && targetSpeed > 0) {
        const halfW = (v.type === 'truck' || v.type === 'bus') ? 1.4 : 1.05;
        const humDist = npcPhysics.getBlockingHumanAhead(v.x, v.z, v.y, fwdXNow, fwdZNow, halfW, 14.0);
        if (humDist !== null) {
          if (humDist <= 5.5) {
            targetSpeed = 0;
            if (humDist <= 4.8 && v.hornCooldown <= 0) shouldHonk = true;
          } else {
            targetSpeed = Math.min(targetSpeed, (humDist - 3.5) * 1.15);
          }
        }
      }

      // Live Commuter Bus 6-second Bus Stop dwell & animated front boarding door ("Bus Ma Utre")!
      if (v.type === 'bus' && v.isCommuterBus) {
        v.busStopCooldown = Math.max(0, (v.busStopCooldown || 0) - dt);
        if ((v.busDwellTimer || 0) > 0) {
          v.busDwellTimer -= dt;
          targetSpeed = 0;
          v.speed = 0;
          if (v.busDwellTimer <= 0) {
            v.busStopCooldown = 14.0;
          }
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
        if (v.busDoor) {
          v.busDoor.position.z = 2.85 - v.doorOpenAmt;
        }
      }

      // Slow politely near Central Chowk Roundabout & sharp corners!
      if (Math.hypot(v.x - 42, v.z - 48) < 22) {
        targetSpeed = Math.min(targetSpeed, 8.2);
      }

      // Stop politely for cycling red traffic signals on city cross-streets!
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

      // Helper: pick clear overtaking side (+1 or -1 in road rx frame) away from obstacle
      const pickPassSide = (obsSide) => {
        // Default: shift toward road shoulder/outside if obstacle is near median, else center lane
        const towardCenter = v.dir > 0 ? 4.9 : -4.9;
        const towardShoulder = v.dir > 0 ? -3.1 : 3.1;
        return obsSide * (v.dir > 0 ? 1 : -1) > 0.35 ? towardShoulder : towardCenter;
      };

      for (let j = 0; j < this.vehicles.length; j++) {
        if (i === j) continue;
        const other = this.vehicles[j];
        const odx = other.x - v.x;
        const odz = other.z - v.z;
        const oAhead = odx * fwdXNow + odz * fwdZNow;
        const oSide = odx * rightXNow + odz * rightZNow;

        if (other.mode === 'ai') {
          if (other.dir !== v.dir || other.customRoute !== v.customRoute) continue;
          let ahead = (other.s - v.s) * v.dir;
          ahead = ((ahead % vL) + vL) % vL;
          const minGap = (v.length + other.length) * 0.5 + 11;
          if (ahead > 0 && ahead < minGap && Math.abs(other.laneOffset - v.laneOffset) < 2.9) {
            if (other.speed < v.baseSpeed * 0.72 && ahead < lookAhead) {
              // Smart overtaking of slower/stopped AI vehicle!
              laneShift = pickPassSide(oSide);
              v.overtakeHold = 1.0;
              targetSpeed = Math.min(targetSpeed, Math.max(other.speed + 2.5, v.baseSpeed * 0.78));
            } else {
              targetSpeed = Math.min(targetSpeed, other.speed * 0.85);
            }
          }
        } else {
          // Smartly slow, honk & overtake parked or player-driven hijacked vehicles!
          const passDist = (v.length + other.length) * 0.5 + lookAhead;
          if (oAhead > -3.5 && oAhead < passDist && Math.abs(oSide) < 3.85) {
            laneShift = pickPassSide(oSide);
            v.overtakeHold = 1.25;
            if (oAhead > 0 && oAhead < (v.length + other.length) * 0.5 + 14) {
              shouldHonk = true;
              targetSpeed = Math.min(targetSpeed, v.baseSpeed * (oAhead < 9 ? 0.45 : 0.68));
            }
          }
        }
      }

      // Detect & overtake the player's parked personal car if left on the road!
      if (parkedPersonalPos && (playerOnFoot?.active || playerCar?.spec?.isTraffic)) {
        const pdx = parkedPersonalPos.x - v.x;
        const pdz = parkedPersonalPos.z - v.z;
        const pAhead = pdx * fwdXNow + pdz * fwdZNow;
        const pSide = pdx * rightXNow + pdz * rightZNow;
        if (pAhead > -3.5 && pAhead < lookAhead + 5 && Math.abs(pSide) < 3.75) {
          laneShift = pickPassSide(pSide);
          v.overtakeHold = 1.25;
          if (pAhead > 0 && pAhead < 18) {
            shouldHonk = true;
            targetSpeed = Math.min(targetSpeed, v.baseSpeed * 0.62);
          }
        }
      }

      // Forward obstacle detection for the player's active vehicle: slow, HONK & swerve smoothly to pass!
      if (playerCar && (!playerOnFoot || !playerOnFoot.active)) {
        const pdx = playerCar.x - v.x;
        const pdz = playerCar.z - v.z;
        const pAhead = pdx * fwdXNow + pdz * fwdZNow;
        const pSide = pdx * rightXNow + pdz * rightZNow;
        const absSide = Math.abs(pSide);
        const stopGap = v.length * 0.5 + 4.8;
        const detectDist = v.length * 0.5 + lookAhead;
        if (pAhead > -3.5 && pAhead < detectDist && absSide < 3.65) {
          // If player is stopped or moving much slower, slow down, HONK & overtake ("Side Kasi Ne Nikalvu")!
          const playerSlow = (playerCar.speed || 0) < v.baseSpeed * 0.85;
          if (playerSlow) {
            laneShift = pickPassSide(pSide);
            v.overtakeHold = 1.3;
            if (pAhead > 0 && pAhead < detectDist * 0.85) shouldHonk = true;
            if (pAhead > 0 && pAhead <= stopGap && absSide < 2.2) {
              targetSpeed = 0; // Safety stop if player completely blocks swerve path
            } else if (pAhead > 0) {
              targetSpeed = Math.min(targetSpeed, v.baseSpeed * 0.62);
            }
          }
        }
      }

      // Honk realistic horn once per encounter when overtaking a blocking vehicle!
      if (shouldHonk && v.hornCooldown <= 0 && onHorn) {
        v.hornCooldown = 3.2;
        const dFocus = focus ? Math.hypot(v.x - focus.x, v.z - focus.z) : 99;
        onHorn(v.type, dFocus);
      }

      // Stop politely if the player is walking on foot in front of an AI vehicle
      if (playerOnFoot && playerOnFoot.active) {
        const dx = playerOnFoot.x - v.x;
        const dz = playerOnFoot.z - v.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 13) {
          const pAhead = dx * fwdXNow + dz * fwdZNow;
          const pSide = Math.abs(dx * rightXNow + dz * rightZNow);
          if (pAhead > 0 && pSide < 3.4) targetSpeed = 0;
        }
      }

      if (hornActive && playerCar) {
        const dist = Math.hypot(v.x - playerCar.x, v.z - playerCar.z);
        if (dist < 32) v.yieldTimer = 1.6;
      }

      if (Math.abs(laneShift) > 0.1) {
        v.lastLaneShift = laneShift;
      }
      if (Math.abs(laneShift) > 0.1 || v.overtakeHold > 0) {
        const activeShift = Math.abs(laneShift) > 0.1 ? laneShift : (v.lastLaneShift || 0);
        const targetOff = Math.max(-7.5, Math.min(7.5, v.baseLaneOffset + activeShift));
        v.laneOffset += (targetOff - v.laneOffset) * Math.min(1, dt * 3.1);
      } else if (v.yieldTimer > 0) {
        v.yieldTimer -= dt;
        const targetOff = v.baseLaneOffset + (v.dir > 0 ? -1.4 : 1.4);
        v.laneOffset += (targetOff - v.laneOffset) * Math.min(1, dt * 2.4);
        targetSpeed *= 0.86;
      } else {
        // Safely past obstacle -> merge smoothly back into original lane!
        v.laneOffset += (v.baseLaneOffset - v.laneOffset) * Math.min(1, dt * 1.85);
      }

      const accelRate = targetSpeed < v.speed ? 6.0 : 2.8;
      v.speed += (targetSpeed - v.speed) * Math.min(1, dt * accelRate);
      v.s = (v.s + v.dir * v.speed * dt + vL) % vL;

      const sample = this.sampleLoop(v.s, vRoute);
      v.x = sample.x + sample.rx * v.laneOffset;
      v.z = sample.z + sample.rz * v.laneOffset;

      // Solid AI-to-AI lateral anti-clipping check (keeps overtaking trucks/buses/autos solid!)
      for (let j = 0; j < i; j++) {
        const other = this.vehicles[j];
        if (other.mode !== 'ai') continue;
        const dx = v.x - other.x;
        const dz = v.z - other.z;
        const minSep = (v.radius + other.radius) * 0.72;
        const dist = Math.hypot(dx, dz);
        if (dist < minSep && dist > 0.01) {
          const push = (minSep - dist) * 0.5;
          const nx = dx / dist;
          const nz = dz / dist;
          v.x += nx * push;
          v.z += nz * push;
          other.x -= nx * push;
          other.z -= nz * push;
          v.speed *= 0.92;
        }
      }

      const fwdX = sample.tx * v.dir;
      const fwdZ = sample.tz * v.dir;
      v.yaw = Math.atan2(fwdX, fwdZ);

      // Lightweight distance visibility culling keeps mobile GPU at silky 60 FPS
      const distToFocus = focus ? Math.hypot(v.x - focus.x, v.z - focus.z) : 0;
      const visible = distToFocus < 290;
      v.mesh.visible = visible;

      if (visible) {
        // Roll all wheels proportionally to road speed!
        if (v.spinWheels) {
          for (let k = 0; k < v.spinWheels.length; k++) {
            const sw = v.spinWheels[k];
            sw.mesh.rotation.x += (v.speed / sw.r) * dt;
          }
        }

        const hC = sampleHeight(v.x, v.z, false);
        const hF = sampleHeight(v.x + fwdX * 1.5, v.z + fwdZ * 1.5, false);
        const hB = sampleHeight(v.x - fwdX * 1.5, v.z - fwdZ * 1.5, false);
        v.y = hC;
        v.pitch = -Math.atan2(hF - hB, 3.0);

        v.mesh.position.set(v.x, v.y, v.z);
        v.mesh.rotation.order = 'YXZ';
        v.mesh.rotation.set(v.pitch, v.yaw, 0);
      }

      if (playerCar && (!playerOnFoot || !playerOnFoot.active)) {
        const dx = playerCar.x - v.x;
        const dz = playerCar.z - v.z;
        const minDist = v.radius + Math.max(1.38, (playerCar.d?.width || 2.0) * 0.65);
        const dist = Math.hypot(dx, dz);
        if (dist < minDist && dist > 0.001) {
          const nx = dx / dist;
          const nz = dz / dist;
          const overlap = minDist - dist;
          playerCar.x += nx * overlap * 0.85;
          playerCar.z += nz * overlap * 0.85;

          const relVx = playerCar.vx - fwdX * v.speed;
          const relVz = playerCar.vz - fwdZ * v.speed;
          const impact = relVx * nx + relVz * nz;
          if (impact < 0) {
            const bounce = -impact * 1.32;
            playerCar.vx += nx * bounce;
            playerCar.vz += nz * bounce;
            v.speed *= 0.35;
            if (v.bumpCooldown <= 0 && onCollision) {
              v.bumpCooldown = 0.28;
              // Compute hit side in player car local space (front=+Z, right=-X)
              const pFwdX = Math.sin(playerCar.yaw);
              const pFwdZ = Math.cos(playerCar.yaw);
              const pRightX = -pFwdZ;
              const pRightZ = pFwdX;
              const hx = v.x - playerCar.x;
              const hz = v.z - playerCar.z;
              const fDot = hx * pFwdX + hz * pFwdZ;
              const rDot = hx * pRightX + hz * pRightZ;
              let side = 'front';
              if (Math.abs(fDot) >= Math.abs(rDot)) side = fDot >= 0 ? 'front' : 'rear';
              else side = rDot >= 0 ? 'right' : 'left';
              onCollision({
                strength: Math.min(1, Math.abs(impact) / 16),
                impactSpeed: Math.abs(impact),
                side,
                hitX: (playerCar.x + v.x) * 0.5,
                hitY: playerCar.y + 0.55,
                hitZ: (playerCar.z + v.z) * 0.5,
              });
            }
          }
        }
      }
    }
  }
}

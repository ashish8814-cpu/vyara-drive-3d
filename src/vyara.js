// Authentic Vyara, Gujarat (Tapi District - 394650) Landmarks:
// 1. Vyara Railway Station (વ્યારા) + Indian Railways Express Train
// 2. Vyara Old Bus Stand (GSRTC Depot)
// 3. Statue Circle (Tadkuva / Station Road Roundabout)
// 4. Vyara Fort (Kanza Road, Kanpura)
import * as THREE from 'three';
import { WORLD_CONFIG } from './config.js';
import { sampleHeight } from './terrain.js';
import {
  createRailwaySignTexture,
  createBusStandBoardTexture,
  createShopSignTexture,
  createHighwaySignTexture,
} from './textures.js';

function addSimpleNPC(scene, npcs, x, z, yOff, rotY, shirt, pants, hatColor = null, wave = false) {
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xc2865e, roughness: 0.7 });
  const sMat = new THREE.MeshStandardMaterial({ color: shirt, roughness: 0.65 });
  const pMat = new THREE.MeshStandardMaterial({ color: pants, roughness: 0.85 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.9 });

  const g = new THREE.Group();
  g.position.set(x, sampleHeight(x, z) + yOff, z);
  g.rotation.y = rotY;

  [-0.11, 0.11].forEach((lx) => {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.066, 0.76, 8), pMat);
    leg.position.set(lx, 0.4, 0);
    g.add(leg);
  });
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.56, 0.23), sMat);
  torso.position.set(0, 1.09, 0);
  torso.castShadow = true;
  g.add(torso);

  const armL = new THREE.Group();
  armL.position.set(0.25, 1.32, 0);
  const am = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.044, 0.5, 7), sMat);
  am.position.y = -0.24;
  armL.add(am);
  const armR = new THREE.Group();
  armR.position.set(-0.25, 1.32, 0);
  armR.add(am.clone());
  g.add(armL, armR);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), skinMat);
  head.position.set(0, 1.56, 0);
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.144, 8, 7, 0, Math.PI * 2, 0, Math.PI * 0.58), hairMat);
  hair.position.set(0, 1.59, -0.01);
  g.add(head, hair);

  if (hatColor !== null) {
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.15, 0.11, 10), new THREE.MeshStandardMaterial({ color: hatColor, roughness: 0.7 }));
    cap.position.set(0, 1.69, 0);
    g.add(cap);
  }

  scene.add(g);
  npcs.push({ group: g, armR, armL, wave, phase: Math.random() * Math.PI * 2 });
}

export function buildVyaraLandmarks(scene, nightMaterials, nightLights, npcs) {
  const concMat = new THREE.MeshStandardMaterial({ color: 0xd6d3cd, roughness: 0.88 });
  const darkSteel = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.42, metalness: 0.72 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.92 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf4f4f6, roughness: 0.76 });
  const yellowMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.55 });
  const saffronMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.52 });

  // === 1. VYARA RAILWAY STATION (વ્યારા • Western Railway) AT (106, 26) ===
  const st = WORLD_CONFIG.landmarks.station;
  const stY = sampleHeight(st.x, st.z);
  const stGroup = new THREE.Group();
  stGroup.position.set(st.x, stY, st.z);

  // Raised concrete Platform 1 + yellow tactile edge line
  const platform = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.95, 36), concMat);
  platform.position.set(-2.5, 0.48, 0);
  platform.receiveShadow = true;
  const tactile = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.98, 36), yellowMat);
  tactile.position.set(2.3, 0.49, 0);
  stGroup.add(platform, tactile);

  // Station canopy roof + steel pillars + booking office!
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(9.2, 0.25, 22), new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.6, metalness: 0.45 }));
  canopy.position.set(-2.5, 4.45, 0);
  canopy.castShadow = true;
  [[-5.2, -9], [-5.2, 0], [-5.2, 9], [0.2, -9], [0.2, 0], [0.2, 9]].forEach(([px, pz]) => {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 3.6, 8), darkSteel);
    col.position.set(px, 2.7, pz);
    stGroup.add(col);
  });
  const office = new THREE.Mesh(new THREE.BoxGeometry(3.8, 3.1, 7.6), new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.85 }));
  office.position.set(-5.2, 2.48, -9.2);
  office.castShadow = true;
  const winCounter = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.1, 2.8), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.25 }));
  winCounter.position.set(-3.26, 2.6, -9.2);
  const tktTex = createShopSignTexture('TICKET COUNTER', 'VYARA STATION • VYA', '#1e3a8a', '#facc15');
  const tktSign = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.0, 5.2), new THREE.MeshStandardMaterial({ map: tktTex, roughness: 0.42 }));
  tktSign.position.set(-3.22, 3.65, -9.2);
  stGroup.add(canopy, office, winCounter, tktSign);

  // Iconic Indian Railways yellow concrete VYARA | વ્યારા station nameboards (clean side posts, zero text obstruction!)
  const railTex = createRailwaySignTexture('VYARA', 'વ્યારા', 'VYA • 394650');
  const railMat = new THREE.MeshStandardMaterial({ map: railTex, roughness: 0.42, emissive: 0x713f12, emissiveMap: railTex, emissiveIntensity: 0.18 });
  nightMaterials.push({ mat: railMat, day: 0.14, night: 0.85 });
  [-13.8, 13.8].forEach((bz) => {
    const postA = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.5, 0.22), darkSteel);
    postA.position.set(-1.6, 2.0, bz - 2.35);
    const postB = postA.clone();
    postB.position.set(-1.6, 2.0, bz + 2.35);
    const board = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.9, 4.8), railMat);
    board.position.set(-1.6, 2.65, bz);
    stGroup.add(postA, postB, board);
  });

  // Twin steel rail tracks + wooden sleepers running North-South!
  [-1.2, 1.2].forEach((rx) => {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 48), darkSteel);
    rail.position.set(5.4 + rx * 0.72, 0.16, 0);
    stGroup.add(rail);
  });
  for (let sz = -22; sz <= 22; sz += 1.6) {
    const slp = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.1, 0.26), woodMat);
    slp.position.set(5.4, 0.06, sz);
    stGroup.add(slp);
  }

  // Iconic Parked Indian Railways Express Train (WAP-style Locomotive + 2 ICF Blue Coaches!)
  const trainLoco = new THREE.Group();
  trainLoco.position.set(5.4, 0.22, -13.5);
  const locoRed = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.36, metalness: 0.3 });
  const locoCream = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.45 });
  const locoBody = new THREE.Mesh(new THREE.BoxGeometry(3.0, 3.2, 9.2), locoRed);
  locoBody.position.y = 2.0;
  locoBody.castShadow = true;
  const locoStripe = new THREE.Mesh(new THREE.BoxGeometry(3.04, 0.65, 9.24), locoCream);
  locoStripe.position.y = 1.6;
  const cabGlass = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.75, 0.1), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.12, metalness: 0.8 }));
  cabGlass.position.set(0, 2.5, -4.62);
  const locoLight = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.12, 10).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xfff3c4 }));
  locoLight.position.set(0, 3.1, -4.63);
  trainLoco.add(locoBody, locoStripe, cabGlass, locoLight);
  stGroup.add(trainLoco);

  // Two classic Indian Railways ICF blue passenger coaches
  const coachBlue = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.42, metalness: 0.22 });
  const coachLight = new THREE.MeshStandardMaterial({ color: 0x93c5fd, roughness: 0.45 });
  [0, 12.6].forEach((cz) => {
    const coach = new THREE.Group();
    coach.position.set(5.4, 0.22, -1.5 + cz);
    const body = new THREE.Mesh(new THREE.BoxGeometry(2.96, 3.0, 11.4), coachBlue);
    body.position.y = 1.9;
    body.castShadow = true;
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.48, 11.44), coachLight);
    stripe.position.y = 1.95;
    for (let w = -4; w <= 4; w += 2) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(3.02, 0.62, 1.05), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.2 }));
      win.position.set(0, 2.2, w);
      coach.add(win);
    }
    coach.add(body, stripe);
    stGroup.add(coach);
  });

  // Warm station light
  const stLight = new THREE.PointLight(0xffdfb0, 0, 36, 1.4);
  stLight.position.set(-2.5, 4.0, 0);
  stGroup.add(stLight);
  nightLights.push({ light: stLight, nightIntensity: 6.0 });
  scene.add(stGroup);

  // Station Master & waiting commuters on Platform 1
  addSimpleNPC(scene, npcs, st.x - 1.2, st.z - 5, 0.95, Math.PI * 0.5, 0xf8fafc, 0xf8fafc, 0x1e293b, true);
  addSimpleNPC(scene, npcs, st.x - 1.6, st.z + 3, 0.95, Math.PI * 0.5, 0x0284c7, 0x1e293b, null, false);
  addSimpleNPC(scene, npcs, st.x - 1.8, st.z + 7.5, 0.95, -Math.PI * 0.5, 0xdb2777, 0xfacc15, null, false);

  // === 2. VYARA OLD BUS STAND (GSRTC Depot) AT (38, 118) ===
  const bs = WORLD_CONFIG.landmarks.busStand;
  const bsGroup = new THREE.Group();
  bsGroup.position.set(bs.x, sampleHeight(bs.x, bs.z), bs.z);

  const bsPad = new THREE.Mesh(new THREE.PlaneGeometry(24, 18).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x3b4047, roughness: 0.9 }));
  bsPad.position.y = 0.09;
  const bsRoof = new THREE.Mesh(new THREE.BoxGeometry(15.5, 0.65, 8.2), new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.48 }));
  bsRoof.position.set(0, 4.7, -4.5);
  bsRoof.castShadow = true;
  [[-6.5, -7.2], [0, -7.2], [6.5, -7.2], [-6.5, -1.8], [0, -1.8], [6.5, -1.8]].forEach(([px, pz]) => {
    const pil = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 4.6, 8), whiteMat);
    pil.position.set(px, 2.3, pz);
    bsGroup.add(pil);
  });
  const bsTex = createBusStandBoardTexture();
  const bsSignMat = new THREE.MeshStandardMaterial({ map: bsTex, roughness: 0.4, emissive: 0x7f1d1d, emissiveMap: bsTex, emissiveIntensity: 0.2 });
  nightMaterials.push({ mat: bsSignMat, day: 0.14, night: 0.9 });
  const bsSign = new THREE.Mesh(new THREE.BoxGeometry(13.2, 2.2, 0.2), bsSignMat);
  bsSign.position.set(0, 5.7, -0.38);
  bsGroup.add(bsPad, bsRoof, bsSign);

  // Parked Red-Orange GSRTC Bus waiting at Vyara Bus Stand!
  const parkedBus = new THREE.Group();
  parkedBus.position.set(0, 0.1, 2.6);
  parkedBus.rotation.y = Math.PI * 0.5;
  const bBody = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.4, 8.2), new THREE.MeshStandardMaterial({ color: 0xc2410c, roughness: 0.42 }));
  bBody.position.y = 1.7;
  bBody.castShadow = true;
  const bStripe = new THREE.Mesh(new THREE.BoxGeometry(2.44, 0.42, 8.24), new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.5 }));
  bStripe.position.y = 1.48;
  const bWin = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.72, 7.6), new THREE.MeshStandardMaterial({ color: 0x111d2b, roughness: 0.15, metalness: 0.7 }));
  bWin.position.y = 2.12;
  parkedBus.add(bBody, bStripe, bWin);
  bsGroup.add(parkedBus);
  scene.add(bsGroup);

  addSimpleNPC(scene, npcs, bs.x - 3.2, bs.z - 2.6, 0, 0, 0xf59e0b, 0x1e293b, null, true);
  addSimpleNPC(scene, npcs, bs.x + 2.8, bs.z - 2.4, 0, -0.4, 0x15803d, 0xf1f5f9, null, false);

  // === 3. STATUE CIRCLE (Tadkuva / Station Road Roundabout) AT (-108, 68) ===
  const sc = WORLD_CONFIG.landmarks.statueCircle;
  const scGroup = new THREE.Group();
  scGroup.position.set(sc.x, sampleHeight(sc.x, sc.z), sc.z);

  const tarmacRing = new THREE.Mesh(new THREE.RingGeometry(8.5, 17.5, 32).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x383c42, roughness: 0.88 }));
  tarmacRing.position.y = 0.08;
  const grassIsland = new THREE.Mesh(new THREE.CylinderGeometry(8.4, 8.6, 0.55, 28), new THREE.MeshStandardMaterial({ color: 0x3f7a2d, roughness: 0.92 }));
  grassIsland.position.y = 0.25;
  const kerbRing = new THREE.Mesh(new THREE.TorusGeometry(8.5, 0.24, 6, 32).rotateX(Math.PI / 2), yellowMat);
  kerbRing.position.y = 0.36;

  // Monument pedestal + bronze statue figure!
  const ped1 = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.9, 4.2), whiteMat);
  ped1.position.y = 0.95;
  const ped2 = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.8, 2.6), new THREE.MeshStandardMaterial({ color: 0xe7e5e4, roughness: 0.65 }));
  ped2.position.y = 2.7;
  const bronzeMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.28, metalness: 0.82 });
  const statueTorso = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.52, 2.2, 10), bronzeMat);
  statueTorso.position.y = 5.1;
  statueTorso.castShadow = true;
  const statueHead = new THREE.Mesh(new THREE.SphereGeometry(0.36, 10, 10), bronzeMat);
  statueHead.position.y = 6.5;
  scGroup.add(tarmacRing, grassIsland, kerbRing, ped1, ped2, statueTorso, statueHead);

  // Corner green directional sign at Statue Circle
  const scSignTex = createHighwaySignTexture([
    { name: '← SURAT', dist: '65 km' },
    { name: '↑ SONGADH', dist: '19 km' },
    { name: '→ UKAI DAM', dist: '28 km' },
  ], 'NH 53');
  const scPost = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 3.8, 6), darkSteel);
  scPost.position.set(11.5, 1.9, 10.5);
  const scBoard = new THREE.Mesh(new THREE.BoxGeometry(5.2, 2.6, 0.15), new THREE.MeshStandardMaterial({ map: scSignTex, roughness: 0.42 }));
  scBoard.position.set(11.5, 3.6, 10.5);
  scBoard.rotation.y = -0.65;
  scGroup.add(scPost, scBoard);
  scene.add(scGroup);

  // === 4. VYARA FORT (Kanza Road, Kanpura) AT (-118, -68) ===
  const ft = WORLD_CONFIG.landmarks.vyaraFort;
  const ftGroup = new THREE.Group();
  ftGroup.position.set(ft.x, sampleHeight(ft.x, ft.z), ft.z);
  ftGroup.rotation.y = Math.PI * 0.25;

  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x78716c, roughness: 0.94 });
  const darkStone = new THREE.MeshStandardMaterial({ color: 0x57534e, roughness: 0.95 });

  // Main fortified gateway wall + 2 corner cylindrical bastion towers!
  const wallL = new THREE.Mesh(new THREE.BoxGeometry(7.2, 5.2, 2.4), stoneMat);
  wallL.position.set(-6.0, 2.6, 0);
  wallL.castShadow = true;
  const wallR = wallL.clone();
  wallR.position.x = 6.0;
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(5.2, 1.9, 2.5), darkStone);
  lintel.position.set(0, 4.4, 0);
  ftGroup.add(wallL, wallR, lintel);

  [-9.8, 9.8].forEach((tx) => {
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(2.7, 3.1, 7.6, 12), stoneMat);
    tower.position.set(tx, 3.8, 0);
    tower.castShadow = true;
    ftGroup.add(tower);
    for (let c = 0; c < 6; c++) {
      const a = (c / 6) * Math.PI * 2;
      const merlon = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.95, 0.8), darkStone);
      merlon.position.set(tx + Math.cos(a) * 2.35, 8.0, Math.sin(a) * 2.35);
      ftGroup.add(merlon);
    }
  });

  // Heritage flag & sign
  const fPole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 3.2, 6), woodMat);
  fPole.position.set(0, 6.9, 0);
  const fFlag = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.72, 0.05), saffronMat);
  fFlag.position.set(0.7, 8.1, 0);
  const fTex = createShopSignTexture('VYARA FORT', 'KANZA ROAD • KANPURA • GUJARAT', '#57534e', '#facc15', '#ffffff');
  const fSign = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.35, 0.16), new THREE.MeshStandardMaterial({ map: fTex, roughness: 0.5 }));
  fSign.position.set(0, 4.4, 1.34);
  ftGroup.add(fPole, fFlag, fSign);
  scene.add(ftGroup);
}

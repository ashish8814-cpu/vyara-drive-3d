// Vyara / Surat Regional Airport with LIVE Taking-Off, Climbing & Landing Passenger Airliners!
// 100% pure Three.js + procedural CanvasTextures + InstancedMesh (zero external downloads, mobile 60 FPS!)
import * as THREE from 'three';
import { WORLD_CONFIG } from './config.js';
import { getInitialAnisotropy } from './perfConfig.js';
import { sampleHeight, SMOOTH_AIRPORT_ROAD } from './terrain.js';
import { createShopSignTexture } from './textures.js';
import { LOCAL_MODEL_URLS, loadCachedNpcTemplate, cloneHumanNpcInstance } from './modelLoader.js';
import { applyWorkActivityPose, formatNpcRoleLabel } from './npcActivities.js';

function createRunwayTexture() {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 256;
  const ctx = c.getContext('2d');
  // Dark weathered aviation asphalt
  ctx.fillStyle = '#2c3138';
  ctx.fillRect(0, 0, 1024, 256);
  let gs = 9001;
  for (let i = 0; i < 4200; i++) {
    gs = (gs * 16807) % 2147483647;
    const x = gs % 1024;
    gs = (gs * 16807) % 2147483647;
    const y = gs % 256;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect(x, y, 2, 2);
  }
  // Tire rubber skid marks near both touchdown zones
  ctx.fillStyle = 'rgba(15,17,20,0.42)';
  ctx.fillRect(150, 96, 175, 18);
  ctx.fillRect(150, 142, 175, 18);
  ctx.fillRect(700, 96, 175, 18);
  ctx.fillRect(700, 142, 175, 18);

  // Crisp white edge lines
  ctx.fillStyle = '#f1f5f9';
  ctx.fillRect(0, 10, 1024, 7);
  ctx.fillRect(0, 239, 1024, 7);

  // Piano-key threshold markings on West (09) and East (27) ends
  for (let i = 0; i < 8; i++) {
    const yy = 28 + i * 26;
    if (i === 3 || i === 4) {
      // slight center gap
    }
    ctx.fillRect(18, yy, 54, 14);
    ctx.fillRect(952, yy, 54, 14);
  }

  // Runway numbers "09" (West) and "27" (East)
  ctx.fillStyle = '#f8fafc';
  ctx.font = '900 66px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.save();
  ctx.translate(114, 128);
  ctx.rotate(Math.PI * 0.5);
  ctx.fillText('09', 0, 0);
  ctx.restore();
  ctx.save();
  ctx.translate(910, 128);
  ctx.rotate(-Math.PI * 0.5);
  ctx.fillText('27', 0, 0);
  ctx.restore();

  // Touchdown aiming blocks
  ctx.fillRect(215, 50, 62, 22);
  ctx.fillRect(215, 184, 62, 22);
  ctx.fillRect(747, 50, 62, 22);
  ctx.fillRect(747, 184, 62, 22);

  // Centerline dashes
  for (let x = 165; x <= 840; x += 48) {
    ctx.fillRect(x, 123, 28, 10);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = getInitialAnisotropy();
  return tex;
}

function createRoadStripMesh(points, width, yOffset, mat) {
  const positions = [];
  const uvs = [];
  const indices = [];
  let acc = 0;
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    const prev = points[Math.max(0, i - 1)];
    const next = points[Math.min(points.length - 1, i + 1)];
    const dx = next.x - prev.x;
    const dz = next.z - prev.z;
    const len = Math.hypot(dx, dz) || 1;
    const rx = -dz / len;
    const rz = dx / len;
    if (i > 0) acc += Math.hypot(p.x - prev.x, p.z - prev.z);
    const hw = width * 0.5;
    const xl = p.x - rx * hw;
    const zl = p.z - rz * hw;
    const xr = p.x + rx * hw;
    const zr = p.z + rz * hw;
    const y = Math.max(sampleHeight(xl, zl, false), sampleHeight(xr, zr, false), sampleHeight(p.x, p.z, false)) + yOffset;
    positions.push(xl, y, zl, xr, y, zr);
    uvs.push(0, acc * 0.08, 1, acc * 0.08);
    if (i < points.length - 1) {
      const b = i * 2;
      indices.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); // +Y upward winding!
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, mat);
  m.receiveShadow = true;
  return m;
}

function createDashedRoadTex() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#383d45';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#f1f5f9';
  ctx.fillRect(4, 0, 5, 128);
  ctx.fillRect(119, 0, 5, 128);
  ctx.fillStyle = '#facc15';
  ctx.fillRect(61, 14, 6, 48);
  ctx.fillRect(61, 82, 6, 40);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Sleek Passenger Airliner facing +Z locally (so yaw = Math.atan2(vx, vz) aligns nose cleanly!)
function buildPassengerJet(accentHex = 0x0284c7, tailHex = 0xf97316) {
  const jet = new THREE.Group();
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25, metalness: 0.22 });
  const stripeMat = new THREE.MeshStandardMaterial({ color: accentHex, roughness: 0.35, metalness: 0.15 });
  const tailMat = new THREE.MeshStandardMaterial({ color: tailHex, roughness: 0.35, metalness: 0.12 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.12, metalness: 0.8 });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.38, metalness: 0.72 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.9 });

  // Fuselage barrel
  const fuse = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.55, 19.5, 14).rotateX(Math.PI / 2), whiteMat);
  fuse.position.y = 2.6;
  fuse.castShadow = true;
  jet.add(fuse);

  // Aerodynamic nose cone (+Z)
  const nose = new THREE.Mesh(new THREE.SphereGeometry(1.55, 14, 10), whiteMat);
  nose.scale.set(1, 0.92, 2.25);
  nose.position.set(0, 2.52, 9.5);
  jet.add(nose);

  // Cockpit dark windshield visor
  const cockpit = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.56, 1.55), glassMat);
  cockpit.position.set(0, 3.35, 9.95);
  cockpit.rotation.x = 0.28;
  jet.add(cockpit);

  // Tapered tail cone (-Z)
  const tailCone = new THREE.Mesh(new THREE.ConeGeometry(1.55, 6.2, 12).rotateX(-Math.PI / 2), whiteMat);
  tailCone.position.set(0, 2.75, -12.8);
  jet.add(tailCone);

  // Side livery stripe + cabin windows
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(3.16, 0.42, 18.8), stripeMat);
  stripe.position.set(0, 2.35, 0.1);
  jet.add(stripe);
  const winBand = new THREE.Mesh(new THREE.BoxGeometry(3.18, 0.26, 15.2), glassMat);
  winBand.position.set(0, 2.96, 1.0);
  jet.add(winBand);

  // Swept Main Wings (left & right)
  const buildWing = (dir) => {
    const wGrp = new THREE.Group();
    const slab = new THREE.Mesh(new THREE.BoxGeometry(13.5, 0.28, 3.8), whiteMat);
    slab.position.set(dir * 6.8, 1.95, 0.3);
    slab.rotation.y = dir * -0.26;
    slab.rotation.z = dir * 0.055; // upward dihedral
    slab.castShadow = true;
    wGrp.add(slab);

    // Winglet tip
    const wl = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.45, 1.15), tailMat);
    wl.position.set(dir * 13.3, 2.95, -1.35);
    wl.rotation.z = dir * -0.22;
    wGrp.add(wl);

    // Underwing Turbofan Engine nacelle
    const eng = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.72, 3.2, 12).rotateX(Math.PI / 2), stripeMat);
    eng.position.set(dir * 4.9, 1.18, 2.25);
    const intake = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 0.25, 10).rotateX(Math.PI / 2), metalMat);
    intake.position.set(dir * 4.9, 1.18, 3.82);
    wGrp.add(eng, intake);
    return wGrp;
  };
  jet.add(buildWing(1), buildWing(-1));

  // Horizontal Tail Stabilizers
  const hStab = new THREE.Mesh(new THREE.BoxGeometry(10.2, 0.2, 2.4), whiteMat);
  hStab.position.set(0, 3.05, -12.6);
  jet.add(hStab);

  // Tall Vertical Tail Fin (Indian orange/saffron accent!)
  const vFinShape = new THREE.Shape();
  vFinShape.moveTo(0, 0);
  vFinShape.lineTo(3.8, 0);
  vFinShape.lineTo(1.2, 5.2);
  vFinShape.lineTo(-0.8, 5.2);
  vFinShape.closePath();
  const vFin = new THREE.Mesh(new THREE.ExtrudeGeometry(vFinShape, { depth: 0.28, bevelEnabled: false }), tailMat);
  vFin.rotation.y = Math.PI * 0.5;
  vFin.position.set(-0.14, 3.25, -11.4);
  jet.add(vFin);

  // Landing Gear (hidden cleanly while climbing/cruising!)
  const gearGrp = new THREE.Group();
  const noseStrut = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 1.5, 6), metalMat);
  noseStrut.position.set(0, 0.9, 8.6);
  const noseWheel = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.34, 8).rotateZ(Math.PI / 2), tireMat);
  noseWheel.position.set(0, 0.42, 8.6);
  gearGrp.add(noseStrut, noseWheel);
  [-2.6, 2.6].forEach((gx) => {
    const s = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 1.75, 6), metalMat);
    s.position.set(gx, 0.98, 0.2);
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.48, 8).rotateZ(Math.PI / 2), tireMat);
    w.position.set(gx, 0.55, 0.2);
    gearGrp.add(s, w);
  });
  jet.add(gearGrp);

  // Navigation Lights (Red Port / Green Starboard) + Bright Strobe + Landing Headlight
  const navRed = new THREE.Mesh(new THREE.SphereGeometry(0.28, 6, 6), new THREE.MeshBasicMaterial({ color: 0xef4444 }));
  navRed.position.set(-13.4, 2.55, -1.25);
  const navGreen = new THREE.Mesh(new THREE.SphereGeometry(0.28, 6, 6), new THREE.MeshBasicMaterial({ color: 0x22c55e }));
  navGreen.position.set(13.4, 2.55, -1.25);
  const strobe = new THREE.Mesh(new THREE.SphereGeometry(0.32, 6, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  strobe.position.set(0, 8.5, -12.6);
  const headBulb = new THREE.Mesh(new THREE.SphereGeometry(0.36, 6, 6), new THREE.MeshBasicMaterial({ color: 0xfef08a }));
  headBulb.position.set(0, 1.35, 11.1);
  jet.add(navRed, navGreen, strobe, headBulb);

  return { group: jet, gearGrp, strobe, headBulb };
}

export class VyaraAirport {
  constructor(parentScene, nightMaterials = [], colliders = []) {
    this.scene = parentScene;
    this.nightMaterials = nightMaterials;
    this.colliders = colliders;
    this.root = new THREE.Group();
    this.root.name = 'VyaraAirportRoot';
    this.scene.add(this.root);

    const cfg = WORLD_CONFIG.landmarks.airport;
    this.cx = cfg.x;
    this.cz = cfg.z;
    this.ry = cfg.runwayY;
    this.rLen = cfg.runwayLength;
    this.rWid = cfg.runwayWidth;

    this.planes = [];
    this.radarDish = null;
    this.towerBeacon = null;
    this.windsock = null;
    this.npcs = [];
    this.ready = false;

    this._buildRunwayAndRoad();
    this._buildTerminalTowerHangar();
    this._buildRunwayLightsAndWindsock();
    this._buildLiveAirliners();
    this._initGroundCrew();
  }

  _buildRunwayAndRoad() {
    const { cx, cz, ry, rLen, rWid } = this;

    // 1. Airport Connector Road off Grand Outer Ring (12, 348 -> 12, 396)
    const roadMat = new THREE.MeshLambertMaterial({
      map: createDashedRoadTex(), polygonOffset: true, polygonOffsetFactor: -1,
    });
    this.root.add(createRoadStripMesh(SMOOTH_AIRPORT_ROAD, 11.6, 0.16, roadMat));

    // Green Airport Directional Sign at Outer Ring turn (22, 355)
    const sTex = createShopSignTexture('AIRPORT ↓', 'LIVE FLIGHTS • 09/27', '#0c4a6e', '#fde047');
    const sMat = new THREE.MeshStandardMaterial({
      map: sTex, roughness: 0.4, emissive: 0x082f49, emissiveMap: sTex, emissiveIntensity: 0.16,
    });
    this.nightMaterials.push({ mat: sMat, day: 0.16, night: 0.9 });
    const postMat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.65, roughness: 0.42 });
    const signGrp = new THREE.Group();
    signGrp.position.set(22, sampleHeight(22, 356, false), 356);
    const p1 = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 4.4, 6), postMat); p1.position.set(-1.9, 2.2, 0);
    const p2 = p1.clone(); p2.position.x = 1.9;
    const sb = new THREE.Mesh(new THREE.BoxGeometry(5.2, 1.5, 0.18), sMat); sb.position.set(0, 3.7, 0);
    signGrp.add(p1, p2, sb);
    this.root.add(signGrp);

    // 2. Main Runway (340m x 24m) oriented East-West at (12, 448)
    const rTex = createRunwayTexture();
    const runway = new THREE.Mesh(
      new THREE.PlaneGeometry(rLen, rWid).rotateX(-Math.PI / 2),
      new THREE.MeshLambertMaterial({ map: rTex, polygonOffset: true, polygonOffsetFactor: -1 })
    );
    runway.position.set(cx, ry + 0.10, cz);
    runway.receiveShadow = true;
    this.root.add(runway);

    // 3. Apron & Taxiways linking Terminal -> Runway cleanly
    const concreteMat = new THREE.MeshLambertMaterial({ color: 0x64748b, polygonOffset: true, polygonOffsetFactor: -1 });
    const apron = new THREE.Mesh(new THREE.BoxGeometry(118, 0.12, 26), concreteMat);
    apron.position.set(cx, ry + 0.04, 419);
    apron.receiveShadow = true;
    this.root.add(apron);

    // Yellow taxiway guidelines
    const yellowMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
    [-40, 12, 64].forEach((tx) => {
      const tw = new THREE.Mesh(new THREE.BoxGeometry(10, 0.11, 14), concreteMat);
      tw.position.set(tx, ry + 0.04, 434);
      const line = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.13, 18), yellowMat);
      line.position.set(tx, ry + 0.05, 432);
      this.root.add(tw, line);
    });
    // Drop-off drive apron right outside Terminal North entrance!
    const dropOff = new THREE.Mesh(new THREE.BoxGeometry(62, 0.1, 14), new THREE.MeshStandardMaterial({ color: 0x3b424c, roughness: 0.9 }));
    dropOff.position.set(cx, ry + 0.05, 382);
    dropOff.receiveShadow = true;
    this.root.add(dropOff);
  }

  _buildTerminalTowerHangar() {
    const ry = this.ry;
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.55, metalness: 0.12 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.42, metalness: 0.58 });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x0ea5e9, emissive: 0x0369a1, emissiveIntensity: 0.22, roughness: 0.12, metalness: 0.72,
    });
    this.nightMaterials.push({ mat: glassMat, day: 0.18, night: 1.05 });

    // 1. Modern Terminal Building at (12, 396)
    const tx = 12, tz = 396;
    const term = new THREE.Group();
    term.position.set(tx, ry, tz);
    const hall = new THREE.Mesh(new THREE.BoxGeometry(58, 9.2, 16), bodyMat);
    hall.position.y = 4.6;
    hall.castShadow = true; hall.receiveShadow = true;
    const frontGlass = new THREE.Mesh(new THREE.BoxGeometry(52, 6.2, 16.4), glassMat);
    frontGlass.position.y = 4.4;
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(64, 0.75, 22), roofMat);
    canopy.position.set(0, 9.6, 0.4);
    canopy.castShadow = true;
    const curveTop = new THREE.Mesh(
      new THREE.CylinderGeometry(3.2, 3.2, 56, 12, 1, false, 0, Math.PI).rotateZ(Math.PI * 0.5),
      bodyMat
    );
    curveTop.position.set(0, 9.95, 0);
    // Signboard on BOTH North (drop-off road) and South (runway) facades!
    const tSignTex = createShopSignTexture('VYARA AIRPORT', 'SURAT REGIONAL • LIVE', '#0c4a6e', '#fef08a');
    const tSignMat = new THREE.MeshStandardMaterial({
      map: tSignTex, roughness: 0.35, emissive: 0x082f49, emissiveMap: tSignTex, emissiveIntensity: 0.22,
    });
    this.nightMaterials.push({ mat: tSignMat, day: 0.2, night: 1.1 });
    const signN = new THREE.Mesh(new THREE.BoxGeometry(20, 3.2, 0.35), tSignMat);
    signN.position.set(0, 10.6, -10.8);
    signN.rotation.y = Math.PI;
    const signS = signN.clone(); signS.position.z = 10.8; signS.rotation.y = 0;
    // Portico pillars along North drop-off entrance
    [-24, -12, 12, 24].forEach((px) => {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 9.4, 8), roofMat);
      col.position.set(px, 4.7, -9.8);
      term.add(col);
    });
    term.add(hall, frontGlass, canopy, curveTop, signN, signS);
    this.root.add(term);
    this.colliders.push({ type: 'box', x: tx, z: tz, hw: 29.5, hl: 8.4 });

    // 2. Tall Air Traffic Control (ATC) Tower at (76, 399)
    const atcX = 76, atcZ = 399;
    const atc = new THREE.Group();
    atc.position.set(atcX, ry, atcZ);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.5, 22, 8), bodyMat);
    shaft.position.y = 11; shaft.castShadow = true;
    const flare = new THREE.Mesh(new THREE.CylinderGeometry(5.2, 2.7, 2.2, 8), roofMat);
    flare.position.y = 22.8;
    const cab = new THREE.Mesh(new THREE.CylinderGeometry(5.4, 4.8, 3.6, 8), glassMat);
    cab.position.y = 25.5;
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(5.9, 5.6, 0.9, 8), roofMat);
    cap.position.y = 27.6;
    atc.add(shaft, flare, cab, cap);

    // Rotating Rooftop Radar Dish
    this.radarDish = new THREE.Group();
    this.radarDish.position.set(0, 29.2, 0);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.3, 2.0, 6), roofMat);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.85, 0.25), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 }));
    bar.position.y = 1.05;
    this.radarDish.add(mast, bar);
    atc.add(this.radarDish);

    // Blinking red aviation beacon
    this.towerBeacon = new THREE.Mesh(
      new THREE.SphereGeometry(0.45, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xef4444 })
    );
    this.towerBeacon.position.set(0, 31.1, 0);
    atc.add(this.towerBeacon);
    this.root.add(atc);
    this.colliders.push({ type: 'circle', x: atcX, z: atcZ, r: 4.0 });

    // 3. Large Curved Aircraft Hangar at (-58, 398)
    const hx = -58, hz = 398;
    const hangar = new THREE.Group();
    hangar.position.set(hx, ry, hz);
    const hWall = new THREE.Mesh(new THREE.BoxGeometry(30, 8.8, 22), new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.65, metalness: 0.35 }));
    hWall.position.y = 4.4; hWall.castShadow = true;
    const hRoof = new THREE.Mesh(new THREE.CylinderGeometry(11.4, 11.4, 30.6, 12, 1, false, 0, Math.PI).rotateZ(Math.PI * 0.5), roofMat);
    hRoof.position.set(0, 8.8, 0);
    const hDoor = new THREE.Mesh(new THREE.BoxGeometry(22, 7.6, 0.4), new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 }));
    hDoor.position.set(0, 3.8, 11.0);
    hangar.add(hWall, hRoof, hDoor);
    this.root.add(hangar);
    this.colliders.push({ type: 'box', x: hx, z: hz, hw: 15.5, hl: 11.5 });
  }

  _buildRunwayLightsAndWindsock() {
    const { cx, cz, ry, rLen, rWid } = this;
    const whiteBulb = new THREE.MeshBasicMaterial({ color: 0xfef9c3 });
    const greenBulb = new THREE.MeshBasicMaterial({ color: 0x22c55e });
    const redBulb = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    const lightCoords = [];
    for (let lx = cx - rLen * 0.5 + 8; lx <= cx + rLen * 0.5 - 8; lx += 22) {
      lightCoords.push([lx, cz - rWid * 0.5 - 1.1], [lx, cz + rWid * 0.5 + 1.1]);
    }
    const edgeIM = new THREE.InstancedMesh(new THREE.SphereGeometry(0.28, 6, 6), whiteBulb, lightCoords.length);
    const dm = new THREE.Object3D();
    lightCoords.forEach(([x, z], i) => {
      dm.position.set(x, ry + 0.34, z); dm.updateMatrix();
      edgeIM.setMatrixAt(i, dm.matrix);
    });
    edgeIM.instanceMatrix.needsUpdate = true;
    this.root.add(edgeIM);

    // Threshold green (09 West) & red end (27 East) approach lights
    for (let zz = cz - rWid * 0.45; zz <= cz + rWid * 0.45; zz += 4.2) {
      const g = new THREE.Mesh(new THREE.SphereGeometry(0.32, 6, 6), greenBulb);
      g.position.set(cx - rLen * 0.5 - 1.5, ry + 0.38, zz);
      const r = new THREE.Mesh(new THREE.SphereGeometry(0.32, 6, 6), redBulb);
      r.position.set(cx + rLen * 0.5 + 1.5, ry + 0.38, zz);
      this.root.add(g, r);
    }

    // Animated Orange/White Windsock near runway mid-north
    const poleMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.6, roughness: 0.4 });
    const wsGrp = new THREE.Group();
    wsGrp.position.set(-108, ry, 428);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 7.0, 6), poleMat);
    pole.position.y = 3.5;
    wsGrp.add(pole);
    this.windsock = new THREE.Group();
    this.windsock.position.set(0, 6.8, 0);
    const org = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.7 });
    const wht = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.7 });
    for (let k = 0; k < 5; k++) {
      const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.38 - k * 0.04, 0.42 - k * 0.04, 0.65, 8).rotateZ(Math.PI / 2), k % 2 === 0 ? org : wht);
      seg.position.set(0.35 + k * 0.65, 0, 0);
      this.windsock.add(seg);
    }
    wsGrp.add(this.windsock);
    this.root.add(wsGrp);
  }

  _buildLiveAirliners() {
    // Smooth wide panoramic flight loop: Runway 09 takeoff -> East climb -> HUGE Vyara & Sea Beach flyover -> West final approach -> Landing!
    this.flightCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-148, 0.85, 448),   // 0: Line-up / start takeoff roll
      new THREE.Vector3(60, 0.85, 448),     // 1: High-speed acceleration on runway
      new THREE.Vector3(165, 7.5, 448),     // 2: Rotate & lift-off!
      new THREE.Vector3(345, 42, 420),      // 3: Climbing past East hills
      new THREE.Vector3(465, 78, 120),      // 4: Overhead East / Flower Garden!
      new THREE.Vector3(320, 88, -280),     // 5: Sweeping North over Arabian Sea!
      new THREE.Vector3(-80, 92, -370),     // 6: Right over the Big Ships & Sea Beach!
      new THREE.Vector3(-420, 80, -140),    // 7: West foothills bank
      new THREE.Vector3(-470, 56, 260),     // 8: Turning onto Final Approach!
      new THREE.Vector3(-395, 32, 448),     // 9: Aligned with Runway 09 on glideslope
      new THREE.Vector3(-250, 11.5, 448),   // 10: Short final descending
      new THREE.Vector3(-156, 1.35, 448),   // 11: Flare & Touchdown!
      new THREE.Vector3(-20, 0.85, 448),    // 12: Decelerate rollout (brief pause loops back cleanly!)
    ], true, 'catmullrom', 0.35);

    const liveries = [
      { accent: 0x0284c7, tail: 0xf97316, phase: 0.06 }, // Jet 1: Air Vyara (Blue/Saffron)
      { accent: 0xdc2626, tail: 0x0f172a, phase: 0.56 }, // Jet 2: Gujarat Express (Red/Navy)
    ];
    liveries.forEach((lv) => {
      const built = buildPassengerJet(lv.accent, lv.tail);
      built.group.scale.setScalar(0.95);
      this.root.add(built.group);
      this.planes.push({ ...built, u: lv.phase, speed: 0.0155 });
    });
  }

  async _initGroundCrew() {
    const template = await loadCachedNpcTemplate(LOCAL_MODEL_URLS.player, 1.75);
    if (!template) return;
    const crewSpecs = [
      { x: 18, z: 422, rotY: 0.3, name: 'Marshalling Ravi', label: 'Directing Plane', mode: 'wave_greet', tint: 0xf97316 },
      { x: 6, z: 416, rotY: Math.PI, name: 'Captain Meera', label: 'Flight Check', mode: 'inspect', tint: 0x0f172a },
      { x: -16, z: 386, rotY: 0, name: 'Porter Deepak', label: 'Terminal Security', mode: 'inspect', tint: 0x3b82f6 },
      { x: 34, z: 386, rotY: -0.4, name: 'Officer Kiran', label: 'Boarding Gate', mode: 'inspect', tint: 0xeab308 },
    ];
    crewSpecs.forEach((sp, i) => {
      const inst = cloneHumanNpcInstance(template, {
        scaleMul: 0.98,
        clothingTint: sp.tint,
        hairTint: 0x1c1714,
        timeOffset: i * 0.5,
      });
      const holder = new THREE.Group();
      holder.userData.isSharedHumanCache = true;
      holder.add(inst.root);
      holder.position.set(sp.x, this.ry + 0.1, sp.z);
      holder.rotation.y = sp.rotY;
      this.root.add(holder);
      this.npcs.push({
        group: holder, root: inst.root, bones: inst.bones, boneRest: inst.boneRest,
        hipMode: inst.hipMode, idleAction: inst.idleAction,
        name: sp.name, place: 'Airport', activityLabel: sp.label,
        mode: sp.mode, x: sp.x, y: this.ry + 0.1, z: sp.z,
      });
    });
    this.ready = true;
  }

  getPlaneMapPositions() {
    return this.planes.map((p) => ({
      x: p.group.position.x,
      z: p.group.position.z,
      y: p.group.position.y,
      yaw: p.group.rotation.y,
    }));
  }

  getLabelCandidates(focusPos, maxDist = 22) {
    const out = [];
    for (let i = 0; i < this.npcs.length; i++) {
      const n = this.npcs[i];
      const d = Math.hypot(n.x - focusPos.x, n.z - focusPos.z);
      if (d <= maxDist) out.push({ d, x: n.x, y: n.y, z: n.z, text: formatNpcRoleLabel(n.name, n.place, n.activityLabel) });
    }
    return out;
  }

  update(dt, timeSec, focusPos, nightFactor = 0) {
    // 1. Rotate ATC radar & blink aviation beacon
    if (this.radarDish) this.radarDish.rotation.y = timeSec * 1.15;
    if (this.towerBeacon) this.towerBeacon.visible = Math.sin(timeSec * 4.2) > -0.15;
    if (this.windsock) {
      this.windsock.rotation.y = 0.25 + Math.sin(timeSec * 0.9) * 0.18;
      this.windsock.rotation.z = -0.12 + Math.sin(timeSec * 2.4) * 0.08;
    }

    // 2. Smoothly animate live taking-off, climbing, cruising & landing passenger jets!
    const safeDt = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.1) : 0.016;
    const tmpP = new THREE.Vector3();
    const tmpNext = new THREE.Vector3();
    for (let i = 0; i < this.planes.length; i++) {
      const pl = this.planes[i];
      if (!Number.isFinite(pl.u)) pl.u = (i * 0.5 + 0.06) % 1;
      pl.u = ((pl.u + safeDt * pl.speed) % 1 + 1) % 1;
      this.flightCurve.getPointAt(pl.u, tmpP);
      this.flightCurve.getPointAt((pl.u + 0.008) % 1, tmpNext);

      // Keep plane wheels cleanly flush on runway whenever low!
      const alt = Math.max(this.ry + 0.1, tmpP.y);
      pl.group.position.set(tmpP.x, alt, tmpP.z);

      const dx = tmpNext.x - tmpP.x;
      const dy = Math.max(this.ry + 0.1, tmpNext.y) - alt;
      const dz = tmpNext.z - tmpP.z;
      const flatDist = Math.hypot(dx, dz) || 1;
      const yaw = Math.atan2(dx, dz);
      const pitch = -Math.atan2(dy, flatDist) * 0.95;

      // Natural banking roll while curving overhead!
      const tmpAfter = new THREE.Vector3();
      this.flightCurve.getPointAt((pl.u + 0.025) % 1, tmpAfter);
      const nextYaw = Math.atan2(tmpAfter.x - tmpNext.x, tmpAfter.z - tmpNext.z);
      let dYaw = nextYaw - yaw;
      while (dYaw > Math.PI) dYaw -= Math.PI * 2;
      while (dYaw < -Math.PI) dYaw += Math.PI * 2;
      const bank = alt > 8 ? THREE.MathUtils.clamp(-dYaw * 2.2, -0.45, 0.45) : 0;

      pl.group.rotation.order = 'YXZ';
      pl.group.rotation.set(pitch, yaw, bank);

      // Retract landing gear when above 12m!
      pl.gearGrp.visible = alt < 12;
      // Flashing strobe beacon & landing spotlight brightness
      pl.strobe.visible = Math.sin(timeSec * 8.5 + i * 2.1) > 0.65;
      pl.headBulb.visible = alt < 40 || nightFactor > 0.25;
    }

    // 3. Distance-culled ground crew animations
    if (!this.ready || !focusPos) return;
    for (let i = 0; i < this.npcs.length; i++) {
      const n = this.npcs[i];
      const d = Math.hypot(n.x - focusPos.x, n.z - focusPos.z);
      n.group.visible = d < 120;
      if (d < 60) applyWorkActivityPose(n, timeSec, n.mode);
    }
  }
}

// Home & Workplace Registry for Vyara Drive 3D
// - Registers EVERY residential home (City apts, row houses, Peaceful Gam, Kanpura, Hill cottages, Beach homes)
//   with a unique homeId (H-101, V-12, C-04, B-02), grounded doorPos facing outward, visible door frame/porch,
//   house number plate, and warm evening/night doorway glow (using InstancedMesh for 60 FPS mobile!)
// - Registers EVERY workplace across GIDC factories, Market shops, Chai tapris, Petrol Pump, Garage & Farms.
import * as THREE from 'three';
import { WORLD_CONFIG } from './config.js';
import { sampleHeight } from './terrain.js';
import { EXPANSION_BUILDINGS } from './cityExpansion.js';
import { BUS_STOPS, METRO_STATIONS } from './transitConfig.js';

function createDoorPlateTexture(code) {
  const c = document.createElement('canvas');
  c.width = 96;
  c.height = 48;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 96, 48);
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 92, 44);
  ctx.fillStyle = '#fefce8';
  ctx.font = '900 24px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(code, 48, 25);
  const tex = new THREE.CanvasTexture(c);
  if ('colorSpace' in tex) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function nearestId(list, x, z, getPos = (o) => o) {
  let best = list[0]?.id || null;
  let bestD = Infinity;
  for (let i = 0; i < list.length; i++) {
    const p = getPos(list[i]);
    const d = Math.hypot(x - p.x, z - p.z);
    if (d < bestD) { bestD = d; best = list[i].id; }
  }
  return best;
}

export function buildHomeAndWorkRegistry(scene, nightMaterials, gidcWorkStations = []) {
  const homes = [];
  const workplaces = [];
  let hIdx = 101;
  let vIdx = 11;
  let cIdx = 1;
  let bIdx = 1;

  // Register residential homes from EXPANSION_BUILDINGS + Peaceful Gam Safe House!
  const residentialKinds = new Set(['apt', 'row', 'kacha', 'pucca', 'cottage', 'beach_home']);
  const commercialKinds = new Set(['shop', 'tapri']);

  EXPANSION_BUILDINGS.forEach((b) => {
    const sinY = Math.sin(b.rotY || 0);
    const cosY = Math.cos(b.rotY || 0);
    const frontOff = b.d * 0.5 + 1.15;
    const dx = b.x + frontOff * sinY;
    const dz = b.z + frontOff * cosY;
    const gy = sampleHeight(dx, dz, false);

    if (residentialKinds.has(b.kind)) {
      let homeId;
      if (b.kind === 'apt' || b.kind === 'row') homeId = `H-${hIdx++}`;
      else if (b.kind === 'kacha' || b.kind === 'pucca') homeId = `V-${vIdx++}`;
      else if (b.kind === 'cottage') homeId = `C-${String(cIdx++).padStart(2, '0')}`;
      else homeId = `B-${String(bIdx++).padStart(2, '0')}`;

      homes.push({
        homeId,
        kind: b.kind,
        doorPos: { x: dx, y: gy, z: dz },
        wallDoorPos: { x: b.x + (b.d * 0.5 + 0.08) * sinY, y: gy, z: b.z + (b.d * 0.5 + 0.08) * cosY },
        rotY: b.rotY || 0,
        stopId: nearestId(BUS_STOPS, dx, dz),
        metroId: nearestId(METRO_STATIONS, dx, dz, (m) => ({ x: m.trackX, z: m.trackZ })),
      });
    } else if (commercialKinds.has(b.kind)) {
      workplaces.push({
        workId: `shop_${b.x}_${b.z}`,
        name: b.title || (b.kind === 'tapri' ? 'Chai Tapri' : 'Market Shop'),
        fullName: b.title || 'Vyara Shop',
        doorPos: { x: dx, y: gy, z: dz },
        spots: [{ x: dx, y: gy, z: dz, yaw: (b.rotY || 0) }],
        workMode: 'counter',
        stopId: nearestId(BUS_STOPS, dx, dz),
        metroId: nearestId(METRO_STATIONS, dx, dz, (m) => ({ x: m.trackX, z: m.trackZ })),
      });
    }
  });

  // Register Player's Peaceful Gam Safe House as V-10!
  const sh = WORLD_CONFIG.landmarks.safeHouse;
  if (sh) {
    const sy = sampleHeight(sh.doorX, sh.doorZ, false);
    homes.push({
      homeId: 'V-10',
      kind: 'kacha',
      doorPos: { x: sh.doorX, y: sy, z: sh.doorZ },
      wallDoorPos: { x: sh.doorX, y: sy, z: sh.doorZ + 0.5 },
      rotY: 0,
      stopId: 'bs_gam',
      metroId: 'plaza_metro',
    });
  }

  // Register ALL 5 GIDC Factories first (primary worker workplaces!)
  gidcWorkStations.forEach((ws) => workplaces.push(ws));

  // Register key city workplaces (Petrol Pump, Custom Garage, Peaceful Gam Farm plots)
  const lm = WORLD_CONFIG.landmarks;
  if (lm.petrolPump) {
    workplaces.push({
      workId: 'wp_petrol',
      name: 'Petrol Pump',
      fullName: 'Vyara Fuel Station',
      doorPos: { x: lm.petrolPump.x, y: sampleHeight(lm.petrolPump.x, lm.petrolPump.z, false), z: lm.petrolPump.z + 2.0 },
      spots: [
        { x: lm.petrolPump.x - 3.6, y: sampleHeight(lm.petrolPump.x - 3.6, lm.petrolPump.z + 1.2, false), z: lm.petrolPump.z + 1.2, yaw: 0 },
        { x: lm.petrolPump.x + 3.6, y: sampleHeight(lm.petrolPump.x + 3.6, lm.petrolPump.z + 1.2, false), z: lm.petrolPump.z + 1.2, yaw: 0 },
      ],
      workMode: 'counter',
      stopId: 'bs_market',
      metroId: 'market_metro',
    });
  }
  if (lm.customGarage) {
    workplaces.push({
      workId: 'wp_garage',
      name: 'Custom Garage',
      fullName: 'Vyara Custom Garage',
      doorPos: { x: lm.customGarage.x + 5.2, y: sampleHeight(lm.customGarage.x + 5.2, lm.customGarage.z - 6.8, false), z: lm.customGarage.z - 6.8 },
      spots: [{ x: lm.customGarage.x + 5.2, y: sampleHeight(lm.customGarage.x + 5.2, lm.customGarage.z - 6.8, false), z: lm.customGarage.z - 6.8, yaw: Math.PI * 0.15 }],
      workMode: 'weld',
      stopId: 'bs_nh53',
      metroId: 'plaza_metro',
    });
  }
  if (lm.gam) {
    workplaces.push({
      workId: 'wp_gam_farm',
      name: 'Gam Farm',
      fullName: 'Peaceful Gam Farm Plot',
      doorPos: { x: lm.gam.x - 16, y: sampleHeight(lm.gam.x - 16, lm.gam.z + 6, false), z: lm.gam.z + 6 },
      spots: [
        { x: lm.gam.x - 18, y: sampleHeight(lm.gam.x - 18, lm.gam.z + 6, false), z: lm.gam.z + 6, yaw: 1.2 },
        { x: lm.gam.x + 18, y: sampleHeight(lm.gam.x + 18, lm.gam.z - 14, false), z: lm.gam.z - 14, yaw: -0.9 },
      ],
      workMode: 'farm',
      stopId: 'bs_gam',
      metroId: 'plaza_metro',
    });
  }

  // Build Instanced Front Door Frames, Porch Steps, & Warm Evening/Night Doorway Glows!
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.85 });
  const porchMat = new THREE.MeshStandardMaterial({ color: 0xd6d3cd, roughness: 0.9 });
  const glowMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.2,
    roughness: 0.35,
  });
  nightMaterials.push({ mat: glowMat, day: 0.08, night: 1.6 });

  const nH = homes.length;
  const frames = new THREE.InstancedMesh(new THREE.BoxGeometry(1.35, 2.25, 0.16), frameMat, nH);
  const porches = new THREE.InstancedMesh(new THREE.BoxGeometry(2.1, 0.2, 1.35), porchMat, nH);
  const bulbs = new THREE.InstancedMesh(new THREE.BoxGeometry(0.45, 0.18, 0.22), glowMat, nH);
  const dummy = new THREE.Object3D();
  const grpPlates = new THREE.Group();

  homes.forEach((h, i) => {
    dummy.position.set(h.wallDoorPos.x, h.wallDoorPos.y + 1.12, h.wallDoorPos.z);
    dummy.rotation.set(0, h.rotY, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    frames.setMatrixAt(i, dummy.matrix);

    dummy.position.set(h.doorPos.x, h.doorPos.y + 0.08, h.doorPos.z);
    dummy.updateMatrix();
    porches.setMatrixAt(i, dummy.matrix);

    dummy.position.set(h.wallDoorPos.x, h.wallDoorPos.y + 2.48, h.wallDoorPos.z);
    dummy.updateMatrix();
    bulbs.setMatrixAt(i, dummy.matrix);

    // Subtle crisp house number plate beside each home entrance (e.g. H-101, V-12)
    if (i < 30) {
      const sinY = Math.sin(h.rotY);
      const cosY = Math.cos(h.rotY);
      const plate = new THREE.Mesh(
        new THREE.PlaneGeometry(0.76, 0.38),
        new THREE.MeshBasicMaterial({ map: createDoorPlateTexture(h.homeId), side: THREE.DoubleSide })
      );
      plate.position.set(h.wallDoorPos.x + cosY * 1.05, h.wallDoorPos.y + 1.65, h.wallDoorPos.z - sinY * 1.05);
      plate.rotation.y = h.rotY;
      grpPlates.add(plate);
    }
  });

  scene.add(frames, porches, bulbs, grpPlates);
  return { homes, workplaces };
}

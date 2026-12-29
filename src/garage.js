// Lightweight 3D "VYARA CUSTOM GARAGE" bay + Underglow Neon + Sport GT Wing Spoiler builders
// 100% pure Three.js meshes/materials & procedural CanvasTextures — zero external asset downloads!
import * as THREE from 'three';
import { WORLD_CONFIG } from './config.js';
import { sampleHeight } from './terrain.js';

function createCheckeredFloorTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  const step = 32;
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      ctx.fillStyle = (x + y) % 2 === 0 ? '#1f2937' : '#d6dce4';
      ctx.fillRect(x * step, y * step, step, step);
    }
  }
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.25)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 8; i++) {
    ctx.beginPath();
    ctx.moveTo(i * step, 0);
    ctx.lineTo(i * step, 256);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i * step);
    ctx.lineTo(256, i * step);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2.5);
  if ('colorSpace' in tex) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createGarageSignTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d');

  // Deep automotive slate-teal gradient
  const grad = ctx.createLinearGradient(0, 0, 512, 128);
  grad.addColorStop(0, '#0c1926');
  grad.addColorStop(0.5, '#0f293a');
  grad.addColorStop(1, '#0c1926');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 128);

  // Cyan neon border frame
  ctx.strokeStyle = '#22d3ee';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 496, 112);

  // Simple bold wrench badge on left
  ctx.fillStyle = '#06b6d4';
  ctx.beginPath();
  ctx.arc(62, 64, 34, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#0f172a';
  ctx.font = '900 36px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('G', 62, 66);

  // Crisp title text
  ctx.fillStyle = '#f8fafc';
  ctx.font = '900 34px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('VYARA CUSTOM', 112, 49);

  ctx.fillStyle = '#22d3ee';
  ctx.font = '800 28px system-ui, -apple-system, sans-serif';
  ctx.fillText('GARAGE  •  PAINT & TUNING', 112, 86);

  const tex = new THREE.CanvasTexture(c);
  if ('colorSpace' in tex) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

let sharedNeonTex = null;
function getNeonGlowTexture() {
  if (sharedNeonTex) return sharedNeonTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 10, 64, 64, 62);
  g.addColorStop(0.0, 'rgba(255,255,255,0.95)');
  g.addColorStop(0.42, 'rgba(255,255,255,0.68)');
  g.addColorStop(0.75, 'rgba(255,255,255,0.24)');
  g.addColorStop(1.0, 'rgba(255,255,255,0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  sharedNeonTex = new THREE.CanvasTexture(c);
  return sharedNeonTex;
}

/**
 * Lightweight additive-blended radial gradient neon plane under chassis.
 * Zero real-time PointLights or bloom overhead — bright even on mobile WebViews!
 */
export function createUnderglowMesh(width = 2.0, length = 4.4) {
  const geo = new THREE.PlaneGeometry(width + 2.1, length + 2.2);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    map: getNeonGlowTexture(),
    color: 0x00f0ff,
    transparent: true,
    opacity: 0.78,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = 0.095;
  mesh.visible = false;
  mesh.renderOrder = 2;
  return { mesh, mat };
}

/**
 * Lightweight Sport GT Wing spoiler built from simple boxes/struts.
 * Fitted cleanly to sterrato (Ferrari 458), gtcoupe, and thar; hidden on truck/bus.
 */
export function createSpoilerMesh(spec) {
  const grp = new THREE.Group();
  grp.name = 'CustomGTWing';
  grp.visible = false;

  if (!spec || spec.isTraffic) return grp;

  const isThar = spec.id === 'thar';
  const isCoupe = spec.id === 'gtcoupe';
  const w = (spec.dimensions?.width || 2.0) * (isThar ? 0.78 : 0.96);
  const len = spec.dimensions?.length || 4.48;

  const wingMat = new THREE.MeshStandardMaterial({
    color: 0x16191f,
    roughness: 0.28,
    metalness: 0.55,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: 0x22d3ee,
    roughness: 0.3,
    metalness: 0.4,
  });

  // Fit position neatly to each car's rear trunk/roof edge (local to vehicle body!)
  let zPos = -len * 0.42;
  let baseY = 0.66;
  let pylonH = 0.32;
  if (spec.id === 'sterrato') {
    // Matches scaled Ferrari 458 GLB rear deck height (offsetY includes bodyLift!)
    zPos = -len * 0.405;
    baseY = 0.56;
    pylonH = 0.34;
  } else if (isCoupe) {
    zPos = -len * 0.43;
    baseY = 0.52;
    pylonH = 0.36;
  } else if (isThar) {
    zPos = -len * 0.42;
    baseY = 1.48;
    pylonH = 0.22;
  }

  // Main angled aero blade
  const blade = new THREE.Mesh(new THREE.BoxGeometry(w, 0.055, 0.34), wingMat);
  blade.position.set(0, baseY + pylonH, zPos);
  blade.rotation.x = 0.14;
  blade.castShadow = false;
  grp.add(blade);

  // Thin crisp rear trailing lip
  const gurney = new THREE.Mesh(new THREE.BoxGeometry(w, 0.035, 0.05), accentMat);
  gurney.position.set(0, baseY + pylonH + 0.03, zPos - 0.16);
  grp.add(gurney);

  // Twin vertical mounting struts
  [-w * 0.26, w * 0.26].forEach((px) => {
    const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.055, pylonH + 0.04, 0.16), wingMat);
    pylon.position.set(px, baseY + pylonH * 0.5, zPos + 0.04);
    pylon.rotation.x = -0.18;
    grp.add(pylon);
  });

  // Side aero endplates
  [-w * 0.5, w * 0.5].forEach((ex) => {
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.22, 0.42), wingMat);
    plate.position.set(ex, baseY + pylonH + 0.01, zPos - 0.02);
    grp.add(plate);
  });

  return grp;
}

/**
 * Build the open-front "VYARA CUSTOM GARAGE" bay safely off NH-53 near Vyara City Market.
 */
export function buildCustomGarageBay(scene, nightMaterials = [], nightLights = []) {
  const cg = WORLD_CONFIG.landmarks.customGarage;
  const baseY = sampleHeight(cg.x, cg.z, false);
  const bayW = 14.0; // Z width (generous room for SUVs/trucks)
  const bayD = 12.6; // X depth
  const bayH = 5.8;  // Clear headroom

  const root = new THREE.Group();
  root.name = 'VyaraCustomGarage';
  root.position.set(cg.x, baseY, cg.z);

  const wallMat = new THREE.MeshLambertMaterial({ color: 0x1e293b });
  const accentMat = new THREE.MeshLambertMaterial({ color: 0x06b6d4 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.45, metalness: 0.65 });
  const roofMat = new THREE.MeshLambertMaterial({ color: 0x0f172a });
  const ledMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe });

  // Smooth concrete driveway apron linking East opening (+X) to NH-53 West shoulder (x = 171)
  const apronMat = new THREE.MeshLambertMaterial({ color: 0x3b424c });
  const apron = new THREE.Mesh(new THREE.BoxGeometry(22, 0.14, bayW + 1.2), apronMat);
  apron.position.set(bayD * 0.5 + 8.5, 0.04, 0);
  apron.receiveShadow = true;
  root.add(apron);

  // Subtle dashed cyan entry guide lines on apron
  const guideMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.65 });
  [-3.2, 3.2].forEach((gz) => {
    const line = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.03, 0.22), guideMat);
    line.position.set(bayD * 0.5 + 5.0, 0.13, gz);
    root.add(line);
  });

  // Checkered showroom workshop floor slab inside the bay
  const floorMat = new THREE.MeshStandardMaterial({
    map: createCheckeredFloorTexture(),
    roughness: 0.42,
    metalness: 0.12,
  });
  const floor = new THREE.Mesh(new THREE.BoxGeometry(bayD, 0.16, bayW), floorMat);
  floor.position.set(0, 0.08, 0);
  floor.receiveShadow = true;
  root.add(floor);

  // Back wall (-X), North wall (-Z), South wall (+Z) — East (+X) stays WIDE OPEN!
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(0.65, bayH, bayW), wallMat);
  backWall.position.set(-bayD * 0.5 + 0.32, bayH * 0.5, 0);
  backWall.receiveShadow = true;
  root.add(backWall);

  [-bayW * 0.5 + 0.32, bayW * 0.5 - 0.32].forEach((wz) => {
    const sideWall = new THREE.Mesh(new THREE.BoxGeometry(bayD, bayH, 0.65), wallMat);
    sideWall.position.set(0, bayH * 0.5, wz);
    sideWall.receiveShadow = true;
    root.add(sideWall);

    // Sleek cyan interior wall accent stripe
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(bayD - 1.2, 0.22, 0.7), accentMat);
    stripe.position.set(0, 1.35, wz);
    root.add(stripe);
  });

  // Front steel portal columns & roof slab
  [-bayW * 0.5 + 0.4, bayW * 0.5 - 0.4].forEach((cz) => {
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.7, bayH, 0.7), steelMat);
    col.position.set(bayD * 0.5 - 0.35, bayH * 0.5, cz);
    root.add(col);
  });

  const roof = new THREE.Mesh(new THREE.BoxGeometry(bayD + 1.8, 0.55, bayW + 1.0), roofMat);
  roof.position.set(0.6, bayH + 0.25, 0);
  roof.castShadow = true;
  root.add(roof);

  // Overhead "VYARA CUSTOM GARAGE" glowing fascia signboard facing East (+X toward NH-53!)
  const signTex = createGarageSignTexture();
  const signMat = new THREE.MeshStandardMaterial({
    map: signTex,
    roughness: 0.32,
    emissive: 0x0e7490,
    emissiveMap: signTex,
    emissiveIntensity: 0.45,
  });
  nightMaterials.push({ mat: signMat, day: 0.38, night: 1.05 });
  const signBoard = new THREE.Mesh(new THREE.BoxGeometry(0.26, 2.35, bayW - 1.4), signMat);
  signBoard.position.set(bayD * 0.5 + 1.25, bayH + 1.15, 0);
  root.add(signBoard);

  // Ceiling LED tube light bars (ultra-light emissive look!)
  [-3.2, 0, 3.2].forEach((lx) => {
    [-3.6, 3.6].forEach((lz) => {
      const tube = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, 3.8), ledMat);
      tube.position.set(lx, bayH - 0.06, lz);
      root.add(tube);
    });
  });

  // Single soft non-shadow interior PointLight for showroom pop on car paint & metallic rims
  const bayLight = new THREE.PointLight(0xe0f2fe, 2.8, 28, 1.25);
  bayLight.position.set(1.5, bayH - 0.9, 0);
  root.add(bayLight);
  nightLights.push({ light: bayLight, nightIntensity: 5.2, baseDay: 2.8 });

  // Clean lightweight workshop props tucked right against the back wall (-X)
  const cabMat = new THREE.MeshLambertMaterial({ color: 0xdc2626 });
  const cabinet = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.55, 2.4), cabMat);
  cabinet.position.set(-bayD * 0.5 + 1.35, 0.92, -4.4);
  root.add(cabinet);

  const tireMat = new THREE.MeshLambertMaterial({ color: 0x18181b });
  for (let i = 0; i < 3; i++) {
    const t = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.34, 12), tireMat);
    t.position.set(-bayD * 0.5 + 1.3, 0.33 + i * 0.35, 4.6);
    root.add(t);
  }

  // Glowing pulsing Cyan Ground Marker Ring centered at (markerX, markerZ)
  const ringGeo = new THREE.RingGeometry(3.8, 4.55, 36);
  ringGeo.rotateX(-Math.PI / 2);
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0x22d3ee,
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const markerRing = new THREE.Mesh(ringGeo, ringMat);
  markerRing.position.set(cg.markerX - cg.x, 0.21, cg.markerZ - cg.z);
  root.add(markerRing);

  const padGeo = new THREE.CircleGeometry(3.8, 28);
  padGeo.rotateX(-Math.PI / 2);
  const padMat = new THREE.MeshBasicMaterial({
    color: 0x06b6d4,
    transparent: true,
    opacity: 0.16,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const markerPad = new THREE.Mesh(padGeo, padMat);
  markerPad.position.set(cg.markerX - cg.x, 0.19, cg.markerZ - cg.z);
  root.add(markerPad);

  // Subtle floating "G" badge sprite above front bay entrance? Lightweight cylinder beacon on front roof corner!
  const beaconMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.72 });
  const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), beaconMat);
  beacon.position.set(bayD * 0.5 + 1.25, bayH + 3.15, 0);
  root.add(beacon);

  scene.add(root);

  // Solid colliders for BACK and NORTH/SOUTH walls ONLY (East front +X stays wide open!)
  const colliders = [
    { type: 'box', x: cg.x - bayD * 0.5 + 0.35, z: cg.z, hw: 0.65, hl: bayW * 0.5 },
    { type: 'box', x: cg.x, z: cg.z - bayW * 0.5 + 0.35, hw: bayD * 0.5, hl: 0.65 },
    { type: 'box', x: cg.x, z: cg.z + bayW * 0.5 - 0.35, hw: bayD * 0.5, hl: 0.65 },
  ];

  return {
    root,
    colliders,
    baseY,
    markerRing,
    markerPad,
    bayLight,
    beacon,
    update(timeSec, nightFactor = 0, inGarage = false) {
      const pulse = 0.94 + Math.sin(timeSec * 3.4) * 0.08;
      markerRing.scale.setScalar(pulse);
      ringMat.opacity = inGarage ? 0.35 : (0.68 + Math.sin(timeSec * 3.4) * 0.22);
      padMat.opacity = inGarage ? 0.08 : 0.18;
      beacon.rotation.y = timeSec * 1.6;
      beacon.position.y = bayH + 3.15 + Math.sin(timeSec * 2.5) * 0.25;
      bayLight.intensity = inGarage ? 6.2 : (2.6 + nightFactor * 2.8);
    },
  };
}

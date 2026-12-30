// Reusable Pure Three.js Factory for Indian Two-Wheelers, SUVs, Tempos, Tractors & Bike Parking Bays
// Zero external .glb / .mp3 / physics-lib downloads — shared geometries/materials for smooth mobile APK FPS!
import * as THREE from 'three';
import { sampleHeight } from './terrain.js';
import { createLicensePlateTexture, createHazardStripeTexture } from './textures.js';
import { cloneHumanNpcInstance } from './modelLoader.js';

const HELMET_COLORS = [0x111827, 0xf8fafc, 0x2563eb, 0xdc2626, 0xeab308, 0x0f766e];
const BAG_COLORS = [0x1e293b, 0x7c2d12, 0x1d4ed8, 0x3f6212, 0x4c1d95];
const RIDER_TINTS = [0x3b82f6, 0x15803d, 0xf97316, 0x475569, 0x991b1b, 0xf59e0b, 0x0f766e, 0xe2e8f0];

const _axX = new THREE.Vector3(1, 0, 0);
const _axZ = new THREE.Vector3(0, 0, 1);
const _qA = new THREE.Quaternion();
const _qB = new THREE.Quaternion();
const _qTarget = new THREE.Quaternion();

// Shared low-poly material & geometry pool (prevents GPU bloat on Android WebViews)
const shared = {
  ready: false,
  tireMat: null,
  rimMat: null,
  chromeMat: null,
  darkMat: null,
  seatMat: null,
  glassMat: null,
  hazardTex: null,
  skinMat: null,
  helmetGeo: null,
  bagGeo: null,
  bikeWheelTireGeo: null,
  bikeWheelRimGeo: null,
  scootyWheelTireGeo: null,
  scootyWheelRimGeo: null,
  cycleWheelGeo: null,
};

function ensureShared() {
  if (shared.ready) return;
  shared.tireMat = new THREE.MeshStandardMaterial({ color: 0x16181c, roughness: 0.9 });
  shared.rimMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.26, metalness: 0.78 });
  shared.chromeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.16, metalness: 0.92 });
  shared.darkMat = new THREE.MeshStandardMaterial({ color: 0x1e2228, roughness: 0.78, metalness: 0.2 });
  shared.seatMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.88 });
  shared.glassMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.12, metalness: 0.68, transparent: true, opacity: 0.72 });
  shared.skinMat = new THREE.MeshStandardMaterial({ color: 0xc68652, roughness: 0.86, metalness: 0.0 });
  shared.hazardTex = createHazardStripeTexture();
  shared.helmetGeo = new THREE.SphereGeometry(0.145, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.68);
  shared.bagGeo = new THREE.BoxGeometry(0.28, 0.34, 0.16);
  shared.bikeWheelTireGeo = new THREE.TorusGeometry(0.27, 0.055, 7, 14).rotateY(Math.PI / 2);
  shared.bikeWheelRimGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.055, 10).rotateZ(Math.PI / 2);
  shared.scootyWheelTireGeo = new THREE.TorusGeometry(0.18, 0.048, 7, 12).rotateY(Math.PI / 2);
  shared.scootyWheelRimGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.05, 8).rotateZ(Math.PI / 2);
  shared.cycleWheelGeo = new THREE.TorusGeometry(0.32, 0.024, 6, 14).rotateY(Math.PI / 2);
  shared.ready = true;
}

function makeSimpleWheel(radius, width, rimColor = 0xcbd5e1, spokeCount = 5) {
  ensureShared();
  const spin = new THREE.Group();
  const tire = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius, width, 12).rotateZ(Math.PI / 2),
    shared.tireMat
  );
  spin.add(tire);
  const rimMat = rimColor === 0xcbd5e1
    ? shared.rimMat
    : new THREE.MeshStandardMaterial({ color: rimColor, roughness: 0.28, metalness: 0.72 });
  const rim = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.56, radius * 0.56, width + 0.02, 10).rotateZ(Math.PI / 2),
    rimMat
  );
  spin.add(rim);
  for (let i = 0; i < spokeCount; i++) {
    const sp = new THREE.Mesh(new THREE.BoxGeometry(width + 0.03, radius * 0.94, 0.045), rimMat);
    sp.rotation.x = (i / spokeCount) * Math.PI;
    spin.add(sp);
  }
  return spin;
}

function makeBikeWheel(isScooty = false, rimColor = 0xcbd5e1) {
  ensureShared();
  const spin = new THREE.Group();
  const tire = new THREE.Mesh(isScooty ? shared.scootyWheelTireGeo : shared.bikeWheelTireGeo, shared.tireMat);
  spin.add(tire);
  const rimMat = rimColor === 0xcbd5e1
    ? shared.rimMat
    : new THREE.MeshStandardMaterial({ color: rimColor, roughness: 0.28, metalness: 0.74 });
  const r = isScooty ? 0.14 : 0.22;
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.28, r * 0.28, 0.08, 8).rotateZ(Math.PI / 2), rimMat);
  spin.add(hub);
  const spokes = isScooty ? 4 : 5;
  for (let i = 0; i < spokes; i++) {
    const sp = new THREE.Mesh(new THREE.BoxGeometry(0.035, r * 1.9, 0.028), rimMat);
    sp.rotation.x = (i / spokes) * Math.PI;
    spin.add(sp);
  }
  return spin;
}

function makePerVehicleBrakeMat(tailMat) {
  const mat = new THREE.MeshStandardMaterial({
    color: 0x991b1b,
    emissive: 0xef4444,
    emissiveIntensity: tailMat?.emissiveIntensity ?? 0.5,
    roughness: 0.2,
  });
  return mat;
}

function makeHelmetMesh(colorHex) {
  ensureShared();
  const g = new THREE.Group();
  const dome = new THREE.Mesh(
    shared.helmetGeo,
    new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.2, metalness: 0.35 })
  );
  const visor = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.068, 0.12),
    shared.glassMat
  );
  visor.position.set(0, 0.01, 0.085);
  g.add(dome, visor);
  return g;
}

export function makePlaceholderRider(opts = {}) {
  ensureShared();
  const {
    helmetColor = HELMET_COLORS[0],
    jacketColor = RIDER_TINTS[0],
    hasBag = false,
    isScooty = false,
    isCycle = false,
    isPillion = false,
    noHelmet = false,
  } = opts;
  const g = new THREE.Group();
  const shirtMat = new THREE.MeshStandardMaterial({ color: jacketColor, roughness: 0.82, metalness: 0.0 });
  const pantMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.88, metalness: 0.0 });

  // Torso leaning gently toward handlebars
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.44, 0.21), shirtMat);
  torso.position.set(0, 0.32, isPillion ? -0.02 : 0.05);
  torso.rotation.x = isPillion ? 0.08 : (isCycle ? 0.36 : isScooty ? 0.1 : 0.24);
  g.add(torso);

  // Arms reaching forward to handlebars (or waist/grab-rail for pillion)
  const armLen = isPillion ? 0.26 : (isScooty ? 0.34 : 0.40);
  [-0.19, 0.19].forEach((ax) => {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.09, armLen, 0.09), shirtMat);
    arm.position.set(ax, isPillion ? 0.29 : 0.37, isPillion ? 0.08 : 0.22);
    arm.rotation.x = isPillion ? 0.65 : (isScooty ? 1.15 : 1.04);
    g.add(arm);
  });

  // Legs bent comfortably onto footpegs / footboard (never dragging underground!)
  const legSpread = isScooty ? 0.11 : 0.15;
  [-legSpread, legSpread].forEach((lx) => {
    const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.115, 0.30), pantMat);
    thigh.position.set(lx, 0.07, 0.13);
    thigh.rotation.x = isScooty ? 0.18 : 0.32;
    const shin = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.30, 0.10), pantMat);
    shin.position.set(lx, -0.11, isScooty ? 0.25 : 0.19);
    shin.rotation.x = isScooty ? -0.08 : -0.25;
    g.add(thigh, shin);
  });

  // Head + glossy half-sphere helmet (except some slow village cyclists!)
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.115, 8, 8), shared.skinMat);
  head.position.set(0, 0.63, isPillion ? -0.03 : (isCycle ? 0.12 : 0.09));
  g.add(head);
  if (!noHelmet) {
    const helm = makeHelmetMesh(helmetColor);
    helm.position.set(0, 0.64, isPillion ? -0.03 : (isCycle ? 0.12 : 0.09));
    g.add(helm);
  }

  // Optional worker backpack / tiffin bag
  if (hasBag) {
    const bag = new THREE.Mesh(
      shared.bagGeo,
      new THREE.MeshStandardMaterial({ color: BAG_COLORS[Math.floor(Math.random() * BAG_COLORS.length)], roughness: 0.85 })
    );
    bag.position.set(0, 0.33, -0.14);
    bag.rotation.x = isPillion ? 0.08 : 0.2;
    g.add(bag);
  }

  g.userData.isPlaceholderRider = true;
  return g;
}

/**
 * Safely pose a cloned Avaturn/Mixamo humanoid GLB onto a motorcycle or scooty.
 * Wrapped inside try/catch with bone-existence checks so missing bones never crash!
 */
export function applyBikeRiderBonePose(npc, opts = {}) {
  try {
    const { isScooty = false, isPillion = false, isCycle = false } = opts;
    const b = npc.bones;
    const r = npc.boneRest;
    if (!b || !r) return;
    const setQ = (key, qLocal) => {
      if (!b[key] || !r[key]?.quat) return;
      _qTarget.copy(r[key].quat).multiply(qLocal);
      b[key].quaternion.copy(_qTarget);
    };
    const spreadZ = isScooty ? 0.12 : 0.28;
    if (b.leftHip) {
      _qA.setFromAxisAngle(_axX, isScooty ? 1.38 : 1.24);
      _qB.setFromAxisAngle(_axZ, -spreadZ);
      _qA.multiply(_qB);
      setQ('leftHip', _qA);
    }
    if (b.rightHip) {
      _qA.setFromAxisAngle(_axX, isScooty ? 1.38 : 1.24);
      _qB.setFromAxisAngle(_axZ, spreadZ);
      _qA.multiply(_qB);
      setQ('rightHip', _qA);
    }
    if (b.leftKnee) { _qA.setFromAxisAngle(_axX, isScooty ? -1.42 : -1.58); setQ('leftKnee', _qA); }
    if (b.rightKnee) { _qA.setFromAxisAngle(_axX, isScooty ? -1.42 : -1.58); setQ('rightKnee', _qA); }
    if (b.spine) {
      _qA.setFromAxisAngle(_axX, isPillion ? 0.08 : (isCycle ? 0.32 : isScooty ? 0.10 : 0.24));
      setQ('spine', _qA);
    }
    const armPitch = isPillion ? 1.24 : (isScooty ? 1.30 : 1.26);
    const armFwd = isPillion ? 0.36 : (isScooty ? 0.56 : 0.66);
    const elbowBend = isPillion ? 0.58 : (isScooty ? 0.42 : 0.34);
    if (b.leftShoulder) {
      _qA.setFromAxisAngle(_axX, armPitch);
      _qB.setFromAxisAngle(_axZ, armFwd);
      _qA.multiply(_qB);
      setQ('leftShoulder', _qA);
    }
    if (b.rightShoulder) {
      _qA.setFromAxisAngle(_axX, armPitch);
      _qB.setFromAxisAngle(_axZ, -armFwd);
      _qA.multiply(_qB);
      setQ('rightShoulder', _qA);
    }
    if (b.leftElbow) { _qA.setFromAxisAngle(_axZ, elbowBend); setQ('leftElbow', _qA); }
    if (b.rightElbow) { _qA.setFromAxisAngle(_axZ, -elbowBend); setQ('rightElbow', _qA); }
    if (b.hips && r.hips?.pos) {
      if (npc.hipMode === 'mixamo-cm') b.hips.position.z = r.hips.pos.z + 36;
      else b.hips.position.y = r.hips.pos.y - 0.38;
    }
    if (npc.idleAction) npc.idleAction.enabled = false;
  } catch { /* Safe graceful fallback */ }
}

/**
 * Upgrade a placeholder rider anchor in-place using the already-cached human GLB (SkeletonUtils.clone).
 */
export function upgradeAnchorWithGLBRider(anchor, template, opts = {}) {
  if (!anchor || !template || anchor.userData.glbUpgraded) return false;
  try {
    const {
      clothingTint = RIDER_TINTS[0],
      helmetColor = HELMET_COLORS[0],
      isScooty = false,
      isCycle = false,
      isPillion = false,
      hasBag = false,
      noHelmet = false,
    } = opts;
    const inst = cloneHumanNpcInstance(template, {
      scaleMul: 0.94,
      clothingTint,
      hairTint: 0x1a1512,
      timeOffset: Math.random() * 4,
    });
    const wrap = new THREE.Group();
    wrap.position.set(0, -0.56, 0);
    wrap.add(inst.root);
    applyBikeRiderBonePose(inst, { isScooty, isPillion, isCycle });
    if (!noHelmet) {
      const helm = makeHelmetMesh(helmetColor);
      helm.position.set(0, 1.18, isPillion ? -0.02 : (isCycle ? 0.14 : 0.10));
      wrap.add(helm);
    }
    if (hasBag) {
      const bag = new THREE.Mesh(shared.bagGeo, new THREE.MeshStandardMaterial({ color: BAG_COLORS[0], roughness: 0.86 }));
      bag.position.set(0, 0.88, -0.18);
      bag.rotation.x = 0.22;
      wrap.add(bag);
    }
    // Remove placeholder children and swap cleanly
    for (let i = anchor.children.length - 1; i >= 0; i--) {
      if (anchor.children[i].userData?.isPlaceholderRider) {
        anchor.remove(anchor.children[i]);
      }
    }
    anchor.add(wrap);
    anchor.userData.glbUpgraded = true;
    return true;
  } catch {
    return false;
  }
}

export function makeMotorcycleMesh(headMat, tailMat, colorHex = 0xdc2626, opts = {}) {
  ensureShared();
  const {
    sportStyle = false,
    hasRider = true,
    helmetColor = HELMET_COLORS[0],
    riderTint = RIDER_TINTS[0],
    hasPillion = false,
    hasBag = false,
    rimColor = 0xcbd5e1,
    isPlayer = false,
  } = opts;

  const root = new THREE.Group();
  const leanGroup = new THREE.Group();
  root.add(leanGroup);

  const spinWheels = [];
  const paintMat = new THREE.MeshPhysicalMaterial({
    color: colorHex,
    roughness: sportStyle || isPlayer ? 0.22 : 0.32,
    metalness: sportStyle || isPlayer ? 0.62 : 0.42,
    clearcoat: sportStyle || isPlayer ? 0.9 : 0.55,
    clearcoatRoughness: 0.06,
  });
  const brakeMat = makePerVehicleBrakeMat(tailMat);

  // Twin alloy wheels (front z=+0.72, rear z=-0.68, radius ~0.325)
  const fWheel = makeBikeWheel(false, rimColor);
  const forkPivot = new THREE.Group();
  forkPivot.position.set(0, 0.325, 0.70);
  forkPivot.add(fWheel);
  leanGroup.add(forkPivot);
  spinWheels.push({ mesh: fWheel, r: 0.325 });

  const rWheel = makeBikeWheel(false, rimColor);
  rWheel.position.set(0, 0.325, -0.68);
  leanGroup.add(rWheel);
  spinWheels.push({ mesh: rWheel, r: 0.325 });

  // Engine block & frame cradle
  const engine = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.32, 0.48), shared.darkMat);
  engine.position.set(0, 0.42, 0.05);
  engine.castShadow = true;
  leanGroup.add(engine);

  // Sculpted fuel tank (commuter vs aggressive sport fairing!)
  const tank = new THREE.Mesh(new THREE.BoxGeometry(sportStyle ? 0.36 : 0.30, 0.24, 0.58), paintMat);
  tank.position.set(0, 0.78, 0.16);
  tank.rotation.x = sportStyle ? -0.14 : -0.06;
  tank.castShadow = true;
  leanGroup.add(tank);

  // Side fairing panels for sport bikes
  if (sportStyle) {
    [-0.18, 0.18].forEach((sx) => {
      const fPanel = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.38, 0.64), paintMat);
      fPanel.position.set(sx, 0.60, 0.36);
      fPanel.rotation.x = -0.22;
      leanGroup.add(fPanel);
    });
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.24, 0.06), shared.glassMat);
    visor.position.set(0, 1.00, 0.68);
    visor.rotation.x = -0.58;
    leanGroup.add(visor);
  }

  // Long cushioned seat (stepped up slightly for sport bikes!)
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.11, 0.78), shared.seatMat);
  seat.position.set(0, 0.70, -0.34);
  if (sportStyle) seat.rotation.x = 0.09;
  leanGroup.add(seat);

  // Tail cowl & bright brake light
  const tailCowl = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.32), paintMat);
  tailCowl.position.set(0, sportStyle ? 0.80 : 0.72, -0.78);
  tailCowl.rotation.x = sportStyle ? 0.18 : 0.06;
  const tailLamp = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.07, 0.05), brakeMat);
  tailLamp.position.set(0, sportStyle ? 0.81 : 0.72, -0.95);
  leanGroup.add(tailCowl, tailLamp);

  // Chrome exhaust muffler on right side
  const muffler = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.048, 0.74, 8).rotateX(Math.PI / 2), shared.chromeMat);
  muffler.position.set(-0.20, 0.36, -0.44);
  muffler.rotation.x = -0.14;
  leanGroup.add(muffler);

  // Mudguards
  const fGuard = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.06, 0.44), paintMat);
  fGuard.position.set(0, 0.30, 0.02);
  forkPivot.add(fGuard);
  const rGuard = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.06, 0.34), shared.darkMat);
  rGuard.position.set(0, 0.56, -0.82);
  rGuard.rotation.x = 0.48;
  leanGroup.add(rGuard);

  // Front forks, handlebar, grips & mirrors (steers with forkPivot!)
  [-0.10, 0.10].forEach((fx) => {
    const fork = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.68, 6), shared.chromeMat);
    fork.position.set(fx, 0.31, -0.12);
    fork.rotation.x = -0.34;
    forkPivot.add(fork);
  });
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.72, 6).rotateZ(Math.PI / 2), shared.darkMat);
  bar.position.set(0, 0.61, -0.24);
  forkPivot.add(bar);
  [-0.30, 0.30].forEach((mx) => {
    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.14, 5), shared.darkMat);
    stalk.position.set(mx, 0.70, -0.22);
    const mir = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.055, 0.025), shared.chromeMat);
    mir.position.set(mx * 1.12, 0.76, -0.22);
    forkPivot.add(stalk, mir);
  });

  // Headlamp cowl & glowing lens
  const headCowl = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.20), paintMat);
  headCowl.position.set(0, 0.55, -0.05);
  const headLens = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.05, 10).rotateX(Math.PI / 2), headMat);
  headLens.position.set(0, 0.55, 0.06);
  forkPivot.add(headCowl, headLens);

  // Rider & optional pillion anchor groups
  const riderAnchor = new THREE.Group();
  riderAnchor.position.set(0, 0.72, -0.14);
  leanGroup.add(riderAnchor);
  if (hasRider) {
    riderAnchor.add(makePlaceholderRider({ helmetColor, jacketColor: riderTint, hasBag, isScooty: false }));
  }

  let pillionAnchor = null;
  if (hasPillion) {
    pillionAnchor = new THREE.Group();
    pillionAnchor.position.set(0, sportStyle ? 0.80 : 0.74, -0.56);
    pillionAnchor.add(makePlaceholderRider({
      helmetColor: HELMET_COLORS[(Math.floor(Math.random() * HELMET_COLORS.length))],
      jacketColor: RIDER_TINTS[(Math.floor(Math.random() * RIDER_TINTS.length))],
      isPillion: true,
      isScooty: false,
    }));
    leanGroup.add(pillionAnchor);
  }

  return {
    mesh: root,
    leanGroup,
    forkPivot,
    paintMat,
    brakeMat,
    spinWheels,
    riderAnchor,
    pillionAnchor,
    radius: 1.05,
    halfWidth: 0.45,
    halfLength: 1.05,
    length: 2.1,
    width: 0.9,
    height: 1.45,
  };
}

export function makeScootyMesh(headMat, tailMat, colorHex = 0xf1f5f9, opts = {}) {
  ensureShared();
  const {
    hasRider = true,
    helmetColor = HELMET_COLORS[1],
    riderTint = RIDER_TINTS[2],
    hasPillion = false,
    hasBag = false,
  } = opts;

  const root = new THREE.Group();
  const leanGroup = new THREE.Group();
  root.add(leanGroup);

  const spinWheels = [];
  const paintMat = new THREE.MeshPhysicalMaterial({
    color: colorHex,
    roughness: 0.28,
    metalness: 0.25,
    clearcoat: 0.7,
    clearcoatRoughness: 0.08,
  });
  const brakeMat = makePerVehicleBrakeMat(tailMat);

  // Small scooty wheels
  const fWheel = makeBikeWheel(true, 0x94a3b8);
  const forkPivot = new THREE.Group();
  forkPivot.position.set(0, 0.228, 0.62);
  forkPivot.add(fWheel);
  leanGroup.add(forkPivot);
  spinWheels.push({ mesh: fWheel, r: 0.228 });

  const rWheel = makeBikeWheel(true, 0x94a3b8);
  rWheel.position.set(0, 0.228, -0.56);
  leanGroup.add(rWheel);
  spinWheels.push({ mesh: rWheel, r: 0.228 });

  // Flat step-through footboard
  const floor = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.08, 0.62), shared.darkMat);
  floor.position.set(0, 0.26, 0.14);
  leanGroup.add(floor);

  // Front apron body
  const apron = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.68, 0.24), paintMat);
  apron.position.set(0, 0.60, 0.50);
  apron.rotation.x = -0.18;
  apron.castShadow = true;
  leanGroup.add(apron);

  // Wide rear body panel & seat
  const rearBody = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.44, 0.78), paintMat);
  rearBody.position.set(0, 0.48, -0.34);
  rearBody.castShadow = true;
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.12, 0.72), shared.seatMat);
  seat.position.set(0, 0.72, -0.28);
  const tailLamp = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.09, 0.05), brakeMat);
  tailLamp.position.set(0, 0.60, -0.74);
  leanGroup.add(rearBody, seat, tailLamp);

  // Steering column, cowl & glowing headlamp
  const bar = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.055, 0.07), shared.darkMat);
  bar.position.set(0, 0.76, -0.14);
  const cowl = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.18, 0.18), paintMat);
  cowl.position.set(0, 0.76, -0.06);
  const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.09, 0.05), headMat);
  lamp.position.set(0, 0.76, 0.04);
  forkPivot.add(bar, cowl, lamp);

  // Side mirrors
  [-0.28, 0.28].forEach((mx) => {
    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.12, 5), shared.darkMat);
    stalk.position.set(mx, 0.84, -0.14);
    const mir = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.055, 0.025), shared.chromeMat);
    mir.position.set(mx * 1.12, 0.90, -0.14);
    forkPivot.add(stalk, mir);
  });

  const riderAnchor = new THREE.Group();
  riderAnchor.position.set(0, 0.74, -0.08);
  leanGroup.add(riderAnchor);
  if (hasRider) {
    riderAnchor.add(makePlaceholderRider({ helmetColor, jacketColor: riderTint, hasBag, isScooty: true }));
  }

  let pillionAnchor = null;
  if (hasPillion) {
    pillionAnchor = new THREE.Group();
    pillionAnchor.position.set(0, 0.74, -0.48);
    pillionAnchor.add(makePlaceholderRider({
      helmetColor: HELMET_COLORS[2],
      jacketColor: RIDER_TINTS[5],
      isPillion: true,
      isScooty: true,
    }));
    leanGroup.add(pillionAnchor);
  }

  return {
    mesh: root,
    leanGroup,
    forkPivot,
    paintMat,
    brakeMat,
    spinWheels,
    riderAnchor,
    pillionAnchor,
    radius: 0.98,
    halfWidth: 0.44,
    halfLength: 0.98,
    length: 1.96,
    width: 0.88,
    height: 1.4,
  };
}

export function makeBicycleMesh(colorHex = 0x0f766e) {
  ensureShared();
  const root = new THREE.Group();
  const leanGroup = new THREE.Group();
  root.add(leanGroup);
  const spinWheels = [];
  const frameMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.45, metalness: 0.55 });

  const fWheel = new THREE.Group();
  fWheel.add(new THREE.Mesh(shared.cycleWheelGeo, shared.tireMat));
  fWheel.position.set(0, 0.34, 0.58);
  const rWheel = new THREE.Group();
  rWheel.add(new THREE.Mesh(shared.cycleWheelGeo, shared.tireMat));
  rWheel.position.set(0, 0.34, -0.56);
  leanGroup.add(fWheel, rWheel);
  spinWheels.push({ mesh: fWheel, r: 0.34 }, { mesh: rWheel, r: 0.34 });

  // Classic tubular Indian roadster bicycle frame
  const topBar = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.72, 6).rotateX(Math.PI / 2), frameMat);
  topBar.position.set(0, 0.68, 0.0);
  const seatTube = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.54, 6), frameMat);
  seatTube.position.set(0, 0.52, -0.18);
  seatTube.rotation.x = 0.24;
  const fork = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.68, 6), frameMat);
  fork.position.set(0, 0.58, 0.44);
  fork.rotation.x = -0.32;
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.54, 6).rotateZ(Math.PI / 2), shared.chromeMat);
  bar.position.set(0, 0.90, 0.36);
  const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.05, 0.22), shared.seatMat);
  saddle.position.set(0, 0.80, -0.24);
  const rack = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.03, 0.38), shared.darkMat);
  rack.position.set(0, 0.70, -0.58);
  leanGroup.add(topBar, seatTube, fork, bar, saddle, rack);

  const riderAnchor = new THREE.Group();
  riderAnchor.position.set(0, 0.80, -0.14);
  riderAnchor.add(makePlaceholderRider({
    noHelmet: true,
    jacketColor: RIDER_TINTS[Math.floor(Math.random() * RIDER_TINTS.length)],
    isCycle: true,
  }));
  leanGroup.add(riderAnchor);

  return {
    mesh: root,
    leanGroup,
    brakeMat: null,
    spinWheels,
    riderAnchor,
    radius: 0.92,
    halfWidth: 0.38,
    halfLength: 0.92,
    length: 1.84,
    width: 0.76,
    height: 1.55,
  };
}

export function makeSuvMesh(headMat, tailMat, colorHex = 0x1e293b, plateNum = 'GJ 26 SU 4410') {
  ensureShared();
  const g = new THREE.Group();
  const spinWheels = [];
  const paintMat = new THREE.MeshPhysicalMaterial({
    color: colorHex,
    roughness: 0.26,
    metalness: 0.45,
    clearcoat: 0.85,
  });
  const brakeMat = makePerVehicleBrakeMat(tailMat);

  // Chunky high-clearance chassis + upright rugged SUV cabin
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.78, 4.25), paintMat);
  body.position.set(0, 0.78, 0);
  body.castShadow = true;
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.80, 0.74, 2.55), paintMat);
  cabin.position.set(0, 1.48, -0.34);
  cabin.castShadow = true;
  const winBand = new THREE.Mesh(new THREE.BoxGeometry(1.83, 0.48, 2.38), shared.glassMat);
  winBand.position.set(0, 1.48, -0.34);
  const roofRails = [-0.72, 0.72].map((rx) => {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, 2.1), shared.chromeMat);
    rail.position.set(rx, 1.89, -0.34);
    return rail;
  });
  const spare = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.24, 12).rotateX(Math.PI / 2), shared.tireMat);
  spare.position.set(0, 1.05, -2.22);
  const grille = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.34, 0.08), shared.chromeMat);
  grille.position.set(0, 0.86, 2.14);
  const frontBump = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.24, 0.20), shared.darkMat);
  frontBump.position.set(0, 0.44, 2.12);
  const rearBump = frontBump.clone();
  rearBump.position.set(0, 0.44, -2.12);
  g.add(body, cabin, winBand, ...roofRails, spare, grille, frontBump, rearBump);

  // Plates
  const plateTex = createLicensePlateTexture(plateNum, false);
  const plateMat = new THREE.MeshStandardMaterial({ map: plateTex, roughness: 0.35 });
  const pf = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.13, 0.03), plateMat);
  pf.position.set(0, 0.46, 2.23);
  const pr = pf.clone();
  pr.position.set(0, 0.46, -2.23);
  pr.rotation.y = Math.PI;
  g.add(pf, pr);

  // Headlights + brake lights
  [-0.72, 0.72].forEach((lx) => {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.16, 0.06), headMat);
    hl.position.set(lx, 0.90, 2.14);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.06), brakeMat);
    tl.position.set(lx, 0.94, -2.14);
    g.add(hl, tl);
  });

  // 4 tall rugged wheels
  [[-0.90, 0.40, 1.32], [0.90, 0.40, 1.32], [-0.90, 0.40, -1.32], [0.90, 0.40, -1.32]].forEach(([x, y, z]) => {
    const w = makeSimpleWheel(0.40, 0.26, 0x334155, 5);
    w.position.set(x, y, z);
    g.add(w);
    spinWheels.push({ mesh: w, r: 0.40 });
  });

  return { mesh: g, brakeMat, spinWheels, radius: 2.2, halfWidth: 0.98, halfLength: 2.2, length: 4.4, width: 1.96, height: 1.95 };
}

export function makeDeliveryTempoMesh(headMat, tailMat, colorHex = 0xf8fafc, plateNum = 'GJ 26 TM 7102') {
  ensureShared();
  const g = new THREE.Group();
  const spinWheels = [];
  const cabMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.36, metalness: 0.18 });
  const bedMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.72 });
  const brakeMat = makePerVehicleBrakeMat(tailMat);

  // Compact "Chhota Hathi" cab
  const cab = new THREE.Mesh(new THREE.BoxGeometry(1.70, 1.48, 1.45), cabMat);
  cab.position.set(0, 1.08, 1.24);
  cab.castShadow = true;
  const wind = new THREE.Mesh(new THREE.BoxGeometry(1.50, 0.56, 0.06), shared.glassMat);
  wind.position.set(0, 1.34, 1.98);
  g.add(cab, wind);

  // Flatbed cargo tray + side rails
  const bedFloor = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.14, 2.75), bedMat);
  bedFloor.position.set(0, 0.58, -0.78);
  const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.58, 2.75), cabMat);
  sideL.position.set(0.84, 0.90, -0.78);
  const sideR = sideL.clone();
  sideR.position.x = -0.84;
  const tailGate = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.58, 0.08), cabMat);
  tailGate.position.set(0, 0.90, -2.12);
  g.add(bedFloor, sideL, sideR, tailGate);

  // Stacked wooden crates & grain sacks in back!
  const crateMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.85 });
  const sackMat = new THREE.MeshStandardMaterial({ color: 0xd6c7a1, roughness: 0.92 });
  const c1 = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.56, 0.88), crateMat);
  c1.position.set(-0.36, 0.92, -0.45);
  const c2 = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.48, 0.72), crateMat);
  c2.position.set(0.38, 0.88, -0.52);
  const s1 = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.42, 0.82), sackMat);
  s1.position.set(0, 0.84, -1.48);
  const s2 = new THREE.Mesh(new THREE.BoxGeometry(1.10, 0.36, 0.68), sackMat);
  s2.position.set(0.06, 1.20, -1.42);
  g.add(c1, c2, s1, s2);

  // Hazard rear strip + plates
  const haz = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.14, 0.08), new THREE.MeshStandardMaterial({ map: shared.hazardTex, roughness: 0.45 }));
  haz.position.set(0, 0.46, -2.14);
  const plateMat = new THREE.MeshStandardMaterial({ map: createLicensePlateTexture(plateNum, true), roughness: 0.35 });
  const pf = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.12, 0.03), plateMat);
  pf.position.set(0, 0.48, 1.98);
  const pr = pf.clone();
  pr.position.set(0, 0.52, -2.18);
  pr.rotation.y = Math.PI;
  g.add(haz, pf, pr);

  // Headlights + brake lights
  [-0.64, 0.64].forEach((lx) => {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.06), headMat);
    hl.position.set(lx, 0.76, 1.98);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.06), brakeMat);
    tl.position.set(lx, 0.58, -2.16);
    g.add(hl, tl);
  });

  [[-0.76, 0.30, 1.26], [0.76, 0.30, 1.26], [-0.76, 0.30, -1.24], [0.76, 0.30, -1.24]].forEach(([x, y, z]) => {
    const w = makeSimpleWheel(0.30, 0.20, 0x94a3b8, 4);
    w.position.set(x, y, z);
    g.add(w);
    spinWheels.push({ mesh: w, r: 0.30 });
  });

  return { mesh: g, brakeMat, spinWheels, radius: 2.1, halfWidth: 0.90, halfLength: 2.15, length: 4.3, width: 1.80, height: 1.9 };
}

export function makeTractorTrolleyMesh(headMat, tailMat, colorHex = 0x15803d, plateNum = 'GJ 26 TR 0918') {
  ensureShared();
  const g = new THREE.Group();
  const spinWheels = [];
  const bodyMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.42, metalness: 0.22 });
  const trolleyMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.68 });
  const sackMat = new THREE.MeshStandardMaterial({ color: 0xd6c7a1, roughness: 0.92 });
  const brakeMat = makePerVehicleBrakeMat(tailMat);

  // Tractor bonnet + vertical exhaust + canopy rollbar + seat
  const bonnet = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.72, 1.65), bodyMat);
  bonnet.position.set(0, 0.98, 2.15);
  bonnet.castShadow = true;
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.34, 2.35), shared.darkMat);
  chassis.position.set(0, 0.64, 1.75);
  const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.05, 6), shared.darkMat);
  exhaust.position.set(0.36, 1.68, 2.45);
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.14, 0.45), shared.seatMat);
  seat.position.set(0, 1.24, 0.88);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.08, 1.18), new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.6 }));
  roof.position.set(0, 2.28, 0.88);
  [[-0.58, 0.45], [0.58, 0.45], [-0.58, 1.3], [0.58, 1.3]].forEach(([px, pz]) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 1.1, 6), shared.darkMat);
    post.position.set(px, 1.72, pz);
    g.add(post);
  });
  g.add(bonnet, chassis, exhaust, seat, roof);

  // Tractor front small wheels + signature huge rear wheels
  [[-0.64, 0.34, 2.68], [0.64, 0.34, 2.68]].forEach(([x, y, z]) => {
    const w = makeSimpleWheel(0.34, 0.18, 0xfacc15, 5);
    w.position.set(x, y, z);
    g.add(w);
    spinWheels.push({ mesh: w, r: 0.34 });
  });
  [[-0.82, 0.62, 1.02], [0.82, 0.62, 1.02]].forEach(([x, y, z]) => {
    const w = makeSimpleWheel(0.62, 0.34, 0xfacc15, 6);
    w.position.set(x, y, z);
    g.add(w);
    spinWheels.push({ mesh: w, r: 0.62 });
  });

  // Simple driver placeholder
  const driver = makePlaceholderRider({ noHelmet: true, jacketColor: 0xf8fafc });
  driver.position.set(0, 1.32, 0.90);
  g.add(driver);

  // Tow bar hitch + Rear Trolley loaded with farm crop sacks!
  const hitch = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 1.35), shared.darkMat);
  hitch.position.set(0, 0.52, -0.02);
  const trolley = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.88, 3.05), trolleyMat);
  trolley.position.set(0, 1.02, -1.96);
  trolley.castShadow = true;
  const load = new THREE.Mesh(new THREE.BoxGeometry(1.80, 0.48, 2.75), sackMat);
  load.position.set(0, 1.56, -1.96);
  const rearHaz = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.16, 0.06), new THREE.MeshStandardMaterial({ map: shared.hazardTex, roughness: 0.45 }));
  rearHaz.position.set(0, 0.66, -3.50);
  g.add(hitch, trolley, load, rearHaz);

  [[-0.92, 0.40, -1.96], [0.92, 0.40, -1.96]].forEach(([x, y, z]) => {
    const w = makeSimpleWheel(0.40, 0.24, 0xfacc15, 5);
    w.position.set(x, y, z);
    g.add(w);
    spinWheels.push({ mesh: w, r: 0.40 });
  });

  [-0.34, 0.34].forEach((lx) => {
    const hl = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.06, 8).rotateX(Math.PI / 2), headMat);
    hl.position.set(lx, 1.02, 2.98);
    g.add(hl);
  });
  [-0.78, 0.78].forEach((lx) => {
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.06), brakeMat);
    tl.position.set(lx, 0.86, -3.50);
    g.add(tl);
  });

  return { mesh: g, brakeMat, spinWheels, radius: 3.25, halfWidth: 1.08, halfLength: 3.35, length: 6.7, width: 2.16, height: 2.35 };
}

// === PAINTED "BIKE PARKING" BAYS (GIDC Main Gate, Vyara Market, Railway Station Square) ===
export const BIKE_PARKING_BAYS = [
  { id: 'bp_gidc', label: 'GIDC Bike Parking', x: 230, z: -61, yaw: 0, slots: 6, slotGap: 1.45 },
  { id: 'bp_market', label: 'Market Bike Parking', x: 92, z: -80, yaw: Math.PI * 0.5, slots: 6, slotGap: 1.45 },
  { id: 'bp_station', label: 'Station Bike Parking', x: 98, z: 14, yaw: 0, slots: 6, slotGap: 1.45 },
];

function makeParkingSignTexture(text) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 96;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#0369a1';
  ctx.fillRect(0, 0, 256, 96);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 6;
  ctx.strokeRect(5, 5, 246, 86);
  ctx.fillStyle = '#facc15';
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('P  BIKE', 128, 34);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillText(text, 128, 68);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildBikeParkingBays(scene) {
  const bayStates = [];
  const asphaltMat = new THREE.MeshStandardMaterial({ color: 0x374151, roughness: 0.92, polygonOffset: true, polygonOffsetFactor: -1 });
  const lineMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc, polygonOffset: true, polygonOffsetFactor: -2 });
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.5, metalness: 0.6 });

  BIKE_PARKING_BAYS.forEach((bay) => {
    const gy = sampleHeight(bay.x, bay.z, false);
    const grp = new THREE.Group();
    grp.position.set(bay.x, gy + 0.04, bay.z);
    grp.rotation.y = bay.yaw;

    const totalW = bay.slots * bay.slotGap + 1.0;
    const pad = new THREE.Mesh(new THREE.PlaneGeometry(totalW, 3.6).rotateX(-Math.PI / 2), asphaltMat);
    grp.add(pad);

    // White parking slot divider lines
    const slotList = [];
    const cosY = Math.cos(bay.yaw);
    const sinY = Math.sin(bay.yaw);
    for (let i = 0; i <= bay.slots; i++) {
      const lx = -totalW * 0.5 + 0.5 + i * bay.slotGap;
      const line = new THREE.Mesh(new THREE.PlaneGeometry(0.11, 2.65).rotateX(-Math.PI / 2), lineMat);
      line.position.set(lx, 0.015, 0);
      grp.add(line);
      if (i < bay.slots) {
        const slotCenterX = lx + bay.slotGap * 0.5;
        const wx = bay.x + slotCenterX * cosY;
        const wz = bay.z - slotCenterX * sinY;
        slotList.push({
          x: wx,
          z: wz,
          y: sampleHeight(wx, wz, false),
          yaw: bay.yaw,
          ownerId: null,
        });
      }
    }

    // Blue & yellow "P BIKE PARKING" signboard
    const signPole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 2.9, 6), poleMat);
    signPole.position.set(totalW * 0.5 - 0.35, 1.45, -1.55);
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(2.1, 0.78, 0.08),
      new THREE.MeshStandardMaterial({ map: makeParkingSignTexture('PARKING'), roughness: 0.4 })
    );
    board.position.set(totalW * 0.5 - 0.35, 2.85, -1.55);
    grp.add(signPole, board);

    scene.add(grp);
    bayStates.push({ ...bay, slots: slotList });
  });

  return bayStates;
}

export function getRandomBikeColor(idx = 0) {
  const palette = [0xdc2626, 0x111827, 0x2563eb, 0x94a3b8, 0x0f766e, 0x7c2d12, 0xf8fafc, 0x64748b];
  return palette[idx % palette.length];
}

export function getRandomScootyColor(idx = 0) {
  const palette = [0xf8fafc, 0x0d9488, 0x64748b, 0x881337, 0xe2e8f0, 0x2563eb];
  return palette[idx % palette.length];
}

export function getRandomHelmetColor(idx = 0) {
  return HELMET_COLORS[idx % HELMET_COLORS.length];
}

export function getRandomRiderTint(idx = 0) {
  return RIDER_TINTS[idx % RIDER_TINTS.length];
}

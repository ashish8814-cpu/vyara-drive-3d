// Living & Working City System for Vyara Drive 3D (60 FPS Mobile-Optimized!)
// - Every active worker/commuter NPC has a registered homeId (H-101, V-12, etc.) & assigned workplace!
// - Live staggered shift state machine (~3.5 min cycle) running immediately from launch:
//   AT_HOME -> WALK_TO_STOP -> WAITING_TRANSIT -> RIDING_BUS/METRO -> ALIGHTING ->
//   WALK_TO_WORK -> WORKING -> WALK_TO_RETURN_STOP -> WALK_HOME
// - Reuses the already-cached Avaturn human GLB via SkeletonUtils.clone (zero external downloads!)
// - Factory workers wear hard hats (yellow/white) & blue/grey coveralls; security/rail staff wear hi-vis vests
// - Visible bus boarding/alighting ("Bus Ma Utre"): 2–3 riders step down & walk to work/home when door opens!
// - Carrying small box props between pallets & dock truck at GIDC Packaging/Textile units
// - Player driving Bus at GIDC Main Gate Bus Stop earns +₹100 shift-drop bonus!
// - Toggleable pooled DOM Worker Info Labels (max 4 nearest NPCs within 22m, default OFF!)
// - Strict 140m distance culling + capped AnimationMixer updates (14 max) for smooth Android WebView FPS
import * as THREE from 'three';
import { WORLD_CONFIG } from './config.js';
import { sampleHeight } from './terrain.js';
import { BUS_STOPS, RAILWAY_STATIONS, METRO_STATIONS, PHATAKS, GIDC_CONFIG } from './transitConfig.js';
import { createShopSignTexture } from './textures.js';
import { LOCAL_MODEL_URLS, loadCachedNpcTemplate, cloneHumanNpcInstance } from './modelLoader.js';
import {
  buildBikeParkingBays,
  makeMotorcycleMesh,
  makeScootyMesh,
  upgradeAnchorWithGLBRider,
  getRandomBikeColor,
  getRandomScootyColor,
  getRandomHelmetColor,
} from './twoWheelers.js';

const CULL_DIST = 145;
const CULL_DIST_SQ = CULL_DIST * CULL_DIST;
const MAX_ACTIVE_MIXERS = 14;
const LABEL_MAX_DIST = 22;
const LABEL_POOL_SIZE = 4;

const _axX = new THREE.Vector3(1, 0, 0);
const _axZ = new THREE.Vector3(0, 0, 1);
const _qA = new THREE.Quaternion();
const _qB = new THREE.Quaternion();
const _qTarget = new THREE.Quaternion();
const _projVec = new THREE.Vector3();

const COMMUTER_TINTS = [0xf8d7a8, 0xb9d8f2, 0xf5b8b8, 0xbfe5c4, 0xf7e39d, 0xd8c2f0, 0xd5ccc4, 0xa8d5d0, 0xffffff];
const FACTORY_COVERALLS = [0x1d4ed8, 0x334155, 0x0f766e, 0x475569, 0x1e40af];
const STAFF_VEST_TINTS = [0xf97316, 0xeab308, 0x84cc16];
const PUMP_TINTS = [0x38bdf8, 0x2563eb];
const HAIR_TINTS = [0x1c1714, 0x2a1f18, 0x161412, 0x3b2a1e];

const INDIAN_NAMES = [
  'Ramesh', 'Hetal', 'Suresh', 'Kiran', 'Mahesh', 'Priya', 'Jignesh', 'Dinesh',
  'Bhavna', 'Raju', 'Paresh', 'Komal', 'Naresh', 'Rekha', 'Alpesh', 'Smita',
  'Vijay', 'Meena', 'Nitin', 'Sejal', 'Harish', 'Kavita', 'Mukesh', 'Geeta',
  'Ashok', 'Neha', 'Sanjay', 'Usha', 'Deepak', 'Pooja', 'Gopal', 'Lata',
  'Prakash', 'Sonal', 'Bharat', 'Rina', 'Manoj', 'Trupti',
];

const STATE_LABELS = {
  AT_HOME: 'At Home',
  WALK_TO_STOP: 'Walking to Stop',
  WAITING_TRANSIT: 'Waiting for Bus',
  RIDING_BUS: 'Riding Bus',
  RIDING_METRO: 'Riding Metro',
  RIDING_BIKE_TO_WORK: 'Riding Bike',
  DISMOUNTING_BIKE: 'Parking Bike',
  RIDING_BIKE_HOME: 'Riding Home',
  ALIGHTING: 'Stepping Out',
  WALK_TO_WORK: 'Going to Work',
  WORKING: 'Working',
  WALK_TO_RETURN_STOP: 'Heading Home',
  WALK_HOME: 'Walking Home',
};

export function applySeatedBonePose(npc) {
  try {
    const b = npc.bones;
    const r = npc.boneRest;
    if (!b || !r) return;
    const setQ = (key, qLocal) => {
      if (!b[key] || !r[key]?.quat) return;
      _qTarget.copy(r[key].quat).multiply(qLocal);
      b[key].quaternion.copy(_qTarget);
    };
    if (b.leftHip) { _qA.setFromAxisAngle(_axX, 1.48); setQ('leftHip', _qA); }
    if (b.rightHip) { _qA.setFromAxisAngle(_axX, 1.48); setQ('rightHip', _qA); }
    if (b.leftKnee) { _qA.setFromAxisAngle(_axX, -1.48); setQ('leftKnee', _qA); }
    if (b.rightKnee) { _qA.setFromAxisAngle(_axX, -1.48); setQ('rightKnee', _qA); }
    if (b.leftShoulder) {
      _qA.setFromAxisAngle(_axX, 1.32); _qB.setFromAxisAngle(_axZ, 0.32); _qA.multiply(_qB);
      setQ('leftShoulder', _qA);
    }
    if (b.rightShoulder) {
      _qA.setFromAxisAngle(_axX, 1.32); _qB.setFromAxisAngle(_axZ, -0.32); _qA.multiply(_qB);
      setQ('rightShoulder', _qA);
    }
    if (b.leftElbow) { _qA.setFromAxisAngle(_axZ, 0.65); setQ('leftElbow', _qA); }
    if (b.rightElbow) { _qA.setFromAxisAngle(_axZ, -0.65); setQ('rightElbow', _qA); }
    if (b.hips && r.hips?.pos) {
      if (npc.hipMode === 'mixamo-cm') b.hips.position.z = r.hips.pos.z + 40;
      else b.hips.position.y = r.hips.pos.y - 0.42;
    }
    if (npc.idleAction) npc.idleAction.enabled = false;
  } catch { /* Safe fallback */ }
}

function applySimpleWalkPose(npc, dt, speed = 1.2) {
  try {
    const b = npc.bones;
    const r = npc.boneRest;
    if (!b || !r || !r.leftShoulder?.quat) return;
    npc.phase += dt * speed * 2.4;
    const swing = Math.sin(npc.phase) * 0.44;
    const lKnee = Math.max(0, -Math.cos(npc.phase)) * 0.4;
    const rKnee = Math.max(0, Math.cos(npc.phase)) * 0.4;
    const setQ = (key, qLocal) => {
      if (!b[key] || !r[key]?.quat) return;
      _qTarget.copy(r[key].quat).multiply(qLocal);
      b[key].quaternion.copy(_qTarget);
    };
    if (b.leftHip) { _qA.setFromAxisAngle(_axX, swing); setQ('leftHip', _qA); }
    if (b.rightHip) { _qA.setFromAxisAngle(_axX, -swing); setQ('rightHip', _qA); }
    if (b.leftKnee) { _qA.setFromAxisAngle(_axX, -lKnee); setQ('leftKnee', _qA); }
    if (b.rightKnee) { _qA.setFromAxisAngle(_axX, -rKnee); setQ('rightKnee', _qA); }
    // Contralateral natural arm swing (+Rz forward left, -Rz forward right)
    if (b.leftShoulder) {
      _qA.setFromAxisAngle(_axX, 1.36); _qB.setFromAxisAngle(_axZ, -swing * 0.65); _qA.multiply(_qB);
      setQ('leftShoulder', _qA);
    }
    if (b.rightShoulder) {
      _qA.setFromAxisAngle(_axX, 1.36); _qB.setFromAxisAngle(_axZ, -swing * 0.65); _qA.multiply(_qB);
      setQ('rightShoulder', _qA);
    }
    if (b.leftElbow) { _qA.setFromAxisAngle(_axZ, 0.28 + Math.max(0, -swing * 0.35)); setQ('leftElbow', _qA); }
    if (b.rightElbow) { _qA.setFromAxisAngle(_axZ, -(0.28 + Math.max(0, swing * 0.35))); setQ('rightElbow', _qA); }
    if (b.hips && r.hips?.pos && npc.hipMode !== 'mixamo-cm') {
      b.hips.position.y = r.hips.pos.y + Math.abs(Math.cos(npc.phase)) * 0.02;
    }
    if (npc.idleAction) npc.idleAction.enabled = false;
  } catch { /* Safe fallback */ }
}

function applyWorkingArmPose(npc, t, mode = 'counter') {
  try {
    const b = npc.bones;
    const r = npc.boneRest;
    if (!b || !r) return;
    const setQ = (key, qLocal) => {
      if (!b[key] || !r[key]?.quat) return;
      _qTarget.copy(r[key].quat).multiply(qLocal);
      b[key].quaternion.copy(_qTarget);
    };
    const fast = mode === 'weld' || mode === 'mechanic';
    const carry = mode === 'carry';
    const sway = Math.sin(t * (fast ? 5.2 : mode === 'farm' ? 2.4 : 1.7) + npc.phase);
    if (mode === 'farm' && b.spine) {
      _qA.setFromAxisAngle(_axX, 0.22 + sway * 0.08);
      setQ('spine', _qA);
    }
    if (b.leftShoulder) {
      _qA.setFromAxisAngle(_axX, carry ? 1.28 : 1.32);
      _qB.setFromAxisAngle(_axZ, carry ? 0.72 : fast ? 0.56 + sway * 0.14 : 0.42 + sway * 0.12);
      _qA.multiply(_qB);
      setQ('leftShoulder', _qA);
    }
    if (b.rightShoulder) {
      _qA.setFromAxisAngle(_axX, carry ? 1.28 : 1.32);
      _qB.setFromAxisAngle(_axZ, carry ? -0.72 : fast ? -(0.66 + sway * 0.24) : -(0.52 - sway * 0.18));
      _qA.multiply(_qB);
      setQ('rightShoulder', _qA);
    }
    if (b.leftElbow) { _qA.setFromAxisAngle(_axZ, carry ? 0.90 : 0.62); setQ('leftElbow', _qA); }
    if (b.rightElbow) { _qA.setFromAxisAngle(_axZ, carry ? -0.90 : -0.78); setQ('rightElbow', _qA); }
    if (npc.idleAction) npc.idleAction.enabled = false;
  } catch { /* Safe fallback */ }
}

function getBusStopById(id) {
  return BUS_STOPS.find((b) => b.id === id) || BUS_STOPS[0];
}

export class LivingHumansManager {
  constructor(scene, trafficManager, nightMaterials, registry = null, opts = {}) {
    this.scene = scene;
    this.traffic = trafficManager;
    this.nightMaterials = nightMaterials || [];
    this.homes = registry?.homes || [];
    this.workplaces = registry?.workplaces || [];
    this.onShiftDropBonus = opts.onShiftDropBonus || null;
    this.gidcUnitCount = opts.gidcUnitCount || 5;
    this.metroBridgeCount = opts.metroBridgeCount || 3;

    this.groups = [];
    this.busStops = [];
    this.railGroups = [];
    this.metroGroups = [];
    this.workers = [];
    this.commuters = []; // ~36 live home->bus/metro/bike->work->home agents!
    this.commuterBikes = []; // 12 personal bikes/scooties parked at homes & painted bike parking bays!
    this.bikeParkingBays = buildBikeParkingBays(this.scene);
    this.busPassengers = [];
    this.gidcDropCooldown = 0;
    this.labelsEnabled = false;
    this.labelPool = [];
    this.ready = false;
    this.seed = 1;

    this.buildBusStopShelters();
    this.buildWorkerLabelPool();
    this.initHumans();
  }

  setWorkerLabelsEnabled(enabled) {
    this.labelsEnabled = !!enabled;
    if (!this.labelsEnabled) {
      this.labelPool.forEach((el) => { el.style.display = 'none'; });
    }
    return this.labelsEnabled;
  }

  buildWorkerLabelPool() {
    let host = document.getElementById('worker-labels-layer');
    if (!host) {
      host = document.createElement('div');
      host.id = 'worker-labels-layer';
      host.className = 'worker-labels-layer';
      document.body.appendChild(host);
    }
    host.innerHTML = '';
    this.labelPool = [];
    for (let i = 0; i < LABEL_POOL_SIZE; i++) {
      const el = document.createElement('div');
      el.className = 'worker-pill';
      el.style.display = 'none';
      host.appendChild(el);
      this.labelPool.push(el);
    }
  }

  nextTint(palette = COMMUTER_TINTS) {
    return palette[this.seed++ % palette.length];
  }

  spawnClone(template, opts = {}) {
    const s = this.seed++;
    const scaleMul = opts.scaleMul ?? (0.92 + ((s * 29) % 100) / 100 * 0.14);
    const inst = cloneHumanNpcInstance(template, {
      scaleMul,
      clothingTint: opts.tint ?? this.nextTint(COMMUTER_TINTS),
      hairTint: HAIR_TINTS[s % HAIR_TINTS.length],
      skinTint: 0xffffff,
      timeOffset: (s * 0.71) % 3.5,
    });
    const holder = new THREE.Group();
    holder.add(inst.root);

    // Optional lightweight hard hat for GIDC factory workers (yellow/white)
    if (opts.hardHat) {
      const hatMat = new THREE.MeshStandardMaterial({
        color: opts.hardHat === 'white' ? 0xf8fafc : 0xfacc15,
        roughness: 0.4,
      });
      const hat = new THREE.Mesh(new THREE.SphereGeometry(0.145, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.56), hatMat);
      hat.position.set(0, 1.66 * scaleMul, 0);
      holder.add(hat);
    }

    // Optional small carried cardboard crate prop for GIDC Packaging/Warehouse workers!
    let crate = null;
    if (opts.workMode === 'carry') {
      crate = new THREE.Mesh(
        new THREE.BoxGeometry(0.46, 0.34, 0.38),
        new THREE.MeshStandardMaterial({ color: 0xb8864b, roughness: 0.9 })
      );
      crate.position.set(0, 1.05 * scaleMul, 0.38);
      holder.add(crate);
    }

    return {
      group: holder,
      root: inst.root,
      crate,
      mixer: inst.mixer,
      idleAction: inst.idleAction,
      bones: inst.bones,
      boneRest: inst.boneRest,
      hipMode: inst.hipMode,
      phase: s * 1.13,
      state: opts.state || 'idle',
      workMode: opts.workMode || 'counter',
      homeX: opts.x || 0,
      homeY: opts.y || 0,
      homeZ: opts.z || 0,
      rotY: opts.rotY || 0,
      timer: 0,
    };
  }

  buildBusStopShelters() {
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.45, metalness: 0.35 });
    const gidcRoofMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.45, metalness: 0.35 });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.45, metalness: 0.7 });
    const backMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.78 });
    const benchMat = new THREE.MeshStandardMaterial({ color: 0x7c4a21, roughness: 0.88 });
    const signTex = createShopSignTexture('BUS STOP', 'GSRTC • VYARA', '#c2410c', '#fde047');
    const gidcSignTex = createShopSignTexture('GIDC MAIN GATE', 'FACTORY BUS STOP', '#0f172a', '#facc15');
    const signMat = new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.4, emissive: 0x7c2d12, emissiveMap: signTex, emissiveIntensity: 0.16 });
    const gidcSignMat = new THREE.MeshStandardMaterial({ map: gidcSignTex, roughness: 0.38, emissive: 0x713f12, emissiveMap: gidcSignTex, emissiveIntensity: 0.2 });
    this.nightMaterials.push({ mat: signMat, day: 0.14, night: 0.85 }, { mat: gidcSignMat, day: 0.16, night: 0.9 });

    BUS_STOPS.forEach((bs) => {
      const gy = sampleHeight(bs.x, bs.z, false);
      const grp = new THREE.Group();
      grp.position.set(bs.x, gy, bs.z);
      grp.rotation.y = bs.rotY;

      const roof = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.22, 2.5), bs.isGidc ? gidcRoofMat : roofMat);
      roof.position.set(0, 2.75, 0);
      roof.castShadow = true;
      const back = new THREE.Mesh(new THREE.BoxGeometry(5.5, 2.1, 0.14), backMat);
      back.position.set(0, 1.35, -1.05);
      const bench = new THREE.Mesh(new THREE.BoxGeometry(3.9, 0.46, 0.65), benchMat);
      bench.position.set(0, 0.35, -0.55);
      [[-2.5, -1.0], [2.5, -1.0], [-2.5, 1.0], [2.5, 1.0]].forEach(([px, pz]) => {
        const p = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.7, 6), steelMat);
        p.position.set(px, 1.35, pz);
        grp.add(p);
      });
      const sign = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.76, 0.12), bs.isGidc ? gidcSignMat : signMat);
      sign.position.set(0, 3.16, 1.18);
      grp.add(roof, back, bench, sign);
      this.scene.add(grp);

      this.busStops.push({
        ...bs,
        gy,
        root: grp,
        waiting: [],
        cooldown: 0,
      });
    });
  }

  async initHumans() {
    const template = await loadCachedNpcTemplate(LOCAL_MODEL_URLS.player, 1.75);
    if (!template) return;
    const yieldFrame = () => new Promise((r) => setTimeout(r, 0));

    // 1. SEATED PASSENGERS INSIDE ALL AI & PLAYER-DRIVABLE BUSES (6 seats per bus!)
    if (this.traffic?.vehicles) {
      const seatCoords = [
        [-0.72, 1.08, 2.1], [0.72, 1.08, 2.1],
        [-0.72, 1.08, 0.4], [0.72, 1.08, 0.4],
        [-0.72, 1.08, -1.3], [0.72, 1.08, -1.3],
      ];
      this.traffic.vehicles.forEach((v) => {
        if (v.type !== 'bus') return;
        const seats = [];
        seatCoords.forEach(([sx, sy, sz], idx) => {
          const isFactory = v.isCommuterBus;
          const npc = this.spawnClone(template, {
            scaleMul: 0.88,
            state: 'seated',
            tint: isFactory ? FACTORY_COVERALLS[idx % FACTORY_COVERALLS.length] : undefined,
            hardHat: isFactory && idx < 4 ? (idx % 3 === 0 ? 'white' : 'yellow') : null,
          });
          npc.group.position.set(sx, sy, sz);
          npc.group.rotation.y = 0;
          applySeatedBonePose(npc);
          const occupied = idx < 5;
          npc.group.visible = occupied;
          v.mesh.add(npc.group);
          seats.push({ npc, occupied });
        });
        this.busPassengers.push({ vehicle: v, seats });
      });
    }
    await yieldFrame();

    // 2. LIVE COMMUTER / WORKER AGENTS (~34 agents with REAL homeId -> bus/metro -> workplace -> home cycle!)
    const startStates = ['WORKING', 'WALK_TO_WORK', 'WAITING_TRANSIT', 'WALK_TO_STOP', 'WALK_TO_RETURN_STOP', 'AT_HOME'];
    const gidcWorkList = this.workplaces.filter((w) => w.workId?.startsWith('gidc_'));
    const otherWorkList = this.workplaces.filter((w) => !w.workId?.startsWith('gidc_'));
    const homePool = this.homes.length > 0 ? this.homes : [{
      homeId: 'H-101', doorPos: { x: 74, y: 0.45, z: 54 }, stopId: 'bs_city', metroId: 'plaza_metro',
    }];

    const totalWorkers = 44;
    const headMatShared = this.traffic?.headMat || new THREE.MeshStandardMaterial({ color: 0xfefce8, emissive: 0xfff3c4, emissiveIntensity: 0.6 });
    const tailMatShared = this.traffic?.tailMat || new THREE.MeshStandardMaterial({ color: 0x991b1b, emissive: 0xef4444, emissiveIntensity: 0.5 });

    const pickOpenParkingSlot = (isGidc, idx) => {
      const bayId = isGidc ? 'bp_gidc' : (idx % 2 === 0 ? 'bp_market' : 'bp_station');
      const bay = this.bikeParkingBays?.find((b) => b.id === bayId) || this.bikeParkingBays?.[0];
      if (!bay) return null;
      const open = bay.slots.find((sl) => !sl.ownerId);
      if (!open) return null;
      open.ownerId = `commuter_${idx}`;
      return { x: open.x, y: open.y, z: open.z, yaw: open.yaw, bayId: bay.id };
    };

    for (let i = 0; i < totalWorkers; i++) {
      const home = homePool[i % homePool.length];
      // 70% of agents work inside the 5 Vyara GIDC Industrial Units!
      const isGidcWorker = i < 24 && gidcWorkList.length > 0;
      const wp = isGidcWorker
        ? gidcWorkList[i % gidcWorkList.length]
        : (otherWorkList[i % Math.max(1, otherWorkList.length)] || gidcWorkList[0] || home);
      const spot = wp.spots?.[i % (wp.spots?.length || 1)] || wp.doorPos;
      const homeStop = getBusStopById(home.stopId);
      const workStop = getBusStopById(wp.stopId || 'bs_gidc');

      const npc = this.spawnClone(template, {
        x: home.doorPos.x,
        y: home.doorPos.y,
        z: home.doorPos.z,
        tint: isGidcWorker
          ? FACTORY_COVERALLS[i % FACTORY_COVERALLS.length]
          : (wp.workMode === 'counter' ? this.nextTint(COMMUTER_TINTS) : this.nextTint(PUMP_TINTS)),
        hardHat: isGidcWorker ? (i % 5 === 0 ? 'white' : 'yellow') : null,
        workMode: wp.workMode || 'inspect',
        state: 'idle',
      });

      const ownsBike = i < 12;
      let bikeObj = null;
      let homePark = null;
      let workPark = null;
      let initState = startStates[i % startStates.length];

      if (ownsBike) {
        const isScooty = i % 3 === 1;
        const bikeColor = isScooty ? getRandomScootyColor(i) : getRandomBikeColor(i);
        const helmetColor = getRandomHelmetColor(i);
        const built = isScooty
          ? makeScootyMesh(headMatShared, tailMatShared, bikeColor, { hasRider: true, helmetColor, hasBag: true })
          : makeMotorcycleMesh(headMatShared, tailMatShared, bikeColor, { hasRider: true, helmetColor, hasBag: true, sportStyle: i % 5 === 0 });

        // Upgrade mounted rider mesh cleanly to cached Avaturn/Mixamo GLB!
        if (built.riderAnchor) {
          upgradeAnchorWithGLBRider(built.riderAnchor, template, {
            helmetColor,
            clothingTint: isGidcWorker ? FACTORY_COVERALLS[i % FACTORY_COVERALLS.length] : COMMUTER_TINTS[i % COMMUTER_TINTS.length],
            isScooty,
            hasBag: true,
          });
        }

        homePark = {
          x: home.doorPos.x + 1.8,
          z: home.doorPos.z + 1.2,
          y: sampleHeight(home.doorPos.x + 1.8, home.doorPos.z + 1.2, false),
          yaw: Math.PI * 0.5,
        };
        workPark = pickOpenParkingSlot(isGidcWorker, i) || {
          x: spot.x + 3.5, z: spot.z + 2.5, y: sampleHeight(spot.x + 3.5, spot.z + 2.5, false), yaw: 0,
        };

        const bikeStates = ['RIDING_BIKE_TO_WORK', 'WORKING', 'RIDING_BIKE_HOME', 'AT_HOME'];
        initState = bikeStates[i % bikeStates.length];
        const ridingNow = initState === 'RIDING_BIKE_TO_WORK' || initState === 'RIDING_BIKE_HOME';
        const bx = initState === 'AT_HOME' ? homePark.x : (initState === 'WORKING' ? workPark.x : (homePark.x + workPark.x) * 0.5);
        const bz = initState === 'AT_HOME' ? homePark.z : (initState === 'WORKING' ? workPark.z : (homePark.z + workPark.z) * 0.5);
        const by = sampleHeight(bx, bz, false);
        const byaw = initState === 'RIDING_BIKE_TO_WORK'
          ? Math.atan2(workPark.x - homePark.x, workPark.z - homePark.z)
          : (initState === 'RIDING_BIKE_HOME' ? Math.atan2(homePark.x - workPark.x, homePark.z - workPark.z) : workPark.yaw);

        built.mesh.position.set(bx, by, bz);
        built.mesh.rotation.y = byaw;
        if (built.riderAnchor) built.riderAnchor.visible = ridingNow;
        this.scene.add(built.mesh);

        bikeObj = {
          ...built,
          x: bx, y: by, z: bz, yaw: byaw,
          visible: true,
          isScooty,
          homePark,
          workPark,
          bumpCooldown: 0,
          wobbleTimer: 0,
          ownerIdx: i,
        };
        this.commuterBikes.push(bikeObj);
      }

      let px = spot.x, py = spot.y, pz = spot.z;
      if (initState === 'AT_HOME') { px = home.doorPos.x; py = home.doorPos.y; pz = home.doorPos.z; }
      else if (initState === 'WALK_TO_STOP') { px = (home.doorPos.x + homeStop.x) * 0.5; pz = (home.doorPos.z + homeStop.z) * 0.5; py = sampleHeight(px, pz, false); }
      else if (initState === 'WAITING_TRANSIT') { px = homeStop.x + ((i % 3) - 1) * 1.1; pz = homeStop.z + 0.5; py = sampleHeight(px, pz, false); }
      else if (initState === 'WALK_TO_WORK') { px = (workStop.x + spot.x) * 0.5; pz = (workStop.z + spot.z) * 0.5; py = sampleHeight(px, pz, false); }
      else if (initState === 'WALK_TO_RETURN_STOP') { px = (spot.x + workStop.x) * 0.5; pz = (spot.z + workStop.z) * 0.5; py = sampleHeight(px, pz, false); }
      else if (initState === 'RIDING_BIKE_TO_WORK' || initState === 'RIDING_BIKE_HOME') { px = bikeObj.x; py = bikeObj.y; pz = bikeObj.z; }

      npc.group.position.set(px, py, pz);
      this.scene.add(npc.group);
      this.commuters.push({
        npc,
        name: INDIAN_NAMES[i % INDIAN_NAMES.length],
        homeId: home.homeId,
        workName: wp.name || 'Factory',
        homePos: home.doorPos,
        homeStop,
        workStop,
        workDoor: wp.doorPos,
        workSpot: spot,
        workMode: wp.workMode || 'inspect',
        isGidcWorker,
        ownsBike,
        bike: bikeObj,
        homePark,
        workPark,
        lifeState: initState,
        stateTimer: 4 + (i % 7) * 2.2,
        x: px,
        y: py,
        z: pz,
        yaw: spot.yaw || 0,
        carryPhase: (i * 1.1) % 6.28,
        speed: 1.85 + (i % 4) * 0.22,
        bikeSpeed: 8.5 + (i % 4) * 1.4,
      });

      if (i % 10 === 9) await yieldFrame();
    }
    this.traffic?.setCommuterBikes(this.commuterBikes);

    // 3. GIDC MAIN GATE SECURITY GUARD (standing watch right by Security Cabin!)
    const secG = new THREE.Group();
    const secY = GIDC_CONFIG.y;
    const guard = this.spawnClone(template, {
      x: GIDC_CONFIG.securityX - 2.4, y: secY, z: GIDC_CONFIG.securityZ - 1.5,
      rotY: -Math.PI * 0.5, tint: 0xf97316, hardHat: 'white', state: 'work', workMode: 'counter',
    });
    guard.group.position.set(GIDC_CONFIG.securityX - 2.4, secY, GIDC_CONFIG.securityZ - 1.5);
    guard.group.rotation.y = -Math.PI * 0.5;
    secG.add(guard.group);
    this.scene.add(secG);
    this.groups.push({ cx: GIDC_CONFIG.securityX, cz: GIDC_CONFIG.securityZ, root: secG, npcs: [guard] });

    // 4. BUS STOP WAITING COMMUTERS (3 per stop -> 18 across 6 stops!)
    this.busStops.forEach((bs) => {
      const zGroup = new THREE.Group();
      zGroup.visible = false;
      this.scene.add(zGroup);
      const localSpots = [
        { ox: -1.4, oz: 0.35, seated: false },
        { ox: 0.0, oz: -0.35, seated: true },
        { ox: 1.5, oz: 0.45, seated: false },
      ];
      const list = [];
      localSpots.forEach((sp, k) => {
        const cosR = Math.cos(bs.rotY);
        const sinR = Math.sin(bs.rotY);
        const wx = bs.x + sp.ox * cosR + sp.oz * sinR;
        const wz = bs.z - sp.ox * sinR + sp.oz * cosR;
        const wy = bs.gy + (sp.seated ? 0.14 : 0);
        const npc = this.spawnClone(template, {
          x: wx, y: wy, z: wz, rotY: bs.rotY,
          state: sp.seated ? 'seated' : 'idle',
          tint: bs.isGidc ? FACTORY_COVERALLS[k % FACTORY_COVERALLS.length] : undefined,
          hardHat: bs.isGidc ? (k === 1 ? 'white' : 'yellow') : null,
        });
        npc.group.position.set(wx, wy, wz);
        npc.group.rotation.y = bs.rotY;
        if (sp.seated) applySeatedBonePose(npc);
        zGroup.add(npc.group);
        list.push(npc);
      });
      bs.waiting = list;
      this.groups.push({ cx: bs.x, cz: bs.z, root: zGroup, npcs: list });
    });

    // 5. RAILWAY STATION COMMUTERS & STAFF (All 5 stations!)
    RAILWAY_STATIONS.forEach((st) => {
      const zGroup = new THREE.Group();
      zGroup.visible = false;
      this.scene.add(zGroup);
      const baseY = sampleHeight(st.trackX, st.trackZ, false) + 0.96;
      const platY = Math.max(1.28, baseY);
      const cosR = Math.cos(st.yaw);
      const sinR = Math.sin(st.yaw);
      const toWorld = (lx, lz) => ({
        x: st.trackX + lx * cosR + lz * sinR,
        z: st.trackZ - lx * sinR + lz * cosR,
      });

      const list = [];
      const specs = st.isMajor
        ? [
            { lx: st.side * 4.5, lz: -9, seated: false, staff: true },
            { lx: st.side * 4.6, lz: -2, seated: false },
            { lx: st.side * 4.4, lz: 4, seated: false },
            { lx: st.side * 6.4, lz: 8, seated: true },
            { lx: -st.side * 9.8, lz: -3, seated: false },
            { lx: -st.side * 9.6, lz: 6, seated: false },
          ]
        : [
            { lx: st.side * 4.4, lz: -4, seated: false, staff: true },
            { lx: st.side * 4.5, lz: 2, seated: false },
            { lx: st.side * 6.2, lz: 8, seated: true },
          ];
      specs.forEach((sp) => {
        const w = toWorld(sp.lx, sp.lz);
        const npc = this.spawnClone(template, {
          x: w.x, y: platY + (sp.seated ? 0.14 : 0), z: w.z,
          rotY: st.yaw + (sp.lx > 0 ? -Math.PI * 0.5 : Math.PI * 0.5),
          tint: sp.staff ? this.nextTint(STAFF_VEST_TINTS) : this.nextTint(COMMUTER_TINTS),
          state: sp.seated ? 'seated' : 'idle',
        });
        npc.localX = sp.lx; npc.localZ = sp.lz; npc.baseLocalX = sp.lx;
        npc.isStaff = !!sp.staff;
        npc.group.position.set(w.x, npc.homeY, w.z);
        npc.group.rotation.y = npc.rotY;
        if (sp.seated) applySeatedBonePose(npc);
        zGroup.add(npc.group);
        list.push(npc);
      });
      this.groups.push({ cx: st.trackX, cz: st.trackZ, root: zGroup, npcs: list });
      this.railGroups.push({ station: st, npcs: list, cosR, sinR, platY });
    });

    // 6. ELEVATED METRO STATION COMMUTERS & STAFF (All 4 elevated stations incl. GIDC Industrial Metro!)
    METRO_STATIONS.forEach((ms) => {
      const zGroup = new THREE.Group();
      zGroup.visible = false;
      this.scene.add(zGroup);
      const deckY = (ms.deckY ?? 10.5) + 0.78;
      const cosR = Math.cos(ms.yaw);
      const sinR = Math.sin(ms.yaw);
      const list = [];
      [
        { lx: ms.side * 3.8, lz: -5, staff: true },
        { lx: ms.side * 3.9, lz: 0 },
        { lx: ms.side * 3.8, lz: 5 },
      ].forEach((sp, k) => {
        const wx = ms.trackX + sp.lx * cosR + sp.lz * sinR;
        const wz = ms.trackZ - sp.lx * sinR + sp.lz * cosR;
        const npc = this.spawnClone(template, {
          x: wx, y: deckY, z: wz,
          rotY: ms.yaw - Math.PI * 0.5 * ms.side,
          tint: sp.staff ? this.nextTint(STAFF_VEST_TINTS) : (ms.id === 'gidc_metro' ? FACTORY_COVERALLS[k % FACTORY_COVERALLS.length] : this.nextTint(COMMUTER_TINTS)),
          hardHat: ms.id === 'gidc_metro' && !sp.staff ? 'yellow' : null,
          state: 'idle',
        });
        npc.localX = sp.lx; npc.localZ = sp.lz; npc.baseLocalX = sp.lx;
        npc.isStaff = !!sp.staff;
        npc.group.position.set(wx, deckY, wz);
        npc.group.rotation.y = npc.rotY;
        zGroup.add(npc.group);
        list.push(npc);
      });
      this.groups.push({ cx: ms.trackX, cz: ms.trackZ, root: zGroup, npcs: list });
      this.metroGroups.push({ station: ms, npcs: list, cosR, sinR, deckY });
    });

    // 7. PHATAK CROSSING STAFF (Hi-vis vests!)
    PHATAKS.forEach((ph, idx) => {
      const zGroup = new THREE.Group();
      zGroup.visible = false;
      const wx = ph.trackX - 6.8;
      const wz = ph.trackZ - 10.4;
      const wy = sampleHeight(wx, wz, false);
      const npc = this.spawnClone(template, {
        x: wx, y: wy, z: wz, rotY: ph.roadYaw,
        tint: STAFF_VEST_TINTS[idx % STAFF_VEST_TINTS.length], state: 'work', workMode: 'counter',
      });
      npc.group.position.set(wx, wy, wz);
      npc.group.rotation.y = ph.roadYaw;
      zGroup.add(npc.group);
      this.scene.add(zGroup);
      this.groups.push({ cx: wx, cz: wz, root: zGroup, npcs: [npc] });
    });

    this.ready = true;
    const aiBuses = this.traffic?.vehicles?.filter((v) => v.type === 'bus' && v.mode === 'ai').length || 0;
    console.info(
      `[Vyara Living City] homes=${this.homes.length} | workers=${this.commuters.length} | aiBuses=${aiBuses} | gidcUnits=${this.gidcUnitCount} | metroBridges=${this.metroBridgeCount} | metroLiveRunning=true`
    );
    this.traffic?.logTrafficSummary?.(this.commuterBikes.length);
  }

  _stepCommuterToward(c, tx, tz, dt, isVisible) {
    const dx = tx - c.x;
    const dz = tz - c.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.7) return true;
    const step = Math.min(d, c.speed * dt);
    c.x += (dx / d) * step;
    c.z += (dz / d) * step;
    c.yaw = Math.atan2(dx, dz);
    if (isVisible) {
      c.y = sampleHeight(c.x, c.z, false);
      c.npc.group.position.set(c.x, c.y, c.z);
      c.npc.group.rotation.y = c.yaw;
      applySimpleWalkPose(c.npc, dt, c.speed * 0.85);
    }
    return false;
  }

  update(dt, focusPos, playerCar, railwaySystem = null, camera = null, extraLabelCandidates = null) {
    if (!this.ready || !focusPos) return;
    const nowSec = performance.now() * 0.001;
    this._mt = ((this._mt || 0) + 1) & 1023;
    this.gidcDropCooldown = Math.max(0, this.gidcDropCooldown - dt);

    // 0. Hide interior bus riders completely beyond 38m (windows look tinted anyway — saves huge tris on Adreno 619!)
    if (this.busPassengers.length > 0 && focusPos) {
      for (let bi = 0; bi < this.busPassengers.length; bi++) {
        const bp = this.busPassengers[bi];
        const v = bp.vehicle;
        const nearBus = v?.mesh?.visible && Math.hypot(v.x - focusPos.x, v.z - focusPos.z) < 38;
        for (let si = 0; si < bp.seats.length; si++) {
          const st = bp.seats[si];
          const vis = !!(nearBus && st.occupied);
          if (st.npc.group.visible !== vis) st.npc.group.visible = vis;
        }
      }
    }

    // 1. Live Bus Stop Boarding / Alighting ("Bus Ma Utre") + Player GIDC Shift-Drop ₹100 Bonus!
    if (this.busStops.length > 0 && this.busPassengers.length > 0) {
      for (let i = 0; i < this.busStops.length; i++) {
        const bs = this.busStops[i];
        bs.cooldown = Math.max(0, bs.cooldown - dt);
        for (let b = 0; b < this.busPassengers.length; b++) {
          const bp = this.busPassengers[b];
          const v = bp.vehicle;
          const isPlayerBus = v.mode === 'player';
          const speedAbs = Math.abs(isPlayerBus ? (playerCar?.speed || 0) : (v.speed || 0));
          const vx = isPlayerBus ? (playerCar?.x || v.x) : v.x;
          const vz = isPlayerBus ? (playerCar?.z || v.z) : v.z;
          const dist = Math.hypot(vx - bs.x, vz - bs.z);

          if (dist < 10.5 && speedAbs < 2.6 && bs.cooldown <= 0) {
            bs.cooldown = 8.0;
            // Reward +₹100 when player drives a bus into GIDC Main Gate Bus Stop!
            if (isPlayerBus && bs.isGidc && this.gidcDropCooldown <= 0 && this.onShiftDropBonus) {
              this.gidcDropCooldown = 20.0;
              this.onShiftDropBonus(100, 'GIDC Shift Drop Bonus!');
            }
            // Cycle 2–3 riders visually stepping off/on!
            const waiting = bs.waiting.filter((n) => n.group.visible && n.state !== 'boarding');
            const emptySeats = bp.seats.filter((s) => !s.occupied);
            const fullSeats = bp.seats.filter((s) => s.occupied);
            const swapCount = Math.min(2, Math.max(1, waiting.length));
            for (let k = 0; k < swapCount; k++) {
              const w = waiting[k];
              if (w) {
                w.state = 'boarding';
                w.timer = 2.4;
                w.targetX = vx;
                w.targetZ = vz;
              }
              if (emptySeats[k]) {
                emptySeats[k].occupied = true;
                emptySeats[k].npc.group.visible = true;
              } else if (fullSeats[k]) {
                fullSeats[k].occupied = false;
                fullSeats[k].npc.group.visible = false;
              }
            }
            // Release 1–2 waiting commuters directly into WALK_TO_WORK / WALK_HOME!
            let released = 0;
            for (let ci = 0; ci < this.commuters.length && released < 2; ci++) {
              const c = this.commuters[ci];
              if (c.lifeState === 'WAITING_TRANSIT' && (c.workStop.id === bs.id || c.homeStop.id === bs.id)) {
                c.x = vx + (Math.random() - 0.5) * 1.6;
                c.z = vz + (Math.random() - 0.5) * 1.6;
                c.lifeState = c.workStop.id === bs.id ? 'ALIGHTING' : 'WALK_TO_WORK';
                c.stateTimer = 2.2;
                released++;
              }
            }
            break;
          }
        }
      }
    }

    // 2. Update all 34 live Home -> Stop/Bike -> Bus/Metro/Parking -> Job -> Work -> Home worker agents!
    let mixerBudget = MAX_ACTIVE_MIXERS;
    for (let i = 0; i < this.commuters.length; i++) {
      const c = this.commuters[i];
      const dx = focusPos.x - c.x;
      const dz = focusPos.z - c.z;
      const near = (dx * dx + dz * dz) <= CULL_DIST_SQ;
      const isRidingBike = c.lifeState === 'RIDING_BIKE_TO_WORK' || c.lifeState === 'RIDING_BIKE_HOME';
      const hideMesh = c.lifeState === 'RIDING_BUS' || c.lifeState === 'RIDING_METRO' || c.lifeState === 'AT_HOME' || isRidingBike;
      c.npc.group.visible = near && !hideMesh;

      if (c.ownsBike && c.bike) {
        const bdx = focusPos.x - c.bike.x;
        const bdz = focusPos.z - c.bike.z;
        const bikeNear = (bdx * bdx + bdz * bdz) <= 220 * 220;
        c.bike.mesh.visible = bikeNear;
        c.bike.visible = true;
        if (c.bike.riderAnchor) c.bike.riderAnchor.visible = isRidingBike;
        if (c.bike.leanGroup) {
          c.bike.leanGroup.rotation.z = (c.bike.wobbleTimer || 0) > 0
            ? Math.sin(c.bike.wobbleTimer * 28) * 0.22 * Math.min(1, c.bike.wobbleTimer)
            : 0;
        }
      }

      const pe = c.npc._physEntry;
      if (pe && pe.reactState !== 'normal' && !isRidingBike) {
        if (near && pe.reactState === 'dodge') {
          applySimpleWalkPose(c.npc, dt, 3.6);
        }
        continue;
      }

      if (c.lifeState === 'AT_HOME') {
        c.stateTimer -= dt;
        if (c.stateTimer <= 0) {
          c.x = c.homePos.x; c.z = c.homePos.z;
          if (c.ownsBike && c.bike) {
            c.x = c.homePark.x; c.z = c.homePark.z;
            c.bike.x = c.homePark.x; c.bike.z = c.homePark.z;
            c.lifeState = 'RIDING_BIKE_TO_WORK';
          } else {
            c.lifeState = 'WALK_TO_STOP';
          }
        }
      } else if (c.lifeState === 'RIDING_BIKE_TO_WORK' || c.lifeState === 'RIDING_BIKE_HOME') {
        const dest = c.lifeState === 'RIDING_BIKE_TO_WORK' ? c.workPark : c.homePark;
        const b = c.bike;
        if (!b || !dest) {
          c.lifeState = c.lifeState === 'RIDING_BIKE_TO_WORK' ? 'WALK_TO_WORK' : 'AT_HOME';
          continue;
        }
        const tx = dest.x - b.x;
        const tz = dest.z - b.z;
        const dist = Math.hypot(tx, tz);
        if (dist < 1.35) {
          b.x = dest.x; b.z = dest.z; b.colX = dest.x; b.colZ = dest.z; b.yaw = dest.yaw || 0;
          b.y = sampleHeight(b.x, b.z, false);
          b.mesh.position.set(b.x, b.y, b.z);
          b.mesh.rotation.order = 'YXZ';
          b.mesh.rotation.set(0, b.yaw, 0);
          c.x = b.x; c.y = b.y; c.z = b.z;
          if (c.lifeState === 'RIDING_BIKE_TO_WORK') {
            c.lifeState = 'DISMOUNTING_BIKE';
            c.stateTimer = 1.4;
          } else {
            c.lifeState = 'AT_HOME';
            c.stateTimer = 9 + (i % 5) * 3;
          }
        } else {
          const dirX = tx / dist;
          const dirZ = tz / dist;
          // True Indian LEFT-hand lane offset perpendicular to travel vector (+dirZ, -dirX)
          const leftOff = dist > 8 ? 1.8 : 0;
          const curRx = b.x + dirZ * leftOff;
          const curRz = b.z - dirX * leftOff;
          // Yield/stop politely behind cars, autos, trucks, buses or other bikes directly ahead!
          let blockedAhead = false;
          if (this.traffic?.vehicles) {
            for (let tvIdx = 0; tvIdx < this.traffic.vehicles.length; tvIdx++) {
              const tv = this.traffic.vehicles[tvIdx];
              if (tv.mode === 'player' || (tv.activeByDensity === false && tv.mode === 'ai')) continue;
              if (Math.abs((b.y || 0) - (tv.y || 0)) > 2.5) continue;
              const odx = tv.x - curRx;
              const odz = tv.z - curRz;
              const oAhead = odx * dirX + odz * dirZ;
              if (oAhead > 0 && oAhead < (tv.halfLength || 2.1) + 4.8) {
                const oSide = Math.abs(odx * (-dirZ) + odz * dirX);
                if (oSide < (tv.halfWidth || 1.0) + 0.9) {
                  blockedAhead = true;
                  break;
                }
              }
            }
          }
          const step = blockedAhead ? 0 : Math.min(dist, (c.bikeSpeed || 9.0) * dt);
          const moveX = b.x + dirX * step;
          const moveZ = b.z + dirZ * step;
          b.x = moveX;
          b.z = moveZ;
          b.yaw = Math.atan2(dirX, dirZ);
          const rx = moveX + dirZ * leftOff;
          const rz = moveZ - dirX * leftOff;
          b.colX = rx;
          b.colZ = rz;
          const fY = sampleHeight(rx + dirX * 0.72, rz + dirZ * 0.72, false);
          const bY = sampleHeight(rx - dirX * 0.72, rz - dirZ * 0.72, false);
          b.y = (fY + bY) * 0.5;
          b.mesh.position.set(rx, b.y, rz);
          b.mesh.rotation.order = 'YXZ';
          b.mesh.rotation.set(-Math.atan2(fY - bY, 1.44), b.yaw, 0);
          if (!blockedAhead && b.spinWheels && near) {
            for (let k = 0; k < b.spinWheels.length; k++) {
              b.spinWheels[k].mesh.rotation.x += ((c.bikeSpeed || 9.0) / b.spinWheels[k].r) * dt;
            }
          }
          c.x = rx; c.y = b.y; c.z = rz;
        }
      } else if (c.lifeState === 'DISMOUNTING_BIKE') {
        c.stateTimer -= dt;
        if (near) {
          c.y = sampleHeight(c.x, c.z, false);
          c.npc.group.position.set(c.x, c.y, c.z);
          applySimpleWalkPose(c.npc, dt, 1.1);
        }
        if (c.stateTimer <= 0) c.lifeState = 'WALK_TO_WORK';
      } else if (c.lifeState === 'WALK_TO_STOP') {
        if (this._stepCommuterToward(c, c.homeStop.x, c.homeStop.z, dt, near)) {
          c.lifeState = 'WAITING_TRANSIT';
          c.stateTimer = 6.0;
        }
      } else if (c.lifeState === 'WAITING_TRANSIT') {
        c.stateTimer -= dt;
        if (near && c.npc.mixer && c.npc.idleAction && mixerBudget > 0) {
          const _cd = Math.hypot(c.x - focusPos.x, c.z - focusPos.z);
          if (_cd <= 55) {
          c.npc._mAcc = (c.npc._mAcc || 0) + dt;
          if (_cd <= 28 || ((i + (this._mt || 0)) % 3 === 0)) {
            c.npc.idleAction.enabled = true;
            c.npc.mixer.update(c.npc._mAcc);
            c.npc._mAcc = 0;
            mixerBudget--;
          }
          }
        }
        if (c.stateTimer <= 0) {
          c.lifeState = (i % 3 === 0) ? 'RIDING_METRO' : 'RIDING_BUS';
          c.stateTimer = 7.5;
        }
      } else if (c.lifeState === 'RIDING_BUS' || c.lifeState === 'RIDING_METRO') {
        c.stateTimer -= dt;
        if (c.stateTimer <= 0) {
          c.x = c.workStop.x + ((i % 3) - 1) * 0.9;
          c.z = c.workStop.z + 0.9;
          c.lifeState = 'ALIGHTING';
          c.stateTimer = 1.6;
        }
      } else if (c.lifeState === 'ALIGHTING') {
        c.stateTimer -= dt;
        if (near) {
          c.y = sampleHeight(c.x, c.z, false);
          c.npc.group.position.set(c.x, c.y, c.z);
          applySimpleWalkPose(c.npc, dt, 1.3);
        }
        if (c.stateTimer <= 0) c.lifeState = 'WALK_TO_WORK';
      } else if (c.lifeState === 'WALK_TO_WORK') {
        if (this._stepCommuterToward(c, c.workSpot.x, c.workSpot.z, dt, near)) {
          c.lifeState = 'WORKING';
          c.stateTimer = 38 + (i % 5) * 8; // Long lively shift working inside GIDC/shops!
          c.npc.group.rotation.y = c.workSpot.yaw || 0;
        }
      } else if (c.lifeState === 'WORKING') {
        c.stateTimer -= dt;
        if (near) {
          if (c.workMode === 'carry') {
            c.carryPhase += dt * 1.15;
            const shiftX = Math.sin(c.carryPhase) * 2.4;
            c.x = c.workSpot.x + shiftX;
            c.z = c.workSpot.z;
            c.y = sampleHeight(c.x, c.z, false);
            c.npc.group.position.set(c.x, c.y, c.z);
            c.npc.group.rotation.y = Math.cos(c.carryPhase) >= 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
            if (c.npc.crate) c.npc.crate.visible = true;
            applyWorkingArmPose(c.npc, nowSec, 'carry');
          } else {
            if (c.npc.crate) c.npc.crate.visible = false;
            c.y = sampleHeight(c.x, c.z, false);
            c.npc.group.position.set(c.x, c.y, c.z);
            c.npc.group.rotation.y = c.workSpot.yaw || 0;
            applyWorkingArmPose(c.npc, nowSec, c.workMode);
          }
        }
        if (c.stateTimer <= 0) {
          if (c.npc.crate) c.npc.crate.visible = false;
          c.lifeState = 'WALK_TO_RETURN_STOP';
        }
      } else if (c.lifeState === 'WALK_TO_RETURN_STOP') {
        const retTarget = (c.ownsBike && c.workPark) ? c.workPark : c.workStop;
        if (this._stepCommuterToward(c, retTarget.x, retTarget.z, dt, near)) {
          c.lifeState = (c.ownsBike && c.bike) ? 'RIDING_BIKE_HOME' : 'WALK_HOME';
        }
      } else if (c.lifeState === 'WALK_HOME') {
        if (this._stepCommuterToward(c, c.homePos.x, c.homePos.z, dt, near)) {
          c.lifeState = 'AT_HOME';
          c.stateTimer = 8 + (i % 5) * 3;
        }
      }
    }

    // 3. Static zone groups (bus stop shelters, rail/metro platforms, security guard, phatak staff)
    for (let gi = 0; gi < this.groups.length; gi++) {
      const grp = this.groups[gi];
      const dx = focusPos.x - grp.cx;
      const dz = focusPos.z - grp.cz;
      const near = (dx * dx + dz * dz) <= CULL_DIST_SQ;
      grp.root.visible = near;
      if (!near) continue;

      for (let i = 0; i < grp.npcs.length; i++) {
        const n = grp.npcs[i];
        if (n.state === 'boarding') {
          n.timer -= dt;
          const tx = n.targetX - n.group.position.x;
          const tz = n.targetZ - n.group.position.z;
          const dist = Math.hypot(tx, tz) || 1;
          n.group.position.x += (tx / dist) * 1.4 * dt;
          n.group.position.z += (tz / dist) * 1.4 * dt;
          n.group.rotation.y = Math.atan2(tx, tz);
          applySimpleWalkPose(n, dt, 1.4);
          if (n.timer <= 0 || dist < 1.2) {
            n.state = 'idle';
            n.group.position.set(n.homeX, n.homeY, n.homeZ);
            n.group.rotation.y = n.rotY;
          }
        } else if (n.state === 'work') {
          applyWorkingArmPose(n, nowSec, n.workMode);
        } else if (n.state === 'idle' && n.mixer && n.idleAction && mixerBudget > 0) {
          const _nd = Math.hypot(dx, dz);
          if (_nd <= 55) {
          n._mAcc = (n._mAcc || 0) + dt;
          if (_nd <= 28 || ((i + (this._mt || 0)) % 3 === 0)) {
            n.idleAction.enabled = true;
            n.mixer.update(n._mAcc);
            n._mAcc = 0;
            mixerBudget--;
          }
          }
        }
      }
    }

    // 4. Railway & Metro platform commuter step-forward on station halt!
    if (railwaySystem) {
      const haltedRail = railwaySystem.trainState?.haltedStation?.id || null;
      for (let i = 0; i < this.railGroups.length; i++) {
        const rg = this.railGroups[i];
        if (Math.hypot(focusPos.x - rg.station.trackX, focusPos.z - rg.station.trackZ) > CULL_DIST) continue;
        const isHalted = haltedRail === rg.station.id;
        for (let k = 0; k < rg.npcs.length; k++) {
          const n = rg.npcs[k];
          if (n.isStaff || n.state === 'seated') continue;
          const targetLx = isHalted ? rg.station.side * 2.85 : n.baseLocalX;
          if (Math.abs(n.localX - targetLx) > 0.05) {
            n.localX += (targetLx - n.localX) * Math.min(1, dt * 1.4);
            const wx = rg.station.trackX + n.localX * rg.cosR + n.localZ * rg.sinR;
            const wz = rg.station.trackZ - n.localX * rg.sinR + n.localZ * rg.cosR;
            n.group.position.set(wx, rg.platY, wz);
            applySimpleWalkPose(n, dt, 1.0);
          }
        }
      }

      const haltedMetro = railwaySystem.metroState?.haltedStation?.id || null;
      const doorsOpen = (railwaySystem.metroState?.doorOpenAmt || 0) > 0.2;
      for (let i = 0; i < this.metroGroups.length; i++) {
        const mg = this.metroGroups[i];
        if (Math.hypot(focusPos.x - mg.station.trackX, focusPos.z - mg.station.trackZ) > CULL_DIST) continue;
        const isHalted = haltedMetro === mg.station.id && doorsOpen;
        for (let k = 0; k < mg.npcs.length; k++) {
          const n = mg.npcs[k];
          if (n.isStaff) continue;
          const targetLx = isHalted
            ? (k % 2 === 1 ? mg.station.side * 1.95 : mg.station.side * 3.15)
            : n.baseLocalX;
          if (Math.abs(n.localX - targetLx) > 0.05) {
            n.localX += (targetLx - n.localX) * Math.min(1, dt * 1.85);
            const wx = mg.station.trackX + n.localX * mg.cosR + n.localZ * mg.sinR;
            const wz = mg.station.trackZ - n.localX * mg.sinR + n.localZ * mg.cosR;
            n.group.position.set(wx, mg.deckY, wz);
            applySimpleWalkPose(n, dt, 1.25);
          }
          n.group.visible = !(isHalted && k % 2 === 1 && Math.abs(n.localX - mg.station.side * 1.95) < 0.22);
        }
      }
    }

    // 5. Optional pooled DOM Worker Info Pills (max 4 nearest NPCs within 22m!)
    if (this.labelsEnabled && camera) {
      const candidates = [];
      for (let i = 0; i < this.commuters.length; i++) {
        const c = this.commuters[i];
        if (!c.npc.group.visible) continue;
        const d = Math.hypot(c.x - focusPos.x, c.z - focusPos.z);
        if (d <= LABEL_MAX_DIST) {
          candidates.push({
            d, x: c.x, y: c.y, z: c.z,
            text: `${c.name} • ${c.homeId} → ${c.workName} (${STATE_LABELS[c.lifeState] || c.lifeState})`,
          });
        }
      }
      if (Array.isArray(extraLabelCandidates)) {
        for (let i = 0; i < extraLabelCandidates.length; i++) candidates.push(extraLabelCandidates[i]);
      }
      this._renderLabelCandidates(camera, candidates);
    }
  }

  _renderLabelCandidates(camera, candidates) {
    candidates.sort((a, b) => a.d - b.d);
    const w = window.innerWidth;
    const h = window.innerHeight;
    for (let i = 0; i < LABEL_POOL_SIZE; i++) {
      const el = this.labelPool[i];
      const hit = candidates[i];
      if (!hit) {
        el.style.display = 'none';
        continue;
      }
      _projVec.set(hit.x, hit.y + 2.15, hit.z).project(camera);
      if (_projVec.z > 1 || _projVec.z < -1) {
        el.style.display = 'none';
        continue;
      }
      const sx = (_projVec.x * 0.5 + 0.5) * w;
      const sy = (-_projVec.y * 0.5 + 0.5) * h;
      el.textContent = hit.text;
      el.style.transform = `translate3d(${Math.round(sx)}px, ${Math.round(sy)}px, 0) translate(-50%, -100%)`;
      el.style.display = 'block';
    }
  }

  renderExternalLabelsOnly(camera, candidates = []) {
    if (!this.labelsEnabled || !camera) return;
    this._renderLabelCandidates(camera, candidates);
  }

  getTransitCounts() {
    let transit = 0;
    for (let i = 0; i < this.busStops.length; i++) transit += this.busStops[i].waiting?.length || 0;
    for (let i = 0; i < this.railGroups.length; i++) transit += this.railGroups[i].npcs?.length || 0;
    for (let i = 0; i < this.metroGroups.length; i++) transit += this.metroGroups[i].npcs?.length || 0;
    return transit + (this.commuters?.length || 0);
  }
}

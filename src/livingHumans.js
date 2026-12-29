// Living & Working Humans System for Vyara Drive 3D (60 FPS Mobile-Optimized!)
// - Reuses the already-cached Avaturn model.glb via SkeletonUtils.clone (zero extra downloads!)
// - Seated realistic humans inside BOTH AI traffic buses & player-drivable bus
// - 5 Covered Roadside Bus Stops with benches, route signs, waiting commuters & live boarding/alighting
// - Railway & Metro station commuters, bench sitters, hi-vis staff & train/metro boarding animations
// - Working humans across Market/Village shops, Petrol Pump, Custom Garage, Farms & Phatak cabins
// - Strict 150m distance culling + hard cap of 14 simultaneously updating AnimationMixers for older Android phones!
import * as THREE from 'three';
import { WORLD_CONFIG } from './config.js';
import { sampleHeight } from './terrain.js';
import { BUS_STOPS, RAILWAY_STATIONS, METRO_STATIONS, PHATAKS } from './transitConfig.js';
import { createShopSignTexture } from './textures.js';
import { REMOTE_MODEL_URLS, loadCachedNpcTemplate, cloneHumanNpcInstance } from './modelLoader.js';

const CULL_DIST = 150;
const CULL_DIST_SQ = CULL_DIST * CULL_DIST;
const MAX_ACTIVE_MIXERS = 14;

const _axX = new THREE.Vector3(1, 0, 0);
const _axZ = new THREE.Vector3(0, 0, 1);
const _qA = new THREE.Quaternion();
const _qB = new THREE.Quaternion();
const _qTarget = new THREE.Quaternion();

const COMMUTER_TINTS = [0xf8d7a8, 0xb9d8f2, 0xf5b8b8, 0xbfe5c4, 0xf7e39d, 0xd8c2f0, 0xd5ccc4, 0xa8d5d0, 0xffffff];
const STAFF_VEST_TINTS = [0xf97316, 0xeab308, 0x84cc16]; // Bright orange / yellow / lime hi-vis vests
const PUMP_TINTS = [0x38bdf8, 0x2563eb];
const HAIR_TINTS = [0x1c1714, 0x2a1f18, 0x161412, 0x3b2a1e];

// Safe seated bone pose (wrapped in try/catch + existence checks so any rig works without throwing!)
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
    if (b.leftHip) {
      _qA.setFromAxisAngle(_axX, 1.48); // Thigh straight forward (+Z)
      setQ('leftHip', _qA);
    }
    if (b.rightHip) {
      _qA.setFromAxisAngle(_axX, 1.48);
      setQ('rightHip', _qA);
    }
    if (b.leftKnee) {
      _qA.setFromAxisAngle(_axX, -1.48); // Lower leg straight down
      setQ('leftKnee', _qA);
    }
    if (b.rightKnee) {
      _qA.setFromAxisAngle(_axX, -1.48);
      setQ('rightKnee', _qA);
    }
    if (b.leftShoulder) {
      _qA.setFromAxisAngle(_axX, 1.32);
      _qB.setFromAxisAngle(_axZ, -0.18);
      _qA.multiply(_qB);
      setQ('leftShoulder', _qA);
    }
    if (b.rightShoulder) {
      _qA.setFromAxisAngle(_axX, 1.32);
      _qB.setFromAxisAngle(_axZ, 0.18);
      _qA.multiply(_qB);
      setQ('rightShoulder', _qA);
    }
    if (b.leftElbow) {
      _qA.setFromAxisAngle(_axZ, 0.65);
      setQ('leftElbow', _qA);
    }
    if (b.rightElbow) {
      _qA.setFromAxisAngle(_axZ, -0.65);
      setQ('rightElbow', _qA);
    }
    if (b.hips && r.hips?.pos) {
      if (npc.hipMode === 'mixamo-cm') b.hips.position.z = r.hips.pos.z + 40;
      else b.hips.position.y = r.hips.pos.y - 0.42;
    }
    if (npc.idleAction) npc.idleAction.enabled = false;
  } catch {
    // Gracefully skip bone pose if rig layout differs
  }
}

function applySimpleWalkPose(npc, dt, speed = 1.15) {
  try {
    const b = npc.bones;
    const r = npc.boneRest;
    if (!b || !r || !r.leftShoulder?.quat) return;
    npc.phase += dt * speed * 2.3;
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
    if (b.leftShoulder) {
      _qA.setFromAxisAngle(_axX, 1.38); _qB.setFromAxisAngle(_axZ, -swing * 0.72); _qA.multiply(_qB);
      setQ('leftShoulder', _qA);
    }
    if (b.rightShoulder) {
      _qA.setFromAxisAngle(_axX, 1.38); _qB.setFromAxisAngle(_axZ, swing * 0.72); _qA.multiply(_qB);
      setQ('rightShoulder', _qA);
    }
    if (b.hips && r.hips?.pos) {
      const bounce = Math.abs(Math.cos(npc.phase)) * 0.02;
      if (npc.hipMode !== 'mixamo-cm') b.hips.position.y = r.hips.pos.y + bounce;
    }
    if (npc.idleAction) npc.idleAction.enabled = false;
  } catch {
    // Skip safely
  }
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
    const sway = Math.sin(t * (mode === 'mechanic' ? 3.2 : 1.7) + npc.phase);
    if (b.leftShoulder) {
      _qA.setFromAxisAngle(_axX, 1.32);
      _qB.setFromAxisAngle(_axZ, mode === 'mechanic' ? -0.55 - sway * 0.14 : -0.32 + sway * 0.12);
      _qA.multiply(_qB);
      setQ('leftShoulder', _qA);
    }
    if (b.rightShoulder) {
      _qA.setFromAxisAngle(_axX, 1.32);
      _qB.setFromAxisAngle(_axZ, mode === 'mechanic' ? 0.62 + sway * 0.2 : 0.42 - sway * 0.18);
      _qA.multiply(_qB);
      setQ('rightShoulder', _qA);
    }
    if (b.leftElbow) { _qA.setFromAxisAngle(_axZ, 0.55); setQ('leftElbow', _qA); }
    if (b.rightElbow) { _qA.setFromAxisAngle(_axZ, -0.78); setQ('rightElbow', _qA); }
    if (npc.idleAction) npc.idleAction.enabled = false;
  } catch {
    // Skip safely
  }
}

export class LivingHumansManager {
  constructor(scene, trafficManager, nightMaterials) {
    this.scene = scene;
    this.traffic = trafficManager;
    this.nightMaterials = nightMaterials || [];
    this.groups = [];       // { cx, cz, root, npcs[] }
    this.busStops = [];     // Built covered shelters + waiting/boarding NPCs
    this.railGroups = [];   // Station commuters linked to station IDs for boarding/alighting
    this.metroGroups = [];
    this.workers = [];      // Shopkeepers, pump attendants, mechanic, farmers, phatak staff
    this.busPassengers = []; // { vehicle, seats: [{ mesh, occupied }] }
    this.ready = false;
    this.seed = 1;

    // Build static covered bus stop shelters immediately (instant, zero async wait!)
    this.buildBusStopShelters();

    // Clone realistic Avaturn GLB humans once template loads!
    this.initHumans();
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
    return {
      group: holder,
      root: inst.root,
      mixer: inst.mixer,
      idleAction: inst.idleAction,
      bones: inst.bones,
      boneRest: inst.boneRest,
      hipMode: inst.hipMode,
      phase: s * 1.13,
      state: opts.state || 'idle', // 'idle' | 'seated' | 'walk' | 'work' | 'boarding' | 'alighting'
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
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.45, metalness: 0.7 });
    const backMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.78 });
    const benchMat = new THREE.MeshStandardMaterial({ color: 0x7c4a21, roughness: 0.88 });
    const signTex = createShopSignTexture('BUS STOP', 'GSRTC • VYARA', '#c2410c', '#fde047');
    const signMat = new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.4, emissive: 0x7c2d12, emissiveMap: signTex, emissiveIntensity: 0.16 });
    this.nightMaterials.push({ mat: signMat, day: 0.14, night: 0.85 });

    BUS_STOPS.forEach((bs) => {
      const gy = sampleHeight(bs.x, bs.z, false);
      const grp = new THREE.Group();
      grp.position.set(bs.x, gy, bs.z);
      grp.rotation.y = bs.rotY;

      // Shelter canopy, back wall, 4 poles, wooden waiting bench, route sign!
      const roof = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.22, 2.5), roofMat);
      roof.position.set(0, 2.75, 0);
      roof.castShadow = true;
      const back = new THREE.Mesh(new THREE.BoxGeometry(5.4, 2.1, 0.14), backMat);
      back.position.set(0, 1.35, -1.05);
      const bench = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.46, 0.65), benchMat);
      bench.position.set(0, 0.35, -0.55);
      [[-2.5, -1.0], [2.5, -1.0], [-2.5, 1.0], [2.5, 1.0]].forEach(([px, pz]) => {
        const p = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.7, 6), steelMat);
        p.position.set(px, 1.35, pz);
        grp.add(p);
      });
      const sign = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.72, 0.12), signMat);
      sign.position.set(0, 3.15, 1.18);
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
    const template = await loadCachedNpcTemplate(REMOTE_MODEL_URLS.customPlayer, 1.75);
    if (!template) return;
    const yieldFrame = () => new Promise((r) => setTimeout(r, 0));

    // 1. SEATED PASSENGERS INSIDE BOTH AI & PLAYER-DRIVABLE BUSES (6 seated riders visible through glass!)
    if (this.traffic?.vehicles) {
      const seatCoords = [
        [-0.72, 1.08, 2.1],
        [0.72, 1.08, 2.1],
        [-0.72, 1.08, 0.4],
        [0.72, 1.08, 0.4],
        [-0.72, 1.08, -1.3],
        [0.72, 1.08, -1.3],
      ];
      this.traffic.vehicles.forEach((v) => {
        if (v.type !== 'bus') return;
        const seats = [];
        // Keep 5 seats initially occupied, 1 open so commuters visibly board/alight!
        seatCoords.forEach(([sx, sy, sz], idx) => {
          const npc = this.spawnClone(template, { scaleMul: 0.88, state: 'seated' });
          npc.group.position.set(sx, sy, sz);
          npc.group.rotation.y = 0; // Facing forward (+Z) inside bus!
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

    // 2. BUS STOP WAITING COMMUTERS (3 per stop -> 15 total!)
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
      localSpots.forEach((sp) => {
        const cosR = Math.cos(bs.rotY);
        const sinR = Math.sin(bs.rotY);
        const wx = bs.x + sp.ox * cosR + sp.oz * sinR;
        const wz = bs.z - sp.ox * sinR + sp.oz * cosR;
        const wy = bs.gy + (sp.seated ? 0.14 : 0);
        const npc = this.spawnClone(template, {
          x: wx, y: wy, z: wz, rotY: bs.rotY,
          state: sp.seated ? 'seated' : 'idle',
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

    // 3. RAILWAY STATION COMMUTERS & STAFF (All 4 stations!)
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
            { lx: st.side * 6.4, lz: 7, seated: true },
            { lx: -st.side * 4.8, lz: -3, seated: false },
            { lx: -st.side * 4.6, lz: 6, seated: false },
          ]
        : [
            { lx: st.side * 4.4, lz: -4, seated: false, staff: true },
            { lx: st.side * 4.5, lz: 2, seated: false },
            { lx: st.side * 6.2, lz: 7, seated: true },
          ];
      specs.forEach((sp) => {
        const w = toWorld(sp.lx, sp.lz);
        const npc = this.spawnClone(template, {
          x: w.x, y: platY + (sp.seated ? 0.14 : 0), z: w.z,
          rotY: st.yaw + (sp.lx > 0 ? -Math.PI * 0.5 : Math.PI * 0.5),
          tint: sp.staff ? this.nextTint(STAFF_VEST_TINTS) : this.nextTint(COMMUTER_TINTS),
          state: sp.seated ? 'seated' : 'idle',
        });
        npc.localX = sp.lx;
        npc.localZ = sp.lz;
        npc.baseLocalX = sp.lx;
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

    // 4. ELEVATED METRO STATION COMMUTERS & STAFF (All 3 elevated stations!)
    METRO_STATIONS.forEach((ms) => {
      const zGroup = new THREE.Group();
      zGroup.visible = false;
      this.scene.add(zGroup);
      const deckY = (ms.deckY ?? 9.5) + 0.78;
      const cosR = Math.cos(ms.yaw);
      const sinR = Math.sin(ms.yaw);
      const list = [];
      [
        { lx: ms.side * 3.8, lz: -5, staff: true },
        { lx: ms.side * 3.9, lz: 0 },
        { lx: ms.side * 3.8, lz: 5 },
      ].forEach((sp) => {
        const wx = ms.trackX + sp.lx * cosR + sp.lz * sinR;
        const wz = ms.trackZ - sp.lx * sinR + sp.lz * cosR;
        const npc = this.spawnClone(template, {
          x: wx, y: deckY, z: wz,
          rotY: ms.yaw - Math.PI * 0.5 * ms.side,
          tint: sp.staff ? this.nextTint(STAFF_VEST_TINTS) : this.nextTint(COMMUTER_TINTS),
          state: 'idle',
        });
        npc.localX = sp.lx;
        npc.localZ = sp.lz;
        npc.baseLocalX = sp.lx;
        npc.isStaff = !!sp.staff;
        npc.group.position.set(wx, deckY, wz);
        npc.group.rotation.y = npc.rotY;
        zGroup.add(npc.group);
        list.push(npc);
      });
      this.groups.push({ cx: ms.trackX, cz: ms.trackZ, root: zGroup, npcs: list });
      this.metroGroups.push({ station: ms, npcs: list, cosR, sinR, deckY });
    });

    // 5. WORKING HUMANS ACROSS THE MAP (Shops, Petrol Pump, Custom Garage, Farms, Phatak Staff!)
    const lm = WORLD_CONFIG.landmarks;
    const workerSpecs = [
      // Market shopkeepers behind counters
      { x: lm.market.x, z: lm.market.z - 12.2, rotY: 0, mode: 'counter', tint: 0xfef3c7 },
      { x: lm.market.x - 12, z: lm.market.z - 12.2, rotY: 0, mode: 'counter', tint: 0xbfe5c4 },
      { x: lm.market.x + 12, z: lm.market.z + 12.2, rotY: Math.PI, mode: 'counter', tint: 0xf5b8b8 },
      { x: lm.city.x + 8, z: lm.city.z + 10.6, rotY: Math.PI, mode: 'counter', tint: 0xf7e39d },
      // Petrol Pump uniformed attendants
      { x: lm.petrolPump.x - 3.6, z: lm.petrolPump.z + 1.2, rotY: 0, mode: 'counter', tint: PUMP_TINTS[0] },
      { x: lm.petrolPump.x + 3.6, z: lm.petrolPump.z + 1.2, rotY: 0, mode: 'counter', tint: PUMP_TINTS[1] },
      // Vyara Custom Garage mechanic beside bay entrance
      ...(lm.customGarage ? [{
        x: lm.customGarage.x + 5.2, z: lm.customGarage.z - 6.8,
        rotY: Math.PI * 0.15, mode: 'mechanic', tint: 0x1d4ed8,
      }] : []),
      // Peaceful Gam farm & well workers
      ...(lm.gam ? [
        { x: lm.gam.x - 18, z: lm.gam.z + 6, rotY: 1.2, mode: 'counter', tint: 0xd97706 },
        { x: lm.gam.x + 18, z: lm.gam.z - 14, rotY: -0.9, mode: 'counter', tint: 0x15803d },
      ] : []),
      // Railway Phatak crossing staff in bright orange/yellow hi-vis vests!
      ...PHATAKS.map((ph, idx) => ({
        x: ph.trackX - 6.8, z: ph.trackZ - 10.4, rotY: ph.roadYaw,
        mode: 'counter', tint: STAFF_VEST_TINTS[idx % STAFF_VEST_TINTS.length],
      })),
    ];

    workerSpecs.forEach((ws) => {
      const zGroup = new THREE.Group();
      zGroup.visible = false;
      const wy = sampleHeight(ws.x, ws.z, false);
      const npc = this.spawnClone(template, {
        x: ws.x, y: wy, z: ws.z, rotY: ws.rotY,
        tint: ws.tint, state: 'work', workMode: ws.mode,
      });
      npc.group.position.set(ws.x, wy, ws.z);
      npc.group.rotation.y = ws.rotY;
      applyWorkingArmPose(npc, 0, ws.mode);
      zGroup.add(npc.group);
      this.scene.add(zGroup);
      this.groups.push({ cx: ws.x, cz: ws.z, root: zGroup, npcs: [npc] });
      this.workers.push(npc);
    });

    this.ready = true;
  }

  update(dt, focusPos, playerCar, railwaySystem = null) {
    if (!this.ready || !focusPos) return;
    const nowSec = performance.now() * 0.001;

    // 1. Live Bus Stop Boarding / Alighting when ANY AI bus or player-driven bus stops nearby!
    if (this.busStops.length > 0 && this.busPassengers.length > 0) {
      for (let i = 0; i < this.busStops.length; i++) {
        const bs = this.busStops[i];
        bs.cooldown = Math.max(0, bs.cooldown - dt);
        if (bs.cooldown > 0) continue;

        for (let b = 0; b < this.busPassengers.length; b++) {
          const bp = this.busPassengers[b];
          const v = bp.vehicle;
          const speedAbs = Math.abs(v.mode === 'player' ? (playerCar?.speed || 0) : (v.speed || 0));
          const vx = v.mode === 'player' ? (playerCar?.x || v.x) : v.x;
          const vz = v.mode === 'player' ? (playerCar?.z || v.z) : v.z;
          const dist = Math.hypot(vx - bs.x, vz - bs.z);
          if (dist < 10.5 && speedAbs < 2.6) {
            bs.cooldown = 7.5;
            // Cycle 1–2 passengers: hide 1 waiting commuter (boards) & reveal/swap seated seat!
            const waiting = bs.waiting.find((n) => n.group.visible && n.state !== 'boarding');
            const emptySeat = bp.seats.find((s) => !s.occupied);
            const fullSeat = bp.seats.find((s) => s.occupied);
            if (waiting) {
              waiting.state = 'boarding';
              waiting.timer = 2.0;
              waiting.targetX = vx;
              waiting.targetZ = vz;
              if (emptySeat) {
                emptySeat.occupied = true;
                emptySeat.npc.group.visible = true;
              } else if (fullSeat) {
                fullSeat.occupied = false;
                fullSeat.npc.group.visible = false;
              }
            }
            break;
          }
        }
      }
    }

    // 2. Distance-cull every zone at 150m & cap simultaneous AnimationMixer updates at 14!
    let mixerBudget = MAX_ACTIVE_MIXERS;

    for (let gi = 0; gi < this.groups.length; gi++) {
      const grp = this.groups[gi];
      const dx = focusPos.x - grp.cx;
      const dz = focusPos.z - grp.cz;
      const d2 = dx * dx + dz * dz;
      const near = d2 <= CULL_DIST_SQ;
      grp.root.visible = near;
      if (!near) continue;

      for (let i = 0; i < grp.npcs.length; i++) {
        const n = grp.npcs[i];
        if (n.state === 'boarding') {
          n.timer -= dt;
          const tx = (n.targetX - n.group.position.x);
          const tz = (n.targetZ - n.group.position.z);
          const dist = Math.hypot(tx, tz) || 1;
          n.group.position.x += (tx / dist) * 1.4 * dt;
          n.group.position.z += (tz / dist) * 1.4 * dt;
          n.group.rotation.y = Math.atan2(tx, tz);
          applySimpleWalkPose(n, dt, 1.4);
          if (n.timer <= 0 || dist < 1.2) {
            // Reset cleanly back to shelter waiting spot after brief ride cycle
            n.state = 'idle';
            n.group.position.set(n.homeX, n.homeY, n.homeZ);
            n.group.rotation.y = n.rotY;
          }
        } else if (n.state === 'work') {
          applyWorkingArmPose(n, nowSec, n.workMode);
        } else if (n.state === 'idle' && n.mixer && n.idleAction && mixerBudget > 0) {
          n.idleAction.enabled = true;
          n.mixer.update(dt);
          mixerBudget--;
        }
      }
    }

    // 3. Subtle boarding step-forward at Railway & Metro Stations when train/metro halts!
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
          // Commuter 1 boards inward through open sliding doors; commuter 2 steps out onto platform!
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
          // Briefly tuck boarded commuter inside coach once doors open deeply
          n.group.visible = !(isHalted && k % 2 === 1 && Math.abs(n.localX - mg.station.side * 1.95) < 0.22);
        }
      }
    }
  }
}

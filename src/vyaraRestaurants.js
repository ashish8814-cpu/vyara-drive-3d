// Open-Air Highway Restaurants / Dhaba Dining Plazas + Living Social & Work NPC System for Vyara City
// - Reuses single cached user Avaturn model.glb via SkeletonUtils.clone (zero extra downloads!)
// - InstancedMesh tables, chairs, canopies, counters & warm dusk/night string lights
// - Solid colliders registered cleanly for counters, tables & posts (never blocking NH-53 lanes!)
// - Rich activity states: CHATTING, WALKING_TALKING, SITTING_DINING, SITTING_CHATTING, WORKING
// - Quality scaling (Low/Medium/High), 65m anim culling, 45m steam culling, 22m speech bubble culling
import * as THREE from 'three';
import { sampleHeight } from './terrain.js';
import { WORLD_CONFIG } from './config.js';
import { createShopSignTexture } from './textures.js';
import { LOCAL_MODEL_URLS, loadCachedNpcTemplate, cloneHumanNpcInstance } from './modelLoader.js';
import {
  createSpeechBubbleSprite,
  createSteamPuffEmitter,
  attachNpcProp,
  applySeatedDiningPose,
  applyChattingPose,
  applyWalkingTalkingPose,
  applyWorkActivityPose,
  formatNpcRoleLabel,
} from './npcActivities.js';

const CLOTH_TINTS = [0xffffff, 0xf8d7a8, 0xb9d8f2, 0xf5b8b8, 0xbfe5c4, 0xf7e39d, 0xd8c2f0, 0xa8d5d0, 0xf2c6a0, 0x38bdf8, 0x334155, 0xf97316];
const HAIR_TINTS = [0x1c1714, 0x2a1f18, 0x161412, 0x3b2a1e];

export function buildVyaraDiningPlazas(parentScene, nightMaterials = [], colliders = []) {
  const root = new THREE.Group();
  root.name = 'VyaraDiningPlazas';

  const woodMat = new THREE.MeshStandardMaterial({ color: 0x6f4523, roughness: 0.88 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.65, metalness: 0.18 });
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5, metalness: 0.6 });
  const gravelMat = new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.96 });
  const chairMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.68 });
  const counterMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.78 });
  const bulbMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xf59e0b, emissiveIntensity: 0.35, roughness: 0.3 });
  nightMaterials.push({ mat: bulbMat, day: 0.18, night: 1.8 });

  const plazas = [
    {
      id: 'vyara_dhaba_east',
      title: 'VYARA DHABA & RESTAURANT',
      sub: 'GUJARATI THALI • CHAI • OPEN AIR DINING',
      x: 206, z: 94, rotY: -Math.PI * 0.5, // faces West toward NH-53 apron
      tables: [[-4.2, 2.2], [0, 2.2], [4.2, 2.2], [-2.1, -1.5]],
      counterPos: [3.2, -2.5],
      steamOffset: [3.2, 1.35, -2.3],
    },
    {
      id: 'jalaram_dhaba_west',
      title: 'SHREE JALARAM RESTAURANT',
      sub: 'KATHIYAVADI • SNACKS • CHAI TAPRI',
      x: -208, z: -20, rotY: Math.PI * 0.5, // faces East toward NH-53 apron
      tables: [[-3.4, 2.0], [0.8, 2.0], [4.2, 2.0]],
      counterPos: [-2.8, -2.4],
      steamOffset: [-2.8, 1.35, -2.2],
    },
  ];

  const allTableMatrices = [];
  const allChairMatrices = [];
  const allBulbMatrices = [];
  const tableAnchors = [];
  const counterAnchors = [];
  const waiterRoutes = [];
  const steamEmitters = [];
  const dummy = new THREE.Object3D();

  plazas.forEach((pl) => {
    const gy = sampleHeight(pl.x, pl.z, false);
    const pg = new THREE.Group();
    pg.position.set(pl.x, gy, pl.z);
    pg.rotation.y = pl.rotY;

    const sinR = Math.sin(pl.rotY);
    const cosR = Math.cos(pl.rotY);
    const toWorld = (lx, lz) => ({
      x: pl.x + lx * cosR + lz * sinR,
      z: pl.z - lx * sinR + lz * cosR,
    });

    // Paved gravel courtyard & parking pullout
    const pad = new THREE.Mesh(new THREE.BoxGeometry(15.2, 0.14, 10.6), gravelMat);
    pad.position.set(0, 0.04, 0.6);
    pad.receiveShadow = true;
    pg.add(pad);

    // Overhead corrugated canopy + bamboo/steel posts + warm signboard
    const roof = new THREE.Mesh(new THREE.BoxGeometry(14.8, 0.22, 9.6), roofMat);
    roof.position.set(0, 3.65, 0.1);
    roof.castShadow = true;
    pg.add(roof);

    [[-6.8, -4.1], [6.8, -4.1], [-6.8, 4.3], [6.8, 4.3]].forEach(([px, pz]) => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 3.65, 6), poleMat);
      post.position.set(px, 1.82, pz);
      pg.add(post);
      const wp = toWorld(px, pz);
      colliders.push({ type: 'circle', x: wp.x, z: wp.z, r: 0.24 });
    });

    const signTex = createShopSignTexture(pl.title, pl.sub, '#7c2d12', '#fde047');
    const signMat = new THREE.MeshStandardMaterial({
      map: signTex, roughness: 0.42, emissive: 0x451a03, emissiveMap: signTex, emissiveIntensity: 0.18,
    });
    nightMaterials.push({ mat: signMat, day: 0.14, night: 0.92 });
    const sign = new THREE.Mesh(new THREE.BoxGeometry(11.6, 1.65, 0.22), signMat);
    sign.position.set(0, 4.55, 4.75);
    pg.add(sign);

    // Kitchen / Chai Serving Counter + solid collider + rising steam emitter
    const [cx, cz] = pl.counterPos;
    const counter = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.05, 1.25), counterMat);
    counter.position.set(cx, 0.56, cz);
    counter.castShadow = true;
    pg.add(counter);
    const topStrip = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.1, 1.32), woodMat);
    topStrip.position.set(cx, 1.12, cz);
    pg.add(topStrip);

    const wc = toWorld(cx, cz);
    const isEW = Math.abs(sinR) > 0.7;
    colliders.push({ type: 'box', x: wc.x, z: wc.z, hw: isEW ? 0.72 : 2.3, hl: isEW ? 2.3 : 0.72 });

    // Kettle prop & steam emitter on counter
    const kettle = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.28, 8), poleMat);
    kettle.position.set(cx + 0.6, 1.3, cz);
    pg.add(kettle);
    const wSteam = toWorld(pl.steamOffset[0], pl.steamOffset[2]);
    steamEmitters.push(createSteamPuffEmitter(root, wSteam.x, gy + pl.steamOffset[1], wSteam.z));

    const cookSpot = toWorld(cx, cz - 1.15);
    counterAnchors.push({ plazaId: pl.id, title: pl.title, x: cookSpot.x, y: gy + 0.1, z: cookSpot.z, rotY: pl.rotY });

    // String bulbs overhead along canopy front/back
    for (let bx = -6.0; bx <= 6.0; bx += 2.0) {
      const wb = toWorld(bx, 4.4);
      dummy.position.set(wb.x, gy + 3.4, wb.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      allBulbMatrices.push(dummy.matrix.clone());
    }

    // Wooden Dining Tables + Plastic Chairs (InstancedMesh!)
    const tWorldList = [];
    pl.tables.forEach(([tx, tz]) => {
      const wt = toWorld(tx, tz);
      dummy.position.set(wt.x, gy + 0.78, wt.z);
      dummy.rotation.set(0, pl.rotY, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      allTableMatrices.push(dummy.matrix.clone());
      colliders.push({ type: 'box', x: wt.x, z: wt.z, hw: 0.72, hl: 0.72 });
      tWorldList.push({ x: wt.x, y: gy + 0.1, z: wt.z });

      // Two facing chairs per table (seated diners face each other across table!)
      [[-1.08, 0, Math.PI * 0.5], [1.08, 0, -Math.PI * 0.5]].forEach(([ox, oz, cLocalYaw]) => {
        const wc2 = toWorld(tx + ox, tz + oz);
        dummy.position.set(wc2.x, gy + 0.34, wc2.z);
        dummy.rotation.set(0, pl.rotY + cLocalYaw, 0);
        dummy.updateMatrix();
        allChairMatrices.push(dummy.matrix.clone());
        tableAnchors.push({
          plazaId: pl.id,
          place: pl.id === 'vyara_dhaba_east' ? 'Vyara Restaurant' : 'Jalaram Restaurant',
          x: wc2.x,
          y: gy + 0.1,
          z: wc2.z,
          rotY: pl.rotY + cLocalYaw,
        });
      });
    });

    const wStart = toWorld(cx, cz + 1.25);
    waiterRoutes.push({
      plazaId: pl.id,
      place: pl.id === 'vyara_dhaba_east' ? 'Vyara Restaurant' : 'Jalaram Restaurant',
      a: { x: wStart.x, y: gy + 0.1, z: wStart.z },
      b: tWorldList[0] || { x: wStart.x, y: gy + 0.1, z: wStart.z + 2.5 },
      c: tWorldList[Math.min(1, tWorldList.length - 1)] || { x: wStart.x + 2, y: gy + 0.1, z: wStart.z + 2.5 },
    });

    root.add(pg);
  });

  // Create InstancedMeshes for Tables, Chairs, & Fairy Bulbs (tiny draw-call footprint for Android APKs!)
  if (allTableMatrices.length) {
    const tGeo = new THREE.BoxGeometry(1.45, 0.12, 1.45);
    const tIM = new THREE.InstancedMesh(tGeo, woodMat, allTableMatrices.length);
    const legGeo = new THREE.BoxGeometry(0.18, 0.72, 0.18);
    const lIM = new THREE.InstancedMesh(legGeo, poleMat, allTableMatrices.length);
    allTableMatrices.forEach((m, i) => {
      tIM.setMatrixAt(i, m);
      const lm = m.clone();
      lm.elements[13] -= 0.36;
      lIM.setMatrixAt(i, lm);
    });
    tIM.instanceMatrix.needsUpdate = true;
    lIM.instanceMatrix.needsUpdate = true;
    root.add(tIM, lIM);
  }
  if (allChairMatrices.length) {
    const cIM = new THREE.InstancedMesh(new THREE.BoxGeometry(0.48, 0.44, 0.48), chairMat, allChairMatrices.length);
    allChairMatrices.forEach((m, i) => cIM.setMatrixAt(i, m));
    cIM.instanceMatrix.needsUpdate = true;
    root.add(cIM);
  }
  if (allBulbMatrices.length) {
    const bIM = new THREE.InstancedMesh(new THREE.SphereGeometry(0.14, 6, 6), bulbMat, allBulbMatrices.length);
    allBulbMatrices.forEach((m, i) => bIM.setMatrixAt(i, m));
    bIM.instanceMatrix.needsUpdate = true;
    root.add(bIM);
  }

  parentScene.add(root);

  return {
    root,
    tableAnchors,
    counterAnchors,
    waiterRoutes,
    steamEmitters,
    plazas,
  };
}

export class LivingCitySocialManager {
  constructor(parentScene, diningPlazas, quality = 'high') {
    this.scene = parentScene;
    this.dining = diningPlazas;
    this.quality = quality;
    this.root = new THREE.Group();
    this.root.name = 'VyaraSocialNpcRoot';
    this.scene.add(this.root);
    this.npcs = [];
    this.ready = false;
    this.init();
  }

  setQuality(q) {
    this.quality = q || 'high';
    this._applyQualityVisibility();
  }

  _applyQualityVisibility() {
    for (let i = 0; i < this.npcs.length; i++) {
      const n = this.npcs[i];
      if (this.quality === 'low') n.enabledByQuality = n.priority <= 1;
      else if (this.quality === 'medium') n.enabledByQuality = n.priority <= 2;
      else n.enabledByQuality = true;
      if (!n.enabledByQuality) n.group.visible = false;
    }
  }

  _addNpc(template, spec) {
    const idx = this.npcs.length;
    const scaleMul = spec.scaleMul ?? (0.93 + ((idx * 31) % 100) / 100 * 0.12);
    const inst = cloneHumanNpcInstance(template, {
      scaleMul,
      clothingTint: spec.tint ?? CLOTH_TINTS[idx % CLOTH_TINTS.length],
      hairTint: HAIR_TINTS[idx % HAIR_TINTS.length],
      timeOffset: (idx * 0.57) % 4.0,
    });
    const holder = new THREE.Group();
    holder.add(inst.root);
    if (spec.prop) attachNpcProp(holder, spec.prop, scaleMul);
    const bubble = spec.bubble ? createSpeechBubbleSprite(2.06 * scaleMul) : null;
    if (bubble) holder.add(bubble);

    const gy = spec.y !== undefined ? spec.y : sampleHeight(spec.x, spec.z, false);
    holder.position.set(spec.x, gy, spec.z);
    holder.rotation.y = spec.rotY || 0;
    this.root.add(holder);

    const npc = {
      group: holder,
      root: inst.root,
      bubble,
      mixer: inst.mixer,
      idleAction: inst.idleAction,
      bones: inst.bones,
      boneRest: inst.boneRest,
      hipMode: inst.hipMode,
      name: spec.name,
      place: spec.place,
      activityLabel: spec.activityLabel,
      category: spec.category, // restaurant | home | work_gidc_market | beach_sea | walking_chatting
      behavior: spec.behavior, // sitting_dining | sitting_chatting | chatting | waiter | work | walk_talk
      workMode: spec.workMode || 'counter',
      isSeated: spec.behavior === 'sitting_dining' || spec.behavior === 'sitting_chatting',
      priority: spec.priority || 1, // 1=core (Low), 2=medium, 3=high
      enabledByQuality: true,
      x: spec.x, y: gy, z: spec.z,
      homeX: spec.x, homeZ: spec.z,
      rotY: spec.rotY || 0,
      phase: idx * 1.13,
      route: spec.route || null,
      routeDir: 1,
      routeT: spec.routeT ?? 0,
      axis: spec.axis || 'x',
      range: spec.range || 10,
      speed: spec.speed || 1.15,
      lookSide: spec.lookSide || 1,
    };

    // Set immediate realistic pose (zero T-pose flash!)
    if (npc.behavior === 'sitting_dining') applySeatedDiningPose(npc, idx * 0.5, 'dining');
    else if (npc.behavior === 'sitting_chatting') applySeatedDiningPose(npc, idx * 0.5, 'chatting');
    else if (npc.behavior === 'chatting') applyChattingPose(npc, idx * 0.5, idx % 2 === 0);
    else if (npc.behavior === 'work') applyWorkActivityPose(npc, idx * 0.5, npc.workMode);
    else if (npc.behavior === 'waiter') applyWorkActivityPose(npc, idx * 0.5, 'serve_tray');

    this.npcs.push(npc);
    return npc;
  }

  async init() {
    const template = await loadCachedNpcTemplate(LOCAL_MODEL_URLS.player, 1.75);
    if (!template) return;

    const d = this.dining;
    const dinerNames = ['Aarti', 'Ketan', 'Meena', 'Nilesh', 'Sonal', 'Vijay', 'Rekha', 'Harish', 'Pooja', 'Gopal'];
    // 1. RESTAURANTS / DHABAS: Seated diners, tray waiters, chai cooks, chatting entrance guests!
    d.tableAnchors.slice(0, 8).forEach((ta, i) => {
      this._addNpc(template, {
        name: dinerNames[i % dinerNames.length],
        place: ta.place,
        activityLabel: i % 2 === 0 ? 'Dining & Chatting' : 'Having Thali',
        category: 'restaurant',
        behavior: i % 2 === 0 ? 'sitting_dining' : 'sitting_chatting',
        x: ta.x, y: ta.y, z: ta.z, rotY: ta.rotY,
        prop: i % 3 === 0 ? 'chai_cup' : null,
        bubble: i % 2 === 0,
        priority: i < 4 ? 1 : (i < 6 ? 2 : 3),
      });
    });
    d.waiterRoutes.forEach((wr, i) => {
      this._addNpc(template, {
        name: i === 0 ? 'Suresh' : 'Raju',
        place: wr.place,
        activityLabel: 'Serving Table',
        category: 'restaurant',
        behavior: 'waiter',
        workMode: 'serve_tray',
        tint: 0xf8fafc,
        x: wr.a.x, y: wr.a.y, z: wr.a.z,
        route: [wr.a, wr.b, wr.c],
        prop: 'serve_tray',
        priority: 1,
      });
    });
    if (d.waiterRoutes[0]) {
      this._addNpc(template, {
        name: 'Deepak',
        place: d.waiterRoutes[0].place,
        activityLabel: 'Serving Chai',
        category: 'restaurant',
        behavior: 'waiter',
        workMode: 'serve_tray',
        tint: 0x38bdf8,
        x: d.waiterRoutes[0].b.x, y: d.waiterRoutes[0].b.y, z: d.waiterRoutes[0].b.z,
        route: [d.waiterRoutes[0].c, d.waiterRoutes[0].a],
        prop: 'serve_tray',
        priority: 2,
      });
    }
    d.counterAnchors.forEach((ca, i) => {
      this._addNpc(template, {
        name: i === 0 ? 'Mahesh' : 'Ramesh',
        place: ca.plazaId === 'vyara_dhaba_east' ? 'Vyara Restaurant' : 'Jalaram Restaurant',
        activityLabel: 'Making Chai & Food',
        category: 'restaurant',
        behavior: 'work',
        workMode: 'cook_chai',
        tint: 0xf97316,
        x: ca.x, y: ca.y, z: ca.z, rotY: ca.rotY,
        priority: 1,
      });
    });
    // Standing chatting guests near East Dhaba entrance
    [
      { x: 199.5, z: 89.2, rotY: 0.4, name: 'Kiran', bubble: true },
      { x: 200.2, z: 90.6, rotY: Math.PI + 0.3, name: 'Hetal', bubble: false },
    ].forEach((g) => {
      this._addNpc(template, {
        name: g.name, place: 'Vyara Restaurant', activityLabel: 'Chatting',
        category: 'restaurant', behavior: 'chatting', x: g.x, z: g.z, rotY: g.rotY,
        bubble: g.bubble, priority: 2,
      });
    });

    // 2. HOMES & PEACEFUL GAM (Veranda/otla chatting, sweeping, watering plants, well chatting!)
    const gamHomeSpecs = [
      { x: 241.3, z: 213.3, rotY: Math.PI * 0.5, name: 'Dinesh', place: 'Home V-10', activityLabel: 'Chatting on Otla', behavior: 'sitting_chatting', prop: 'chai_cup', bubble: true, p: 1 },
      { x: 242.7, z: 213.3, rotY: -Math.PI * 0.5, name: 'Bhavna', place: 'Home V-10', activityLabel: 'Tea & Chatting', behavior: 'sitting_chatting', prop: 'chai_cup', p: 1 },
      { x: 246.5, z: 211.0, rotY: -0.4, name: 'Savita', place: 'Home V-10 Yard', activityLabel: 'Sweeping Courtyard', behavior: 'work', workMode: 'sweep', prop: 'sweep', p: 1 },
      { x: 237.5, z: 211.5, rotY: 0.6, name: 'Nitin', place: 'Home V-10 Garden', activityLabel: 'Watering Plants', behavior: 'work', workMode: 'water_plants', prop: 'water_plants', p: 2 },
      { x: 242.6, z: 196.2, rotY: Math.PI * 0.5, name: 'Kanti', place: 'Gam Well (Kuvo)', activityLabel: 'Chatting', behavior: 'chatting', bubble: true, p: 1 },
      { x: 244.0, z: 196.2, rotY: -Math.PI * 0.5, name: 'Lata', place: 'Gam Well (Kuvo)', activityLabel: 'Chatting', behavior: 'chatting', p: 1 },
      { x: -84.2, z: -10.5, rotY: Math.PI * 0.5, name: 'Prakash', place: 'Kanpura Home', activityLabel: 'Chatting', behavior: 'chatting', bubble: true, p: 2 },
      { x: -82.8, z: -10.5, rotY: -Math.PI * 0.5, name: 'Usha', place: 'Kanpura Home', activityLabel: 'Chatting', behavior: 'chatting', p: 2 },
      { x: 76.2, z: 56.0, rotY: Math.PI * 0.5, name: 'Sanjay', place: 'Home H-102', activityLabel: 'Neighbor Chat', behavior: 'chatting', bubble: true, p: 3 },
      { x: 77.6, z: 56.0, rotY: -Math.PI * 0.5, name: 'Neha', place: 'Home H-102', activityLabel: 'Neighbor Chat', behavior: 'chatting', p: 3 },
      // Walking & talking pair on Peaceful Gam lane!
      { x: 234, z: 188.2, name: 'Sejal', place: 'Gam Lane', activityLabel: 'Walking & Talking', behavior: 'walk_talk', category: 'walking_chatting', axis: 'x', range: 8.5, speed: 1.05, lookSide: 1, bubble: true, p: 2 },
      { x: 234, z: 189.4, name: 'Komal', place: 'Gam Lane', activityLabel: 'Walking & Talking', behavior: 'walk_talk', category: 'walking_chatting', axis: 'x', range: 8.5, speed: 1.05, lookSide: -1, p: 2 },
    ];
    gamHomeSpecs.forEach((h) => this._addNpc(template, { ...h, category: h.category || 'home', priority: h.p }));

    // 3. WORKPLACES (Toll Plaza, Market bargaining, Custom Garage, Petrol Pump, GIDC Industrial, Farms!)
    const cg = WORLD_CONFIG.landmarks.customGarage;
    const pp = WORLD_CONFIG.landmarks.petrolPump;
    const tp = WORLD_CONFIG.landmarks.tollPlaza;
    const workSpecs = [
      // NH-53 Toll Plaza staff (immediately visible near spawn!)
      { x: tp.x - 10.6, z: tp.z + 2.8, rotY: Math.PI * 0.5, name: 'Toll Raju', place: 'NH-53 Toll', activityLabel: 'Directing Traffic', behavior: 'work', workMode: 'guard_wave', tint: 0xf97316, prop: 'hard_hat', p: 1 },
      { x: tp.x + 10.6, z: tp.z - 2.6, rotY: -Math.PI * 0.5, name: 'Toll Mohan', place: 'NH-53 Toll', activityLabel: 'Lane Check', behavior: 'work', workMode: 'inspect', tint: 0xeab308, prop: 'hard_hat', p: 1 },
      { x: tp.x - 12.2, z: tp.z + 10.5, rotY: 0.4, name: 'Kamla', place: 'NH-53 Shoulder', activityLabel: 'Road Sweeping', behavior: 'work', workMode: 'sweep', tint: 0xf5b8b8, prop: 'sweep', p: 2 },
      { x: tp.x + 13.0, z: tp.z + 9.2, rotY: -Math.PI * 0.6, name: 'Chotu Bhai', place: 'Toll Chai Stall', activityLabel: 'Pouring Chai', behavior: 'work', workMode: 'cook_chai', tint: 0xf97316, prop: 'chai_cup', p: 2 },

      // Vyara Market & Chowk vendors / crate workers / cleaners
      { x: 100.5, z: -85.0, rotY: 0, name: 'Paresh', place: 'Vyara Market', activityLabel: 'Bargaining & Chatting', behavior: 'work', workMode: 'shop_bargain', bubble: true, p: 1 },
      { x: 100.5, z: -83.6, rotY: Math.PI, name: 'Geeta', place: 'Vyara Market', activityLabel: 'Shopping', behavior: 'chatting', p: 1 },
      { x: 93.2, z: -81.0, rotY: Math.PI * 0.5, name: 'Ramesh', place: 'Vyara Market', activityLabel: 'Unloading Crates', behavior: 'waiter', workMode: 'carry', tint: 0x38bdf8, prop: 'carry', route: [{ x: 93.2, z: -81.0 }, { x: 98.0, z: -81.0 }], p: 2 },
      { x: 108.5, z: -88.2, rotY: 0.3, name: 'Meena', place: 'Sabzi Mandi', activityLabel: 'Selling Vegetables', behavior: 'work', workMode: 'shop_bargain', tint: 0xbfe5c4, p: 2 },
      { x: 47.2, z: 37.5, rotY: -0.6, name: 'Harish', place: 'Vyara Chowk', activityLabel: 'Sweeping Footpath', behavior: 'work', workMode: 'sweep', tint: 0xf8d7a8, prop: 'sweep', p: 2 },
      { x: -6.0, z: 107.6, rotY: 0, name: 'Ashok', place: 'Sai Mall Shop', activityLabel: 'Shopkeeper', behavior: 'work', workMode: 'shop_bargain', p: 2 },
      { x: -6.0, z: 109.0, rotY: Math.PI, name: 'Trupti', place: 'Sai Mall Shop', activityLabel: 'Chatting', behavior: 'chatting', bubble: true, p: 2 },

      // Vyara Custom Garage mechanics safely beside entrance bay (clear of car entry lane!)
      { x: cg.x + 4.8, z: cg.z - 6.6, rotY: 0.4, name: 'Alpesh', place: 'Custom Garage', activityLabel: 'Mechanic Working', behavior: 'work', workMode: 'mechanic', tint: 0x1d4ed8, prop: 'hard_hat', p: 1 },
      { x: cg.x + 6.3, z: cg.z - 6.2, rotY: -0.7, name: 'Manoj', place: 'Custom Garage', activityLabel: 'Welding Frame', behavior: 'work', workMode: 'weld', tint: 0x334155, prop: 'hard_hat', p: 2 },
      { x: cg.x - 5.2, z: cg.z - 5.8, rotY: 1.1, name: 'Suresh', place: 'Custom Garage', activityLabel: 'Carrying Parts', behavior: 'work', workMode: 'carry', tint: 0x0f766e, prop: 'carry', p: 3 },

      // Petrol Pump attendants & supervisor
      { x: pp.x - 3.6, z: pp.z + 1.4, rotY: 0, name: 'Naresh', place: 'Petrol Pump', activityLabel: 'Refuelling Duty', behavior: 'work', workMode: 'counter', tint: 0x2563eb, p: 1 },
      { x: pp.x + 3.6, z: pp.z + 1.4, rotY: 0, name: 'Bharat', place: 'Petrol Pump', activityLabel: 'Pump Attendant', behavior: 'work', workMode: 'counter', tint: 0x38bdf8, p: 2 },
      { x: pp.x - 7.8, z: pp.z - 2.6, rotY: 0.5, name: 'Dilip', place: 'Petrol Pump', activityLabel: 'Checking Gauges', behavior: 'work', workMode: 'inspect', tint: 0x1e40af, p: 3 },

      // Extra GIDC Industrial Area working crew (welders, dock crate loaders, safety inspectors!)
      { x: 256.0, z: -38.0, rotY: -Math.PI * 0.5, name: 'Kishore', place: 'GIDC Unit 1', activityLabel: 'Textile Loom Duty', behavior: 'work', workMode: 'mechanic', tint: 0x1d4ed8, prop: 'hard_hat', p: 1 },
      { x: 263.5, z: -48.0, rotY: 0, name: 'Vinod', place: 'GIDC Unit 2', activityLabel: 'Loading Pallets', behavior: 'waiter', workMode: 'carry', tint: 0x0f766e, prop: 'carry', route: [{ x: 263.5, z: -48.0 }, { x: 268.0, z: -48.0 }], p: 1 },
      { x: 258.0, z: -60.5, rotY: Math.PI * 0.4, name: 'Govind', place: 'GIDC Unit 3', activityLabel: 'Steel Welding', behavior: 'work', workMode: 'weld', tint: 0x334155, prop: 'hard_hat', p: 2 },
      { x: 245.5, z: -53.0, rotY: -0.6, name: 'Hemant', place: 'GIDC Main Gate', activityLabel: 'Safety Supervisor', behavior: 'work', workMode: 'binoculars', tint: 0xf97316, prop: 'binoculars', p: 2 },
      { x: 271.5, z: -32.0, rotY: Math.PI, name: 'Rakesh', place: 'GIDC Unit 4', activityLabel: 'Dairy Dispatch', behavior: 'work', workMode: 'carry', tint: 0x38bdf8, prop: 'carry', p: 3 },
      { x: 274.0, z: -58.0, rotY: -1.2, name: 'Bhavesh', place: 'GIDC Unit 5', activityLabel: 'Auto Assembly', behavior: 'work', workMode: 'mechanic', tint: 0x1e40af, prop: 'hard_hat', p: 3 },

      // Peaceful Gam Farmers & Village Workers
      { x: 224, z: 205, rotY: 1.1, name: 'Jignesh', place: 'Gam Farm', activityLabel: 'Farming Crops', behavior: 'work', workMode: 'farm', tint: 0xf8d7a8, p: 1 },
      { x: 258, z: 193, rotY: -0.9, name: 'Rina', place: 'Gam Farm', activityLabel: 'Farming Crops', behavior: 'work', workMode: 'farm', tint: 0xbfe5c4, p: 3 },
      { x: 230, z: 218, rotY: 0.3, name: 'Shambu', place: 'Gam Field', activityLabel: 'Watering Crops', behavior: 'work', workMode: 'water_plants', tint: 0xf7e39d, prop: 'water_plants', p: 2 },
      { x: 248, z: 199, rotY: -0.8, name: 'Rekha', place: 'Gam Courtyard', activityLabel: 'Sweeping Path', behavior: 'work', workMode: 'sweep', tint: 0xf5b8b8, prop: 'sweep', p: 3 },
    ];
    workSpecs.forEach((w) => this._addNpc(template, { ...w, category: 'work_gidc_market', priority: w.p }));

    // 4. SEA BEACH AREA (strictly dry sand z >= -312 — vendors, sitting umbrella friends, lifeguard, walking-talking pair!)
    const beachSpecs = [
      { x: -72, z: -286.6, rotY: Math.PI, name: 'Vikram', place: 'Beach Chai Cart', activityLabel: 'Making Chai', behavior: 'work', workMode: 'cook_chai', tint: 0xf97316, p: 1 },
      { x: -72.8, z: -288.2, rotY: 0.25, name: 'Kavita', place: 'Beach Chai Cart', activityLabel: 'Ordering Chai', behavior: 'chatting', bubble: true, p: 2 },
      { x: -34, z: -286.6, rotY: Math.PI, name: 'Shankar', place: 'Nariyal Stall', activityLabel: 'Serving Coconuts', behavior: 'work', workMode: 'shop_bargain', tint: 0x10b981, p: 1 },
      { x: -33.4, z: -288.1, rotY: -0.2, name: 'Smita', place: 'Nariyal Stall', activityLabel: 'Chatting', behavior: 'chatting', bubble: true, p: 2 },
      { x: -34.8, z: -288.3, rotY: 0.35, name: 'Gaurav', place: 'Nariyal Stall', activityLabel: 'Chatting', behavior: 'chatting', p: 3 },
      { x: 38.0, z: -287.2, rotY: Math.PI, name: 'Sunil', place: 'Beach Corn Stall', activityLabel: 'Roasting Corn', behavior: 'work', workMode: 'cook_chai', tint: 0xfacc15, p: 2 },
      { x: -16.0, z: -294.0, rotY: 0.6, name: 'Mohan', place: 'Sea Beach', activityLabel: 'Cleaning Sand', behavior: 'work', workMode: 'sweep', tint: 0x0f766e, prop: 'sweep', p: 3 },
      // Friends seated relaxing under beach umbrellas
      { x: -62.7, z: -290.5, rotY: Math.PI * 0.5, name: 'Neha', place: 'Sea Beach', activityLabel: 'Relaxing & Chatting', behavior: 'sitting_chatting', bubble: true, p: 1 },
      { x: -61.3, z: -290.5, rotY: -Math.PI * 0.5, name: 'Raj', place: 'Sea Beach', activityLabel: 'Relaxing & Chatting', behavior: 'sitting_chatting', p: 1 },
      { x: 13.3, z: -290.5, rotY: Math.PI * 0.5, name: 'Priya', place: 'Sea Beach', activityLabel: 'Sea View & Chat', behavior: 'sitting_chatting', bubble: true, p: 2 },
      { x: 14.7, z: -290.5, rotY: -Math.PI * 0.5, name: 'Ankit', place: 'Sea Beach', activityLabel: 'Sea View & Chat', behavior: 'sitting_chatting', p: 2 },
      // Beach Lifeguard standing watch safely on firm dry sand!
      { x: 0, z: -308.0, rotY: Math.PI, name: 'Lifeguard Dev', place: 'Sea Beach Watch', activityLabel: 'Lifeguard Duty', behavior: 'work', workMode: 'lifeguard', tint: 0xef4444, prop: 'binoculars', p: 1 },
      // Walking & talking pair along dry sand shoreline
      { x: -12, z: -301.0, name: 'Rohan', place: 'Sea Beach', activityLabel: 'Walking & Talking', behavior: 'walk_talk', axis: 'x', range: 14, speed: 1.15, lookSide: 1, bubble: true, p: 2 },
      { x: -12, z: -302.1, name: 'Diya', place: 'Sea Beach', activityLabel: 'Walking & Talking', behavior: 'walk_talk', axis: 'x', range: 14, speed: 1.15, lookSide: -1, p: 2 },
    ];
    beachSpecs.forEach((b) => this._addNpc(template, { ...b, category: 'beach_sea', priority: b.p }));

    this._applyQualityVisibility();
    this.ready = true;
  }

  getRosterCounts() {
    const out = { total: 0, restaurant: 0, home: 0, work_gidc_market: 0, beach_sea: 0, walking_chatting: 0 };
    for (let i = 0; i < this.npcs.length; i++) {
      const n = this.npcs[i];
      if (!n.enabledByQuality) continue;
      out.total++;
      if (out[n.category] !== undefined) out[n.category]++;
    }
    return out;
  }

  update(dt, focusPos) {
    if (!this.ready || !focusPos) return;
    const t = performance.now() * 0.001;

    // Steam emitters distance-culled beyond 45m
    if (this.dining?.steamEmitters) {
      for (let i = 0; i < this.dining.steamEmitters.length; i++) {
        const em = this.dining.steamEmitters[i];
        const nearSteam = Math.hypot(em.x - focusPos.x, em.z - focusPos.z) < 45;
        em.update(t, nearSteam);
      }
    }

    let mixerBudget = 12;
    for (let i = 0; i < this.npcs.length; i++) {
      const n = this.npcs[i];
      if (!n.enabledByQuality) continue;
      const dist = Math.hypot(n.x - focusPos.x, n.z - focusPos.z);
      const visible = dist < 135;
      n.group.visible = visible;
      if (!visible) continue;

      if (n.bubble) {
        n.bubble.visible = dist < 22 && Math.sin(t * 0.9 + n.phase) > -0.35;
      }

      // Skip bone animation beyond 65m for smooth Android mobile FPS!
      if (dist > 65) continue;

      const pe = n._physEntry;
      if (pe && pe.reactState !== 'normal' && !n.isSeated) {
        if (pe.reactState === 'dodge') applyWalkingTalkingPose(n, dt, 3.6, 0);
        continue;
      }

      if (n.behavior === 'sitting_dining') {
        applySeatedDiningPose(n, t, 'dining');
      } else if (n.behavior === 'sitting_chatting') {
        applySeatedDiningPose(n, t, 'chatting');
      } else if (n.behavior === 'chatting') {
        applyChattingPose(n, t, Math.sin(t * 0.7 + n.phase) > -0.2);
      } else if (n.behavior === 'work') {
        applyWorkActivityPose(n, t, n.workMode);
      } else if (n.behavior === 'waiter' && n.route?.length >= 2) {
        const tgt = n.route[Math.min(n.route.length - 1, Math.max(0, n.routeDir >= 0 ? 1 : 0))];
        const dx = tgt.x - n.x;
        const dz = tgt.z - n.z;
        const d = Math.hypot(dx, dz);
        if (d < 0.75) {
          n.routeDir = -n.routeDir;
        } else {
          n.x += (dx / d) * 1.45 * dt;
          n.z += (dz / d) * 1.45 * dt;
          n.rotY = Math.atan2(dx, dz);
        }
        n.y = sampleHeight(n.x, n.z, false) + 0.08;
        n.group.position.set(n.x, n.y, n.z);
        n.group.rotation.y = n.rotY;
        applyWalkingTalkingPose(n, dt, 1.35, 0);
        applyWorkActivityPose(n, t, 'serve_tray');
      } else if (n.behavior === 'walk_talk') {
        const step = (n.routeDir || 1) * n.speed * dt;
        if (n.axis === 'z') {
          n.z += step;
          if (n.z > n.homeZ + n.range) n.routeDir = -1;
          else if (n.z < n.homeZ - n.range) n.routeDir = 1;
          n.rotY = n.routeDir > 0 ? 0 : Math.PI;
        } else {
          n.x += step;
          if (n.x > n.homeX + n.range) n.routeDir = -1;
          else if (n.x < n.homeX - n.range) n.routeDir = 1;
          n.rotY = n.routeDir > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
        }
        n.y = sampleHeight(n.x, n.z, false);
        n.group.position.set(n.x, n.y, n.z);
        n.group.rotation.y = n.rotY;
        applyWalkingTalkingPose(n, dt, n.speed, n.lookSide);
      } else if (n.mixer && n.idleAction && mixerBudget > 0 && dist <= 55) {
        n._mAcc = (n._mAcc || 0) + dt;
        if (dist <= 28 || ((i + (this._tick = ((this._tick || 0) + 1) & 1023)) % 3 === 0)) {
          n.mixer.update(n._mAcc);
          n._mAcc = 0;
          mixerBudget--;
        }
      }
    }
  }

  getLabelCandidates(focusPos, maxDist = 22) {
    const out = [];
    for (let i = 0; i < this.npcs.length; i++) {
      const n = this.npcs[i];
      if (!n.group.visible || !n.enabledByQuality) continue;
      const d = Math.hypot(n.x - focusPos.x, n.z - focusPos.z);
      if (d <= maxDist) {
        out.push({
          d,
          x: n.x,
          y: n.y,
          z: n.z,
          text: formatNpcRoleLabel(n.name, n.place, n.activityLabel),
        });
      }
    }
    return out;
  }
}

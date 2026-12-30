// Isolated Living Human NPCs for Jungle Hill Sanctuary (Dang / Songadh Ghats)
// Strictly mounted inside jungleMap.root — zero leaking into Vyara City!
// Reuses the persistent global model.glb cache via SkeletonUtils.clone (zero extra downloads!)
import * as THREE from 'three';
import { LOCAL_MODEL_URLS, loadCachedNpcTemplate, cloneHumanNpcInstance } from './modelLoader.js';
import {
  createSpeechBubbleSprite,
  createSteamPuffEmitter,
  attachNpcProp,
  applyChattingPose,
  applyWorkActivityPose,
  formatNpcRoleLabel,
} from './npcActivities.js';

const RANGER_TINT = 0x5c6648; // Forest khaki uniform
const TOURIST_TINTS = [0xffffff, 0xf8d7a8, 0xb9d8f2, 0xf5b8b8, 0xf7e39d, 0xd8c2f0, 0x38bdf8, 0xf97316];
const HAIR_TINTS = [0x1c1714, 0x2a1f18, 0x161412, 0x3b2a1e];

export class JungleHumanManager {
  constructor(jungleMap, quality = 'high') {
    this.map = jungleMap;
    this.quality = quality;
    this.root = new THREE.Group();
    this.root.name = 'JungleHumansRoot';
    this.map.root.add(this.root);
    this.npcs = [];
    this.steamEmitters = [];
    this.ready = false;

    this._buildForestChaiKiosk();
    this._initNpcs();
  }

  _buildForestChaiKiosk() {
    const base = this.map.roadSamples[16];
    if (!base) return;
    const yaw = Math.atan2(base.tx, base.tz);
    const kx = base.x + base.rx * 13.8;
    const kz = base.z + base.rz * 13.8;
    const ky = this.map.sampleBarycentricTerrainY(kx, kz);

    const g = new THREE.Group();
    g.position.set(kx, ky, kz);
    g.rotation.y = yaw + Math.PI * 0.5;
    const wood = new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.9 });
    const roofM = new THREE.MeshStandardMaterial({ color: 0x14532d, roughness: 0.8 });
    const counterM = new THREE.MeshStandardMaterial({ color: 0xd6c7a1, roughness: 0.84 });

    const counter = new THREE.Mesh(new THREE.BoxGeometry(3.8, 1.05, 1.2), counterM);
    counter.position.set(0, 0.52, 0);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.2, 2.8), roofM);
    roof.position.set(0, 2.65, 0);
    [[-1.8, -1.0], [1.8, -1.0], [-1.8, 1.0], [1.8, 1.0]].forEach(([px, pz]) => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.65, 6), wood);
      post.position.set(px, 1.32, pz);
      g.add(post);
    });
    g.add(counter, roof);
    this.root.add(g);

    // Solid kiosk collider strictly off the road lane!
    this.map.collisionWorld.addObb(kx, kz, 2.0, 0.75, yaw + Math.PI * 0.5, ky - 1, ky + 3, 'wall');
    this.steamEmitters.push(createSteamPuffEmitter(this.root, kx, ky + 1.32, kz));
    this.kioskAnchor = { x: kx, y: ky, z: kz, rx: base.rx, rz: base.rz, yaw };
  }

  _addNpc(template, spec) {
    const idx = this.npcs.length;
    const scaleMul = spec.scaleMul ?? (0.93 + ((idx * 27) % 100) / 100 * 0.12);
    const inst = cloneHumanNpcInstance(template, {
      scaleMul,
      clothingTint: spec.tint ?? TOURIST_TINTS[idx % TOURIST_TINTS.length],
      hairTint: HAIR_TINTS[idx % HAIR_TINTS.length],
      timeOffset: (idx * 0.61) % 3.5,
    });
    const holder = new THREE.Group();
    holder.userData.isSharedHumanCache = true;
    holder.add(inst.root);
    if (spec.prop) attachNpcProp(holder, spec.prop, scaleMul);
    if (spec.hat) attachNpcProp(holder, spec.hat, scaleMul);
    const bubble = spec.bubble ? createSpeechBubbleSprite(2.06 * scaleMul) : null;
    if (bubble) holder.add(bubble);

    const gy = spec.y !== undefined ? spec.y : this.map.sampleBarycentricTerrainY(spec.x, spec.z);
    holder.position.set(spec.x, gy, spec.z);
    holder.rotation.y = spec.rotY || 0;
    this.root.add(holder);

    const npc = {
      group: holder,
      root: inst.root,
      bubble,
      bones: inst.bones,
      boneRest: inst.boneRest,
      hipMode: inst.hipMode,
      idleAction: inst.idleAction,
      name: spec.name,
      place: spec.place,
      activityLabel: spec.activityLabel,
      behavior: spec.behavior || 'chatting', // chatting | work
      workMode: spec.workMode || 'inspect',
      x: spec.x, y: gy, z: spec.z, rotY: spec.rotY || 0,
      phase: idx * 1.19,
      priority: spec.priority || 1,
      enabledByQuality: true,
    };
    if (npc.behavior === 'work') applyWorkActivityPose(npc, idx * 0.5, npc.workMode);
    else applyChattingPose(npc, idx * 0.5, idx % 2 === 0);
    this.npcs.push(npc);
  }

  async _initNpcs() {
    const template = await loadCachedNpcTemplate(LOCAL_MODEL_URLS.player, 1.75);
    if (!template) return;

    const base = this.map.roadSamples[16];
    const wf = this.map.waterfallSample;
    const wt = this.map.watchtowerSample;
    const k = this.kioskAnchor;

    // 1. Base Checkpost Gate (2 Forest Rangers) & Forest Chai Kiosk (1 vendor + 3 chatting visitors)
    if (base) {
      const bYaw = Math.atan2(base.tx, base.tz);
      this._addNpc(template, {
        name: 'Ranger Patel', place: 'Base Checkpost', activityLabel: 'Gate Duty',
        behavior: 'work', workMode: 'guard_wave', tint: RANGER_TINT, hat: 'ranger_hat',
        x: base.x - base.rx * (base.halfWidth + 2.2), z: base.z - base.rz * (base.halfWidth + 2.2), rotY: bYaw + Math.PI, priority: 1,
      });
      this._addNpc(template, {
        name: 'Ranger Rathod', place: 'Checkpost Cabin', activityLabel: 'On Duty',
        behavior: 'work', workMode: 'inspect', tint: RANGER_TINT, hat: 'ranger_hat',
        x: base.x - base.rx * 7.6, z: base.z - base.rz * 7.6 + 2.4, rotY: bYaw + 0.4, priority: 1,
      });
    }
    if (k) {
      this._addNpc(template, {
        name: 'Chai Bhai', place: 'Forest Chai Kiosk', activityLabel: 'Making Chai',
        behavior: 'work', workMode: 'cook_chai', tint: 0xf97316,
        x: k.x + k.rx * 1.1, z: k.z + k.rz * 1.1, rotY: k.yaw - Math.PI * 0.5, priority: 1,
      });
      this._addNpc(template, {
        name: 'Kalu Helper', place: 'Forest Chai Kiosk', activityLabel: 'Carrying Supplies',
        behavior: 'work', workMode: 'carry', tint: 0x0f766e, prop: 'carry',
        x: k.x - k.rx * 2.0 + Math.sin(k.yaw) * 1.9, y: k.y, z: k.z - k.rz * 2.0 + Math.cos(k.yaw) * 1.9, rotY: k.yaw - Math.PI * 0.4, priority: 2,
      });
      this._addNpc(template, {
        name: 'Amit', place: 'Forest Chai Kiosk', activityLabel: 'Chatting',
        behavior: 'chatting', bubble: true,
        x: k.x - k.rx * 1.4, z: k.z - k.rz * 1.4 - 0.7, rotY: k.yaw + 0.3, priority: 1,
      });
      this._addNpc(template, {
        name: 'Pooja', place: 'Forest Chai Kiosk', activityLabel: 'Chatting',
        behavior: 'chatting',
        x: k.x - k.rx * 1.4, z: k.z - k.rz * 1.4 + 0.7, rotY: k.yaw + Math.PI - 0.3, priority: 2,
      });
      this._addNpc(template, {
        name: 'Rohan', place: 'Forest Chai Kiosk', activityLabel: 'Having Chai',
        behavior: 'work', workMode: 'shop_bargain',
        x: k.x - k.rx * 2.4, z: k.z - k.rz * 2.4, rotY: k.yaw + Math.PI * 0.5, priority: 3,
      });
    }

    // 2. Zarnu Pul Waterfall Bridge Pullout Tourists & Patrol Workers (OUTSIDE road guardrails!)
    if (wf) {
      const pOff = wf.halfWidth + 2.9;
      this._addNpc(template, {
        name: 'Meera', place: 'Zarnu Pul', activityLabel: 'Taking Waterfall Photo',
        behavior: 'work', workMode: 'photo', prop: 'photo',
        x: wf.x + wf.rx * pOff, z: wf.z + wf.rz * pOff, rotY: Math.atan2(-wf.rx, -wf.rz), priority: 1,
      });
      this._addNpc(template, {
        name: 'Neha', place: 'Zarnu Pul', activityLabel: 'Chatting',
        behavior: 'chatting', bubble: true,
        x: wf.x + wf.rx * (pOff + 0.6) - wf.tx * 2.5, z: wf.z + wf.rz * (pOff + 0.6) - wf.tz * 2.5, rotY: Math.atan2(wf.tx, wf.tz), priority: 1,
      });
      this._addNpc(template, {
        name: 'Vikram', place: 'Zarnu Pul', activityLabel: 'Chatting',
        behavior: 'chatting',
        x: wf.x + wf.rx * (pOff + 0.6) - wf.tx * 1.1, z: wf.z + wf.rz * (pOff + 0.6) - wf.tz * 1.1, rotY: Math.atan2(-wf.tx, -wf.tz), priority: 2,
      });
      this._addNpc(template, {
        name: 'Ranger Gamit', place: 'Zarnu Pul', activityLabel: 'Bridge Safety Check',
        behavior: 'work', workMode: 'inspect', tint: RANGER_TINT, hat: 'ranger_hat',
        x: wf.x - wf.rx * (pOff + 0.5), z: wf.z - wf.rz * (pOff + 0.5), rotY: Math.atan2(wf.rx, wf.rz), priority: 2,
      });
    }
    const p1 = this.map.roadSamples[95];
    const p2 = this.map.roadSamples[275];
    const p3 = this.map.roadSamples[180];
    if (p1) {
      this._addNpc(template, {
        name: 'Patrol Ajay', place: 'Lower Ghat Trail', activityLabel: 'Checking Signs',
        behavior: 'work', workMode: 'inspect', tint: RANGER_TINT, hat: 'ranger_hat',
        x: p1.x - p1.rx * (p1.halfWidth + 2.6), z: p1.z - p1.rz * (p1.halfWidth + 2.6), rotY: Math.atan2(p1.rx, p1.rz), priority: 2,
      });
    }
    if (p2) {
      this._addNpc(template, {
        name: 'Patrol Sita', place: 'Upper Ghat Trail', activityLabel: 'Trail Inspection',
        behavior: 'work', workMode: 'inspect', tint: RANGER_TINT, hat: 'ranger_hat',
        x: p2.x - p2.rx * (p2.halfWidth + 2.6), z: p2.z - p2.rz * (p2.halfWidth + 2.6), rotY: Math.atan2(p2.rx, p2.rz), priority: 3,
      });
    }
    if (p3) {
      this._addNpc(template, {
        name: 'Worker Vasava', place: 'Mid Ghat Curve', activityLabel: 'Clearing Leaves',
        behavior: 'work', workMode: 'sweep', tint: 0xf97316, prop: 'sweep',
        x: p3.x + p3.rx * (p3.halfWidth + 2.4), z: p3.z + p3.rz * (p3.halfWidth + 2.4), rotY: Math.atan2(-p3.rx, -p3.rz), priority: 2,
      });
    }

    // 3. Mid-Hill Wildlife Watchtower (2 elevated spotters w/ binoculars + 3 visitors/staff at base pullout!)
    if (wt) {
      const gx = wt.x + 14;
      const gz = wt.z - 10;
      const gy = this.map.sampleBarycentricTerrainY(gx, gz);
      const deckY = gy + 8.58;
      this._addNpc(template, {
        name: 'Ranger Joshi', place: 'Watchtower', activityLabel: 'Spotting Wildlife',
        behavior: 'work', workMode: 'binoculars', prop: 'binoculars', hat: 'ranger_hat', tint: RANGER_TINT,
        x: gx, y: deckY, z: gz + 1.8, rotY: 0, priority: 1,
      });
      this._addNpc(template, {
        name: 'Ranger Desai', place: 'Watchtower', activityLabel: 'On Duty',
        behavior: 'work', workMode: 'inspect', hat: 'ranger_hat', tint: RANGER_TINT,
        x: gx - 1.6, y: deckY, z: gz - 1.2, rotY: -Math.PI * 0.6, priority: 2,
      });
      this._addNpc(template, {
        name: 'Kiran', place: 'Watchtower Pullout', activityLabel: 'Chatting',
        behavior: 'chatting', bubble: true,
        x: gx - 5.2, z: gz + 4.2, rotY: Math.PI * 0.5, priority: 1,
      });
      this._addNpc(template, {
        name: 'Hetal', place: 'Watchtower Pullout', activityLabel: 'Chatting',
        behavior: 'chatting',
        x: gx - 3.9, z: gz + 4.2, rotY: -Math.PI * 0.5, priority: 2,
      });
      this._addNpc(template, {
        name: 'Nikhil', place: 'Watchtower Pullout', activityLabel: 'Wildlife Photography',
        behavior: 'work', workMode: 'photo', prop: 'photo',
        x: gx - 2.4, z: gz + 6.0, rotY: 0.25, priority: 2,
      });
    }

    // 4. Hilltop Summit 920m Viewpoint Plateau (near stone parapet rim, clear of vehicle turning pad!)
    const sx = 0, sz = -148, sy = this.map.summitY + 0.04;
    [
      { x: 16.5, z: -152, rotY: -0.9, name: 'Sonal', act: 'Enjoying View', beh: 'chatting', bubble: true, p: 1 },
      { x: 17.6, z: -150.8, rotY: Math.PI - 0.8, name: 'Vijay', act: 'Chatting', beh: 'chatting', p: 1 },
      { x: 12.2, z: -164.2, rotY: 0.2, name: 'Rekha', act: 'Taking Summit Photo', beh: 'work', workMode: 'photo', prop: 'photo', p: 2 },
      { x: -11.8, z: -164.5, rotY: -0.25, name: 'Harish', act: 'Waving', beh: 'work', workMode: 'guard_wave', p: 3 },
      { x: -15.4, z: -153.2, rotY: 0.8, name: 'Dinesh Cleaner', act: 'Sweeping Viewpoint', beh: 'work', workMode: 'sweep', prop: 'sweep', tint: 0xf8d7a8, p: 2 },
      { x: 4.2, z: -165.4, rotY: 0.0, name: 'Guide Mahesh', act: 'Welcoming Tourists', beh: 'work', workMode: 'guard_wave', hat: 'ranger_hat', tint: RANGER_TINT, p: 1 },
    ].forEach((sm) => {
      this._addNpc(template, {
        name: sm.name, place: 'Summit 920m', activityLabel: sm.act,
        behavior: sm.beh, workMode: sm.workMode, prop: sm.prop, bubble: sm.bubble, hat: sm.hat, tint: sm.tint,
        x: sm.x, y: sy, z: sm.z, rotY: sm.rotY, priority: sm.p,
      });
    });

    // 5. Fill EVERY bend, lay-by & overlook across Jungle Hill Sanctuary (26+ extra working NPCs!)
    const samples = this.map.roadSamples || [];
    if (samples.length > 10) {
      const bendFracs = [0.04, 0.10, 0.17, 0.24, 0.31, 0.39, 0.46, 0.54, 0.62, 0.70, 0.78, 0.86, 0.93];
      const bendJobs = [
        { name: 'Forest Guard', label: 'Trail Safety', mode: 'guard_wave', hat: 'ranger_hat', tint: RANGER_TINT },
        { name: 'Leaf Sweeper', label: 'Clearing Ghat Rd', mode: 'sweep', prop: 'sweep', tint: 0xf97316 },
        { name: 'Botanist Maya', label: 'Tree Inspection', mode: 'inspect', tint: 0x16a34a },
        { name: 'Wildlife Scout', label: 'Spotting Deer', mode: 'binoculars', prop: 'binoculars', hat: 'ranger_hat', tint: RANGER_TINT },
        { name: 'Nature Photo', label: 'Forest Photo', mode: 'photo', prop: 'photo', tint: 0x38bdf8 },
        { name: 'Supply Worker', label: 'Carrying Crates', mode: 'carry', prop: 'carry', tint: 0x0f766e },
        { name: 'Chai Tapri', label: 'Ghat Tea Stall', mode: 'cook_chai', tint: 0xeab308 },
      ];
      bendFracs.forEach((frac, idx) => {
        const sp = samples[Math.min(samples.length - 1, Math.floor(frac * samples.length))];
        if (!sp) return;
        const side = idx % 2 === 0 ? 1 : -1;
        const off = sp.halfWidth + 2.75;
        const jb = bendJobs[idx % bendJobs.length];
        this._addNpc(template, {
          name: `${jb.name} ${idx + 1}`, place: `Ghat Curve ${idx + 1}`, activityLabel: jb.label,
          behavior: 'work', workMode: jb.mode, prop: jb.prop, hat: jb.hat, tint: jb.tint,
          x: sp.x + sp.rx * side * off, z: sp.z + sp.rz * side * off,
          rotY: Math.atan2(-sp.rx * side, -sp.rz * side), priority: 1,
        });
      });
    }
    // Extra Base Checkpost, Zarnu Pul, Watchtower & Summit crowd so zero landmarks feel sparse!
    if (base) {
      this._addNpc(template, { name: 'Ticket Clerk', place: 'Base Checkpost', activityLabel: 'Entry Pass', behavior: 'work', workMode: 'shop_bargain', tint: 0x0284c7, x: base.x + base.rx * (base.halfWidth + 2.8), z: base.z + base.rz * (base.halfWidth + 2.8), rotY: Math.atan2(-base.rx, -base.rz), priority: 1 });
      this._addNpc(template, { name: 'Trekker Dev', place: 'Base Checkpost', activityLabel: 'Chatting', behavior: 'chatting', bubble: true, x: base.x + base.rx * (base.halfWidth + 4.4), z: base.z + base.rz * (base.halfWidth + 4.4) - 0.7, rotY: 0, priority: 1 });
      this._addNpc(template, { name: 'Trekker Riya', place: 'Base Checkpost', activityLabel: 'Chatting', behavior: 'chatting', x: base.x + base.rx * (base.halfWidth + 4.4), z: base.z + base.rz * (base.halfWidth + 4.4) + 0.7, rotY: Math.PI, priority: 1 });
    }
    if (wf) {
      const pOff = wf.halfWidth + 3.2;
      this._addNpc(template, { name: 'Guide Babu', place: 'Zarnu Pul', activityLabel: 'Pointing Waterfall', behavior: 'work', workMode: 'guard_wave', hat: 'ranger_hat', tint: RANGER_TINT, x: wf.x - wf.rx * pOff, z: wf.z - wf.rz * pOff + 1.8, rotY: Math.atan2(wf.rx, wf.rz), priority: 1 });
      this._addNpc(template, { name: 'Bhutta Seller', place: 'Zarnu Pul', activityLabel: 'Roasting Bhutta', behavior: 'work', workMode: 'cook_chai', tint: 0xf97316, x: wf.x + wf.rx * pOff + wf.tx * 2.8, z: wf.z + wf.rz * pOff + wf.tz * 2.8, rotY: Math.atan2(-wf.rx, -wf.rz), priority: 1 });
      this._addNpc(template, { name: 'Tourist Anuj', place: 'Zarnu Pul', activityLabel: 'Binoculars', behavior: 'work', workMode: 'binoculars', prop: 'binoculars', x: wf.x + wf.rx * pOff - wf.tx * 4.2, z: wf.z + wf.rz * pOff - wf.tz * 4.2, rotY: Math.atan2(-wf.rx, -wf.rz), priority: 1 });
    }
    if (wt) {
      this._addNpc(template, { name: 'Chai Uncle', place: 'Watchtower Pullout', activityLabel: 'Hot Tea', behavior: 'work', workMode: 'cook_chai', tint: 0xf97316, x: wt.x + 5.2, z: wt.z + 4.5, rotY: -Math.PI * 0.5, priority: 1 });
      this._addNpc(template, { name: 'Sweeper Lal', place: 'Watchtower Pullout', activityLabel: 'Cleaning Pullout', behavior: 'work', workMode: 'sweep', prop: 'sweep', tint: 0xeab308, x: wt.x + 2.8, z: wt.z + 6.2, rotY: 0, priority: 1 });
    }
    [
      { x: -6.5, z: -164.0, rotY: 0.1, name: 'Summit Chai', act: 'Hot Chai & Maggi', mode: 'cook_chai', tint: 0xf97316 },
      { x: 9.2, z: -163.5, rotY: -0.2, name: 'Bhutta Stall', act: 'Roasting Corn', mode: 'cook_chai', tint: 0xeab308 },
      { x: -2.0, z: -165.0, rotY: 0, name: 'Ranger Singh', act: 'Valley Watch', mode: 'binoculars', prop: 'binoculars', hat: 'ranger_hat', tint: RANGER_TINT },
      { x: 14.5, z: -158.0, rotY: -0.6, name: 'Photo Priya', act: 'Sunset Selfie', mode: 'photo', prop: 'photo' },
      { x: -16.2, z: -159.0, rotY: 0.7, name: 'Gardener Ram', act: 'Watering Shrubs', mode: 'water_plants', prop: 'water_plants', tint: 0x16a34a },
    ].forEach((sm) => {
      this._addNpc(template, {
        name: sm.name, place: 'Summit 920m', activityLabel: sm.act,
        behavior: 'work', workMode: sm.mode, prop: sm.prop, hat: sm.hat, tint: sm.tint,
        x: sm.x, y: sy, z: sm.z, rotY: sm.rotY, priority: 1,
      });
    });

    this._applyQualityVisibility();
    this.ready = true;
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

  getRosterCounts() {
    let count = 0;
    for (let i = 0; i < this.npcs.length; i++) {
      if (this.npcs[i].enabledByQuality) count++;
    }
    return count;
  }

  getLabelCandidates(focusPos, maxDist = 22) {
    const out = [];
    for (let i = 0; i < this.npcs.length; i++) {
      const n = this.npcs[i];
      if (!n.group.visible || !n.enabledByQuality) continue;
      const d = Math.hypot(n.x - focusPos.x, n.z - focusPos.z);
      if (d <= maxDist) {
        out.push({
          d, x: n.x, y: n.y, z: n.z,
          text: formatNpcRoleLabel(n.name, n.place, n.activityLabel),
        });
      }
    }
    return out;
  }

  update(dt, focusPos, playerCar, playerOnFoot) {
    if (!this.ready || !focusPos) return;
    const t = performance.now() * 0.001;

    for (let i = 0; i < this.steamEmitters.length; i++) {
      const em = this.steamEmitters[i];
      em.update(t, Math.hypot(em.x - focusPos.x, em.z - focusPos.z) < 45);
    }

    const hasCar = !!(playerCar && (!playerOnFoot || !playerOnFoot.active));
    for (let i = 0; i < this.npcs.length; i++) {
      const n = this.npcs[i];
      if (!n.enabledByQuality) continue;
      const dist = Math.hypot(n.x - focusPos.x, n.z - focusPos.z);
      const vis = dist < 145;
      n.group.visible = vis;
      if (!vis) continue;

      if (n.bubble) n.bubble.visible = dist < 22 && Math.sin(t * 0.85 + n.phase) > -0.3;

      if (dist <= 65) {
        if (n.behavior === 'work') applyWorkActivityPose(n, t, n.workMode);
        else applyChattingPose(n, t, Math.sin(t * 0.72 + n.phase) > -0.2);
      }

      // Gentle solid separation vs player car / on-foot (skips elevated Watchtower deck rangers!)
      if (hasCar && Math.abs(playerCar.y - n.y) < 2.2) {
        const dx = playerCar.x - n.x;
        const dz = playerCar.z - n.z;
        const minD = 1.45;
        const d = Math.hypot(dx, dz);
        if (d < minD && d > 0.001) {
          playerCar.x += (dx / d) * (minD - d);
          playerCar.z += (dz / d) * (minD - d);
        }
      } else if (playerOnFoot?.active && Math.abs(playerOnFoot.y - n.y) < 2.2) {
        const dx = playerOnFoot.x - n.x;
        const dz = playerOnFoot.z - n.z;
        const minD = 0.78;
        const d = Math.hypot(dx, dz);
        if (d < minD && d > 0.001) {
          playerOnFoot.x += (dx / d) * (minD - d);
          playerOnFoot.z += (dz / d) * (minD - d);
        }
      }
    }
  }
}

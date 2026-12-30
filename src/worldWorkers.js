// WorldWorkersManager — Populates EVERY landmark, highway, beach flank, village field,
// factory unit, bridge, garden, airport, hill curve & halt across Vyara City with living,
// working model.glb human NPCs so NOT A SINGLE area feels empty!
// Uses the ALREADY-cached offline model.glb (zero new downloads) + strict distance culling
// (visible < 105m, animate < 55m) for smooth 60 FPS on mobile Android APKs.
import * as THREE from 'three';
import { WORLD_CONFIG } from './config.js';
import {
  sampleHeight,
  sampleSurface,
  SMOOTH_OUTER_RING,
  SMOOTH_GHAT_ROAD,
} from './terrain.js';
import { LOCAL_MODEL_URLS, loadCachedNpcTemplate, cloneHumanNpcInstance } from './modelLoader.js';
import {
  createSpeechBubbleSprite,
  attachNpcProp,
  applySeatedDiningPose,
  applyChattingPose,
  applyWalkingTalkingPose,
  applyWorkActivityPose,
  formatNpcRoleLabel,
} from './npcActivities.js';

const CLOTHING_TINTS = [
  0xffffff, 0xf8d7a8, 0xb9d8f2, 0xf5b8b8, 0xbfe5c4,
  0xf7e39d, 0xd8c2f0, 0xf97316, 0x38bdf8, 0x16a34a,
  0x1d4ed8, 0xeab308, 0xbe123c, 0x0f766e, 0x334155,
];

function sampleRoadPoint(poly, t, sideOffset = 8.5) {
  if (!poly || poly.length < 2) return null;
  const fIdx = Math.max(0, Math.min(poly.length - 1.001, t * (poly.length - 1)));
  const i = Math.floor(fIdx);
  const a = poly[i];
  const b = poly[Math.min(poly.length - 1, i + 1)];
  const u = fIdx - i;
  const px = a.x + (b.x - a.x) * u;
  const pz = a.z + (b.z - a.z) * u;
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const len = Math.hypot(dx, dz) || 1;
  const rx = -dz / len;
  const rz = dx / len;
  const x = px + rx * sideOffset;
  const z = pz + rz * sideOffset;
  const rotY = Math.atan2(-rx * Math.sign(sideOffset || 1), -rz * Math.sign(sideOffset || 1));
  return { x, z, rotY, tx: dx / len, tz: dz / len };
}

export class WorldWorkersManager {
  constructor(parentScene) {
    this.scene = parentScene;
    this.root = new THREE.Group();
    this.root.name = 'WorldWorkersRoot';
    this.scene.add(this.root);
    this.npcs = [];
    this.ready = false;
    this.visDist = 92;
    this.animDist = 48;
    this._frame = 0;
    this._init();
  }

  _add(template, spec) {
    // Skip deep water beds so nobody ever stands underwater!
    const surf = sampleSurface(spec.x, spec.z, false);
    const y = spec.y ?? surf.height;
    if (y < -0.18 && surf.surface !== 'sand') return;

    const idx = this.npcs.length;
    const scaleMul = spec.scaleMul ?? (0.93 + ((idx * 37) % 100) / 100 * 0.13);
    const inst = cloneHumanNpcInstance(template, {
      scaleMul,
      clothingTint: spec.tint ?? CLOTHING_TINTS[idx % CLOTHING_TINTS.length],
      hairTint: 0x1c1714,
      timeOffset: (idx * 0.47) % 4.0,
    });
    const holder = new THREE.Group();
    holder.userData.isSharedHumanCache = true;
    holder.add(inst.root);
    if (spec.prop) attachNpcProp(holder, spec.prop, scaleMul);
    const bubble = spec.bubble ? createSpeechBubbleSprite(2.05 * scaleMul) : null;
    if (bubble) holder.add(bubble);

    holder.position.set(spec.x, y, spec.z);
    holder.rotation.y = spec.rotY ?? 0;
    holder.visible = false; // Distance-culled until player gets close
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
      activityLabel: spec.label,
      behavior: spec.behavior || 'work',
      workMode: spec.workMode || 'inspect',
      x: spec.x,
      y,
      z: spec.z,
      homeX: spec.x,
      homeZ: spec.z,
      rotY: spec.rotY ?? 0,
      phase: idx * 0.91,
      axis: spec.axis || 'x',
      range: spec.range || 6,
      dir: 1,
      speed: spec.speed || 1.05,
      lookSide: spec.lookSide || 1,
    };

    if (npc.behavior === 'sitting_chatting') applySeatedDiningPose(npc, idx * 0.4, 'chatting');
    else if (npc.behavior === 'chatting') applyChattingPose(npc, idx * 0.4, idx % 2 === 0);
    else applyWorkActivityPose(npc, idx * 0.4, npc.workMode);

    this.npcs.push(npc);
  }

  _buildSpecs() {
    const specs = [];
    const pushPair = (cx, cz, place, n1, n2, label = 'Chatting', horizontal = true) => {
      const dx = horizontal ? 0.72 : 0;
      const dz = horizontal ? 0 : 0.72;
      specs.push({ x: cx - dx, z: cz - dz, rotY: horizontal ? Math.PI * 0.5 : 0, name: n1, place, label, behavior: 'chatting', bubble: true });
      specs.push({ x: cx + dx, z: cz + dz, rotY: horizontal ? -Math.PI * 0.5 : Math.PI, name: n2, place, label, behavior: 'chatting' });
    };

    // 1. GRAND OUTER RING HIGHWAY (18 working NPCs — previously ZERO!)
    const ringRoles = [
      { t: 0.08, side: 12.5, name: 'Kisan Bhiku', place: 'Outer Ring Farm', label: 'Tending Field', mode: 'farm', tint: 0x16a34a },
      { t: 0.14, side: -10.8, name: 'Road Flagman', place: 'East Ring Rd', label: 'Safety Signal', mode: 'guard_wave', tint: 0xf97316, prop: 'hard_hat' },
      { t: 0.21, side: 11.4, name: 'Kanta Ben', place: 'SE Ring Rd', label: 'Sweeping Shoulder', mode: 'sweep', prop: 'sweep', tint: 0xf5b8b8 },
      { t: 0.28, side: -12.0, name: 'Kisan Magan', place: 'SE Farm Field', label: 'Farming Work', mode: 'farm', tint: 0x15803d },
      { t: 0.34, side: 10.6, name: 'Highway Raju', place: 'South Ring Rd', label: 'Road Inspection', mode: 'inspect', tint: 0xeab308, prop: 'hard_hat' },
      { t: 0.40, side: -11.2, name: 'Chai Mama', place: 'Ring Tea Stop', label: 'Making Chai', mode: 'cook_chai', tint: 0xf97316 },
      { t: 0.44, side: 11.6, name: 'Worker Babu', place: 'Airport Turnoff', label: 'Traffic Flagman', mode: 'guard_wave', tint: 0xf97316, prop: 'hard_hat' },
      { t: 0.49, side: -10.8, name: 'Suresh Helper', place: 'South Ring Rd', label: 'Carrying Cones', mode: 'carry', prop: 'carry', tint: 0x38bdf8 },
      { t: 0.56, side: 11.8, name: 'Kisan Govind', place: 'South Ring Farm', label: 'Harvesting', mode: 'farm', tint: 0x16a34a },
      { t: 0.62, side: -10.6, name: 'Sweeper Lila', place: 'SW Ring Rd', label: 'Cleaning Road', mode: 'sweep', prop: 'sweep', tint: 0xd8c2f0 },
      { t: 0.69, side: 11.6, name: 'Patrol Ganesh', place: 'SW Ring Curve', label: 'Checking Guardrail', mode: 'inspect', tint: 0xeab308, prop: 'hard_hat' },
      { t: 0.76, side: -12.0, name: 'Scout Vikram', place: 'West Valley Edge', label: 'Valley Spotting', mode: 'binoculars', prop: 'binoculars', tint: 0x0f766e },
      { t: 0.83, side: 11.0, name: 'Kisan Shankar', place: 'West Ring Farm', label: 'Farming Work', mode: 'farm', tint: 0x15803d },
      { t: 0.90, side: -10.8, name: 'Flagman Dev', place: 'NW Ring Rd', label: 'Directing Traffic', mode: 'guard_wave', tint: 0xf97316, prop: 'hard_hat' },
    ];
    ringRoles.forEach((r) => {
      const p = sampleRoadPoint(SMOOTH_OUTER_RING, r.t, r.side);
      if (p) specs.push({ x: p.x, z: p.z, rotY: p.rotY, name: r.name, place: r.place, label: r.label, behavior: 'work', workMode: r.mode, tint: r.tint, prop: r.prop });
    });
    const rChatA = sampleRoadPoint(SMOOTH_OUTER_RING, 0.37, 13.5);
    if (rChatA) pushPair(rChatA.x, rChatA.z, 'South Ring Rest', 'Harish', 'Dhiraj', 'Resting & Chatting');
    const rChatB = sampleRoadPoint(SMOOTH_OUTER_RING, 0.72, -13.0);
    if (rChatB) pushPair(rChatB.x, rChatB.z, 'West Ring View', 'Priya', 'Amit', 'Scenic Chat');

    // 2. VYARA REGIONAL AIRPORT (14 NEW -> 18 total!)
    const apRy = WORLD_CONFIG.landmarks.airport.runwayY + 0.08;
    [
      { x: -2.0, z: 384.5, rotY: Math.PI, name: 'Passenger Jay', label: 'Holding Luggage', mode: 'carry', prop: 'carry' },
      { x: 2.5, z: 384.5, rotY: Math.PI, name: 'Passenger Sneha', label: 'Check-In Queue', mode: 'inspect' },
      { x: 22.0, z: 385.0, rotY: Math.PI, name: 'Guard Mahendra', label: 'Terminal Security', mode: 'guard_wave', tint: 0x1d4ed8, prop: 'hard_hat' },
      { x: -32.0, z: 384.0, rotY: 0, name: 'Sweeper Rekha', label: 'Cleaning Drop-Off', mode: 'sweep', prop: 'sweep', tint: 0xf5b8b8 },
      { x: -56.0, z: 416.0, rotY: 0, name: 'Mech Sanjay', label: 'Hangar Engine Check', mode: 'mechanic', tint: 0x1d4ed8, prop: 'hard_hat' },
      { x: -50.0, z: 417.5, rotY: -0.6, name: 'Tech Rahul', label: 'Wing Welding', mode: 'weld', tint: 0x334155, prop: 'hard_hat' },
      { x: -44.0, z: 422.0, rotY: 0.4, name: 'Loader Vipul', label: 'Baggage Cart', mode: 'carry', prop: 'carry', tint: 0x0f766e },
      { x: 46.0, z: 421.0, rotY: -0.4, name: 'Fuel Attendant', label: 'Refuelling Prep', mode: 'inspect', tint: 0xf97316, prop: 'hard_hat' },
      { x: 64.0, z: 414.0, rotY: 0, name: 'ATC Spotter', label: 'Watching Runway', mode: 'binoculars', prop: 'binoculars', tint: 0x38bdf8 },
      { x: -118.0, z: 430.5, rotY: 1.0, name: 'Plane Fan Ajay', label: 'Jet Photography', mode: 'photo', prop: 'photo' },
      { x: -96.0, z: 431.0, rotY: 0.9, name: 'Plane Fan Ritu', label: 'Watching Takeoff', mode: 'photo', prop: 'photo' },
      { x: 18.0, z: 364.0, rotY: -Math.PI * 0.5, name: 'Airport Guard', label: 'Approach Duty', mode: 'guard_wave', tint: 0xf97316, prop: 'hard_hat' },
    ].forEach((a) => specs.push({ ...a, y: apRy, place: 'Vyara Airport', behavior: 'work', workMode: a.mode }));
    pushPair(12.0, 385.5, 'Airport Departure', 'Nidhi', 'Karan', 'Waiting Flight');

    // 3. FLOWER GARDEN & BOULEVARD (10 NEW -> 24 total!)
    const fg = WORLD_CONFIG.landmarks.flowerGarden;
    const fgY = 0.66;
    [
      { x: fg.x - 10, z: fg.z - 22, rotY: 0.5, name: 'Mali Kishan', label: 'Watering Marigolds', mode: 'water_plants', prop: 'water_plants', tint: 0x16a34a },
      { x: fg.x + 12, z: fg.z + 24, rotY: -0.6, name: 'Mali Arjun', label: 'Tending Sunflowers', mode: 'farm', tint: 0x15803d },
      { x: fg.x + 16, z: fg.z - 10, rotY: -0.8, name: 'Maya', label: 'Rose Photo', mode: 'photo', prop: 'photo' },
      { x: fg.x - 18, z: fg.z + 12, rotY: 0.7, name: 'Anjali', label: 'Lavender Photo', mode: 'photo', prop: 'photo' },
      { x: fg.x - 41, z: fg.z - 7.5, rotY: -Math.PI * 0.5, name: 'Guard Ramesh', label: 'Garden Gate Duty', mode: 'guard_wave', tint: 0x0f766e },
      { x: 256, z: 66.2, rotY: 0, name: 'Mali Dinu', label: 'Watering Blvd Flowers', mode: 'water_plants', prop: 'water_plants', tint: 0x16a34a },
      { x: 280, z: 81.8, rotY: Math.PI, name: 'Sweeper Shanti', label: 'Boulevard Cleaning', mode: 'sweep', prop: 'sweep', tint: 0xf5b8b8 },
      { x: 222, z: 66.2, rotY: 0, name: 'Flower Vendor', label: 'Selling Garlands', mode: 'shop_bargain', tint: 0xbe123c },
    ].forEach((g) => specs.push({ ...g, y: g.y ?? (g.x > 312 ? fgY : undefined), place: 'Flower Garden', behavior: 'work', workMode: g.mode }));
    pushPair(fg.x, fg.z + 19, 'Flower Garden', 'Meena', 'Raju', 'Garden Stroll');

    // 4. EXPANDED SEA BEACH FLANKS & BIG SHIPS PROMENADE (16 NEW -> 30+ total!)
    [
      { x: -195, z: -294, rotY: Math.PI, name: 'Fisherman Somu', label: 'Watching Trawlers', mode: 'binoculars', prop: 'binoculars', tint: 0x0284c7 },
      { x: -178, z: -298, rotY: Math.PI * 0.6, name: 'Fisherman Bala', label: 'Carrying Net Basket', mode: 'carry', prop: 'carry', tint: 0x0f766e },
      { x: -156, z: -292, rotY: Math.PI, name: 'Lifeguard West', label: 'Beach Watch', mode: 'lifeguard', tint: 0xef4444 },
      { x: -138, z: -296, rotY: Math.PI, name: 'Tourist Varun', label: 'Cargo Ship Photo', mode: 'photo', prop: 'photo' },
      { x: 142, z: -294, rotY: Math.PI, name: 'Lifeguard East', label: 'Beach Safety', mode: 'lifeguard', tint: 0xef4444 },
      { x: 162, z: -296, rotY: Math.PI, name: 'Fisherman Hari', label: 'Sorting Catch', mode: 'farm', tint: 0x1d4ed8 },
      { x: 184, z: -292, rotY: Math.PI, name: 'Tourist Neha', label: 'Cruise Ferry Photo', mode: 'photo', prop: 'photo' },
      { x: 204, z: -296, rotY: Math.PI * 0.8, name: 'Cleaner Radha', label: 'Beach Cleanup', mode: 'sweep', prop: 'sweep', tint: 0xf5b8b8 },
      { x: -86, z: -288, rotY: Math.PI, name: 'Nariyal Seller', label: 'Serving Coconuts', mode: 'cook_chai', tint: 0x16a34a },
      { x: 88, z: -288, rotY: Math.PI, name: 'Bhutta Vendor', label: 'Roasting Corn', mode: 'cook_chai', tint: 0xf97316 },
      { x: 18, z: -302, rotY: Math.PI, name: 'Ship Watcher', label: 'Spotting Big Ships', mode: 'binoculars', prop: 'binoculars', tint: 0x38bdf8 },
      { x: -18, z: -300, rotY: Math.PI, name: 'Sea Photographer', label: 'Ocean Photography', mode: 'photo', prop: 'photo' },
    ].forEach((b) => specs.push({ ...b, place: 'Sea Beach', behavior: 'work', workMode: b.mode }));
    pushPair(-166, -290, 'West Beach', 'Riya', 'Kunal', 'Beach Chat');
    pushPair(172, -290, 'East Beach', 'Tina', 'Sagar', 'Ship View Chat');

    // 5. PEACEFUL GAM & KANPURA GAAM (12 NEW!)
    [
      { x: 258, z: 196, rotY: 0.4, name: 'Farmer Keshav', label: 'Working Green Field', mode: 'farm', tint: 0x16a34a },
      { x: 266, z: 208, rotY: -0.7, name: 'Farmer Lalji', label: 'Watering Crops', mode: 'water_plants', prop: 'water_plants', tint: 0x15803d },
      { x: 252, z: 224, rotY: 1.0, name: 'Farmer Jiva', label: 'Tending Hay', mode: 'farm', tint: 0xeab308 },
      { x: 228, z: 218, rotY: -0.4, name: 'Gauri Ben', label: 'Sweeping Otla', mode: 'sweep', prop: 'sweep', tint: 0xf5b8b8 },
      { x: 226, z: 198, rotY: 0.5, name: 'Milkman Raju', label: 'Carrying Milk Can', mode: 'carry', prop: 'carry', tint: 0x38bdf8 },
      { x: 248, z: 186, rotY: Math.PI, name: 'Chai Tapri Gam', label: 'Morning Chai', mode: 'cook_chai', tint: 0xf97316 },
      { x: -96, z: -12, rotY: 0.3, name: 'Kanpura Tailor', label: 'Shopkeeper', mode: 'shop_bargain', tint: 0x38bdf8 },
      { x: -92, z: -2, rotY: 1.2, name: 'Kanpura Sweeper', label: 'Village Cleaning', mode: 'sweep', prop: 'sweep', tint: 0xf7e39d },
      { x: -102, z: -6, rotY: -0.5, name: 'Kisan Chhagan', label: 'Field Work', mode: 'farm', tint: 0x16a34a },
      { x: -78, z: -16, rotY: 0.6, name: 'Pani Helper', label: 'Watering Neem', mode: 'water_plants', prop: 'water_plants', tint: 0x15803d },
    ].forEach((v) => specs.push({ ...v, place: v.x > 0 ? 'Peaceful Gam' : 'Kanpura Gaam', behavior: 'work', workMode: v.mode }));
    pushPair(242, 206, 'Gam Courtyard', 'Devji', 'Hansa', 'Village Chat');

    // 6. GIDC INDUSTRIAL UNITS 1–5 (14 NEW!)
    [
      { x: 282, z: -32, rotY: 0.2, name: 'Unit 1 Tech', label: 'Textile Checking', mode: 'mechanic', tint: 0x1d4ed8, prop: 'hard_hat' },
      { x: 294, z: -34, rotY: -0.4, name: 'Unit 1 Loader', label: 'Fabric Roll Carry', mode: 'carry', prop: 'carry', tint: 0x0f766e },
      { x: 308, z: -36, rotY: 0.8, name: 'Unit 2 Packer', label: 'Boxing Cartons', mode: 'carry', prop: 'carry', tint: 0x38bdf8 },
      { x: 322, z: -40, rotY: -0.6, name: 'Unit 2 Guard', label: 'Dock Inspection', mode: 'inspect', tint: 0xeab308, prop: 'hard_hat' },
      { x: 284, z: -62, rotY: 0.4, name: 'Unit 3 Welder A', label: 'Steel Welding', mode: 'weld', tint: 0x334155, prop: 'hard_hat' },
      { x: 298, z: -64, rotY: 1.1, name: 'Unit 3 Welder B', label: 'Cutting Beams', mode: 'weld', tint: 0x475569, prop: 'hard_hat' },
      { x: 314, z: -60, rotY: -0.3, name: 'Unit 4 Operator', label: 'Dairy Check', mode: 'inspect', tint: 0x0284c7, prop: 'hard_hat' },
      { x: 326, z: -56, rotY: Math.PI, name: 'Unit 4 Loader', label: 'Milk Crate Load', mode: 'carry', prop: 'carry', tint: 0x16a34a },
      { x: 296, z: -76, rotY: 0.2, name: 'Unit 5 Mech A', label: 'Auto Assembly', mode: 'mechanic', tint: 0x1d4ed8, prop: 'hard_hat' },
      { x: 312, z: -76, rotY: -0.5, name: 'Unit 5 Mech B', label: 'Chassis Bolt', mode: 'weld', tint: 0x334155, prop: 'hard_hat' },
      { x: 242, z: -40, rotY: -Math.PI * 0.5, name: 'GIDC Security', label: 'Gate Flagman', mode: 'guard_wave', tint: 0xf97316, prop: 'hard_hat' },
      { x: 274, z: -50, rotY: 0, name: 'GIDC Sweeper', label: 'Factory Lane Clean', mode: 'sweep', prop: 'sweep', tint: 0xf8d7a8 },
    ].forEach((g) => specs.push({ ...g, place: 'GIDC Industrial', behavior: 'work', workMode: g.mode }));
    pushPair(250, -44, 'GIDC Tea Point', 'Mahesh', 'Pankaj', 'Break Chat');

    // 7. NH-53 TOLL PLAZA, DHABAS, PETROL PUMP & REPAIR BAYS (12 NEW!)
    const { tollPlaza: tp, dhabaEast: de, dhabaWest: dw, petrolPump: pp, repairCity: rc, repairHighway: rh } = WORLD_CONFIG.landmarks;
    [
      { x: tp.x + 10.6, z: tp.z + 4.0, rotY: -Math.PI * 0.5, name: 'Toll Suresh', place: 'NH-53 Toll', label: 'Toll Ticket Duty', mode: 'guard_wave', tint: 0xf97316, prop: 'hard_hat' },
      { x: tp.x - 10.8, z: tp.z - 5.5, rotY: Math.PI * 0.5, name: 'Toll Worker', place: 'NH-53 Toll', label: 'Checking Lanes', mode: 'inspect', tint: 0xeab308, prop: 'hard_hat' },
      { x: de.x - 8, z: de.z + 6, rotY: -Math.PI * 0.5, name: 'Dhaba Waiter', place: 'Khodiyar Dhaba', label: 'Serving Food', mode: 'serve_tray', tint: 0xf97316 },
      { x: de.x - 6, z: de.z - 8, rotY: 0.4, name: 'Dhaba Cleaner', place: 'Khodiyar Dhaba', label: 'Sweeping Patio', mode: 'sweep', prop: 'sweep', tint: 0xf5b8b8 },
      { x: dw.x + 8, z: dw.z + 5, rotY: Math.PI * 0.5, name: 'Jalaram Chef', place: 'Jalaram Dhaba', label: 'Cooking Dal Fry', mode: 'cook_chai', tint: 0xf97316 },
      { x: dw.x + 9, z: dw.z - 6, rotY: 0.3, name: 'Jalaram Helper', place: 'Jalaram Dhaba', label: 'Carrying Supplies', mode: 'carry', prop: 'carry', tint: 0x0f766e },
      { x: pp.x + 8.0, z: pp.z + 2.0, rotY: 0, name: 'Air Check Boy', place: 'Petrol Pump', label: 'Tyre Pressure', mode: 'mechanic', tint: 0x2563eb },
      { x: pp.x - 2.0, z: pp.z - 6.5, rotY: 0.2, name: 'Pump Manager', place: 'Petrol Pump', label: 'Fuel Inspection', mode: 'inspect', tint: 0x1e40af },
      { x: rc.x + 4.2, z: rc.z - 3.5, rotY: 0.4, name: 'Mech Imtiyaz', place: 'City Repair Bay', label: 'Fixing Bumper', mode: 'mechanic', tint: 0x1d4ed8, prop: 'hard_hat' },
      { x: rc.x - 4.0, z: rc.z - 3.5, rotY: -0.5, name: 'Welder Rafiq', place: 'City Repair Bay', label: 'Welding Panel', mode: 'weld', tint: 0x334155, prop: 'hard_hat' },
      { x: rh.x + 4.2, z: rh.z - 3.5, rotY: 0, name: 'Hwy Mech Raju', place: 'NH-53 Service Bay', label: 'Engine Repair', mode: 'mechanic', tint: 0x1d4ed8, prop: 'hard_hat' },
      { x: rh.x - 4.0, z: rh.z - 3.5, rotY: 0.4, name: 'Hwy Helper', place: 'NH-53 Service Bay', label: 'Carrying Tyre', mode: 'carry', prop: 'carry', tint: 0x0f766e },
    ].forEach((s) => specs.push({ ...s, behavior: 'work', workMode: s.mode }));

    // 8. VYARA CITY LANDMARKS: Fort, Statue Circle, River Front, Nadi Pull, Talav, Mall, Market, Bus Stand, Station (26 NEW!)
    [
      { x: -112, z: -60, rotY: 0.5, name: 'Fort Guard', place: 'Vyara Fort', label: 'Gate Duty', mode: 'guard_wave', tint: 0x0f766e },
      { x: -124, z: -60, rotY: -0.4, name: 'Fort Cleaner', place: 'Vyara Fort', label: 'Sweeping Steps', mode: 'sweep', prop: 'sweep', tint: 0xf5b8b8 },
      { x: -118, z: -56, rotY: Math.PI, name: 'Fort Tourist', label: 'Fort Photography', place: 'Vyara Fort', mode: 'photo', prop: 'photo' },
      { x: -102, z: 62, rotY: 0.7, name: 'Traffic Police', place: 'Statue Circle', label: 'Directing Traffic', mode: 'guard_wave', tint: 0x0284c7, prop: 'hard_hat' },
      { x: -114, z: 62, rotY: -0.5, name: 'Flower Seller', place: 'Statue Circle', label: 'Selling Flowers', mode: 'shop_bargain', tint: 0xec4899 },
      { x: -108, z: 78, rotY: Math.PI, name: 'Circle Sweeper', place: 'Statue Circle', label: 'Cleaning Roundabout', mode: 'sweep', prop: 'sweep', tint: 0xf8d7a8 },
      { x: -30, z: 244, rotY: 0.4, name: 'River Boatman', place: 'Vyara River Front', label: 'Checking Boat', mode: 'inspect', tint: 0x0284c7 },
      { x: -40, z: 246, rotY: -0.5, name: 'Ghat Photographer', place: 'Vyara River Front', label: 'Bridge Photo', mode: 'photo', prop: 'photo' },
      { x: -24, z: 242, rotY: 0.8, name: 'Ghat Sweeper', place: 'Vyara River Front', label: 'Sweeping Ghat', mode: 'sweep', prop: 'sweep', tint: 0xd8c2f0 },
      { x: 24, z: 204, rotY: Math.PI, name: 'Pull Worker', place: 'Nadi Pull Bridge', label: 'Bridge Check', mode: 'inspect', tint: 0xeab308, prop: 'hard_hat' },
      { x: -2, z: 204, rotY: 0, name: 'Pull Flagman', place: 'Nadi Pull Bridge', label: 'Safety Duty', mode: 'guard_wave', tint: 0xf97316, prop: 'hard_hat' },
      { x: 28, z: -15, rotY: -Math.PI * 0.5, name: 'Talav Gardener', place: 'Vyara Talav', label: 'Watering Shore', mode: 'water_plants', prop: 'water_plants', tint: 0x16a34a },
      { x: -4, z: -15, rotY: Math.PI * 0.5, name: 'Talav Watcher', place: 'Vyara Talav', label: 'Watching Birds', mode: 'binoculars', prop: 'binoculars', tint: 0x0f766e },
      { x: 12, z: 2, rotY: Math.PI, name: 'Talav Chai', place: 'Vyara Talav', label: 'Evening Chai', mode: 'cook_chai', tint: 0xf97316 },
      { x: 42, z: 112, rotY: Math.PI, name: 'GSRTC Conductor', place: 'Vyara Bus Stand', label: 'Boarding Buses', mode: 'guard_wave', tint: 0xdc2626 },
      { x: 32, z: 113, rotY: 0.4, name: 'Bus Porter', place: 'Vyara Bus Stand', label: 'Carrying Bags', mode: 'carry', prop: 'carry', tint: 0x38bdf8 },
      { x: 48, z: 114, rotY: -0.5, name: 'Bus Chai Stall', place: 'Vyara Bus Stand', label: 'Serving Chai', mode: 'cook_chai', tint: 0xf97316 },
      { x: 100, z: 22, rotY: 0.2, name: 'Station Coolie', place: 'Vyara Station', label: 'Carrying Luggage', mode: 'carry', prop: 'carry', tint: 0xe11d48 },
      { x: 112, z: 22, rotY: -0.4, name: 'Ticket Checker', place: 'Vyara Station', label: 'Checking Tickets', mode: 'inspect', tint: 0x1e293b },
      { x: 96, z: 32, rotY: 0.6, name: 'Station Chai', place: 'Vyara Station', label: 'Chai Garam!', mode: 'cook_chai', tint: 0xf97316 },
      { x: 112, z: -84, rotY: 0.3, name: 'Fruit Vendor', place: 'Surti Market', label: 'Selling Mangoes', mode: 'shop_bargain', tint: 0xfacc15 },
      { x: 94, z: -96, rotY: -0.6, name: 'Market Sweeper', place: 'Surti Market', label: 'Cleaning Bazar', mode: 'sweep', prop: 'sweep', tint: 0xf5b8b8 },
      { x: -16, z: 110, rotY: 0, name: 'Mall Security', place: 'Sai Mall Vyara', label: 'Entrance Duty', mode: 'guard_wave', tint: 0x1d4ed8 },
      { x: 10, z: 111, rotY: 0.5, name: 'Boutique Staff', place: 'Tower Road', label: 'Helping Shoppers', mode: 'shop_bargain', tint: 0xec4899 },
    ].forEach((c) => specs.push({ ...c, behavior: 'work', workMode: c.mode }));
    pushPair(-118, -74, 'Vyara Fort', 'Komal', 'Deepak', 'Fort View Chat');
    pushPair(12, -28, 'Vyara Talav', 'Hetal', 'Nilesh', 'Lakefront Chat');

    // 9. SAPUTARA GHAT ROAD & HILLTOP VIEWPOINT (12 NEW!)
    const gv = WORLD_CONFIG.landmarks.ghatViewpoint;
    [
      { x: gv.x + 8, z: gv.z - 6, rotY: -0.5, name: 'Hilltop Chai', place: 'Saputara Viewpoint', label: 'Hot Chai & Maggi', mode: 'cook_chai', tint: 0xf97316 },
      { x: gv.x - 8, z: gv.z - 7, rotY: 0.5, name: 'Bhutta Uncle', place: 'Saputara Viewpoint', label: 'Roasting Bhutta', mode: 'cook_chai', tint: 0xeab308 },
      { x: gv.x + 2, z: gv.z - 10, rotY: 0, name: 'View Watcher', place: 'Saputara Viewpoint', label: 'Valley Binoculars', mode: 'binoculars', prop: 'binoculars', tint: 0x0f766e },
      { x: gv.x - 4, z: gv.z - 9, rotY: 0.2, name: 'Hill Photographer', place: 'Saputara Viewpoint', label: 'Panorama Photo', mode: 'photo', prop: 'photo' },
      { x: gv.x + 12, z: gv.z + 4, rotY: -1.1, name: 'Hill Cleaner', place: 'Saputara Viewpoint', label: 'Sweeping Deck', mode: 'sweep', prop: 'sweep', tint: 0xf5b8b8 },
    ].forEach((h) => specs.push({ ...h, behavior: 'work', workMode: h.mode }));
    pushPair(gv.x - 10, gv.z + 3, 'Saputara Viewpoint', 'Pooja', 'Amit', 'Cool Breeze Chat');
    [0.18, 0.36, 0.54, 0.72, 0.88].forEach((t, idx) => {
      const gp = sampleRoadPoint(SMOOTH_GHAT_ROAD, t, idx % 2 === 0 ? 7.8 : -7.8);
      if (!gp) return;
      specs.push({
        x: gp.x, z: gp.z, rotY: gp.rotY,
        name: `Ghat Patrol ${idx + 1}`, place: 'Saputara Ghat Rd',
        label: idx % 2 === 0 ? 'Curve Flagman' : 'Road Clearing',
        behavior: 'work', workMode: idx % 2 === 0 ? 'guard_wave' : 'sweep',
        tint: idx % 2 === 0 ? 0xf97316 : 0xeab308,
        prop: idx % 2 === 0 ? 'hard_hat' : 'sweep',
      });
    });

    return specs;
  }

  async _init() {
    const template = await loadCachedNpcTemplate(LOCAL_MODEL_URLS.player, 1.75);
    if (!template) return;
    const specs = this._buildSpecs();
    for (let i = 0; i < specs.length; i++) {
      this._add(template, specs[i]);
    }
    this.ready = true;
  }

  setPreset(preset) {
    if (!preset) return;
    this.visDist = preset.npcVisDist ?? 92;
    this.animDist = preset.npcAnimTier2Dist ?? 48;
  }

  getCount() {
    return this.npcs.length;
  }

  getLabelCandidates(focusPos, maxDist = 22) {
    const out = [];
    for (let i = 0; i < this.npcs.length; i++) {
      const n = this.npcs[i];
      if (!n.group.visible) continue;
      const d = Math.hypot(n.x - focusPos.x, n.z - focusPos.z);
      if (d <= maxDist) {
        out.push({ d, x: n.x, y: n.y, z: n.z, text: formatNpcRoleLabel(n.name, n.place, n.activityLabel) });
      }
    }
    return out;
  }

  update(dt, focusPos) {
    if (!this.ready || !focusPos) return;
    const t = performance.now() * 0.001;
    this._frame = (this._frame + 1) & 1023;
    for (let i = 0; i < this.npcs.length; i++) {
      const n = this.npcs[i];
      const d = Math.hypot(n.x - focusPos.x, n.z - focusPos.z);
      const vis = d < this.visDist;
      if (n.group.visible !== vis) n.group.visible = vis;
      if (!vis) continue;
      if (n.bubble) n.bubble.visible = d < 22 && Math.sin(t * 0.85 + n.phase) > -0.35;
      if (d > this.animDist) continue;
      if (d > 28 && ((i + this._frame) % 3 !== 0)) continue;

      if (n.behavior === 'sitting_chatting') applySeatedDiningPose(n, t, 'chatting');
      else if (n.behavior === 'chatting') applyChattingPose(n, t, Math.sin(t * 0.72 + n.phase) > -0.15);
      else if (n.behavior === 'walk_talk') {
        n.x += n.dir * n.speed * dt;
        if (n.x > n.homeX + n.range) n.dir = -1;
        else if (n.x < n.homeX - n.range) n.dir = 1;
        n.group.position.set(n.x, n.y, n.z);
        n.group.rotation.y = n.dir > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
        applyWalkingTalkingPose(n, dt, n.speed, n.lookSide);
      } else {
        applyWorkActivityPose(n, t, n.workMode);
      }
    }
  }
}

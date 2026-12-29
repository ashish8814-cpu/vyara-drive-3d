// Realistic 4-Zone Skinned GLB Pedestrian Crowd System (60 FPS Mobile-Optimized!)
// - Loads user's Avaturn model.glb ONCE via modelCache
// - Clones 29 independent NPCs with SkeletonUtils.clone + individual AnimationMixers
// - Visual variety: height (0.92x–1.06x), matte clothing/hair tints, natural matte skin (SRGBColorSpace)
// - Zone distance culling (~150m): hides group & pauses mixer/AI updates when player is far away
// - Vehicle avoidance (~5.5m): NPCs smoothly step/jog sideways away from approaching cars, trucks & buses
// - Accurate terrain grounding (including sloped beach sand & hilltop viewpoint terrace)
import * as THREE from 'three';
import { WORLD_CONFIG } from './config.js';
import { sampleHeight } from './terrain.js';
import {
  LOCAL_MODEL_URLS,
  loadCachedNpcTemplate,
  cloneHumanNpcInstance,
} from './modelLoader.js';
import { createSpeechBubbleSprite, applyChattingPose } from './npcActivities.js';

const CULL_DISTANCE = 150;
const DODGE_RADIUS = 5.5;

// Zero-GC scratch objects for quaternion bone animation
const _axX = new THREE.Vector3(1, 0, 0);
const _axZ = new THREE.Vector3(0, 0, 1);
const _qA = new THREE.Quaternion();
const _qB = new THREE.Quaternion();
const _qTarget = new THREE.Quaternion();

// Curated daylight-natural clothing tints (applied to avaturn_look_0 matte material)
const CLOTHING_TINTS = [
  0xffffff, // Original dark/denim look
  0xf8d7a8, // Warm sand/beige
  0xb9d8f2, // Sky blue wash
  0xf5b8b8, // Soft terracotta/rose
  0xbfe5c4, // Sage green
  0xf7e39d, // Marigold cream
  0xd8c2f0, // Soft lavender
  0xd5ccc4, // Warm stone grey
  0xa8d5d0, // Teal mist
  0xf2c6a0, // Peach ochre
];

const HAIR_TINTS = [0x1c1714, 0x2a1f18, 0x3b2a1e, 0x161412, 0x473628];
const SKIN_TINTS = [0xffffff, 0xf7e3d4, 0xebd0bd, 0xffe9db];

function createSharedShadowTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
  g.addColorStop(0, 'rgba(0,0,0,0.44)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

function buildZoneDefinitions() {
  const gam = WORLD_CONFIG.landmarks.gam;
  const mPos = WORLD_CONFIG.landmarks.market;
  const cPos = WORLD_CONFIG.landmarks.city;
  const vp = WORLD_CONFIG.landmarks.ghatViewpoint;

  return [
    {
      id: 'gam',
      name: 'Peaceful Village (Gam)',
      cx: gam.x,
      cz: gam.z,
      clamp: (n) => {
        n.x = Math.max(gam.x - 28, Math.min(gam.x + 28, n.x));
        n.z = Math.max(gam.z - 26, Math.min(gam.z + 28, n.z));
      },
      groundY: (x, z) => sampleHeight(x, z, false),
      npcs: [
        // 3 villagers strolling slowly along the dirt paths & courtyard square
        { x: 236, z: 185.5, role: 'walk', axis: 'x', range: 7.5, speed: 1.05 },
        { x: 249, z: 206.5, role: 'walk', axis: 'z', range: 5.5, speed: 0.98 },
        { x: 241, z: 190.5, role: 'walk', axis: 'x', range: 6.5, speed: 1.02 },
        // 2 villagers standing/chatting near the Kacha Ghar verandas (otlas)
        { x: 254.2, z: 205.5, role: 'idle', rotY: -Math.PI * 0.55 },
        { x: 227.8, z: 211.0, role: 'idle', rotY: Math.PI * 0.62 },
        // 2 villagers chatting near the village well (kuvo at 244, 196)
        { x: 240.8, z: 196.2, role: 'idle', rotY: Math.PI * 0.48 },
        { x: 244.0, z: 199.4, role: 'idle', rotY: Math.PI },
      ],
    },
    {
      id: 'vyara_market',
      name: 'Vyara City Market',
      cx: (mPos.x + cPos.x) * 0.5,
      cz: (mPos.z + cPos.z) * 0.5,
      cullDist: 230, // Covers both Surti Market (102,-92) & City Main Street (-6,118) smoothly
      subCenters: [
        { x: mPos.x, z: mPos.z },
        { x: cPos.x, z: cPos.z },
      ],
      clamp: (n) => {
        if (n.zoneTag === 'market') {
          n.x = Math.max(mPos.x - 16, Math.min(mPos.x + 16, n.x));
          n.z = Math.max(mPos.z - 8.2, Math.min(mPos.z + 8.2, n.z));
        } else {
          // Keep City shoppers safely on the north/south footpaths off the center vehicle lanes!
          n.x = Math.max(cPos.x - 26, Math.min(cPos.x + 26, n.x));
          if (n.side < 0) n.z = Math.max(cPos.z - 11.4, Math.min(cPos.z - 9.0, n.z));
          else n.z = Math.max(cPos.z + 9.0, Math.min(cPos.z + 11.4, n.z));
        }
      },
      groundY: (x, z) => sampleHeight(x, z, false),
      npcs: [
        // 4 Market shoppers & Chai & Nasta visitors (Surti & DNC Market)
        { x: mPos.x - 6, z: mPos.z - 6.6, role: 'walk', axis: 'x', range: 10, speed: 1.25, zoneTag: 'market' },
        { x: mPos.x + 8, z: mPos.z + 6.4, role: 'walk', axis: 'x', range: 9, speed: 1.18, zoneTag: 'market' },
        { x: mPos.x + 0.5, z: mPos.z - 7.4, role: 'idle', rotY: Math.PI, zoneTag: 'market' }, // Surti Chai & Nasta
        { x: mPos.x - 11.5, z: mPos.z + 7.2, role: 'idle', rotY: 0, zoneTag: 'market' },       // Parakh Super Store
        // 4 Vyara City Market footpath pedestrians (safely off central vehicle road!)
        { x: cPos.x - 16, z: cPos.z - 10.2, role: 'walk', axis: 'x', range: 9, speed: 1.32, zoneTag: 'city', side: -1 }, // Shree Medical
        { x: cPos.x + 8, z: cPos.z - 10.1, role: 'walk', axis: 'x', range: 11, speed: 1.22, zoneTag: 'city', side: -1 },
        { x: cPos.x - 12, z: cPos.z + 10.2, role: 'walk', axis: 'x', range: 10, speed: 1.28, zoneTag: 'city', side: 1 }, // Vyara Bakery
        { x: cPos.x + 12, z: cPos.z + 10.0, role: 'idle', rotY: Math.PI, zoneTag: 'city', side: 1 },                     // Tulsi's Masala
      ],
    },
    {
      id: 'beach',
      name: 'Sea Beach',
      cx: 0,
      cz: -295,
      clamp: (n) => {
        // Strict dry-sand safety clamp: never wade into deep Arabian Sea!
        n.x = Math.max(-118, Math.min(118, n.x));
        n.z = Math.max(-312, Math.min(-276, n.z));
      },
      groundY: (x, z) => sampleHeight(x, z, false),
      npcs: [
        // 5 tourists strolling along dry sandy shoreline & palm-lined promenade
        { x: -64, z: -302.5, role: 'walk', axis: 'x', range: 18, speed: 1.22 },
        { x: -16, z: -301.2, role: 'walk', axis: 'x', range: 18, speed: 1.28 },
        { x: 26, z: -304.8, role: 'walk', axis: 'x', range: 16, speed: 1.18 },
        { x: 66, z: -302.0, role: 'walk', axis: 'x', range: 15, speed: 1.24 },
        { x: 4, z: -281.2, role: 'walk', axis: 'x', range: 16, speed: 1.14 },
        // 3 tourists relaxing/standing near beach shacks & colorful umbrellas
        { x: -34, z: -288.6, role: 'idle', rotY: Math.PI - 0.25 },
        { x: 24.5, z: -288.4, role: 'idle', rotY: Math.PI + 0.18 },
        { x: 67, z: -288.2, role: 'idle', rotY: Math.PI },
      ],
    },
    {
      id: 'hill',
      name: 'Hill Station (Hilltop Viewpoint)',
      cx: vp.x,
      cz: vp.z,
      clamp: (n) => {
        // Keep sightseers strictly on the safe East/North scenic viewpoint terrace inside railing (r < 16.5m)
        const dx = n.x - vp.x;
        const dz = n.z - vp.z;
        const r = Math.hypot(dx, dz) || 1;
        if (r > 16.2) {
          n.x = vp.x + (dx / r) * 16.2;
          n.z = vp.z + (dz / r) * 16.2;
        }
        if (n.x < vp.x + 2.5) n.x = vp.x + 2.5; // Stay clear of parking/ghat road entry!
      },
      // Sit flush on top of the flat hilltop viewpoint terrace cylinder (pad top ≈ vp.y + 0.125)
      groundY: () => vp.y + 0.125,
      npcs: [
        // 3 sightseers strolling around the scenic viewpoint rim (inside guardrail, clear of traffic)
        { x: vp.x + 8.5, z: vp.z + 2.0, role: 'walk', axis: 'z', range: 6.0, speed: 0.96 },
        { x: vp.x + 11.2, z: vp.z - 8.5, role: 'walk', axis: 'x', range: 3.8, speed: 0.92 },
        { x: vp.x + 6.8, z: vp.z + 9.2, role: 'walk', axis: 'x', range: 4.0, speed: 1.0 },
        // 3 sightseers enjoying the valley view by the Gazebo & overlook benches
        { x: vp.x + 13.8, z: vp.z - 0.8, role: 'idle', rotY: Math.PI * 0.55 },
        { x: vp.x + 13.6, z: vp.z + 4.8, role: 'idle', rotY: Math.PI * 0.45 },
        { x: vp.x + 11.8, z: vp.z - 12.2, role: 'idle', rotY: Math.PI * 0.35 },
      ],
    },
  ];
}

function applyWalkBonePose(npc, dt, absSpd, jogging) {
  const b = npc.bones;
  const r = npc.boneRest;
  if (!b || !r || !r.leftShoulder?.quat || !r.rightShoulder?.quat) return;

  const blend = 1 - Math.exp(-12 * dt);
  const setQ = (key, qLocal) => {
    if (!b[key] || !r[key]?.quat) return;
    _qTarget.copy(r[key].quat).multiply(qLocal);
    b[key].quaternion.slerp(_qTarget, blend);
  };
  const setEulerAxis = (key, ax, rad) => {
    _qA.setFromAxisAngle(ax, rad);
    setQ(key, _qA);
  };
  const setArm = (key, downRad, swingRad) => {
    _qA.setFromAxisAngle(_axX, downRad);
    _qB.setFromAxisAngle(_axZ, swingRad);
    _qA.multiply(_qB);
    setQ(key, _qA);
  };

  npc.phase += dt * absSpd * (jogging ? 2.5 : 2.35);
  const stride = Math.min(jogging ? 0.78 : 0.48, absSpd * 0.24);
  const swing = Math.sin(npc.phase) * stride;
  const armSwing = Math.sin(npc.phase) * Math.min(jogging ? 0.68 : 0.38, absSpd * 0.19);
  const lKnee = Math.max(0, -Math.cos(npc.phase)) * (jogging ? 0.78 : 0.46);
  const rKnee = Math.max(0, Math.cos(npc.phase)) * (jogging ? 0.78 : 0.46);
  const bounceM = Math.abs(Math.cos(npc.phase)) * (jogging ? 0.042 : 0.022);
  const lean = jogging ? 0.14 : 0.04;
  const lElbow = (jogging ? 0.92 : 0.34) + Math.max(0, -armSwing * 0.4);
  const rElbow = (jogging ? 0.92 : 0.34) + Math.max(0, armSwing * 0.4);

  if (b.hips && r.hips) {
    if (npc.hipMode === 'mixamo-cm') b.hips.position.z = r.hips.pos.z - bounceM * 100;
    else b.hips.position.y = r.hips.pos.y + bounceM;
  }
  setEulerAxis('spine', _axX, lean);
  setEulerAxis('head', _axX, -lean * 0.4);
  setEulerAxis('leftHip', _axX, swing);
  setEulerAxis('rightHip', _axX, -swing);
  setEulerAxis('leftKnee', _axX, -lKnee);
  setEulerAxis('rightKnee', _axX, -rKnee);
  setArm('leftShoulder', 1.38, -armSwing);
  setArm('rightShoulder', 1.38, armSwing);
  setEulerAxis('leftElbow', _axZ, lElbow);
  setEulerAxis('rightElbow', _axZ, -rElbow);
}

export class NpcCrowdManager {
  constructor(scene) {
    this.scene = scene;
    this.zones = [];
    this.totalCount = 0;
    this.ready = false;
    this.shadowGeo = new THREE.PlaneGeometry(0.95, 0.95).rotateX(-Math.PI / 2);
    this.shadowMat = new THREE.MeshBasicMaterial({
      map: createSharedShadowTexture(),
      transparent: true,
      depthWrite: false,
    });
    this.init();
  }

  async init() {
    const template = await loadCachedNpcTemplate(LOCAL_MODEL_URLS.player, 1.75);
    if (!template) return;

    const defs = buildZoneDefinitions();
    let idxCounter = 0;

    for (const zDef of defs) {
      const zGroup = new THREE.Group();
      zGroup.name = `NpcZone_${zDef.id}`;
      zGroup.visible = false; // Distance-culled until player approaches!
      const npcList = [];

      for (let i = 0; i < zDef.npcs.length; i++) {
        const cfg = zDef.npcs[i];
        const seed = idxCounter++;
        // Subtle natural height variation: 0.92x to 1.06x
        const scaleMul = 0.92 + ((seed * 37) % 100) / 100 * 0.14;
        const clothingTint = CLOTHING_TINTS[seed % CLOTHING_TINTS.length];
        const hairTint = HAIR_TINTS[seed % HAIR_TINTS.length];
        const skinTint = SKIN_TINTS[seed % SKIN_TINTS.length];
        const timeOffset = (seed * 0.83) % 4.5;

        const inst = cloneHumanNpcInstance(template, {
          scaleMul,
          clothingTint,
          hairTint,
          skinTint,
          timeOffset,
        });

        const holder = new THREE.Group();
        holder.add(inst.root);
        const bubble = cfg.role === 'idle' && i % 2 === 0 ? createSpeechBubbleSprite(2.04 * scaleMul) : null;
        if (bubble) holder.add(bubble);

        // Soft grounded contact shadow disc (cheap mobile replacement for skinned shadow maps)
        const sh = new THREE.Mesh(this.shadowGeo, this.shadowMat);
        sh.position.y = 0.05;
        holder.add(sh);

        const gy = zDef.groundY(cfg.x, cfg.z);
        holder.position.set(cfg.x, gy, cfg.z);
        const startYaw = cfg.rotY !== undefined ? cfg.rotY : (cfg.axis === 'z' ? 0 : Math.PI * 0.5);
        holder.rotation.y = startYaw;
        zGroup.add(holder);

        const npc = {
          group: holder,
          root: inst.root,
          bubble,
          mixer: inst.mixer,
          idleAction: inst.idleAction,
          bones: inst.bones,
          boneRest: inst.boneRest,
          useQuatPose: inst.useQuatPose,
          hipMode: inst.hipMode,
          x: cfg.x,
          z: cfg.z,
          homeX: cfg.x,
          homeZ: cfg.z,
          rotY: startYaw,
          role: cfg.role, // 'walk' | 'idle'
          axis: cfg.axis || 'x',
          range: cfg.range || 8,
          dir: i % 2 === 0 ? 1 : -1,
          speed: cfg.speed || 1.15,
          phase: seed * 1.17,
          zoneTag: cfg.zoneTag || zDef.id,
          side: cfg.side || 0,
          scaleMul,
          dodging: false,
          usingMixer: false,
        };

        // Immediately set initial pose so walking NPCs never flash a T-pose on first frame!
        if (npc.role === 'walk') {
          if (npc.idleAction) npc.idleAction.enabled = false;
          npc.usingMixer = false;
          applyWalkBonePose(npc, 1.0, npc.speed, false);
        } else {
          if (npc.idleAction) npc.idleAction.enabled = false;
          applyChattingPose(npc, seed * 0.6, seed % 2 === 0);
        }

        npcList.push(npc);
      }

      this.scene.add(zGroup);
      this.zones.push({
        id: zDef.id,
        name: zDef.name,
        cx: zDef.cx,
        cz: zDef.cz,
        cullDist: zDef.cullDist || CULL_DISTANCE,
        subCenters: zDef.subCenters || [{ x: zDef.cx, z: zDef.cz }],
        clamp: zDef.clamp,
        groundY: zDef.groundY,
        group: zGroup,
        npcs: npcList,
      });
      this.totalCount += npcList.length;
    }

    this.ready = true;
  }

  update(dt, focusPos, carPos = null, carActive = false) {
    if (!this.ready || !focusPos) return;
    const tSec = performance.now() * 0.001;

    for (let zi = 0; zi < this.zones.length; zi++) {
      const zone = this.zones[zi];

      // Distance culling: only render & update zones within ~150m of the player!
      let minDistSq = Infinity;
      for (let si = 0; si < zone.subCenters.length; si++) {
        const sc = zone.subCenters[si];
        const dx = focusPos.x - sc.x;
        const dz = focusPos.z - sc.z;
        const dSq = dx * dx + dz * dz;
        if (dSq < minDistSq) minDistSq = dSq;
      }

      const activeRadius = zone.id === 'vyara_market' ? CULL_DISTANCE : zone.cullDist;
      const isNear = minDistSq <= activeRadius * activeRadius;
      zone.group.visible = isNear;
      if (!isNear) continue;

      const npcs = zone.npcs;
      for (let i = 0; i < npcs.length; i++) {
        const n = npcs[i];
        const pDist = Math.hypot(n.x - focusPos.x, n.z - focusPos.z);
        if (n.bubble) {
          n.bubble.visible = pDist < 22 && Math.sin(tSec * 0.8 + n.phase) > -0.25;
        }
        const pe = n._physEntry;
        if (pe && pe.reactState !== 'normal') {
          if (pe.reactState === 'dodge') {
            if (n.usingMixer && n.idleAction) { n.idleAction.enabled = false; n.usingMixer = false; }
            applyWalkBonePose(n, dt, 3.8, true);
          } else if (n.usingMixer && n.idleAction) {
            n.idleAction.enabled = false;
            n.usingMixer = false;
          }
          continue;
        }
        n.dodging = false;

        // Legacy light dodge kept as fallback if NpcPhysicsManager hasn't bound yet
        if (!pe && carActive && carPos) {
          const dx = n.x - carPos.x;
          const dz = n.z - carPos.z;
          const d = Math.hypot(dx, dz);
          if (d < DODGE_RADIUS && d > 0.01) {
            n.dodging = true;
            const jogSpd = 4.2;
            n.x += (dx / d) * jogSpd * dt;
            n.z += (dz / d) * jogSpd * dt;
            const targetYaw = Math.atan2(dx, dz);
            let diff = targetYaw - n.rotY;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            n.rotY += diff * Math.min(1, dt * 10);
          }
        }

        if (!n.dodging && n.role === 'walk') {
          const step = n.dir * n.speed * dt;
          if (n.axis === 'z') {
            n.z += step;
            if (n.z > n.homeZ + n.range) n.dir = -1;
            else if (n.z < n.homeZ - n.range) n.dir = 1;
            n.rotY = n.dir > 0 ? 0 : Math.PI;
          } else {
            n.x += step;
            if (n.x > n.homeX + n.range) n.dir = -1;
            else if (n.x < n.homeX - n.range) n.dir = 1;
            n.rotY = n.dir > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
          }
        }

        // Strict zone safety clamp (keeps NPCs off deep water, cliff edges & main vehicle lanes!)
        zone.clamp(n);

        // Skip bone math beyond 68m for mobile FPS
        if (pDist <= 68) {
          if (n.dodging || n.role === 'walk') {
            if (n.usingMixer && n.idleAction) {
              n.idleAction.enabled = false;
              n.usingMixer = false;
            }
            applyWalkBonePose(n, dt, n.dodging ? 4.2 : n.speed, n.dodging);
          } else {
            applyChattingPose(n, tSec, Math.sin(tSec * 0.75 + n.phase) > -0.2);
          }
        }

        n.group.position.set(n.x, zone.groundY(n.x, n.z), n.z);
        n.group.rotation.y = n.rotY;
      }
    }
  }
}

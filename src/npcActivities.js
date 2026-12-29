// Shared Lightweight Living NPC Activity, Gesture, Speech-Bubble & Prop System
// Zero external asset downloads — pure math + safe bone posing (try/catch) + shared geometries/materials
import * as THREE from 'three';
import { cloneHumanNpcInstance } from './modelLoader.js';

const _axX = new THREE.Vector3(1, 0, 0);
const _axY = new THREE.Vector3(0, 1, 0);
const _axZ = new THREE.Vector3(0, 0, 1);
const _qA = new THREE.Quaternion();
const _qB = new THREE.Quaternion();
const _qT = new THREE.Quaternion();

let _sharedBubbleMat = null;
let _sharedSteamMat = null;
let _sharedPropAssets = null;

export function getSharedSpeechBubbleMaterial() {
  if (_sharedBubbleMat) return _sharedBubbleMat;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 48;
  const ctx = c.getContext('2d');
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.strokeStyle = 'rgba(30,41,59,0.55)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(4, 4, 56, 30, 12);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(26, 34);
  ctx.lineTo(32, 44);
  ctx.lineTo(38, 34);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#334155';
  [21, 32, 43].forEach((dx) => {
    ctx.beginPath();
    ctx.arc(dx, 19, 3.6, 0, Math.PI * 2);
    ctx.fill();
  });
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  _sharedBubbleMat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
  });
  _sharedBubbleMat.userData.isSharedHumanCache = true;
  return _sharedBubbleMat;
}

export function createSpeechBubbleSprite(heightY = 2.08) {
  const sp = new THREE.Sprite(getSharedSpeechBubbleMaterial());
  sp.scale.set(0.56, 0.42, 1);
  sp.position.set(0, heightY, 0);
  sp.visible = false;
  sp.userData.isSharedHumanCache = true;
  return sp;
}

export function getSharedSteamMaterial() {
  if (_sharedSteamMat) return _sharedSteamMat;
  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 32;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(16, 16, 2, 16, 16, 15);
  g.addColorStop(0, 'rgba(248,250,252,0.72)');
  g.addColorStop(1, 'rgba(248,250,252,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 32, 32);
  const tex = new THREE.CanvasTexture(c);
  _sharedSteamMat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
  });
  _sharedSteamMat.userData.isSharedHumanCache = true;
  return _sharedSteamMat;
}

export function getSharedNpcProps() {
  if (_sharedPropAssets) return _sharedPropAssets;
  _sharedPropAssets = {
    trayGeo: new THREE.CylinderGeometry(0.28, 0.24, 0.04, 10),
    trayMat: new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.72, roughness: 0.28 }),
    cupGeo: new THREE.CylinderGeometry(0.055, 0.045, 0.11, 6),
    cupMat: new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.55 }),
    broomStickGeo: new THREE.CylinderGeometry(0.025, 0.025, 1.35, 5),
    broomBrushGeo: new THREE.BoxGeometry(0.26, 0.18, 0.08),
    woodMat: new THREE.MeshStandardMaterial({ color: 0x7c4a21, roughness: 0.88 }),
    strawMat: new THREE.MeshStandardMaterial({ color: 0xd9b36c, roughness: 0.94 }),
    canGeo: new THREE.BoxGeometry(0.20, 0.18, 0.24),
    canMat: new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.55 }),
    binocGeo: new THREE.BoxGeometry(0.18, 0.08, 0.16),
    darkMat: new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45 }),
    phoneGeo: new THREE.BoxGeometry(0.09, 0.16, 0.02),
    crateGeo: new THREE.BoxGeometry(0.44, 0.32, 0.36),
    crateMat: new THREE.MeshStandardMaterial({ color: 0xb8864b, roughness: 0.9 }),
    hatGeo: new THREE.SphereGeometry(0.145, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.56),
    hatYellowMat: new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4 }),
    hatRangerMat: new THREE.MeshStandardMaterial({ color: 0x365314, roughness: 0.7 }),
    sparkMat: new THREE.MeshBasicMaterial({ color: 0xfef08a }),
    sparkGeo: new THREE.BoxGeometry(0.06, 0.06, 0.06),
  };
  Object.values(_sharedPropAssets).forEach((res) => {
    if (res && res.userData) res.userData.isSharedHumanCache = true;
  });
  return _sharedPropAssets;
}

export function attachNpcProp(holder, kind, scaleMul = 1.0) {
  const a = getSharedNpcProps();
  let prop = null;
  if (kind === 'serve_tray') {
    prop = new THREE.Group();
    const tray = new THREE.Mesh(a.trayGeo, a.trayMat);
    const c1 = new THREE.Mesh(a.cupGeo, a.cupMat); c1.position.set(-0.08, 0.07, 0);
    const c2 = new THREE.Mesh(a.cupGeo, a.cupMat); c2.position.set(0.09, 0.07, -0.04);
    prop.add(tray, c1, c2);
    prop.position.set(0.06, 1.06 * scaleMul, 0.42);
  } else if (kind === 'sweep') {
    prop = new THREE.Group();
    const stick = new THREE.Mesh(a.broomStickGeo, a.woodMat);
    stick.position.set(0, 0.68, 0);
    stick.rotation.x = 0.25;
    const brush = new THREE.Mesh(a.broomBrushGeo, a.strawMat);
    brush.position.set(0, 0.09, 0.16);
    prop.add(stick, brush);
    prop.position.set(0.24, 0, 0.34);
  } else if (kind === 'water_plants') {
    prop = new THREE.Mesh(a.canGeo, a.canMat);
    prop.position.set(0.26, 0.94 * scaleMul, 0.36);
  } else if (kind === 'binoculars') {
    prop = new THREE.Mesh(a.binocGeo, a.darkMat);
    prop.position.set(0, 1.54 * scaleMul, 0.26);
  } else if (kind === 'photo') {
    prop = new THREE.Mesh(a.phoneGeo, a.darkMat);
    prop.position.set(0.12, 1.44 * scaleMul, 0.38);
  } else if (kind === 'chai_cup' || kind === 'sipping') {
    prop = new THREE.Mesh(a.cupGeo, a.cupMat);
    prop.position.set(-0.14, 1.02 * scaleMul, 0.32);
  } else if (kind === 'carry') {
    prop = new THREE.Mesh(a.crateGeo, a.crateMat);
    prop.position.set(0, 1.04 * scaleMul, 0.38);
  } else if (kind === 'ranger_hat') {
    prop = new THREE.Mesh(a.hatGeo, a.hatRangerMat);
    prop.position.set(0, 1.66 * scaleMul, 0);
  } else if (kind === 'hard_hat') {
    prop = new THREE.Mesh(a.hatGeo, a.hatYellowMat);
    prop.position.set(0, 1.66 * scaleMul, 0);
  }
  if (prop) {
    prop.traverse((o) => { o.userData.isSharedHumanCache = true; });
    holder.add(prop);
  }
  return prop;
}

// Create small rising steam puffs for cooking / chai counters (3 pooled sprites)
export function createSteamPuffEmitter(parent, x, y, z) {
  const mat = getSharedSteamMaterial();
  const puffs = [];
  for (let i = 0; i < 3; i++) {
    const sp = new THREE.Sprite(mat);
    sp.scale.set(0.32, 0.32, 1);
    sp.position.set(x, y + i * 0.45, z);
    sp.userData.isSharedHumanCache = true;
    parent.add(sp);
    puffs.push({ sp, phase: i * 0.33, x, y, z });
  }
  return {
    x, y, z, puffs,
    update(t, near) {
      for (let i = 0; i < puffs.length; i++) {
        const p = puffs[i];
        p.sp.visible = near;
        if (!near) continue;
        const u = (t * 0.48 + p.phase) % 1;
        p.sp.position.set(p.x + Math.sin(t * 1.4 + i) * 0.14, p.y + u * 1.55, p.z + Math.cos(t * 1.1 + i) * 0.08);
        const s = 0.25 + u * 0.55;
        p.sp.scale.set(s, s, 1);
      }
    },
  };
}

function setBoneQ(npc, key, qLocal, blend = 1) {
  const b = npc.bones;
  const r = npc.boneRest;
  if (!b?.[key] || !r?.[key]?.quat) return;
  _qT.copy(r[key].quat).multiply(qLocal);
  if (blend >= 0.99) b[key].quaternion.copy(_qT);
  else b[key].quaternion.slerp(_qT, blend);
}

// Seated posture for dining tables, verandas (otlas), beach chairs, benches
export function applySeatedDiningPose(npc, t, mode = 'dining') {
  try {
    const b = npc.bones;
    const r = npc.boneRest;
    if (!b || !r) return;
    const ph = t * 1.9 + (npc.phase || 0);

    _qA.setFromAxisAngle(_axX, 1.46); setBoneQ(npc, 'leftHip', _qA);
    _qA.setFromAxisAngle(_axX, 1.46); setBoneQ(npc, 'rightHip', _qA);
    _qA.setFromAxisAngle(_axX, -1.46); setBoneQ(npc, 'leftKnee', _qA);
    _qA.setFromAxisAngle(_axX, -1.46); setBoneQ(npc, 'rightKnee', _qA);

    const lean = mode === 'dining' ? 0.14 + Math.sin(ph * 0.7) * 0.04 : 0.05 + Math.sin(ph * 0.5) * 0.03;
    _qA.setFromAxisAngle(_axX, lean); setBoneQ(npc, 'spine', _qA);

    // Alternating head nod & gentle glance toward seated neighbor
    const nod = Math.sin(ph * 0.9) * 0.08;
    const turn = mode === 'chatting' ? Math.sin(ph * 0.45) * 0.24 : Math.sin(ph * 0.35) * 0.1;
    _qA.setFromAxisAngle(_axY, turn); _qB.setFromAxisAngle(_axX, nod); _qA.multiply(_qB);
    setBoneQ(npc, 'head', _qA);

    // Eating / cup-sipping / talking hand gesture
    const lift = (mode === 'dining' || mode === 'sipping')
      ? Math.max(0, Math.sin(ph * 0.85)) * 0.52
      : Math.sin(ph * 1.35) * 0.22;
    _qA.setFromAxisAngle(_axX, 1.32); _qB.setFromAxisAngle(_axZ, -0.25); _qA.multiply(_qB);
    setBoneQ(npc, 'leftShoulder', _qA);
    _qA.setFromAxisAngle(_axX, 1.32); _qB.setFromAxisAngle(_axZ, 0.36 + lift * 0.45); _qA.multiply(_qB);
    setBoneQ(npc, 'rightShoulder', _qA);
    _qA.setFromAxisAngle(_axZ, 0.72); setBoneQ(npc, 'leftElbow', _qA);
    _qA.setFromAxisAngle(_axZ, -(0.85 + lift * 0.55)); setBoneQ(npc, 'rightElbow', _qA);

    if (b.hips && r.hips?.pos) {
      if (npc.hipMode === 'mixamo-cm') b.hips.position.z = r.hips.pos.z + 40;
      else b.hips.position.y = r.hips.pos.y - 0.42;
    }
    if (npc.idleAction) npc.idleAction.enabled = false;
  } catch { /* bone-safe */ }
}

// Standing face-to-face chatting / bargaining gesture
export function applyChattingPose(npc, t, isTalking = true) {
  try {
    const b = npc.bones;
    const r = npc.boneRest;
    if (!b || !r) return;
    const ph = t * 2.1 + (npc.phase || 0);
    const sway = Math.sin(ph * 0.55) * 0.05;
    _qA.setFromAxisAngle(_axX, sway); setBoneQ(npc, 'spine', _qA);
    _qA.setFromAxisAngle(_axX, Math.sin(ph * (isTalking ? 1.4 : 0.7)) * 0.11);
    _qB.setFromAxisAngle(_axY, Math.sin(ph * 0.45) * 0.16);
    _qA.multiply(_qB);
    setBoneQ(npc, 'head', _qA);

    const gR = isTalking ? Math.max(0, Math.sin(ph * 1.4)) * 0.38 : 0.05;
    const gL = isTalking ? Math.max(0, Math.cos(ph * 1.15)) * 0.28 : 0.05;
    _qA.setFromAxisAngle(_axX, 1.34); _qB.setFromAxisAngle(_axZ, -0.22 - gL); _qA.multiply(_qB);
    setBoneQ(npc, 'leftShoulder', _qA);
    _qA.setFromAxisAngle(_axX, 1.34); _qB.setFromAxisAngle(_axZ, 0.22 + gR); _qA.multiply(_qB);
    setBoneQ(npc, 'rightShoulder', _qA);
    _qA.setFromAxisAngle(_axZ, 0.36 + gL * 1.2); setBoneQ(npc, 'leftElbow', _qA);
    _qA.setFromAxisAngle(_axZ, -(0.36 + gR * 1.2)); setBoneQ(npc, 'rightElbow', _qA);
    if (npc.idleAction) npc.idleAction.enabled = false;
  } catch { /* bone-safe */ }
}

// Walking side-by-side while gently turning head toward partner
export function applyWalkingTalkingPose(npc, dt, speed = 1.15, lookSide = 1) {
  try {
    const b = npc.bones;
    const r = npc.boneRest;
    if (!b || !r || !r.leftShoulder?.quat) return;
    npc.phase = (npc.phase || 0) + dt * speed * 2.35;
    const swing = Math.sin(npc.phase) * 0.42;
    const lKnee = Math.max(0, -Math.cos(npc.phase)) * 0.38;
    const rKnee = Math.max(0, Math.cos(npc.phase)) * 0.38;
    _qA.setFromAxisAngle(_axX, swing); setBoneQ(npc, 'leftHip', _qA);
    _qA.setFromAxisAngle(_axX, -swing); setBoneQ(npc, 'rightHip', _qA);
    _qA.setFromAxisAngle(_axX, -lKnee); setBoneQ(npc, 'leftKnee', _qA);
    _qA.setFromAxisAngle(_axX, -rKnee); setBoneQ(npc, 'rightKnee', _qA);
    _qA.setFromAxisAngle(_axX, 1.36); _qB.setFromAxisAngle(_axZ, -swing * 0.65); _qA.multiply(_qB);
    setBoneQ(npc, 'leftShoulder', _qA);
    _qA.setFromAxisAngle(_axX, 1.36); _qB.setFromAxisAngle(_axZ, swing * 0.65 + 0.14); _qA.multiply(_qB);
    setBoneQ(npc, 'rightShoulder', _qA);
    const glance = Math.sin(npc.phase * 0.32) > 0.25 ? lookSide * 0.32 : 0;
    _qA.setFromAxisAngle(_axY, glance); setBoneQ(npc, 'head', _qA, 0.25);
    if (b.hips && r.hips?.pos && npc.hipMode !== 'mixamo-cm') {
      b.hips.position.y = r.hips.pos.y + Math.abs(Math.cos(npc.phase)) * 0.018;
    }
    if (npc.idleAction) npc.idleAction.enabled = false;
  } catch { /* bone-safe */ }
}

// Role-based continuous work poses (serving, chai, sweep, water, weld, binoculars, photo, guard wave, lifeguard, farm)
export function applyWorkActivityPose(npc, t, mode = 'inspect') {
  try {
    const b = npc.bones;
    const r = npc.boneRest;
    if (!b || !r) return;
    const ph = t + (npc.phase || 0);

    if (mode === 'serve_tray') {
      _qA.setFromAxisAngle(_axX, 1.25); _qB.setFromAxisAngle(_axZ, -0.58); _qA.multiply(_qB);
      setBoneQ(npc, 'leftShoulder', _qA);
      _qA.setFromAxisAngle(_axX, 1.25); _qB.setFromAxisAngle(_axZ, 0.72); _qA.multiply(_qB);
      setBoneQ(npc, 'rightShoulder', _qA);
      _qA.setFromAxisAngle(_axZ, 0.92); setBoneQ(npc, 'leftElbow', _qA);
      _qA.setFromAxisAngle(_axZ, -0.98); setBoneQ(npc, 'rightElbow', _qA);
    } else if (mode === 'sweep') {
      const s = Math.sin(ph * 3.1) * 0.38;
      _qA.setFromAxisAngle(_axX, 0.16); setBoneQ(npc, 'spine', _qA);
      _qA.setFromAxisAngle(_axX, 1.22); _qB.setFromAxisAngle(_axZ, -0.4 + s * 0.6); _qA.multiply(_qB);
      setBoneQ(npc, 'leftShoulder', _qA);
      _qA.setFromAxisAngle(_axX, 1.22); _qB.setFromAxisAngle(_axZ, 0.55 - s * 0.6); _qA.multiply(_qB);
      setBoneQ(npc, 'rightShoulder', _qA);
    } else if (mode === 'water_plants') {
      const tilt = 0.22 + Math.sin(ph * 1.4) * 0.18;
      _qA.setFromAxisAngle(_axX, 0.12); setBoneQ(npc, 'spine', _qA);
      _qA.setFromAxisAngle(_axX, 1.25); _qB.setFromAxisAngle(_axZ, 0.58 + tilt); _qA.multiply(_qB);
      setBoneQ(npc, 'rightShoulder', _qA);
      _qA.setFromAxisAngle(_axX, 1.35); _qB.setFromAxisAngle(_axZ, -0.22); _qA.multiply(_qB);
      setBoneQ(npc, 'leftShoulder', _qA);
    } else if (mode === 'binoculars') {
      _qA.setFromAxisAngle(_axY, Math.sin(ph * 0.45) * 0.42); setBoneQ(npc, 'head', _qA);
      _qA.setFromAxisAngle(_axX, 0.95); _qB.setFromAxisAngle(_axZ, -0.82); _qA.multiply(_qB);
      setBoneQ(npc, 'leftShoulder', _qA);
      _qA.setFromAxisAngle(_axX, 0.95); _qB.setFromAxisAngle(_axZ, 0.82); _qA.multiply(_qB);
      setBoneQ(npc, 'rightShoulder', _qA);
      _qA.setFromAxisAngle(_axZ, 1.35); setBoneQ(npc, 'leftElbow', _qA);
      _qA.setFromAxisAngle(_axZ, -1.35); setBoneQ(npc, 'rightElbow', _qA);
    } else if (mode === 'photo') {
      _qA.setFromAxisAngle(_axX, 0.98); _qB.setFromAxisAngle(_axZ, 0.65); _qA.multiply(_qB);
      setBoneQ(npc, 'rightShoulder', _qA);
      _qA.setFromAxisAngle(_axZ, -1.05); setBoneQ(npc, 'rightElbow', _qA);
      _qA.setFromAxisAngle(_axX, 1.15); _qB.setFromAxisAngle(_axZ, -0.45); _qA.multiply(_qB);
      setBoneQ(npc, 'leftShoulder', _qA);
    } else if (mode === 'guard_wave' || mode === 'lifeguard') {
      const wave = Math.sin(ph * 3.8) * 0.35;
      _qA.setFromAxisAngle(_axX, 0.6); _qB.setFromAxisAngle(_axZ, 1.7 + wave); _qA.multiply(_qB);
      setBoneQ(npc, 'rightShoulder', _qA);
      _qA.setFromAxisAngle(_axX, 1.38); _qB.setFromAxisAngle(_axZ, -0.18); _qA.multiply(_qB);
      setBoneQ(npc, 'leftShoulder', _qA);
      _qA.setFromAxisAngle(_axY, Math.sin(ph * 0.5) * 0.25); setBoneQ(npc, 'head', _qA);
    } else if (mode === 'cook_chai' || mode === 'shop_bargain') {
      const stir = Math.sin(ph * 3.2) * 0.26;
      _qA.setFromAxisAngle(_axX, 1.3); _qB.setFromAxisAngle(_axZ, -0.35 - stir * 0.4); _qA.multiply(_qB);
      setBoneQ(npc, 'leftShoulder', _qA);
      _qA.setFromAxisAngle(_axX, 1.24); _qB.setFromAxisAngle(_axZ, 0.62 + stir); _qA.multiply(_qB);
      setBoneQ(npc, 'rightShoulder', _qA);
      _qA.setFromAxisAngle(_axZ, -0.82); setBoneQ(npc, 'rightElbow', _qA);
    } else {
      const fast = mode === 'weld' || mode === 'mechanic';
      const sw = Math.sin(ph * (fast ? 5.2 : mode === 'farm' ? 2.4 : 1.8));
      _qA.setFromAxisAngle(_axX, 1.32); _qB.setFromAxisAngle(_axZ, -0.55 - sw * 0.14); _qA.multiply(_qB);
      setBoneQ(npc, 'leftShoulder', _qA);
      _qA.setFromAxisAngle(_axX, 1.32); _qB.setFromAxisAngle(_axZ, 0.66 + sw * (fast ? 0.28 : 0.18)); _qA.multiply(_qB);
      setBoneQ(npc, 'rightShoulder', _qA);
      _qA.setFromAxisAngle(_axZ, 0.6); setBoneQ(npc, 'leftElbow', _qA);
      _qA.setFromAxisAngle(_axZ, -0.78); setBoneQ(npc, 'rightElbow', _qA);
    }
    if (npc.idleAction) npc.idleAction.enabled = false;
  } catch { /* bone-safe */ }
}

// Smoothly glance seated NPC's head toward a loud horn WITHOUT leaving seat!
export function applyHeadGlance(npc, angleDelta) {
  try {
    if (!npc?.bones?.head || !npc?.boneRest?.head?.quat) return;
    const clamped = Math.max(-0.85, Math.min(0.85, angleDelta));
    _qA.setFromAxisAngle(_axY, clamped);
    setBoneQ(npc, 'head', _qA, 0.28);
  } catch { /* bone-safe */ }
}

export function formatNpcRoleLabel(name, place, activity) {
  return `${name} • ${place} (${activity})`;
}

// Seamlessly upgrade any legacy procedural primitive NPCs in world.npcs to real cached model.glb clones!
export function upgradeLegacyNpcListWithGLB(npcs, template, tints = [0xf8d7a8, 0xb9d8f2, 0xf5b8b8, 0xbfe5c4, 0xf7e39d, 0xffffff]) {
  if (!Array.isArray(npcs) || !template) return 0;
  let count = 0;
  for (let i = 0; i < npcs.length; i++) {
    const npc = npcs[i];
    if (!npc?.group || npc._glbUpgraded) continue;
    npc._glbUpgraded = true;
    // Hide old boxy cylinder/box primitive children while preserving group position & collider ref!
    for (let c = 0; c < npc.group.children.length; c++) {
      npc.group.children[c].visible = false;
    }
    const inst = cloneHumanNpcInstance(template, {
      scaleMul: 0.94 + ((i * 23) % 100) / 100 * 0.11,
      clothingTint: tints[i % tints.length],
      hairTint: 0x1c1714,
      timeOffset: (i * 0.67) % 3.5,
    });
    npc.group.add(inst.root);
    npc.bones = inst.bones;
    npc.boneRest = inst.boneRest;
    npc.hipMode = inst.hipMode;
    npc.mixer = inst.mixer;
    npc.idleAction = inst.idleAction;
    npc.armR = null;
    npc.armL = null;
    applyChattingPose(npc, i * 0.7, true);
    count++;
  }
  return count;
}

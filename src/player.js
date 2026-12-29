// Realistic Articulated 3D Driver Character (Exit & Enter Car mode for exploring Mini-India!)
import * as THREE from 'three';
import { sampleHeight, sampleWaterZone } from './terrain.js';
import { WORLD_CONFIG } from './config.js';
import { loadPlayerGLB, REMOTE_MODEL_URLS } from './modelLoader.js';

const _axX = new THREE.Vector3(1, 0, 0);
const _axZ = new THREE.Vector3(0, 0, 1);
const _qA = new THREE.Quaternion();
const _qB = new THREE.Quaternion();
const _qTarget = new THREE.Quaternion();

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export class PlayerCharacter {
  constructor(scene) {
    this.scene = scene;
    this.active = false;
    this.x = 0;
    this.y = 0;
    this.z = 0;
    this.vy = 0;
    this.yaw = 0;
    this.speed = 0;
    this.walkPhase = 0;
    this.idlePhase = 0;
    this.grounded = true;
    this.nearCar = true;

    // Swimming, Oxygen & Drowning state
    this.waterZone = 'dry';
    this.waterDepth = 0;
    this.waterLevel = -999;
    this.waterBody = null;
    this.swimming = false;
    this.oxygen = 100;
    this.drowning = false;
    this.deepWarning = false;
    this.swimPhase = 0;

    // GLB + AnimationMixer / Mixamo & Avaturn Skeleton state (falls back cleanly to procedural mesh if URL fails)
    this.glbLoaded = false;
    this.glbRoot = null;
    this.glbBones = null;
    this.glbBoneRest = null;
    this.isMixamo = false;
    this.useQuatPose = false;
    this.hipMode = 'humanoid-m';
    this.mixer = null;
    this.actions = null;
    this.activeActionName = null;
    this.activeAction = null;

    this.buildMesh();
    this.group.visible = false;
    this.scene.add(this.group);

    this.loadRealisticCharacter();
  }

  async loadRealisticCharacter() {
    const result = await loadPlayerGLB(REMOTE_MODEL_URLS.customPlayer, {
      targetHeight: 1.75,
      facingOffsetY: 0, // Avaturn model.glb toes face +Z forward
      matteHuman: true,
    });
    if (!result || !result.root) return;

    this.glbRoot = result.root;
    this.glbBones = result.bones || null;
    this.glbBoneRest = result.boneRest || null;
    this.isMixamo = !!result.isMixamo;
    this.useQuatPose = !!result.useQuatPose;
    this.hipMode = result.hipMode || 'humanoid-m';
    this.mixer = result.mixer;
    this.actions = result.actions;
    this.glbLoaded = true;

    // Hide procedural fallback rig and show realistic custom model.glb
    this.body.visible = false;
    this.group.add(this.glbRoot);

    if (this.actions?.idle) {
      this.playAction('idle', 0);
      this.mixer?.update(0);
    } else if (this.glbBones && Object.keys(this.glbBones).length > 0) {
      // Immediately lower arms out of T-pose into natural relaxed stance
      this.animateHumanoidBones(1.0, 0, false);
    }
  }

  playAction(name, fadeDuration = 0.2) {
    if (!this.actions || !this.actions[name]) return;
    if (this.activeActionName === name) return;

    const next = this.actions[name];
    const prev = this.activeAction;
    next.reset().setEffectiveTimeScale(1).setEffectiveWeight(1).play();
    if (prev && fadeDuration > 0) {
      prev.crossFadeTo(next, fadeDuration, true);
    }
    this.activeAction = next;
    this.activeActionName = name;
  }

  buildMesh() {
    this.group = new THREE.Group();

    const skinMat = new THREE.MeshStandardMaterial({ color: 0xc2865e, roughness: 0.68 });
    const jacketMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.54 });
    const jacketDarkMat = new THREE.MeshStandardMaterial({ color: 0x1e2228, roughness: 0.62 });
    const shirtMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.78 });
    const jeansMat = new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.86 });
    const beltMat = new THREE.MeshStandardMaterial({ color: 0x3f2e21, roughness: 0.55 });
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xd4d8de, roughness: 0.22, metalness: 0.85 });
    const shoeUpperMat = new THREE.MeshStandardMaterial({ color: 0x27272a, roughness: 0.58 });
    const shoeSoleMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.65 });
    const hairMat = new THREE.MeshStandardMaterial({ color: 0x141416, roughness: 0.88 });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x09090b, roughness: 0.1, metalness: 0.86 });
    const packMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.82 });

    this.body = new THREE.Group();
    this.group.add(this.body);

    // === 2-SEGMENT ARTICULATED LEGS (Thigh + Knee + Calf + Detailed Sneakers) ===
    const makeLeg = () => {
      const hip = new THREE.Group();
      const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.082, 0.40, 10), jeansMat);
      thigh.position.y = -0.20;
      thigh.castShadow = true;
      hip.add(thigh);

      const knee = new THREE.Group();
      knee.position.y = -0.40;
      hip.add(knee);

      const calf = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.068, 0.38, 10), jeansMat);
      calf.position.y = -0.19;
      calf.castShadow = true;
      knee.add(calf);

      // Detailed sneaker (dark upper + crisp white sole + heel collar)
      const upper = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.09, 0.26), shoeUpperMat);
      upper.position.set(0, -0.39, 0.045);
      const sole = new THREE.Mesh(new THREE.BoxGeometry(0.152, 0.036, 0.275), shoeSoleMat);
      sole.position.set(0, -0.445, 0.045);
      const toeCap = new THREE.Mesh(new THREE.BoxGeometry(0.146, 0.055, 0.07), shoeSoleMat);
      toeCap.position.set(0, -0.41, 0.155);
      knee.add(upper, sole, toeCap);

      return { hip, knee };
    };

    this.legL = makeLeg();
    this.legL.hip.position.set(0.125, 0.86, 0);
    this.legR = makeLeg();
    this.legR.hip.position.set(-0.125, 0.86, 0);
    this.body.add(this.legL.hip, this.legR.hip);

    // === PELVIS, BELT & BUCKLE ===
    const hips = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.14, 0.23), jeansMat);
    hips.position.set(0, 0.88, 0);
    const belt = new THREE.Mesh(new THREE.BoxGeometry(0.39, 0.048, 0.24), beltMat);
    belt.position.set(0, 0.945, 0);
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.052, 0.02), chromeMat);
    buckle.position.set(0, 0.945, 0.125);
    this.body.add(hips, belt, buckle);

    // === SCULPTED TORSO (Open Rally Jacket over White Tee + Racing Stripe + Collar) ===
    this.torsoGroup = new THREE.Group();
    this.torsoGroup.position.set(0, 0.96, 0);
    this.body.add(this.torsoGroup);

    const tee = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.50, 0.23), shirtMat);
    tee.position.set(0, 0.26, 0.01);
    this.torsoGroup.add(tee);

    // Left & right jacket panels (showing white tee down center zipper line!)
    [-0.135, 0.135].forEach((jx) => {
      const panel = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.52, 0.26), jacketMat);
      panel.position.set(jx, 0.26, 0);
      panel.castShadow = true;
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.52, 0.27), jacketDarkMat);
      stripe.position.set(jx + Math.sign(jx) * 0.045, 0.26, 0);
      this.torsoGroup.add(panel, stripe);
    });

    // Jacket back panel + collar
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.52, 0.12), jacketMat);
    back.position.set(0, 0.26, -0.075);
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.14, 0.09, 10), jacketDarkMat);
    collar.position.set(0, 0.54, 0);
    this.torsoGroup.add(back, collar);

    // Road-trip backpack with pocket & straps
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.38, 0.14), packMat);
    pack.position.set(0, 0.29, -0.19);
    pack.castShadow = true;
    const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.04), jacketDarkMat);
    pocket.position.set(0, 0.20, -0.27);
    this.torsoGroup.add(pack, pocket);

    // === 2-SEGMENT ARTICULATED ARMS (Shoulder + Forearm + Hand + Watch!) ===
    const makeArm = (isLeft) => {
      const shoulder = new THREE.Group();
      const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.058, 0.28, 10), jacketMat);
      upper.position.y = -0.14;
      upper.castShadow = true;
      shoulder.add(upper);

      const elbow = new THREE.Group();
      elbow.position.y = -0.28;
      shoulder.add(elbow);

      const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.046, 0.26, 10), jacketDarkMat);
      forearm.position.y = -0.13;
      forearm.castShadow = true;
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 8), skinMat);
      hand.position.y = -0.28;
      elbow.add(forearm, hand);

      if (isLeft) {
        const watch = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.028, 10), chromeMat);
        watch.position.y = -0.22;
        elbow.add(watch);
      }

      return { shoulder, elbow };
    };

    this.armL = makeArm(true);
    this.armL.shoulder.position.set(0.275, 0.46, 0);
    this.armR = makeArm(false);
    this.armR.shoulder.position.set(-0.275, 0.46, 0);
    this.torsoGroup.add(this.armL.shoulder, this.armR.shoulder);

    // === HEAD, NECK, EARS, STYLED HAIR & AVIATOR SUNGLASSES ===
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.075, 0.12, 10), skinMat);
    neck.position.set(0, 0.59, 0);
    this.head = new THREE.Mesh(new THREE.SphereGeometry(0.145, 14, 12), skinMat);
    this.head.scale.set(0.92, 1.08, 0.96);
    this.head.position.set(0, 0.74, 0.01);
    this.head.castShadow = true;

    const hairTop = new THREE.Mesh(new THREE.SphereGeometry(0.148, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.58), hairMat);
    hairTop.scale.set(0.94, 1.04, 1.0);
    hairTop.position.set(0, 0.77, -0.01);
    const quiff = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.06, 0.12), hairMat);
    quiff.position.set(0, 0.875, 0.06);
    quiff.rotation.x = -0.2;

    // Ears
    [-0.132, 0.132].forEach((ex) => {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), skinMat);
      ear.position.set(ex, 0.73, 0);
      this.torsoGroup.add(ear);
    });

    // Aviator sunglasses with chrome bridge
    [-0.052, 0.052].forEach((gx) => {
      const lens = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.048, 0.025), glassMat);
      lens.position.set(gx, 0.75, 0.135);
      this.torsoGroup.add(lens);
    });
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.014, 0.02), chromeMat);
    bridge.position.set(0, 0.758, 0.138);
    this.torsoGroup.add(neck, this.head, hairTop, quiff, bridge);

    // Subtle soft ground shadow circle
    const sCanvas = document.createElement('canvas');
    sCanvas.width = 64;
    sCanvas.height = 64;
    const sCtx = sCanvas.getContext('2d');
    const sg = sCtx.createRadialGradient(32, 32, 4, 32, 32, 30);
    sg.addColorStop(0, 'rgba(0,0,0,0.52)');
    sg.addColorStop(1, 'rgba(0,0,0,0)');
    sCtx.fillStyle = sg;
    sCtx.fillRect(0, 0, 64, 64);
    const sMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1.15, 1.15).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sCanvas), transparent: true, depthWrite: false })
    );
    sMesh.position.y = 0.06;
    this.group.add(sMesh);
  }

  exitCar(carPhysics) {
    const rightX = -Math.cos(carPhysics.yaw);
    const rightZ = Math.sin(carPhysics.yaw);
    const offset = carPhysics.d.width * 0.5 + 0.92;
    this.x = carPhysics.x + rightX * offset;
    this.z = carPhysics.z + rightZ * offset;
    this.y = sampleHeight(this.x, this.z);
    this.vy = 0;
    this.yaw = carPhysics.yaw;
    this.speed = 0;
    this.walkPhase = 0;
    this.grounded = true;
    this.swimming = false;
    this.drowning = false;
    this.deepWarning = false;
    this.oxygen = 100;
    this.waterZone = 'dry';
    this.active = true;
    this.group.visible = true;
    if (this.actions?.idle) {
      this.playAction('idle', 0);
      this.mixer?.update(0);
    } else if (this.glbBones && Object.keys(this.glbBones).length > 0) {
      this.animateHumanoidBones(1.0, 0, false);
    }
    this.syncVisuals();
  }

  enterCar() {
    this.active = false;
    this.speed = 0;
    this.swimming = false;
    this.deepWarning = false;
    this.drowning = false;
    this.oxygen = 100;
    this.waterZone = 'dry';
    this.group.visible = false;
  }

  respawnOnDryBeach() {
    if (this.waterBody === 'sea' || (this.z < -310 && Math.abs(this.x) < 195)) {
      this.x = clamp(this.x, -105, 105);
      this.z = -295;
      this.yaw = 0; // Face south toward dry sand beach & shacks
    } else if (this.waterBody === 'talav') {
      this.x = -16;
      this.z = -15;
      this.yaw = -Math.PI * 0.5;
    } else {
      const sp = WORLD_CONFIG.landmarks.spawn;
      this.x = sp.x;
      this.z = sp.z;
      this.yaw = sp.yaw;
    }
    this.y = sampleHeight(this.x, this.z);
    this.vy = 0;
    this.speed = 0;
    this.grounded = true;
    this.swimming = false;
    this.drowning = false;
    this.deepWarning = false;
    this.oxygen = 100;
    this.waterZone = 'dry';
    this.waterDepth = 0;
    this.waterBody = null;
    if (this.body) {
      this.body.rotation.x = 0;
      this.body.position.y = 0;
    }
    if (this.glbRoot) {
      this.glbRoot.rotation.x = 0;
      this.glbRoot.position.y = 0;
    }
    this.syncVisuals();
  }

  animateHumanoidBones(dt, absSpd, sprinting) {
    const b = this.glbBones;
    const r = this.glbBoneRest;
    if (!b || !r) return;

    // Quaternion-driven T-pose rig animation (Avaturn model.glb in meters Y-up, or Mixamo in cm Z-up)
    if (this.useQuatPose && r.leftShoulder?.quat && r.rightShoulder?.quat) {
      const blend = 1 - Math.exp(-12 * dt);
      const isCmZ = this.hipMode === 'mixamo-cm';
      const setHipBounce = (bounceMeters) => {
        if (!b.hips || !r.hips) return;
        if (isCmZ) {
          b.hips.position.z = r.hips.pos.z - bounceMeters * 100;
        } else {
          b.hips.position.y = r.hips.pos.y + bounceMeters;
        }
      };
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

      if (this.swimming) {
        const stroke = Math.sin(this.swimPhase);
        const kick = Math.sin(this.swimPhase * 2.2) * (absSpd > 0.35 ? 0.44 : 0.18);
        setArm('leftShoulder', 1.38, 1.15 + stroke * 0.65);
        setArm('rightShoulder', 1.38, -(1.15 - stroke * 0.65));
        setEulerAxis('leftElbow', _axZ, 0.35);
        setEulerAxis('rightElbow', _axZ, -0.35);
        setEulerAxis('leftHip', _axX, kick);
        setEulerAxis('rightHip', _axX, -kick);
        setEulerAxis('leftKnee', _axX, -Math.abs(kick) * 0.42);
        setEulerAxis('rightKnee', _axX, -Math.abs(kick) * 0.42);
        setEulerAxis('spine', _axX, 0.08);
        setHipBounce(0);
      } else if (absSpd > 0.25 && this.grounded) {
        this.walkPhase += dt * (absSpd * (sprinting ? 2.4 : 2.15));
        const stride = Math.min(sprinting ? 0.88 : 0.56, absSpd * (sprinting ? 0.11 : 0.12));
        const swing = Math.sin(this.walkPhase) * stride;
        const armSwing = Math.sin(this.walkPhase) * Math.min(sprinting ? 0.78 : 0.46, absSpd * 0.095);
        const lKnee = Math.max(0, -Math.cos(this.walkPhase)) * (sprinting ? 0.88 : 0.54);
        const rKnee = Math.max(0, Math.cos(this.walkPhase)) * (sprinting ? 0.88 : 0.54);
        const bounceM = Math.abs(Math.cos(this.walkPhase)) * (sprinting ? 0.052 : 0.028);
        const lean = Math.sign(this.speed) * (sprinting ? 0.16 : 0.055);
        const lElbow = (sprinting ? 1.05 : 0.38) + Math.max(0, -armSwing * 0.45);
        const rElbow = (sprinting ? 1.05 : 0.38) + Math.max(0, armSwing * 0.45);

        setHipBounce(bounceM);
        setEulerAxis('spine', _axX, lean);
        setEulerAxis('head', _axX, -lean * 0.45);
        setEulerAxis('leftHip', _axX, swing);
        setEulerAxis('rightHip', _axX, -swing);
        setEulerAxis('leftKnee', _axX, -lKnee);
        setEulerAxis('rightKnee', _axX, -rKnee);
        setArm('leftShoulder', 1.38, -armSwing);
        setArm('rightShoulder', 1.38, armSwing);
        setEulerAxis('leftElbow', _axZ, lElbow);
        setEulerAxis('rightElbow', _axZ, -rElbow);
      } else {
        this.idlePhase += dt * 1.9;
        const breath = Math.sin(this.idlePhase);
        setHipBounce(breath * 0.005);
        setEulerAxis('spine', _axX, breath * 0.018);
        setEulerAxis('head', _axX, -breath * 0.012);
        setEulerAxis('leftHip', _axX, 0.02);
        setEulerAxis('rightHip', _axX, -0.02);
        setEulerAxis('leftKnee', _axX, -0.04);
        setEulerAxis('rightKnee', _axX, -0.04);
        setArm('leftShoulder', 1.38 + breath * 0.02, 0.04);
        setArm('rightShoulder', 1.38 + breath * 0.02, -0.04);
        setEulerAxis('leftElbow', _axZ, 0.22);
        setEulerAxis('rightElbow', _axZ, -0.22);
      }
      return;
    }

    const damp = Math.exp(-10 * dt);
    if (this.swimming) {
      this.swimPhase += dt * (absSpd > 0.35 ? 4.8 : 2.1);
      const stroke = Math.sin(this.swimPhase);
      const kick = Math.sin(this.swimPhase * 2.2) * (absSpd > 0.35 ? 0.42 : 0.16);
      if (b.leftShoulder && r.leftShoulder) b.leftShoulder.rotation.x = r.leftShoulder.rot.x - 1.35 + stroke * 0.65;
      if (b.rightShoulder && r.rightShoulder) b.rightShoulder.rotation.x = r.rightShoulder.rot.x - 1.35 - stroke * 0.65;
      if (b.leftElbow && r.leftElbow) b.leftElbow.rotation.x = r.leftElbow.rot.x - 0.35;
      if (b.rightElbow && r.rightElbow) b.rightElbow.rotation.x = r.rightElbow.rot.x - 0.35;
      if (b.leftHip && r.leftHip) b.leftHip.rotation.x = r.leftHip.rot.x + kick;
      if (b.rightHip && r.rightHip) b.rightHip.rotation.x = r.rightHip.rot.x - kick;
      if (b.leftKnee && r.leftKnee) b.leftKnee.rotation.x = r.leftKnee.rot.x + Math.abs(kick) * 0.4;
      if (b.rightKnee && r.rightKnee) b.rightKnee.rotation.x = r.rightKnee.rot.x + Math.abs(kick) * 0.4;
    } else if (absSpd > 0.25 && this.grounded) {
      this.walkPhase += dt * (absSpd * (sprinting ? 2.45 : 2.15));
      const swing = Math.sin(this.walkPhase) * Math.min(sprinting ? 0.92 : 0.68, absSpd * 0.12);
      const bounce = Math.abs(Math.cos(this.walkPhase)) * (sprinting ? 0.065 : 0.036);
      const lean = Math.sign(this.speed) * (sprinting ? 0.16 : 0.05);
      if (b.hips && r.hips) b.hips.position.y = r.hips.pos.y + bounce;
      if (b.spine && r.spine) b.spine.rotation.x = r.spine.rot.x + lean;
      if (b.leftHip && r.leftHip) b.leftHip.rotation.x = r.leftHip.rot.x + swing;
      if (b.rightHip && r.rightHip) b.rightHip.rotation.x = r.rightHip.rot.x - swing;
      if (b.leftKnee && r.leftKnee) b.leftKnee.rotation.x = r.leftKnee.rot.x + Math.max(0, -Math.cos(this.walkPhase) * (sprinting ? 0.85 : 0.52));
      if (b.rightKnee && r.rightKnee) b.rightKnee.rotation.x = r.rightKnee.rot.x + Math.max(0, Math.cos(this.walkPhase) * (sprinting ? 0.85 : 0.52));
      if (b.leftShoulder && r.leftShoulder) b.leftShoulder.rotation.x = r.leftShoulder.rot.x - swing * 0.88;
      if (b.rightShoulder && r.rightShoulder) b.rightShoulder.rotation.x = r.rightShoulder.rot.x + swing * 0.88;
      if (b.leftElbow && r.leftElbow) b.leftElbow.rotation.x = r.leftElbow.rot.x - (sprinting ? 0.72 : 0.34) - Math.max(0, swing * 0.3);
      if (b.rightElbow && r.rightElbow) b.rightElbow.rotation.x = r.rightElbow.rot.x - (sprinting ? 0.72 : 0.34) - Math.max(0, -swing * 0.3);
    } else {
      this.idlePhase += dt * 2.0;
      if (b.hips && r.hips) b.hips.position.y = r.hips.pos.y + Math.sin(this.idlePhase) * 0.008;
      if (b.spine && r.spine) b.spine.rotation.x = r.spine.rot.x + Math.sin(this.idlePhase) * 0.015;
      ['leftHip', 'rightHip', 'leftKnee', 'rightKnee', 'leftShoulder', 'rightShoulder', 'leftElbow', 'rightElbow'].forEach((k) => {
        if (b[k] && r[k]) {
          b[k].rotation.x = r[k].rot.x + (b[k].rotation.x - r[k].rot.x) * damp;
        }
      });
    }
  }

  update(dt, input, carPhysics, collisionWorld = null) {
    if (!this.active) return;

    const turnIn = (input.left ? 1 : 0) - (input.right ? 1 : 0);
    const moveIn = (input.gas ? 1 : 0) - (input.brake ? 1 : 0);
    const sprinting = !!(input.handbrake || input.sprint);

    // Check water depth beneath current position BEFORE computing speed
    const preGroundY = sampleHeight(this.x, this.z, false);
    const wInfo = sampleWaterZone(this.x, this.z, preGroundY);
    this.waterZone = wInfo.zone;
    this.waterDepth = wInfo.depth;
    this.waterLevel = wInfo.waterLevel;
    this.waterBody = wInfo.body;

    // Chest-deep (>= 0.86m) switches player cleanly into floating SWIMMING mode!
    const inShallow = wInfo.inWater && wInfo.depth < 0.86;
    const inDeep = wInfo.inWater && wInfo.depth >= 0.86;
    this.swimming = inDeep;
    this.deepWarning = inDeep;

    this.yaw += turnIn * (this.swimming ? 2.15 : 2.8) * dt;
    const maxWalk = this.swimming
      ? (sprinting ? 4.6 : 3.2)
      : inShallow
        ? (sprinting ? 4.4 : 2.75) // Slowed down wading in waist-deep water!
        : (sprinting ? 9.2 : 4.8);
    const targetSpeed = moveIn * maxWalk;
    this.speed += (targetSpeed - this.speed) * Math.min(1, dt * (this.swimming ? 5.5 : 11));

    const fwdX = Math.sin(this.yaw);
    const fwdZ = Math.cos(this.yaw);
    let nx = this.x + fwdX * this.speed * dt;
    let nz = this.z + fwdZ * this.speed * dt;

    // Keep player from walking straight through their parked car
    const cdx = nx - carPhysics.x;
    const cdz = nz - carPhysics.z;
    const cdist = Math.hypot(cdx, cdz);
    const minCarRad = 1.65;
    if (cdist < minCarRad && cdist > 0.001) {
      nx = carPhysics.x + (cdx / cdist) * minCarRad;
      nz = carPhysics.z + (cdz / cdist) * minCarRad;
    }

    // Solid world collision for on-foot character (buildings, walls, GIDC, bridge railings, lowered phataks, trees)
    if (collisionWorld) {
      const pvx = fwdX * this.speed;
      const pvz = fwdZ * this.speed;
      const res = collisionWorld.resolveCircleEntity(nx, nz, 0.38, this.y, 1.75, pvx, pvz, 0.02);
      nx = res.x;
      nz = res.z;
      if (res.hit && res.maxImpact > 0.5) {
        this.speed = res.vx * fwdX + res.vz * fwdZ;
      }
    }

    const maxBound = WORLD_CONFIG.halfSize - 68;
    this.x = clamp(nx, -maxBound, maxBound);
    this.z = clamp(nz, -maxBound, maxBound);

    const groundY = collisionWorld
      ? collisionWorld.resolveDriveSurface(this.x, this.z, this.y, 1.75).height
      : sampleHeight(this.x, this.z);
    const absSpd = Math.abs(this.speed);

    if (this.swimming) {
      // Float realistically at chest/shoulder depth — NEVER walk underwater on the ocean floor!
      this.swimPhase += dt * (absSpd > 0.35 ? 4.8 : 2.2);
      const bob = Math.sin(this.swimPhase * 0.78) * 0.065;
      const surfaceFloatY = wInfo.waterLevel - 1.24 + bob;
      this.y += (Math.max(groundY, surfaceFloatY) - this.y) * Math.min(1, dt * 8.5);
      this.vy = 0;
      this.grounded = false;

      // Tilt body forward clearly when swimming strokes move the character
      const tiltTarget = absSpd > 0.35 ? 1.05 : 0.32;
      if (this.body) this.body.rotation.x += (tiltTarget - this.body.rotation.x) * Math.min(1, dt * 6);
      if (this.glbRoot) this.glbRoot.rotation.x += (tiltTarget * 0.85 - this.glbRoot.rotation.x) * Math.min(1, dt * 6);

      // Drain Oxygen / Stamina continuously while swimming in deep sea!
      const drainRate = (wInfo.depth > 1.35 ? 9.5 : 7.2) + (sprinting && absSpd > 0.5 ? 2.5 : 0);
      this.oxygen = Math.max(0, this.oxygen - drainRate * dt);
      if (this.oxygen <= 0) {
        this.drowning = true;
      }
    } else {
      // Restore upright posture cleanly on shallow/dry land
      if (this.body) this.body.rotation.x *= Math.exp(-10 * dt);
      if (this.glbRoot) this.glbRoot.rotation.x *= Math.exp(-10 * dt);

      if (input.jump && this.grounded) {
        this.vy = inShallow ? 4.0 : 5.4;
        this.grounded = false;
      }
      this.vy -= 14.5 * dt;
      this.y += this.vy * dt;
      if (this.y <= groundY) {
        this.y = groundY;
        this.vy = 0;
        this.grounded = true;
      }
      // Smoothly refill oxygen once back in shallow water or dry sand!
      this.oxygen = Math.min(100, this.oxygen + 32 * dt);
    }

    this.nearCar = Math.hypot(this.x - carPhysics.x, this.z - carPhysics.z) < 4.8;

    if (this.glbLoaded && this.mixer && this.actions?.idle) {
      // Smoothly cross-fade baked Idle / Walk / Run clips based on movement speed
      let nextState = 'idle';
      if (this.swimming) {
        nextState = absSpd >= 0.4 ? 'walk' : 'idle';
      } else if (absSpd >= 5.8 || (sprinting && absSpd >= 2.8)) {
        nextState = 'run';
      } else if (absSpd >= 0.25) {
        nextState = 'walk';
      }
      this.playAction(nextState, 0.2);

      // Match playback cadence to ground velocity (and reverse direction gently when stepping back)
      if (this.activeAction) {
        const dir = this.speed < -0.15 ? -1 : 1;
        if (nextState === 'walk') {
          this.activeAction.setEffectiveTimeScale(dir * clamp(absSpd / 4.2, 0.65, 1.5));
        } else if (nextState === 'run') {
          this.activeAction.setEffectiveTimeScale(dir * clamp(absSpd / 8.2, 0.85, 1.35));
        } else {
          this.activeAction.setEffectiveTimeScale(1);
        }
      }
      this.mixer.update(dt);
    } else if (this.glbLoaded && this.glbBones && Object.keys(this.glbBones).length > 0) {
      this.animateHumanoidBones(dt, absSpd, sprinting);
    } else if (this.swimming) {
      // Procedural freestyle arm strokes & flutter kicks!
      const stroke = Math.sin(this.swimPhase);
      const kick = Math.sin(this.swimPhase * 2.1) * (absSpd > 0.35 ? 0.48 : 0.18);
      this.torsoGroup.rotation.x = 0.08;
      this.armL.shoulder.rotation.x = -1.85 + stroke * 0.85;
      this.armR.shoulder.rotation.x = -1.85 - stroke * 0.85;
      this.armL.elbow.rotation.x = -0.3;
      this.armR.elbow.rotation.x = -0.3;
      this.legL.hip.rotation.x = kick;
      this.legR.hip.rotation.x = -kick;
      this.legL.knee.rotation.x = Math.abs(kick) * 0.35;
      this.legR.knee.rotation.x = Math.abs(kick) * 0.35;
    } else if (absSpd > 0.25 && this.grounded) {
      this.walkPhase += dt * (absSpd * 2.1);
      const swing = Math.sin(this.walkPhase) * Math.min(0.82, absSpd * 0.1);
      const sprintLean = sprinting ? 0.14 : 0.04;
      this.torsoGroup.rotation.x = Math.sign(this.speed) * sprintLean;
      this.legL.hip.rotation.x = swing;
      this.legR.hip.rotation.x = -swing;
      this.legL.knee.rotation.x = Math.max(0, -Math.cos(this.walkPhase) * 0.55);
      this.legR.knee.rotation.x = Math.max(0, Math.cos(this.walkPhase) * 0.55);
      this.armL.shoulder.rotation.x = -swing * 0.85;
      this.armR.shoulder.rotation.x = swing * 0.85;
      this.armL.elbow.rotation.x = -0.35 - Math.max(0, swing * 0.35);
      this.armR.elbow.rotation.x = -0.35 - Math.max(0, -swing * 0.35);
      this.body.position.y = Math.abs(Math.cos(this.walkPhase)) * 0.055;
    } else {
      // Natural calm idle breathing pose (fallback mesh)
      this.idlePhase += dt * 2.0;
      const damp = Math.exp(-10 * dt);
      this.torsoGroup.rotation.x *= damp;
      this.torsoGroup.position.y = 0.96 + Math.sin(this.idlePhase) * 0.012;
      this.legL.hip.rotation.x *= damp;
      this.legR.hip.rotation.x *= damp;
      this.legL.knee.rotation.x *= damp;
      this.legR.knee.rotation.x *= damp;
      this.armL.shoulder.rotation.x *= damp;
      this.armR.shoulder.rotation.x *= damp;
      this.armL.elbow.rotation.x = -0.14;
      this.armR.elbow.rotation.x = -0.14;
      this.body.position.y *= damp;
    }

    this.syncVisuals();
  }

  syncVisuals() {
    this.group.position.set(this.x, this.y, this.z);
    this.group.rotation.y = this.yaw;
  }
}

// Generates real binary GLB assets for Bharat/Vyara Drive 3D:
// 1. public/models/player.glb      — Sculpted articulated human with Idle, Walk & Run AnimationClips
// 2. public/models/sports_car.glb  — Sculpted curved Sterrato-inspired lifted rally supercar with 4 named wheels
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';

// Minimal polyfill so GLTFExporter can run cleanly in Node.js for binary GLB export
if (typeof globalThis.FileReader === 'undefined') {
  globalThis.FileReader = class FileReader {
    readAsArrayBuffer(blob) {
      blob.arrayBuffer().then((buf) => {
        this.result = buf;
        if (this.onloadend) this.onloadend({ target: this });
        if (this.onload) this.onload({ target: this });
      });
    }
    readAsDataURL(blob) {
      blob.arrayBuffer().then((buf) => {
        const b64 = Buffer.from(buf).toString('base64');
        this.result = `data:${blob.type || 'application/octet-stream'};base64,${b64}`;
        if (this.onloadend) this.onloadend({ target: this });
        if (this.onload) this.onload({ target: this });
      });
    }
  };
}

function exportGLB(root, animations, outPath) {
  return new Promise((resolve, reject) => {
    const exporter = new GLTFExporter();
    exporter.parse(
      root,
      (result) => {
        const buffer = Buffer.from(result);
        fs.writeFileSync(outPath, buffer);
        console.log(`Wrote ${outPath} (${(buffer.length / 1024).toFixed(1)} KB)`);
        resolve();
      },
      (err) => reject(err),
      { binary: true, animations }
    );
  });
}

function buildPlayerGLBData() {
  const root = new THREE.Group();
  root.name = 'PlayerRoot';

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xc2865e, roughness: 0.58, metalness: 0.04 });
  const jacketMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.48, metalness: 0.08 });
  const darkFabric = new THREE.MeshStandardMaterial({ color: 0x1e2228, roughness: 0.65, metalness: 0.06 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.72, metalness: 0.02 });
  const jeansMat = new THREE.MeshStandardMaterial({ color: 0x1d3a5f, roughness: 0.84, metalness: 0.02 });
  const beltMat = new THREE.MeshStandardMaterial({ color: 0x3b2a1e, roughness: 0.42, metalness: 0.15 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xd8dce2, roughness: 0.18, metalness: 0.92 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x22252b, roughness: 0.52, metalness: 0.08 });
  const soleMat = new THREE.MeshStandardMaterial({ color: 0xf5f5f4, roughness: 0.68, metalness: 0.0 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x141416, roughness: 0.82, metalness: 0.05 });
  const shadesMat = new THREE.MeshStandardMaterial({ color: 0x09090b, roughness: 0.06, metalness: 0.92 });
  const packMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.78, metalness: 0.05 });

  // Rig hierarchy (feet rest cleanly at y = 0!)
  const pelvis = new THREE.Group();
  pelvis.name = 'Pelvis';
  pelvis.position.set(0, 0.92, 0);
  root.add(pelvis);

  const pelvisMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.145, 0.14, 6, 12), jeansMat);
  pelvisMesh.rotation.z = Math.PI / 2;
  pelvisMesh.scale.set(0.82, 1.0, 0.78);
  pelvis.add(pelvisMesh);

  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.162, 0.052, 14), beltMat);
  belt.scale.set(1.18, 1, 0.82);
  belt.position.y = 0.06;
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.056, 0.02), chromeMat);
  buckle.position.set(0, 0.06, 0.138);
  pelvis.add(belt, buckle);

  // Sculpted 2-segment legs (Thigh -> Knee -> Calf -> Sneaker) with seamless rounded joints
  const makeLeg = (name, xOff) => {
    const hip = new THREE.Group();
    hip.name = name + 'Hip';
    hip.position.set(xOff, -0.01, 0);

    const hipCap = new THREE.Mesh(new THREE.SphereGeometry(0.088, 12, 10), jeansMat);
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.086, 0.30, 6, 12), jeansMat);
    thigh.position.y = -0.21;
    hip.add(hipCap, thigh);

    const knee = new THREE.Group();
    knee.name = name + 'Knee';
    knee.position.set(0, -0.43, 0);
    hip.add(knee);

    const kneeCap = new THREE.Mesh(new THREE.SphereGeometry(0.074, 10, 10), jeansMat);
    const calf = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.31, 6, 12), jeansMat);
    calf.position.y = -0.20;
    knee.add(kneeCap, calf);

    // Sculpted sneaker (rounded toe + white sole + ankle collar)
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.12, 6, 10), shoeMat);
    upper.rotation.x = Math.PI / 2;
    upper.scale.set(1.05, 1.0, 0.72);
    upper.position.set(0, -0.415, 0.055);
    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.144, 0.036, 0.275), soleMat);
    sole.position.set(0, -0.452, 0.055);
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.074, 0.055, 10), jeansMat);
    collar.position.set(0, -0.365, 0.0);
    knee.add(upper, sole, collar);

    pelvis.add(hip);
    return { hip, knee };
  };
  makeLeg('Left', 0.105);
  makeLeg('Right', -0.105);

  // Sculpted Torso (Spine)
  const spine = new THREE.Group();
  spine.name = 'Spine';
  spine.position.set(0, 0.08, 0);
  pelvis.add(spine);

  const chestTee = new THREE.Mesh(new THREE.CapsuleGeometry(0.165, 0.28, 6, 14), shirtMat);
  chestTee.scale.set(1.16, 1.0, 0.72);
  chestTee.position.y = 0.24;
  spine.add(chestTee);

  // Open tailored rally jacket panels left/right + shoulders + collar
  [-0.125, 0.125].forEach((jx) => {
    const panel = new THREE.Mesh(new THREE.CapsuleGeometry(0.102, 0.30, 6, 12), jacketMat);
    panel.scale.set(0.98, 1.0, 1.04);
    panel.position.set(jx, 0.25, 0.005);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.44, 0.025), darkFabric);
    stripe.position.set(jx + Math.sign(jx) * 0.04, 0.24, 0.114);
    spine.add(panel, stripe);
  });
  const backJacket = new THREE.Mesh(new THREE.CapsuleGeometry(0.178, 0.27, 6, 14), jacketMat);
  backJacket.scale.set(1.18, 1.0, 0.58);
  backJacket.position.set(0, 0.25, -0.045);
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.106, 0.03, 8, 14), darkFabric);
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, 0.505, 0);
  spine.add(backJacket, collar);

  // Backpack with shoulder straps & front zip pocket
  const pack = new THREE.Mesh(new THREE.CapsuleGeometry(0.128, 0.19, 6, 12), packMat);
  pack.scale.set(1.12, 1.0, 0.52);
  pack.position.set(0, 0.28, -0.175);
  const pocket = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.12, 6, 10), darkFabric);
  pocket.rotation.z = Math.PI / 2;
  pocket.scale.set(1.0, 1.0, 0.48);
  pocket.position.set(0, 0.20, -0.24);
  spine.add(pack, pocket);
  [-0.105, 0.105].forEach((sx) => {
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.40, 0.04), darkFabric);
    strap.position.set(sx, 0.30, -0.105);
    spine.add(strap);
  });

  // Articulated 2-segment Arms with continuous tailored rally jacket sleeves
  const makeArm = (name, xOff, hasWatch) => {
    const shoulder = new THREE.Group();
    shoulder.name = name + 'Shoulder';
    shoulder.position.set(xOff, 0.43, 0);

    const delt = new THREE.Mesh(new THREE.SphereGeometry(0.088, 12, 10), jacketMat);
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.066, 0.20, 6, 10), jacketMat);
    upper.position.y = -0.145;
    shoulder.add(delt, upper);

    const elbow = new THREE.Group();
    elbow.name = name + 'Elbow';
    elbow.position.set(0, -0.28, 0);
    shoulder.add(elbow);

    const elbowCap = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), jacketMat);
    const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.056, 0.18, 6, 10), jacketMat);
    forearm.position.y = -0.12;
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.053, 0.052, 0.045, 10), darkFabric);
    cuff.position.y = -0.215;
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 8), skinMat);
    hand.scale.set(0.85, 1.15, 0.72);
    hand.position.y = -0.27;
    elbow.add(elbowCap, forearm, cuff, hand);

    if (hasWatch) {
      const watch = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.025, 10), chromeMat);
      watch.position.y = -0.23;
      elbow.add(watch);
    }

    spine.add(shoulder);
    return { shoulder, elbow };
  };
  makeArm('Left', 0.215, true);
  makeArm('Right', -0.215, false);

  // Head + Neck + Ears + Sculpted Hair + Aviator Sunglasses
  const headGrp = new THREE.Group();
  headGrp.name = 'Head';
  headGrp.position.set(0, 0.52, 0);
  spine.add(headGrp);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.068, 0.11, 10), skinMat);
  neck.position.y = 0.05;
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.132, 16, 14), skinMat);
  skull.scale.set(0.88, 1.06, 0.96);
  skull.position.set(0, 0.20, 0.01);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 8), skinMat);
  nose.scale.set(0.9, 1.1, 1.25);
  nose.position.set(0, 0.19, 0.135);
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.136, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.58), hairMat);
  hair.scale.set(0.92, 1.04, 1.02);
  hair.position.set(0, 0.22, -0.012);
  const quiff = new THREE.Mesh(new THREE.CapsuleGeometry(0.048, 0.09, 6, 10), hairMat);
  quiff.rotation.z = Math.PI / 2;
  quiff.position.set(0, 0.31, 0.055);
  headGrp.add(neck, skull, nose, hair, quiff);

  [-0.118, 0.118].forEach((ex) => {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 8), skinMat);
    ear.position.set(ex, 0.195, 0.0);
    headGrp.add(ear);
  });
  [-0.046, 0.046].forEach((gx) => {
    const lens = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.044, 0.02), shadesMat);
    lens.position.set(gx, 0.21, 0.125);
    headGrp.add(lens);
  });
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.012, 0.016), chromeMat);
  bridge.position.set(0, 0.218, 0.128);
  headGrp.add(bridge);

  // === KEYFRAMED ANIMATION CLIPS (Idle, Walk, Run) ===
  const eulerTrack = (nodeName, times, eulerAngles) => {
    const values = [];
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    for (let i = 0; i < times.length; i++) {
      e.set(eulerAngles[i][0], eulerAngles[i][1], eulerAngles[i][2], 'XYZ');
      q.setFromEuler(e);
      values.push(q.x, q.y, q.z, q.w);
    }
    return new THREE.QuaternionKeyframeTrack(`${nodeName}.quaternion`, times, values);
  };

  // 1. IDLE (subtle calm breathing & weight shift)
  const idleTimes = [0, 1.0, 2.0];
  const idleClip = new THREE.AnimationClip('Idle', 2.0, [
    new THREE.VectorKeyframeTrack('Pelvis.position', idleTimes, [0, 0.92, 0, 0, 0.912, 0, 0, 0.92, 0]),
    eulerTrack('Spine', idleTimes, [[0, 0, 0], [0.025, 0, 0], [0, 0, 0]]),
    eulerTrack('Head', idleTimes, [[0, 0, 0], [-0.02, 0.04, 0], [0, 0, 0]]),
    eulerTrack('LeftShoulder', idleTimes, [[0.04, 0, 0.08], [0.07, 0, 0.10], [0.04, 0, 0.08]]),
    eulerTrack('RightShoulder', idleTimes, [[0.04, 0, -0.08], [0.07, 0, -0.10], [0.04, 0, -0.08]]),
    eulerTrack('LeftElbow', idleTimes, [[-0.18, 0, 0], [-0.22, 0, 0], [-0.18, 0, 0]]),
    eulerTrack('RightElbow', idleTimes, [[-0.18, 0, 0], [-0.22, 0, 0], [-0.18, 0, 0]]),
  ]);

  // 2. WALK (smooth natural gait with knee bend & arm swing)
  const wt = [0, 0.22, 0.44, 0.66, 0.88];
  const walkClip = new THREE.AnimationClip('Walk', 0.88, [
    new THREE.VectorKeyframeTrack('Pelvis.position', wt, [
      0, 0.91, 0, 0, 0.945, 0, 0, 0.91, 0, 0, 0.945, 0, 0, 0.91, 0,
    ]),
    eulerTrack('Spine', wt, [[0.05, 0.05, 0], [0.04, 0, 0], [0.05, -0.05, 0], [0.04, 0, 0], [0.05, 0.05, 0]]),
    eulerTrack('LeftHip', wt, [[-0.48, 0, 0], [0.0, 0, 0], [0.46, 0, 0], [0.05, 0, 0], [-0.48, 0, 0]]),
    eulerTrack('RightHip', wt, [[0.46, 0, 0], [0.05, 0, 0], [-0.48, 0, 0], [0.0, 0, 0], [0.46, 0, 0]]),
    eulerTrack('LeftKnee', wt, [[0.14, 0, 0], [0.1, 0, 0], [0.32, 0, 0], [0.68, 0, 0], [0.14, 0, 0]]),
    eulerTrack('RightKnee', wt, [[0.32, 0, 0], [0.68, 0, 0], [0.14, 0, 0], [0.1, 0, 0], [0.32, 0, 0]]),
    eulerTrack('LeftShoulder', wt, [[0.40, 0, 0.06], [0, 0, 0.06], [-0.40, 0, 0.06], [0, 0, 0.06], [0.40, 0, 0.06]]),
    eulerTrack('RightShoulder', wt, [[-0.40, 0, -0.06], [0, 0, -0.06], [0.40, 0, -0.06], [0, 0, -0.06], [-0.40, 0, -0.06]]),
    eulerTrack('LeftElbow', wt, [[-0.28, 0, 0], [-0.36, 0, 0], [-0.55, 0, 0], [-0.36, 0, 0], [-0.28, 0, 0]]),
    eulerTrack('RightElbow', wt, [[-0.55, 0, 0], [-0.36, 0, 0], [-0.28, 0, 0], [-0.36, 0, 0], [-0.55, 0, 0]]),
  ]);

  // 3. RUN (athletic forward lean, higher knee drive & pumping elbows!)
  const rt = [0, 0.14, 0.28, 0.42, 0.56];
  const runClip = new THREE.AnimationClip('Run', 0.56, [
    new THREE.VectorKeyframeTrack('Pelvis.position', rt, [
      0, 0.89, 0, 0, 0.96, 0, 0, 0.89, 0, 0, 0.96, 0, 0, 0.89, 0,
    ]),
    eulerTrack('Spine', rt, [[0.18, 0.08, 0], [0.16, 0, 0], [0.18, -0.08, 0], [0.16, 0, 0], [0.18, 0.08, 0]]),
    eulerTrack('Head', rt, [[-0.14, 0, 0], [-0.14, 0, 0], [-0.14, 0, 0], [-0.14, 0, 0], [-0.14, 0, 0]]),
    eulerTrack('LeftHip', rt, [[-0.86, 0, 0], [0.05, 0, 0], [0.78, 0, 0], [-0.15, 0, 0], [-0.86, 0, 0]]),
    eulerTrack('RightHip', rt, [[0.78, 0, 0], [-0.15, 0, 0], [-0.86, 0, 0], [0.05, 0, 0], [0.78, 0, 0]]),
    eulerTrack('LeftKnee', rt, [[0.32, 0, 0], [0.22, 0, 0], [0.72, 0, 0], [1.18, 0, 0], [0.32, 0, 0]]),
    eulerTrack('RightKnee', rt, [[0.72, 0, 0], [1.18, 0, 0], [0.32, 0, 0], [0.22, 0, 0], [0.72, 0, 0]]),
    eulerTrack('LeftShoulder', rt, [[0.78, 0, 0.08], [0, 0, 0.08], [-0.78, 0, 0.08], [0, 0, 0.08], [0.78, 0, 0.08]]),
    eulerTrack('RightShoulder', rt, [[-0.78, 0, -0.08], [0, 0, -0.08], [0.78, 0, -0.08], [0, 0, -0.08], [-0.78, 0, -0.08]]),
    eulerTrack('LeftElbow', rt, [[-1.05, 0, 0], [-1.18, 0, 0], [-1.32, 0, 0], [-1.18, 0, 0], [-1.05, 0, 0]]),
    eulerTrack('RightElbow', rt, [[-1.32, 0, 0], [-1.18, 0, 0], [-1.05, 0, 0], [-1.18, 0, 0], [-1.32, 0, 0]]),
  ]);

  return { root, animations: [idleClip, walkClip, runClip] };
}

function buildSportsCarGLBData() {
  const root = new THREE.Group();
  root.name = 'SportsCarRoot';

  const bodyPaint = new THREE.MeshStandardMaterial({
    color: 0xe85d1a, // Glossy Arancio saffron-orange rally supercar!
    roughness: 0.16,
    metalness: 0.72,
  });
  const carbonMat = new THREE.MeshStandardMaterial({
    color: 0x1b1e24,
    roughness: 0.42,
    metalness: 0.32,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x0e1c2b,
    roughness: 0.05,
    metalness: 0.85,
    transparent: true,
    opacity: 0.68,
  });
  const bronzeMat = new THREE.MeshStandardMaterial({
    color: 0xc2934b,
    roughness: 0.22,
    metalness: 0.86,
  });
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x1c1f24,
    roughness: 0.88,
    metalness: 0.04,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.12,
    metalness: 0.96,
  });
  const headlightMat = new THREE.MeshStandardMaterial({
    name: 'HeadlightMat',
    color: 0xfefce8,
    emissive: 0xfff3c4,
    emissiveIntensity: 1.0,
    roughness: 0.08,
  });
  const brakeLightMat = new THREE.MeshStandardMaterial({
    name: 'BrakeLightMat',
    color: 0x991b1b,
    emissive: 0xef4444,
    emissiveIntensity: 0.55,
    roughness: 0.14,
  });

  // === SCULPTED SUPERCAR WEDGE PROFILE (ExtrudeGeometry along X for authentic Huracán Sterrato lines!) ===
  const shape = new THREE.Shape();
  // 2D shape in (Z, Y) plane -> rotated so Z is car length (+Z front, -Z rear)
  shape.moveTo(-2.16, 0.36);       // rear bumper bottom
  shape.lineTo(-2.22, 0.72);       // rear deck vertical
  shape.lineTo(-1.82, 0.92);       // rear haunch / engine deck
  shape.lineTo(-0.62, 1.02);       // cabin rear slope base
  shape.lineTo(-0.28, 1.32);       // roofline rear
  shape.lineTo(0.46, 1.30);        // roofline front
  shape.lineTo(1.22, 0.84);        // sleek raked windshield
  shape.lineTo(2.14, 0.58);        // sloped supercar hood
  shape.lineTo(2.24, 0.42);        // sharp front nose tip
  shape.lineTo(2.08, 0.32);        // front splitter bevel
  shape.lineTo(-2.16, 0.36);       // underbody floor (high lifted clearance!)

  const bodyGeo = new THREE.ExtrudeGeometry(shape, {
    depth: 1.66,
    bevelEnabled: true,
    bevelThickness: 0.11,
    bevelSize: 0.055,
    bevelSegments: 3,
    curveSegments: 8,
  });
  bodyGeo.translate(0, 0, -0.83);
  bodyGeo.rotateY(-Math.PI / 2); // Map shape +X (nose +2.24) to +Z (forward)!

  const bodyMesh = new THREE.Mesh(bodyGeo, bodyPaint);
  bodyMesh.name = 'CarBody';
  root.add(bodyMesh);

  // Underbody skid plate & front/rear rally diffusers
  const skid = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.12, 3.85), carbonMat);
  skid.position.set(0, 0.31, 0.0);
  const frontSkid = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.14, 0.44), carbonMat);
  frontSkid.position.set(0, 0.36, 2.08);
  frontSkid.rotation.x = -0.35;
  const diffuser = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.24, 0.36), carbonMat);
  diffuser.position.set(0, 0.42, -2.14);
  root.add(skid, frontSkid, diffuser);

  // Rear vertical diffuser strakes
  [-0.64, -0.22, 0.22, 0.64].forEach((fx) => {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.22, 0.28), carbonMat);
    fin.position.set(fx, 0.41, -2.26);
    root.add(fin);
  });

  // Wide flared rally fender arches
  const wheelX = 0.89;
  const frontZ = 1.33;
  const rearZ = -1.33;
  const wheelY = 0.42;
  [[-wheelX, frontZ], [wheelX, frontZ], [-wheelX, rearZ], [wheelX, rearZ]].forEach(([fx, fz]) => {
    const flare = new THREE.Mesh(
      new THREE.TorusGeometry(0.47, 0.072, 8, 18, Math.PI).rotateY(Math.PI / 2),
      carbonMat
    );
    flare.position.set(Math.sign(fx) * 0.96, wheelY + 0.03, fz);
    root.add(flare);
  });

  // Tinted panoramic windshield + rear glass + side windows (aligned to profile slopes!)
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.84, 0.05), glassMat);
  windshield.position.set(0, 1.11, 0.84);
  windshield.rotation.x = -1.03;
  const rearSlopeGlass = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.42, 0.04), glassMat);
  rearSlopeGlass.position.set(0, 1.22, -0.45);
  rearSlopeGlass.rotation.x = 0.85;
  const sideWinL = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.30, 1.12), glassMat);
  sideWinL.position.set(0.91, 1.11, 0.08);
  const sideWinR = sideWinL.clone();
  sideWinR.position.x = -0.91;
  root.add(windshield, rearSlopeGlass, sideWinL, sideWinR);

  // Iconic Sterrato ROOF AIR SCOOP, carbon rails & flush louvered rear engine deck
  const scoop = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 0.68), carbonMat);
  scoop.position.set(0, 1.43, -0.14);
  const scoopIntake = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.10, 0.05), new THREE.MeshBasicMaterial({ color: 0x09090b }));
  scoopIntake.position.set(0, 1.43, 0.19);
  root.add(scoop, scoopIntake);
  [-0.56, 0.56].forEach((rx) => {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.075, 1.02), carbonMat);
    rail.position.set(rx, 1.39, 0.04);
    root.add(rail);
  });

  // Flush louvered V10 engine bay cover sloped cleanly along rear haunch (+0.083 rad slopes down toward -Z!)
  const engineDeck = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.06, 1.12), carbonMat);
  engineDeck.position.set(0, 1.015, -1.24);
  engineDeck.rotation.x = 0.083;
  root.add(engineDeck);
  for (let s = 0; s < 5; s++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.025, 0.065), chromeMat);
    slat.position.set(0, 1.06 - s * 0.018, -0.86 - s * 0.19);
    slat.rotation.x = 0.083;
    root.add(slat);
  }

  // Aggressive carbon rear ducktail lip spoiler
  const ducktail = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.075, 0.24), carbonMat);
  ducktail.position.set(0, 0.99, -1.94);
  ducktail.rotation.x = -0.34;
  root.add(ducktail);

  // Dual hollow chrome exhaust tips with dark inner bore
  [-0.44, 0.44].forEach((ex) => {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.086, 0.086, 0.34, 14).rotateX(Math.PI / 2), chromeMat);
    pipe.position.set(ex, 0.48, -2.22);
    const inner = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.36, 10).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x050505 }));
    inner.position.set(ex, 0.48, -2.23);
    root.add(pipe, inner);
  });

  // Twin front LED Rally Light Pods + sleek headlights + rear brake light bar
  [-0.36, 0.36].forEach((lx) => {
    const pod = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.14), carbonMat);
    pod.position.set(lx, 0.56, 2.24);
    const lens = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.09, 0.04), headlightMat);
    lens.name = `headlight_pod_${lx > 0 ? 'l' : 'r'}`;
    lens.position.set(lx, 0.56, 2.31);
    root.add(pod, lens);
  });
  [-0.66, 0.66].forEach((lx) => {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.09, 0.16), headlightMat);
    hl.name = `headlight_${lx > 0 ? 'l' : 'r'}`;
    hl.position.set(lx, 0.60, 2.10);
    root.add(hl);
  });
  const tailPanel = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.22, 0.08), carbonMat);
  tailPanel.position.set(0, 0.74, -2.24);
  const tailBar = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.085, 0.09), brakeLightMat);
  tailBar.name = 'brakelight_bar';
  tailBar.position.set(0, 0.76, -2.26);
  const chmsl = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.035, 0.05), brakeLightMat);
  chmsl.name = 'brakelight_chmsl';
  chmsl.position.set(0, 1.37, -0.34);
  root.add(tailPanel, tailBar, chmsl);

  // Side mirrors
  [-1.02, 1.02].forEach((mx) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.10, 0.14), carbonMat);
    m.position.set(mx, 0.96, 0.60);
    root.add(m);
  });

  // === 4 INDEPENDENT NAMED WHEELS (wheel_fl, wheel_fr, wheel_rl, wheel_rr) ===
  const makeWheel = (name, x, z) => {
    const wg = new THREE.Group();
    wg.name = name;
    wg.position.set(x, wheelY, z);

    const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.34, 22).rotateZ(Math.PI / 2), tireMat);
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.35, 16).rotateZ(Math.PI / 2), bronzeMat);
    const bead = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.022, 6, 18).rotateY(Math.PI / 2), carbonMat);
    bead.position.x = Math.sign(x) * 0.165;
    wg.add(tire, rim, bead);

    for (let s = 0; s < 6; s++) {
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.365, 0.42, 0.048), bronzeMat);
      spoke.rotation.x = (s / 6) * Math.PI;
      wg.add(spoke);
    }
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.38, 10).rotateZ(Math.PI / 2), carbonMat);
    wg.add(hub);

    root.add(wg);
  };

  makeWheel('wheel_fl', wheelX, frontZ);
  makeWheel('wheel_fr', -wheelX, frontZ);
  makeWheel('wheel_rl', wheelX, rearZ);
  makeWheel('wheel_rr', -wheelX, rearZ);

  return { root, animations: [] };
}

async function main() {
  const outDir = path.resolve(process.cwd(), 'public/models');
  fs.mkdirSync(outDir, { recursive: true });

  const player = buildPlayerGLBData();
  await exportGLB(player.root, player.animations, path.join(outDir, 'player.glb'));

  const car = buildSportsCarGLBData();
  await exportGLB(car.root, car.animations, path.join(outDir, 'sports_car.glb'));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

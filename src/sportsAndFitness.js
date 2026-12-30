// SportsAndFitnessManager — Live Cricket Matches, Tennis Rallies, Joggers/Runners
// & Working Sports Staff across BOTH Vyara City (Cricket Ground, Flower Garden Annex,
// Sea Beach Coast, Outer Ring) and Jungle Hill Sanctuary (Base Meadow & Summit Rim)!
// Uses the ALREADY-cached offline model.glb (zero new downloads) + pure Three.js props
// + strict mobile distance culling (visible < 130m, animate < 85m).
import * as THREE from 'three';
import { sampleHeight } from './terrain.js';
import { createShopSignTexture } from './textures.js';
import { LOCAL_MODEL_URLS, loadCachedNpcTemplate, cloneHumanNpcInstance } from './modelLoader.js';
import { createSpeechBubbleSprite, formatNpcRoleLabel } from './npcActivities.js';

const _axX = new THREE.Vector3(1, 0, 0);
const _axZ = new THREE.Vector3(0, 0, 1);
const _qA = new THREE.Quaternion();
const _qB = new THREE.Quaternion();

function setBoneQ(npc, key, qDelta) {
  const bone = npc.bones?.[key];
  const rest = npc.boneRest?.[key];
  if (!bone || !rest?.quat) return;
  bone.quaternion.copy(rest.quat).multiply(qDelta);
}

// Verified model.glb arm/elbow sign convention:
// Rx(+down) drops T-pose down; Rz(+fwd) swings LeftArm forward; Rz(-fwd) swings RightArm forward.
function setArm(npc, side, downRad, fwdRad, elbowRad = 0) {
  const isLeft = side === 'left';
  const s = isLeft ? 1 : -1;
  _qA.setFromAxisAngle(_axX, downRad);
  _qB.setFromAxisAngle(_axZ, s * fwdRad);
  _qA.multiply(_qB);
  setBoneQ(npc, isLeft ? 'leftShoulder' : 'rightShoulder', _qA);
  _qA.setFromAxisAngle(_axZ, s * elbowRad);
  setBoneQ(npc, isLeft ? 'leftElbow' : 'rightElbow', _qA);
}

function poseRunner(npc, phase, speedMul = 1.0) {
  try {
    const sw = Math.sin(phase) * (0.72 * speedMul);
    const lK = Math.max(0, -Math.cos(phase + 0.3)) * 0.92;
    const rK = Math.max(0, Math.cos(phase + 0.3)) * 0.92;
    _qA.setFromAxisAngle(_axX, sw); setBoneQ(npc, 'leftHip', _qA);
    _qA.setFromAxisAngle(_axX, -sw); setBoneQ(npc, 'rightHip', _qA);
    _qA.setFromAxisAngle(_axX, -lK); setBoneQ(npc, 'leftKnee', _qA);
    _qA.setFromAxisAngle(_axX, -rK); setBoneQ(npc, 'rightKnee', _qA);
    setArm(npc, 'left', 1.28, -sw * 0.95, 1.05);
    setArm(npc, 'right', 1.28, sw * 0.95, 1.05);
    _qA.setFromAxisAngle(_axX, 0.16); setBoneQ(npc, 'spine', _qA);
    if (npc.root) npc.root.position.y = Math.abs(Math.sin(phase)) * 0.08;
  } catch {}
}

function poseCrouchKeeper(npc, t) {
  try {
    _qA.setFromAxisAngle(_axX, 0.58); setBoneQ(npc, 'leftHip', _qA); setBoneQ(npc, 'rightHip', _qA);
    _qA.setFromAxisAngle(_axX, -0.95); setBoneQ(npc, 'leftKnee', _qA); setBoneQ(npc, 'rightKnee', _qA);
    _qA.setFromAxisAngle(_axX, 0.35); setBoneQ(npc, 'spine', _qA);
    const bob = Math.sin(t * 2.6) * 0.05;
    setArm(npc, 'left', 1.05, 0.52 + bob, 0.85);
    setArm(npc, 'right', 1.05, 0.52 + bob, 0.85);
    if (npc.root) npc.root.position.y = -0.22;
  } catch {}
}

function poseBatsman(npc, swingAmt) {
  try {
    _qA.setFromAxisAngle(_axX, 0.18); setBoneQ(npc, 'leftHip', _qA);
    _qA.setFromAxisAngle(_axX, -0.10); setBoneQ(npc, 'rightHip', _qA);
    _qA.setFromAxisAngle(_axX, -0.22); setBoneQ(npc, 'leftKnee', _qA);
    _qA.setFromAxisAngle(_axX, -0.22); setBoneQ(npc, 'rightKnee', _qA);
    _qA.setFromAxisAngle(_axX, 0.14); setBoneQ(npc, 'spine', _qA);
    setArm(npc, 'right', 1.18, 0.35 + swingAmt * 1.15, 0.55 + (1 - swingAmt) * 0.35);
    setArm(npc, 'left', 1.24, 0.42 + swingAmt * 0.85, 0.65);
    if (npc.batPivot) npc.batPivot.rotation.x = -0.35 + swingAmt * 1.65;
  } catch {}
}

function poseBowler(npc, phase, bowling) {
  try {
    if (bowling) {
      // Real windmill bowling action!
      const sw = Math.sin(phase) * 0.68;
      _qA.setFromAxisAngle(_axX, sw); setBoneQ(npc, 'leftHip', _qA);
      _qA.setFromAxisAngle(_axX, -sw); setBoneQ(npc, 'rightHip', _qA);
      _qA.setFromAxisAngle(_axX, -Math.max(0, -sw) * 0.7); setBoneQ(npc, 'leftKnee', _qA);
      _qA.setFromAxisAngle(_axX, -Math.max(0, sw) * 0.7); setBoneQ(npc, 'rightKnee', _qA);
      setArm(npc, 'right', 1.2, phase * 1.1, 0.15);
      setArm(npc, 'left', 1.25, 0.45 - Math.sin(phase) * 0.4, 0.55);
    } else {
      poseRunner(npc, phase, 0.85);
    }
  } catch {}
}

function poseTennisPlayer(npc, t, swingAmt, readyDir = 1) {
  try {
    const bounce = Math.sin(t * 5.2 + npc.phase) * 0.05;
    _qA.setFromAxisAngle(_axX, 0.22); setBoneQ(npc, 'leftHip', _qA); setBoneQ(npc, 'rightHip', _qA);
    _qA.setFromAxisAngle(_axX, -0.36); setBoneQ(npc, 'leftKnee', _qA); setBoneQ(npc, 'rightKnee', _qA);
    _qA.setFromAxisAngle(_axX, 0.15); setBoneQ(npc, 'spine', _qA);
    setArm(npc, 'right', 1.1 + bounce, 0.45 + swingAmt * 1.15 * readyDir, 0.45);
    setArm(npc, 'left', 1.26, 0.28 + Math.abs(swingAmt) * 0.25, 0.65);
    if (npc.racketPivot) {
      npc.racketPivot.rotation.x = -0.3 + swingAmt * 1.25;
      npc.racketPivot.rotation.z = swingAmt * 0.4 * readyDir;
    }
  } catch {}
}

function poseUmpireOrCheer(npc, t, raiseSignal = false) {
  try {
    _qA.setFromAxisAngle(_axX, 0); setBoneQ(npc, 'leftHip', _qA); setBoneQ(npc, 'rightHip', _qA);
    _qA.setFromAxisAngle(_axX, 0); setBoneQ(npc, 'leftKnee', _qA); setBoneQ(npc, 'rightKnee', _qA);
    if (raiseSignal) {
      setArm(npc, 'left', 0.22, 0.22, 0.1);
      setArm(npc, 'right', 0.22, 0.22, 0.1);
    } else {
      const wave = Math.sin(t * 3.4 + npc.phase) * 0.25;
      setArm(npc, 'left', 1.38, 0.1 + wave * 0.4, 0.25);
      setArm(npc, 'right', 1.38, 0.1 - wave * 0.4, 0.25);
    }
  } catch {}
}

function buildCricketBatMesh(scaleMul = 1.0) {
  const pivot = new THREE.Group();
  pivot.position.set(-0.28 * scaleMul, 0.96 * scaleMul, 0.26 * scaleMul);
  const handle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.025, 0.028, 0.34, 6),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 })
  );
  handle.position.set(0, -0.08, 0.12);
  handle.rotation.x = Math.PI * 0.5;
  const blade = new THREE.Mesh(
    new THREE.BoxGeometry(0.11, 0.56, 0.036),
    new THREE.MeshStandardMaterial({ color: 0xe6be8a, roughness: 0.72 })
  );
  blade.position.set(0, -0.34, 0.24);
  blade.rotation.x = 0.25;
  pivot.add(handle, blade);
  return pivot;
}

function buildTennisRacketMesh(scaleMul = 1.0) {
  const pivot = new THREE.Group();
  pivot.position.set(-0.28 * scaleMul, 1.02 * scaleMul, 0.24 * scaleMul);
  const grip = new THREE.Mesh(
    new THREE.CylinderGeometry(0.018, 0.022, 0.28, 6),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.7 })
  );
  grip.rotation.x = Math.PI * 0.5;
  grip.position.z = 0.14;
  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(0.145, 0.016, 6, 14),
    new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.45, metalness: 0.3 })
  );
  rim.scale.set(0.85, 1.15, 1.0);
  rim.position.z = 0.44;
  const strings = new THREE.Mesh(
    new THREE.CircleGeometry(0.125, 12),
    new THREE.MeshBasicMaterial({ color: 0xf1f5f9, transparent: true, opacity: 0.45, side: THREE.DoubleSide })
  );
  strings.scale.set(0.85, 1.15, 1.0);
  strings.position.z = 0.44;
  pivot.add(grip, rim, strings);
  return pivot;
}

function buildStumpsSet(x, y, z, mat) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  [-0.14, 0, 0.14].forEach((ox) => {
    const st = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.78, 6), mat);
    st.position.set(ox, 0.39, 0);
    g.add(st);
  });
  const bail = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.03, 0.03), mat);
  bail.position.set(0, 0.79, 0);
  g.add(bail);
  return g;
}

function createStripedFieldTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#2b8a3e' : '#37a146';
    ctx.fillRect(0, i * 32, 256, 32);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createTennisCourtTexture(surfaceHex = '#0284c7', apronHex = '#15803d') {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 256;
  const ctx = c.getContext('2d');
  // Outer run-off apron
  ctx.fillStyle = apronHex;
  ctx.fillRect(0, 0, 512, 256);
  // Inner playing court
  ctx.fillStyle = surfaceHex;
  ctx.fillRect(46, 30, 420, 196);
  // Crisp white regulation court lines
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 5;
  ctx.strokeRect(46, 30, 420, 196);
  // Singles sidelines
  ctx.beginPath();
  ctx.moveTo(46, 56); ctx.lineTo(466, 56);
  ctx.moveTo(46, 200); ctx.lineTo(466, 200);
  // Service lines
  ctx.moveTo(150, 56); ctx.lineTo(150, 200);
  ctx.moveTo(362, 56); ctx.lineTo(362, 200);
  // Center service line
  ctx.moveTo(150, 128); ctx.lineTo(362, 128);
  // Center baseline ticks
  ctx.moveTo(46, 128); ctx.lineTo(62, 128);
  ctx.moveTo(450, 128); ctx.lineTo(466, 128);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class SportsAndFitnessManager {
  constructor(parentScene, options = {}) {
    this.scene = parentScene;
    this.mode = options.mode || 'vyara'; // 'vyara' | 'jungle'
    this.getHeight = options.getHeight || ((x, z) => sampleHeight(x, z, false));
    this.colliders = options.colliders || null;
    this.summitY = options.summitY ?? 84;

    this.root = new THREE.Group();
    this.root.name = `SportsAndFitness_${this.mode}`;
    this.scene.add(this.root);

    this.allNpcs = [];
    this.cricketMatches = [];
    this.tennisMatches = [];
    this.runners = [];
    this.spectators = [];
    this.ready = false;
    this.visDist = 115;
    this.animDist = 75;
    this._frame = 0;

    this._buildVenues();
    this._initHumans();
  }

  _buildCricketVenue(cx, cz, radius, isBeach = false, title = '') {
    let cy = this.getHeight(cx, cz);
    if (!isBeach) {
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        cy = Math.max(cy, this.getHeight(cx + Math.cos(a) * radius * 0.72, cz + Math.sin(a) * radius * 0.72));
      }
      cy += 0.08;
    }
    const pitchMat = new THREE.MeshStandardMaterial({ color: isBeach ? 0xd4a366 : 0xc8a477, roughness: 0.96 });
    const stumpMat = new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.72 });

    // Striped lush oval outfield (skip on golden beach sand so sand shows cleanly!)
    if (!isBeach) {
      const oval = new THREE.Mesh(
        new THREE.CircleGeometry(radius, 36).rotateX(-Math.PI / 2),
        new THREE.MeshLambertMaterial({ map: createStripedFieldTexture(), polygonOffset: true, polygonOffsetFactor: -1 })
      );
      oval.position.set(cx, cy + 0.05, cz);
      oval.receiveShadow = true;
      this.root.add(oval);

      // White boundary circle & orange cones
      const bRing = new THREE.Mesh(
        new THREE.RingGeometry(radius - 0.55, radius - 0.1, 36).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({ color: 0xf8fafc, side: THREE.DoubleSide })
      );
      bRing.position.set(cx, cy + 0.08, cz);
      this.root.add(bRing);
      const coneMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.65 });
      const coneGeo = new THREE.ConeGeometry(0.24, 0.55, 6);
      const cIM = new THREE.InstancedMesh(coneGeo, coneMat, 16);
      const dm = new THREE.Object3D();
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        const bx = cx + Math.cos(a) * radius;
        const bz = cz + Math.sin(a) * radius;
        dm.position.set(bx, this.getHeight(bx, bz) + 0.28, bz);
        dm.updateMatrix();
        cIM.setMatrixAt(i, dm.matrix);
      }
      cIM.instanceMatrix.needsUpdate = true;
      this.root.add(cIM);
    }

    // Center clay cricket pitch (18m x 3m, North-South along Z)
    const pitch = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.08, 19.5), pitchMat);
    pitch.position.set(cx, cy + 0.06, cz);
    pitch.receiveShadow = true;
    this.root.add(pitch);

    // Popping creases
    const crMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
    [-7.6, 7.6].forEach((oz) => {
      const cr = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.09, 0.12), crMat);
      cr.position.set(cx, cy + 0.07, cz + oz);
      this.root.add(cr);
    });

    // Twin sets of wooden stumps + bails
    this.root.add(buildStumpsSet(cx, cy + 0.08, cz - 8.6, stumpMat));
    this.root.add(buildStumpsSet(cx, cy + 0.08, cz + 8.6, stumpMat));

    // Optional scoreboard banner at grand ground
    if (title) {
      const sTex = createShopSignTexture(title, 'LIVE MATCH • 6 OVERS', '#14532d', '#fde047');
      const postMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.6 });
      const sb = new THREE.Group();
      sb.position.set(cx + radius + 1.5, cy, cz);
      sb.rotation.y = -Math.PI * 0.5;
      const p1 = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 3.8, 6), postMat); p1.position.set(-2.0, 1.9, 0);
      const p2 = p1.clone(); p2.position.x = 2.0;
      const board = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.8, 0.2), new THREE.MeshStandardMaterial({ map: sTex, roughness: 0.45 }));
      board.position.set(0, 3.1, 0);
      sb.add(p1, p2, board);
      this.root.add(sb);
    }

    // Live bright red leather cricket ball!
    const ball = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 8, 8),
      new THREE.MeshStandardMaterial({ color: 0xdc2626, emissive: 0x7f1d1d, emissiveIntensity: 0.2, roughness: 0.35 })
    );
    this.root.add(ball);

    const match = {
      cx, cz, cy, radius, isBeach, ball, phase: Math.random() * 6.0,
      batsman: null, bowler: null, keeper: null, umpire: null, fielders: [],
    };
    this.cricketMatches.push(match);
    return match;
  }

  _buildTennisVenue(cx, cz, isBeach = false, surfaceHex = '#0284c7', apronHex = '#15803d') {
    let cy = this.getHeight(cx, cz);
    if (!isBeach) {
      for (const ox of [-10, 0, 10]) {
        for (const oz of [-5.5, 5.5]) {
          cy = Math.max(cy, this.getHeight(cx + ox, cz + oz));
        }
      }
      cy += 0.06;
    }
    const courtW = 22, courtD = 11.5;

    if (!isBeach) {
      const court = new THREE.Mesh(
        new THREE.PlaneGeometry(courtW, courtD).rotateX(-Math.PI / 2),
        new THREE.MeshLambertMaterial({ map: createTennisCourtTexture(surfaceHex, apronHex), polygonOffset: true, polygonOffsetFactor: -1 })
      );
      court.position.set(cx, cy + 0.08, cz);
      court.receiveShadow = true;
      this.root.add(court);
    } else {
      // Crisp white sand chalk rectangle for Beach Tennis!
      const cLine = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.BoxGeometry(17, 0.04, 8.8)),
        new THREE.LineBasicMaterial({ color: 0xf8fafc })
      );
      cLine.position.set(cx, cy + 0.14, cz);
      this.root.add(cLine);
    }

    // Center Tennis Net & Posts (along Z axis across center X=cx)
    const postMat = new THREE.MeshStandardMaterial({ color: isBeach ? 0x92400e : 0x1e293b, roughness: 0.6 });
    const halfNet = isBeach ? 4.7 : 5.1;
    [-halfNet, halfNet].forEach((oz) => {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 1.35, 6), postMat);
      p.position.set(cx, cy + 0.68, cz + oz);
      this.root.add(p);
    });
    const netMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(halfNet * 2, 0.92).rotateY(Math.PI * 0.5),
      new THREE.MeshBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.62, side: THREE.DoubleSide })
    );
    netMesh.position.set(cx, cy + 0.72, cz);
    this.root.add(netMesh);
    const tape = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.08, halfNet * 2),
      new THREE.MeshBasicMaterial({ color: 0xf8fafc })
    );
    tape.position.set(cx, cy + 1.18, cz);
    this.root.add(tape);

    // Neon yellow live rallying tennis ball!
    const ball = new THREE.Mesh(
      new THREE.SphereGeometry(0.13, 8, 8),
      new THREE.MeshStandardMaterial({ color: 0xd9f99d, emissive: 0xa3e635, emissiveIntensity: 0.35, roughness: 0.4 })
    );
    this.root.add(ball);

    const match = {
      cx, cz, cy, isBeach, ball, halfCourtX: isBeach ? 6.8 : 8.0, phase: Math.random() * 5.0,
      p1: null, p2: null, umpire: null,
    };
    this.tennisMatches.push(match);
    return match;
  }

  _buildVenues() {
    if (this.mode === 'vyara') {
      // 1. Vyara Grand Cricket Ground (SE Open Meadow off Outer Ring!)
      this._buildCricketVenue(280, 280, 26, false, 'VYARA CRICKET CLUB');
      // 2. Sea Beach Cricket (West golden sand beside waves!)
      this._buildCricketVenue(-62, -300, 18, true, '');
      // 3. Flower Garden Annex Tennis Court (just outside East Garden wall!)
      this._buildTennisVenue(424, 74, false, '#0284c7', '#15803d');
      // 4. Sea Beach Tennis Court (East golden sand beside waves!)
      this._buildTennisVenue(68, -300, true);
      // 5. Airport Sports Lawn Tennis Court (clean green pad NE of Airport!)
      this._buildTennisVenue(124, 416, false, '#1d4ed8', '#166534');
    } else {
      // Jungle Hill Sanctuary — Flat Base Checkpost Meadow Cricket & Forest Tennis Court!
      this._buildCricketVenue(-22, 232, 16, false, 'JUNGLE CRICKET');
      this._buildTennisVenue(23, 232, false, '#047857', '#14532d');
    }
  }

  _spawnHuman(template, spec) {
    const idx = this.allNpcs.length;
    const scaleMul = spec.scaleMul ?? (0.94 + ((idx * 31) % 100) / 100 * 0.12);
    const inst = cloneHumanNpcInstance(template, {
      scaleMul,
      clothingTint: spec.tint ?? 0xffffff,
      hairTint: 0x1c1714,
      timeOffset: (idx * 0.37) % 3.0,
    });
    const holder = new THREE.Group();
    holder.userData.isSharedHumanCache = true;
    holder.add(inst.root);

    let batPivot = null;
    let racketPivot = null;
    if (spec.prop === 'bat') {
      batPivot = buildCricketBatMesh(scaleMul);
      holder.add(batPivot);
    } else if (spec.prop === 'racket') {
      racketPivot = buildTennisRacketMesh(scaleMul);
      holder.add(racketPivot);
    }
    const bubble = spec.bubble ? createSpeechBubbleSprite(2.05 * scaleMul) : null;
    if (bubble) holder.add(bubble);

    const y = spec.y ?? this.getHeight(spec.x, spec.z);
    holder.position.set(spec.x, y, spec.z);
    holder.rotation.y = spec.rotY ?? 0;
    holder.visible = false;
    this.root.add(holder);

    const npc = {
      group: holder, root: inst.root, bubble, batPivot, racketPivot,
      bones: inst.bones, boneRest: inst.boneRest,
      name: spec.name, place: spec.place, activityLabel: spec.label,
      x: spec.x, y, z: spec.z, rotY: spec.rotY ?? 0,
      phase: idx * 0.83,
    };
    this.allNpcs.push(npc);
    return npc;
  }

  async _initHumans() {
    const template = await loadCachedNpcTemplate(LOCAL_MODEL_URLS.player, 1.75);
    if (!template) return;

    // 1. Populate EVERY Cricket Match (Batsman, Bowler, Wicketkeeper, Umpire, Fielders!)
    this.cricketMatches.forEach((m, mi) => {
      const place = m.isBeach ? 'Beach Cricket' : (this.mode === 'jungle' ? 'Jungle Cricket' : 'Vyara Cricket Ground');
      const teamA = m.isBeach ? 0xef4444 : 0x0284c7; // Blue/Red jersey
      const teamB = 0xf8fafc;                        // Crisp white cricket kit
      m.batsman = this._spawnHuman(template, { x: m.cx, y: m.cy, z: m.cz + 7.2, rotY: Math.PI, name: `Batsman ${mi + 1}`, place, label: 'Playing Cricket (Batting)', tint: teamA, prop: 'bat', bubble: true });
      m.bowler = this._spawnHuman(template, { x: m.cx, y: m.cy, z: m.cz - 10.6, rotY: 0, name: `Bowler ${mi + 1}`, place, label: 'Bowling Cricket', tint: teamB });
      m.keeper = this._spawnHuman(template, { x: m.cx, y: m.cy, z: m.cz + 10.6, rotY: Math.PI, name: `Keeper ${mi + 1}`, place, label: 'Wicketkeeping', tint: teamB });
      m.umpire = this._spawnHuman(template, { x: m.cx + 1.4, y: m.cy, z: m.cz - 9.4, rotY: 0, name: `Umpire ${mi + 1}`, place, label: 'Cricket Umpire', tint: 0xeab308 });
      const fOffsets = m.isBeach ? [[-9, 3], [9, -2]] : [[-14, 4], [14, 2], [-10, -12], [11, -13]];
      fOffsets.forEach(([ox, oz], fi) => {
        const f = this._spawnHuman(template, { x: m.cx + ox, y: m.cy, z: m.cz + oz, rotY: Math.atan2(-ox, -oz), name: `Fielder ${fi + 1}`, place, label: 'Fielding Cricket', tint: teamB });
        m.fielders.push({ npc: f, bx: m.cx + ox, bz: m.cz + oz, phase: fi * 1.4 });
      });
      if (!m.isBeach) {
        this.spectators.push(
          this._spawnHuman(template, { x: m.cx + m.radius + 1.8, z: m.cz - 4, rotY: -Math.PI * 0.5, name: 'Coach Patel', place, label: 'Coaching Cricket', tint: 0x16a34a, bubble: true }),
          this._spawnHuman(template, { x: m.cx + m.radius + 1.8, z: m.cz + 4, rotY: -Math.PI * 0.5, name: 'Fan Rohan', place, label: 'Cheering Match', tint: 0xf97316 })
        );
      }
    });

    // 2. Populate EVERY Tennis Court (2 rallying players with rackets + Umpire!)
    this.tennisMatches.forEach((m, mi) => {
      const place = m.isBeach ? 'Beach Tennis' : (this.mode === 'jungle' ? 'Jungle Tennis Court' : 'Tennis Court');
      m.p1 = this._spawnHuman(template, { x: m.cx - m.halfCourtX, y: m.cy, z: m.cz, rotY: Math.PI * 0.5, name: `Tennis Player A${mi + 1}`, place, label: 'Playing Tennis', tint: 0x22c55e, prop: 'racket', bubble: true });
      m.p2 = this._spawnHuman(template, { x: m.cx + m.halfCourtX, y: m.cy, z: m.cz, rotY: -Math.PI * 0.5, name: `Tennis Player B${mi + 1}`, place, label: 'Playing Tennis', tint: 0xec4899, prop: 'racket' });
      m.umpire = this._spawnHuman(template, { x: m.cx, y: m.cy, z: m.cz - (m.isBeach ? 5.6 : 6.4), rotY: 0, name: `Tennis Umpire ${mi + 1}`, place, label: 'Match Umpire', tint: 0xfacc15 });
    });

    // 3. Populate Lively Running / Jogging Humans Across Garden, Beach, Outer Ring & Jungle!
    if (this.mode === 'vyara') {
      // A. Flower Garden ("Ful Baug") Perimeter Track Runners (4 men/women jogging continuously!)
      const gLoop = [
        { x: 323, z: 39 }, { x: 393, z: 39 }, { x: 393, z: 109 }, { x: 323, z: 109 },
      ];
      [0, 0.25, 0.5, 0.75].forEach((u, i) => {
        const npc = this._spawnHuman(template, {
          x: gLoop[0].x, y: 0.65, z: gLoop[0].z,
          name: `Garden Runner ${i + 1}`, place: 'Flower Garden', label: 'Running / Jogging',
          tint: [0x38bdf8, 0xf97316, 0x22c55e, 0xe11d48][i],
        });
        this.runners.push({ npc, type: 'loop', loop: gLoop, u, speed: 0.018 + i * 0.002, fixedY: 0.65 });
      });

      // B. Sea Beach Shoreline Runners (4 joggers running along wet golden sand past big ships!)
      [-80, -20, 35, 90].forEach((sx, i) => {
        const npc = this._spawnHuman(template, {
          x: sx, z: -306.5 - (i % 2) * 2.0,
          name: `Beach Runner ${i + 1}`, place: 'Sea Beach', label: 'Beach Running',
          tint: [0xfacc15, 0x0ea5e9, 0xef4444, 0x10b981][i],
        });
        this.runners.push({ npc, type: 'shuttle', minX: -115, maxX: 115, z: -306.5 - (i % 2) * 2.0, x: sx, dir: i % 2 === 0 ? 1 : -1, speed: 3.4 + i * 0.25 });
      });

      // C. Outer Ring & Airport Lawn Fitness Runners (4 joggers safely off road!)
      [
        { minX: 40, maxX: 170, z: 336.5, x: 80, place: 'Outer Ring South' },
        { minX: -140, maxX: -20, z: 336.5, x: -75, place: 'Outer Ring SW' },
        { minX: 55, maxX: 155, z: 406.0, x: 100, place: 'Airport Park' },
        { minX: -135, maxX: -75, z: 422.0, x: -105, place: 'Airport West' },
      ].forEach((r, i) => {
        const npc = this._spawnHuman(template, {
          x: r.x, z: r.z, name: `Fitness Runner ${i + 1}`, place: r.place, label: 'Morning Run',
          tint: [0x1d4ed8, 0xf97316, 0x16a34a, 0xa855f7][i],
        });
        this.runners.push({ npc, type: 'shuttle', minX: r.minX, maxX: r.maxX, z: r.z, x: r.x, dir: i % 2 === 0 ? 1 : -1, speed: 3.6 });
      });
    } else {
      // Jungle Hill Sanctuary — Trail Runners at Base Checkpost Meadow & Summit 920m Rim!
      [
        { minX: -14, maxX: 14, z: 215, x: -6, place: 'Jungle Base Trail', y: null },
        { minX: -14, maxX: 14, z: 249, x: 8, place: 'Jungle Checkpost', y: null },
        { minX: -12, maxX: 12, z: -136, x: -4, place: 'Summit 920m Rim', y: this.summitY + 0.04 },
        { minX: -12, maxX: 12, z: -160, x: 5, place: 'Summit 920m Rim', y: this.summitY + 0.04 },
      ].forEach((r, i) => {
        const npc = this._spawnHuman(template, {
          x: r.x, y: r.y ?? undefined, z: r.z, name: `Trail Runner ${i + 1}`, place: r.place, label: 'Forest Running',
          tint: [0xf97316, 0x38bdf8, 0x22c55e, 0xeab308][i],
        });
        this.runners.push({ npc, type: 'shuttle', minX: r.minX, maxX: r.maxX, z: r.z, x: r.x, dir: i % 2 === 0 ? 1 : -1, speed: 3.1, fixedY: r.y });
      });
    }

    this.ready = true;
  }

  setPreset(preset) {
    if (!preset) return;
    this.visDist = preset.sportsVisDist ?? 115;
    this.animDist = preset.sportsAnimDist ?? 75;
  }

  getCount() {
    return this.allNpcs.length;
  }

  getLabelCandidates(focusPos, maxDist = 24) {
    const out = [];
    for (let i = 0; i < this.allNpcs.length; i++) {
      const n = this.allNpcs[i];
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
    const safeDt = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.08) : 0.016;
    const t = performance.now() * 0.001;

    // 1. Live Cricket Matches (bowler run-up -> ball bounce -> bat swing -> fielder chase -> throw back!)
    for (let i = 0; i < this.cricketMatches.length; i++) {
      const m = this.cricketMatches[i];
      const d = Math.hypot(m.cx - focusPos.x, m.cz - focusPos.z);
      const vis = d < this.visDist;
      m.ball.visible = vis;
      [m.batsman, m.bowler, m.keeper, m.umpire, ...m.fielders.map((f) => f.npc)].forEach((n) => {
        if (n) n.group.visible = vis;
      });
      if (!vis || d > this.animDist) continue;

      m.phase = (m.phase + safeDt * 0.24) % 1; // ~4.1s full delivery cycle!
      const p = m.phase;

      // Ball trajectory: 0.0..0.35 run-up; 0.35..0.60 delivery to batsman; 0.60..0.90 hit out & field; 0.90..1.0 return
      if (p < 0.35) {
        const u = p / 0.35;
        const bz = m.cz - 12.2 + u * 3.6;
        if (m.bowler) {
          m.bowler.z = bz;
          m.bowler.group.position.set(m.cx, m.cy, bz);
          poseBowler(m.bowler, t * 7.5, false);
        }
        m.ball.position.set(m.cx - 0.3, m.cy + 1.15, bz + 0.35);
        poseBatsman(m.batsman, 0);
      } else if (p < 0.60) {
        const u = (p - 0.35) / 0.25;
        if (m.bowler) poseBowler(m.bowler, (u - 0.3) * 4.5, true);
        const bz = m.cz - 8.2 + u * 15.2;
        // Bounce once around u=0.68!
        const by = u < 0.68
          ? m.cy + 1.9 * (1 - u / 0.68) + 0.16 + Math.sin((u / 0.68) * Math.PI) * 0.55
          : m.cy + 0.16 + Math.sin(((u - 0.68) / 0.32) * Math.PI) * 0.85;
        m.ball.position.set(m.cx, by, bz);
        const sw = u > 0.72 ? (u - 0.72) / 0.28 : 0;
        poseBatsman(m.batsman, sw);
      } else {
        const u = (p - 0.60) / 0.40;
        const target = m.fielders[0] || { bx: m.cx + 10, bz: m.cz - 4 };
        const bx = m.cx + (target.bx - m.cx) * Math.sin(u * Math.PI);
        const bz = m.cz + 7.0 + (target.bz - (m.cz + 7.0)) * Math.sin(u * Math.PI);
        const by = m.cy + 0.22 + Math.sin(u * Math.PI) * 3.8;
        m.ball.position.set(bx, by, bz);
        poseBatsman(m.batsman, Math.max(0, 1 - u * 3));
        if (m.umpire) poseUmpireOrCheer(m.umpire, t, u < 0.45); // Umpire raises BOTH arms for SIX/FOUR!
      }
      if (m.keeper) poseCrouchKeeper(m.keeper, t);
      if (m.umpire && p < 0.6) poseUmpireOrCheer(m.umpire, t, false);
      for (let fi = 0; fi < m.fielders.length; fi++) {
        const f = m.fielders[fi];
        const jx = Math.sin(t * 1.4 + f.phase) * 1.8;
        f.npc.x = f.bx + jx;
        f.npc.group.position.set(f.npc.x, m.cy, f.bz);
        poseRunner(f.npc, t * 4.5 + f.phase, 0.45);
      }
    }

    // 2. Live Tennis Rallies (players slide laterally & swing rackets, yellow ball arcs across net!)
    for (let i = 0; i < this.tennisMatches.length; i++) {
      const m = this.tennisMatches[i];
      const d = Math.hypot(m.cx - focusPos.x, m.cz - focusPos.z);
      const vis = d < this.visDist;
      m.ball.visible = vis;
      [m.p1, m.p2, m.umpire].forEach((n) => { if (n) n.group.visible = vis; });
      if (!vis || d > this.animDist) continue;

      m.phase = (m.phase + safeDt * 0.55) % 2; // 0..1 goes P1->P2, 1..2 returns P2->P1!
      const goingRight = m.phase < 1;
      const u = goingRight ? m.phase : m.phase - 1;
      const xStart = goingRight ? m.cx - m.halfCourtX : m.cx + m.halfCourtX;
      const xEnd = goingRight ? m.cx + m.halfCourtX : m.cx - m.halfCourtX;
      const z1 = m.cz + Math.sin(t * 1.2 + i) * 2.6;
      const z2 = m.cz + Math.cos(t * 1.15 + i) * 2.6;
      const bx = xStart + (xEnd - xStart) * u;
      const bz = goingRight ? (z1 + (z2 - z1) * u) : (z2 + (z1 - z2) * u);
      const by = m.cy + 1.05 + Math.sin(u * Math.PI) * 1.65;
      m.ball.position.set(bx, by, bz);

      if (m.p1) {
        m.p1.z = z1; m.p1.group.position.set(m.cx - m.halfCourtX, m.cy, z1);
        poseTennisPlayer(m.p1, t, goingRight && u < 0.25 ? Math.sin(u * 4 * Math.PI) : 0, 1);
      }
      if (m.p2) {
        m.p2.z = z2; m.p2.group.position.set(m.cx + m.halfCourtX, m.cy, z2);
        poseTennisPlayer(m.p2, t, !goingRight && u < 0.25 ? Math.sin(u * 4 * Math.PI) : 0, -1);
      }
      if (m.umpire) poseUmpireOrCheer(m.umpire, t, false);
    }

    // 3. Live Running / Jogging Humans (Garden loop, Beach wet sand, Outer Ring, Jungle!)
    for (let i = 0; i < this.runners.length; i++) {
      const r = this.runners[i];
      if (r.type === 'loop') {
        r.u = (r.u + safeDt * r.speed) % 1;
        const segCount = r.loop.length;
        const segF = r.u * segCount;
        const si = Math.floor(segF);
        const a = r.loop[si];
        const b = r.loop[(si + 1) % segCount];
        const frac = segF - si;
        r.npc.x = a.x + (b.x - a.x) * frac;
        r.npc.z = a.z + (b.z - a.z) * frac;
        r.npc.rotY = Math.atan2(b.x - a.x, b.z - a.z);
      } else {
        r.x += r.dir * r.speed * safeDt;
        if (r.x > r.maxX) r.dir = -1;
        else if (r.x < r.minX) r.dir = 1;
        r.npc.x = r.x;
        r.npc.z = r.z;
        r.npc.rotY = r.dir > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
      }
      const d = Math.hypot(r.npc.x - focusPos.x, r.npc.z - focusPos.z);
      const vis = d < 130;
      r.npc.group.visible = vis;
      if (!vis) continue;
      r.npc.y = r.fixedY ?? this.getHeight(r.npc.x, r.npc.z);
      r.npc.group.position.set(r.npc.x, r.npc.y, r.npc.z);
      r.npc.group.rotation.y = r.npc.rotY;
      if (d < 85) poseRunner(r.npc, t * 7.8 + r.npc.phase, 1.0);
    }

    // 4. Cheering spectators & coaches
    for (let i = 0; i < this.spectators.length; i++) {
      const s = this.spectators[i];
      const d = Math.hypot(s.x - focusPos.x, s.z - focusPos.z);
      s.group.visible = d < 130;
      if (s.bubble) s.bubble.visible = d < 24 && Math.sin(t * 0.9 + s.phase) > -0.2;
      if (d < 70) poseUmpireOrCheer(s, t, Math.sin(t * 1.1 + s.phase) > 0.65);
    }
  }
}

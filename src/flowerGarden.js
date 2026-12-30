// Vyara Flower Garden ("Ful Baug") & Flower-Lined Approach Boulevard
// Pure Three.js + InstancedMesh + procedural CanvasTextures (zero external downloads, mobile 60 FPS!)
// Includes:
// - Flower-lined paved approach boulevard branching East from NH-53 (180,74) -> (315,74)
// - Scenic Grand Outer Ring Highway paved strip with lane markings & curbs
// - Grand Floral Archway ("VYARA FLOWER GARDEN • FUL BAUG") + parking apron
// - Centerpiece marble water fountain & lotus pond with animated shimmering ripples & spray jets
// - 900+ colorful instanced 3D flowers (marigolds, roses, sunflowers, lavender, daisies)
// - Awesome seating areas: 2 wooden gazebos with benches & fairy lights, 2 swaying Gujarati jhulas (swings),
//   10 wrought-iron/teak park benches, stone walkways & flower/chai kiosk
// - 14 living cloned model.glb garden visitors & workers (seated chatting, photo, walking-talking, watering, sweeping!)
import * as THREE from 'three';
import { WORLD_CONFIG } from './config.js';
import { sampleHeight, SMOOTH_GARDEN_ROAD, SMOOTH_OUTER_RING } from './terrain.js';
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

function createRoadRibbon(points, width, yOffset, mat) {
  const positions = [];
  const uvs = [];
  const indices = [];
  let acc = 0;
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    const prev = points[Math.max(0, i - 1)];
    const next = points[Math.min(points.length - 1, i + 1)];
    const dx = next.x - prev.x;
    const dz = next.z - prev.z;
    const len = Math.hypot(dx, dz) || 1;
    const rx = -dz / len;
    const rz = dx / len;
    if (i > 0) acc += Math.hypot(p.x - prev.x, p.z - prev.z);

    const hw = width * 0.5;
    const xl = p.x - rx * hw;
    const zl = p.z - rz * hw;
    const xr = p.x + rx * hw;
    const zr = p.z + rz * hw;
    const yl = sampleHeight(xl, zl, false) + yOffset;
    const yr = sampleHeight(xr, zr, false) + yOffset;
    const yc = Math.max(yl, yr, sampleHeight(p.x, p.z, false) + yOffset);
    positions.push(xl, yc, zl, xr, yc, zr);
    uvs.push(0, acc * 0.08, 1, acc * 0.08);
    if (i < points.length - 1) {
      const b = i * 2;
      indices.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  return mesh;
}

function createDashedRoadTexture(baseHex = '#3c4048') {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 128, 128);
  // Subtle natural asphalt grain
  ctx.fillStyle = 'rgba(255,255,255,0.03)';
  let gs = 1337;
  for (let i = 0; i < 380; i++) {
    gs = (gs * 16807) % 2147483647;
    const gx = gs % 128;
    gs = (gs * 16807) % 2147483647;
    const gy = gs % 128;
    ctx.fillRect(gx, gy, 1, 1);
  }
  // Crisp white edge lines
  ctx.fillStyle = '#e5e7eb';
  ctx.fillRect(4, 0, 5, 128);
  ctx.fillRect(119, 0, 5, 128);
  // Dashed yellow center divider
  ctx.fillStyle = '#facc15';
  ctx.fillRect(61, 14, 6, 48);
  ctx.fillRect(61, 82, 6, 40);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function seededRand(seed) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export class VyaraFlowerGarden {
  constructor(parentScene, nightMaterials = [], colliders = []) {
    this.scene = parentScene;
    this.nightMaterials = nightMaterials;
    this.colliders = colliders;
    this.root = new THREE.Group();
    this.root.name = 'VyaraFlowerGardenRoot';
    this.scene.add(this.root);

    this.npcs = [];
    this.swings = [];
    this.fountainJets = [];
    this.steamEmitters = [];
    this.waterMesh = null;
    this.ready = false;

    const cfg = WORLD_CONFIG.landmarks.flowerGarden;
    this.cx = cfg.x;
    this.cz = cfg.z;
    this.cy = 0.56;

    this._buildScenicRoads();
    this._buildGardenGroundAndArch();
    this._buildFountainAndLotusPond();
    this._buildFlowerBedsAndBoulevardPlanters();
    this._buildSeatingGazebosSwingsBenches();
    this._buildGardenKiosk();
    this._initGardenNpcs();
  }

  _buildScenicRoads() {
    const roadTex = createDashedRoadTexture('#3c4149');
    const outerMat = new THREE.MeshStandardMaterial({
      map: roadTex,
      roughness: 0.88,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    // Paved Flower Boulevard (180,74 -> 318,74)
    this.root.add(createRoadRibbon(SMOOTH_GARDEN_ROAD, 10.6, 0.18, outerMat));
    // Paved Grand Outer Ring Scenic Highway looping around the expanded valley!
    this.root.add(createRoadRibbon(SMOOTH_OUTER_RING, 12.2, 0.20, outerMat));

    // Roadside directional signboard at NH-53 junction (190, 64) -> "FLOWER GARDEN →"
    const sTex = createShopSignTexture('FLOWER GARDEN →', 'FUL BAUG • OUTER RING RD', '#14532d', '#fbcfe8');
    const sMat = new THREE.MeshStandardMaterial({
      map: sTex, roughness: 0.4, emissive: 0x831843, emissiveMap: sTex, emissiveIntensity: 0.15,
    });
    this.nightMaterials.push({ mat: sMat, day: 0.15, night: 0.85 });
    const postMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.65, roughness: 0.45 });
    const signGrp = new THREE.Group();
    const gy = sampleHeight(194, 83.2, false);
    signGrp.position.set(194, gy, 83.2);
    signGrp.rotation.y = -Math.PI * 0.48;
    const p1 = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 4.2, 6), postMat);
    p1.position.set(-1.9, 2.1, 0);
    const p2 = p1.clone(); p2.position.x = 1.9;
    const board = new THREE.Mesh(new THREE.BoxGeometry(5.2, 1.5, 0.18), sMat);
    board.position.set(0, 3.6, 0);
    signGrp.add(p1, p2, board);
    this.root.add(signGrp);

    // Streetlight poles along Flower Boulevard (soft glowing bulbs at night!)
    const bulbMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfbbf24, emissiveIntensity: 0.35 });
    this.nightMaterials.push({ mat: bulbMat, day: 0.15, night: 1.9 });
    const poleGeo = new THREE.CylinderGeometry(0.08, 0.12, 5.2, 6);
    const bulbGeo = new THREE.SphereGeometry(0.24, 7, 7);
    const dummy = new THREE.Object3D();
    const lampCoords = [];
    for (let lx = 202; lx <= 302; lx += 25) {
      lampCoords.push([lx, 74 - 7.8], [lx, 74 + 7.8]);
    }
    const pIM = new THREE.InstancedMesh(poleGeo, postMat, lampCoords.length);
    const bIM = new THREE.InstancedMesh(bulbGeo, bulbMat, lampCoords.length);
    lampCoords.forEach(([x, z], i) => {
      const ly = sampleHeight(x, z, false);
      dummy.position.set(x, ly + 2.6, z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      pIM.setMatrixAt(i, dummy.matrix);
      dummy.position.set(x, ly + 5.3, z);
      dummy.updateMatrix();
      bIM.setMatrixAt(i, dummy.matrix);
      this.colliders.push({ type: 'circle', x, z, r: 0.22 });
    });
    pIM.instanceMatrix.needsUpdate = true;
    bIM.instanceMatrix.needsUpdate = true;
    this.root.add(pIM, bIM);
  }

  _buildGardenGroundAndArch() {
    const cx = this.cx, cz = this.cz, cy = this.cy;

    // Lush emerald manicured garden lawn pad (84m x 84m)
    const lawn = new THREE.Mesh(
      new THREE.PlaneGeometry(84, 84).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: 0x3b8c3d, roughness: 0.96, polygonOffset: true, polygonOffsetFactor: -1 })
    );
    lawn.position.set(cx, cy + 0.03, cz);
    lawn.receiveShadow = true;
    this.root.add(lawn);

    // Cream sandstone cross walkways + circular central plaza + perimeter stroll path
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0xe6d6bc, roughness: 0.9 });
    const curbMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.85 });
    const addWalk = (w, l, x, z, y = 0.06) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.08, l), stoneMat);
      m.position.set(x, cy + y, z);
      m.receiveShadow = true;
      this.root.add(m);
    };
    addWalk(82, 5.2, cx, cz);       // E-W main avenue
    addWalk(5.2, 82, cx, cz);       // N-S main avenue
    addWalk(72, 3.6, cx, cz - 35);  // North perimeter loop
    addWalk(72, 3.6, cx, cz + 35);  // South perimeter loop
    addWalk(3.6, 72, cx - 35, cz);  // West perimeter loop
    addWalk(3.6, 72, cx + 35, cz);  // East perimeter loop

    const centerPlaza = new THREE.Mesh(new THREE.CylinderGeometry(14.5, 14.8, 0.10, 28), stoneMat);
    centerPlaza.position.set(cx, cy + 0.04, cz);
    centerPlaza.receiveShadow = true;
    this.root.add(centerPlaza);

    // Visitor parking apron tucked just North of the West entrance (clear of boulevard centerline!)
    const parkApron = new THREE.Mesh(
      new THREE.BoxGeometry(14, 0.08, 18),
      new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.92 })
    );
    parkApron.position.set(cx - 56, cy + 0.02, cz - 19);
    parkApron.receiveShadow = true;
    this.root.add(parkApron);

    // Low ornamental decorative garden wall on N, S, E edges + open West floral entry sides
    const wallMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.84 });
    const wallTopMat = new THREE.MeshStandardMaterial({ color: 0xbe123c, roughness: 0.72 });
    const addWall = (x, z, w, l) => {
      const base = new THREE.Mesh(new THREE.BoxGeometry(w, 1.05, l), wallMat);
      base.position.set(x, cy + 0.52, z);
      base.castShadow = true;
      const cap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.16, 0.16, l + 0.16), wallTopMat);
      cap.position.set(x, cy + 1.12, z);
      this.root.add(base, cap);
      this.colliders.push({ type: 'box', x, z, hw: w * 0.5 + 0.1, hl: l * 0.5 + 0.1 });
    };
    addWall(cx, cz - 42, 84, 0.55);   // North wall
    addWall(cx, cz + 42, 84, 0.55);   // South wall
    addWall(cx + 42, cz, 0.55, 84);   // East wall
    addWall(cx - 42, cz - 24, 0.55, 36); // West North wing (leaves wide 12m center entry!)
    addWall(cx - 42, cz + 24, 0.55, 36); // West South wing

    // Grand Entry Floral Archway facing West toward Flower Boulevard
    const archGrp = new THREE.Group();
    archGrp.position.set(cx - 42, cy, cz);
    archGrp.rotation.y = Math.PI * 0.5;
    [-6.2, 6.2].forEach((px) => {
      const p = new THREE.Mesh(new THREE.BoxGeometry(1.15, 6.4, 1.15), wallMat);
      p.position.set(px, 3.2, 0);
      p.castShadow = true;
      const cap = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.45, 1.45), wallTopMat);
      cap.position.set(px, 6.5, 0);
      archGrp.add(p, cap);
      this.colliders.push({ type: 'circle', x: cx - 42, z: cz + px, r: 0.72 });
    });
    const signTex = createShopSignTexture('FLOWER GARDEN', 'FUL BAUG • WELCOME', '#831843', '#fde047');
    const signMat = new THREE.MeshStandardMaterial({
      map: signTex, roughness: 0.4, emissive: 0x500724, emissiveMap: signTex, emissiveIntensity: 0.18,
    });
    this.nightMaterials.push({ mat: signMat, day: 0.16, night: 0.95 });
    const board = new THREE.Mesh(new THREE.BoxGeometry(13.8, 2.05, 0.6), signMat);
    board.position.set(0, 5.85, 0);
    archGrp.add(board);

    // Ornamental pink/gold floral garlands across archway top
    const garMat = new THREE.MeshStandardMaterial({ color: 0xf43f5e, roughness: 0.75 });
    const garGold = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.75 });
    for (let gx = -5.4; gx <= 5.4; gx += 1.2) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(0.42, 7, 6), Math.abs(Math.round(gx)) % 2 === 0 ? garMat : garGold);
      puff.position.set(gx, 4.72 - Math.abs(gx) * 0.04, 0.32);
      archGrp.add(puff);
    }
    this.root.add(archGrp);
    this.root.add(new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.01, 0.01), curbMat));
  }

  _buildFountainAndLotusPond() {
    const cx = this.cx, cz = this.cz, cy = this.cy;
    const marbleMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.45, metalness: 0.08 });
    const outerRim = new THREE.Mesh(new THREE.TorusGeometry(6.8, 0.48, 10, 28).rotateX(Math.PI / 2), marbleMat);
    outerRim.position.set(cx, cy + 0.52, cz);
    outerRim.castShadow = true;
    this.root.add(outerRim);
    this.colliders.push({ type: 'circle', x: cx, z: cz, r: 7.0 });

    // Sparkling animated turquoise lotus pond water
    const wGeo = new THREE.CircleGeometry(6.5, 28).rotateX(-Math.PI / 2);
    const wMat = new THREE.MeshStandardMaterial({
      color: 0x06b6d4,
      emissive: 0x0e7490,
      emissiveIntensity: 0.18,
      roughness: 0.14,
      metalness: 0.38,
      transparent: true,
      opacity: 0.88,
    });
    this.waterMesh = new THREE.Mesh(wGeo, wMat);
    this.waterMesh.position.set(cx, cy + 0.48, cz);
    this.root.add(this.waterMesh);

    // Tiered center marble fountain bowl
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.35, 2.2, 12), marbleMat);
    ped.position.set(cx, cy + 1.15, cz);
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 0.9, 0.65, 14), marbleMat);
    bowl.position.set(cx, cy + 2.25, cz);
    const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.52, 1.55, 10), marbleMat);
    spire.position.set(cx, cy + 3.05, cz);
    this.root.add(ped, bowl, spire);

    // Sparkling water jet particles (8 tiny rising/arcing droplets)
    const jetMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.85 });
    const jetGeo = new THREE.SphereGeometry(0.16, 6, 6);
    for (let i = 0; i < 8; i++) {
      const m = new THREE.Mesh(jetGeo, jetMat);
      this.root.add(m);
      this.fountainJets.push({ mesh: m, angle: (i / 8) * Math.PI * 2, phase: i * 0.125 });
    }

    // Pink Lotus blooms & green lily pads floating cleanly inside the fountain ring!
    const padMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.8 });
    const lotusMat = new THREE.MeshStandardMaterial({ color: 0xf472b6, emissive: 0x9d174d, emissiveIntensity: 0.12, roughness: 0.55 });
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + 0.3;
      const r = 3.8 + (i % 2) * 1.1;
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.05, 8), padMat);
      pad.position.set(cx + Math.cos(a) * r, cy + 0.52, cz + Math.sin(a) * r);
      this.root.add(pad);
      if (i % 2 === 0) {
        const bloom = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.34, 7), lotusMat);
        bloom.rotation.x = Math.PI;
        bloom.position.set(pad.position.x, cy + 0.66, pad.position.z);
        this.root.add(bloom);
      }
    }
  }

  _buildFlowerBedsAndBoulevardPlanters() {
    const cx = this.cx, cz = this.cz, cy = this.cy;
    const rng = seededRand(202607);
    const stemMat = new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.9 });
    const stemGeo = new THREE.CylinderGeometry(0.035, 0.045, 0.42, 4);
    const bloomGeo = new THREE.DodecahedronGeometry(0.24, 0);

    // Palette: Marigold Orange, Marigold Yellow, Rose Red, Pink Lotus/Bougainvillea, Lavender Purple, Daisy White
    const palette = [0xf97316, 0xfacc15, 0xe11d48, 0xec4899, 0xa855f7, 0xf8fafc, 0xfb7185, 0xfbbf24];

    const flowerPositions = [];
    const flowerColors = [];

    // 1. Four lush garden quadrant flower parterre lawns (~720 blossoms!)
    const quads = [
      { minX: cx - 31, maxX: cx - 9, minZ: cz - 31, maxZ: cz - 9 },
      { minX: cx + 9, maxX: cx + 31, minZ: cz - 31, maxZ: cz - 9 },
      { minX: cx - 31, maxX: cx - 9, minZ: cz + 9, maxZ: cz + 31 },
      { minX: cx + 9, maxX: cx + 31, minZ: cz + 9, maxZ: cz + 31 },
    ];
    quads.forEach((q, qi) => {
      // Raised soil flower bed border strip
      const bed = new THREE.Mesh(
        new THREE.BoxGeometry(q.maxX - q.minX + 1.4, 0.16, q.maxZ - q.minZ + 1.4),
        new THREE.MeshStandardMaterial({ color: 0x5c3d28, roughness: 0.98 })
      );
      bed.position.set((q.minX + q.maxX) * 0.5, cy + 0.08, (q.minZ + q.maxZ) * 0.5);
      this.root.add(bed);

      for (let gx = q.minX + 0.8; gx <= q.maxX - 0.8; gx += 1.65) {
        for (let gz = q.minZ + 0.8; gz <= q.maxZ - 0.8; gz += 1.65) {
          // Leave clean space near gazebo centers inside NE/SW lawns
          if (Math.hypot(gx - (cx + 20), gz - (cz - 20)) < 5.6) continue;
          if (Math.hypot(gx - (cx - 20), gz - (cz + 20)) < 5.6) continue;
          const jx = gx + (rng() - 0.5) * 0.7;
          const jz = gz + (rng() - 0.5) * 0.7;
          const hScale = 0.72 + rng() * 0.75;
          flowerPositions.push({ x: jx, y: sampleHeight(jx, jz, false) + 0.14, z: jz, s: hScale });
          // Clustered floral ribbons by quadrant!
          const stripeIdx = (qi * 2 + Math.floor((gx - q.minX) / 5.5)) % palette.length;
          flowerColors.push(palette[stripeIdx]);
        }
      }
    });

    // 2. Flower-lined Approach Boulevard planters with lush green hedge base ("RASTA FLOWER GRADEN"!)
    const planterMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.86 });
    const hedgeMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.92 });
    const planterBoxes = [];
    for (let px = 198; px <= 300; px += 11) {
      [-7.0, 7.0].forEach((oz) => {
        const pz = 74 + oz;
        const py = sampleHeight(px, pz, false);
        planterBoxes.push({ x: px, y: py + 0.24, z: pz });
        for (let k = -3.0; k <= 3.0; k += 0.6) {
          for (const rz of [-0.28, 0.28]) {
            flowerPositions.push({
              x: px + k + (rng() - 0.5) * 0.22,
              y: py + 0.50 + rng() * 0.14,
              z: pz + rz + (rng() - 0.5) * 0.16,
              s: 0.88 + rng() * 0.48,
            });
            flowerColors.push(palette[Math.abs(Math.round(px + k * 4 + rz * 7)) % palette.length]);
          }
        }
      });
    }
    if (planterBoxes.length) {
      const pBoxIM = new THREE.InstancedMesh(new THREE.BoxGeometry(7.2, 0.48, 1.45), planterMat, planterBoxes.length);
      const pHedgeIM = new THREE.InstancedMesh(new THREE.BoxGeometry(6.8, 0.42, 1.18), hedgeMat, planterBoxes.length);
      const dm = new THREE.Object3D();
      planterBoxes.forEach((b, i) => {
        dm.position.set(b.x, b.y, b.z);
        dm.updateMatrix();
        pBoxIM.setMatrixAt(i, dm.matrix);
        dm.position.set(b.x, b.y + 0.30, b.z);
        dm.updateMatrix();
        pHedgeIM.setMatrixAt(i, dm.matrix);
      });
      pBoxIM.instanceMatrix.needsUpdate = true;
      pHedgeIM.instanceMatrix.needsUpdate = true;
      this.root.add(pBoxIM, pHedgeIM);
    }

    // 3. Build single InstancedMesh pair for ALL 800+ colorful flowers (ultra-low draw calls!)
    const count = flowerPositions.length;
    const stemIM = new THREE.InstancedMesh(stemGeo, stemMat, count);
    const bloomMat = new THREE.MeshStandardMaterial({ roughness: 0.72, metalness: 0.0 });
    const bloomIM = new THREE.InstancedMesh(bloomGeo, bloomMat, count);
    const dm = new THREE.Object3D();
    const tmpCol = new THREE.Color();
    for (let i = 0; i < count; i++) {
      const f = flowerPositions[i];
      dm.position.set(f.x, f.y + 0.18 * f.s, f.z);
      dm.scale.set(1, f.s, 1);
      dm.rotation.set(0, i * 0.7, 0);
      dm.updateMatrix();
      stemIM.setMatrixAt(i, dm.matrix);

      dm.position.set(f.x, f.y + 0.42 * f.s, f.z);
      dm.scale.setScalar(0.85 + f.s * 0.45);
      dm.updateMatrix();
      bloomIM.setMatrixAt(i, dm.matrix);
      tmpCol.setHex(flowerColors[i]);
      bloomIM.setColorAt(i, tmpCol);
    }
    stemIM.instanceMatrix.needsUpdate = true;
    bloomIM.instanceMatrix.needsUpdate = true;
    if (bloomIM.instanceColor) bloomIM.instanceColor.needsUpdate = true;
    this.root.add(stemIM, bloomIM);
    this.flowerCount = count;

    // 4. Ornamental blooming shade trees along garden perimeter (pink/yellow/green crowns!)
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.92 });
    const treeSpots = [
      [cx - 38, cz - 38, 0xf472b6], [cx + 38, cz - 38, 0xfacc15],
      [cx - 38, cz + 38, 0x22c55e], [cx + 38, cz + 38, 0xfb7185],
      [cx, cz - 39, 0x16a34a], [cx, cz + 39, 0xf472b6],
      [cx + 39, cz, 0xfbbf24], [cx - 26, cz - 39, 0x22c55e],
      [cx + 26, cz + 39, 0x22c55e],
    ];
    treeSpots.forEach(([tx, tz, cHex]) => {
      const tr = new THREE.Group();
      tr.position.set(tx, cy, tz);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.44, 4.2, 7), trunkMat);
      trunk.position.y = 2.1;
      const canopy = new THREE.Mesh(
        new THREE.DodecahedronGeometry(2.6, 1),
        new THREE.MeshStandardMaterial({ color: cHex, roughness: 0.82 })
      );
      canopy.position.y = 5.2;
      canopy.scale.set(1.15, 0.78, 1.15);
      tr.add(trunk, canopy);
      this.root.add(tr);
      this.colliders.push({ type: 'circle', x: tx, z: tz, r: 0.55 });
    });
  }

  _buildSeatingGazebosSwingsBenches() {
    const cx = this.cx, cz = this.cz, cy = this.cy;
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x7c4a21, roughness: 0.84 });
    const darkIronMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.45, metalness: 0.7 });
    const cushionMat = new THREE.MeshStandardMaterial({ color: 0xbe123c, roughness: 0.78 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x14532d, roughness: 0.75 });
    const bulbMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xf59e0b, emissiveIntensity: 0.35 });
    this.nightMaterials.push({ mat: bulbMat, day: 0.16, night: 1.9 });

    // Helper: comfortable park bench with teak slats, backrest & wrought-iron legs
    const addBench = (bx, bz, rotY, addCushion = false) => {
      const g = new THREE.Group();
      g.position.set(bx, cy, bz);
      g.rotation.y = rotY;
      const seat = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.12, 0.62), addCushion ? cushionMat : woodMat);
      seat.position.set(0, 0.48, 0);
      const back = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.52, 0.1), woodMat);
      back.position.set(0, 0.78, -0.26);
      back.rotation.x = -0.15;
      [-0.9, 0.9].forEach((lx) => {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.48, 0.56), darkIronMat);
        leg.position.set(lx, 0.24, 0);
        g.add(leg);
      });
      g.add(seat, back);
      this.root.add(g);
    };

    // 1. TWO Ornate Wooden Gazebos / Pergolas with warm string lights & benches ("MAST BESVANI JAGYA"!)
    this.gazeboAnchors = [];
    [[cx + 20, cz - 20], [cx - 20, cz + 20]].forEach(([gx, gz]) => {
      const gzGrp = new THREE.Group();
      gzGrp.position.set(gx, cy, gz);
      const floor = new THREE.Mesh(
        new THREE.CylinderGeometry(4.6, 4.9, 0.28, 8),
        new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.85 })
      );
      floor.position.y = 0.14;
      gzGrp.add(floor);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const px = Math.cos(a) * 4.0;
        const pz = Math.sin(a) * 4.0;
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 3.6, 6), woodMat);
        col.position.set(px, 1.9, pz);
        gzGrp.add(col);
        this.colliders.push({ type: 'circle', x: gx + px, z: gz + pz, r: 0.28 });
        // Warm glowing fairy bulb at each pillar top
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 6, 6), bulbMat);
        bulb.position.set(px, 3.55, pz);
        gzGrp.add(bulb);
      }
      const roof = new THREE.Mesh(new THREE.ConeGeometry(5.1, 2.2, 6), roofMat);
      roof.position.y = 4.75;
      gzGrp.add(roof);
      this.root.add(gzGrp);

      // Facing cushioned benches inside gazebo!
      addBench(gx, gz - 2.3, 0, true);
      addBench(gx, gz + 2.3, Math.PI, true);
      this.gazeboAnchors.push({ x: gx, z: gz });
    });

    // 2. TWO Gently Swaying Gujarati Garden Swings ("Jhula")!
    this.swingAnchors = [];
    [[cx - 20, cz - 20], [cx + 20, cz + 20]].forEach(([sx, sz], idx) => {
      const stand = new THREE.Group();
      stand.position.set(sx, cy, sz);
      // Clear soft grass pad beneath swing
      const pad = new THREE.Mesh(
        new THREE.CircleGeometry(3.8, 16).rotateX(-Math.PI / 2),
        new THREE.MeshStandardMaterial({ color: 0xe6d6bc, roughness: 0.92 })
      );
      pad.position.y = 0.08;
      stand.add(pad);
      [-1.85, 1.85].forEach((ax) => {
        const l1 = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 3.1, 6), woodMat);
        l1.position.set(ax, 1.45, -0.55); l1.rotation.x = 0.36;
        const l2 = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 3.1, 6), woodMat);
        l2.position.set(ax, 1.45, 0.55); l2.rotation.x = -0.36;
        stand.add(l1, l2);
      });
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 4.1, 8).rotateZ(Math.PI / 2), woodMat);
      beam.position.set(0, 2.8, 0);
      stand.add(beam);

      const pivot = new THREE.Group();
      pivot.position.set(0, 2.8, 0);
      [-1.15, 1.15].forEach((rx) => {
        const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 2.15, 4), darkIronMat);
        chain.position.set(rx, -1.07, 0);
        pivot.add(chain);
      });
      const seat = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.12, 0.68), cushionMat);
      seat.position.set(0, -2.15, 0);
      const back = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.52, 0.1), woodMat);
      back.position.set(0, -1.85, -0.32);
      pivot.add(seat, back);
      stand.add(pivot);
      this.root.add(stand);

      this.swings.push({ pivot, phase: idx * 1.9 });
      this.swingAnchors.push({ x: sx, z: sz });
    });

    // 3. Eight Benches encircling the central Fountain Plaza ("MAST BESVANI JAGYA"!)
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const bx = cx + Math.cos(a) * 11.4;
      const bz = cz + Math.sin(a) * 11.4;
      // Face inward toward fountain!
      const rotY = Math.atan2(cx - bx, cz - bz);
      addBench(bx, bz, rotY, i % 2 === 0);
    }
  }

  _buildGardenKiosk() {
    const kx = this.cx + 28, kz = this.cz - 2, ky = this.cy;
    const g = new THREE.Group();
    g.position.set(kx, ky, kz);
    g.rotation.y = -Math.PI * 0.5;
    const wood = new THREE.MeshStandardMaterial({ color: 0x7c4a21, roughness: 0.88 });
    const roofM = new THREE.MeshStandardMaterial({ color: 0xbe123c, roughness: 0.68 });
    const counterM = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.82 });
    const counter = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.05, 1.2), counterM);
    counter.position.set(0, 0.52, 0);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.22, 3.0), roofM);
    roof.position.set(0, 2.75, 0);
    [[-2.0, -1.2], [2.0, -1.2], [-2.0, 1.2], [2.0, 1.2]].forEach(([px, pz]) => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.75, 6), wood);
      post.position.set(px, 1.38, pz);
      g.add(post);
    });
    const signTex = createShopSignTexture('CHAI • ICE GOLA', 'FLOWER STALL', '#881337', '#fde047');
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(4.2, 0.78, 0.14),
      new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.42 })
    );
    sign.position.set(0, 3.25, 1.35);
    g.add(counter, roof, sign);
    this.root.add(g);
    this.colliders.push({ type: 'box', x: kx, z: kz, hw: 0.72, hl: 2.2 });
    this.steamEmitters.push(createSteamPuffEmitter(this.root, kx, ky + 1.35, kz));
    this.kioskPos = { x: kx, y: ky, z: kz };
  }

  _addNpc(template, spec) {
    const idx = this.npcs.length;
    const scaleMul = spec.scaleMul ?? (0.93 + ((idx * 29) % 100) / 100 * 0.12);
    const tints = [0xffffff, 0xf8d7a8, 0xb9d8f2, 0xf5b8b8, 0xbfe5c4, 0xf7e39d, 0xd8c2f0, 0xf97316, 0x38bdf8];
    const inst = cloneHumanNpcInstance(template, {
      scaleMul,
      clothingTint: spec.tint ?? tints[idx % tints.length],
      hairTint: 0x1c1714,
      timeOffset: (idx * 0.61) % 3.5,
    });
    const holder = new THREE.Group();
    holder.userData.isSharedHumanCache = true;
    holder.add(inst.root);
    if (spec.prop) attachNpcProp(holder, spec.prop, scaleMul);
    const bubble = spec.bubble ? createSpeechBubbleSprite(2.06 * scaleMul) : null;
    if (bubble) holder.add(bubble);

    holder.position.set(spec.x, spec.y ?? this.cy + 0.08, spec.z);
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
      place: 'Flower Garden',
      activityLabel: spec.activityLabel,
      behavior: spec.behavior || 'chatting',
      workMode: spec.workMode || 'inspect',
      isSeated: spec.behavior === 'sitting_chatting' || spec.behavior === 'sitting_dining',
      x: spec.x,
      y: spec.y ?? this.cy + 0.08,
      z: spec.z,
      homeX: spec.x,
      homeZ: spec.z,
      rotY: spec.rotY || 0,
      phase: idx * 1.13,
      routeDir: 1,
      range: spec.range || 14,
      lookSide: spec.lookSide || 1,
      speed: spec.speed || 1.1,
    };
    if (npc.isSeated) applySeatedDiningPose(npc, idx * 0.5, 'chatting');
    else if (npc.behavior === 'work') applyWorkActivityPose(npc, idx * 0.5, npc.workMode);
    else if (npc.behavior === 'chatting') applyChattingPose(npc, idx * 0.5, idx % 2 === 0);
    this.npcs.push(npc);
  }

  async _initGardenNpcs() {
    const template = await loadCachedNpcTemplate(LOCAL_MODEL_URLS.player, 1.75);
    if (!template) return;
    const cx = this.cx, cz = this.cz, cy = this.cy;

    // 1. Seated friends & families chatting on Gazebo benches & Fountain plaza benches!
    const seatedSpecs = [
      { x: cx + 19.3, z: cz - 22.3, rotY: 0, name: 'Hetal', activityLabel: 'Gazebo Chat', bubble: true },
      { x: cx + 20.7, z: cz - 22.3, rotY: 0, name: 'Nilesh', activityLabel: 'Relaxing' },
      { x: cx - 20.6, z: cz + 17.7, rotY: 0, name: 'Pooja', activityLabel: 'Having Chai', prop: 'chai_cup', bubble: true },
      { x: cx - 19.4, z: cz + 17.7, rotY: 0, name: 'Amit', activityLabel: 'Gazebo Chat' },
      { x: cx + Math.cos(Math.PI / 8) * 11.4, z: cz + Math.sin(Math.PI / 8) * 11.4, rotY: Math.atan2(-Math.cos(Math.PI / 8), -Math.sin(Math.PI / 8)), name: 'Kavita', activityLabel: 'Fountain View', bubble: true },
      { x: cx - Math.cos(Math.PI / 8) * 11.4, z: cz + Math.sin(Math.PI / 8) * 11.4, rotY: Math.atan2(Math.cos(Math.PI / 8), -Math.sin(Math.PI / 8)), name: 'Suresh', activityLabel: 'Fountain View' },
    ];
    seatedSpecs.forEach((s) => this._addNpc(template, { ...s, y: cy + 0.14, behavior: 'sitting_chatting' }));

    // 2. Friends taking photos near the lotus fountain & floral archway
    this._addNpc(template, { x: cx - 10.2, z: cz - 4.2, rotY: Math.atan2(10.2, 4.2), name: 'Priya', activityLabel: 'Fountain Photo', behavior: 'work', workMode: 'photo', prop: 'photo' });
    this._addNpc(template, { x: cx - 35.0, z: cz + 3.2, rotY: -Math.PI * 0.5, name: 'Rohan', activityLabel: 'Flower Photo', behavior: 'work', workMode: 'photo', prop: 'photo' });

    // 3. Dedicated Garden Workers (waterers, sweepers, Chai/Flower vendor!)
    this._addNpc(template, { x: cx + 10.5, z: cz + 16.5, rotY: 0.7, name: 'Mali Ramesh', activityLabel: 'Watering Flowers', behavior: 'work', workMode: 'water_plants', tint: 0x16a34a, prop: 'water_plants' });
    this._addNpc(template, { x: cx - 15.0, z: cz - 14.0, rotY: -0.5, name: 'Mali Gopal', activityLabel: 'Watering Roses', behavior: 'work', workMode: 'water_plants', tint: 0x15803d, prop: 'water_plants' });
    this._addNpc(template, { x: cx - 6.0, z: cz + 18.0, rotY: 0.2, name: 'Savita', activityLabel: 'Sweeping Walkway', behavior: 'work', workMode: 'sweep', tint: 0xf5b8b8, prop: 'sweep' });
    if (this.kioskPos) {
      this._addNpc(template, { x: this.kioskPos.x + 1.2, z: this.kioskPos.z, rotY: -Math.PI * 0.5, name: 'Gola Bhai', activityLabel: 'Serving Chai & Gola', behavior: 'work', workMode: 'cook_chai', tint: 0xf97316 });
    }

    // 4. Walking & talking couple strolling along the main flower boulevard path!
    this._addNpc(template, { x: cx - 25, z: cz - 0.75, name: 'Sejal', activityLabel: 'Walking & Talking', behavior: 'walk_talk', range: 10, lookSide: 1, bubble: true });
    this._addNpc(template, { x: cx - 25, z: cz + 0.75, name: 'Deepak', activityLabel: 'Walking & Talking', behavior: 'walk_talk', range: 10, lookSide: -1 });

    this.ready = true;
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
    const t = performance.now() * 0.001;
    const distGarden = focusPos ? Math.hypot(focusPos.x - this.cx, focusPos.z - this.cz) : 999;

    // Gentle sway on Gujarati garden swings (Jhulas)
    if (distGarden < 140) {
      for (let i = 0; i < this.swings.length; i++) {
        this.swings[i].pivot.rotation.x = Math.sin(t * 1.45 + this.swings[i].phase) * 0.24;
      }
      // Sparkling fountain water jets
      for (let i = 0; i < this.fountainJets.length; i++) {
        const j = this.fountainJets[i];
        const u = (t * 0.85 + j.phase) % 1;
        const r = u * 2.15;
        j.mesh.position.set(
          this.cx + Math.cos(j.angle) * r,
          this.cy + 3.55 + Math.sin(u * Math.PI) * 1.75 - u * 1.65,
          this.cz + Math.sin(j.angle) * r
        );
      }
      if (this.waterMesh) {
        this.waterMesh.position.y = this.cy + 0.48 + Math.sin(t * 2.2) * 0.015;
      }
    }

    // Kiosk chai steam puffs
    for (let i = 0; i < this.steamEmitters.length; i++) {
      this.steamEmitters[i].update(t, distGarden < 45);
    }

    if (!this.ready || !focusPos) return;
    for (let i = 0; i < this.npcs.length; i++) {
      const n = this.npcs[i];
      const d = Math.hypot(n.x - focusPos.x, n.z - focusPos.z);
      const vis = d < 130;
      n.group.visible = vis;
      if (!vis) continue;
      if (n.bubble) n.bubble.visible = d < 22 && Math.sin(t * 0.9 + n.phase) > -0.35;
      if (d > 65) continue;

      if (n.behavior === 'sitting_chatting') applySeatedDiningPose(n, t, 'chatting');
      else if (n.behavior === 'work') applyWorkActivityPose(n, t, n.workMode);
      else if (n.behavior === 'walk_talk') {
        n.x += n.routeDir * n.speed * dt;
        if (n.x > n.homeX + n.range) n.routeDir = -1;
        else if (n.x < n.homeX - n.range) n.routeDir = 1;
        n.rotY = n.routeDir > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
        n.group.position.set(n.x, n.y, n.z);
        n.group.rotation.y = n.rotY;
        applyWalkingTalkingPose(n, dt, n.speed, n.lookSide);
      } else {
        applyChattingPose(n, t, Math.sin(t * 0.7 + n.phase) > -0.2);
      }
    }
  }
}

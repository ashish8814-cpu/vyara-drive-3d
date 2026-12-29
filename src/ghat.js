// Saputara / Songadh Mountain Ghat Road props & Scenic Valley Viewpoint
// - Continuous W-beam steel safety guardrails & yellow/black parapet bollards along cliff edges
// - Rocky Western Ghats basalt cliff boulders lining the inner uphill side
// - Yellow "HAIRPIN BEND / SLOW DOWN" IRC warning signs & Ghat entry arch
// - Hilltop Saputara Valley Viewpoint parking plateau, gazebo, benches & overlook railing
import * as THREE from 'three';
import { WORLD_CONFIG } from './config.js';
import { SMOOTH_GHAT_ROAD, GHAT_ROAD_POINTS, sampleHeight } from './terrain.js';
import { createHairpinSignTexture, createGhatViewpointSignTexture, createAsphaltTexture } from './textures.js';

export function buildSaputaraGhatExtras(scene, nightMaterials = [], nightLights = []) {
  const grp = new THREE.Group();
  grp.name = 'SaputaraGhatExtras';
  const dummy = new THREE.Object3D();

  const steelMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.72, roughness: 0.36 });
  const postMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.55, roughness: 0.55 });
  const yellowMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.58 });
  const blackMat = new THREE.MeshStandardMaterial({ color: 0x1e2024, roughness: 0.72 });
  const cliffRockMat = new THREE.MeshLambertMaterial({ color: 0x6b6054 });
  const darkRockMat = new THREE.MeshLambertMaterial({ color: 0x4f463e });

  // 1. Continuous steel W-beam safety guardrails + yellow/black concrete bollards along cliff edge
  //    AND rocky basalt cliff wall outcrops on the uphill hillside!
  const railEdgeOffset = 6.75; // Half paved width is 6.4m -> rail hugs shoulder cleanly!
  const guardrailPts = [];
  const railTransforms = [];
  const postTransforms = [];
  const yellowBollards = [];
  const blackBollards = [];
  const cliffRocks = [];

  let seed = 7711;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 1; i < SMOOTH_GHAT_ROAD.length - 1; i++) {
    const pPrev = SMOOTH_GHAT_ROAD[i - 1];
    const p = SMOOTH_GHAT_ROAD[i];
    const pNext = SMOOTH_GHAT_ROAD[i + 1];
    const tx = pNext.x - pPrev.x;
    const tz = pNext.z - pPrev.z;
    const lenXZ = Math.hypot(tx, tz) || 1;
    const ux = tx / lenXZ;
    const uz = tz / lenXZ;
    const rx = -uz;
    const rz = ux;

    // Determine downhill/valley side vs uphill cliff side by sampling 14m out
    const hRight = sampleHeight(p.x + rx * 14, p.z + rz * 14, false);
    const hLeft = sampleHeight(p.x - rx * 14, p.z - rz * 14, false);
    // Keep outer cliff guardrail cleanly on the lower side (and both sides near steep hairpins!)
    const cliffSign = hRight <= hLeft ? 1 : -1;
    const segNext = pNext;
    const segLen = Math.hypot(segNext.x - p.x, segNext.z - p.z) || 1;
    const py = sampleHeight(p.x, p.z, false);
    const ny = sampleHeight(segNext.x, segNext.z, false);
    const midY = (py + ny) * 0.5;
    const pitch = -Math.atan2(ny - py, segLen);
    const yaw = Math.atan2(segNext.x - p.x, segNext.z - p.z);

    // Downhill valley guardrail (every segment)
    const gx = p.x + rx * cliffSign * railEdgeOffset;
    const gz = p.z + rz * cliffSign * railEdgeOffset;
    const nGx = segNext.x + rx * cliffSign * railEdgeOffset;
    const nGz = segNext.z + rz * cliffSign * railEdgeOffset;
    const mx = (gx + nGx) * 0.5;
    const mz = (gz + nGz) * 0.5;
    railTransforms.push({ x: mx, y: midY + 0.72, z: mz, yaw, pitch, len: segLen + 0.35 });
    guardrailPts.push({ x: gx, z: gz, side: cliffSign });

    if (i % 2 === 0) {
      postTransforms.push({ x: gx, y: py + 0.45, z: gz, yaw });
      const bObj = { x: p.x + rx * cliffSign * (railEdgeOffset + 0.45), y: py + 0.5, z: p.z + rz * cliffSign * (railEdgeOffset + 0.45), yaw };
      if ((i / 2) % 2 === 0) yellowBollards.push(bObj);
      else blackBollards.push(bObj);
    }

    // Inner uphill rocky cliff wall boulders (skip highway entry i < 6 and viewpoint pad i > len - 6)
    if (i >= 5 && i <= SMOOTH_GHAT_ROAD.length - 6 && i % 2 === 0) {
      const rockSide = -cliffSign;
      const distOut = 9.2 + rand() * 3.8;
      const rxPos = p.x + rx * rockSide * distOut;
      const rzPos = p.z + rz * rockSide * distOut;
      const scaleX = 2.4 + rand() * 2.8;
      const scaleY = 2.2 + rand() * 3.4;
      const scaleZ = 2.4 + rand() * 2.6;
      const rHoriz = Math.max(scaleX, scaleZ) * 0.88;
      // Sample center + 4 horizontal edges so ZERO boulders float above steep slopes!
      const minEdgeY = Math.min(
        sampleHeight(rxPos, rzPos, false),
        sampleHeight(rxPos + rHoriz, rzPos, false),
        sampleHeight(rxPos - rHoriz, rzPos, false),
        sampleHeight(rxPos, rzPos + rHoriz, false),
        sampleHeight(rxPos, rzPos - rHoriz, false)
      );
      cliffRocks.push({
        x: rxPos,
        y: minEdgeY + scaleY * 0.36, // Embedded ~32% down into lowest slope edge!
        z: rzPos,
        sx: scaleX,
        sy: scaleY,
        sz: scaleZ,
        r: rHoriz,
        minY: minEdgeY - 2.0,
        maxY: minEdgeY + scaleY * 1.45,
        ry: rand() * Math.PI * 2,
        rx: (rand() - 0.5) * 0.25,
        dark: rand() > 0.5,
      });
    }
  }

  // Instanced W-beam guardrail spans
  const railGeo = new THREE.BoxGeometry(0.16, 0.34, 1.0);
  const railInst = new THREE.InstancedMesh(railGeo, steelMat, railTransforms.length);
  railTransforms.forEach((rt, idx) => {
    dummy.position.set(rt.x, rt.y, rt.z);
    dummy.rotation.order = 'YXZ';
    dummy.rotation.set(rt.pitch, rt.yaw, 0);
    dummy.scale.set(1, 1, rt.len);
    dummy.updateMatrix();
    railInst.setMatrixAt(idx, dummy.matrix);
  });
  grp.add(railInst);

  // Instanced guardrail support posts
  const pGeo = new THREE.BoxGeometry(0.16, 0.98, 0.16);
  const postInst = new THREE.InstancedMesh(pGeo, postMat, postTransforms.length);
  postTransforms.forEach((pt, idx) => {
    dummy.position.set(pt.x, pt.y, pt.z);
    dummy.rotation.set(0, pt.yaw, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    postInst.setMatrixAt(idx, dummy.matrix);
  });
  grp.add(postInst);

  // Instanced yellow/black ghat cliff bollards
  const bolGeo = new THREE.BoxGeometry(0.42, 1.0, 0.65);
  const yInst = new THREE.InstancedMesh(bolGeo, yellowMat, yellowBollards.length);
  yellowBollards.forEach((b, idx) => {
    dummy.position.set(b.x, b.y, b.z);
    dummy.rotation.set(0, b.yaw, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    yInst.setMatrixAt(idx, dummy.matrix);
  });
  const bInst = new THREE.InstancedMesh(bolGeo, blackMat, blackBollards.length);
  blackBollards.forEach((b, idx) => {
    dummy.position.set(b.x, b.y, b.z);
    dummy.rotation.set(0, b.yaw, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    bInst.setMatrixAt(idx, dummy.matrix);
  });
  grp.add(yInst, bInst);

  // Instanced faceted Western Ghats basalt cliff boulders (2 tones)
  const rockGeo = new THREE.DodecahedronGeometry(1.0, 0);
  const lightRocks = cliffRocks.filter((r) => !r.dark);
  const darkRocks = cliffRocks.filter((r) => r.dark);
  const placeRocks = (arr, mat) => {
    if (!arr.length) return;
    const inst = new THREE.InstancedMesh(rockGeo, mat, arr.length);
    arr.forEach((r, idx) => {
      dummy.position.set(r.x, r.y, r.z);
      dummy.rotation.set(r.rx, r.ry, 0);
      dummy.scale.set(r.sx, r.sy, r.sz);
      dummy.updateMatrix();
      inst.setMatrixAt(idx, dummy.matrix);
    });
    grp.add(inst);
  };
  placeRocks(lightRocks, cliffRockMat);
  placeRocks(darkRocks, darkRockMat);

  // 2. Yellow "HAIRPIN BEND / SLOW DOWN" IRC warning signs right before each hairpin!
  const addHairpinSign = (ctrlIdx, bendNum, turnLeft) => {
    const p = GHAT_ROAD_POINTS[ctrlIdx];
    const pNext = GHAT_ROAD_POINTS[Math.min(GHAT_ROAD_POINTS.length - 1, ctrlIdx + 1)];
    const tx = pNext.x - p.x;
    const tz = pNext.z - p.z;
    const len = Math.hypot(tx, tz) || 1;
    const ux = tx / len;
    const uz = tz / len;
    const rx = -uz;
    const rz = ux;
    // Place neatly on outside shoulder facing approaching drivers
    const sx = p.x + rx * 7.6;
    const sz = p.z + rz * 7.6;
    const sy = sampleHeight(sx, sz, false);

    const sg = new THREE.Group();
    sg.position.set(sx, sy, sz);
    sg.rotation.y = Math.atan2(-ux, -uz);

    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 3.6, 6), postMat);
    pole.position.y = 1.8;
    const tex = createHairpinSignTexture(bendNum, turnLeft);
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.35,
      emissive: 0x854d0e,
      emissiveMap: tex,
      emissiveIntensity: 0.16,
    });
    nightMaterials.push({ mat, day: 0.12, night: 0.82 });
    const board = new THREE.Mesh(new THREE.BoxGeometry(2.15, 2.15, 0.12), mat);
    board.position.set(0, 3.35, 0.08);
    sg.add(pole, board);
    grp.add(sg);
  };
  addHairpinSign(3, 1, false);
  addHairpinSign(7, 2, true);
  addHairpinSign(10, 3, false);

  // 3. Grand Ghat Entry Signboard at the NH-53 West Branch (-194, 57)
  {
    const ex = -194;
    const ez = 57;
    const ey = sampleHeight(ex, ez, false);
    const eg = new THREE.Group();
    eg.position.set(ex, ey, ez);
    eg.rotation.y = Math.PI * 0.52;
    const p1 = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 5.2, 6), postMat);
    p1.position.set(-3.2, 2.6, 0);
    const p2 = p1.clone();
    p2.position.x = 3.2;
    const tex = createGhatViewpointSignTexture('↑ SAPUTARA GHAT ROAD', '460m CLIMB • 3 HAIRPIN BENDS • USE LOW GEAR');
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.38,
      emissive: 0x064e3b,
      emissiveMap: tex,
      emissiveIntensity: 0.16,
    });
    nightMaterials.push({ mat, day: 0.14, night: 0.85 });
    const board = new THREE.Mesh(new THREE.BoxGeometry(7.2, 2.25, 0.16), mat);
    board.position.set(0, 4.7, 0);
    eg.add(p1, p2, board);
    grp.add(eg);
  }

  // 4. Scenic Saputara Valley Viewpoint & Parking Plateau (-298, -158, y = 40.5)
  const vp = WORLD_CONFIG.landmarks.ghatViewpoint;
  if (vp) {
    const vg = new THREE.Group();
    vg.position.set(vp.x, vp.y, vp.z);

    // Paved hilltop parking terrace circle
    const padTex = createAsphaltTexture();
    padTex.repeat.set(2, 2);
    const padMat = new THREE.MeshStandardMaterial({
      map: padTex,
      color: 0xa6a4a0,
      roughness: 0.92,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(19.2, 20.5, 0.35, 24), padMat);
    pad.position.y = -0.05;
    pad.receiveShadow = true;
    vg.add(pad);

    // Painted white parking bay stripes (generous spacing for Bus, Truck & Cars!)
    const lineMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
    [-6.5, -2.2, 2.2, 6.5].forEach((lx) => {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.04, 7.6), lineMat);
      stripe.position.set(lx, 0.15, 7.8);
      vg.add(stripe);
    });

    // Panoramic East-facing valley overlook safety railing
    const railWoodMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.72 });
    const numPosts = 14;
    for (let i = 0; i <= numPosts; i++) {
      const ang = -Math.PI * 0.42 + (i / numPosts) * (Math.PI * 0.95);
      const rx = Math.cos(ang) * 18.2;
      const rz = Math.sin(ang) * 18.2;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 1.3, 6), postMat);
      post.position.set(rx, 0.65, rz);
      vg.add(post);

      if (i < numPosts) {
        const angNext = -Math.PI * 0.42 + ((i + 1) / numPosts) * (Math.PI * 0.95);
        const nx = Math.cos(angNext) * 18.2;
        const nz = Math.sin(angNext) * 18.2;
        const segLen = Math.hypot(nx - rx, nz - rz);
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, segLen + 0.08), railWoodMat);
        bar.position.set((rx + nx) * 0.5, 1.18, (rz + nz) * 0.5);
        bar.rotation.y = Math.atan2(nx - rx, nz - rz);
        const midBar = bar.clone();
        midBar.position.y = 0.68;
        vg.add(bar, midBar);
      }
    }

    // Wooden Sunset Point Gazebo Pavilion on the scenic valley rim!
    const gazebo = new THREE.Group();
    gazebo.position.set(11.5, 0.12, -3.5);
    const floor = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.4, 0.35, 8), new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.85 }));
    floor.position.y = 0.17;
    gazebo.add(floor);
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 3.6, 6), railWoodMat);
      col.position.set(Math.cos(a) * 3.3, 1.95, Math.sin(a) * 3.3);
      gazebo.add(col);
    }
    const roof = new THREE.Mesh(new THREE.ConeGeometry(4.8, 2.2, 8), new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.72 }));
    roof.position.y = 4.6;
    roof.castShadow = true;
    gazebo.add(roof);

    // Warm night lantern inside Sunset Point gazebo!
    const lanternMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfbbf24, emissiveIntensity: 0.4 });
    nightMaterials.push({ mat: lanternMat, day: 0.25, night: 2.8 });
    const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 8), lanternMat);
    lantern.position.set(0, 3.25, 0);
    gazebo.add(lantern);
    const pt = new THREE.PointLight(0xffd27d, 0, 26, 1.4);
    pt.position.set(0, 3.0, 0);
    gazebo.add(pt);
    nightLights.push({ light: pt, nightIntensity: 6.5 });
    vg.add(gazebo);

    // Viewpoint welcome signboard facing the parking lot
    const sPost1 = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 4.4, 6), postMat);
    sPost1.position.set(5.5, 2.2, -13.5);
    const sPost2 = sPost1.clone();
    sPost2.position.x = 10.5;
    const vTex = createGhatViewpointSignTexture('SAPUTARA VALLEY VIEWPOINT', 'ELEV. 1020m  •  SUNSET POINT & PARKING');
    const vMat = new THREE.MeshStandardMaterial({
      map: vTex,
      roughness: 0.36,
      emissive: 0x064e3b,
      emissiveMap: vTex,
      emissiveIntensity: 0.18,
    });
    nightMaterials.push({ mat: vMat, day: 0.12, night: 0.88 });
    const vBoard = new THREE.Mesh(new THREE.BoxGeometry(5.9, 1.9, 0.16), vMat);
    vBoard.position.set(8.0, 3.85, -13.5);
    vBoard.rotation.y = -0.35;
    vg.add(sPost1, sPost2, vBoard);

    // Wooden overlook benches
    [-2.5, 3.0].forEach((bz) => {
      const bench = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.48, 0.62), railWoodMat);
      bench.position.set(14.0, 0.35, bz);
      bench.rotation.y = Math.PI * 0.5;
      vg.add(bench);
    });

    // Twin warm hilltop streetlamp poles
    [[-10, 12], [11, 10]].forEach(([lx, lz]) => {
      const lPole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 6.2, 6), postMat);
      lPole.position.set(lx, 3.1, lz);
      const lBulb = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), lanternMat);
      lBulb.position.set(lx, 6.25, lz);
      vg.add(lPole, lBulb);
    });

    grp.add(vg);
  }

  scene.add(grp);
  const cliffColliders = cliffRocks.map((r) => ({
    type: 'circle',
    x: r.x,
    z: r.z,
    r: r.r,
    minY: r.minY,
    maxY: r.maxY,
    category: 'rock',
    label: 'ghat_cliff_rock',
  }));
  return { guardrailPts, cliffColliders };
}

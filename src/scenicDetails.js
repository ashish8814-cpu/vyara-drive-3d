// Realistic Roadside Boundaries (Guardrails / White-Yellow Curb Bollards)
// & Multi-Layered Avenue Trees along BOTH sides of the Grand Outer Ring, Flower Blvd & Airport Road!
// Built with InstancedMesh for silky-smooth 60 FPS on mobile APKs (zero external downloads).
import * as THREE from 'three';
import { WORLD_CONFIG } from './config.js';
import {
  sampleHeight,
  SMOOTH_OUTER_RING,
  SMOOTH_GARDEN_ROAD,
  SMOOTH_AIRPORT_ROAD,
  sampleSurface,
} from './terrain.js';

function sampleArcPoints(polyline, stepDist) {
  const out = [];
  let acc = 0;
  for (let i = 0; i < polyline.length - 1; i++) {
    const a = polyline[i];
    const b = polyline[i + 1];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const segLen = Math.hypot(dx, dz) || 1;
    const tx = dx / segLen;
    const tz = dz / segLen;
    const rx = -tz;
    const rz = tx;
    let d = (stepDist - (acc % stepDist)) % stepDist;
    while (d <= segLen) {
      out.push({
        x: a.x + tx * d,
        z: a.z + tz * d,
        tx, tz, rx, rz,
        yaw: Math.atan2(tx, tz),
      });
      d += stepDist;
    }
    acc += segLen;
  }
  return out;
}

export function buildRoadsideBoundariesAndTrees(parentScene, colliders = []) {
  const grp = new THREE.Group();
  grp.name = 'RoadsideBoundariesAndTrees';
  parentScene.add(grp);

  const fg = WORLD_CONFIG.landmarks.flowerGarden;
  const ap = WORLD_CONFIG.landmarks.airport;

  // Helper: skip placing barriers/trees across intersections, garden lawn, airport apron/runway, or NH-53!
  const isClear = (x, z, kind = 'barrier') => {
    const s = sampleSurface(x, z, false);
    if (s.hwDist < 12.2) return false;
    if (s.railDist < 7.5) return false;
    if (s.ghatDist < 9.5) return false;
    if (s.beachRoadDist < 8.0) return false;
    if (fg && Math.max(Math.abs(x - fg.x), Math.abs(z - fg.z)) < 46) return false;
    if (ap && Math.abs(x - ap.x) < 192 && z > 372 && z < 474) return false;
    // Keep junctions open (Flower Blvd/Outer Ring at 306,74 and Outer Ring/Airport at 12,350)
    if (Math.hypot(x - 306, z - 74) < 18) return false;
    if (Math.hypot(x - 12, z - 350) < 16) return false;
    if (Math.hypot(x - 180, z - 74) < 16) return false;
    // Keep river clear
    if (s.height < -0.1) return false;
    // Prevent trees from spawning on top of another road lane!
    if (kind === 'tree' && (s.surface === 'asphalt' || s.surface === 'sand')) return false;
    return true;
  };

  const bollardData = [];
  const railData = [];
  const treeData = [];

  const roads = [
    { pts: SMOOTH_OUTER_RING, halfW: 6.1, railOff: 6.85, treeOff: 10.6, railStep: 9.0, treeStep: 20.0, skipGardenInner: false },
    { pts: SMOOTH_GARDEN_ROAD, halfW: 5.3, railOff: 5.95, treeOff: 10.2, railStep: 10.0, treeStep: 18.0, skipGardenInner: true },
    { pts: SMOOTH_AIRPORT_ROAD, halfW: 5.8, railOff: 6.5, treeOff: 10.4, railStep: 9.0, treeStep: 18.0, skipGardenInner: false },
  ];

  roads.forEach((rd, rIdx) => {
    // 1. Painted Concrete Boundary Curbs & Guardrails along BOTH sides
    const rSamples = sampleArcPoints(rd.pts, rd.railStep);
    rSamples.forEach((pt, idx) => {
      for (const side of [-1, 1]) {
        const bx = pt.x + pt.rx * side * rd.railOff;
        const bz = pt.z + pt.rz * side * rd.railOff;
        if (!isClear(bx, bz, 'barrier')) continue;
        // Skip barriers right where planter boxes sit on Flower Blvd
        if (rd.skipGardenInner && bx > 194 && bx < 306) continue;
        const by = sampleHeight(bx, bz, false);
        bollardData.push({ x: bx, y: by, z: bz, yaw: pt.yaw, yellow: idx % 2 === 0 });
        if (idx < rSamples.length - 1) {
          const mx = bx + pt.tx * (rd.railStep * 0.5);
          const mz = bz + pt.tz * (rd.railStep * 0.5);
          if (isClear(mx, mz, "barrier")) {
            railData.push({ x: mx, y: by + 0.54, z: mz, yaw: pt.yaw, len: rd.railStep + 0.35 });
          }
        }
      }
    });

    // 2. Avenue Shade & Flowering Trees along BOTH sides of every scenic road!
    const tSamples = sampleArcPoints(rd.pts, rd.treeStep);
    tSamples.forEach((pt, idx) => {
      for (const side of [-1, 1]) {
        // Alternate slightly natural offset
        const off = rd.treeOff + ((idx * 3 + rIdx) % 3) * 0.9;
        const tx = pt.x + pt.rx * side * off;
        const tz = pt.z + pt.rz * side * off;
        if (!isClear(tx, tz, 'tree')) continue;
        const ty = sampleHeight(tx, tz, false);
        const s = 0.88 + ((idx * 17 + side * 7 + 100) % 100) / 100 * 0.34;
        // Indian avenue mix: Lush Neem Green, Gulmohar Red-Orange, Amaltas Yellow!
        const kind = (idx * 5 + (side > 0 ? 1 : 0) + rIdx) % 7;
        const crownCol = kind === 0 ? 0xe11d48 : (kind === 3 ? 0xf59e0b : (kind % 2 === 0 ? 0x15803d : 0x228b3b));
        const subCol = kind === 0 ? 0xf97316 : (kind === 3 ? 0xfacc15 : 0x2da146);
        treeData.push({ x: tx, y: ty, z: tz, s, yaw: (idx * 2.1 + side), crownCol, subCol });
        // Register tight trunk collider only!
        colliders.push({ type: 'circle', x: tx, z: tz, r: 0.42 * s });
      }
    });
  });

  const dm = new THREE.Object3D();
  const tmpCol = new THREE.Color();

  // Render Highway Boundary Curb Posts (white & yellow-reflective Indian highway style!)
  if (bollardData.length) {
    const postGeo = new THREE.BoxGeometry(0.32, 0.92, 0.32);
    const postMat = new THREE.MeshStandardMaterial({ roughness: 0.72, metalness: 0.08 });
    const postIM = new THREE.InstancedMesh(postGeo, postMat, bollardData.length);
    const refGeo = new THREE.BoxGeometry(0.36, 0.18, 0.36);
    const refMat = new THREE.MeshBasicMaterial({ color: 0xfde047 });
    const refIM = new THREE.InstancedMesh(refGeo, refMat, bollardData.length);
    bollardData.forEach((b, i) => {
      dm.position.set(b.x, b.y + 0.46, b.z);
      dm.rotation.set(0, b.yaw, 0);
      dm.scale.setScalar(1);
      dm.updateMatrix();
      postIM.setMatrixAt(i, dm.matrix);
      tmpCol.setHex(b.yellow ? 0xfacc15 : 0xf1f5f9);
      postIM.setColorAt(i, tmpCol);
      dm.position.set(b.x, b.y + 0.78, b.z);
      dm.updateMatrix();
      refIM.setMatrixAt(i, dm.matrix);
    });
    postIM.instanceMatrix.needsUpdate = true;
    if (postIM.instanceColor) postIM.instanceColor.needsUpdate = true;
    refIM.instanceMatrix.needsUpdate = true;
    grp.add(postIM, refIM);
  }

  // Render Steel W-Beam Highway Guardrail Bars linking the boundary posts
  if (railData.length) {
    const beamGeo = new THREE.BoxGeometry(0.14, 0.28, 1.0);
    const beamMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.45, metalness: 0.62 });
    const beamIM = new THREE.InstancedMesh(beamGeo, beamMat, railData.length);
    railData.forEach((r, i) => {
      dm.position.set(r.x, r.y, r.z);
      dm.rotation.set(0, r.yaw, 0);
      dm.scale.set(1, 1, r.len);
      dm.updateMatrix();
      beamIM.setMatrixAt(i, dm.matrix);
    });
    beamIM.instanceMatrix.needsUpdate = true;
    grp.add(beamIM);
  }

  // Render Multi-Layered Realistic Avenue Trees (trunk + main canopy + 2 offset sub-puffs = 4 draw calls total!)
  if (treeData.length) {
    const trunkIM = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.22, 0.36, 4.4, 6),
      new THREE.MeshStandardMaterial({ color: 0x5a3a22, roughness: 0.94 }),
      treeData.length
    );
    const cMat = new THREE.MeshStandardMaterial({ roughness: 0.86, metalness: 0.0 });
    const mainGeo = new THREE.DodecahedronGeometry(2.15, 1);
    const puffGeo = new THREE.DodecahedronGeometry(1.55, 0);
    const cMainIM = new THREE.InstancedMesh(mainGeo, cMat, treeData.length);
    const cPuff1IM = new THREE.InstancedMesh(puffGeo, cMat, treeData.length);
    const cPuff2IM = new THREE.InstancedMesh(puffGeo, cMat, treeData.length);

    treeData.forEach((t, i) => {
      dm.position.set(t.x, t.y + 2.1 * t.s, t.z);
      dm.rotation.set(0, t.yaw, 0);
      dm.scale.setScalar(t.s);
      dm.updateMatrix();
      trunkIM.setMatrixAt(i, dm.matrix);

      dm.position.set(t.x, t.y + 5.1 * t.s, t.z);
      dm.scale.set(0.95 * t.s, 0.88 * t.s, 0.95 * t.s);
      dm.updateMatrix();
      cMainIM.setMatrixAt(i, dm.matrix);
      tmpCol.setHex(t.crownCol);
      cMainIM.setColorAt(i, tmpCol);

      const ox1 = Math.cos(t.yaw) * 1.4 * t.s;
      const oz1 = Math.sin(t.yaw) * 1.4 * t.s;
      dm.position.set(t.x + ox1, t.y + 4.45 * t.s, t.z + oz1);
      dm.scale.set(1.0 * t.s, 0.78 * t.s, 1.0 * t.s);
      dm.updateMatrix();
      cPuff1IM.setMatrixAt(i, dm.matrix);
      tmpCol.setHex(t.subCol);
      cPuff1IM.setColorAt(i, tmpCol);

      dm.position.set(t.x - ox1 * 0.9, t.y + 4.7 * t.s, t.z - oz1 * 0.85);
      dm.scale.set(0.95 * t.s, 0.72 * t.s, 0.95 * t.s);
      dm.updateMatrix();
      cPuff2IM.setMatrixAt(i, dm.matrix);
      cPuff2IM.setColorAt(i, tmpCol);
    });
    [trunkIM, cMainIM, cPuff1IM, cPuff2IM].forEach((m) => {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
      m.castShadow = false;
      m.receiveShadow = true;
      grp.add(m);
    });
  }

  return { group: grp, treeCount: treeData.length, bollardCount: bollardData.length };
}

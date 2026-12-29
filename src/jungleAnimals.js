// Articulated Pure Three.js Wild Animal Rigs & Forest Ranger Jeep for Jungle Hill Sanctuary
// Zero external .glb / image / .mp3 downloads — matte family/kid-friendly low-poly silhouettes!
import * as THREE from 'three';

function mat(color, roughness = 0.86, metalness = 0.0) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

export function buildDeerRig() {
  const root = new THREE.Group();
  const coat = mat(0xb5763c);
  const belly = mat(0xf3e5ab);
  const spotMat = mat(0xfef3c7);
  const dark = mat(0x2a1f16);

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.44, 1.08), coat);
  torso.position.set(0, 0.88, 0);
  torso.castShadow = true;
  root.add(torso);

  const under = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.92), belly);
  under.position.set(0, 0.66, 0);
  root.add(under);

  // Signature white spotted deer flanks (Haran)
  [[-0.27, 0.95, 0.24], [-0.27, 0.92, -0.05], [-0.27, 0.96, -0.28], [0.27, 0.94, 0.18], [0.27, 0.91, -0.10], [0.27, 0.95, -0.30]].forEach(([sx, sy, sz]) => {
    const sp = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.07, 0.07), spotMat);
    sp.position.set(sx, sy, sz);
    root.add(sp);
  });

  const neckPivot = new THREE.Group();
  neckPivot.position.set(0, 1.02, 0.46);
  const neck = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.48, 0.24), coat);
  neck.position.set(0, 0.22, 0.10);
  neck.rotation.x = 0.28;
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.42), coat);
  head.position.set(0, 0.46, 0.24);
  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.08, 0.08), dark);
  nose.position.set(0, 0.42, 0.46);
  [-0.12, 0.12].forEach((ex) => {
    const ear = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, 0.09), coat);
    ear.position.set(ex, 0.60, 0.12);
    ear.rotation.z = ex > 0 ? -0.35 : 0.35;
    neckPivot.add(ear);
  });
  neckPivot.add(neck, head, nose);
  root.add(neckPivot);

  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.18, 0.10), belly);
  tail.position.set(0, 0.92, -0.58);
  tail.rotation.x = -0.5;
  root.add(tail);

  const legs = [];
  [[-0.18, 0.66, 0.38], [0.18, 0.66, 0.38], [-0.18, 0.66, -0.38], [0.18, 0.66, -0.38]].forEach(([lx, ly, lz]) => {
    const p = new THREE.Group();
    p.position.set(lx, ly, lz);
    const l = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.66, 0.12), coat);
    l.position.y = -0.33;
    const hoof = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.10, 0.14), dark);
    hoof.position.y = -0.62;
    p.add(l, hoof);
    root.add(p);
    legs.push(p);
  });

  return { root, legs, neckPivot, tail, radius: 0.75, height: 1.5 };
}

export function buildElephantRig() {
  const root = new THREE.Group();
  const skin = mat(0x6b7280, 0.92);
  const tuskMat = mat(0xfefce8, 0.35);

  const torso = new THREE.Mesh(new THREE.BoxGeometry(1.92, 1.58, 3.05), skin);
  torso.position.set(0, 1.88, 0);
  torso.castShadow = true;
  root.add(torso);

  const headPivot = new THREE.Group();
  headPivot.position.set(0, 2.15, 1.48);
  const head = new THREE.Mesh(new THREE.BoxGeometry(1.36, 1.24, 1.15), skin);
  head.position.set(0, 0.12, 0.32);
  head.castShadow = true;
  headPivot.add(head);

  // Flapping ears
  const earL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.08, 0.84), skin);
  earL.position.set(0.84, 0.14, 0.10);
  const earR = earL.clone();
  earR.position.x = -0.84;
  headPivot.add(earL, earR);

  // Swaying trunk
  const trunkPivot = new THREE.Group();
  trunkPivot.position.set(0, -0.22, 0.86);
  const trunk1 = new THREE.Mesh(new THREE.BoxGeometry(0.38, 1.05, 0.38), skin);
  trunk1.position.set(0, -0.45, 0.12);
  trunk1.rotation.x = -0.22;
  const trunk2 = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.65, 0.28), skin);
  trunk2.position.set(0, -1.12, 0.28);
  trunk2.rotation.x = 0.28;
  trunkPivot.add(trunk1, trunk2);
  headPivot.add(trunkPivot);

  // White tusks
  [-0.36, 0.36].forEach((tx) => {
    const tusk = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.10, 0.72, 6).rotateX(Math.PI * 0.38), tuskMat);
    tusk.position.set(tx, -0.28, 0.92);
    headPivot.add(tusk);
  });
  root.add(headPivot);

  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.85, 0.14), skin);
  tail.position.set(0, 1.65, -1.58);
  tail.rotation.x = -0.18;
  root.add(tail);

  const legs = [];
  [[-0.68, 1.24, 1.02], [0.68, 1.24, 1.02], [-0.68, 1.24, -1.02], [0.68, 1.24, -1.02]].forEach(([lx, ly, lz]) => {
    const p = new THREE.Group();
    p.position.set(lx, ly, lz);
    const l = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.33, 1.24, 8), skin);
    l.position.y = -0.62;
    l.castShadow = true;
    p.add(l);
    root.add(p);
    legs.push(p);
  });

  return { root, legs, neckPivot: headPivot, trunkPivot, earL, earR, tail, radius: 2.0, height: 3.1 };
}

export function buildPeacockRig() {
  const root = new THREE.Group();
  const blue = mat(0x1d4ed8, 0.45, 0.2);
  const teal = mat(0x0d9488, 0.38, 0.25);
  const gold = mat(0xfacc15, 0.45);
  const dark = mat(0x111827);

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.26, 0.50), blue);
  body.position.set(0, 0.46, 0);
  root.add(body);

  const neckPivot = new THREE.Group();
  neckPivot.position.set(0, 0.52, 0.22);
  const neck = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.36, 0.11), blue);
  neck.position.set(0, 0.18, 0.05);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.13, 0.20), blue);
  head.position.set(0, 0.38, 0.10);
  const beak = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 0.12), gold);
  beak.position.set(0, 0.36, 0.24);
  neckPivot.add(neck, head, beak);
  root.add(neckPivot);

  // Shimmering fanned tail feathers (Mor!)
  const fanPivot = new THREE.Group();
  fanPivot.position.set(0, 0.50, -0.22);
  const fan = new THREE.Mesh(
    new THREE.CircleGeometry(0.68, 12, 0, Math.PI).rotateY(0),
    new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.35, metalness: 0.3, side: THREE.DoubleSide })
  );
  fan.position.set(0, 0.05, -0.04);
  fanPivot.add(fan);
  [-0.36, 0, 0.36].forEach((ox, idx) => {
    const eye = new THREE.Mesh(new THREE.CircleGeometry(0.08, 8), idx === 1 ? gold : teal);
    eye.position.set(ox, 0.36 + (idx === 1 ? 0.12 : 0), -0.02);
    fanPivot.add(eye);
  });
  root.add(fanPivot);

  const legs = [];
  [-0.08, 0.08].forEach((lx) => {
    const p = new THREE.Group();
    p.position.set(lx, 0.34, 0);
    const l = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.34, 0.04), dark);
    l.position.y = -0.17;
    p.add(l);
    root.add(p);
    legs.push(p);
  });

  return { root, legs, neckPivot, fanPivot, radius: 0.42, height: 1.05 };
}

export function buildMonkeyRig() {
  const root = new THREE.Group();
  const fur = mat(0x7c4a2d, 0.9);
  const face = mat(0xd8a882, 0.85);

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.36, 0.38), fur);
  body.position.set(0, 0.38, 0);
  body.rotation.x = 0.25;
  const neckPivot = new THREE.Group();
  neckPivot.position.set(0, 0.54, 0.16);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.24), fur);
  head.position.set(0, 0.08, 0.05);
  const muzzle = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.08), face);
  muzzle.position.set(0, 0.05, 0.17);
  neckPivot.add(head, muzzle);
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.58), fur);
  tail.position.set(0, 0.32, -0.36);
  tail.rotation.x = 0.52;
  root.add(body, neckPivot, tail);

  const legs = [];
  [[-0.12, 0.26, 0.14], [0.12, 0.26, 0.14], [-0.12, 0.26, -0.14], [0.12, 0.26, -0.14]].forEach(([lx, ly, lz]) => {
    const p = new THREE.Group();
    p.position.set(lx, ly, lz);
    const l = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.26, 0.08), fur);
    l.position.y = -0.13;
    p.add(l);
    root.add(p);
    legs.push(p);
  });

  return { root, legs, neckPivot, tail, radius: 0.40, height: 0.75 };
}

export function buildGaurRig() {
  const root = new THREE.Group();
  const coat = mat(0x27201c, 0.92);
  const sock = mat(0xe5e7eb, 0.88);
  const hornMat = mat(0xd6c7a1, 0.48);

  const torso = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.94, 1.98), coat);
  torso.position.set(0, 1.12, 0);
  torso.castShadow = true;
  const hump = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.32, 0.86), coat);
  hump.position.set(0, 1.60, 0.36);
  root.add(torso, hump);

  const neckPivot = new THREE.Group();
  neckPivot.position.set(0, 1.28, 0.96);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.54, 0.62), coat);
  head.position.set(0, 0.02, 0.26);
  [-0.36, 0.36].forEach((hx) => {
    const horn = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.09, 0.09), hornMat);
    horn.position.set(hx, 0.24, 0.16);
    horn.rotation.z = hx > 0 ? 0.5 : -0.5;
    neckPivot.add(horn);
  });
  neckPivot.add(head);
  root.add(neckPivot);

  const legs = [];
  [[-0.36, 0.76, 0.66], [0.36, 0.76, 0.66], [-0.36, 0.76, -0.66], [0.36, 0.76, -0.66]].forEach(([lx, ly, lz]) => {
    const p = new THREE.Group();
    p.position.set(lx, ly, lz);
    const l = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.52, 0.24), coat);
    l.position.y = -0.26;
    const s = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.26, 0.25), sock);
    s.position.y = -0.62;
    p.add(l, s);
    root.add(p);
    legs.push(p);
  });

  return { root, legs, neckPivot, radius: 0.92, height: 1.75 };
}

export function buildBigCatRig(isLeopard = false) {
  const root = new THREE.Group();
  const baseHex = isLeopard ? 0xe0a938 : 0xea6a12;
  const fur = mat(baseHex, 0.84);
  const markMat = mat(0x181410, 0.88);
  const belly = mat(0xfef3c7, 0.88);

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.52, 1.56), fur);
  torso.position.set(0, 0.76, 0);
  torso.castShadow = true;
  const under = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.14, 1.32), belly);
  under.position.set(0, 0.50, 0);
  root.add(torso, under);

  // Tiger stripes or Leopard spots!
  [-0.42, -0.14, 0.14, 0.42].forEach((sz) => {
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(0.61, isLeopard ? 0.12 : 0.38, isLeopard ? 0.12 : 0.09),
      markMat
    );
    stripe.position.set(0, isLeopard ? 0.80 : 0.78, sz);
    root.add(stripe);
  });

  const neckPivot = new THREE.Group();
  neckPivot.position.set(0, 0.84, 0.78);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.38, 0.48), fur);
  head.position.set(0, 0.06, 0.22);
  [-0.16, 0.16].forEach((ex) => {
    const ear = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 0.07), fur);
    ear.position.set(ex, 0.28, 0.12);
    neckPivot.add(ear);
  });
  neckPivot.add(head);
  root.add(neckPivot);

  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.10, 0.86), fur);
  tail.position.set(0, 0.72, -1.08);
  tail.rotation.x = 0.28;
  root.add(tail);

  const legs = [];
  [[-0.20, 0.56, 0.54], [0.20, 0.56, 0.54], [-0.20, 0.56, -0.54], [0.20, 0.56, -0.54]].forEach(([lx, ly, lz]) => {
    const p = new THREE.Group();
    p.position.set(lx, ly, lz);
    const l = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.56, 0.16), fur);
    l.position.y = -0.28;
    p.add(l);
    root.add(p);
    legs.push(p);
  });

  return { root, legs, neckPivot, tail, radius: 0.88, height: 1.25 };
}

export function buildFlappingBird() {
  const g = new THREE.Group();
  const wingMat = mat(0x1f2937, 0.8);
  const wingL = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.05, 0.24), wingMat);
  wingL.position.x = 0.38;
  const wingR = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.05, 0.24), wingMat);
  wingR.position.x = -0.38;
  g.add(wingL, wingR);
  return { root: g, wingL, wingR };
}

export function buildRangerJeepMesh() {
  const g = new THREE.Group();
  const olive = mat(0x365314, 0.45, 0.25);
  const dark = mat(0x1f2937, 0.78);
  const canvasMat = mat(0xd6c7a1, 0.88);
  const glass = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.14, metalness: 0.65, transparent: true, opacity: 0.7 });
  const headMat = new THREE.MeshStandardMaterial({ color: 0xfefce8, emissive: 0xfff3c4, emissiveIntensity: 0.9 });
  const tailMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, emissive: 0xef4444, emissiveIntensity: 0.8 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.84, 3.95), olive);
  body.position.set(0, 0.82, 0);
  body.castShadow = true;
  const hood = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.22, 1.35), olive);
  hood.position.set(0, 1.24, 1.15);
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(1.80, 0.82, 2.25), canvasMat);
  canopy.position.set(0, 1.62, -0.58);
  canopy.castShadow = true;
  const wind = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.56, 0.08), glass);
  wind.position.set(0, 1.54, 0.58);
  const bumper = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.22, 0.20), dark);
  bumper.position.set(0, 0.46, 2.02);
  const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.12, 0.16, 8), new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: 0.85 }));
  beacon.position.set(0, 2.10, 0.20);
  const spare = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.24, 10).rotateX(Math.PI / 2), dark);
  spare.position.set(0, 1.0, -2.06);
  g.add(body, hood, canopy, wind, bumper, beacon, spare);

  [-0.68, 0.68].forEach((lx) => {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.18, 0.06), headMat);
    hl.position.set(lx, 0.90, 1.98);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.22, 0.06), tailMat);
    tl.position.set(lx, 0.86, -1.98);
    g.add(hl, tl);
  });

  const spinWheels = [];
  [[-0.92, 0.42, 1.24], [0.92, 0.42, 1.24], [-0.92, 0.42, -1.24], [0.92, 0.42, -1.24]].forEach(([x, y, z]) => {
    const w = new THREE.Group();
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.28, 12).rotateZ(Math.PI / 2), dark);
    w.add(tire);
    w.position.set(x, y, z);
    g.add(w);
    spinWheels.push({ mesh: w, r: 0.42 });
  });

  return { mesh: g, spinWheels, halfWidth: 0.96, halfLength: 2.02, height: 2.18 };
}

export function buildBoarRig() {
  const root = new THREE.Group();
  const coat = mat(0x3f2e21, 0.94);
  const tusk = mat(0xfef3c7, 0.4);
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.46, 1.02), coat);
  torso.position.set(0, 0.56, 0);
  torso.castShadow = true;
  const neckPivot = new THREE.Group();
  neckPivot.position.set(0, 0.56, 0.48);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.34, 0.44), coat);
  head.position.set(0, -0.02, 0.16);
  const snout = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 0.22), mat(0x291e16, 0.9));
  snout.position.set(0, -0.08, 0.42);
  [-0.14, 0.14].forEach((tx) => {
    const tk = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.12, 0.05), tusk);
    tk.position.set(tx, -0.04, 0.44);
    neckPivot.add(tk);
  });
  neckPivot.add(head, snout);
  const legs = [];
  [[-0.18, 0.40, 0.34], [0.18, 0.40, 0.34], [-0.18, 0.40, -0.34], [0.18, 0.40, -0.34]].forEach(([lx, ly, lz]) => {
    const p = new THREE.Group(); p.position.set(lx, ly, lz);
    const l = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.40, 0.12), coat); l.position.y = -0.20;
    p.add(l); root.add(p); legs.push(p);
  });
  root.add(torso, neckPivot);
  return { root, legs, neckPivot, radius: 0.72, height: 0.95 };
}

export function buildNilgaiRig() {
  const root = new THREE.Group();
  const coat = mat(0x64748b, 0.88);
  const white = mat(0xf1f5f9, 0.9);
  const dark = mat(0x1e293b, 0.9);
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.62, 1.48), coat);
  torso.position.set(0, 1.15, 0);
  torso.castShadow = true;
  const neckPivot = new THREE.Group();
  neckPivot.position.set(0, 1.28, 0.64);
  const neck = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.66, 0.32), coat);
  neck.position.set(0, 0.32, 0.12);
  neck.rotation.x = 0.28;
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.24, 0.46), coat);
  head.position.set(0, 0.64, 0.28);
  [-0.08, 0.08].forEach((hx) => {
    const horn = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.04, 0.22, 6), dark);
    horn.position.set(hx, 0.80, 0.18);
    neckPivot.add(horn);
  });
  neckPivot.add(neck, head);
  const legs = [];
  [[-0.24, 0.86, 0.52], [0.24, 0.86, 0.52], [-0.24, 0.86, -0.52], [0.24, 0.86, -0.52]].forEach(([lx, ly, lz]) => {
    const p = new THREE.Group(); p.position.set(lx, ly, lz);
    const l = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.62, 0.14), coat); l.position.y = -0.31;
    const sock = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.24, 0.15), white); sock.position.y = -0.74;
    p.add(l, sock); root.add(p); legs.push(p);
  });
  root.add(torso, neckPivot);
  return { root, legs, neckPivot, radius: 0.78, height: 1.9 };
}

export function buildFoxRig() {
  const root = new THREE.Group();
  const fur = mat(0xc2410c, 0.86);
  const tip = mat(0xfefce8, 0.9);
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.28, 0.76), fur);
  torso.position.set(0, 0.44, 0);
  const neckPivot = new THREE.Group();
  neckPivot.position.set(0, 0.52, 0.34);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.20, 0.28), fur);
  head.position.set(0, 0.04, 0.12);
  const snout = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.10, 0.20), fur);
  snout.position.set(0, -0.02, 0.30);
  [-0.08, 0.08].forEach((ex) => {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.14, 4), fur);
    ear.position.set(ex, 0.18, 0.06);
    neckPivot.add(ear);
  });
  neckPivot.add(head, snout);
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.52), fur);
  tail.position.set(0, 0.42, -0.58);
  tail.rotation.x = 0.2;
  const tailTip = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.13, 0.16), tip);
  tailTip.position.set(0, 0.37, -0.84);
  const legs = [];
  [[-0.12, 0.32, 0.26], [0.12, 0.32, 0.26], [-0.12, 0.32, -0.26], [0.12, 0.32, -0.26]].forEach(([lx, ly, lz]) => {
    const p = new THREE.Group(); p.position.set(lx, ly, lz);
    const l = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.32, 0.08), fur); l.position.y = -0.16;
    p.add(l); root.add(p); legs.push(p);
  });
  root.add(torso, neckPivot, tail, tailTip);
  return { root, legs, neckPivot, tail, radius: 0.48, height: 0.72 };
}

export function buildDuckRig() {
  const root = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.20, 0.46), mat(0x92400e, 0.8));
  body.position.set(0, 0.14, 0);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.20), mat(0x166534, 0.4));
  head.position.set(0, 0.30, 0.20);
  const bill = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.06, 0.14), mat(0xfacc15, 0.4));
  bill.position.set(0, 0.26, 0.34);
  root.add(body, head, bill);
  return { root, radius: 0.32, height: 0.42 };
}

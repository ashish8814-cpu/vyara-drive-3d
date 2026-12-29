// High-detail Procedural 3D Vehicles with visible lifted suspension, cockpit interiors, IND plates & rally details
import * as THREE from 'three';
import { createTireTreadTexture, createLicensePlateTexture } from './textures.js';
import { loadVehicleGLB, loadCachedNpcTemplate, REMOTE_MODEL_URLS, LOCAL_MODEL_URLS } from './modelLoader.js';
import { createUnderglowMesh, createSpoilerMesh } from './garage.js';
import { getGarageItem } from './garageConfig.js';
import { makeMotorcycleMesh, upgradeAnchorWithGLBRider } from './twoWheelers.js';

const VEHICLE_GLB_CONFIG = {
  sterrato: {
    url: REMOTE_MODEL_URLS.ferrari,
    facingOffsetY: Math.PI, // Three.js ferrari.glb faces -Z; rotate 180° to face +Z forward
    bodyLift: 0.14,         // Lifted off-road clearance for Indian speed breakers & dirt tracks!
    paintColor: 0xdc1414,   // Glossy Rosso Corsa Ferrari Red
  },
};

let sharedTreadTex = null;
function getTreadTexture() {
  if (!sharedTreadTex) sharedTreadTex = createTireTreadTexture();
  return sharedTreadTex;
}

function addPlate(body, text, isCommercial, zPos, yPos, isFront) {
  const tex = createLicensePlateTexture(text, isCommercial);
  const plateMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.32, metalness: 0.1 });
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.14, 0.03), plateMat);
  plate.position.set(0, yPos, zPos);
  if (!isFront) plate.rotation.y = Math.PI;
  body.add(plate);
}

function addInterior(body, width, zCenter, floorY, seatColor = 0x27272a, isSUV = false) {
  const seatMat = new THREE.MeshStandardMaterial({ color: seatColor, roughness: 0.85 });
  const dashMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.72 });
  const accentMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.45 });

  // Dashboard + center console
  const dash = new THREE.Mesh(new THREE.BoxGeometry(width * 0.72, 0.24, 0.42), dashMat);
  dash.position.set(0, floorY + 0.24, zCenter + 0.56);
  body.add(dash);

  const consoleMesh = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.2, 0.9), dashMat);
  consoleMesh.position.set(0, floorY + 0.12, zCenter + 0.05);
  body.add(consoleMesh);

  // Two sculpted front seats + headrests
  [-0.36, 0.36].forEach((sx) => {
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.1, 0.44), seatMat);
    base.position.set(sx, floorY + 0.08, zCenter - 0.1);
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.48, 0.1), seatMat);
    back.position.set(sx, floorY + 0.32, zCenter - 0.28);
    back.rotation.x = -0.18;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.09), seatMat);
    head.position.set(sx, floorY + 0.6, zCenter - 0.34);
    body.add(base, back, head);
  });

  if (isSUV) {
    // Rear bench seat
    const bench = new THREE.Mesh(new THREE.BoxGeometry(width * 0.72, 0.12, 0.42), seatMat);
    bench.position.set(0, floorY + 0.1, zCenter - 0.85);
    const rBack = new THREE.Mesh(new THREE.BoxGeometry(width * 0.72, 0.42, 0.12), seatMat);
    rBack.position.set(0, floorY + 0.32, zCenter - 1.05);
    body.add(bench, rBack);
  }

  // Authentic Indian Right-Hand Drive (RHD) steering wheel on driver's RIGHT (-X)!
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.022, 8, 16), dashMat);
  wheel.position.set(-0.36, floorY + 0.36, zCenter + 0.35);
  wheel.rotation.x = -0.35;
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.04, 8).rotateX(Math.PI / 2), accentMat);
  hub.position.set(-0.36, floorY + 0.36, zCenter + 0.35);
  body.add(wheel, hub);
}

function addMirror(body, xSide, yPos, zPos, paintMat, trimMat) {
  const sign = Math.sign(xSide);
  const stalk = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.04, 0.05), trimMat);
  stalk.position.set(xSide - sign * 0.06, yPos - 0.02, zPos);
  const housing = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.14), paintMat);
  housing.position.set(xSide + sign * 0.04, yPos, zPos);
  const glass = new THREE.Mesh(
    new THREE.PlaneGeometry(0.17, 0.085),
    new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.08, metalness: 0.95 })
  );
  glass.position.set(xSide + sign * 0.04, yPos, zPos - 0.072);
  glass.rotation.y = Math.PI;
  body.add(stalk, housing, glass);
}

function makeWheelAssembly(spec, isFront) {
  const { wheelRadius: r, wheelWidth: w } = spec.dimensions;
  const pivot = new THREE.Group();
  const spin = new THREE.Group();
  pivot.add(spin);

  // Chunky off-road or sporty tire cylinder with rounded sidewall shoulders
  const tireGeo = new THREE.CylinderGeometry(r, r, w, 20);
  tireGeo.rotateZ(Math.PI / 2);
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x202328,
    map: getTreadTexture(),
    roughness: spec.id === 'gtcoupe' ? 0.65 : 0.88,
    metalness: 0.04,
  });
  const tire = new THREE.Mesh(tireGeo, tireMat);
  tire.castShadow = true;
  spin.add(tire);

  // Sidewall beadlock / raised rim lip
  const rimRadius = spec.id === 'gtcoupe' ? r * 0.68 : r * 0.54;
  const beadGeo = new THREE.TorusGeometry(rimRadius + 0.015, 0.022, 6, 18);
  beadGeo.rotateY(Math.PI / 2);
  const beadMat = new THREE.MeshStandardMaterial({
    color: spec.id === 'sterrato' ? 0x1e2228 : 0x64748b,
    roughness: 0.35,
    metalness: 0.78,
  });
  [-w * 0.49, w * 0.49].forEach((sideX) => {
    const bead = new THREE.Mesh(beadGeo, beadMat);
    bead.position.x = sideX;
    spin.add(bead);
  });

  // Metallic wheel barrel & center disc
  const rimGeo = new THREE.CylinderGeometry(rimRadius, rimRadius, w * 0.94, 16);
  rimGeo.rotateZ(Math.PI / 2);
  const rimMat = new THREE.MeshStandardMaterial({
    color: spec.wheelColor,
    roughness: 0.25,
    metalness: 0.82,
  });
  const rim = new THREE.Mesh(rimGeo, rimMat);
  spin.add(rim);

  // Deep multi-spoke rally / GT spokes
  const spokeMat = new THREE.MeshStandardMaterial({ color: spec.wheelColor, roughness: 0.22, metalness: 0.86 });
  const spokeCount = spec.id === 'thar' ? 5 : spec.id === 'gtcoupe' ? 8 : 6;
  for (let i = 0; i < spokeCount; i++) {
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(w + 0.036, rimRadius * 1.72, 0.048), spokeMat);
    spoke.rotation.x = (i / spokeCount) * Math.PI;
    spin.add(spoke);
  }

  // Lug nuts ring + center cap
  const hubMat = new THREE.MeshStandardMaterial({ color: 0x181a1e, roughness: 0.45, metalness: 0.75 });
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(rimRadius * 0.28, rimRadius * 0.28, w + 0.055, 10).rotateZ(Math.PI / 2), hubMat);
  spin.add(hub);

  const lugGeo = new THREE.CylinderGeometry(0.016, 0.016, w + 0.06, 6).rotateZ(Math.PI / 2);
  const lugMat = new THREE.MeshStandardMaterial({ color: 0xd4d8de, metalness: 0.9, roughness: 0.2 });
  for (let l = 0; l < 5; l++) {
    const a = (l / 5) * Math.PI * 2;
    const lug = new THREE.Mesh(lugGeo, lugMat);
    lug.position.set(0, Math.sin(a) * rimRadius * 0.36, Math.cos(a) * rimRadius * 0.36);
    spin.add(lug);
  }

  // Drilled brake rotor + painted performance caliper
  const caliperMat = new THREE.MeshStandardMaterial({
    color: spec.id === 'sterrato' ? 0xf59e0b : spec.id === 'gtcoupe' ? 0xef4444 : 0x52525b,
    roughness: 0.36,
    metalness: 0.25,
  });
  const caliper = new THREE.Mesh(new THREE.BoxGeometry(w * 0.58, r * 0.34, r * 0.22), caliperMat);
  caliper.position.set(0, r * 0.16, isFront ? -r * 0.28 : r * 0.28);
  pivot.add(caliper);

  // Visible suspension strut / coil-over spring + remote reservoir canister!
  const strutHeight = spec.dimensions.rideHeight + 0.34;
  const strutGroup = new THREE.Group();

  const damper = new THREE.Mesh(
    new THREE.CylinderGeometry(0.038, 0.044, strutHeight, 8),
    new THREE.MeshStandardMaterial({ color: 0x1e2228, metalness: 0.72, roughness: 0.3 })
  );
  damper.position.y = strutHeight * 0.5;
  strutGroup.add(damper);

  // Remote piggyback shock reservoir (signature rally supercar / off-road detail!)
  if (spec.id !== 'gtcoupe') {
    const res = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.032, 0.22, 8),
      new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.7, roughness: 0.28 })
    );
    res.position.set(0, strutHeight * 0.62, 0.075);
    strutGroup.add(res);
  }

  const coilColor = spec.id === 'sterrato' ? 0xea580c : spec.id === 'thar' ? 0xd97706 : 0x2563eb;
  const coilMat = new THREE.MeshStandardMaterial({ color: coilColor, metalness: 0.38, roughness: 0.38 });
  for (let c = 0; c < 5; c++) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.015, 6, 12), coilMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = strutHeight * (0.24 + c * 0.115);
    strutGroup.add(ring);
  }

  return { pivot, spin, strutGroup };
}

export function buildVehicleModel(spec) {
  if (spec.isTwoWheeler) {
    const root = new THREE.Group();
    const body = new THREE.Group();
    root.add(body);

    const headlightMat = new THREE.MeshStandardMaterial({
      color: 0xfefce8,
      emissive: 0xfff3c4,
      emissiveIntensity: 0.95,
      roughness: 0.1,
    });
    const brakeLightMat = new THREE.MeshStandardMaterial({
      color: 0x991b1b,
      emissive: 0xef4444,
      emissiveIntensity: 0.45,
      roughness: 0.18,
    });

    const bikeBuilt = makeMotorcycleMesh(headlightMat, brakeLightMat, spec.color, {
      sportStyle: true,
      hasRider: true,
      helmetColor: 0x111827,
      riderTint: 0x1e293b,
      rimColor: spec.wheelColor,
      isPlayer: true,
    });
    body.add(bikeBuilt.mesh);
    // Replace internal brakeMat ref with our shared live material so main.js brakeIntensity works directly!
    bikeBuilt.mesh.traverse((child) => {
      if (child.isMesh && child.material === bikeBuilt.brakeMat) {
        child.material = brakeLightMat;
      }
    });

    // Asynchronously upgrade rider to the cached realistic human GLB
    loadCachedNpcTemplate(LOCAL_MODEL_URLS.player, 1.72).then((tpl) => {
      if (tpl && bikeBuilt.riderAnchor) {
        upgradeAnchorWithGLBRider(bikeBuilt.riderAnchor, tpl, {
          helmetColor: 0x111827,
          clothingTint: 0x2563eb,
          isScooty: false,
        });
      }
    }).catch(() => {});

    // Forward headlight beam cone + real SpotLight for night riding
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xfff4c2,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    const beam = new THREE.Mesh(new THREE.ConeGeometry(2.6, 18, 12, 1, true).rotateX(Math.PI * 0.5), beamMat);
    beam.position.set(0, 0.72, 10.0);
    body.add(beam);

    const headSpot = new THREE.SpotLight(0xfff2cf, 0, 48, Math.PI * 0.22, 0.55, 1.35);
    headSpot.position.set(0, 0.88, 0.95);
    const spotTarget = new THREE.Object3D();
    spotTarget.position.set(0, -0.35, 18);
    body.add(headSpot, spotTarget);
    headSpot.target = spotTarget;

    // Contact shadow hugging road under bike
    const blobGeo = new THREE.PlaneGeometry(1.5, 2.7).rotateX(-Math.PI / 2);
    const bc = document.createElement('canvas');
    bc.width = 64; bc.height = 64;
    const bctx = bc.getContext('2d');
    const bg = bctx.createRadialGradient(32, 32, 6, 32, 32, 32);
    bg.addColorStop(0, 'rgba(0,0,0,0.82)');
    bg.addColorStop(0.65, 'rgba(0,0,0,0.34)');
    bg.addColorStop(1, 'rgba(0,0,0,0)');
    bctx.fillStyle = bg; bctx.fillRect(0, 0, 64, 64);
    const contactShadow = new THREE.Mesh(blobGeo, new THREE.MeshBasicMaterial({
      map: new THREE.CanvasTexture(bc), transparent: true, depthWrite: false,
    }));
    contactShadow.position.y = 0.06;
    root.add(contactShadow);

    const underglow = createUnderglowMesh(1.15, 2.35);
    root.add(underglow.mesh);

    const basePaint = spec.color;
    const vehicleObj = {
      root,
      body,
      wheels: [],
      armAnchors: [],
      proceduralBodyChildren: [],
      bikeForkPivot: bikeBuilt.forkPivot,
      bikeSpinWheels: bikeBuilt.spinWheels,
      riderMesh: bikeBuilt.riderAnchor,
      currentLean: 0,
      headlightMat,
      brakeLightMat,
      glbHeadlightMats: [],
      glbBrakeLightMats: [],
      glbPaintMat: null,
      glbGlassMat: null,
      glbRimMats: [],
      glbPaintBaseRoughness: 0.22,
      glbLoaded: false,
      beamMat,
      headSpot,
      contactShadow,
      underglow,
      spoilerGroup: new THREE.Group(),
      targetStanceY: 0,
      currentStanceY: 0,
      neonMode: 'off',
      lastLoadout: null,
      damageTotal: 0,
      applyDamageVisuals: () => {},
      applyCustomization: (loadout) => {
        if (!loadout) return;
        vehicleObj.lastLoadout = { ...loadout };
        const paintItem = getGarageItem('paint', loadout.paint);
        const finishItem = getGarageItem('finish', loadout.finish);
        const neonItem = getGarageItem('neon', loadout.neon);
        const paintHex = paintItem?.color !== null && paintItem?.color !== undefined ? paintItem.color : basePaint;
        const isMatte = finishItem?.id === 'matte';
        if (bikeBuilt.paintMat) {
          bikeBuilt.paintMat.color.setHex(paintHex);
          bikeBuilt.paintMat.metalness = isMatte ? 0.0 : 0.62;
          bikeBuilt.paintMat.roughness = isMatte ? 0.84 : 0.22;
          if ('clearcoat' in bikeBuilt.paintMat) bikeBuilt.paintMat.clearcoat = isMatte ? 0 : 0.9;
          bikeBuilt.paintMat.needsUpdate = true;
        }
        if (!neonItem || neonItem.color === null) {
          underglow.mesh.visible = false;
          vehicleObj.neonMode = 'off';
        } else {
          underglow.mesh.visible = true;
          if (neonItem.color === 'rgb') vehicleObj.neonMode = 'rgb';
          else { vehicleObj.neonMode = 'solid'; underglow.mat.color.setHex(neonItem.color); }
        }
      },
      updateUnderglow: (timeSec, groundAvg) => {
        if (!underglow.mesh.visible) return;
        underglow.mesh.position.y = groundAvg + 0.09;
        if (vehicleObj.neonMode === 'rgb') underglow.mat.color.setHSL((timeSec * 0.28) % 1, 1.0, 0.56);
        underglow.mat.opacity = 0.68 + Math.sin(timeSec * 3.2) * 0.12;
      },
      spec,
    };
    return vehicleObj;
  }

  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const { length, width, wheelBase, trackWidth, wheelRadius } = spec.dimensions;
  const halfWB = wheelBase * 0.5;
  const halfTW = trackWidth * 0.5;

  const paintMat = new THREE.MeshPhysicalMaterial({
    color: spec.color,
    roughness: spec.id === 'thar' ? 0.40 : 0.20,
    metalness: spec.id === 'thar' ? 0.28 : 0.70,
    clearcoat: spec.id === 'thar' ? 0.35 : 1.0,
    clearcoatRoughness: 0.05,
    envMapIntensity: 1.55,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: spec.accentColor,
    roughness: 0.56,
    metalness: 0.28,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0d1b2a,
    roughness: 0.04,
    metalness: 0.25,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.56,
    envMapIntensity: 1.75,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xd8dce2,
    roughness: 0.14,
    metalness: 0.94,
  });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfefce8,
    emissive: 0xfff3c4,
    emissiveIntensity: 0.95,
    roughness: 0.1,
  });
  const drlMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
  const brakeLightMat = new THREE.MeshStandardMaterial({
    color: 0x991b1b,
    emissive: 0xef4444,
    emissiveIntensity: 0.45,
    roughness: 0.18,
  });
  const mudflapMat = new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.92 });
  const wiperMat = new THREE.MeshStandardMaterial({ color: 0x111317, roughness: 0.7 });

  // Undercarriage skid plate / frame
  const skidMat = new THREE.MeshStandardMaterial({ color: 0x2c3038, metalness: 0.6, roughness: 0.48 });
  const underbody = new THREE.Mesh(
    new THREE.BoxGeometry(width * 0.78, 0.14, length * 0.84),
    skidMat
  );
  underbody.position.set(0, 0.08, 0);
  body.add(underbody);

  const armMat = new THREE.MeshStandardMaterial({ color: 0x3b4048, metalness: 0.68, roughness: 0.42 });
  const armAnchors = [];

  if (spec.id === 'sterrato') {
    // === 1. SMOOTH BEVELED SUPERCAR FALLBACK (used only if remote Ferrari GLB fails) ===
    const curve = new THREE.Shape();
    curve.moveTo(-2.12, 0.14);
    curve.lineTo(-2.18, 0.48);
    curve.quadraticCurveTo(-2.05, 0.68, -1.55, 0.64);
    curve.quadraticCurveTo(-0.78, 0.68, -0.35, 0.96);
    curve.lineTo(0.42, 0.95);
    curve.quadraticCurveTo(0.95, 0.64, 1.48, 0.46);
    curve.quadraticCurveTo(2.12, 0.34, 2.22, 0.16);
    curve.lineTo(2.04, 0.10);
    curve.lineTo(-2.12, 0.14);
    const hullGeo = new THREE.ExtrudeGeometry(curve, {
      depth: width - 0.24,
      bevelEnabled: true,
      bevelThickness: 0.12,
      bevelSize: 0.06,
      bevelSegments: 4,
      curveSegments: 10,
    });
    hullGeo.translate(0, 0, -(width - 0.24) * 0.5);
    hullGeo.rotateY(-Math.PI / 2);
    const lowerHull = new THREE.Mesh(hullGeo, paintMat);
    lowerHull.castShadow = true;
    lowerHull.receiveShadow = true;
    body.add(lowerHull);

    // Sculpted side rocker skirts & intakes
    [-width * 0.505, width * 0.505].forEach((sx) => {
      const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.10, 1.95), trimMat);
      skirt.position.set(sx, 0.18, 0);
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.20), trimMat);
      handle.position.set(sx, 0.46, -0.15);
      const intake = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.20, 0.62), trimMat);
      intake.position.set(sx, 0.40, -0.62);
      body.add(skirt, handle, intake);
    });

    // Subtle hood heat-extractor vents
    [-0.36, 0.36].forEach((vx) => {
      const vent = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.03, 0.40), trimMat);
      vent.position.set(vx, 0.52, 1.25);
      vent.rotation.x = 0.22;
      body.add(vent);
    });

    // Signature matte-black rally front skid plate & bumper intake grille
    const frontSkid = new THREE.Mesh(new THREE.BoxGeometry(width * 0.80, 0.14, 0.42), trimMat);
    frontSkid.position.set(0, 0.16, length * 0.45);
    frontSkid.rotation.x = -0.35;
    const frontGrille = new THREE.Mesh(new THREE.BoxGeometry(width * 0.70, 0.16, 0.08), trimMat);
    frontGrille.position.set(0, 0.26, length * 0.47);
    body.add(frontSkid, frontGrille);

    // Wide bolted off-road fender flares + rear rally mudflaps!
    const flareGeo = new THREE.BoxGeometry(0.26, 0.36, 1.12);
    [[-halfTW - 0.12, halfWB], [halfTW + 0.12, halfWB], [-halfTW - 0.12, -halfWB], [halfTW + 0.12, -halfWB]].forEach(([fx, fz]) => {
      const flare = new THREE.Mesh(flareGeo, trimMat);
      flare.position.set(fx, 0.36, fz);
      body.add(flare);
      if (fz < 0) {
        const flap = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.34, 0.03), mudflapMat);
        flap.position.set(Math.sign(fx) * halfTW, 0.08, fz - 0.54);
        flap.rotation.x = 0.12;
        body.add(flap);
      }
    });

    // Interior cockpit visible through tinted glass!
    addInterior(body, width, 0.0, 0.36, 0x262626, false);

    // Translucent wrap-around cockpit glass + crisp roof pillars
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(width * 0.76, 0.46, 0.06), glassMat);
    windshield.position.set(0, 0.74, 0.88);
    windshield.rotation.x = -0.78;
    const sideGlass = new THREE.Mesh(new THREE.BoxGeometry(width * 0.78, 0.38, 1.38), glassMat);
    sideGlass.position.set(0, 0.74, -0.02);
    body.add(windshield, sideGlass);

    // A/B/C pillars
    [-width * 0.38, width * 0.38].forEach((px) => {
      const aPillar = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.52, 0.07), trimMat);
      aPillar.position.set(px, 0.76, 0.82);
      aPillar.rotation.x = -0.78;
      const cPillar = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.46, 0.22), paintMat);
      cPillar.position.set(px, 0.75, -0.72);
      cPillar.rotation.x = 0.52;
      body.add(aPillar, cPillar);
    });

    // Windshield wiper blades
    [-0.24, 0.18].forEach((wx) => {
      const wiper = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.02, 0.025), wiperMat);
      wiper.position.set(wx, 0.61, 1.02);
      wiper.rotation.z = 0.14;
      body.add(wiper);
    });

    // Roof panel + iconic Sterrato ROOF AIR SCOOP + carbon roof rails
    const roof = new THREE.Mesh(new THREE.BoxGeometry(width * 0.74, 0.09, 1.24), paintMat);
    roof.position.set(0, 0.96, -0.06);
    roof.castShadow = true;
    const scoop = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.18, 0.72), trimMat);
    scoop.position.set(0, 1.07, -0.22);
    const scoopIn = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.11, 0.05), new THREE.MeshBasicMaterial({ color: 0x09090b }));
    scoopIn.position.set(0, 1.07, 0.14);
    body.add(roof, scoop, scoopIn);
    [-0.56, 0.56].forEach((rx) => {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.07, 1.12), trimMat);
      rail.position.set(rx, 1.04, -0.06);
      body.add(rail);
    });

    // Engine deck slats + rear ducktail lip + shark fin antenna
    const deck = new THREE.Mesh(new THREE.BoxGeometry(width * 0.86, 0.22, 1.18), trimMat);
    deck.position.set(0, 0.62, -1.42);
    deck.rotation.x = -0.16;
    body.add(deck);
    for (let s = 0; s < 4; s++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(width * 0.62, 0.035, 0.08), chromeMat);
      slat.position.set(0, 0.71 - s * 0.035, -1.06 - s * 0.22);
      body.add(slat);
    }

    // Aggressive rear diffuser fins + dual chrome exhaust tips
    const diffuser = new THREE.Mesh(new THREE.BoxGeometry(width * 0.92, 0.26, 0.34), trimMat);
    diffuser.position.set(0, 0.22, -length * 0.46);
    body.add(diffuser);
    [-0.72, -0.24, 0.24, 0.72].forEach((fx) => {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.22, 0.28), trimMat);
      fin.position.set(fx, 0.2, -length * 0.48);
      body.add(fin);
    });
    [-0.45, 0.45].forEach((ex) => {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.3, 12).rotateX(Math.PI / 2), chromeMat);
      pipe.position.set(ex, 0.24, -length * 0.485);
      const inner = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.32, 10).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x050505 }));
      inner.position.set(ex, 0.24, -length * 0.49);
      body.add(pipe, inner);
    });

    // Twin front LED Rally Light Bar pods + sleek Y-style headlights & DRLs
    [-0.36, 0.36].forEach((lx) => {
      const pod = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.14), trimMat);
      pod.position.set(lx, 0.44, length * 0.49);
      const lens = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.09, 0.04), headlightMat);
      lens.position.set(lx, 0.44, length * 0.50 + 0.06);
      body.add(pod, lens);
    });
    [-0.68, 0.68].forEach((lx) => {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.10, 0.16), headlightMat);
      hl.position.set(lx, 0.44, length * 0.45);
      const drl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.025, 0.04), drlMat);
      drl.position.set(lx, 0.49, length * 0.49);
      body.add(hl, drl);
    });

    // Wide taillight bar + center brake glow strip
    const tailBar = new THREE.Mesh(new THREE.BoxGeometry(width * 0.84, 0.10, 0.08), brakeLightMat);
    tailBar.position.set(0, 0.50, -length * 0.47);
    const chmsl = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.04, 0.06), brakeLightMat);
    chmsl.position.set(0, 0.99, -0.68);
    body.add(tailBar, chmsl);

    addMirror(body, -width * 0.50, 0.68, 0.60, paintMat, trimMat);
    addMirror(body, width * 0.50, 0.68, 0.60, paintMat, trimMat);
    addPlate(body, 'GJ 26 ST 9999', false, length * 0.495, 0.25, true);
    addPlate(body, 'GJ 26 ST 9999', false, -length * 0.492, 0.395, false);
  } else if (spec.id === 'thar') {
    // === 2. RUGGED INDIAN 4x4 SUV (BOXY OFF-ROAD BEAST) ===
    const lowerBody = new THREE.Mesh(new THREE.BoxGeometry(width, 0.72, length * 0.90), paintMat);
    lowerBody.position.set(0, 0.52, -0.05);
    lowerBody.castShadow = true;
    lowerBody.receiveShadow = true;
    body.add(lowerBody);

    // Muscular flat hood with latches & scoop
    const hood = new THREE.Mesh(new THREE.BoxGeometry(width * 0.88, 0.28, 1.38), paintMat);
    hood.position.set(0, 0.88, 1.18);
    hood.castShadow = true;
    body.add(hood);
    [-0.78, 0.78].forEach((lx) => {
      const latch = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.14, 0.08), trimMat);
      latch.position.set(lx, 0.92, 1.62);
      body.add(latch);
    });

    // Cockpit interior visible through clear tinted windows!
    addInterior(body, width, 0.05, 0.64, 0x3f2e21, true);

    // Matte-black hardtop roof + crisp structural frame & windows
    const hardRoof = new THREE.Mesh(new THREE.BoxGeometry(width * 0.94, 0.12, 2.38), trimMat);
    hardRoof.position.set(0, 1.56, -0.62);
    hardRoof.castShadow = true;
    body.add(hardRoof);

    // Side & rear pillars
    [[-0.86, 0.54], [0.86, 0.54], [-0.86, -0.46], [0.86, -0.46], [-0.86, -1.72], [0.86, -1.72]].forEach(([px, pz]) => {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.68, 0.12), trimMat);
      pillar.position.set(px, 1.24, pz);
      body.add(pillar);
    });

    const frontGlass = new THREE.Mesh(new THREE.BoxGeometry(width * 0.82, 0.56, 0.06), glassMat);
    frontGlass.position.set(0, 1.24, 0.55);
    frontGlass.rotation.x = -0.14;
    const sideGlass = new THREE.Mesh(new THREE.BoxGeometry(width * 0.88, 0.52, 2.12), glassMat);
    sideGlass.position.set(0, 1.24, -0.62);
    body.add(frontGlass, sideGlass);

    // Windshield wipers
    [-0.32, 0.22].forEach((wx) => {
      const w = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.025, 0.03), wiperMat);
      w.position.set(wx, 1.0, 0.60);
      w.rotation.z = 0.08;
      body.add(w);
    });

    // Heavy-duty steel front bumper + bull bar + round fog lamps + red recovery shackles!
    const frontBump = new THREE.Mesh(new THREE.BoxGeometry(width * 1.06, 0.28, 0.34), trimMat);
    frontBump.position.set(0, 0.26, length * 0.46);
    const bullBar = new THREE.Mesh(new THREE.BoxGeometry(width * 0.52, 0.36, 0.14), trimMat);
    bullBar.position.set(0, 0.54, length * 0.50);
    const rearBump = new THREE.Mesh(new THREE.BoxGeometry(width * 1.06, 0.26, 0.28), trimMat);
    rearBump.position.set(0, 0.26, -length * 0.46);
    body.add(frontBump, bullBar, rearBump);

    const shackleMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.35, metalness: 0.6 });
    [-0.45, 0.45].forEach((sx) => {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.02, 6, 10), shackleMat);
      ring.position.set(sx, 0.24, length * 0.52);
      const fog = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.06, 10).rotateX(Math.PI / 2), headlightMat);
      fog.position.set(sx * 1.55, 0.32, length * 0.53);
      body.add(ring, fog);
    });

    // Side foot steps + external door hinges & handles
    [-width * 0.52, width * 0.52].forEach((sx) => {
      const step = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.08, 1.72), trimMat);
      step.position.set(sx, 0.12, -0.1);
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 0.18), trimMat);
      handle.position.set(sx, 0.78, -0.35);
      body.add(step, handle);
    });

    // Squared fender flares + heavy-duty mudflaps
    [[-halfTW - 0.11, halfWB], [halfTW + 0.11, halfWB], [-halfTW - 0.11, -halfWB], [halfTW + 0.11, -halfWB]].forEach(([fx, fz]) => {
      const flare = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.26, 1.12), trimMat);
      flare.position.set(fx, 0.58, fz);
      body.add(flare);
      if (fz < 0) {
        const flap = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.38, 0.03), mudflapMat);
        flap.position.set(Math.sign(fx) * halfTW, 0.18, fz - 0.55);
        body.add(flap);
      }
    });

    // Iconic 7-slot grille + round LED headlamps
    const grille = new THREE.Mesh(new THREE.BoxGeometry(width * 0.56, 0.44, 0.1), trimMat);
    grille.position.set(0, 0.72, length * 0.44);
    body.add(grille);
    for (let s = -3; s <= 3; s++) {
      const slot = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.34, 0.13), paintMat);
      slot.position.set(s * 0.14, 0.72, length * 0.445);
      body.add(slot);
    }
    [-0.64, 0.64].forEach((lx) => {
      const hl = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.09, 16).rotateX(Math.PI / 2), headlightMat);
      hl.position.set(lx, 0.74, length * 0.44);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.018, 6, 18), drlMat);
      ring.position.set(lx, 0.74, length * 0.455);
      body.add(hl, ring);
    });

    // Rear full-size spare tire + alloy rim center + red jerrycan & roof LED bar!
    const spareTire = new THREE.Mesh(
      new THREE.CylinderGeometry(wheelRadius * 0.94, wheelRadius * 0.94, 0.32, 18).rotateX(Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: 0x1e2024, map: getTreadTexture(), roughness: 0.9 })
    );
    spareTire.position.set(0, 0.96, -length * 0.48 - 0.14);
    spareTire.castShadow = true;
    const spareRim = new THREE.Mesh(
      new THREE.CylinderGeometry(wheelRadius * 0.46, wheelRadius * 0.46, 0.34, 12).rotateX(Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: 0x3f434a, metalness: 0.7, roughness: 0.3 })
    );
    spareRim.position.copy(spareTire.position);
    body.add(spareTire, spareRim);

    // Roof rack with off-road LED bar, expedition case & red jerrycan!
    const rack = new THREE.Mesh(new THREE.BoxGeometry(width * 0.80, 0.12, 1.95), trimMat);
    rack.position.set(0, 1.66, -0.66);
    const ledBar = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.09, 0.1), headlightMat);
    ledBar.position.set(0, 1.67, 0.38);
    const crate = new THREE.Mesh(
      new THREE.BoxGeometry(0.85, 0.28, 0.65),
      new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.78 })
    );
    crate.position.set(-0.28, 1.84, -0.85);
    const jerry = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.32, 0.42),
      new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.45 })
    );
    jerry.position.set(0.46, 1.85, -0.85);
    const snorkel = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.15, 0.14), trimMat);
    snorkel.position.set(-width * 0.50, 1.18, 0.52);
    body.add(rack, ledBar, crate, jerry, snorkel);

    [-0.78, 0.78].forEach((tx) => {
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.3, 0.08), brakeLightMat);
      tl.position.set(tx, 0.70, -length * 0.48);
      body.add(tl);
    });

    addMirror(body, -width * 0.50, 1.12, 0.58, trimMat, trimMat);
    addMirror(body, width * 0.50, 1.12, 0.58, trimMat, trimMat);
    addPlate(body, 'GJ 05 TH 4444', false, length * 0.535, 0.26, true);
    addPlate(body, 'GJ 05 TH 4444', false, -length * 0.505, 0.26, false);
  } else {
    // === 3. STREET SPORTS COUPE (LOW, WIDE, HIGH TOP SPEED) ===
    const lowerHull = new THREE.Mesh(new THREE.BoxGeometry(width, 0.44, length * 0.95), paintMat);
    lowerHull.position.set(0, 0.32, 0);
    lowerHull.castShadow = true;
    lowerHull.receiveShadow = true;
    body.add(lowerHull);

    // Long sculpted hood with aggressive crease lines
    const hood = new THREE.Mesh(new THREE.BoxGeometry(width * 0.94, 0.22, 1.72), paintMat);
    hood.position.set(0, 0.48, 1.24);
    hood.rotation.x = 0.14;
    hood.castShadow = true;
    body.add(hood);

    addInterior(body, width, -0.1, 0.34, 0x7c2d12, false);

    // Low fastback translucent cabin + A/C pillars + roof
    const frontWin = new THREE.Mesh(new THREE.BoxGeometry(width * 0.76, 0.44, 0.06), glassMat);
    frontWin.position.set(0, 0.71, 0.66);
    frontWin.rotation.x = -0.82;
    const sideGlass = new THREE.Mesh(new THREE.BoxGeometry(width * 0.80, 0.36, 1.48), glassMat);
    sideGlass.position.set(0, 0.71, -0.16);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(width * 0.74, 0.08, 1.15), paintMat);
    roof.position.set(0, 0.93, -0.26);
    body.add(frontWin, sideGlass, roof);

    [-width * 0.38, width * 0.38].forEach((px) => {
      const aP = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.46, 0.06), trimMat);
      aP.position.set(px, 0.72, 0.64);
      aP.rotation.x = -0.82;
      body.add(aP);
    });

    // Carbon splitter + side skirts + dive canards
    const splitter = new THREE.Mesh(new THREE.BoxGeometry(width * 1.04, 0.07, 0.36), trimMat);
    splitter.position.set(0, 0.12, length * 0.485);
    body.add(splitter);
    [-width * 0.50, width * 0.50].forEach((sx) => {
      const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.10, 2.2), trimMat);
      skirt.position.set(sx, 0.13, 0);
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.22), chromeMat);
      handle.position.set(sx + Math.sign(sx) * 0.01, 0.48, -0.12);
      body.add(skirt, handle);
    });

    // Sleek swan-neck GT Rear Wing
    const wing = new THREE.Mesh(new THREE.BoxGeometry(width * 0.98, 0.06, 0.40), trimMat);
    wing.position.set(0, 0.86, -length * 0.43);
    wing.rotation.x = 0.12;
    [-0.58, 0.58].forEach((px) => {
      const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.34, 0.18), trimMat);
      pylon.position.set(px, 0.69, -length * 0.43);
      body.add(pylon);
    });
    [-width * 0.49, width * 0.49].forEach((ep) => {
      const endplate = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.24, 0.46), paintMat);
      endplate.position.set(ep, 0.84, -length * 0.43);
      body.add(endplate);
    });
    body.add(wing);

    // Quad chrome exhausts + diffuser strakes
    [-0.52, -0.34, 0.34, 0.52].forEach((ex) => {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.26, 10).rotateX(Math.PI / 2), chromeMat);
      pipe.position.set(ex, 0.20, -length * 0.485);
      body.add(pipe);
    });

    [-0.70, 0.70].forEach((lx) => {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.10, 0.14), headlightMat);
      hl.position.set(lx, 0.40, length * 0.47);
      const drl = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.024, 0.04), drlMat);
      drl.position.set(lx, 0.46, length * 0.495);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.12, 0.08), brakeLightMat);
      tl.position.set(lx, 0.46, -length * 0.48);
      body.add(hl, drl, tl);
    });

    addMirror(body, -width * 0.50, 0.68, 0.62, trimMat, trimMat);
    addMirror(body, width * 0.50, 0.68, 0.62, trimMat, trimMat);
    addPlate(body, 'DL 01 GT 7777', false, length * 0.49, 0.24, true);
    addPlate(body, 'DL 01 GT 7777', false, -length * 0.49, 0.36, false);
  }

  // Snapshot procedural chassis meshes so an async GLB model can cleanly replace them
  // while keeping dynamic headlight beams, SpotLight, and crash dent overlays intact.
  const proceduralBodyChildren = body.children.slice();

  // Subtle translucent headlight glow cones for Night driving!
  const beamGeo = new THREE.ConeGeometry(2.6, 16, 14, 1, true);
  beamGeo.rotateX(-Math.PI / 2);
  beamGeo.translate(0, 0, 8);
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xfff3c4,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
  [-0.65, 0.65].forEach((bx) => {
    const cone = new THREE.Mesh(beamGeo, beamMat);
    cone.position.set(bx, spec.id === 'thar' ? 0.68 : 0.42, length * 0.48);
    cone.rotation.x = 0.08;
    body.add(cone);
  });

  // Real dynamic SpotLight projecting forward at night
  const headSpot = new THREE.SpotLight(0xfff2cf, 0, 58, Math.PI * 0.24, 0.55, 1.35);
  headSpot.position.set(0, spec.id === 'thar' ? 0.85 : 0.62, length * 0.48);
  const spotTarget = new THREE.Object3D();
  spotTarget.position.set(0, -0.5, length * 0.48 + 20);
  body.add(headSpot, spotTarget);
  headSpot.target = spotTarget;

  // Build 4 articulated wheels & suspension control arms
  const wheelDefs = [
    { name: 'FL', x: halfTW, z: halfWB, isFront: true },
    { name: 'FR', x: -halfTW, z: halfWB, isFront: true },
    { name: 'RL', x: halfTW, z: -halfWB, isFront: false },
    { name: 'RR', x: -halfTW, z: -halfWB, isFront: false },
  ];

  const wheels = wheelDefs.map((def) => {
    const asm = makeWheelAssembly(spec, def.isFront);
    asm.pivot.position.set(def.x, wheelRadius, def.z);
    root.add(asm.pivot);

    asm.strutGroup.position.set(def.x * 0.86, wheelRadius, def.z);
    root.add(asm.strutGroup);

    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.055, 0.14), armMat);
    root.add(arm);
    armAnchors.push({ arm, def });

    return { ...asm, ...def };
  });

  // Heavy grounded Ambient Occlusion (AO) contact shadow directly beneath the car chassis
  const blobGeo = new THREE.PlaneGeometry(width * 1.48, length * 1.24);
  blobGeo.rotateX(-Math.PI / 2);
  const blobCanvas = document.createElement('canvas');
  blobCanvas.width = 128;
  blobCanvas.height = 128;
  const bctx = blobCanvas.getContext('2d');
  const grad = bctx.createRadialGradient(64, 64, 14, 64, 64, 64);
  grad.addColorStop(0, 'rgba(0,0,0,0.86)');
  grad.addColorStop(0.52, 'rgba(0,0,0,0.58)');
  grad.addColorStop(0.78, 'rgba(0,0,0,0.22)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  bctx.fillStyle = grad;
  bctx.fillRect(0, 0, 128, 128);
  const blobTex = new THREE.CanvasTexture(blobCanvas);
  const blobMat = new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false });
  const contactShadow = new THREE.Mesh(blobGeo, blobMat);
  contactShadow.position.y = 0.08;
  root.add(contactShadow);

  // === REALISTIC ACCIDENT DENT / SCRATCH / CRUMPLE SYSTEM ===
  // Procedural crinkled dent & scuff CanvasTexture (shared across zones)
  const dentCanvas = document.createElement('canvas');
  dentCanvas.width = 128;
  dentCanvas.height = 128;
  const dctx = dentCanvas.getContext('2d');
  dctx.clearRect(0, 0, 128, 128);
  // Dark crumpled center depression
  const dg = dctx.createRadialGradient(64, 64, 4, 64, 64, 58);
  dg.addColorStop(0, 'rgba(18, 20, 24, 0.88)');
  dg.addColorStop(0.45, 'rgba(42, 44, 50, 0.65)');
  dg.addColorStop(0.75, 'rgba(120, 124, 130, 0.25)');
  dg.addColorStop(1, 'rgba(0, 0, 0, 0)');
  dctx.fillStyle = dg;
  dctx.fillRect(0, 0, 128, 128);
  // Bare-metal scratch lines radiating outward
  dctx.strokeStyle = 'rgba(220, 224, 232, 0.78)';
  dctx.lineWidth = 2;
  for (let s = 0; s < 14; s++) {
    const a = Math.random() * Math.PI * 2;
    const r0 = 8 + Math.random() * 14;
    const r1 = 30 + Math.random() * 28;
    dctx.beginPath();
    dctx.moveTo(64 + Math.cos(a) * r0, 64 + Math.sin(a) * r0);
    dctx.lineTo(64 + Math.cos(a) * r1, 64 + Math.sin(a) * r1);
    dctx.stroke();
  }
  const dentTex = new THREE.CanvasTexture(dentCanvas);
  const dentMat = new THREE.MeshBasicMaterial({ map: dentTex, transparent: true, opacity: 0.9, depthWrite: false });
  const crumpleMat = new THREE.MeshStandardMaterial({ color: 0x2a2d32, roughness: 0.82, metalness: 0.48 });

  const makeDentZone = (w, h, px, py, pz, rx, ry, rz) => {
    const grp = new THREE.Group();
    grp.position.set(px, py, pz);
    grp.rotation.set(rx, ry, rz);
    const decal = new THREE.Mesh(new THREE.PlaneGeometry(w, h), dentMat);
    grp.add(decal);
    // Subtle crumpled metallic crease wedge pushing outward/inward
    const crease = new THREE.Mesh(new THREE.BoxGeometry(w * 0.65, h * 0.22, 0.08), crumpleMat);
    crease.rotation.z = 0.24;
    crease.position.z = -0.02;
    grp.add(crease);
    grp.visible = false;
    body.add(grp);
    return grp;
  };

  const frontY = spec.id === 'thar' ? 0.62 : 0.42;
  const rearY = spec.id === 'thar' ? 0.68 : 0.44;
  const sideY = spec.id === 'thar' ? 0.66 : 0.39;
  const dentZones = {
    front: makeDentZone(width * 0.62, 0.46, 0, frontY, length * 0.50 + 0.02, 0, 0, 0.08),
    hood: makeDentZone(width * 0.58, 0.95, 0.08, spec.id === 'thar' ? 1.04 : 0.59, 1.32, -Math.PI * 0.5 + 0.16, 0, -0.14),
    rear: makeDentZone(width * 0.62, 0.42, 0, rearY, -length * 0.50 - 0.02, 0, Math.PI, -0.08),
    left: makeDentZone(1.15, 0.44, width * 0.515, sideY, 0.12, 0, Math.PI * 0.5, 0.06),
    right: makeDentZone(1.15, 0.44, -width * 0.515, sideY, 0.12, 0, -Math.PI * 0.5, -0.06),
  };

  // Hanging crooked bumper trim that pops loose on heavy front/rear crashes!
  const looseBumperF = new THREE.Mesh(new THREE.BoxGeometry(width * 0.72, 0.12, 0.14), trimMat);
  looseBumperF.position.set(0.06, 0.22, length * 0.51);
  looseBumperF.rotation.z = -0.14;
  looseBumperF.rotation.y = 0.08;
  looseBumperF.visible = false;
  body.add(looseBumperF);

  const looseBumperR = new THREE.Mesh(new THREE.BoxGeometry(width * 0.68, 0.12, 0.12), trimMat);
  looseBumperR.position.set(-0.08, 0.22, -length * 0.51);
  looseBumperR.rotation.z = 0.15;
  looseBumperR.visible = false;
  body.add(looseBumperR);

  // Lightweight additive-blended radial gradient neon plane under chassis
  const underglow = createUnderglowMesh(width, length);
  root.add(underglow.mesh);

  // Lightweight Sport GT Wing spoiler (fitted to sports cars/SUV, hidden on trucks/buses)
  const spoilerGroup = createSpoilerMesh(spec);
  body.add(spoilerGroup);

  // Collect procedural alloy rim materials for non-destructive recoloring
  const procRimMats = [];
  wheels.forEach((w) => {
    if (w.rimMat) procRimMats.push(w.rimMat);
    if (w.spokeMat) procRimMats.push(w.spokeMat);
  });

  // Base finish defaults for Stock restoration
  const basePaintColor = spec.color;
  const baseRimColor = spec.wheelColor;
  const baseGlossRough = spec.id === 'thar' ? 0.40 : 0.20;
  const baseGlossMetal = spec.id === 'thar' ? 0.28 : 0.70;
  const baseGlossClear = spec.id === 'thar' ? 0.35 : 1.0;

  const applyDamageVisuals = (dmgState) => {
    const f = dmgState.front || 0;
    const r = dmgState.rear || 0;
    const l = dmgState.left || 0;
    const rt = dmgState.right || 0;
    const total = dmgState.total || 0;

    dentZones.front.visible = f > 0.08;
    dentZones.front.scale.setScalar(0.65 + Math.min(1, f) * 0.55);
    dentZones.hood.visible = f > 0.22;
    dentZones.hood.scale.setScalar(0.7 + Math.min(1, f) * 0.5);
    dentZones.hood.rotation.x = -Math.PI * 0.5 + 0.16 - f * 0.24; // crumpled hood visibly lifts!

    dentZones.rear.visible = r > 0.08;
    dentZones.rear.scale.setScalar(0.65 + Math.min(1, r) * 0.55);

    dentZones.left.visible = l > 0.08;
    dentZones.left.scale.setScalar(0.65 + Math.min(1, l) * 0.55);

    dentZones.right.visible = rt > 0.08;
    dentZones.right.scale.setScalar(0.65 + Math.min(1, rt) * 0.55);

    looseBumperF.visible = f > 0.48;
    looseBumperR.visible = r > 0.48;

    vehicleObj.damageTotal = total;
    if (vehicleObj.lastLoadout) {
      vehicleObj.applyCustomization(vehicleObj.lastLoadout, total);
    } else {
      paintMat.roughness = (spec.id === 'thar' ? 0.44 : 0.22) + total * 0.34;
      if (vehicleObj.glbPaintMat) {
        vehicleObj.glbPaintMat.roughness = (vehicleObj.glbPaintBaseRoughness ?? 0.16) + total * 0.38;
      }
    }
    // Slight chassis skew on severe collision
    body.userData.twistZ = (l - rt) * 0.025;
  };

  const applyCustomization = (loadout, damageTotal = vehicleObj.damageTotal || 0) => {
    if (!loadout) return;
    vehicleObj.lastLoadout = { ...loadout };
    vehicleObj.damageTotal = damageTotal;

    const paintItem = getGarageItem('paint', loadout.paint);
    const finishItem = getGarageItem('finish', loadout.finish);
    const neonItem = getGarageItem('neon', loadout.neon);
    const stanceItem = getGarageItem('stance', loadout.stance);
    const rimItem = getGarageItem('rims', loadout.rims);
    const tintItem = getGarageItem('tint', loadout.tint);
    const spoilerItem = getGarageItem('spoiler', loadout.spoiler);

    const paintHex = paintItem?.color !== null && paintItem?.color !== undefined ? paintItem.color : basePaintColor;
    const isMatte = finishItem?.id === 'matte';

    // Apply Paint Colour & Finish (Glossy vs Matte) to both procedural & GLB Ferrari materials
    const applyPaintMat = (m, bRough, bMetal, bClear) => {
      if (!m) return;
      if (m.color) m.color.setHex(paintHex);
      if (isMatte) {
        m.metalness = 0.0;
        m.roughness = Math.min(1, 0.84 + damageTotal * 0.12);
        if ('clearcoat' in m) m.clearcoat = 0.0;
        if ('clearcoatRoughness' in m) m.clearcoatRoughness = 0.8;
        if ('envMapIntensity' in m) m.envMapIntensity = 0.48;
      } else {
        m.metalness = bMetal;
        m.roughness = Math.min(0.95, bRough + damageTotal * 0.34);
        if ('clearcoat' in m) m.clearcoat = bClear;
        if ('clearcoatRoughness' in m) m.clearcoatRoughness = 0.04;
        if ('envMapIntensity' in m) m.envMapIntensity = 1.65;
      }
      m.needsUpdate = true;
    };
    applyPaintMat(paintMat, baseGlossRough, baseGlossMetal, baseGlossClear);
    applyPaintMat(vehicleObj.glbPaintMat, vehicleObj.glbPaintBaseRoughness ?? 0.2, 0.7, 1.0);

    // Apply Window Tint (Clear / Light Smoke / Dark Limo)
    const tintHex = tintItem?.color ?? 0x1e3a52;
    const tintOpacity = tintItem?.opacity ?? 0.42;
    [glassMat, vehicleObj.glbGlassMat].forEach((gm) => {
      if (!gm) return;
      if (gm.color) gm.color.setHex(tintHex);
      gm.opacity = tintOpacity;
      gm.needsUpdate = true;
    });

    // Apply Alloy Rim Colour (non-destructive; never touches tires/brakes!)
    const targetRimHex = rimItem?.color !== null && rimItem?.color !== undefined ? rimItem.color : baseRimColor;
    procRimMats.forEach((rm) => {
      if (rm?.color) rm.color.setHex(targetRimHex);
    });
    if (vehicleObj.glbRimMats?.length) {
      vehicleObj.glbRimMats.forEach((rm) => {
        if (!rm?.color) return;
        rm.color.setHex(
          rimItem?.color !== null && rimItem?.color !== undefined
            ? rimItem.color
            : (rm.userData.baseColorHex ?? 0xd4d8de)
        );
      });
    }

    // Apply Underglow Neon
    if (!neonItem || neonItem.color === null) {
      underglow.mesh.visible = false;
      vehicleObj.neonMode = 'off';
    } else {
      underglow.mesh.visible = true;
      if (neonItem.color === 'rgb') {
        vehicleObj.neonMode = 'rgb';
      } else {
        vehicleObj.neonMode = 'solid';
        underglow.mat.color.setHex(neonItem.color);
      }
    }

    // Apply Stance / Suspension Height Target (smoothly lerped on body only; wheels stay grounded!)
    vehicleObj.targetStanceY = stanceItem?.offsetY ?? 0;

    // Apply Rear Spoiler (Sport GT Wing)
    spoilerGroup.visible = spoilerItem?.id === 'gt_wing' && !spec.isTraffic;
  };

  const updateUnderglow = (timeSec, groundAvg) => {
    if (!underglow.mesh.visible) return;
    underglow.mesh.position.y = groundAvg + 0.11;
    if (vehicleObj.neonMode === 'rgb') {
      const hue = (timeSec * 0.28) % 1;
      underglow.mat.color.setHSL(hue, 1.0, 0.56);
    }
    underglow.mat.opacity = 0.68 + Math.sin(timeSec * 3.2) * 0.12;
  };

  const vehicleObj = {
    root,
    body,
    wheels,
    armAnchors,
    proceduralBodyChildren,
    headlightMat,
    brakeLightMat,
    glbHeadlightMats: [],
    glbBrakeLightMats: [],
    glbPaintMat: null,
    glbGlassMat: null,
    glbRimMats: [],
    glbPaintBaseRoughness: 0.16,
    glbLoaded: false,
    beamMat,
    headSpot,
    contactShadow,
    underglow,
    spoilerGroup,
    targetStanceY: 0,
    currentStanceY: 0,
    neonMode: 'off',
    lastLoadout: null,
    damageTotal: 0,
    applyDamageVisuals,
    applyCustomization,
    updateUnderglow,
    spec,
  };

  return vehicleObj;
}

/**
 * Asynchronously loads a realistic .glb vehicle model (if configured for spec.id)
 * and swaps out the procedural chassis & wheels while preserving physics-driven suspension,
 * steering, wheel spin, headlights, brake lights, crash damage visuals, and Garage customizations.
 */
export async function tryAttachVehicleGLB(vehicleObj, spec, isCurrent = () => true) {
  const cfg = VEHICLE_GLB_CONFIG[spec.id];
  if (!cfg) return false;

  const glb = await loadVehicleGLB(cfg.url, spec, cfg);
  if (!glb || !isCurrent()) return false;

  // Hide procedural chassis while preserving beams, SpotLight, spoiler, and dent decals
  vehicleObj.proceduralBodyChildren.forEach((child) => {
    child.visible = false;
  });
  vehicleObj.body.add(glb.bodyGroup);

  // Wire GLB emissive headlight & brake light materials + paint/glass/rim customization hooks + steering wheel
  vehicleObj.glbHeadlightMats = glb.headlightMats;
  vehicleObj.glbBrakeLightMats = glb.brakeLightMats;
  vehicleObj.glbPaintMat = glb.paintMat;
  vehicleObj.glbGlassMat = glb.glassMat || null;
  vehicleObj.glbRimMats = glb.rimMats || [];
  vehicleObj.glbPaintBaseRoughness = glb.paintBaseRoughness;
  vehicleObj.glbSteeringWheel = glb.steeringWheel || null;
  vehicleObj.glbLoaded = true;

  // Wire 4 independent GLB wheel nodes into steering/spin/suspension sync
  // (Hide procedural coil-over/arm boxes so Ferrari's modeled disc brakes & calipers render cleanly)
  if (glb.wheels.length === 4) {
    glb.wheels.forEach((gw) => {
      const slot = vehicleObj.wheels.find((w) => w.name === gw.name);
      if (!slot) return;
      slot.pivot.visible = false;
      slot.strutGroup.visible = false;
      gw.pivot.position.set(gw.x, gw.baseY, gw.z);
      vehicleObj.root.add(gw.pivot);
      slot.glbPivot = gw.pivot;
      slot.glbSpin = gw.spin;
      slot.glbRadius = gw.radius;
    });
    vehicleObj.armAnchors.forEach(({ arm }) => {
      arm.visible = false;
    });
  }

  // Re-apply active saved customization immediately onto the newly loaded GLB materials!
  if (vehicleObj.lastLoadout) {
    vehicleObj.applyCustomization(vehicleObj.lastLoadout, vehicleObj.damageTotal || 0);
  }

  return true;
}

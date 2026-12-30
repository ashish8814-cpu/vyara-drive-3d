// GTA 5-Style Wanted Level & Indian Police Jeep Pursuit System (Optimized for Mobile 60 FPS)
// - 1 to 3 Wanted Stars with triggers: traffic hits, hijacking, >140 km/h past Toll Plaza, ramming police
// - 15s out-of-sight escape cooldown ("ESCAPED!"), 4s pinned-down "BUSTED" reset mechanic
// - 1-3 lightweight Indian Police SUVs/Jeeps (white/khaki, "POLICE" livery, flashing red/blue roof lightbar)
import * as THREE from 'three';
import { WORLD_CONFIG } from './config.js';
import { sampleHeight } from './terrain.js';
import { createLicensePlateTexture } from './textures.js';

function createPoliceSideTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 96;
  const ctx = c.getContext('2d');
  // Crisp white SUV body with classic Indian khaki & navy police stripes
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 256, 96);
  ctx.fillStyle = '#b59461'; // Khaki lower belt
  ctx.fillRect(0, 56, 256, 40);
  ctx.fillStyle = '#1e3a8a'; // Police navy accent line
  ctx.fillRect(0, 48, 256, 10);
  ctx.fillStyle = '#dc2626'; // Thin highway patrol red stripe
  ctx.fillRect(0, 43, 256, 5);
  ctx.fillStyle = '#1e3a8a';
  ctx.font = '900 32px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('POLICE', 128, 25);
  ctx.fillStyle = '#fef9c3';
  ctx.font = 'bold 14px monospace';
  ctx.fillText('GUJARAT  •  DIAL 112', 128, 76);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createPoliceHoodTexture() {
  const c = document.createElement('canvas');
  c.width = 160;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 160, 128);
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(10, 10, 140, 10);
  ctx.fillStyle = '#1e3a8a';
  ctx.fillRect(10, 108, 140, 10);
  ctx.fillStyle = '#1e3a8a';
  ctx.font = '900 28px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('POLICE', 80, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeWheel(radius = 0.42, width = 0.28) {
  const spin = new THREE.Group();
  const tire = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius, width, 12).rotateZ(Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0x16181c, roughness: 0.9 })
  );
  const rim = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.56, radius * 0.56, width + 0.02, 10).rotateZ(Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0xd1d5db, roughness: 0.3, metalness: 0.72 })
  );
  spin.add(tire, rim);
  return spin;
}

function buildPoliceJeepMesh(sharedMats, plateText) {
  const g = new THREE.Group();
  const { whiteMat, khakiMat, darkMat, chromeMat, glassMat, sideMat, hoodMat, redBeaconMat, blueBeaconMat, headMat, tailMat } = sharedMats;

  // Rugged SUV/Jeep chassis body (white upper, khaki lower skirt, navy/red side livery)
  const lower = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.72, 4.38), [sideMat, sideMat, whiteMat, darkMat, khakiMat, khakiMat]);
  lower.position.set(0, 0.78, 0);
  lower.castShadow = true;
  g.add(lower);

  // Hood with "POLICE" decal facing front (+Z)
  const hood = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.14, 1.38), hoodMat);
  hood.position.set(0, 1.15, 1.44);
  g.add(hood);

  // Upright Jeep/Bolero cabin shell + tinted windows
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.76, 2.52), whiteMat);
  cabin.position.set(0, 1.50, -0.46);
  cabin.castShadow = true;
  g.add(cabin);

  const wind = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.56, 0.08), glassMat);
  wind.position.set(0, 1.48, 0.80);
  wind.rotation.x = -0.18;
  const sideWin = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.48, 1.98), glassMat);
  sideWin.position.set(0, 1.52, -0.52);
  const rearWin = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.48, 0.08), glassMat);
  rearWin.position.set(0, 1.52, -1.72);
  g.add(wind, sideWin, rearWin);

  // Front steel bull bar & grille + khaki spare wheel on rear tailgate
  const grille = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.42, 0.08), darkMat);
  grille.position.set(0, 0.86, 2.20);
  const bullBar = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.24, 0.16), chromeMat);
  bullBar.position.set(0, 0.62, 2.28);
  const spare = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.22, 12).rotateX(Math.PI / 2), darkMat);
  spare.position.set(0, 0.96, -2.28);
  g.add(grille, bullBar, spare);

  // Flashing Red / Blue Roof Lightbar (signature visual!)
  const barBase = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.12, 0.32), darkMat);
  barBase.position.set(0, 1.94, 0.22);
  const redPod = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.20, 0.26), redBeaconMat);
  redPod.position.set(0.38, 2.04, 0.22);
  const bluePod = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.20, 0.26), blueBeaconMat);
  bluePod.position.set(-0.38, 2.04, 0.22);
  g.add(barBase, redPod, bluePod);

  // Headlights, taillights & GJ-26 police plate
  [-0.68, 0.68].forEach((lx) => {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.18, 0.08), headMat);
    hl.position.set(lx, 0.90, 2.20);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.22, 0.08), tailMat);
    tl.position.set(lx, 0.92, -2.20);
    g.add(hl, tl);
  });
  const plateTex = createLicensePlateTexture(plateText, false);
  const pMat = new THREE.MeshStandardMaterial({ map: plateTex, roughness: 0.35 });
  const pf = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.14, 0.03), pMat);
  pf.position.set(0, 0.56, 2.36);
  const pr = pf.clone();
  pr.position.set(0, 0.56, -2.22);
  pr.rotation.y = Math.PI;
  g.add(pf, pr);

  // 4 chunky SUV wheels
  const spinWheels = [];
  [[-0.94, 1.38], [0.94, 1.38], [-0.94, -1.36], [0.94, -1.36]].forEach(([wx, wz]) => {
    const w = makeWheel(0.42, 0.28);
    w.position.set(wx, 0.42, wz);
    g.add(w);
    spinWheels.push({ mesh: w, r: 0.42 });
  });

  return { mesh: g, spinWheels, radius: 2.1, redPod, bluePod };
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export class PoliceSystem {
  constructor(scene) {
    this.scene = scene;
    this.enabled = true;        // Peace-mode toggle ("Police: ON/OFF" in Settings Menu)
    this.stars = 0;
    this.starCooldown = 0;      // 3-second cooldown between Wanted Star increases
    this.escapeTimer = 0;       // Counts to 15s when player is out of sight
    this.escapeDuration = 15.0;
    this.bustedTimer = 0;       // Counts to 4s when pinned at near-zero speed
    this.bustedDuration = 4.0;
    this.bustedActive = false;
    this.bustedCooldown = 0;
    this.evading = false;
    this.trafficHits = 0;
    this.tollSpeedCooldown = 0;
    this.policeRamCooldown = 0;
    this.nearestDist = Infinity;
    this.flashPhase = 0;
    this.eventCallback = null;

    // Shared materials (single texture set, zero extra allocations per jeep!)
    this.redBeaconMat = new THREE.MeshBasicMaterial({ color: 0x450a0a });
    this.blueBeaconMat = new THREE.MeshBasicMaterial({ color: 0x0a1c4a });
    this.headMat = new THREE.MeshStandardMaterial({ color: 0xfefce8, emissive: 0xfff3c4, emissiveIntensity: 0.9, roughness: 0.2 });
    this.tailMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, emissive: 0xef4444, emissiveIntensity: 0.9, roughness: 0.2 });

    const sideTex = createPoliceSideTexture();
    const hoodTex = createPoliceHoodTexture();
    this.sharedMats = {
      whiteMat: new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.42, metalness: 0.14 }),
      khakiMat: new THREE.MeshStandardMaterial({ color: 0xb59461, roughness: 0.65, metalness: 0.06 }),
      darkMat: new THREE.MeshStandardMaterial({ color: 0x181a20, roughness: 0.85 }),
      chromeMat: new THREE.MeshStandardMaterial({ color: 0xd4d8de, roughness: 0.22, metalness: 0.86 }),
      glassMat: new THREE.MeshStandardMaterial({ color: 0x0f1f30, roughness: 0.1, metalness: 0.72 }),
      sideMat: new THREE.MeshStandardMaterial({ map: sideTex, roughness: 0.44, metalness: 0.12 }),
      hoodMat: new THREE.MeshStandardMaterial({ map: hoodTex, roughness: 0.44, metalness: 0.12 }),
      redBeaconMat: this.redBeaconMat,
      blueBeaconMat: this.blueBeaconMat,
      headMat: this.headMat,
      tailMat: this.tailMat,
    };

    // Single lightweight pulsing PointLight shared by nearest police jeep (only bright when wantedLevel >= 1!)
    this.sirenLight = new THREE.PointLight(0xef4444, 0, 26, 1.5);
    this.sirenLight.position.set(0, 3, 0);
    this.scene.add(this.sirenLight);

    // Pre-build pool of 3 Police Jeeps (strictly hidden when wantedLevel === 0)
    this.units = [];
    const plates = ['GJ 26 G 1001', 'GJ 26 G 1002', 'GJ 26 G 1003'];
    for (let i = 0; i < 3; i++) {
      const built = buildPoliceJeepMesh(this.sharedMats, plates[i]);
      built.mesh.visible = false;
      this.scene.add(built.mesh);
      this.units.push({
        ...built,
        active: false,
        x: 0,
        y: 0,
        z: 0,
        yaw: 0,
        speed: 0,
        bumpCooldown: 0,
        flankSign: i === 0 ? 0 : (i === 1 ? 1 : -1),
        maxSpeed: 42 + i * 2.5,
      });
    }
  }

  setEventCallback(cb) {
    this.eventCallback = cb;
  }

  setEnabled(flag) {
    this.enabled = !!flag;
    if (!this.enabled) {
      this.clearAll();
    }
    return this.enabled;
  }

  setWantedStars(level, reason = '') {
    if (!this.enabled || this.bustedActive) return false;
    const clamped = Math.max(0, Math.min(3, level));
    if (clamped === 0) {
      this.clearAll();
      return true;
    }
    if (clamped > this.stars) {
      // Enforce 3-second cooldown between Wanted Star increases so one accident never jumps straight to 3 stars
      if (this.stars > 0 && this.starCooldown > 0) return false;
      this.stars = Math.min(clamped, this.stars + 1);
      this.starCooldown = 3.0;
      this.escapeTimer = 0;
      this.evading = false;
      this.syncUnitCount();
      if (this.eventCallback) this.eventCallback({ type: 'wanted', stars: this.stars, reason });
      return true;
    }
    return false;
  }

  addWantedStar(reason = '') {
    if (!this.enabled || this.bustedActive) return false;
    if (this.stars > 0 && this.starCooldown > 0) return false;
    if (this.stars >= 3) {
      this.escapeTimer = 0;
      return false;
    }
    return this.setWantedStars(this.stars + 1, reason);
  }

  // Only hard collisions (> 50 km/h = 13.89 m/s) directly into an AI traffic vehicle trigger a Wanted Star!
  onTrafficHit(impactSpeedMs = 0) {
    if (!this.enabled || this.bustedActive) return false;
    if (impactSpeedMs <= 13.89) return false; // Ignore taps / bumps <= 50 km/h!
    this.trafficHits++;
    const added = this.addWantedStar('Traffic Crash!');
    this.escapeTimer = 0;
    return added;
  }

  // Only hijacking a MOVING AI vehicle (driver active) triggers a Wanted Star!
  onVehicleHijack(isMoving = false) {
    if (!this.enabled || this.bustedActive || !isMoving) return false;
    const added = this.addWantedStar('Hijacked Vehicle!');
    this.escapeTimer = 0;
    return added;
  }

  clearAll() {
    this.stars = 0;
    this.starCooldown = 0;
    this.escapeTimer = 0;
    this.bustedTimer = 0;
    this.evading = false;
    this.trafficHits = 0;
    this.nearestDist = Infinity;
    this.sirenLight.intensity = 0;
    this.redBeaconMat.color.setHex(0x450a0a);
    this.blueBeaconMat.color.setHex(0x0a1c4a);
    for (let i = 0; i < this.units.length; i++) {
      this.units[i].active = false;
      this.units[i].speed = 0;
      this.units[i].mesh.visible = false;
    }
  }

  syncUnitCount(playerPos = null) {
    const desired = this.stars;
    const px = playerPos ? playerPos.x : (this.lastPx ?? 176);
    const pz = playerPos ? playerPos.z : (this.lastPz ?? 42);
    const pYaw = playerPos ? playerPos.yaw : (this.lastPyaw ?? Math.PI);

    for (let i = 0; i < this.units.length; i++) {
      const u = this.units[i];
      if (i < desired && !u.active) {
        // Spawn behind/side of player at a realistic pursuit distance (~54–78m)
        const ang = pYaw + Math.PI + (i === 0 ? 0 : (i === 1 ? 0.55 : -0.55));
        const dist = 54 + i * 14;
        const maxB = WORLD_CONFIG.halfSize - 74;
        u.x = clamp(px + Math.sin(ang) * dist, -maxB, maxB);
        u.z = clamp(pz + Math.cos(ang) * dist, -maxB, maxB);
        u.y = sampleHeight(u.x, u.z, false);
        u.yaw = Math.atan2(px - u.x, pz - u.z);
        u.speed = 12;
        u.active = true;
        u.mesh.visible = true;
      } else if (i >= desired && u.active) {
        u.active = false;
        u.mesh.visible = false;
      }
    }
  }

  update(dt, target, nightFactor = 0, onRamPlayer = null, onBusted = null, onEscaped = null, traffic = null, collisionWorld = null) {
    if (!target) return;
    this.lastPx = target.x;
    this.lastPz = target.z;
    this.lastPyaw = target.yaw;

    this.tollSpeedCooldown = Math.max(0, this.tollSpeedCooldown - dt);
    this.policeRamCooldown = Math.max(0, this.policeRamCooldown - dt);
    this.bustedCooldown = Math.max(0, this.bustedCooldown - dt);
    this.starCooldown = Math.max(0, this.starCooldown - dt);

    if (!this.enabled) {
      if (this.stars > 0 || this.units.some((u) => u.active)) this.clearAll();
      return;
    }

    if (this.bustedActive) {
      this.bustedTimer = 0;
      return;
    }

    // Trigger: Driving > 160 km/h (44.44 m/s) directly through the NH-53 Toll Plaza!
    const toll = WORLD_CONFIG.landmarks.tollPlaza;
    const targetSpeed = target.speed || 0;
    const inTollGate = Math.abs(target.x - toll.x) < 13 && Math.abs(target.z - toll.z) < 14;
    if (this.tollSpeedCooldown <= 0 && targetSpeed > 44.44 && inTollGate) {
      this.tollSpeedCooldown = 10.0;
      this.addWantedStar('Overspeeding at Toll!');
    }

    // Strict check: NO police spawn, chase, lights, or siren when wantedLevel === 0!
    if (this.stars === 0) {
      this.nearestDist = Infinity;
      this.sirenLight.intensity = 0;
      this.redBeaconMat.color.setHex(0x450a0a);
      this.blueBeaconMat.color.setHex(0x0a1c4a);
      for (let i = 0; i < this.units.length; i++) {
        if (this.units[i].active) {
          this.units[i].active = false;
          this.units[i].speed = 0;
          this.units[i].mesh.visible = false;
        }
      }
      return;
    }

    // Ensure right number of Police Jeeps are spawned for active Wanted Level
    this.syncUnitCount(target);

    // Alternating red/blue roof lightbar flash!
    this.flashPhase += dt * 15;
    const redOn = Math.sin(this.flashPhase) >= 0;
    this.redBeaconMat.color.setHex(redOn ? 0xff1e2d : 0x450a0a);
    this.blueBeaconMat.color.setHex(redOn ? 0x0a1c4a : 0x2563eb);
    this.headMat.emissiveIntensity = 0.65 + nightFactor * 2.2;
    this.tailMat.emissiveIntensity = 0.65 + nightFactor * 1.8;

    let minDist = Infinity;
    let nearestUnit = null;
    let pinnedNow = false;
    const sightRange = target.y > 16 ? 68 : 88; // Easier to break sightlines up the winding Ghat Road!

    for (let i = 0; i < this.units.length; i++) {
      const u = this.units[i];
      if (!u.active) continue;
      u.bumpCooldown = Math.max(0, u.bumpCooldown - dt);

      const dxToP = target.x - u.x;
      const dzToP = target.z - u.z;
      const dist = Math.hypot(dxToP, dzToP);
      if (dist < minDist) {
        minDist = dist;
        nearestUnit = u;
      }

      // Flanking intercept offset so multiple Police Jeeps box the player in!
      const pFwdX = Math.sin(target.yaw);
      const pFwdZ = Math.cos(target.yaw);
      const pRightX = -pFwdZ;
      const pRightZ = pFwdX;
      let aimX = target.x;
      let aimZ = target.z;
      if (dist > 14 && dist < 65 && u.flankSign !== 0) {
        aimX += pRightX * u.flankSign * 3.8 + pFwdX * 3.5;
        aimZ += pRightZ * u.flankSign * 3.8 + pFwdZ * 3.5;
      } else if (dist > 10 && targetSpeed > 8) {
        // Predictive lead chase
        aimX += pFwdX * Math.min(8, targetSpeed * 0.35);
        aimZ += pFwdZ * Math.min(8, targetSpeed * 0.35);
      }

      // Smooth steering toward intercept point
      const desiredYaw = Math.atan2(aimX - u.x, aimZ - u.z);
      let yawErr = wrapAngle(desiredYaw - u.yaw);
      const maxTurnRate = 2.65;
      u.yaw += clamp(yawErr, -maxTurnRate * dt, maxTurnRate * dt);

      // Keep police units separated slightly so they box in instead of stacking
      let sepX = 0;
      let sepZ = 0;
      for (let j = 0; j < this.units.length; j++) {
        if (i === j || !this.units[j].active) continue;
        const o = this.units[j];
        const sx = u.x - o.x;
        const sz = u.z - o.z;
        const sd = Math.hypot(sx, sz);
        if (sd < 5.6 && sd > 0.01) {
          sepX += (sx / sd) * (5.6 - sd) * 2.5;
          sepZ += (sz / sd) * (5.6 - sd) * 2.5;
        }
      }

      // Aggressive pursuit speed scaling (slows down smoothly near tight turns & pins player!)
      const turnSlow = Math.max(0.42, 1 - Math.abs(yawErr) * 0.35);
      const catchup = dist > 45 ? 1.15 : dist < 9 ? 0.58 : 0.96;
      const desiredSpeed = (u.maxSpeed * (0.78 + this.stars * 0.1) * catchup) * turnSlow;
      u.speed += (desiredSpeed - u.speed) * Math.min(1, dt * 3.8);

      const prevUx = u.x;
      const prevUz = u.z;
      const maxB = WORLD_CONFIG.halfSize - 70;
      u.x = clamp(u.x + (Math.sin(u.yaw) * u.speed + sepX) * dt, -maxB, maxB);
      u.z = clamp(u.z + (Math.cos(u.yaw) * u.speed + sepZ) * dt, -maxB, maxB);

      // Keep police jeeps out of solid buildings, guardrails & walls!
      if (collisionWorld?.resolveVehicleEntity) {
        const wRes = collisionWorld.resolveVehicleEntity(
          prevUx, prevUz, u.x, u.z, u.yaw, 1.94, 4.38, u.y, 2.0,
          Math.sin(u.yaw) * u.speed, Math.cos(u.yaw) * u.speed
        );
        u.x = wRes.x;
        u.z = wRes.z;
        if (wRes.hit) {
          u.speed = Math.max(0, wRes.vx * Math.sin(u.yaw) + wRes.vz * Math.cos(u.yaw)) * 0.8;
        }
      }

      // Keep police jeeps from passing straight through AI traffic vehicles!
      if (traffic?.vehicles) {
        for (let k = 0; k < traffic.vehicles.length; k++) {
          const tv = traffic.vehicles[k];
          if (tv.mode === 'player' || (tv.activeByDensity === false && tv.mode === 'ai')) continue;
          if (Math.abs(u.y - (tv.y || 0)) > 3.0) continue;
          const dxT = u.x - tv.x;
          const dzT = u.z - tv.z;
          const minR = 2.05 + Math.max(tv.halfWidth || 1.0, (tv.halfLength || 2.0) * 0.65);
          const dSq = dxT * dxT + dzT * dzT;
          if (dSq < minR * minR && dSq > 0.0001) {
            const dT = Math.sqrt(dSq);
            const push = minR - dT;
            u.x += (dxT / dT) * push;
            u.z += (dzT / dT) * push;
            u.speed *= 0.72;
          }
        }
      }

      // Keep police calmly outside the peaceful inner Gam village courtyard
      const gam = WORLD_CONFIG.landmarks.gam;
      if (gam) {
        const gdx = u.x - gam.x;
        const gdz = u.z - gam.z;
        const gd = Math.hypot(gdx, gdz);
        if (gd < 42 && gd > 0.01) {
          u.x = gam.x + (gdx / gd) * 42;
          u.z = gam.z + (gdz / gd) * 42;
          u.speed *= 0.65;
        }
      }

      // Sample exact height & pitch (works seamlessly on highway, dirt, AND Saputara Ghat Road!)
      const fwdX = Math.sin(u.yaw);
      const fwdZ = Math.cos(u.yaw);
      const hC = sampleHeight(u.x, u.z, false);
      const hF = sampleHeight(u.x + fwdX * 1.6, u.z + fwdZ * 1.6, false);
      const hB = sampleHeight(u.x - fwdX * 1.6, u.z - fwdZ * 1.6, false);
      u.y = hC;
      const pitch = -Math.atan2(hF - hB, 3.2);

      u.mesh.position.set(u.x, u.y, u.z);
      u.mesh.rotation.order = 'YXZ';
      u.mesh.rotation.set(pitch, u.yaw, 0);

      for (let w = 0; w < u.spinWheels.length; w++) {
        u.spinWheels[w].mesh.rotation.x += (u.speed / u.spinWheels[w].r) * dt;
      }

      // Check pin-down distance for Busted mechanic!
      if (dist < 8.0 && targetSpeed < 2.9) {
        pinnedNow = true;
      }

      // Solid ramming collision with player vehicle
      const minGap = u.radius + Math.max(1.35, (target.d?.width || 2.0) * 0.62);
      if (dist < minGap && dist > 0.001) {
        const nx = dxToP / dist;
        const nz = dzToP / dist;
        const overlap = minGap - dist;
        target.x += nx * overlap * 0.65;
        target.z += nz * overlap * 0.65;
        u.x -= nx * overlap * 0.35;
        u.z -= nz * overlap * 0.35;

        const rvx = (target.vx || 0) - fwdX * u.speed;
        const rvz = (target.vz || 0) - fwdZ * u.speed;
        const impact = rvx * nx + rvz * nz;
        if (impact < 0) {
          const bounce = -impact * 1.15;
          if ('vx' in target) {
            target.vx += nx * bounce;
            target.vz += nz * bounce;
          }
          u.speed *= 0.45;
          if (u.bumpCooldown <= 0) {
            u.bumpCooldown = 0.55;
            // Ramming a Police Jeep hard (> 50 km/h) escalates Wanted Level by +1 star (respects 3s cooldown!)
            if (Math.abs(impact) > 13.89 && this.policeRamCooldown <= 0) {
              this.policeRamCooldown = 2.5;
              this.addWantedStar('Rammed Police Vehicle!');
            }
            if (onRamPlayer) {
              onRamPlayer({
                strength: Math.min(1, Math.abs(impact) / 14),
                impactSpeed: Math.abs(impact),
                side: 'front',
                hitX: (target.x + u.x) * 0.5,
                hitY: target.y + 0.7,
                hitZ: (target.z + u.z) * 0.5,
              });
            }
          }
        }
      }
    }

    this.nearestDist = minDist;

    // Position the single shared flashing red/blue light above nearest Police Jeep
    if (nearestUnit && minDist < 120) {
      this.sirenLight.position.set(nearestUnit.x, nearestUnit.y + 2.8, nearestUnit.z);
      this.sirenLight.color.setHex(redOn ? 0xff2b38 : 0x3b82f6);
      this.sirenLight.intensity = 2.2 + nightFactor * 7.5;
    } else {
      this.sirenLight.intensity = 0;
    }

    // --- 15-SECOND ESCAPE COOLDOWN (break line of sight / flee up Saputara Ghat!) ---
    if (minDist > sightRange) {
      this.evading = true;
      this.escapeTimer += dt;
      this.bustedTimer = Math.max(0, this.bustedTimer - dt * 2.0);
      if (this.escapeTimer >= this.escapeDuration) {
        this.clearAll();
        if (onEscaped) onEscaped();
        return;
      }
    } else {
      this.evading = false;
      this.escapeTimer = Math.max(0, this.escapeTimer - dt * 2.5);
    }

    // --- 4-SECOND PINNED-DOWN "BUSTED" MECHANIC ---
    if (pinnedNow && this.bustedCooldown <= 0) {
      this.bustedTimer += dt;
      if (this.bustedTimer >= this.bustedDuration) {
        this.bustedActive = true;
        this.bustedTimer = 0;
        this.clearAll();
        if (onBusted) onBusted();
      }
    } else {
      this.bustedTimer = Math.max(0, this.bustedTimer - dt * 1.4);
    }
  }

  finishBustedRespawn() {
    this.bustedActive = false;
    this.bustedCooldown = 3.0;
    this.tollSpeedCooldown = 4.0;
  }
}

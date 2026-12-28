// Lightweight pooled dust & tire smoke particle system (zero per-frame GC churn!)
import * as THREE from 'three';

const MAX_PARTICLES = 120;

export class DustParticles {
  constructor(scene) {
    this.positions = new Float32Array(MAX_PARTICLES * 3);
    this.colors = new Float32Array(MAX_PARTICLES * 3);
    this.sizes = new Float32Array(MAX_PARTICLES);
    this.velocities = [];
    this.ages = new Float32Array(MAX_PARTICLES);
    this.lifetimes = new Float32Array(MAX_PARTICLES);
    this.cursor = 0;

    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.ages[i] = 99;
      this.lifetimes[i] = 1;
      this.positions[i * 3 + 1] = -999;
      this.velocities.push(new THREE.Vector3());
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(this.colors, 3));

    // Soft radial smoke/dust sprite canvas
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,0.75)');
    g.addColorStop(0.55, 'rgba(255,255,255,0.35)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);

    const mat = new THREE.PointsMaterial({
      size: 2.35,
      map: new THREE.CanvasTexture(canvas),
      vertexColors: true,
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
      sizeAttenuation: true,
    });

    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    scene.add(this.points);
    this.geo = geo;
    this.emitAccum = 0;

    // Dedicated small crisp water-droplet splash pool for wading/swimming player
    const P_MAX = 40;
    this.pMax = P_MAX;
    this.pPos = new Float32Array(P_MAX * 3);
    this.pVel = [];
    this.pAges = new Float32Array(P_MAX);
    this.pLife = new Float32Array(P_MAX);
    this.pCursor = 0;
    for (let i = 0; i < P_MAX; i++) {
      this.pPos[i * 3 + 1] = -999;
      this.pAges[i] = 99;
      this.pLife[i] = 1;
      this.pVel.push(new THREE.Vector3());
    }
    this.pGeo = new THREE.BufferGeometry();
    this.pGeo.setAttribute('position', new THREE.BufferAttribute(this.pPos, 3));
    const pCanvas = document.createElement('canvas');
    pCanvas.width = 32;
    pCanvas.height = 32;
    const pCtx = pCanvas.getContext('2d');
    const pg = pCtx.createRadialGradient(16, 16, 2, 16, 16, 15);
    pg.addColorStop(0, 'rgba(255,255,255,0.92)');
    pg.addColorStop(0.6, 'rgba(215,244,255,0.65)');
    pg.addColorStop(1, 'rgba(215,244,255,0)');
    pCtx.fillStyle = pg;
    pCtx.fillRect(0, 0, 32, 32);
    this.pPoints = new THREE.Points(
      this.pGeo,
      new THREE.PointsMaterial({
        size: 0.34,
        map: new THREE.CanvasTexture(pCanvas),
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
        sizeAttenuation: true,
      })
    );
    this.pPoints.frustumCulled = false;
    scene.add(this.pPoints);
  }

  emit(x, y, z, vx, vy, vz, surface, isDrift) {
    const idx = this.cursor;
    this.cursor = (this.cursor + 1) % MAX_PARTICLES;

    this.positions[idx * 3] = x + (Math.random() - 0.5) * 0.4;
    this.positions[idx * 3 + 1] = y + 0.14;
    this.positions[idx * 3 + 2] = z + (Math.random() - 0.5) * 0.4;

    this.velocities[idx].set(
      vx * 0.18 + (Math.random() - 0.5) * 1.4,
      0.85 + Math.random() * 1.35,
      vz * 0.18 + (Math.random() - 0.5) * 1.4
    );
    this.ages[idx] = 0;
    this.lifetimes[idx] = 0.55 + Math.random() * 0.45;

    // Color matched to authentic Indian surface!
    let r = 0.88, g = 0.88, b = 0.86; // Asphalt tire smoke
    if (surface === 'dirt') {
      r = 0.72; g = 0.47; b = 0.30;   // Red laterite dust plume
    } else if (surface === 'grass') {
      r = 0.62; g = 0.55; b = 0.38;   // Dry grass dust
    } else if (isDrift) {
      r = 0.90; g = 0.90; b = 0.92;
    }
    this.colors[idx * 3] = r;
    this.colors[idx * 3 + 1] = g;
    this.colors[idx * 3 + 2] = b;
  }

  emitSparks(x, y, z, count = 12) {
    for (let i = 0; i < count; i++) {
      const idx = this.cursor;
      this.cursor = (this.cursor + 1) % MAX_PARTICLES;
      this.positions[idx * 3] = x + (Math.random() - 0.5) * 0.5;
      this.positions[idx * 3 + 1] = y + 0.4 + Math.random() * 0.35;
      this.positions[idx * 3 + 2] = z + (Math.random() - 0.5) * 0.5;
      const a = Math.random() * Math.PI * 2;
      const spd = 3.5 + Math.random() * 5.5;
      this.velocities[idx].set(Math.cos(a) * spd, 2.2 + Math.random() * 3.8, Math.sin(a) * spd);
      this.ages[idx] = 0;
      this.lifetimes[idx] = 0.24 + Math.random() * 0.22;
      this.colors[idx * 3] = 1.0;
      this.colors[idx * 3 + 1] = 0.72 + Math.random() * 0.25;
      this.colors[idx * 3 + 2] = 0.16;
    }
  }

  emitEngineSmoke(x, y, z, dark = false) {
    const idx = this.cursor;
    this.cursor = (this.cursor + 1) % MAX_PARTICLES;
    this.positions[idx * 3] = x + (Math.random() - 0.5) * 0.42;
    this.positions[idx * 3 + 1] = y;
    this.positions[idx * 3 + 2] = z + (Math.random() - 0.5) * 0.42;
    this.velocities[idx].set((Math.random() - 0.5) * 0.8, 1.9 + Math.random() * 1.4, (Math.random() - 0.5) * 0.8);
    this.ages[idx] = 0;
    this.lifetimes[idx] = 0.7 + Math.random() * 0.55;
    const shade = dark ? 0.18 + Math.random() * 0.12 : 0.78 + Math.random() * 0.15;
    this.colors[idx * 3] = shade;
    this.colors[idx * 3 + 1] = shade;
    this.colors[idx * 3 + 2] = shade;
  }

  emitNitroFlame(x, y, z, vx, vy, vz, isCoreBlue = true) {
    const idx = this.cursor;
    this.cursor = (this.cursor + 1) % MAX_PARTICLES;
    this.positions[idx * 3] = x + (Math.random() - 0.5) * 0.16;
    this.positions[idx * 3 + 1] = y + (Math.random() - 0.5) * 0.12;
    this.positions[idx * 3 + 2] = z + (Math.random() - 0.5) * 0.16;
    this.velocities[idx].set(
      vx + (Math.random() - 0.5) * 1.1,
      vy + (Math.random() - 0.5) * 0.6,
      vz + (Math.random() - 0.5) * 1.1
    );
    this.ages[idx] = 0;
    this.lifetimes[idx] = 0.11 + Math.random() * 0.08;
    if (isCoreBlue) {
      this.colors[idx * 3] = 0.22;
      this.colors[idx * 3 + 1] = 0.72 + Math.random() * 0.24;
      this.colors[idx * 3 + 2] = 1.0;
    } else {
      this.colors[idx * 3] = 1.0;
      this.colors[idx * 3 + 1] = 0.45 + Math.random() * 0.25;
      this.colors[idx * 3 + 2] = 0.08;
    }
  }

  emitWaterSplash(x, y, z, vx, vy, vz) {
    const idx = this.cursor;
    this.cursor = (this.cursor + 1) % MAX_PARTICLES;
    this.positions[idx * 3] = x + (Math.random() - 0.5) * 0.48;
    this.positions[idx * 3 + 1] = y + 0.16;
    this.positions[idx * 3 + 2] = z + (Math.random() - 0.5) * 0.48;
    this.velocities[idx].set(
      vx * 0.25 + (Math.random() - 0.5) * 3.4,
      2.1 + Math.random() * 2.6,
      vz * 0.25 + (Math.random() - 0.5) * 3.4
    );
    this.ages[idx] = 0;
    this.lifetimes[idx] = 0.42 + Math.random() * 0.28;
    this.colors[idx * 3] = 0.90;
    this.colors[idx * 3 + 1] = 0.96;
    this.colors[idx * 3 + 2] = 1.0;
  }

  update(dt, physics, quality, damage = 0, player = null) {
    if (quality === 'low') {
      this.points.visible = false;
      this.pPoints.visible = false;
      return;
    }
    this.points.visible = true;
    this.pPoints.visible = true;

    const fwdX = Math.sin(physics.yaw);
    const fwdZ = Math.cos(physics.yaw);
    const rightX = -fwdZ;
    const rightZ = fwdX;

    // Crisp small water droplets around player's feet (shallow wading) or shoulders/hands (swimming)!
    if (player && player.active && player.waterZone !== 'dry') {
      const rate = player.swimming ? (Math.abs(player.speed) > 0.35 ? 24 : 10) : (Math.abs(player.speed) > 0.35 ? 14 : 0);
      this.pSplashAccum = (this.pSplashAccum || 0) + dt * rate;
      const wy = player.waterLevel > -100 ? player.waterLevel : player.y;
      while (this.pSplashAccum >= 1) {
        this.pSplashAccum -= 1;
        const a = Math.random() * Math.PI * 2;
        const rad = player.swimming ? 0.38 + Math.random() * 0.25 : 0.22 + Math.random() * 0.14;
        const idx = this.pCursor;
        this.pCursor = (this.pCursor + 1) % this.pMax;
        this.pPos[idx * 3] = player.x + Math.cos(a) * rad;
        this.pPos[idx * 3 + 1] = wy + 0.05;
        this.pPos[idx * 3 + 2] = player.z + Math.sin(a) * rad;
        const spd = player.swimming ? (0.7 + Math.random() * 0.9) : (0.5 + Math.random() * 0.7);
        this.pVel[idx].set(Math.cos(a) * spd, 0.85 + Math.random() * 0.95, Math.sin(a) * spd);
        this.pAges[idx] = 0;
        this.pLife[idx] = 0.32 + Math.random() * 0.22;
      }
    }

    // White water splashes around all 4 tires when driving through Talav lake, Nadi river, or Arabian Sea!
    if (physics.waterZone === 'shallow' || (physics.waterZone === 'deep' && physics.speed > 0.8)) {
      this.splashAccum = (this.splashAccum || 0) + dt * Math.min(60, 14 + physics.speed * 3.2);
      const halfWB = physics.d.wheelBase * 0.5;
      const halfTW = physics.d.trackWidth * 0.5;
      const waterY = physics.waterLevel > -100 ? physics.waterLevel : physics.y;
      while (this.splashAccum >= 1) {
        this.splashAccum -= 1;
        const side = Math.random() > 0.5 ? 1 : -1;
        const axle = Math.random() > 0.45 ? 1 : -1;
        const wx = physics.x + fwdX * (axle * halfWB) + rightX * (side * halfTW);
        const wz = physics.z + fwdZ * (axle * halfWB) + rightZ * (side * halfTW);
        this.emitWaterSplash(
          wx, waterY, wz,
          physics.vx * 0.3 + rightX * side * 2.2,
          0,
          physics.vz * 0.3 + rightZ * side * 2.2
        );
      }
    }

    // Electric blue/orange Nitro Boost (NOS) exhaust flames!
    if (physics.nitroActive) {
      this.nitroAccum = (this.nitroAccum || 0) + dt * 58;
      const rearDist = physics.d.length * 0.51;
      const exhY = physics.y + (physics.spec.id === 'thar' ? 0.34 : 0.28);
      while (this.nitroAccum >= 1) {
        this.nitroAccum -= 1;
        const side = Math.random() > 0.5 ? 1 : -1;
        const ex = physics.x - fwdX * rearDist + rightX * (side * 0.26);
        const ez = physics.z - fwdZ * rearDist + rightZ * (side * 0.26);
        this.emitNitroFlame(
          ex, exhY, ez,
          physics.vx * 0.45 - fwdX * (11 + Math.random() * 5),
          physics.vy * 0.2,
          physics.vz * 0.45 - fwdZ * (11 + Math.random() * 5),
          Math.random() > 0.38
        );
      }
    }

    // Emit realistic hood steam (>30% damage) or dark smoke (>60% damage)!
    if (damage > 0.3) {
      this.smokeAccum = (this.smokeAccum || 0) + dt * (damage > 0.6 ? 18 : 8);
      while (this.smokeAccum >= 1) {
        this.smokeAccum -= 1;
        this.emitEngineSmoke(
          physics.x + fwdX * (physics.d.length * 0.36),
          physics.y + (physics.spec.id === 'thar' ? 1.05 : 0.68),
          physics.z + fwdZ * (physics.d.length * 0.36),
          damage > 0.6
        );
      }
    }

    // Emit from rear wheels when drifting or tearing along dirt/sand trails!
    const offroad = physics.surface === 'dirt' || physics.surface === 'grass' || physics.surface === 'sand';
    const shouldEmit = !physics.airborne && physics.waterZone === 'dry' && (
      physics.isDrifting ||
      (offroad && physics.speed > 4.5)
    );

    if (shouldEmit) {
      this.emitAccum += dt * (physics.isDrifting ? 34 : 18);
      const halfWB = physics.d.wheelBase * 0.5;
      const halfTW = physics.d.trackWidth * 0.5;

      while (this.emitAccum >= 1) {
        this.emitAccum -= 1;
        const side = Math.random() > 0.5 ? 1 : -1;
        const wx = physics.x - fwdX * halfWB - rightX * (halfTW * side);
        const wz = physics.z - fwdZ * halfWB - rightZ * (halfTW * side);
        const wy = physics.wheelHeights[side > 0 ? 2 : 3];
        this.emit(wx, wy, wz, physics.vx, physics.vy, physics.vz, physics.surface, physics.isDrifting);
      }
    }

    for (let i = 0; i < MAX_PARTICLES; i++) {
      if (this.ages[i] >= this.lifetimes[i]) continue;
      this.ages[i] += dt;
      if (this.ages[i] >= this.lifetimes[i]) {
        this.positions[i * 3 + 1] = -999;
        continue;
      }
      const v = this.velocities[i];
      this.positions[i * 3] += v.x * dt;
      this.positions[i * 3 + 1] += v.y * dt;
      this.positions[i * 3 + 2] += v.z * dt;
      v.x *= Math.exp(-2.2 * dt);
      v.z *= Math.exp(-2.2 * dt);
      v.y *= Math.exp(-1.1 * dt);
    }

    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.color.needsUpdate = true;

    for (let i = 0; i < this.pMax; i++) {
      if (this.pAges[i] >= this.pLife[i]) continue;
      this.pAges[i] += dt;
      if (this.pAges[i] >= this.pLife[i]) {
        this.pPos[i * 3 + 1] = -999;
        continue;
      }
      const v = this.pVel[i];
      v.y -= 6.8 * dt;
      this.pPos[i * 3] += v.x * dt;
      this.pPos[i * 3 + 1] += v.y * dt;
      this.pPos[i * 3 + 2] += v.z * dt;
    }
    this.pGeo.attributes.position.needsUpdate = true;
  }
}

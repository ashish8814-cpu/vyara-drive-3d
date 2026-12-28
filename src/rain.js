// Lightweight 1-draw-call 3D Monsoon (Varsad) Raindrop streak system around the player camera
// Optimized for 60 FPS on mobile browsers using a single LineSegments buffer!
import * as THREE from 'three';

const MAX_DROPS = 680;
const BOX_X = 52;
const BOX_Y = 26;
const BOX_Z = 52;

export class MonsoonRain {
  constructor(scene) {
    this.positions = new Float32Array(MAX_DROPS * 2 * 3);
    this.drops = new Array(MAX_DROPS);

    for (let i = 0; i < MAX_DROPS; i++) {
      this.drops[i] = {
        ox: (Math.random() - 0.5) * BOX_X,
        oy: Math.random() * BOX_Y,
        oz: (Math.random() - 0.5) * BOX_Z,
        speed: 24 + Math.random() * 14,
        len: 0.72 + Math.random() * 0.58,
      };
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));

    const mat = new THREE.LineBasicMaterial({
      color: 0xcbe4ff,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });

    this.lines = new THREE.LineSegments(geo, mat);
    this.lines.frustumCulled = false;
    this.lines.visible = false;
    scene.add(this.lines);
    this.geo = geo;
    this.mat = mat;
    this.intensity = 0;
  }

  update(dt, cameraPos, rainFactor, quality = 'high') {
    this.intensity = rainFactor;
    if (rainFactor < 0.015) {
      this.lines.visible = false;
      return;
    }

    this.lines.visible = true;
    const activeCount = quality === 'low' ? Math.floor(MAX_DROPS * 0.42) : MAX_DROPS;
    this.geo.setDrawRange(0, activeCount * 2);
    this.mat.opacity = Math.min(0.58, rainFactor * 0.52);

    const cx = cameraPos.x;
    const cy = cameraPos.y;
    const cz = cameraPos.z;
    const windX = 2.6; // Gentle monsoon cross-breeze slant
    const windZ = 1.4;

    const pos = this.positions;
    for (let i = 0; i < activeCount; i++) {
      const d = this.drops[i];
      d.oy -= d.speed * dt;
      d.ox += windX * dt;
      d.oz += windZ * dt;

      if (d.oy < -8) {
        d.oy = BOX_Y - 6 + Math.random() * 4;
        d.ox = (Math.random() - 0.5) * BOX_X;
        d.oz = (Math.random() - 0.5) * BOX_Z;
      }
      if (d.ox > BOX_X * 0.5) d.ox -= BOX_X;
      if (d.ox < -BOX_X * 0.5) d.ox += BOX_X;
      if (d.oz > BOX_Z * 0.5) d.oz -= BOX_Z;
      if (d.oz < -BOX_Z * 0.5) d.oz += BOX_Z;

      const x0 = cx + d.ox;
      const y0 = cy + d.oy;
      const z0 = cz + d.oz;
      const base = i * 6;
      pos[base] = x0;
      pos[base + 1] = y0;
      pos[base + 2] = z0;
      pos[base + 3] = x0 - windX * 0.045;
      pos[base + 4] = y0 + d.len;
      pos[base + 5] = z0 - windZ * 0.045;
    }

    this.geo.attributes.position.needsUpdate = true;
  }
}

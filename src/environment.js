// Realistic HDRI / PMREM Environment Lighting Manager for glossy car paint, glass & chrome
// Uses RoomEnvironment blended with a golden-hour sky dome immediately on frame 1,
// and seamlessly upgrades to an external equirectangular HDRI (e.g. ./env/golden_hour.hdr) if supplied.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';

export class EnvironmentManager {
  constructor(renderer, scene, opts = {}) {
    this.renderer = renderer;
    this.scene = scene;
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.pmrem.compileEquirectangularShader();
    this.currentEnvTarget = null;
    this.nightFactor = 0;

    // 1. Build crisp immediate PMREM environment combining RoomEnvironment studio softboxes
    //    with a warm Gujarat golden-hour sky & dusty earth ground bounce!
    this.buildProceduralGoldenHourEnv();

    // 2. Optionally upgrade to a real .hdr HDRI if the user places one at opts.hdrUrl
    if (opts.hdrUrl) {
      this.tryLoadHDRI(opts.hdrUrl);
    }
  }

  buildProceduralGoldenHourEnv() {
    try {
      const envScene = new THREE.Scene();

      // Outdoor golden-hour sky dome (rich HDR-range intensities for realistic reflections)
      const skyGeo = new THREE.SphereGeometry(28, 28, 18);
      const skyMat = new THREE.ShaderMaterial({
        side: THREE.BackSide,
        uniforms: {
          uTop: { value: new THREE.Color(0x2867b0) },
          uMid: { value: new THREE.Color(0x78b2df) },
          uHorizon: { value: new THREE.Color(0xffd292) },
          uGround: { value: new THREE.Color(0x63503c) },
          uSunDir: { value: new THREE.Vector3(0.55, 0.34, -0.76).normalize() },
        },
        vertexShader: `
          varying vec3 vDir;
          void main() {
            vDir = normalize(position);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform vec3 uTop;
          uniform vec3 uMid;
          uniform vec3 uHorizon;
          uniform vec3 uGround;
          uniform vec3 uSunDir;
          varying vec3 vDir;
          float h21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
          float n2(vec2 p) {
            vec2 i = floor(p); vec2 f = fract(p); vec2 u = f*f*(3.0-2.0*f);
            return mix(mix(h21(i), h21(i+vec2(1,0)), u.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), u.x), u.y);
          }
          void main() {
            float y = vDir.y;
            vec3 col = y >= 0.0
              ? mix(mix(uHorizon, uMid, smoothstep(0.0, 0.25, y)), uTop, smoothstep(0.22, 0.8, y))
              : mix(uHorizon * 0.65, uGround, smoothstep(0.0, -0.35, y));
            if (y > 0.05) {
              vec2 uv = vDir.xz / (y + 0.28) * 1.8;
              float c = smoothstep(0.42, 0.82, n2(uv) * 0.65 + n2(uv * 2.3) * 0.35);
              col = mix(col, vec3(1.18, 1.14, 1.06), c * smoothstep(0.05, 0.25, y) * 0.72);
            }
            float sun = max(dot(vDir, uSunDir), 0.0);
            col += vec3(1.0, 0.92, 0.72) * (pow(sun, 12.0) * 1.8 + pow(sun, 90.0) * 4.8);
            gl_FragColor = vec4(col, 1.0);
          }
        `,
      });
      envScene.add(new THREE.Mesh(skyGeo, skyMat));

      // Subtle cloud/softbox highlight strips around the horizon for sharp automotive body-line reflections
      const stripMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.4, 1.25, 1.05), side: THREE.DoubleSide });
      const coolStripMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 1.2, 1.45), side: THREE.DoubleSide });
      const addStrip = (w, h, px, py, pz, mat) => {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
        m.position.set(px, py, pz);
        m.lookAt(0, 0, 0);
        envScene.add(m);
      };
      addStrip(14, 3.2, 12, 7.5, -14, stripMat);
      addStrip(16, 2.6, -15, 6.2, -10, coolStripMat);
      addStrip(18, 2.4, 0, 12, 8, coolStripMat);
      addStrip(12, 2.2, 14, 3.2, 12, stripMat);

      const target = this.pmrem.fromScene(envScene, 0.02);
      this.setEnvTarget(target);
    } catch (err) {
      // Fallback gracefully to Three.js RoomEnvironment if shader env fails on older GPUs
      try {
        const room = new RoomEnvironment();
        this.setEnvTarget(this.pmrem.fromScene(room, 0.04));
        room.dispose?.();
      } catch {
        console.warn('[environment] PMREM fallback failed:', err);
      }
    }
  }

  tryLoadHDRI(hdrUrl) {
    const loader = new RGBELoader();
    loader.load(
      hdrUrl,
      (hdrTex) => {
        hdrTex.mapping = THREE.EquirectangularReflectionMapping;
        const target = this.pmrem.fromEquirectangular(hdrTex);
        hdrTex.dispose();
        this.setEnvTarget(target);
        this.updateLighting(this.nightFactor);
      },
      undefined,
      () => {
        // Silently stay on procedural golden-hour PMREM if no .hdr file is present
      }
    );
  }

  setEnvTarget(target) {
    if (this.currentEnvTarget) {
      this.currentEnvTarget.dispose();
    }
    this.currentEnvTarget = target;
    this.scene.environment = target.texture;
  }

  updateLighting(timeFactor, rainFactor = 0) {
    this.nightFactor = timeFactor;
    // Day (0.0): crisp bright sky; Sunset (0.5): rich warm reflection; Night (1.0): moody moonlight
    const sunsetBoost = Math.sin(Math.min(1, Math.max(0, timeFactor)) * Math.PI) * 0.14;
    const baseEnv = THREE.MathUtils.lerp(1.10, 0.30, timeFactor) + sunsetBoost;
    const wetBoost = rainFactor * 0.22; // Wet glossy reflections in Monsoon rain!
    if ('environmentIntensity' in this.scene) {
      this.scene.environmentIntensity = Math.min(1.35, baseEnv * (1 - rainFactor * 0.22) + wetBoost);
    }
    const baseExp = THREE.MathUtils.lerp(1.12, 0.90, timeFactor) + sunsetBoost * 0.25;
    this.renderer.toneMappingExposure = THREE.MathUtils.lerp(baseExp, baseExp * 0.90, rainFactor);
  }

  dispose() {
    if (this.currentEnvTarget) this.currentEnvTarget.dispose();
    this.pmrem.dispose();
  }
}

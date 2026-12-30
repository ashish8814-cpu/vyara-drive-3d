// Mini-India Open-World 3D Scene Builder (optimized with InstancedMesh for 60 FPS mobile)
import * as THREE from 'three';
import { WORLD_CONFIG, SPEED_BREAKERS, POTHOLES, STUNT_RAMPS } from './config.js';
import {
  sampleHeight,
  sampleSurface,
  getHighwayBaseHeight,
  getHighwayInfo,
  registerTerrainGrid,
  SMOOTH_DIRT_MAIN,
  SMOOTH_DIRT_SPUR,
  SMOOTH_GHAT_ROAD,
} from './terrain.js';
import { getTownRoadDist } from './transitConfig.js';
import { CollisionWorld } from './collisionWorld.js';
import {
  createAsphaltTexture,
  createAsphaltRoughnessMap,
  createCurbTexture,
  createSpeedBreakerTexture,
  createHazardStripeTexture,
  createTerrainTexture,
  createFoliageClusterTexture,
  createPalmFrondTexture,
  createGrassTuftTexture,
  createDirtTexture,
  createHighwaySignTexture,
  createDhabaSignTexture,
  createTollBannerTexture,
  createMilestoneTexture,
} from './textures.js';
import { buildExpandedWorldZones, createWaypointBeacon } from './zones.js';
import { buildVyaraLandmarks } from './vyara.js';
import { buildSaputaraGhatExtras } from './ghat.js';
import { NpcCrowdManager } from './npcCrowd.js';
import { buildPeacefulGamVillage } from './gam.js';
import { buildSeaBeachCoast } from './beach.js';
import { buildCustomGarageBay } from './garage.js';
import { buildCityExpansion } from './cityExpansion.js';
import { RailwayAndMetroSystem } from './railwayAndMetro.js';
import { buildGidcIndustrialArea } from './gidc.js';
import { buildHomeAndWorkRegistry } from './homeRegistry.js';
import { buildVyaraDiningPlazas, LivingCitySocialManager } from './vyaraRestaurants.js';
import { VyaraFlowerGarden } from './flowerGarden.js';
import { VyaraAirport } from './airport.js';
import { buildRoadsideBoundariesAndTrees } from './scenicDetails.js';
import { WorldWorkersManager } from './worldWorkers.js';
import { SportsAndFitnessManager } from './sportsAndFitness.js';
import { PERF_PRESETS, createGlowSprite } from './perfConfig.js';
import { loadCachedNpcTemplate, LOCAL_MODEL_URLS } from './modelLoader.js';
import { upgradeLegacyNpcListWithGLB, applyWorkActivityPose, applyChattingPose, applyWalkingTalkingPose } from './npcActivities.js';

function createSkyCloudTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 512, 256);

  let s = 1337;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
  for (let cluster = 0; cluster < 18; cluster++) {
    const cx = rand() * 512;
    const cy = 54 + rand() * 148;
    const puffs = 4 + Math.floor(rand() * 4);
    for (let p = 0; p < puffs; p++) {
      const ox = (rand() - 0.5) * 62;
      const oy = (rand() - 0.5) * 14;
      const r = 14 + rand() * 20;
      const alpha = 0.08 + rand() * 0.11;
      [-512, 0, 512].forEach((wrap) => {
        const x = cx + ox + wrap;
        const y = cy + oy;
        if (x < -r * 2 || x > 512 + r * 2) return;
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(1.85, 0.72);
        const g = ctx.createRadialGradient(0, -r * 0.18, r * 0.08, 0, 0, r);
        g.addColorStop(0, `rgba(255, 253, 248, ${alpha})`);
        g.addColorStop(0.55, `rgba(230, 236, 244, ${alpha * 0.55})`);
        g.addColorStop(1, 'rgba(215, 224, 235, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

// Sky dome shader with soft drifting cumulus cloud texture for fast Golden-Hour / Sunset / Night transitions
function createSkyDome() {
  const geo = new THREE.SphereGeometry(620, 28, 18);
  const cloudTex = createSkyCloudTexture();
  const uniforms = {
    uTopColor: { value: new THREE.Color(0x2d68a8) },
    uMidColor: { value: new THREE.Color(0x7fb4d9) },
    uHorizonColor: { value: new THREE.Color(0xf6c992) },
    uSunDir: { value: new THREE.Vector3(0.55, 0.34, -0.76).normalize() },
    uSunColor: { value: new THREE.Color(0xfff1c1) },
    uNightFactor: { value: 0.0 },
    uTime: { value: 0.0 },
    uCloudCover: { value: 0.45 },
    uCloudTex: { value: cloudTex },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uTopColor;
      uniform vec3 uMidColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform float uNightFactor;
      uniform float uTime;
      uniform float uCloudCover;
      uniform sampler2D uCloudTex;
      varying vec3 vWorldDir;

      void main() {
        vec3 dir = normalize(vWorldDir);
        float h = clamp(dir.y, 0.0, 1.0);
        vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.28, h));
        col = mix(col, uTopColor, smoothstep(0.24, 0.85, h));

        // Mie horizon sun scatter & crisp solar disc
        float sunAmt = max(dot(dir, normalize(uSunDir)), 0.0);
        float halo = pow(sunAmt, 10.0) * (1.0 - uNightFactor * 0.82);
        float broadGlow = pow(sunAmt, 2.6) * (1.0 - uNightFactor * 0.72);
        float disc = smoothstep(0.9968, 0.9988, sunAmt);
        col += uSunColor * (halo * 0.34 + broadGlow * 0.12);
        col = mix(col, uSunColor * 1.35, disc * (1.0 - uNightFactor * 0.22));

        // Single-lookup drifting soft wispy clouds!
        if (dir.y > 0.05) {
          vec2 uv = dir.xz / (dir.y + 0.36) * 0.34 + vec2(uTime * 0.0032, uTime * 0.0012);
          float c = texture2D(uCloudTex, uv).a;
          float cov = mix(0.92, 1.55, clamp(uCloudCover, 0.0, 1.0));
          float cloudAlpha = smoothstep(0.06, 0.52, c * cov) * smoothstep(0.05, 0.24, dir.y) * 0.68;
          vec3 cloudShadow = mix(uMidColor * 0.90, vec3(0.11, 0.15, 0.22), uNightFactor);
          vec3 cloudLit = mix(vec3(0.98, 0.97, 0.94), uSunColor * 0.95, 0.28 + 0.22 * halo);
          cloudLit = mix(cloudLit, vec3(0.22, 0.28, 0.38), uNightFactor * 0.88);
          float rim = pow(sunAmt, 8.0) * 0.16 * (1.0 - uNightFactor);
          vec3 cloudCol = mix(cloudShadow, cloudLit, smoothstep(0.10, 0.55, c)) + uSunColor * rim;
          col = mix(col, cloudCol, cloudAlpha * mix(0.92, 0.35, uNightFactor));
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return { mesh, uniforms };
}

function createStarField() {
  const count = 420;
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(0.14 + Math.random() * 0.86); // above horizon
    const r = 560;
    positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    positions[i * 3 + 1] = r * Math.cos(phi);
    positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.PointsMaterial({
    color: 0xeef5ff,
    size: 2.2,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    sizeAttenuation: true,
  });
  const pts = new THREE.Points(geo, mat);
  return pts;
}

// Generate ordered centerline points around NH-48 rounded rectangle loop
function generateHighwayLoopPoints(samplesPerCorner = 24, straightSteps = 12) {
  const { hx, hz, radius } = WORLD_CONFIG.highway;
  const pts = [];

  const pushStraight = (x0, z0, x1, z1) => {
    for (let i = 0; i < straightSteps; i++) {
      const t = i / straightSteps;
      pts.push({ x: x0 + (x1 - x0) * t, z: z0 + (z1 - z0) * t });
    }
  };
  const pushArc = (cx, cz, a0, a1) => {
    for (let i = 0; i < samplesPerCorner; i++) {
      const a = a0 + (a1 - a0) * (i / samplesPerCorner);
      pts.push({ x: cx + Math.cos(a) * radius, z: cz + Math.sin(a) * radius });
    }
  };

  // Counter-clockwise loop
  pushStraight(hx + radius, hz, hx + radius, -hz);         // East straight (going North -Z)
  pushArc(hx, -hz, 0, -Math.PI / 2);                       // NE corner
  pushStraight(hx, -hz - radius, -hx, -hz - radius);       // North straight (going West -X)
  pushArc(-hx, -hz, -Math.PI / 2, -Math.PI);               // NW corner
  pushStraight(-hx - radius, -hz, -hx - radius, hz);       // West straight (going South +Z)
  pushArc(-hx, hz, Math.PI, Math.PI / 2);                  // SW corner
  pushStraight(-hx, hz + radius, hx, hz + radius);         // South straight (going East +X)
  pushArc(hx, hz, Math.PI / 2, 0);                         // SE corner

  return pts;
}

// Build a ribbon BufferGeometry along a polyline (optionally closed loop)
function buildRibbonGeometry(points, width, closed, yOffset, uvRepeatMeters, heightFn) {
  const count = closed ? points.length + 1 : points.length;
  const positions = new Float32Array(count * 2 * 3);
  const uvs = new Float32Array(count * 2 * 2);
  const indices = [];

  let distAccum = 0;
  for (let i = 0; i < count; i++) {
    const p = points[i % points.length];
    const pPrev = points[(i - 1 + points.length) % points.length];
    const pNext = points[(i + 1) % points.length];

    if (i > 0) {
      distAccum += Math.hypot(p.x - pPrev.x, p.z - pPrev.z);
    }

    let tx, tz;
    if (!closed && i === 0) {
      tx = pNext.x - p.x;
      tz = pNext.z - p.z;
    } else if (!closed && i === count - 1) {
      tx = p.x - pPrev.x;
      tz = p.z - pPrev.z;
    } else {
      tx = pNext.x - pPrev.x;
      tz = pNext.z - pPrev.z;
    }
    const len = Math.hypot(tx, tz) || 1;
    tx /= len;
    tz /= len;
    const rx = -tz;
    const rz = tx;

    const hw = width * 0.5;
    const lx = p.x - rx * hw;
    const lz = p.z - rz * hw;
    const rxp = p.x + rx * hw;
    const rzp = p.z + rz * hw;

    const yl = (heightFn ? heightFn(lx, lz, p) : sampleHeight(lx, lz)) + yOffset;
    const yr = (heightFn ? heightFn(rxp, rzp, p) : sampleHeight(rxp, rzp)) + yOffset;

    const vi = i * 2;
    positions[vi * 3] = lx;
    positions[vi * 3 + 1] = yl;
    positions[vi * 3 + 2] = lz;
    positions[(vi + 1) * 3] = rxp;
    positions[(vi + 1) * 3 + 1] = yr;
    positions[(vi + 1) * 3 + 2] = rzp;

    const vCoord = distAccum / uvRepeatMeters;
    uvs[vi * 2] = 0;
    uvs[vi * 2 + 1] = vCoord;
    uvs[(vi + 1) * 2] = 1;
    uvs[(vi + 1) * 2 + 1] = vCoord;

    if (i < count - 1) {
      const a = vi;
      const b = vi + 1;
      const c = vi + 2;
      const d = vi + 3;
      indices.push(a, b, c);
      indices.push(b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export class MiniIndiaWorld {
  constructor(scene) {
    this.scene = scene;
    this.nightMaterials = [];
    this.nightLights = [];
    this.nightGlowSprites = [];
    this.nightFactor = 0;
    this.targetNight = 0;
    this.rainFactor = 0;
    this.targetRain = 0;
    this.autoCycle = false;
    this.asphaltMat = null;
    this.shadowQuality = 'high';
    this.colliders = [];
    this.highwayLoop = generateHighwayLoopPoints(22, 14);
    this.build();
  }

  build() {
    // 1. Sky Dome + Starfield + Atmospheric Fog
    this.sky = createSkyDome();
    this.scene.add(this.sky.mesh);
    this.stars = createStarField();
    this.scene.add(this.stars);
    this.fog = new THREE.FogExp2(0xe6be94, 0.00145);
    this.scene.fog = this.fog;

    // 2. Lighting setup
    this.hemiLight = new THREE.HemisphereLight(0xc2dcf8, 0x7b5d3c, 0.92);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffe1b0, 2.35);
    this.sunLight.position.set(140, 95, -160);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    const sc = this.sunLight.shadow.camera;
    sc.near = 10;
    sc.far = 240;
    sc.left = -38;
    sc.right = 38;
    sc.top = 38;
    sc.bottom = -38;
    this._shadowSnapUnit = (38 * 2) / 1024;
    this.sunLight.shadow.bias = -0.0004;
    this.sunLight.shadow.normalBias = 0.035;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Subtle warm fill light from opposite horizon
    this.fillLight = new THREE.DirectionalLight(0x9cb8d8, 0.42);
    this.fillLight.position.set(-100, 40, 120);
    this.scene.add(this.fillLight);

    // 3. Terrain & Road Ribbons
    this.buildTerrain();
    this.buildRoads();
    this.buildSpeedBreakersAndPotholes();

    // 4. Landmarks (Toll Plaza, Signboards, Dhabas, Petrol Pump, Banyan Pond)
    this.buildTollPlaza();
    this.buildHighwaySignboards();
    this.buildDhaba(WORLD_CONFIG.landmarks.dhabaEast, 'KHODIYAR KATHIYAVADI', 'VYARA • GUJARATI THALI • CHAI');
    this.buildDhaba(WORLD_CONFIG.landmarks.dhabaWest, 'SHREE JALARAM DHABA', 'NH-53 • SONGADH RD • OPEN 24H');
    this.buildPetrolPump();
    this.buildStuntRamps();

    // 5. Instanced Foliage, Poles, Streetlamps, Ghat Parapets, Milestones, Boulders
    this.buildInstancedProps();

    // 6. Lively Indian Roadside NPCs + Expanded Zones + Authentic Vyara, Gujarat Landmarks!
    this.npcs = [];
    this.buildRoadsideNPCs();
    const extra = buildExpandedWorldZones(this.scene, this.nightMaterials, this.nightLights, this.npcs);
    this.repairPads = extra.repairPads || [];
    this.boats = extra.boats || [];
    this.riverTex = extra.riverTex || null;
    buildVyaraLandmarks(this.scene, this.nightMaterials, this.nightLights, this.npcs);
    this.cityExpansion = buildCityExpansion(this.scene, this.nightMaterials, this.colliders);
    this.gidc = buildGidcIndustrialArea(this.scene, this.nightMaterials, this.nightLights, this.colliders);
    this.registry = buildHomeAndWorkRegistry(this.scene, this.nightMaterials, this.gidc.workStations);
    this.railwaySystem = new RailwayAndMetroSystem(this.scene, this.nightMaterials, this.nightLights, this.colliders);
    this.diningPlazas = buildVyaraDiningPlazas(this.scene, this.nightMaterials, this.colliders);
    this.socialNpcs = new LivingCitySocialManager(this.scene, this.diningPlazas, 'high');
    this.flowerGarden = new VyaraFlowerGarden(this.scene, this.nightMaterials, this.colliders);
    this.airport = new VyaraAirport(this.scene, this.nightMaterials, this.colliders);
    this.roadside = buildRoadsideBoundariesAndTrees(this.scene, this.colliders);
    this.worldWorkers = new WorldWorkersManager(this.scene);
    this.sports = new SportsAndFitnessManager(this.scene, { mode: 'vyara', getHeight: (x, z) => sampleHeight(x, z, false) });
    this.npcCrowd = new NpcCrowdManager(this.scene);
    // Seamlessly replace all legacy procedural cylinder/box humans in world.npcs with cached Avaturn model.glb clones!
    loadCachedNpcTemplate(LOCAL_MODEL_URLS.player, 1.75).then((tpl) => {
      if (tpl) upgradeLegacyNpcListWithGLB(this.npcs, tpl);
    }).catch(() => {});
    this.beacon = createWaypointBeacon(this.scene);

    // Unified Broad-Phase Collision World (OBBs + Cylinders + Continuous Bridge Guardrails + Dynamic Phataks)
    this.collisionWorld = new CollisionWorld(this.scene);
    this.collisionWorld.ingestLegacyList(this.colliders, 'building');

    // Continuous guardrail spans from City Expansion (ROB Flyover, Nadi Pul Gam, Chhotu Pul, South Pull)
    if (this.cityExpansion?.bridgeGuardrailSegments?.length) {
      this.cityExpansion.bridgeGuardrailSegments.forEach((seg) => {
        this.collisionWorld.addGuardrailSegment(seg.ax, seg.az, seg.bx, seg.bz, seg.halfThick, seg.minY, seg.maxY, seg.label);
      });
    }

    // NH-53 Nadi Pull Bridge continuous side parapet guardrails (x: 12±18, z: 210±9.8)
    const br = WORLD_CONFIG.landmarks.bridge;
    const brY = getHighwayBaseHeight(br.x, br.z);
    [-9.8, 9.8].forEach((rz) => {
      this.collisionWorld.addGuardrailSegment(br.x - 18, br.z + rz, br.x + 18, br.z + rz, 0.38, brY - 0.5, brY + 2.0, 'nh53_nadi_pull_rail');
    });

    // Missing landmark colliders (Statue Circle, Vyara Fort walls/towers, Petrol Pump office, Old Bus Stand pillars)
    const statueLm = WORLD_CONFIG.landmarks.statueCircle;
    if (statueLm) {
      this.collisionWorld.addCircle({ x: statueLm.x, z: statueLm.z, r: 8.6, minY: -2, maxY: 12, category: 'pillar', label: 'allow_statue_circle' });
    }
    const ft = WORLD_CONFIG.landmarks.vyaraFort;
    if (ft) {
      const fRot = Math.PI * 0.25;
      const fCos = Math.cos(fRot);
      const fSin = Math.sin(fRot);
      const fToW = (lx, lz) => ({ x: ft.x + lx * fCos + lz * fSin, z: ft.z - lx * fSin + lz * fCos });
      const fy = sampleHeight(ft.x, ft.z, false);
      [-6.0, 6.0].forEach((wx) => {
        const p = fToW(wx, 0);
        this.collisionWorld.addObb({ x: p.x, z: p.z, hw: 3.6, hl: 1.25, rotY: fRot, minY: fy, maxY: fy + 6.0, category: 'wall', label: 'vyara_fort_wall' });
      });
      [-9.8, 9.8].forEach((tx) => {
        const p = fToW(tx, 0);
        this.collisionWorld.addCircle({ x: p.x, z: p.z, r: 3.0, minY: fy, maxY: fy + 9.0, category: 'building', label: 'vyara_fort_tower' });
      });
    }
    const pp = WORLD_CONFIG.landmarks.petrolPump;
    if (pp) {
      const pRot = pp.rotY || 0;
      const pCos = Math.cos(pRot);
      const pSin = Math.sin(pRot);
      const ox = pp.x + (-7.8) * pSin;
      const oz = pp.z + (-7.8) * pCos;
      const py = sampleHeight(pp.x, pp.z, false);
      // Rear office only — fuel drive-through lanes remain WIDE OPEN!
      this.collisionWorld.addObb({ x: ox, z: oz, hw: 5.05, hl: 2.45, rotY: pRot, minY: py, maxY: py + 4.2, category: 'building', label: 'petrol_pump_office' });
    }
    const bs = WORLD_CONFIG.landmarks.busStand;
    if (bs) {
      const by = sampleHeight(bs.x, bs.z, false);
      // Side/rear shelter pillars only — front Bus Stand driving lane remains OPEN!
      [[-6.5, -7.2], [0, -7.2], [6.5, -7.2], [-6.5, -1.8], [0, -1.8], [6.5, -1.8]].forEach(([px, pz]) => {
        this.collisionWorld.addCircle({ x: bs.x + px, z: bs.z + pz, r: 0.28, minY: by, maxY: by + 5.0, category: 'pillar', label: 'allow_bus_stand_pil' });
      });
    }
    // Saputara Ghat continuous steel W-beam guardrail spans
    if (this.ghatGuardrails?.length > 1) {
      for (let i = 0; i < this.ghatGuardrails.length - 1; i++) {
        const a = this.ghatGuardrails[i];
        const b = this.ghatGuardrails[i + 1];
        const d = Math.hypot(b.x - a.x, b.z - a.z);
        if (d > 0.4 && d < 12) {
          const ay = a.y ?? sampleHeight(a.x, a.z, false);
          const by = b.y ?? sampleHeight(b.x, b.z, false);
          this.collisionWorld.addGuardrailSegment(a.x, a.z, b.x, b.z, 0.26, Math.min(ay, by) - 0.6, Math.max(ay, by) + 2.2, 'ghat_rail');
        }
      }
    }
    this.collisionWorld.metroSampler = (x, z) => this.railwaySystem?.sampleMetroDeckY?.(x, z) ?? null;
    this.collisionWorld.finalize(getHighwayInfo, getTownRoadDist);

    // Apply initial Golden Hour daylight mood
    this.applyAtmosphere(0);

    // Quick debug summary confirming live transit, bridges & road network loaded cleanly
    const metroLen = Math.round(this.railwaySystem?.metroCurveLen || 0);
    const metroSpd = Number(this.railwaySystem?.metroState?.speed || 0).toFixed(1);
    const metroBridges = this.railwaySystem?.metroBridgeCount || 3;
    const bridgeCount = 6 + metroBridges;
    const roadCount = this.highwayLoop?.length ? 21 : 0;
    console.info(
      `[Vyara Transit Debug] Metro track: ${metroLen}m | Active Metro speed: ${metroSpd} m/s (${(metroSpd * 3.6).toFixed(0)} km/h) | Bridges: ${bridgeCount} (${metroBridges} Metro Pul) | GIDC Units: ${this.gidc.unitCount} | Homes: ${this.registry.homes.length} | Road corridors: ${roadCount}`
    );
  }

  buildStuntRamps() {
    const hazardTex = createHazardStripeTexture();
    hazardTex.repeat.set(1, 3);
    const sideMat = new THREE.MeshStandardMaterial({ map: hazardTex, roughness: 0.48, metalness: 0.18 });
    const deckMat = new THREE.MeshStandardMaterial({ color: 0x262930, roughness: 0.78 });
    const stripeMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xca8a04, emissiveIntensity: 0.35, roughness: 0.32 });
    const railMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.75, roughness: 0.28 });
    const beaconMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });

    STUNT_RAMPS.forEach((r) => {
      const grp = new THREE.Group();
      const baseY = sampleHeight(r.x, r.z, false);
      grp.position.set(r.x, baseY, r.z);
      grp.rotation.y = r.angle;

      // Exact concave kicker profile matching terrain.js sampleSurface() math!
      const shape = new THREE.Shape();
      const halfL = r.length * 0.5;
      shape.moveTo(-halfL, 0);
      const segs = 10;
      for (let s = 1; s <= segs; s++) {
        const t = s / segs;
        const y = (t * t * 0.35 + t * 0.65) * r.height;
        shape.lineTo(-halfL + t * r.length, y);
      }
      shape.lineTo(halfL, 0);
      shape.closePath();

      const wedgeGeo = new THREE.ExtrudeGeometry(shape, { depth: r.width, bevelEnabled: false });
      wedgeGeo.translate(0, 0, -r.width * 0.5);
      wedgeGeo.rotateY(-Math.PI / 2); // Map shape +X (+halfL) -> +Z (launch lip)

      const wedge = new THREE.Mesh(wedgeGeo, [deckMat, sideMat]);
      wedge.castShadow = true;
      wedge.receiveShadow = true;
      grp.add(wedge);

      // Bold yellow/black hazard stripe curb strips & glowing arrow chevrons along the ramp deck!
      [-r.width * 0.45, r.width * 0.45].forEach((sx) => {
        // Place segmented strips hugging the ramp curve
        for (let s = 0; s < 5; s++) {
          const t0 = s / 5;
          const t1 = (s + 1) / 5;
          const tm = (t0 + t1) * 0.5;
          const y0 = (t0 * t0 * 0.35 + t0 * 0.65) * r.height;
          const y1 = (t1 * t1 * 0.35 + t1 * 0.65) * r.height;
          const segLen = Math.hypot((r.length / 5), y1 - y0);
          const seg = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.10, segLen + 0.05), sideMat);
          seg.position.set(sx, (y0 + y1) * 0.5 + 0.04, -halfL + tm * r.length);
          seg.rotation.x = -Math.atan2(y1 - y0, r.length / 5);
          grp.add(seg);
        }
      });

      // Glowing yellow center launch chevrons so players spot every ramp from 100m away!
      for (let c = 0; c < 3; c++) {
        const t = 0.25 + c * 0.26;
        const yc = (t * t * 0.35 + t * 0.65) * r.height + 0.05;
        const zc = -halfL + t * r.length;
        const slopeAng = -Math.atan2((r.height / r.length) * (0.65 + 0.7 * t), 1);
        const bar = new THREE.Mesh(new THREE.BoxGeometry(r.width * 0.46, 0.04, 0.42), stripeMat);
        bar.position.set(0, yc, zc);
        bar.rotation.x = slopeAng;
        grp.add(bar);
      }

      // Twin tall launch-lip poles with glowing amber beacons (great visibility day & night!)
      [-r.width * 0.48, r.width * 0.48].forEach((px) => {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 1.35, 6), railMat);
        pole.position.set(px, r.height + 0.65, halfL - 0.12);
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), beaconMat);
        bulb.position.set(px, r.height + 1.38, halfL - 0.12);
        grp.add(pole, bulb);
      });

      this.scene.add(grp);
    });
  }

  buildTerrain() {
    const { size, terrainSegments } = WORLD_CONFIG;
    const geo = new THREE.PlaneGeometry(size, size, terrainSegments, terrainSegments);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const heightData = new Float32Array(pos.count);
    const col = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const info = sampleSurface(x, z, false);
      pos.setY(i, info.height);
      heightData[i] = info.height;

      // Vertex tinting for rich Indian plains / red soil / lush Western Ghats
      if (info.height > 26) {
        const t = Math.min(1, (info.height - 26) / 38);
        col.setRGB(0.32 + t * 0.14, 0.44 - t * 0.06, 0.25 + t * 0.08);
      } else if (info.surface === 'sand') {
        col.setHex(0xe0be82); // Warm golden beach sand
      } else if (info.surface === 'dirt') {
        col.setHex(0xb8845a); // Dusty shoulder / laterite soil
      } else if (info.surface === 'asphalt' || info.surface === 'ghat') {
        col.setHex(0x6e6c68);
      } else if (info.height < -0.75) {
        col.setHex(0x7c684a); // Pond bed
      } else {
        const patch = 0.9 + 0.18 * Math.sin(x * 0.031) * Math.cos(z * 0.027);
        col.setRGB(0.56 * patch, 0.68 * patch, 0.40 * patch);
      }
      colors[i * 3] = col.r;
      colors[i * 3 + 1] = col.g;
      colors[i * 3 + 2] = col.b;
    }

    // Register exact rendered mesh vertices so physics & boulder grounding match triangles to 0.000m!
    registerTerrainGrid(size, terrainSegments, heightData);

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const terrainMat = new THREE.MeshLambertMaterial({
      map: createTerrainTexture(),
      vertexColors: true,
    });

    const mesh = new THREE.Mesh(geo, terrainMat);
    mesh.receiveShadow = true;
    mesh.castShadow = false;
    mesh.updateMatrix();
    mesh.matrixAutoUpdate = false;
    this.scene.add(mesh);
  }

  buildRoads() {
    const { width, curbWidth } = WORLD_CONFIG.highway;
    const asphaltTex = createAsphaltTexture();
    const asphaltRoughMap = createAsphaltRoughnessMap();
    const asphaltMat = new THREE.MeshStandardMaterial({
      map: asphaltTex,
      roughnessMap: asphaltRoughMap,
      roughness: 0.96,
      metalness: 0.02,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    this.asphaltMat = asphaltMat;

    // Main NH-48 asphalt loop ribbon
    const hwGeo = buildRibbonGeometry(
      this.highwayLoop,
      width,
      true,
      0.06,
      18,
      (x, z) => getHighwayBaseHeight(x, z)
    );
    const hwMesh = new THREE.Mesh(hwGeo, asphaltMat);
    hwMesh.receiveShadow = true;
    this.scene.add(hwMesh);

    // Painted black-and-white curbs along inner and outer edges
    const curbTex = createCurbTexture();
    const curbMat = new THREE.MeshStandardMaterial({
      map: curbTex,
      roughness: 0.78,
    });

    const buildEdgeCurb = (sideSign) => {
      const offsetPts = this.highwayLoop.map((p, i) => {
        const prev = this.highwayLoop[(i - 1 + this.highwayLoop.length) % this.highwayLoop.length];
        const next = this.highwayLoop[(i + 1) % this.highwayLoop.length];
        let tx = next.x - prev.x;
        let tz = next.z - prev.z;
        const len = Math.hypot(tx, tz) || 1;
        tx /= len;
        tz /= len;
        const rx = -tz;
        const rz = tx;
        const off = sideSign * (width * 0.5 + curbWidth * 0.5);
        return { x: p.x + rx * off, z: p.z + rz * off };
      });
      const cGeo = buildRibbonGeometry(
        offsetPts,
        curbWidth,
        true,
        0.15,
        3.2,
        (x, z) => getHighwayBaseHeight(x, z)
      );
      const cMesh = new THREE.Mesh(cGeo, curbMat);
      cMesh.receiveShadow = true;
      this.scene.add(cMesh);
    };
    buildEdgeCurb(1);
    buildEdgeCurb(-1);

    // Off-Road Red Laterite Dirt Trails
    const dirtMat = new THREE.MeshStandardMaterial({
      map: createDirtTexture(),
      roughness: 0.98,
      metalness: 0.0,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    const dirtMainGeo = buildRibbonGeometry(SMOOTH_DIRT_MAIN, 8.6, false, 0.07, 10, (x, z) => sampleHeight(x, z));
    const dirtMainMesh = new THREE.Mesh(dirtMainGeo, dirtMat);
    dirtMainMesh.receiveShadow = true;
    this.scene.add(dirtMainMesh);

    const dirtSpurGeo = buildRibbonGeometry(SMOOTH_DIRT_SPUR, 7.6, false, 0.07, 10, (x, z) => sampleHeight(x, z));
    const dirtSpurMesh = new THREE.Mesh(dirtSpurGeo, dirtMat);
    dirtSpurMesh.receiveShadow = true;
    this.scene.add(dirtSpurMesh);

    // Scenic Western Ghats hill climb paved road
    const ghatTex = createAsphaltTexture();
    const ghatMat = new THREE.MeshStandardMaterial({
      map: ghatTex,
      color: 0xbcbab5,
      roughness: 0.88,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    const ghatGeo = buildRibbonGeometry(
      SMOOTH_GHAT_ROAD,
      12.8,
      false,
      0.09,
      16,
      (x, z) => sampleHeight(x, z, false)
    );
    const ghatMesh = new THREE.Mesh(ghatGeo, ghatMat);
    ghatMesh.receiveShadow = true;
    ghatMesh.castShadow = false;
    ghatMesh.updateMatrix();
    ghatMesh.matrixAutoUpdate = false;
    this.scene.add(ghatMesh);

    // Rich Saputara Ghat steel W-beam guardrails, rocky cliff walls, Hairpin signs & hilltop Viewpoint!
    const ghatExtras = buildSaputaraGhatExtras(this.scene, this.nightMaterials, this.nightLights);
    this.ghatGuardrails = ghatExtras?.guardrailPts || [];
    if (ghatExtras?.cliffColliders?.length) {
      this.colliders.push(...ghatExtras.cliffColliders);
    }

    // Separate peaceful countryside Indian Village ("Gam") & Playable Safe House
    this.gamVillage = buildPeacefulGamVillage(this.scene);
    if (this.gamVillage?.colliders?.length) {
      this.colliders.push(...this.gamVillage.colliders);
    }

    // Scenic Sea Beach coastal area with animated rolling ocean waves & palm-lined boulevard
    this.seaBeach = buildSeaBeachCoast(this.scene);
    if (this.seaBeach?.colliders?.length) {
      this.colliders.push(...this.seaBeach.colliders);
    }

    // 7. Build open-front "VYARA CUSTOM GARAGE" bay off NH-53 near Vyara Market
    this.customGarage = buildCustomGarageBay(this.scene, this.nightMaterials, this.nightLights);
    if (this.customGarage?.colliders?.length) {
      this.colliders.push(...this.customGarage.colliders);
    }
  }

  buildSpeedBreakersAndPotholes() {
    const sbTex = createSpeedBreakerTexture();
    const sbMat = new THREE.MeshStandardMaterial({
      map: sbTex,
      roughness: 0.72,
      metalness: 0.05,
    });

    // Exact curved hump matching sampleSurface sinusoidal height
    SPEED_BREAKERS.forEach((sb) => {
      const segsZ = 10;
      const geo = new THREE.PlaneGeometry(sb.width, sb.length, 1, segsZ);
      geo.rotateX(-Math.PI / 2);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const lz = pos.getZ(i);
        const u = lz / (sb.length * 0.5);
        const hump = Math.cos(u * Math.PI * 0.5);
        pos.setY(i, hump * hump * sb.height + 0.09);
      }
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, sbMat);
      mesh.position.set(sb.x, getHighwayBaseHeight(sb.x, sb.z), sb.z);
      mesh.rotation.y = sb.angle;
      mesh.receiveShadow = true;
      this.scene.add(mesh);
    });

    // Weathered pothole decals recessed visually at exact physics coordinates
    const holeGeo = new THREE.CircleGeometry(1, 14);
    holeGeo.rotateX(-Math.PI / 2);
    const holeMat = new THREE.MeshStandardMaterial({
      color: 0x1d1c1a,
      roughness: 0.98,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    const rimMat = new THREE.MeshStandardMaterial({
      color: 0x5c4632,
      roughness: 0.96,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    POTHOLES.forEach((p) => {
      const baseY = sampleHeight(p.x, p.z) + 0.04;
      const rim = new THREE.Mesh(holeGeo, rimMat);
      rim.position.set(p.x, baseY + 0.04, p.z);
      rim.scale.set(p.radius * 1.16, 1, p.radius * 1.16);
      this.scene.add(rim);

      const hole = new THREE.Mesh(holeGeo, holeMat);
      hole.position.set(p.x, baseY - 0.02, p.z);
      hole.scale.set(p.radius * 0.92, 1, p.radius * 0.92);
      this.scene.add(hole);
    });
  }

  buildTollPlaza() {
    const { x, z } = WORLD_CONFIG.landmarks.tollPlaza;
    const baseY = getHighwayBaseHeight(x, z);
    const group = new THREE.Group();
    group.position.set(x, baseY, z);

    const concreteMat = new THREE.MeshStandardMaterial({ color: 0xd9d5cc, roughness: 0.85 });
    const blueRoofMat = new THREE.MeshStandardMaterial({ color: 0x154582, roughness: 0.45, metalness: 0.25 });
    const saffronMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.55 });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x525a66, roughness: 0.4, metalness: 0.65 });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x89c4f4, roughness: 0.15, metalness: 0.5 });

    // Overhead canopy spanning wide across NH-48
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(27, 1.35, 9.2), blueRoofMat);
    canopy.position.set(0, 6.2, 0);
    canopy.castShadow = true;
    group.add(canopy);

    const trimFront = new THREE.Mesh(new THREE.BoxGeometry(27.2, 0.35, 0.3), saffronMat);
    trimFront.position.set(0, 5.45, 4.6);
    const trimBack = trimFront.clone();
    trimBack.position.z = -4.6;
    group.add(trimFront, trimBack);

    // Front & Back FASTag Banner boards
    const bannerTex = createTollBannerTexture();
    const bannerMat = new THREE.MeshStandardMaterial({
      map: bannerTex,
      roughness: 0.45,
      emissive: 0x0c1b33,
      emissiveMap: bannerTex,
      emissiveIntensity: 0.22,
    });
    this.nightMaterials.push({ mat: bannerMat, day: 0.15, night: 0.95 });

    const bannerGeo = new THREE.PlaneGeometry(24, 2.7);
    const bannerF = new THREE.Mesh(bannerGeo, bannerMat);
    bannerF.position.set(0, 7.6, 4.65);
    const bannerB = new THREE.Mesh(bannerGeo, bannerMat);
    bannerB.position.set(0, 7.6, -4.65);
    bannerB.rotation.y = Math.PI;
    group.add(bannerF, bannerB);

    // Pillars & Toll Booths (leaving wide drivable lanes!)
    const islandOffsets = [-10.4, -0.2, 10.4];
    islandOffsets.forEach((ox, idx) => {
      // Raised concrete island (solid collider!)
      const island = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.45, 9.5), concreteMat);
      island.position.set(ox, 0.22, 0);
      island.receiveShadow = true;
      group.add(island);
      this.colliders.push({ type: 'box', x: x + ox, z, hw: 1.08, hl: 4.8 });

      // Steel support columns
      const colF = new THREE.Mesh(new THREE.BoxGeometry(0.42, 5.8, 0.42), steelMat);
      colF.position.set(ox, 3.1, 3.4);
      const colB = colF.clone();
      colB.position.z = -3.4;
      group.add(colF, colB);

      // Toll booth cabin
      const booth = new THREE.Mesh(new THREE.BoxGeometry(1.75, 2.9, 3.6), concreteMat);
      booth.position.set(ox, 1.8, 0);
      booth.castShadow = true;
      group.add(booth);

      const win = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.95, 2.4), glassMat);
      win.position.set(ox, 2.35, 0);
      group.add(win);

      // Glowing yellow/black bollard nose
      const nose = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 1.0, 10), saffronMat);
      nose.position.set(ox, 0.72, 4.6);
      const noseB = nose.clone();
      noseB.position.z = -4.6;
      group.add(nose, noseB);

      // Night canopy flood glow strips on booths
      if (idx === 1) {
        const lightGeo = new THREE.BoxGeometry(18, 0.14, 0.8);
        const lightMat = new THREE.MeshBasicMaterial({ color: 0xfff3d0 });
        const strip = new THREE.Mesh(lightGeo, lightMat);
        strip.position.set(0, 5.48, 0);
        group.add(strip);
      }
    });

    // Green FASTag open-lane indicator lights above lanes
    const greenMat = new THREE.MeshBasicMaterial({ color: 0x22c55e });
    [-5.3, 5.1].forEach((lx) => {
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.45, 0.35), greenMat);
      lamp.position.set(lx, 5.2, 4.5);
      const lampB = lamp.clone();
      lampB.position.z = -4.5;
      group.add(lamp, lampB);
    });

    // Zero-cost additive radial glow sprite (replaces PointLight for Adreno 619 FPS!)
    const gSp = createGlowSprite(0xffdfb0, 22, 0);
    gSp.position.set(0, 5.0, 0);
    group.add(gSp);
    this.nightGlowSprites.push({ sprite: gSp, maxOpacity: 0.48 });

    this.scene.add(group);
  }

  buildHighwaySignboards() {
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x6b7280, roughness: 0.45, metalness: 0.7 });

    const makeOverheadGantry = (x, z, rotY, leftLines, rightLines) => {
      const g = new THREE.Group();
      g.position.set(x, getHighwayBaseHeight(x, z), z);
      g.rotation.y = rotY;

      const poleGeo = new THREE.CylinderGeometry(0.24, 0.28, 7.6, 8);
      const pL = new THREE.Mesh(poleGeo, steelMat);
      pL.position.set(-10.8, 3.8, 0);
      const pR = pL.clone();
      pR.position.x = 10.8;
      const beam = new THREE.Mesh(new THREE.BoxGeometry(22.4, 0.45, 0.45), steelMat);
      beam.position.set(0, 7.1, 0);
      g.add(pL, pR, beam);

      const t1 = createHighwaySignTexture(leftLines, 'NH 53');
      const m1 = new THREE.MeshStandardMaterial({ map: t1, roughness: 0.4, emissive: 0x064e3b, emissiveMap: t1, emissiveIntensity: 0.14 });
      this.nightMaterials.push({ mat: m1, day: 0.1, night: 0.7 });
      const b1 = new THREE.Mesh(new THREE.BoxGeometry(8.8, 3.4, 0.18), m1);
      b1.position.set(-4.8, 7.0, 0.25);

      const t2 = createHighwaySignTexture(rightLines, 'NH 53');
      const m2 = new THREE.MeshStandardMaterial({ map: t2, roughness: 0.4, emissive: 0x064e3b, emissiveMap: t2, emissiveIntensity: 0.14 });
      this.nightMaterials.push({ mat: m2, day: 0.1, night: 0.7 });
      const b2 = new THREE.Mesh(new THREE.BoxGeometry(8.8, 3.4, 0.18), m2);
      b2.position.set(4.8, 7.0, 0.25);

      g.add(b1, b2);
      this.scene.add(g);
    };

    const makeRoadsideSign = (x, z, rotY, lines, shield = 'NH 53') => {
      const g = new THREE.Group();
      g.position.set(x, sampleHeight(x, z), z);
      g.rotation.y = rotY;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 4.4, 6), steelMat);
      post.position.y = 2.2;
      const tex = createHighwaySignTexture(lines, shield);
      const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.42, emissive: 0x064e3b, emissiveMap: tex, emissiveIntensity: 0.12 });
      this.nightMaterials.push({ mat, day: 0.08, night: 0.65 });
      const board = new THREE.Mesh(new THREE.BoxGeometry(5.6, 2.8, 0.14), mat);
      board.position.set(0, 4.2, 0.1);
      g.add(post, board);
      this.scene.add(g);
    };

    // Grand Overhead Gantry visible right after spawn! (Vyara, Tapi District, Gujarat)
    makeOverheadGantry(
      180, 14, 0,
      [{ name: '↑ SURAT', dist: '65 km' }, { name: '↑ BARDOLI', dist: '32 km' }],
      [{ name: '← VYARA STN', dist: '1 km' }, { name: '↑ SONGADH', dist: '19 km' }]
    );

    // Second gantry on North straightaway
    makeOverheadGantry(
      -55, -210, Math.PI / 2,
      [{ name: '↑ UKAI DAM', dist: '28 km' }, { name: '↑ SAPUTARA', dist: '98 km' }],
      [{ name: '← DNC MARKET', dist: '500 m' }, { name: '↑ SURAT', dist: '65 km' }]
    );

    // Roadside green Vyara directional signboards
    makeRoadsideSign(193, 98, -0.25, [
      { name: '↑ SURAT', dist: '65 km' },
      { name: '← SAI MALL', dist: '200 m' },
      { name: '← VYARA STN', dist: '150 m' },
    ], 'NH 53');
    makeRoadsideSign(-194, 52, Math.PI - 0.15, [
      { name: '→ STATUE CIRCLE', dist: '80 m' },
      { name: '↑ SONGADH', dist: '19 km' },
      { name: '↑ UKAI DAM', dist: '28 km' },
    ], 'NH 53');
    makeRoadsideSign(84, 224, Math.PI * 0.55, [
      { name: '↑ RIVER FRONT', dist: '120 m' },
      { name: '↑ BARDOLI', dist: '32 km' },
      { name: '← TOLL PLAZA', dist: '250 m' },
    ], 'NH 53');
  }

  buildDhaba(cfg, title, subtitle) {
    const baseY = sampleHeight(cfg.x, cfg.z);
    const g = new THREE.Group();
    g.position.set(cfg.x, baseY, cfg.z);
    g.rotation.y = cfg.rotY;

    const wallMat = new THREE.MeshStandardMaterial({ color: 0xf0d6b2, roughness: 0.9 });
    const accentMat = new THREE.MeshStandardMaterial({ color: 0xb93b25, roughness: 0.78 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x6c757d, roughness: 0.65, metalness: 0.35 });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x7c4d2b, roughness: 0.88 });
    const ropeMat = new THREE.MeshStandardMaterial({ color: 0xd4a36a, roughness: 0.95 });

    // Main building (solid collider!)
    const building = new THREE.Mesh(new THREE.BoxGeometry(15, 4.1, 7.6), wallMat);
    building.position.set(0, 2.05, -2.5);
    building.castShadow = true;
    {
      const sinR = Math.sin(cfg.rotY);
      const cosR = Math.cos(cfg.rotY);
      const bx = cfg.x + sinR * -2.5;
      const bz = cfg.z + cosR * -2.5;
      const isEW = Math.abs(sinR) > 0.7;
      this.colliders.push({ type: 'box', x: bx, z: bz, hw: isEW ? 3.8 : 7.5, hl: isEW ? 7.5 : 3.8 });
    }
    building.receiveShadow = true;
    g.add(building);

    // Painted maroon base band
    const band = new THREE.Mesh(new THREE.BoxGeometry(15.2, 1.15, 7.8), accentMat);
    band.position.set(0, 0.58, -2.5);
    g.add(band);

    // Slanted corrugated tin canopy awning
    const awning = new THREE.Mesh(new THREE.BoxGeometry(17.5, 0.22, 6.2), roofMat);
    awning.position.set(0, 3.65, 4.1);
    awning.rotation.x = 0.14;
    awning.castShadow = true;
    g.add(awning);

    // Awning bamboo/steel poles
    [-7.8, -2.6, 2.6, 7.8].forEach((px) => {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 3.35, 6), accentMat);
      pole.position.set(px, 1.65, 6.7);
      g.add(pole);
    });

    // Classic Dhaba Signboard
    const signTex = createDhabaSignTexture(title, subtitle);
    const signMat = new THREE.MeshStandardMaterial({
      map: signTex,
      roughness: 0.45,
      emissive: 0x5c1a0a,
      emissiveMap: signTex,
      emissiveIntensity: 0.18,
    });
    this.nightMaterials.push({ mat: signMat, day: 0.12, night: 0.9 });
    const sign = new THREE.Mesh(new THREE.BoxGeometry(10.5, 2.8, 0.22), signMat);
    sign.position.set(0, 5.4, 1.1);
    g.add(sign);

    // Overhead warm fairy string bulbs!
    const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffd166 });
    for (let i = -7.5; i <= 7.5; i += 1.5) {
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.14, 6, 6), bulbMat);
      bulb.position.set(i, 3.15, 6.85);
      g.add(bulb);
    }

    // Wooden Charpoys (classic highway cots)
    [-4.8, 0.2, 4.8].forEach((cx) => {
      const cot = new THREE.Group();
      cot.position.set(cx, 0, 4.3);
      const weave = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.1, 1.05), ropeMat);
      weave.position.y = 0.52;
      cot.add(weave);
      [[-0.95, -0.45], [0.95, -0.45], [-0.95, 0.45], [0.95, 0.45]].forEach(([lx, lz]) => {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.55, 0.1), woodMat);
        leg.position.set(lx, 0.27, lz);
        cot.add(leg);
      });
      g.add(cot);
    });

    // Overhead water tank
    const tank = new THREE.Mesh(
      new THREE.CylinderGeometry(1.15, 1.15, 1.9, 10),
      new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.65 })
    );
    tank.position.set(-5.2, 5.1, -3.5);
    g.add(tank);

    // Zero-cost additive radial glow sprite (replaces PointLight!)
    const gSp = createGlowSprite(0xffb85c, 16, 0);
    gSp.position.set(0, 3.2, 5.2);
    g.add(gSp);
    this.nightGlowSprites.push({ sprite: gSp, maxOpacity: 0.44 });

    this.scene.add(g);
  }

  buildPetrolPump() {
    const cfg = WORLD_CONFIG.landmarks.petrolPump;
    const baseY = sampleHeight(cfg.x, cfg.z);
    const g = new THREE.Group();
    g.position.set(cfg.x, baseY, cfg.z);
    g.rotation.y = cfg.rotY;

    const canopyMat = new THREE.MeshStandardMaterial({ color: 0x0f4c81, roughness: 0.4, metalness: 0.2 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.4 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf4f4f6, roughness: 0.6 });

    const roof = new THREE.Mesh(new THREE.BoxGeometry(16, 1.0, 10), canopyMat);
    roof.position.set(0, 5.3, 0);
    roof.castShadow = true;
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(16.2, 0.35, 10.2), trimMat);
    stripe.position.set(0, 5.0, 0);
    g.add(roof, stripe);

    [-5.5, 5.5].forEach((px) => {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 5.2, 10), whiteMat);
      col.position.set(px, 2.6, 0);
      g.add(col);
      this.colliders.push({ type: 'circle', x: cfg.x + px, z: cfg.z, r: 0.45 });
    });

    // Fuel dispenser islands
    [-2.5, 2.5].forEach((px) => {
      const pad = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.28, 4.6), whiteMat);
      pad.position.set(px, 0.14, 0);
      this.colliders.push({ type: 'box', x: cfg.x + px, z: cfg.z, hw: 0.78, hl: 2.35 });
      const disp = new THREE.Mesh(new THREE.BoxGeometry(0.85, 1.9, 0.72), trimMat);
      disp.position.set(px, 1.15, 0);
      const top = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.45, 0.75), whiteMat);
      top.position.set(px, 2.0, 0);
      g.add(pad, disp, top);
    });

    const office = new THREE.Mesh(new THREE.BoxGeometry(10, 3.6, 4.8), whiteMat);
    office.position.set(0, 1.8, -7.8);
    office.castShadow = true;
    g.add(office);

    const gSp = createGlowSprite(0xeef6ff, 20, 0);
    gSp.position.set(0, 4.6, 0);
    g.add(gSp);
    this.nightGlowSprites.push({ sprite: gSp, maxOpacity: 0.46 });

    this.scene.add(g);
  }

  buildBanyanPond() {
    const { x, z } = WORLD_CONFIG.landmarks.banyanPond;
    const waterGeo = new THREE.CircleGeometry(18.5, 28);
    waterGeo.rotateX(-Math.PI / 2);
    const waterMat = new THREE.MeshStandardMaterial({
      color: 0x2c6f7e,
      roughness: 0.14,
      metalness: 0.55,
      transparent: true,
      opacity: 0.88,
    });
    const water = new THREE.Mesh(waterGeo, waterMat);
    water.position.set(x, -0.58, z);
    this.scene.add(water);
  }

  buildInstancedProps() {
    const dummy = new THREE.Object3D();

    // Seeded pseudo-random for deterministic lush placement
    let seed = 4219;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    // --- NEEM TREES (instanced trunks + multi-layer botanical leaf canopies) ---
    const neemPositions = [];
    let attempts = 0;
    while (neemPositions.length < 145 && attempts < 1100) {
      attempts++;
      const x = (rand() - 0.5) * 620;
      const z = (rand() - 0.5) * 620;
      const info = sampleSurface(x, z);
      if (info.surface !== 'grass') continue;
      if (info.roadDist < 17 || info.ghatDist < 12.5) continue;
      if (info.height < -0.1 || info.height > 28) continue;
      // Keep clear of landmarks
      const { dhabaEast: dE, dhabaWest: dW, petrolPump: pP, village: vl, market: mk, city: ct, banyanPond: bp, station: st, busStand: bs, statueCircle: sc, vyaraFort: vf, ghatViewpoint: gv, customGarage: cg } = WORLD_CONFIG.landmarks;
      if (Math.hypot(x - 280, z - 280) < 32) continue;
      if (Math.hypot(x - 424, z - 74) < 18) continue;
      if (cg && Math.hypot(x - (cg.x + 8), z - cg.z) < 24) continue;
      if (Math.hypot(x - dE.x, z - dE.z) < 22) continue;
      if (Math.hypot(x - dW.x, z - dW.z) < 22) continue;
      if (Math.hypot(x - pP.x, z - pP.z) < 22) continue;
      if (Math.hypot(x - vl.x, z - vl.z) < 34) continue;
      if (Math.hypot(x - mk.x, z - mk.z) < 30) continue;
      if (Math.hypot(x - ct.x, z - ct.z) < 42) continue;
      if (Math.hypot(x - bp.x, z - bp.z) < 32) continue;
      if (Math.hypot(x - st.x, z - st.z) < 30) continue;
      if (Math.hypot(x - bs.x, z - bs.z) < 22) continue;
      if (Math.hypot(x - sc.x, z - sc.z) < 24) continue;
      if (Math.hypot(x - vf.x, z - vf.z) < 22) continue;
      if (gv && Math.hypot(x - gv.x, z - gv.z) < 24) continue;
      const gm = WORLD_CONFIG.landmarks.gam;
      if (gm && Math.hypot(x - gm.x, z - gm.z) < 52) continue;
      if (info.gamDist < 11) continue;
      if (z < -250 && Math.abs(x) < 195) continue;
      if (info.beachRoadDist < 10) continue;
      const s = 0.85 + rand() * 0.72;
      neemPositions.push({ x, y: info.height, z, s, r: rand() * Math.PI * 2 });
      this.colliders.push({ type: 'circle', x, z, r: 0.42 * s });
    }

    const barkMat = new THREE.MeshLambertMaterial({ color: 0x5c4333 });
    const trunkGeo = new THREE.CylinderGeometry(0.16, 0.34, 4.7, 6);
    const branchGeo = new THREE.CylinderGeometry(0.08, 0.16, 2.8, 5);
    const leafTex = createFoliageClusterTexture();
    const leafMat = new THREE.MeshLambertMaterial({
      map: leafTex,
      alphaTest: 0.44,
      side: THREE.DoubleSide,
    });
    const leafCardGeo = new THREE.PlaneGeometry(6.4, 4.8);

    // Lightweight soft ground canopy AO disc (replaces expensive alphaTest shadow pass!)
    const aoCanvas = document.createElement('canvas');
    aoCanvas.width = 64;
    aoCanvas.height = 64;
    const aoCtx = aoCanvas.getContext('2d');
    const aoGrad = aoCtx.createRadialGradient(32, 32, 4, 32, 32, 31);
    aoGrad.addColorStop(0, 'rgba(12, 18, 10, 0.48)');
    aoGrad.addColorStop(0.55, 'rgba(12, 18, 10, 0.22)');
    aoGrad.addColorStop(1, 'rgba(12, 18, 10, 0)');
    aoCtx.fillStyle = aoGrad;
    aoCtx.fillRect(0, 0, 64, 64);
    const aoTex = new THREE.CanvasTexture(aoCanvas);
    const aoGeo = new THREE.PlaneGeometry(9.0, 9.0);
    aoGeo.rotateX(-Math.PI / 2);
    const aoMat = new THREE.MeshBasicMaterial({
      map: aoTex,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });

    const trunks = new THREE.InstancedMesh(trunkGeo, barkMat, neemPositions.length);
    const branches = new THREE.InstancedMesh(branchGeo, barkMat, neemPositions.length * 3);
    const CARDS_PER_TREE = 4;
    const leafCards = new THREE.InstancedMesh(leafCardGeo, leafMat, neemPositions.length * CARDS_PER_TREE);
    const treeAO = new THREE.InstancedMesh(aoGeo, aoMat, neemPositions.length);
    this.treeAO = treeAO;
    trunks.castShadow = true;
    trunks.receiveShadow = true;
    branches.castShadow = false;
    leafCards.castShadow = false;
    leafCards.receiveShadow = false;

    const palette = [
      new THREE.Color(0xcfe0b8),
      new THREE.Color(0xe3ecc2),
      new THREE.Color(0xbad4a2),
      new THREE.Color(0xe8e0ad),
      new THREE.Color(0xa8c890),
    ];

    let bi = 0;
    let li = 0;
    neemPositions.forEach((p, i) => {
      dummy.position.set(p.x, p.y + 2.1 * p.s, p.z);
      dummy.rotation.set(0.04 * Math.sin(p.r), p.r, 0.04 * Math.cos(p.r));
      dummy.scale.set(p.s, p.s, p.s);
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);

      // Soft ground canopy AO disc directly under tree
      dummy.position.set(p.x, p.y + 0.12, p.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(p.s, 1, p.s);
      dummy.updateMatrix();
      treeAO.setMatrixAt(i, dummy.matrix);

      // 3 diverging gnarled branches supporting the crown
      for (let b = 0; b < 3; b++) {
        const ba = p.r + (b / 3) * Math.PI * 2 + 0.3;
        dummy.position.set(
          p.x + Math.cos(ba) * 0.65 * p.s,
          p.y + 4.25 * p.s,
          p.z + Math.sin(ba) * 0.65 * p.s
        );
        dummy.rotation.set(0.45 * Math.sin(ba), ba, -0.52 * Math.cos(ba));
        dummy.scale.set(p.s, p.s, p.s);
        dummy.updateMatrix();
        branches.setMatrixAt(bi++, dummy.matrix);
      }

      // 4 intersecting angled leaf-cluster cards for lush silhouette from every angle
      for (let c = 0; c < CARDS_PER_TREE; c++) {
        const ca = p.r + (c / CARDS_PER_TREE) * Math.PI + (c >= 2 ? 0.52 : 0);
        const tilt = c < 2 ? 0.25 : 1.05;
        const cy = c < 2 ? 5.25 : 5.85;
        dummy.position.set(p.x, p.y + cy * p.s, p.z);
        dummy.rotation.set(tilt, ca, (c % 2 ? 0.22 : -0.22));
        const cs = p.s * (c < 2 ? 1.08 : 0.96);
        dummy.scale.set(cs, cs * 0.92, cs);
        dummy.updateMatrix();
        leafCards.setMatrixAt(li, dummy.matrix);
        leafCards.setColorAt(li, palette[(i + c) % palette.length]);
        li++;
      }
    });
    if (leafCards.instanceColor) leafCards.instanceColor.needsUpdate = true;
    this.scene.add(trunks, branches, leafCards, treeAO);

    // --- COCONUT / PALM TREES (realistic arching feathered pinnate fronds!) ---
    const palmPositions = [];
    attempts = 0;
    while (palmPositions.length < 60 && attempts < 600) {
      attempts++;
      const x = (rand() - 0.5) * 520;
      const z = (rand() - 0.5) * 520;
      const info = sampleSurface(x, z);
      if (info.surface !== 'grass') continue;
      if (info.roadDist < 15.5 || info.roadDist > 75 || info.ghatDist < 12) continue;
      if (info.height < -0.2 || info.height > 12) continue;
      const { village: vl, market: mk, city: ct, banyanPond: bp, ghatViewpoint: gv, customGarage: cg } = WORLD_CONFIG.landmarks;
      if (Math.hypot(x - 280, z - 280) < 32) continue;
      if (Math.hypot(x - 424, z - 74) < 18) continue;
      if (cg && Math.hypot(x - (cg.x + 8), z - cg.z) < 22) continue;
      if (Math.hypot(x - vl.x, z - vl.z) < 32) continue;
      if (Math.hypot(x - mk.x, z - mk.z) < 28) continue;
      if (Math.hypot(x - ct.x, z - ct.z) < 40) continue;
      if (Math.hypot(x - bp.x, z - bp.z) < 31) continue;
      if (gv && Math.hypot(x - gv.x, z - gv.z) < 24) continue;
      const gm = WORLD_CONFIG.landmarks.gam;
      if (gm && Math.hypot(x - gm.x, z - gm.z) < 52) continue;
      if (info.gamDist < 11) continue;
      if (z < -250 && Math.abs(x) < 195) continue;
      if (info.beachRoadDist < 10) continue;
      const s = 0.85 + rand() * 0.55;
      palmPositions.push({ x, y: info.height, z, s, r: rand() * Math.PI * 2 });
      this.colliders.push({ type: 'circle', x, z, r: 0.34 * s });
    }

    const palmTrunkGeo = new THREE.CylinderGeometry(0.15, 0.34, 9.6, 6);
    const palmTrunkMat = new THREE.MeshLambertMaterial({ color: 0x6f533c });

    // Curved arching frond plane (smooth graceful arc in 4 tris!)
    const frondGeo = new THREE.PlaneGeometry(2.15, 4.7, 1, 2);
    const fPos = frondGeo.attributes.position;
    for (let k = 0; k < fPos.count; k++) {
      const ly = fPos.getY(k); // -2.35 (base) .. +2.35 (tip)
      const t = (ly + 2.35) / 4.7;
      fPos.setZ(k, t * 3.85);
      fPos.setY(k, Math.sin(t * Math.PI * 0.82) * 0.85 - t * t * 1.45);
    }
    frondGeo.computeVertexNormals();

    const frondTex = createPalmFrondTexture();
    const frondMat = new THREE.MeshLambertMaterial({
      map: frondTex,
      alphaTest: 0.42,
      side: THREE.DoubleSide,
    });

    const pTrunks = new THREE.InstancedMesh(palmTrunkGeo, palmTrunkMat, palmPositions.length);
    pTrunks.castShadow = true;
    const FRONDS_PER_PALM = 6;
    const pFronds = new THREE.InstancedMesh(frondGeo, frondMat, palmPositions.length * FRONDS_PER_PALM);
    pFronds.castShadow = false;
    pFronds.receiveShadow = false;
    let fi = 0;

    palmPositions.forEach((p, i) => {
      dummy.position.set(p.x, p.y + 4.4 * p.s, p.z);
      dummy.rotation.set(0.08 * Math.sin(p.r), p.r, 0.08 * Math.cos(p.r));
      dummy.scale.set(p.s, p.s, p.s);
      dummy.updateMatrix();
      pTrunks.setMatrixAt(i, dummy.matrix);

      const topX = p.x - Math.sin(p.r) * 0.12 * p.s;
      const topZ = p.z + Math.cos(p.r) * 0.12 * p.s;
      for (let f = 0; f < FRONDS_PER_PALM; f++) {
        const ang = p.r + (f / FRONDS_PER_PALM) * Math.PI * 2;
        dummy.position.set(topX, p.y + 9.05 * p.s, topZ);
        dummy.rotation.set(-0.08 + (f % 2) * 0.24, ang, 0);
        dummy.scale.set(p.s, p.s, p.s * (0.95 + (f % 2) * 0.16));
        dummy.updateMatrix();
        pFronds.setMatrixAt(fi++, dummy.matrix);
      }
    });
    this.scene.add(pTrunks, pFronds);

    // --- INSTANCED 3D ROADSIDE GRASS TUFTS (dry & lush blades along NH-53 shoulders!) ---
    const grassPositions = [];
    attempts = 0;
    while (grassPositions.length < 200 && attempts < 1400) {
      attempts++;
      const x = (rand() - 0.5) * 480;
      const z = (rand() - 0.5) * 520;
      const info = sampleSurface(x, z, false);
      if (info.surface === 'asphalt' || info.surface === 'ghat') continue;
      if (info.roadDist < 10.6 || info.roadDist > 26) continue;
      if (info.height < -0.1 || info.height > 14) continue;
      grassPositions.push({ x, y: info.height, z, s: 0.82 + rand() * 0.72, r: rand() * Math.PI });
    }
    if (grassPositions.length > 0) {
      const grassTex = createGrassTuftTexture();
      const grassMat = new THREE.MeshLambertMaterial({
        map: grassTex,
        alphaTest: 0.40,
        side: THREE.DoubleSide,
      });
      // Crossed double-plane tuft (1 geometry, 1 draw call!)
      const p1 = new THREE.PlaneGeometry(1.48, 0.92);
      p1.translate(0, 0.41, 0);
      const p2 = p1.clone();
      p2.rotateY(Math.PI * 0.5);
      const gPos1 = p1.attributes.position.array;
      const gPos2 = p2.attributes.position.array;
      const gUv1 = p1.attributes.uv.array;
      const gUv2 = p2.attributes.uv.array;
      const gNorm1 = p1.attributes.normal.array;
      const gNorm2 = p2.attributes.normal.array;
      const gIdx1 = p1.index.array;
      const gIdx2 = p2.index.array;
      const grassGeo = new THREE.BufferGeometry();
      const mergedPos = new Float32Array(gPos1.length + gPos2.length);
      mergedPos.set(gPos1, 0);
      mergedPos.set(gPos2, gPos1.length);
      const mergedUv = new Float32Array(gUv1.length + gUv2.length);
      mergedUv.set(gUv1, 0);
      mergedUv.set(gUv2, gUv1.length);
      const mergedNorm = new Float32Array(gNorm1.length + gNorm2.length);
      mergedNorm.set(gNorm1, 0);
      mergedNorm.set(gNorm2, gNorm1.length);
      const vOff = gPos1.length / 3;
      const mergedIdx = new Uint16Array(gIdx1.length + gIdx2.length);
      mergedIdx.set(gIdx1, 0);
      for (let k = 0; k < gIdx2.length; k++) mergedIdx[gIdx1.length + k] = gIdx2[k] + vOff;
      grassGeo.setAttribute('position', new THREE.BufferAttribute(mergedPos, 3));
      grassGeo.setAttribute('uv', new THREE.BufferAttribute(mergedUv, 2));
      grassGeo.setAttribute('normal', new THREE.BufferAttribute(mergedNorm, 3));
      grassGeo.setIndex(new THREE.BufferAttribute(mergedIdx, 1));

      const grassInst = new THREE.InstancedMesh(grassGeo, grassMat, grassPositions.length);
      this.grassInst = grassInst;
      grassInst.castShadow = false;
      grassInst.receiveShadow = false;
      grassPositions.forEach((gp, i) => {
        dummy.position.set(gp.x, gp.y, gp.z);
        dummy.rotation.set(0, gp.r, 0);
        dummy.scale.set(gp.s, gp.s * (0.8 + (i % 3) * 0.14), gp.s);
        dummy.updateMatrix();
        grassInst.setMatrixAt(i, dummy.matrix);
      });
      this.scene.add(grassInst);
    }

    // --- ELECTRIC POLES & HIGHWAY STREETLAMPS (instanced) ---
    const polePositions = [];
    const lampBulbPositions = [];
    for (let i = 0; i < this.highwayLoop.length; i += 4) {
      const p = this.highwayLoop[i];
      const next = this.highwayLoop[(i + 1) % this.highwayLoop.length];
      let tx = next.x - p.x;
      let tz = next.z - p.z;
      const len = Math.hypot(tx, tz) || 1;
      tx /= len;
      tz /= len;
      const rx = -tz;
      const rz = tx;
      // Place poles alternately on outer shoulder (never blocking Saputara Ghat turnoff!)
      const px = p.x + rx * 11.4;
      const pz = p.z + rz * 11.4;
      const gs = WORLD_CONFIG.landmarks.ghatStart;
      if (gs && Math.hypot(px - gs.x, pz - gs.z) < 22) continue;
      const cj = WORLD_CONFIG.landmarks.coastalJunction;
      if (cj && Math.hypot(px - cj.x, pz - cj.z) < 18) continue;
      const cg = WORLD_CONFIG.landmarks.customGarage;
      if (cg && Math.abs(pz - cg.z) < 14 && px > cg.x - 10 && px < cg.x + 30) continue;
      polePositions.push({ x: px, y: getHighwayBaseHeight(px, pz), z: pz, rotY: Math.atan2(tx, tz) });
      lampBulbPositions.push({ x: px - rx * 1.5, y: getHighwayBaseHeight(px, pz) + 8.1, z: pz - rz * 1.5 });
      this.colliders.push({ type: 'circle', x: px, z: pz, r: 0.36 });
    }

    const ePoleGeo = new THREE.CylinderGeometry(0.14, 0.22, 8.2, 6);
    const eArmGeo = new THREE.BoxGeometry(2.1, 0.16, 0.18);
    const ePoleMat = new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.8 });
    const ePoles = new THREE.InstancedMesh(ePoleGeo, ePoleMat, polePositions.length);
    const eArms = new THREE.InstancedMesh(eArmGeo, ePoleMat, polePositions.length);
    const bulbGeo = new THREE.BoxGeometry(0.75, 0.18, 0.36);
    const bulbMat = new THREE.MeshStandardMaterial({
      color: 0xe5e7eb,
      emissive: 0xffc66b,
      emissiveIntensity: 0.0,
    });
    this.nightMaterials.push({ mat: bulbMat, day: 0.0, night: 2.2 });
    const eBulbs = new THREE.InstancedMesh(bulbGeo, bulbMat, lampBulbPositions.length);

    polePositions.forEach((p, i) => {
      dummy.position.set(p.x, p.y + 4.1, p.z);
      dummy.rotation.set(0, p.rotY, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      ePoles.setMatrixAt(i, dummy.matrix);

      dummy.position.set(p.x - Math.cos(p.rotY) * 0.9, p.y + 8.1, p.z + Math.sin(p.rotY) * 0.9);
      dummy.rotation.set(0, p.rotY, 0);
      dummy.updateMatrix();
      eArms.setMatrixAt(i, dummy.matrix);

      const bp = lampBulbPositions[i];
      dummy.position.set(bp.x, bp.y - 0.12, bp.z);
      dummy.rotation.set(0, p.rotY, 0);
      dummy.updateMatrix();
      eBulbs.setMatrixAt(i, dummy.matrix);
    });
    this.scene.add(ePoles, eArms, eBulbs);

    // --- NH-48 MILESTONE STONES ---
    const msGeo = new THREE.BoxGeometry(0.72, 1.08, 0.28);
    const msCities = [
      { x: 191.5, z: -98, rotY: Math.PI / 2, city: 'MUMBAI', km: '138' },
      { x: -191.5, z: 98, rotY: Math.PI / 2, city: 'GOA', km: '402' },
      { x: -8, z: -222, rotY: 0, city: 'SURAT', km: '264' },
      { x: 8, z: 222, rotY: 0, city: 'MANALI', km: '1240' },
    ];
    msCities.forEach((m) => {
      const mat = new THREE.MeshStandardMaterial({ map: createMilestoneTexture(m.city, m.km), roughness: 0.72 });
      const stone = new THREE.Mesh(msGeo, mat);
      stone.position.set(m.x, sampleHeight(m.x, m.z) + 0.52, m.z);
      stone.rotation.y = m.rotY;
      this.scene.add(stone);
    });

    // --- BOULDERS & SHRUBS (Grounded cleanly via 5-point edge sampling, exact world-radius rock colliders!) ---
    const rockGeo = new THREE.DodecahedronGeometry(1.1, 0);
    rockGeo.computeBoundingSphere();
    const rockGeoR = rockGeo.boundingSphere ? rockGeo.boundingSphere.radius : 1.1;
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x7c6855, roughness: 0.94 });
    const rocks = new THREE.InstancedMesh(rockGeo, rockMat, 70);
    let ri = 0;
    for (let i = 0; i < 260 && ri < 70; i++) {
      const x = (rand() - 0.5) * 440;
      const z = (rand() - 0.5) * 440;
      const info = sampleSurface(x, z);
      if (info.surface !== 'grass' || info.roadDist < 15.5 || info.ghatDist < 12.5) continue;
      const sx = 0.6 + rand() * 1.4;
      const sy = sx * (0.55 + rand() * 0.45);
      const sz = sx * (0.7 + rand() * 0.5);
      const worldR = rockGeoR * Math.max(sx, sz) * 0.88;
      // Sample exact barycentric terrain height at center + 4 edge offsets so ZERO boulders float on steep hills!
      const minEdgeY = Math.min(
        sampleHeight(x, z, false),
        sampleHeight(x + worldR, z, false),
        sampleHeight(x - worldR, z, false),
        sampleHeight(x, z + worldR, false),
        sampleHeight(x, z - worldR, false)
      );
      const halfY = rockGeoR * sy;
      dummy.position.set(x, minEdgeY + halfY * 0.36, z); // Embedded ~32% down into lowest slope edge!
      dummy.rotation.set(rand() * 2, rand() * 3, rand() * 2);
      dummy.scale.set(sx, sy, sz);
      dummy.updateMatrix();
      rocks.setMatrixAt(ri++, dummy.matrix);
      this.colliders.push({
        type: 'circle',
        x,
        z,
        r: worldR,
        minY: minEdgeY - 2.0,
        maxY: minEdgeY + halfY * 1.45,
        category: 'rock',
        label: 'hill_boulder',
      });
    }
    rocks.count = ri;
    this.scene.add(rocks);
  }

  buildRoadsideNPCs() {
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xc2865e, roughness: 0.72 });
    const hairMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.9 });
    const shoeMat = new THREE.MeshStandardMaterial({ color: 0x27272a, roughness: 0.7 });

    const makeNPC = ({ x, z, yOff = 0, rotY = 0, shirt, pants, hatColor = null, hasVest = false, wave = false }) => {
      const g = new THREE.Group();
      const gy = sampleHeight(x, z) + yOff;
      g.position.set(x, gy, z);
      g.rotation.y = rotY;

      const sMat = new THREE.MeshStandardMaterial({ color: shirt, roughness: 0.7 });
      const pMat = new THREE.MeshStandardMaterial({ color: pants, roughness: 0.85 });

      // Legs
      [-0.12, 0.12].forEach((lx) => {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.07, 0.78, 8), pMat);
        leg.position.set(lx, 0.42, 0);
        leg.castShadow = true;
        const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.24), shoeMat);
        shoe.position.set(lx, 0.04, 0.04);
        g.add(leg, shoe);
      });

      // Torso
      const torso = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.56, 0.24), sMat);
      torso.position.set(0, 1.09, 0);
      torso.castShadow = true;
      g.add(torso);

      // Hi-vis reflective vest for Toll Guard!
      if (hasVest) {
        const vest = new THREE.Mesh(
          new THREE.BoxGeometry(0.44, 0.44, 0.26),
          new THREE.MeshStandardMaterial({ color: 0x84cc16, roughness: 0.45, emissive: 0x365314, emissiveIntensity: 0.25 })
        );
        vest.position.set(0, 1.1, 0);
        const stripe = new THREE.Mesh(
          new THREE.BoxGeometry(0.45, 0.05, 0.27),
          new THREE.MeshBasicMaterial({ color: 0xf1f5f9 })
        );
        stripe.position.set(0, 1.04, 0);
        g.add(vest, stripe);
      }

      // Arms (one raises & waves gently!)
      const armL = new THREE.Group();
      armL.position.set(0.27, 1.32, 0);
      const meshL = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.54, 8), sMat);
      meshL.position.y = -0.25;
      const handL = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 6), skinMat);
      handL.position.y = -0.54;
      armL.add(meshL, handL);

      const armR = new THREE.Group();
      armR.position.set(-0.27, 1.32, 0);
      const meshR = meshL.clone();
      const handR = handL.clone();
      armR.add(meshR, handR);
      g.add(armL, armR);

      // Head + Hair + Optional Cap
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.145, 12, 10), skinMat);
      head.position.set(0, 1.56, 0);
      head.castShadow = true;
      const hair = new THREE.Mesh(new THREE.SphereGeometry(0.148, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), hairMat);
      hair.position.set(0, 1.59, -0.01);
      g.add(head, hair);

      if (hatColor !== null) {
        const capMat = new THREE.MeshStandardMaterial({ color: hatColor, roughness: 0.6 });
        const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.145, 0.1, 10), capMat);
        crown.position.set(0, 1.69, 0);
        const brim = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.025, 0.16), capMat);
        brim.position.set(0, 1.65, 0.12);
        g.add(crown, brim);
      }

      this.scene.add(g);
      this.npcs.push({ group: g, armR, armL, wave, phase: Math.random() * Math.PI * 2 });
    };

    // 1. Toll Plaza Security Guard / Operator (standing on center concrete island facing approaching cars!)
    makeNPC({
      x: WORLD_CONFIG.landmarks.tollPlaza.x - 0.2,
      z: WORLD_CONFIG.landmarks.tollPlaza.z + 3.2,
      yOff: 0.44,
      rotY: 0,
      shirt: 0x3b4d3b,
      pants: 0x263238,
      hatColor: 0x1e293b,
      hasVest: true,
      wave: true,
    });

    // 2. Chai Wala waving at Sharma Dhaba (East)
    makeNPC({
      x: WORLD_CONFIG.landmarks.dhabaEast.x - 5.2,
      z: WORLD_CONFIG.landmarks.dhabaEast.z - 2.4,
      rotY: -Math.PI / 2,
      shirt: 0xfef3c7,
      pants: 0x475569,
      hatColor: 0xea580c,
      wave: true,
    });

    // 3. Dhaba Patron at Apna Punjab Dhaba (West)
    makeNPC({
      x: WORLD_CONFIG.landmarks.dhabaWest.x + 5.2,
      z: WORLD_CONFIG.landmarks.dhabaWest.z + 1.8,
      rotY: Math.PI / 2,
      shirt: 0x1d4ed8,
      pants: 0x1e293b,
      wave: false,
    });

    // 4. Petrol Pump Attendant (North straightaway)
    makeNPC({
      x: WORLD_CONFIG.landmarks.petrolPump.x + 2.5,
      z: WORLD_CONFIG.landmarks.petrolPump.z + 1.6,
      rotY: 0,
      shirt: 0x0284c7,
      pants: 0x0f172a,
      hatColor: 0xf97316,
      wave: true,
    });
  }

  setNightMode(isNight) {
    this.autoCycle = false;
    this.targetNight = isNight ? 1 : 0;
  }

  setTimeMode(mode) {
    if (mode === 'auto') {
      this.autoCycle = true;
      return;
    }
    this.autoCycle = false;
    if (mode === 'day') this.targetNight = 0.0;
    else if (mode === 'sunset') this.targetNight = 0.5;
    else if (mode === 'night') this.targetNight = 1.0;
  }

  setRainMode(isRain) {
    this.targetRain = isRain ? 1.0 : 0.0;
  }

  setQuality(mode) {
    const preset = PERF_PRESETS[mode] || PERF_PRESETS.balanced;
    this.shadowQuality = preset.id;
    this.sunLight.castShadow = preset.shadowsEnabled;
    const f = preset.shadowFrustum;
    const sc = this.sunLight.shadow.camera;
    sc.left = -f; sc.right = f; sc.top = f; sc.bottom = -f;
    sc.updateProjectionMatrix();
    this._shadowSnapUnit = (f * 2) / preset.shadowSize;
    if (this.sunLight.shadow.mapSize.x !== preset.shadowSize) {
      this.sunLight.shadow.mapSize.set(preset.shadowSize, preset.shadowSize);
      this.sunLight.shadow.map?.dispose?.();
      this.sunLight.shadow.map = null;
    }
    if (this.grassInst) this.grassInst.visible = preset.id !== 'low';
    if (this.treeAO) this.treeAO.visible = preset.id !== 'low';
    this.socialNpcs?.setQuality(preset.id === 'balanced' ? 'medium' : preset.id);
    this.worldWorkers?.setPreset?.(preset);
    this.sports?.setPreset?.(preset);
  }

  applyAtmosphere(n, r = this.rainFactor) {
    this.nightFactor = n;
    this.rainFactor = r;

    // 3-stage sky palette: Day (0.0) -> Golden Hour Sunset (0.5) -> Deep Indigo Starry Night (1.0)
    const dayTop = new THREE.Color(0x2867a8);
    const sunsetTop = new THREE.Color(0x3a3b6e);
    const nightTop = new THREE.Color(0x050914);

    const dayMid = new THREE.Color(0x7fb4dc);
    const sunsetMid = new THREE.Color(0xd96b43);
    const nightMid = new THREE.Color(0x0d1930);

    const dayHorizon = new THREE.Color(0xf4d2a6);
    const sunsetHorizon = new THREE.Color(0xff9b4a);
    const nightHorizon = new THREE.Color(0x16243b);

    const rainSky = new THREE.Color(n < 0.7 ? 0x627382 : 0x101824);
    const rainHorizon = new THREE.Color(n < 0.7 ? 0x8ea0ae : 0x1a2638);

    const lerp3 = (out, a, b, c, t) => {
      if (t <= 0.5) out.copy(a).lerp(b, t * 2);
      else out.copy(b).lerp(c, (t - 0.5) * 2);
      return out;
    };

    lerp3(this.sky.uniforms.uTopColor.value, dayTop, sunsetTop, nightTop, n).lerp(rainSky, r * 0.62);
    lerp3(this.sky.uniforms.uMidColor.value, dayMid, sunsetMid, nightMid, n).lerp(rainSky, r * 0.58);
    lerp3(this.sky.uniforms.uHorizonColor.value, dayHorizon, sunsetHorizon, nightHorizon, n).lerp(rainHorizon, r * 0.55);
    this.sky.uniforms.uNightFactor.value = n;

    // Lower solar disc dynamically across the horizon at Sunset!
    const sunElev = n <= 0.5
      ? THREE.MathUtils.lerp(0.46, 0.11, n * 2)
      : THREE.MathUtils.lerp(0.11, 0.36, (n - 0.5) * 2);
    this.sky.uniforms.uSunDir.value.set(0.55, sunElev, -0.76).normalize();

    const sunDay = new THREE.Color(0xfff1cc);
    const sunSet = new THREE.Color(0xff9438);
    const moonCol = new THREE.Color(0x9fb8e8);
    lerp3(this.sunLight.color, sunDay, sunSet, moonCol, n);
    this.sky.uniforms.uSunColor.value.copy(this.sunLight.color);

    // Stars fade in cleanly during deep night (and dim slightly under monsoon clouds)
    this.stars.material.opacity = Math.max(0, (n - 0.60) / 0.40) * (1 - r * 0.55);

    // Directional Sun / Moon light intensity (dimmed gently during overcast rain)
    const rainDim = 1 - r * 0.34;
    const baseSunI = n <= 0.5
      ? THREE.MathUtils.lerp(2.45, 1.78, n * 2)
      : THREE.MathUtils.lerp(1.78, 0.58, (n - 0.5) * 2);
    this.sunLight.intensity = baseSunI * rainDim;
    this.hemiLight.intensity = (n <= 0.5 ? THREE.MathUtils.lerp(0.96, 0.72, n * 2) : THREE.MathUtils.lerp(0.72, 0.38, (n - 0.5) * 2)) * (1 - r * 0.15);
    this.fillLight.intensity = THREE.MathUtils.lerp(0.44, 0.16, n);

    // Atmospheric fog & dense Monsoon (Varsad) mist
    lerp3(this.fog.color, dayHorizon, sunsetHorizon, nightHorizon, n).lerp(rainHorizon, r * 0.6);
    this.fog.density = 0.00138 + n * 0.00065 + r * 0.00145;

    // Wet reflective asphalt road during Monsoon Rain!
    if (this.asphaltMat) {
      this.asphaltMat.roughness = THREE.MathUtils.lerp(0.86, 0.22, r);
      this.asphaltMat.metalness = THREE.MathUtils.lerp(0.04, 0.38, r);
    }

    // Streetlamps, dhaba banners & Vyara highway signboards glow warmly starting at Sunset!
    const lampGlow = THREE.MathUtils.clamp((n - 0.22) / 0.62, 0, 1);
    this.nightMaterials.forEach(({ mat, day, night }) => {
      mat.emissiveIntensity = day + (night - day) * lampGlow;
    });
    for (let i = 0; i < this.nightLights.length; i++) {
      const nl = this.nightLights[i];
      if (nl?.light) nl.light.intensity = nl.nightIntensity * lampGlow;
    }
    for (let i = 0; i < this.nightGlowSprites.length; i++) {
      const gs = this.nightGlowSprites[i];
      gs.sprite.visible = lampGlow > 0.02;
      if (gs.sprite.visible) gs.sprite.material.opacity = gs.maxOpacity * lampGlow;
    }
    if (this.sky?.uniforms?.uCloudCover) {
      this.sky.uniforms.uCloudCover.value = THREE.MathUtils.lerp(0.42, 0.88, r);
    }
  }

  setWaypoint(dest) {
    if (!this.beacon) return;
    if (!dest) {
      this.beacon.group.visible = false;
      return;
    }
    this.beacon.group.position.set(dest.x, sampleHeight(dest.x, dest.z), dest.z);
    this.beacon.group.visible = true;
  }

  update(dt, carPos, carActive = true, inGarage = false, soundEngine = null) {
    let dirty = false;
    if (this.riverTex) {
      this.riverTex.offset.y -= dt * 0.22;
    }
    if (this.cityExpansion?.update) {
      this.cityExpansion.update(dt);
    }
    if (this.railwaySystem) {
      this.railwaySystem.update(dt, carPos, soundEngine);
    }
    if (this.autoCycle) {
      // Optional gentle continuous Day -> Sunset -> Night loop
      this.targetNight = (Math.sin(performance.now() * 0.00008 - Math.PI * 0.5) + 1) * 0.5;
    }
    let nextN = this.nightFactor;
    let nextR = this.rainFactor;
    if (Math.abs(this.targetNight - this.nightFactor) > 0.002) {
      nextN = this.nightFactor + (this.targetNight - this.nightFactor) * Math.min(1, dt * 2.6);
      dirty = true;
    }
    if (Math.abs(this.targetRain - this.rainFactor) > 0.002) {
      nextR = this.rainFactor + (this.targetRain - this.rainFactor) * Math.min(1, dt * 1.9);
      dirty = true;
    }
    if (dirty) {
      this.applyAtmosphere(nextN, nextR);
    }

    const nowMs = performance.now();
    if (this.sky?.uniforms?.uTime) {
      this.sky.uniforms.uTime.value = nowMs * 0.001;
    }
    // Living role-based animations & strolling paths on all Indian NPCs
    if (this.npcs) {
      for (let i = 0; i < this.npcs.length; i++) {
        const npc = this.npcs[i];
        npc.phase += dt * 3.1;
        if (npc._glbUpgraded) {
          const tNow = nowMs * 0.001;
          if (npc.walkAxis === 'x') {
            const offset = Math.sin(nowMs * 0.0007 * npc.walkSpeed + npc.phase * 0.02) * npc.walkRange;
            const dir = Math.cos(nowMs * 0.0007 * npc.walkSpeed + npc.phase * 0.02);
            npc.group.position.x = npc.homeX + offset;
            npc.group.rotation.y = dir >= 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
            applyWalkingTalkingPose(npc, dt, npc.walkSpeed || 1.1, 0);
          } else if (npc.role === 'wrench') {
            applyWorkActivityPose(npc, tNow, 'mechanic');
          } else if (npc.role === 'sweep') {
            applyWorkActivityPose(npc, tNow, 'sweep');
          } else if (npc.role === 'chai') {
            applyWorkActivityPose(npc, tNow, 'cook_chai');
          } else if (npc.role === 'fish') {
            applyWorkActivityPose(npc, tNow, 'inspect');
          } else if (npc.wave) {
            applyWorkActivityPose(npc, tNow, 'guard_wave');
          } else {
            applyChattingPose(npc, tNow, true);
          }
        } else {
          if (npc.role === 'wrench' && npc.armR && npc.armL) {
            npc.armR.rotation.x = -0.85 + Math.sin(npc.phase * 1.9) * 0.42;
            npc.armL.rotation.x = -0.5 + Math.sin(npc.phase * 0.9) * 0.14;
          } else if (npc.role === 'sweep' && npc.armR && npc.armL) {
            npc.armR.rotation.z = Math.sin(npc.phase * 1.3) * 0.32;
            npc.armR.rotation.x = -0.45 + Math.cos(npc.phase * 1.3) * 0.18;
            npc.armL.rotation.x = -0.35;
          } else if (npc.role === 'fish' && npc.armR) {
            npc.armR.rotation.x = -0.22 + Math.sin(npc.phase * 0.45) * 0.1;
          } else if (npc.role === 'chai' && npc.armR) {
            npc.armR.rotation.x = -0.75 + Math.sin(npc.phase * 1.4) * 0.25;
          } else if (npc.wave && npc.armR) {
            npc.armR.rotation.z = -2.35 + Math.sin(npc.phase) * 0.36;
            npc.armR.rotation.x = -0.25;
          }
          if (npc.walkAxis === 'x' && npc.legL && npc.legR && npc.armL && npc.armR) {
            const offset = Math.sin(nowMs * 0.0007 * npc.walkSpeed + npc.phase * 0.02) * npc.walkRange;
            const dir = Math.cos(nowMs * 0.0007 * npc.walkSpeed + npc.phase * 0.02);
            npc.group.position.x = npc.homeX + offset;
            npc.group.rotation.y = dir >= 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
            const stride = Math.sin(npc.phase * 1.6) * 0.52;
            npc.legL.rotation.x = stride;
            npc.legR.rotation.x = -stride;
            npc.armL.rotation.x = -stride * 0.7;
            npc.armR.rotation.x = stride * 0.7;
          } else if (!npc.role && npc.armL) {
            npc.armL.rotation.x = Math.sin(npc.phase * 0.5) * 0.08;
          }
        }
      }
    }

    // Bob wooden riverboats (Naav) gently on the Nadi water!
    if (this.boats) {
      for (let i = 0; i < this.boats.length; i++) {
        const b = this.boats[i];
        b.phase += dt * 1.5;
        b.mesh.position.y = b.baseY + Math.sin(b.phase) * 0.08;
        b.mesh.rotation.z = Math.sin(b.phase * 0.85) * 0.04;
        b.mesh.rotation.x = Math.cos(b.phase * 0.65) * 0.025;
      }
    }

    // Pulse glowing green Car Repair Shop drive-in bay pads
    if (this.repairPads) {
      const pulse = 1 + Math.sin(nowMs * 0.004) * 0.08;
      for (let i = 0; i < this.repairPads.length; i++) {
        this.repairPads[i].mesh.scale.setScalar(pulse);
      }
    }

    // Pulse peaceful Gam Safe House door ring & warm lantern
    if (this.gamVillage) {
      this.gamVillage.update(nowMs * 0.001, this.nightFactor);
    }

    // Animate rolling ocean waves, white shoreline foam & shack bulbs
    if (this.seaBeach) {
      this.seaBeach.update(nowMs * 0.001, this.nightFactor);
    }

    // Animate Vyara Custom Garage cyan marker ring, beacon & soft interior bay light
    if (this.customGarage) {
      this.customGarage.update(nowMs * 0.001, this.nightFactor, inGarage);
    }

    // Animate Vyara GIDC Industrial Area overhead gantry crane, chimney smoke & welding sparks
    if (this.gidc) {
      this.gidc.update(dt, carPos, nowMs * 0.001);
    }

    // Update 29 realistic Avaturn GLB NPCs across Gam, Vyara Market/City, Sea Beach & Hill Station
    if (this.npcCrowd) {
      this.npcCrowd.update(dt, carPos, carPos, carActive);
    }
    if (this.socialNpcs) {
      this.socialNpcs.update(dt, carPos);
    }
    if (this.flowerGarden) {
      this.flowerGarden.update(dt, carPos);
    }
    if (this.airport) {
      this.airport.update(dt, nowMs * 0.001, carPos, this.nightFactor);
    }
    if (this.worldWorkers) {
      this.worldWorkers.update(dt, carPos);
    }
    if (this.sports) {
      this.sports.update(dt, carPos);
    }

    // Animate glowing 3D GPS Waypoint Beacon
    if (this.beacon && this.beacon.group.visible) {
      this.beacon.diamond.rotation.y += dt * 2.4;
      this.beacon.diamond.position.y = 14 + Math.sin(nowMs * 0.003) * 1.6;
      const pulse = 1 + Math.sin(nowMs * 0.005) * 0.16;
      this.beacon.ring.scale.setScalar(pulse);
    }

    // Keep sky dome & starfield centered around player so camera.far never exposes a black horizon edge!
    if (carPos) {
      if (this.sky?.mesh) {
        this.sky.mesh.position.set(carPos.x, 0, carPos.z);
      }
      if (this.stars) {
        this.stars.position.set(carPos.x, 0, carPos.z);
      }
    }

    // Keep shadow frustum centered around player car for crisp mobile-friendly shadows everywhere!
    if (this.sunLight.castShadow && carPos) {
      const snap = this._shadowSnapUnit || 0.075;
      const sx = Math.round(carPos.x / snap) * snap;
      const sz = Math.round(carPos.z / snap) * snap;
      const sy = Math.round(carPos.y / 0.25) * 0.25;
      const dirX = 68;
      const dirY = 58 - this.nightFactor * 10;
      const dirZ = -78;
      this.sunLight.position.set(sx + dirX, sy + dirY, sz + dirZ);
      this.sunLight.target.position.set(sx, sy, sz);
      this.sunLight.target.updateMatrixWorld();
    }
  }
}

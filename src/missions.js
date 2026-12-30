// GTA-style Open-World Missions & Indian Rupee (₹) Cash Economy for Vyara Drive 3D
import * as THREE from 'three';
import { WORLD_CONFIG } from './config.js';
import { sampleHeight } from './terrain.js';
import { saveManager } from './saveManager.js';

const DEFAULT_START_CASH = 5000;
const INR_FMT = new Intl.NumberFormat('en-IN');

export function formatINR(amount) {
  return `₹ ${INR_FMT.format(Math.max(0, Math.round(amount || 0)))}`;
}

// 3 Playable Open-World Missions positioned squarely on clean, dry asphalt/dirt roads
export const MISSIONS = [
  {
    id: 'cargo',
    name: 'Hill Cargo Delivery',
    shortName: 'Cargo',
    vehicleLabel: 'Indian Truck',
    requiredType: 'truck',
    icon: 'T',
    colorHex: 0xf97316,
    colorCss: '#f97316',
    start: { x: 184.0, z: 76.0, yaw: Math.PI }, // Beside Khodiyar Kathiyavadi Dhaba (East NH-53)
    spawnCar: { x: 176.2, z: 74.0, yaw: Math.PI }, // Launch facing North on East Highway
    triggerRadius: 7.8,
    reward: 2500,
    timeLimit: 150, // 02:30 for heavy diesel truck climbing Saputara Ghat
    timeBonusPerSec: 10,
    maxTimeBonus: 1000,
    stops: [
      {
        label: 'Deliver Cargo to Saputara Hilltop',
        short: 'Hilltop Viewpoint',
        x: WORLD_CONFIG.landmarks.ghatViewpoint.x,
        z: WORLD_CONFIG.landmarks.ghatViewpoint.z,
        radius: 14.0,
        requireSlow: false,
      },
    ],
  },
  {
    id: 'bus',
    name: 'GSRTC ST Bus Route',
    shortName: 'ST Bus',
    vehicleLabel: 'ST Bus',
    requiredType: 'bus',
    icon: 'B',
    colorHex: 0xef4444,
    colorCss: '#ef4444',
    start: { x: 38.0, z: 128.0, yaw: Math.PI * 0.5 }, // Outside Vyara Old Bus Stand
    spawnCar: { x: 38.0, z: 128.0, yaw: Math.PI * 0.5 },
    triggerRadius: 8.2,
    reward: 3000,
    timeLimit: 240, // Relaxed 04:00 safe-driving route
    maxCrashes: 3,
    stops: [
      {
        label: 'Pick up Passengers — Stop 1/3 (Vyara Stn Hwy)',
        short: 'Stop 1 (Station)',
        x: 176.2,
        z: 26.0,
        radius: 11.5,
        requireSlow: true,
        toast: 'Passengers Boarded! (1/3)',
      },
      {
        label: 'Pick up Passengers — Stop 2/3 (Nadi Pull)',
        short: 'Stop 2 (Bridge)',
        x: 12.0,
        z: 205.5,
        radius: 11.5,
        requireSlow: true,
        toast: 'Passengers Boarded! (2/3)',
      },
      {
        label: 'Pick up Passengers — Stop 3/3 (Ghat Junction)',
        short: 'Stop 3 (Ghat Jct)',
        x: -176.0,
        z: 46.0,
        radius: 12.0,
        requireSlow: true,
        toast: 'All Passengers Boarded! Head up Hill Road!',
      },
      {
        label: 'Drop Passengers Safely — Ghat Overlook',
        short: 'Ghat Drop-off',
        x: -256.0,
        z: 92.0,
        radius: 13.5,
        requireSlow: true,
        toast: 'Passengers Dropped Safely!',
      },
    ],
  },
  {
    id: 'race',
    name: 'NH-53 Speed Checkpoints',
    shortName: 'Race',
    vehicleLabel: 'Sports Car',
    requiredType: 'sports',
    icon: 'R',
    colorHex: 0x06b6d4,
    colorCss: '#06b6d4',
    start: { x: 175.5, z: -58.0, yaw: Math.PI }, // Just north of NH-53 Toll Plaza
    spawnCar: { x: 175.5, z: -58.0, yaw: Math.PI },
    triggerRadius: 8.8,
    reward: 2000,
    timeLimit: 95, // 01:35 high-speed highway + off-road dirt checkpoints
    stops: [
      { label: 'Checkpoint 1/8 — East Straight', short: 'CP 1', x: 175.5, z: -108.0, radius: 12.5 },
      { label: 'Checkpoint 2/8 — NE Sweeping Curve', short: 'CP 2', x: 142.0, z: -182.0, radius: 12.5 },
      { label: 'Checkpoint 3/8 — Petrol Straight', short: 'CP 3', x: 62.0, z: -210.0, radius: 12.5 },
      { label: 'Checkpoint 4/8 — North NH-53', short: 'CP 4', x: -35.0, z: -210.0, radius: 12.5 },
      { label: 'Checkpoint 5/8 — NW Mountain Curve', short: 'CP 5', x: -138.0, z: -182.0, radius: 12.5 },
      { label: 'Checkpoint 6/8 — Jalaram Dhaba Hwy', short: 'CP 6', x: -180.0, z: -85.0, radius: 12.5 },
      { label: 'Checkpoint 7/8 — Off-Road Dirt Trail', short: 'CP 7', x: -64.9, z: -63.8, radius: 13.5 },
      { label: 'Checkpoint 8/8 — Dirt Sprint Finish!', short: 'FINISH', x: 48.1, z: -47.3, radius: 14.0 },
    ],
  },
  {
    id: 'garden',
    name: 'Flower Garden Scenic Tour',
    shortName: 'Garden',
    vehicleLabel: 'Any Vehicle',
    requiredType: 'any',
    icon: 'F',
    colorHex: 0xec4899,
    colorCss: '#ec4899',
    start: { x: 232.0, z: 74.0, yaw: Math.PI * 0.5 }, // Start cleanly on Flower Blvd away from Dhaba & Cargo marker!
    spawnCar: { x: 232.0, z: 74.0, yaw: Math.PI * 0.5 },
    triggerRadius: 8.6,
    reward: 1800,
    timeLimit: 180,
    timeBonusPerSec: 6,
    maxTimeBonus: 600,
    stops: [
      { label: 'Drive down Flower Blvd to Ful Baug Gate', short: 'Garden Arch', x: 306.0, z: 74.0, radius: 13.0, toast: 'Welcome to Vyara Flower Garden!' },
      { label: 'Visit Peaceful Gam Village Well', short: 'Gam Well', x: 242.0, z: 196.0, radius: 13.0, toast: 'Peaceful Gam!' },
      { label: 'Pass Vyara Lake (Talav)', short: 'Talav', x: 12.0, z: 14.0, radius: 14.0, toast: 'Scenic Lake!' },
      { label: 'Cruise Sea Beach Boulevard', short: 'Sea Beach', x: -12.0, z: -274.0, radius: 13.5, toast: 'Ocean Breeze!' },
      { label: 'Return to Flower Garden Plaza!', short: 'FINISH', x: 306.0, z: 74.0, radius: 14.0 },
    ],
  },
  {
    id: 'outerRing',
    name: 'Grand Outer Ring Cruise',
    shortName: 'Ring Rd',
    vehicleLabel: 'Sports / SUV',
    requiredType: 'any',
    icon: 'O',
    colorHex: 0x8b5cf6,
    colorCss: '#8b5cf6',
    start: { x: 330.0, z: 122.0, yaw: 0.4 }, // East side heading South onto the new giant Outer Ring!
    spawnCar: { x: 330.0, z: 122.0, yaw: 0.4 },
    triggerRadius: 9.0,
    reward: 3500,
    timeLimit: 155,
    timeBonusPerSec: 12,
    maxTimeBonus: 1200,
    stops: [
      { label: 'Ring CP 1/6 — SE Valley', short: 'Ring 1', x: 368.0, z: 248.0, radius: 14.0 },
      { label: 'Ring CP 2/6 — South Grand Straight', short: 'Ring 2', x: 185.0, z: 344.0, radius: 14.0 },
      { label: 'Ring CP 3/6 — South River Bypass', short: 'Ring 3', x: -20.0, z: 350.0, radius: 14.0 },
      { label: 'Ring CP 4/6 — SW Mountain Sweep', short: 'Ring 4', x: -332.0, z: 274.0, radius: 14.0 },
      { label: 'Ring CP 5/6 — West Valley Road', short: 'Ring 5', x: -366.0, z: 20.0, radius: 14.0 },
      { label: 'Ring CP 6/6 — NW Foothills Finish!', short: 'FINISH', x: -242.0, z: -206.0, radius: 15.0 },
    ],
  },
  {
    id: 'milk',
    name: 'Village Fresh Milk Delivery',
    shortName: 'Milk',
    vehicleLabel: 'Any Vehicle',
    requiredType: 'any',
    icon: 'M',
    colorHex: 0x22c55e,
    colorCss: '#22c55e',
    start: { x: 234.0, z: 204.0, yaw: Math.PI }, // Outside Peaceful Gam Safe House yard
    spawnCar: { x: 234.0, z: 204.0, yaw: Math.PI },
    triggerRadius: 8.6,
    reward: 2200,
    timeLimit: 165,
    stops: [
      { label: 'Drop Milk 1/4 — Vyara Dhaba', short: 'Dhaba', x: 196.0, z: 94.0, radius: 13.0, toast: 'Delivered to Dhaba!' },
      { label: 'Drop Milk 2/4 — Flower Garden Kiosk', short: 'Garden', x: 306.0, z: 74.0, radius: 13.5, toast: 'Delivered to Ful Baug!' },
      { label: 'Drop Milk 3/4 — Surti Market', short: 'Market', x: 102.0, z: -86.0, radius: 13.5, toast: 'Delivered to Market!' },
      { label: 'Drop Milk 4/4 — Custom Garage!', short: 'FINISH', x: 156.0, z: -90.0, radius: 13.0 },
    ],
  },
  {
    id: 'coastal',
    name: 'Sea Beach Sunset Sprint',
    shortName: 'Beach',
    vehicleLabel: 'Any Vehicle',
    requiredType: 'any',
    icon: 'S',
    colorHex: 0x0ea5e9,
    colorCss: '#0ea5e9',
    start: { x: -108.0, z: -274.0, yaw: Math.PI * 0.5 }, // West end of Sea Beach Boulevard
    spawnCar: { x: -108.0, z: -274.0, yaw: Math.PI * 0.5 },
    triggerRadius: 8.8,
    reward: 2400,
    timeLimit: 85,
    timeBonusPerSec: 15,
    maxTimeBonus: 800,
    stops: [
      { label: 'Coast CP 1/4 — Beach Mid-Shore', short: 'Shore', x: -12.0, z: -274.0, radius: 13.0 },
      { label: 'Coast CP 2/4 — East Palms', short: 'Palms', x: 110.0, z: -274.0, radius: 13.5 },
      { label: 'Coast CP 3/4 — Fuel Station Hwy', short: 'Fuel', x: 40.0, z: -210.0, radius: 13.5 },
      { label: 'Coast CP 4/4 — GIDC Main Gate!', short: 'FINISH', x: 238.0, z: -48.0, radius: 14.5 },
    ],
  },
  {
    id: 'airport',
    name: 'Airport Express Run',
    shortName: 'Airport',
    vehicleLabel: 'Any Vehicle',
    requiredType: 'any',
    icon: 'A',
    colorHex: 0x38bdf8,
    colorCss: '#38bdf8',
    start: { x: 185.0, z: 344.0, yaw: -Math.PI * 0.5 }, // South Outer Ring straight heading West to Airport!
    spawnCar: { x: 185.0, z: 344.0, yaw: -Math.PI * 0.5 },
    triggerRadius: 9.0,
    reward: 3000,
    timeLimit: 110,
    timeBonusPerSec: 12,
    maxTimeBonus: 1000,
    stops: [
      { label: 'Airport Turnoff — Outer Ring Junction', short: 'Turnoff', x: 12.0, z: 350.0, radius: 13.5, toast: 'Turn South into Airport!' },
      { label: 'Vyara Airport Terminal Drop-Off', short: 'Terminal', x: 12.0, z: 382.0, radius: 13.0, toast: 'Boarding Gate!' },
      { label: 'Runway 09/27 Observation Deck!', short: 'Runway', x: -115.0, z: 448.0, radius: 15.0, toast: 'Live Takeoff View!' },
      { label: 'Race to East Runway 27 Finish!', short: 'FINISH', x: 152.0, z: 448.0, radius: 15.0 },
    ],
  },
];

function makeBadgeSprite(letter, colorCss, subLabel = '') {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  // Outer glow ring
  ctx.fillStyle = 'rgba(10, 14, 22, 0.85)';
  ctx.beginPath();
  ctx.arc(64, 64, 52, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 8;
  ctx.strokeStyle = colorCss;
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 54px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(letter, 64, subLabel ? 56 : 66);

  if (subLabel) {
    ctx.fillStyle = colorCss;
    ctx.font = '800 18px system-ui, -apple-system, sans-serif';
    ctx.fillText(subLabel, 64, 92);
  }

  const tex = new THREE.CanvasTexture(c);
  if (tex && 'colorSpace' in tex) tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: true, depthWrite: false, alphaTest: 0.06 });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(3.6, 3.6, 1);
  return sprite;
}

function buildLightPillar(colorHex, radius = 4.6, height = 38) {
  const group = new THREE.Group();

  // Translucent tapered vertical light beam (zero shadows, ultra-light mobile FPS!)
  const beamGeo = new THREE.CylinderGeometry(radius * 0.24, radius * 0.88, height, 20, 1, true);
  const beamMat = new THREE.MeshBasicMaterial({
    color: colorHex,
    transparent: true,
    opacity: 0.22,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const beam = new THREE.Mesh(beamGeo, beamMat);
  beam.position.y = height * 0.5;
  group.add(beam);

  // Outer glowing ground ring
  const ringGeo = new THREE.RingGeometry(radius * 0.78, radius * 1.0, 32);
  ringGeo.rotateX(-Math.PI / 2);
  const ringMat = new THREE.MeshBasicMaterial({
    color: colorHex,
    transparent: true,
    opacity: 0.88,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.position.y = 0.22;
  group.add(ring);

  // Soft filled inner pad
  const padGeo = new THREE.CircleGeometry(radius * 0.78, 24);
  padGeo.rotateX(-Math.PI / 2);
  const padMat = new THREE.MeshBasicMaterial({
    color: colorHex,
    transparent: true,
    opacity: 0.16,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const pad = new THREE.Mesh(padGeo, padMat);
  pad.position.y = 0.18;
  group.add(pad);

  return { group, beam, beamMat, ring, ringMat, pad, padMat };
}

export class MissionSystem {
  constructor(scene, callbacks = {}) {
    this.scene = scene;
    this.callbacks = callbacks; // { onStartMission, onPassed, onFailed, onCheckpoint, onCashChange, onToast }
    this.cash = this.loadCash();
    this.active = null; // { mission, stopIndex, timeLeft, crashes, crashCooldown, startCooldown }
    this.reentryCooldown = 0;
    this.pulsePhase = 0;

    // 3 glowing vertical light-pillar start markers
    this.startMarkers = MISSIONS.map((m) => {
      const p = buildLightPillar(m.colorHex, m.triggerRadius * 0.78, 42);
      const badge = makeBadgeSprite(m.icon, m.colorCss, m.shortName.toUpperCase());
      badge.position.set(0, 10.5, 0);
      p.group.add(badge);
      const gy = sampleHeight(m.start.x, m.start.z, false);
      p.group.position.set(m.start.x, gy, m.start.z);
      this.scene.add(p.group);
      return { mission: m, ...p, badge, gy };
    });

    // Reusable active destination waypoint ring + next-checkpoint preview ring
    this.destMarker = buildLightPillar(0xfacc15, 10.0, 56);
    this.destMarker.group.visible = false;
    this.scene.add(this.destMarker.group);

    this.previewMarker = buildLightPillar(0x38bdf8, 8.2, 22);
    this.previewMarker.beamMat.opacity = 0.1;
    this.previewMarker.ringMat.opacity = 0.42;
    this.previewMarker.padMat.opacity = 0.06;
    this.previewMarker.group.visible = false;
    this.scene.add(this.previewMarker.group);
  }

  loadCash() {
    return saveManager.getRupees() ?? DEFAULT_START_CASH;
  }

  saveCash() {
    saveManager.setRupees(this.cash);
  }

  addCash(amount) {
    const delta = Math.round(amount || 0);
    if (delta === 0) return this.cash;
    this.cash = saveManager.addRupees(delta);
    this.callbacks.onCashChange?.(this.cash, delta);
    return this.cash;
  }

  spendCash(amount) {
    const cost = Math.max(0, Math.round(amount || 0));
    if (this.cash < cost) return false;
    this.cash = saveManager.setRupees(this.cash - cost);
    this.callbacks.onCashChange?.(this.cash, -cost);
    return true;
  }

  setCashDirect(amount) {
    this.cash = saveManager.setRupees(Math.max(0, Math.round(amount || 0)));
    this.callbacks.onCashChange?.(this.cash, 0);
    return this.cash;
  }

  startMission(missionId) {
    const m = typeof missionId === 'string'
      ? MISSIONS.find((x) => x.id === missionId)
      : missionId;
    if (!m) return null;

    this.active = {
      mission: m,
      stopIndex: 0,
      timeLeft: m.timeLimit,
      crashes: 0,
      maxCrashes: m.maxCrashes || 0,
      crashCooldown: 0,
      elapsed: 0,
    };

    this.startMarkers.forEach((sm) => { sm.group.visible = false; });
    this.syncDestinationMarkers();
    this.callbacks.onStartMission?.(m);
    return this.active;
  }

  cancelMission(reason = null) {
    if (!this.active) return;
    const prev = this.active.mission;
    this.active = null;
    this.reentryCooldown = 4.0; // Brief cooldown so player doesn't instantly re-trigger the pillar
    this.destMarker.group.visible = false;
    this.previewMarker.group.visible = false;
    this.startMarkers.forEach((sm) => { sm.group.visible = true; });
    if (reason) {
      this.callbacks.onFailed?.(prev, reason);
    } else {
      this.callbacks.onCancelled?.(prev);
    }
  }

  syncDestinationMarkers() {
    if (!this.active) {
      this.destMarker.group.visible = false;
      this.previewMarker.group.visible = false;
      return;
    }
    const { mission, stopIndex } = this.active;
    const stop = mission.stops[stopIndex];
    if (!stop) return;

    const gy = sampleHeight(stop.x, stop.z, false);
    this.destMarker.group.position.set(stop.x, gy, stop.z);
    const scale = Math.max(0.65, stop.radius / 10.0);
    this.destMarker.group.scale.set(scale, 1, scale);
    this.destMarker.beamMat.color.setHex(mission.colorHex);
    this.destMarker.ringMat.color.setHex(mission.colorHex);
    this.destMarker.padMat.color.setHex(mission.colorHex);
    this.destMarker.group.visible = true;

    const nextStop = mission.stops[stopIndex + 1];
    if (nextStop && mission.stops.length > 2) {
      const ngy = sampleHeight(nextStop.x, nextStop.z, false);
      this.previewMarker.group.position.set(nextStop.x, ngy, nextStop.z);
      const ns = Math.max(0.6, nextStop.radius / 8.2);
      this.previewMarker.group.scale.set(ns, 1, ns);
      this.previewMarker.group.visible = true;
    } else {
      this.previewMarker.group.visible = false;
    }
  }

  onVehicleCrash(strength = 0.5) {
    if (!this.active || !this.active.maxCrashes) return;
    if (strength < 0.24 || this.active.crashCooldown > 0) return;
    this.active.crashCooldown = 1.15;
    this.active.crashes += 1;
    const rem = this.active.maxCrashes - this.active.crashes;
    if (rem <= 0) {
      this.cancelMission('Too many hard crashes!');
    } else {
      this.callbacks.onToast?.(`Drive Carefully! Safety: ${rem}/${this.active.maxCrashes}`, 'warning');
    }
  }

  getActiveTarget() {
    if (!this.active) return null;
    const stop = this.active.mission.stops[this.active.stopIndex];
    if (!stop) return null;
    return {
      id: `mission_${this.active.mission.id}_${this.active.stopIndex}`,
      name: stop.short || this.active.mission.name,
      x: stop.x,
      z: stop.z,
      color: this.active.mission.colorCss,
      isMission: true,
    };
  }

  getHudState(focusPos) {
    if (!this.active) return null;
    const { mission, stopIndex, timeLeft, crashes, maxCrashes } = this.active;
    const stop = mission.stops[stopIndex];
    if (!stop) return null;
    const dist = focusPos ? Math.hypot(stop.x - focusPos.x, stop.z - focusPos.z) : 0;
    return {
      id: mission.id,
      name: mission.name,
      label: stop.label,
      color: mission.colorCss,
      dist,
      timeLeft,
      crashes,
      maxCrashes,
      stopIndex,
      totalStops: mission.stops.length,
    };
  }

  update(dt, focusPos, vehicleSpeed = 0, onFoot = false) {
    this.pulsePhase += dt * 3.1;
    if (this.reentryCooldown > 0) this.reentryCooldown = Math.max(0, this.reentryCooldown - dt);

    // Subtle pulsing animation for idle start markers
    if (!this.active) {
      const pulse = 0.94 + Math.sin(this.pulsePhase) * 0.08;
      const beamAlpha = 0.18 + Math.sin(this.pulsePhase * 1.1) * 0.08;
      for (let i = 0; i < this.startMarkers.length; i++) {
        const sm = this.startMarkers[i];
        sm.ring.scale.setScalar(pulse);
        sm.beamMat.opacity = beamAlpha;
        sm.badge.position.y = 10.5 + Math.sin(this.pulsePhase + i) * 0.75;

        // Trigger mission start when player drives or walks into a glowing light pillar
        if (focusPos && this.reentryCooldown <= 0) {
          const d = Math.hypot(focusPos.x - sm.mission.start.x, focusPos.z - sm.mission.start.z);
          if (d <= sm.mission.triggerRadius) {
            this.startMission(sm.mission);
            return;
          }
        }
      }
      return;
    }

    // Active mission countdown & waypoint completion
    const a = this.active;
    a.elapsed += dt;
    if (a.crashCooldown > 0) a.crashCooldown = Math.max(0, a.crashCooldown - dt);
    a.timeLeft -= dt;
    if (a.timeLeft <= 0) {
      a.timeLeft = 0;
      this.cancelMission('Time ran out!');
      return;
    }

    const pulse = 0.92 + Math.sin(this.pulsePhase * 1.6) * 0.1;
    this.destMarker.ring.scale.setScalar(pulse);
    this.destMarker.beamMat.opacity = 0.22 + Math.sin(this.pulsePhase * 1.6) * 0.1;

    const stop = a.mission.stops[a.stopIndex];
    if (!stop || !focusPos || onFoot) return;

    const d = Math.hypot(focusPos.x - stop.x, focusPos.z - stop.z);
    const slowEnough = !stop.requireSlow || vehicleSpeed <= 7.8; // <= ~28 km/h for smooth mobile bus stops!
    if (d <= stop.radius && slowEnough) {
      const finished = a.stopIndex >= a.mission.stops.length - 1;
      if (finished) {
        const m = a.mission;
        const baseReward = m.reward;
        const timeBonus = m.timeBonusPerSec
          ? Math.min(m.maxTimeBonus || 1000, Math.round(a.timeLeft * m.timeBonusPerSec))
          : 0;
        const total = baseReward + timeBonus;
        this.active = null;
        this.reentryCooldown = 4.5;
        this.destMarker.group.visible = false;
        this.previewMarker.group.visible = false;
        this.startMarkers.forEach((sm) => { sm.group.visible = true; });
        this.addCash(total);
        this.callbacks.onPassed?.(m, baseReward, timeBonus, total);
      } else {
        a.stopIndex += 1;
        this.syncDestinationMarkers();
        this.callbacks.onCheckpoint?.(a.mission, a.stopIndex, a.mission.stops.length, stop.toast || '');
      }
    }
  }
}

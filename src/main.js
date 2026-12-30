// Bharat Drive 3D — Main entry point
import * as THREE from 'three';
import { VEHICLES, WORLD_CONFIG } from './config.js';
import {
  PERF_PRESETS,
  loadSavedGfxMode,
  saveGfxMode,
  resolveEffectivePresetId,
  loadSavedFpsCap,
  saveFpsCap,
  loadSavedShowFps,
  saveShowFps,
  getSharedBlobShadowTexture,
  DEBUG_PERF,
} from './perfConfig.js';
import { MiniIndiaWorld } from './world.js';
import { sampleHeight, sampleSurface, getGamPeaceFactor, getBeachWaveFactor, setActiveTerrainOverride } from './terrain.js';
import { JungleHillMap } from './jungleMap.js';
import { buildVehicleModel, tryAttachVehicleGLB } from './vehicles.js';
import { EnvironmentManager } from './environment.js';
import { VehiclePhysics } from './physics.js';
import { SoundEngine } from './audio.js';
import { DustParticles } from './particles.js';
import { MonsoonRain } from './rain.js';
import { InputController } from './controls.js';
import { HudManager } from './hud.js';
import { TrafficManager } from './traffic.js';
import { PlayerCharacter } from './player.js';
import { MissionSystem, formatINR } from './missions.js';
import { createFloatingGpsArrow, getGpsSteerTarget } from './gps.js';
import { saveManager } from './saveManager.js';
import { getGarageItem, makeItemKey } from './garageConfig.js';
import { LivingHumansManager } from './livingHumans.js';
import { NpcPhysicsManager } from './npcPhysics.js';
import { getHumanModelCacheStatus, logHumanModelReady } from './modelLoader.js';

const CAMERA_MODES = ['Chase', 'Hood', 'Orbit'];
const TIME_MODES = ['day', 'sunset', 'night', 'auto'];

class BharatDriveGame {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this.gfxMode = loadSavedGfxMode(); // 'auto' | 'low' | 'balanced' | 'high'
    this.quality = resolveEffectivePresetId(this.gfxMode); // default 'balanced' on Android/touch!
    this.fpsCap = loadSavedFpsCap(); // 60 | 30 (Cool Battery)
    this.showFps = loadSavedShowFps();
    this.adaptiveDprOffset = 0;
    this._perfWinStart = 0;
    this._perfWinFrames = 0;
    this._perfLowStreak = 0;
    this._perfHighStreak = 0;
    this._lastRenderMs = 0;
    this._accumDt = 0;
    this._isPausedHidden = false;
    this._lastPerfBadgeMs = 0;
    this._badgeFrames = 0;
    this._badgeWinStart = 0;
    this._tmpFocusVec = new THREE.Vector3();
    this._rafId = null;

    this.timeModeIdx = 0;
    this.isNight = false;
    this.headlightMode = 'auto'; // 'auto' | 'on' | 'off'
    this.isRain = false;
    this.cameraModeIdx = 0;

    const initPreset = PERF_PRESETS[this.quality];
    // WebGLRenderer specifically tuned for POCO X4 Pro 5G / Adreno 619 Android WebView!
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: initPreset.antialias,
      powerPreference: 'high-performance',
      alpha: false,
      stencil: false,
      depth: true,
      preserveDrawingBuffer: false,
      logarithmicDepthBuffer: false,
    });
    this.renderer.shadowMap.enabled = initPreset.shadowsEnabled;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = true;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.updatePixelRatio();

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.25, 2400);

    // HDRI / PMREM environment lighting (golden-hour sky + softbox reflections; upgrades seamlessly if ./env/golden_hour.hdr exists)
    this.envManager = new EnvironmentManager(this.renderer, this.scene);

    // Strict separate map root for Vyara City (hides 100% of Vyara cars, bikes, NPCs, trains, late-loading GLBs & colliders when on Jungle Map!)
    this.cityMapRoot = new THREE.Group();
    this.cityMapRoot.name = 'VyaraCityMapRoot';
    this.scene.add(this.cityMapRoot);

    // Build Mini-India World & Systems inside cityMapRoot ONLY
    this.world = new MiniIndiaWorld(this.cityMapRoot);
    // Re-parent ONLY shared sky dome & global sunlights straight onto master scene so both maps share sky/day-night/lighting!
    [
      this.world.sky?.mesh,
      this.world.stars,
      this.world.hemiLight,
      this.world.sunLight,
      this.world.sunLight?.target,
      this.world.fillLight,
    ].forEach((obj) => {
      if (obj) this.scene.add(obj);
    });
    this.scene.fog = this.world.fog;

    // Build clearly marked "TO JUNGLE HILLS →" Forest Highway Border Gate on Songadh/west outskirts of Vyara City!
    this.cityBorderGatePos = { x: -199, z: 46, yaw: Math.PI * 0.5 };
    this.mapPortalCooldown = 0;
    this._buildVyaraToJungleGate();

    this.traffic = new TrafficManager(this.cityMapRoot, this.world.highwayLoop);
    this.traffic.citySignals = this.world.cityExpansion?.signals || [];
    this.livingHumans = new LivingHumansManager(this.cityMapRoot, this.traffic, this.world.nightMaterials, this.world.registry, {
      gidcUnitCount: this.world.gidc?.unitCount || 5,
      metroBridgeCount: this.world.railwaySystem?.metroBridgeCount || 3,
      onShiftDropBonus: (amount, reason) => {
        this.missions?.addCash?.(amount);
        this.sound?.playCheckpointChime?.(2);
        this.hud?.showBanner(`+₹ ${amount} SHIFT DROP!`, reason || 'Workers delivered to GIDC!', 'is-mission-pass', 2600);
      },
    });
    this.npcPhysics = new NpcPhysicsManager(this.cityMapRoot);
    this.npcPhysics.registerProceduralList(this.world.npcs);
    this.missions = new MissionSystem(this.cityMapRoot, {
      onStartMission: (m) => this.handleMissionStarted(m),
      onCheckpoint: (m, idx, total, toast) => {
        this.sound.playCheckpointChime(idx - 1);
        if (toast) this.hud?.showBanner(toast, `Next stop marked on radar`, '', 2000);
      },
      onPassed: (m, base, bonus, total) => {
        this.sound.playMissionPassed();
        const sub = bonus > 0
          ? `+${formatINR(total)} (${formatINR(base)} + ${formatINR(bonus)} Time Bonus)`
          : `+${formatINR(total)}`;
        this.hud?.showBanner('MISSION PASSED!', sub, 'is-mission-pass', 4200);
      },
      onFailed: (m, reason) => {
        this.sound.playMissionFailed();
        this.hud?.showBanner('MISSION FAILED', reason || 'Try again!', 'is-wanted-alert', 3200);
      },
      onCancelled: () => {
        this.hud?.showBanner('MISSION CANCELLED', 'Returned to free-roam', '', 1800);
      },
      onCashChange: (cash, delta) => {
        this.hud?.setCash(cash, delta);
      },
      onToast: (msg, type) => {
        this.hud?.showBanner(type === 'warning' ? 'CAREFUL!' : 'INFO', msg, type === 'warning' ? 'is-wanted-alert' : '', 1800);
      },
    });
    this.bustedRespawnTimer = null;
    this.player = new PlayerCharacter(this.scene);
    this.particles = new DustParticles(this.scene);
    this.rain = new MonsoonRain(this.scene);
    this.sound = new SoundEngine();
    this.gpsArrow3D = createFloatingGpsArrow(this.scene);

    // Car accident damage & dent state (0 = showroom new, 1 = wrecked)
    this.damageState = { front: 0, rear: 0, left: 0, right: 0, total: 0 };
    this.cameraShake = 0;
    this.nearRepairBay = false;
    this.nearSafeHouse = false;
    this.nearGarage = false;
    this.inGarage = false;
    this.garageOrbitYaw = 0.72;
    this.garageOrbitPitch = 0.24;
    this.garageOrbitDist = 6.4;
    this.garageIdleTime = 0;
    this.garageLastDragYaw = 0;
    this.garagePreviewLoadout = null;
    this.isResting = false;
    this.waterRespawnTimer = null;
    this.waterDamageTriggered = false;
    this.obstacleBumpCooldown = 0;

    // Load saved car, time mode & customizations from versioned vyara_drive_3d_save_v1
    const savedCarId = saveManager.getSelectedCarId();
    const startSpec = VEHICLES.find((v) => v.id === savedCarId) || VEHICLES[0];
    const savedTime = saveManager.getTimeModeIdx();
    if (typeof savedTime === 'number' && savedTime >= 0 && savedTime < TIME_MODES.length) {
      this.timeModeIdx = savedTime;
      this.isNight = TIME_MODES[this.timeModeIdx] === 'night';
      this.world.setTimeMode(TIME_MODES[this.timeModeIdx]);
    }

    // Primary vehicle: Lifted Off-Road Sports Car (Ferrari 458 Rally) or last saved car
    this.vehicleIndex = Math.max(0, VEHICLES.indexOf(startSpec));
    this.vehicleSpawnSeq = 0;
    this.personalSpec = startSpec;
    this.personalCarPos = null;
    this.activeTrafficVehicle = null;
    this.nearbyEnterTarget = null;
    this.physics = new VehiclePhysics(startSpec);
    this.vehicleModel = null;
    this.spawnVehicleMesh(startSpec);

    // Smooth camera state
    this.camPos = new THREE.Vector3();
    this.camLook = new THREE.Vector3();
    this.snapCamera();

    // HUD & Input
    this.activeMapId = 'vyara'; // 'vyara' | 'jungle'
    this.jungleMap = null;
    this._vyaraHiddenChildren = [];
    this._vyaraFogColor = this.scene.fog?.color?.clone() || null;
    this._vyaraFogDensity = this.scene.fog?.density ?? 0.00145;
    this.activeWaypoint = null;
    this.hud = new HudManager({
      onSelectVehicle: (id) => this.switchVehicle(id),
      onToggleExitCar: () => this.toggleExitCar(),
      onRepair: () => this.repairVehicle(),
      onRestAtHome: () => this.restAtHome(),
      onOpenGarage: (teleport) => this.openGarage(teleport),
      onWatchElectricTrain: () => this.watchElectricTrain(),
      onGoGidc: () => this.goToGidc(),
      onWatchMetroBridge: () => this.watchMetroBridge(),
      onToggleWorkerLabels: () => this.toggleWorkerLabels(),
      onToggleDebugColliders: () => this.toggleDebugColliders(),
      onCycleTrafficDensity: () => this.cycleTrafficDensity(),
      onSelectMap: () => this.switchMap(this.activeMapId === 'vyara' ? 'jungle' : 'vyara'),
      onJungleTeleport: (key) => this.teleportInJungle(key),
      onCloseGarage: () => this.closeGarage(),
      onGarageSelectCategory: () => this.restoreGaragePreview(),
      onGaragePreview: (cat, itemId) => this.previewGarageItem(cat, itemId),
      onGarageAction: (cat, itemId) => this.handleGarageAction(cat, itemId),
      onResetAllProgress: () => this.resetAllProgress(),
      onCycleCamera: () => this.cycleCamera(),
      onToggleDayNight: () => this.toggleDayNight(),
      onToggleHeadlights: () => this.toggleHeadlights(),
      onToggleWeather: () => this.toggleWeather(),
      onToggleQuality: () => this.toggleQuality(),
      onToggleFpsCap: () => this.toggleFpsCap(),
      onToggleShowFps: () => this.toggleShowFps(),
      onToggleMute: () => this.toggleMute(),
      onShortcut: (id) => this.handleShortcut(id),
      onResetCar: () => this.resetCar(),
      onSetWaypoint: (dest) => this.setWaypoint(dest),
      onTeleport: (dest) => this.teleportTo(dest),
      onStartMission: (id) => this.missions.startMission(id),
      onCancelMission: () => this.missions.cancelMission(),
    });
    this.hud.setCash(this.missions.cash, 0);
    this.hud.setActiveVehicle(startSpec);
    this.hud.setOnFootMode(false);
    this.hud.setCameraLabel(CAMERA_MODES[this.cameraModeIdx]);
    this.hud.setTimeLabel?.(TIME_MODES[this.timeModeIdx]);
    this.hud.setLightsState?.(false, 'Auto');
    this.hud.setWeatherState?.(this.isRain);
    this.hud.setQualityLabel(this.gfxMode, this.quality);
    this.hud.setFpsCapLabel(this.fpsCap);
    this.hud.setShowFpsState(this.showFps);
    this.applyPresetToSystems();

    // Lightweight oval blob shadow plane under player car when shadows are OFF/Balanced
    const blobGeo = new THREE.PlaneGeometry(2.8, 5.2).rotateX(-Math.PI / 2);
    const blobMat = new THREE.MeshBasicMaterial({
      map: getSharedBlobShadowTexture(),
      transparent: true,
      depthWrite: false,
      opacity: 0.72,
    });
    this.playerBlobShadow = new THREE.Mesh(blobGeo, blobMat);
    this.playerBlobShadow.visible = !!PERF_PRESETS[this.quality].blobShadow;
    this.scene.add(this.playerBlobShadow);

    this.input = new InputController(this.canvas, {
      onFirstGesture: () => this.sound.init(),
      onToggleMap: () => this.hud.toggleMapModal(),
      onToggleExitCar: () => this.toggleExitCar(),
      onInteract: () => {
        if (this.nearSafeHouse) this.restAtHome();
        else if (this.nearRepairBay && this.damageState.total > 0.04) this.repairVehicle();
        else this.toggleExitCar();
      },
      onCycleCamera: () => this.cycleCamera(),
      onToggleHeadlights: () => this.toggleHeadlights(),
      onToggleDayNight: () => this.toggleDayNight(),
      onResetCar: () => this.resetCar(),
      onSelectVehicle: (id) => this.switchVehicle(id),
    });

    // Unlock Web Audio cleanly on the first tap/keypress anywhere (required on mobile browsers)
    const unlockAudio = () => this.sound.init();
    window.addEventListener('pointerdown', unlockAudio, { once: true, passive: true });
    window.addEventListener('touchstart', unlockAudio, { once: true, passive: true });
    window.addEventListener('keydown', unlockAudio, { once: true, passive: true });

    window.addEventListener('resize', () => this.handleResize());
    this.handleResize();

    // Hide loading splash cleanly
    const splash = document.getElementById('loading-splash');
    if (splash) {
      splash.classList.add('is-hidden');
      setTimeout(() => splash.remove(), 450);
    }

    this._logMapReady('city', sampleHeight(this.physics.x, this.physics.z, false));

    // Pause rAF & suspend Web Audio cleanly when Android APK is minimized / screen locked
    this._onVisibilityChange = () => {
      if (document.hidden) {
        this._isPausedHidden = true;
        if (this._rafId != null) { cancelAnimationFrame(this._rafId); this._rafId = null; }
        this.sound?.ctx?.suspend?.().catch?.(() => {});
      } else {
        this._isPausedHidden = false;
        this.sound?.ctx?.resume?.().catch?.(() => {});
        const now = performance.now();
        this.lastTime = now;
        this._lastRenderMs = 0;
        this._perfWinStart = now;
        this._perfWinFrames = 0;
        if (this._rafId == null) this._rafId = requestAnimationFrame(this.animate);
      }
    };
    document.addEventListener('visibilitychange', this._onVisibilityChange);

    // One-time startup renderer memory & draw-call diagnostic
    this._logPerfSnapshot('INIT');

    // Start single render loop
    this.lastTime = performance.now();
    this._perfWinStart = this.lastTime;
    this._badgeWinStart = this.lastTime;
    this.animate = this.animate.bind(this);
    this._rafId = requestAnimationFrame(this.animate);
  }

  updatePixelRatio() {
    const preset = PERF_PRESETS[this.quality] || PERF_PRESETS.balanced;
    const rawCap = Math.max(preset.dprFloor, Math.min(preset.dprCap, preset.dprCap + (this.gfxMode === 'auto' ? this.adaptiveDprOffset : 0)));
    const target = Math.min(window.devicePixelRatio || 1, rawCap);
    this.renderer.setPixelRatio(Math.round(target * 100) / 100);
  }

  _logPerfSnapshot(tag = 'PERF') {
    if (!DEBUG_PERF && !this.showFps && tag !== 'INIT') return;
    const r = this.renderer.info;
    console.info(`[${tag}] preset=${this.gfxMode}(${this.quality}) dpr=${this.renderer.getPixelRatio()} calls=${r.render.calls} tris=${r.render.triangles} tex=${r.memory.textures} geo=${r.memory.geometries} fpsCap=${this.fpsCap}`);
  }

  applyPresetToSystems() {
    const preset = PERF_PRESETS[this.quality] || PERF_PRESETS.balanced;
    this.world?.setQuality?.(preset.id);
    this.jungleMap?.setQuality?.(preset.id);
    if (this.traffic?.setDensity) {
      this.traffic.setDensity(preset.id === 'low' ? 'low' : (preset.id === 'high' ? 'high' : 'medium'));
    }
    this.renderer.shadowMap.enabled = preset.shadowsEnabled;
    if (this.playerBlobShadow) this.playerBlobShadow.visible = !!preset.blobShadow;
    this.updatePixelRatio();
  }

  handleResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / h;
    // Slightly wider FOV on portrait mobile for awesome road visibility
    this.camera.fov = w < h ? 70 : 62;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  spawnVehicleMesh(spec) {
    if (this.vehicleModel) {
      this.scene.remove(this.vehicleModel.root);
    }
    const seq = ++this.vehicleSpawnSeq;
    const model = buildVehicleModel(spec);
    this.vehicleModel = model;
    this.scene.add(model.root);
    // Apply saved customization immediately (and auto-reapply when Ferrari GLB finishes loading!)
    const equipped = saveManager.getEquipped(spec.id);
    model.applyCustomization?.(equipped, this.damageState?.total || 0);
    if (this.damageState && model.applyDamageVisuals) {
      model.applyDamageVisuals(this.damageState);
    }
    this.syncVehicleVisuals(0.016);

    // Seamlessly upgrade vehicle mesh to realistic .glb if present (keeps procedural mesh as fallback!)
    tryAttachVehicleGLB(model, spec, () => this.vehicleSpawnSeq === seq && this.vehicleModel === model);
  }

  applyCrashDamage(hit, isCivilian = true) {
    const amount = Math.max(0.12, hit.strength * 0.42);
    const side = hit.side || 'front';
    this.damageState[side] = Math.min(1, (this.damageState[side] || 0) + amount);
    this.damageState.total = Math.min(1, (this.damageState.front + this.damageState.rear + this.damageState.left + this.damageState.right) * 0.48);
    if (this.vehicleModel?.applyDamageVisuals) {
      this.vehicleModel.applyDamageVisuals(this.damageState);
    }
    this.particles.emitSparks(hit.hitX, hit.hitY, hit.hitZ, 12 + Math.round(hit.strength * 14));
    this.cameraShake = Math.min(0.65, this.cameraShake + hit.strength * 0.45);
    this.sound.playCrashSound(hit.strength);
    this.missions?.onVehicleCrash(hit.strength);
  }

  handleMissionStarted(m) {
    this.clearWaterDamageState();
    this.setWaypoint(null);
    const sc = m.spawnCar || m.start;

    if (m.requiredType === 'truck' || m.requiredType === 'bus') {
      const alreadyRight = !this.player.active && this.activeTrafficVehicle && this.activeTrafficVehicle.type === m.requiredType;
      if (!alreadyRight) {
        if (this.activeTrafficVehicle) {
          this.traffic.parkVehicle(this.activeTrafficVehicle, this.physics);
          this.activeTrafficVehicle = null;
        } else if (!this.player.active) {
          this.savePersonalCarPos();
        }
        const acquired = this.traffic.acquireMissionVehicle(m.requiredType, sc.x, sc.z, sc.yaw);
        if (acquired) {
          this.activeTrafficVehicle = acquired.vehicle;
          this.physics.setVehicle(acquired.handoff.spec, false, acquired.handoff);
          this.player.enterCar();
          this.hud.setOnFootMode(false);
          this.hud.setActiveVehicle({ id: acquired.handoff.spec.id, name: acquired.handoff.displayName });
          this.snapCamera();
        }
      }
    } else if (m.requiredType === 'sports') {
      // For the NH-53 Speed Checkpoint Race, auto-switch to player's sports car (and align at start line if far away / started from Map)
      const farFromStart = Math.hypot(this.physics.x - sc.x, this.physics.z - sc.z) > 18;
      if (this.player.active || this.activeTrafficVehicle || farFromStart) {
        if (this.activeTrafficVehicle) {
          this.traffic.parkVehicle(this.activeTrafficVehicle, this.physics);
          this.activeTrafficVehicle = null;
        }
        this.personalCarPos = null;
        const gh = sampleHeight(sc.x, sc.z, false);
        this.physics.setVehicle(this.personalSpec, false, {
          x: sc.x,
          y: gh + this.personalSpec.dimensions.rideHeight + 0.12,
          z: sc.z,
          yaw: sc.yaw,
          speed: 0,
        });
        this.player.enterCar();
        this.hud.setOnFootMode(false);
        this.hud.setActiveVehicle(this.personalSpec);
        this.snapCamera();
      }
    }

    this.sound.playMissionStart();
    this.hud?.showBanner(
      m.name.toUpperCase(),
      `Reward: ${formatINR(m.reward)}${m.timeBonusPerSec ? ' + Time Bonus' : ''}`,
      '',
      2400
    );
  }

  clearWaterDamageState() {
    if (this.waterRespawnTimer) {
      clearTimeout(this.waterRespawnTimer);
      this.waterRespawnTimer = null;
    }
    this.waterDamageTriggered = false;
  }

  handleBusted() {
    this.clearWaterDamageState();
    this.missions?.cancelMission('Arrested by Police!');
    this.sound.playBustedSting();
    this.hud.setBustedVisible(true);
    if (this.bustedRespawnTimer) clearTimeout(this.bustedRespawnTimer);
    this.bustedRespawnTimer = setTimeout(() => {
      // Leave any hijacked vehicle parked cleanly and respawn player on NH-53 starting point!
      if (this.activeTrafficVehicle) {
        this.traffic.parkVehicle(this.activeTrafficVehicle, this.physics);
        this.activeTrafficVehicle = null;
      }
      if (this.player.active) {
        this.player.enterCar();
        this.hud.setOnFootMode(false);
      }
      this.personalCarPos = null;
      this.damageState = { front: 0, rear: 0, left: 0, right: 0, total: 0 };
      if (this.vehicleModel?.applyDamageVisuals) {
        this.vehicleModel.applyDamageVisuals(this.damageState);
      }
      this.physics.setVehicle(this.personalSpec, true);
      this.hud.setActiveVehicle(this.personalSpec);
      this.snapCamera();
      this.hud.setBustedVisible?.(false);
    }, 2600);
  }

  repairVehicle() {
    this.damageState = { front: 0, rear: 0, left: 0, right: 0, total: 0 };
    if (this.vehicleModel?.applyDamageVisuals) {
      this.vehicleModel.applyDamageVisuals(this.damageState);
    }
    this.physics.vy = Math.max(this.physics.vy, 1.4);
    this.sound.playRepairSound();
  }

  loadSafeHouseSave() {
    return {
      carId: saveManager.getSelectedCarId(),
      timeModeIdx: saveManager.getTimeModeIdx(),
      cash: saveManager.getRupees(),
    };
  }

  saveSafeHouseProgress() {
    saveManager.setSelectedCarId(this.personalSpec?.id || 'sterrato');
    saveManager.setTimeModeIdx(this.timeModeIdx);
    if (this.missions) saveManager.setRupees(this.missions.cash);
  }

  openGarage(teleportToBay = false) {
    if (this.inGarage) return;
    this.sound.init();
    this.clearWaterDamageState();
    this.hud.closeMenuDrawer?.();
    this.hud.closeMapModal?.();
    this.hud.closeCarModal?.();

    // Bring player's personal vehicle cleanly into the bay
    if (this.activeTrafficVehicle) {
      this.traffic.parkVehicle(this.activeTrafficVehicle, this.physics);
      this.activeTrafficVehicle = null;
    }
    if (this.player.active) {
      this.player.enterCar();
      this.hud.setOnFootMode(false);
    }
    this.personalCarPos = null;
    const cg = WORLD_CONFIG.landmarks.customGarage;
    this.physics.setVehicle(this.personalSpec, false, {
      x: cg.parkX,
      y: sampleHeight(cg.parkX, cg.parkZ, false) + this.personalSpec.dimensions.rideHeight + 0.1,
      z: cg.parkZ,
      yaw: cg.parkYaw,
      speed: 0,
    });
    this.physics.vx = 0;
    this.physics.vz = 0;
    this.physics.vy = 0;
    this.physics.yawRate = 0;
    this.physics.steer = 0;
    this.hud.setActiveVehicle(this.personalSpec);

    this.inGarage = true;
    this.nearGarage = false;
    this.hud.setGaragePromptVisible?.(false);

    // Classic front-3/4 showroom angle facing open side of the bay
    this.garageOrbitYaw = cg.parkYaw + 0.85;
    this.garageOrbitPitch = 0.22;
    this.garageOrbitDist = this.personalSpec.id === 'thar' ? 7.0 : 6.2;
    this.input.orbitYaw = this.garageOrbitYaw;
    this.input.orbitPitch = this.garageOrbitPitch;
    this.garageLastDragYaw = this.input.orbitYaw;
    this.garageIdleTime = 0;

    const carId = this.personalSpec.id;
    const equipped = saveManager.getEquipped(carId);
    this.garagePreviewLoadout = { ...equipped };
    this.vehicleModel?.applyCustomization?.(equipped, this.damageState?.total || 0);
    this.hud.openGarageUI?.(this.personalSpec.name, equipped, saveManager.getUnlocked(carId), this.missions.cash);
    this.sound.playBumpThud(0.28);
  }

  closeGarage() {
    if (!this.inGarage) return;
    this.inGarage = false;
    this.garagePreviewLoadout = null;

    // Discard any unbought preview and restore equipped loadout
    const carId = this.personalSpec.id;
    const equipped = saveManager.getEquipped(carId);
    this.vehicleModel?.applyCustomization?.(equipped, this.damageState?.total || 0);
    this.hud.closeGarageUI?.();

    // Place car cleanly outward onto NH-53 northbound lane — zero wall collision!
    const cg = WORLD_CONFIG.landmarks.customGarage;
    const gh = sampleHeight(cg.exitX, cg.exitZ, false);
    this.physics.x = cg.exitX;
    this.physics.z = cg.exitZ;
    this.physics.yaw = cg.exitYaw;
    this.physics.y = gh + this.physics.d.rideHeight + 0.14;
    this.physics.vx = 0;
    this.physics.vz = 0;
    this.physics.vy = 0;
    this.physics.yawRate = 0;
    this.physics.wheelHeights = [gh, gh, gh, gh];
    this.snapCamera();
    this.sound.playBumpThud(0.32);
  }

  restoreGaragePreview() {
    if (!this.inGarage) return;
    const equipped = saveManager.getEquipped(this.personalSpec.id);
    this.garagePreviewLoadout = { ...equipped };
    this.vehicleModel?.applyCustomization?.(equipped, this.damageState?.total || 0);
  }

  previewGarageItem(category, itemId) {
    if (!this.inGarage) return;
    const equipped = saveManager.getEquipped(this.personalSpec.id);
    this.garagePreviewLoadout = { ...equipped, [category]: itemId };
    this.vehicleModel?.applyCustomization?.(this.garagePreviewLoadout, this.damageState?.total || 0);
    this.garageIdleTime = 0;
  }

  handleGarageAction(category, itemId) {
    if (!this.inGarage) return;
    const carId = this.personalSpec.id;
    const item = getGarageItem(category, itemId);
    if (!item) return;
    const key = makeItemKey(category, itemId);
    const alreadyOwned = item.price === 0 || saveManager.isUnlocked(carId, key);
    const equipped = saveManager.getEquipped(carId);

    if (equipped[category] === itemId) {
      this.hud.showGarageNotice?.('Already equipped on this car!', false);
      return;
    }

    if (alreadyOwned) {
      const nextEq = saveManager.equipItem(carId, category, itemId);
      this.garagePreviewLoadout = { ...nextEq };
      this.vehicleModel?.applyCustomization?.(nextEq, this.damageState?.total || 0);
      this.hud.renderGarageUI?.(nextEq, saveManager.getUnlocked(carId), this.missions.cash);
      this.hud.flashGarageConfirm?.(`✓ ${item.name} equipped!`);
      this.sound.playBumpThud(0.24);
      return;
    }

    if (this.missions.cash < item.price) {
      const need = item.price - this.missions.cash;
      this.hud.showGarageNotice?.(`Need ${formatINR(need)} more`, true);
      this.sound.playBumpThud(0.18);
      return;
    }

    this.missions.spendCash(item.price);
    saveManager.unlockItem(carId, key);
    const nextEq = saveManager.equipItem(carId, category, itemId);
    this.garagePreviewLoadout = { ...nextEq };
    this.vehicleModel?.applyCustomization?.(nextEq, this.damageState?.total || 0);
    this.hud.renderGarageUI?.(nextEq, saveManager.getUnlocked(carId), this.missions.cash);
    this.hud.flashGarageConfirm?.(`✓ Bought & Equipped ${item.name}!`);
    this.sound.playStuntChime();
  }

  resetAllProgress() {
    if (this.inGarage) {
      this.inGarage = false;
      this.hud.closeGarageUI?.();
    }
    this.clearWaterDamageState();
    this.missions?.cancelMission?.();
    saveManager.resetAll();
    this.missions.setCashDirect(5000);
    this.timeModeIdx = 0;
    this.isNight = false;
    this.world.setTimeMode('day');
    this.hud.setTimeLabel?.('day');
    this.damageState = { front: 0, rear: 0, left: 0, right: 0, total: 0 };
    if (this.activeTrafficVehicle) {
      this.traffic.parkVehicle(this.activeTrafficVehicle, this.physics);
      this.activeTrafficVehicle = null;
    }
    if (this.player.active) {
      this.player.enterCar();
      this.hud.setOnFootMode(false);
    }
    this.personalCarPos = null;
    const stockSpec = VEHICLES[0];
    this.personalSpec = stockSpec;
    this.physics.setVehicle(stockSpec, true);
    this.spawnVehicleMesh(stockSpec);
    this.hud.setActiveVehicle(stockSpec);
    this.snapCamera();
    this.hud.showBanner('PROGRESS RESET', 'All cars stock • Wallet set to ₹ 5,000', '', 2600);
    this.sound.playBumpThud(0.3);
  }

  restAtHome() {
    if (this.isResting) return;
    this.isResting = true;
    this.sound.init();
    this.sound.playRestChime();

    // Advance cycle by 6 hours: Day -> Sunset -> Night -> Morning (Day)
    const curMode = TIME_MODES[this.timeModeIdx];
    const nextIdx = curMode === 'night' ? 0 : curMode === 'sunset' ? 2 : curMode === 'day' ? 1 : 0;
    const nextLabel = nextIdx === 0 ? 'Morning' : nextIdx === 1 ? 'Golden Sunset' : 'Night';
    this.hud?.setRestOverlay(true, 'Resting at Home…', `+6 Hours → ${nextLabel} • Saving Progress`);

    setTimeout(() => {
      // Advance time by 6 hours
      this.timeModeIdx = nextIdx;
      const mode = TIME_MODES[this.timeModeIdx];
      this.isNight = mode === 'night';
      this.world.setTimeMode(mode);
      this.hud.setTimeLabel?.(mode);

      // Restore 100% health / remove dents, refill 100% Nitro, clear Wanted Stars!
      this.damageState = { front: 0, rear: 0, left: 0, right: 0, total: 0 };
      if (this.vehicleModel?.applyDamageVisuals) {
        this.vehicleModel.applyDamageVisuals(this.damageState);
      }
      this.physics.nitro = 100;
      this.clearWaterDamageState();

      // Save current car, time & ₹ Cash in localStorage
      this.saveSafeHouseProgress();
    }, 620);

    setTimeout(() => {
      this.hud?.setRestOverlay(false);
      this.hud?.showBanner(
        'WELL RESTED!',
        `+6h (${nextLabel}) • Full Health, NOS & Game Saved`,
        'is-escaped',
        2600
      );
      this.isResting = false;
    }, 1350);
  }

  savePersonalCarPos() {
    if (this.activeTrafficVehicle) return;
    this.personalCarPos = {
      x: this.physics.x,
      y: this.physics.y,
      z: this.physics.z,
      yaw: this.physics.yaw,
      pitch: this.physics.bodyPitch || 0,
      roll: this.physics.bodyRoll || 0,
    };
  }

  switchVehicle(id) {
    const spec = VEHICLES.find((v) => v.id === id);
    if (!spec) return;
    this.clearWaterDamageState();
    // Leave any currently driven hijacked truck/bus/auto parked cleanly right where stopped!
    if (this.activeTrafficVehicle) {
      this.traffic.parkVehicle(this.activeTrafficVehicle, this.physics);
      this.activeTrafficVehicle = null;
    }
    this.personalSpec = spec;
    this.personalCarPos = null;
    // If on foot, spawn the new vehicle neatly beside the player!
    if (this.player.active) {
      const fwdX = Math.sin(this.player.yaw);
      const fwdZ = Math.cos(this.player.yaw);
      this.physics.x = this.player.x + fwdX * 3.8;
      this.physics.z = this.player.z + fwdZ * 3.8;
      this.physics.yaw = this.player.yaw;
      this.physics.vx = 0;
      this.physics.vz = 0;
    }
    this.damageState = { front: 0, rear: 0, left: 0, right: 0, total: 0 };
    this.physics.setVehicle(spec, false);
    saveManager.setSelectedCarId(spec.id);
    this.spawnVehicleMesh(spec);
    this.hud.setActiveVehicle(spec);
    this.sound.playBumpThud(0.45);
  }

  updateNearbyEnterTarget() {
    if (!this.player.active) {
      this.nearbyEnterTarget = null;
      return;
    }
    const px = this.player.x;
    const pz = this.player.z;
    let best = null;

    // 1. Check parked personal car
    const pCar = this.personalCarPos || this.physics;
    const pCenterDist = Math.hypot(px - pCar.x, pz - pCar.z);
    const pEdgeDist = Math.max(0, pCenterDist - 1.35);
    if (pEdgeDist <= 4.6) {
      best = {
        kind: 'personal',
        vehicle: null,
        label: this.personalSpec.name,
        dist: pEdgeDist,
      };
    }

    // 2. Check ALL moving AI & parked traffic vehicles (Trucks, ST Buses, Autos, Taxis, Cars!)
    const nearTraffic = this.traffic?.findNearestVehicle(px, pz, 5.2);
    if (nearTraffic && (!best || nearTraffic.dist < best.dist - 0.1)) {
      best = {
        kind: 'traffic',
        vehicle: nearTraffic.vehicle,
        label: nearTraffic.vehicle.displayName,
        dist: nearTraffic.dist,
      };
    }

    this.nearbyEnterTarget = best;
    this.player.nearCar = !!best;
  }

  toggleExitCar() {
    if (this.inGarage) return;
    this.sound.init();
    if (!this.player.active) {
      // Stop gently & exit whichever vehicle the player is driving (car, truck, bus, or auto!)
      this.physics.vx *= 0.12;
      this.physics.vz *= 0.12;
      if (this.activeTrafficVehicle) {
        this.traffic.parkVehicle(this.activeTrafficVehicle, this.physics);
        this.activeTrafficVehicle = null;
      } else {
        this.savePersonalCarPos();
      }
      this.player.exitCar(this.physics);
      this.hud.setOnFootMode(true);
      this.updateNearbyEnterTarget();
      this.sound.playBumpThud(0.32);
      return;
    }

    // On foot: enter whichever enterable vehicle is closest!
    this.updateNearbyEnterTarget();
    const target = this.nearbyEnterTarget;

    if (target && target.kind === 'traffic' && target.vehicle) {
      const tv = target.vehicle;
      const wasMoving = tv.mode === 'ai';
      const hijack = this.traffic.hijackVehicle(tv);
      if (hijack) {
        this.activeTrafficVehicle = tv;
        this.physics.setVehicle(hijack.spec, false, hijack);
        this.player.enterCar();
        this.hud.setOnFootMode(false);
        this.hud.setActiveVehicle({ id: hijack.spec.id, name: hijack.displayName });
        this.sound.playBumpThud(hijack.spec.physics.engineType === 'heavy_diesel' ? 0.58 : 0.34);
        return;
      }
    }

    // Otherwise re-enter personal car right where it was parked
    if (this.personalCarPos) {
      this.physics.setVehicle(this.personalSpec, false, {
        ...this.personalCarPos,
        speed: 0,
      });
      this.personalCarPos = null;
    } else if (this.physics.spec.isTraffic) {
      this.physics.setVehicle(this.personalSpec, false);
    }
    this.activeTrafficVehicle = null;
    this.player.enterCar();
    this.hud.setOnFootMode(false);
    this.hud.setActiveVehicle(this.personalSpec);
    this.sound.playBumpThud(0.28);
  }

  enforceGhatGuardrails() {
    // Handled continuously via rotated OBB guardrail spans inside world.collisionWorld!
    if (this.world?.collisionWorld) return;
    const rails = this.world?.ghatGuardrails;
    if (!rails || rails.length === 0 || this.player.active) return;
    if (this.physics.x > -186 || this.physics.y < 1.2) return;
    const minDist = Math.max(1.25, (this.physics.d?.width || 2.0) * 0.52);
    const minSq = minDist * minDist;
    let nearest = null;
    let bestSq = minSq;
    for (let i = 0; i < rails.length; i++) {
      const r = rails[i];
      const dx = this.physics.x - r.x;
      const dz = this.physics.z - r.z;
      const dSq = dx * dx + dz * dz;
      if (dSq < bestSq) {
        bestSq = dSq;
        nearest = r;
      }
    }
    if (nearest) {
      const dx = this.physics.x - nearest.x;
      const dz = this.physics.z - nearest.z;
      const d = Math.sqrt(bestSq) || 0.01;
      const nx = dx / d;
      const nz = dz / d;
      const push = minDist - d;
      this.physics.x += nx * push * 1.1;
      this.physics.z += nz * push * 1.1;
      const vn = this.physics.vx * nx + this.physics.vz * nz;
      if (vn < 0) {
        this.physics.vx -= nx * vn * 1.35;
        this.physics.vz -= nz * vn * 1.35;
        if (Math.abs(vn) > 3.5 && this.obstacleBumpCooldown <= 0) {
          this.obstacleBumpCooldown = 0.24;
          this.sound.playBumpThud(Math.min(0.65, Math.abs(vn) * 0.06));
          this.cameraShake = Math.min(0.32, this.cameraShake + 0.14);
        }
      }
    }
  }

  getActiveCollisionWorld() {
    return this.activeMapId === 'jungle' ? this.jungleMap?.collisionWorld : this.world?.collisionWorld;
  }

  enforceBridgeGuardrails() {
    // Handled continuously via rotated OBB guardrail spans inside active collisionWorld!
    if (this.getActiveCollisionWorld()) return;
  }

  enforceWorldColliders(prevX = null, prevZ = null) {
    if (this.player.active) return;
    const cw = this.getActiveCollisionWorld();
    if (!cw) return;
    const p = this.physics;
    const sx = prevX !== null ? prevX : p.x;
    const sz = prevZ !== null ? prevZ : p.z;
    const vehW = p.d?.width || 2.0;
    const vehL = p.d?.length || 4.4;
    const vehH = p.d?.chassisHeight ? p.d.rideHeight + p.d.chassisHeight : 2.1;

    // Prevent tall buses/trucks from driving straight through low bridge undersides!
    const surf = cw.resolveDriveSurface(p.x, p.z, p.y, vehH);
    if (surf.blockedUnderpass) {
      p.x = sx;
      p.z = sz;
      p.vx *= -0.25;
      p.vz *= -0.25;
      if (this.obstacleBumpCooldown <= 0) {
        this.obstacleBumpCooldown = 0.3;
        this.sound.playBumpThud(0.42);
        this.cameraShake = Math.min(0.26, this.cameraShake + 0.1);
      }
      return;
    }

    const res = cw.resolveVehicleEntity(sx, sz, p.x, p.z, p.yaw, vehW, vehL, p.y, vehH, p.vx, p.vz);
    p.x = res.x;
    p.z = res.z;
    p.vx = res.vx;
    p.vz = res.vz;

    if (res.hit && res.maxImpact > 2.2 && this.obstacleBumpCooldown <= 0) {
      this.obstacleBumpCooldown = 0.24;
      const fwdX = Math.sin(p.yaw);
      const fwdZ = Math.cos(p.yaw);
      const hardestImpact = res.maxImpact;
      const strength = Math.min(1, hardestImpact / 18);
      if (hardestImpact > 6.5 && res.hitCategory !== 'guardrail' && res.hitCategory !== 'rail') {
        const relX = -res.nx;
        const relZ = -res.nz;
        const fDot = relX * fwdX + relZ * fwdZ;
        const rDot = relX * (-fwdZ) + relZ * fwdX;
        const side = Math.abs(fDot) >= Math.abs(rDot)
          ? (fDot >= 0 ? 'front' : 'rear')
          : (rDot >= 0 ? 'right' : 'left');
        this.applyCrashDamage({
          strength: strength * 0.72,
          side,
          hitX: res.hitX,
          hitY: p.y + 0.55,
          hitZ: res.hitZ,
        }, false);
      } else {
        this.sound.playBumpThud(Math.min(0.55, 0.16 + hardestImpact * 0.05));
        this.cameraShake = Math.min(0.28, this.cameraShake + 0.08 + hardestImpact * 0.02);
        this.particles.emitSparks(res.hitX, p.y + 0.45, res.hitZ, 5);
      }
    }
  }

  // Gently deflect vehicles sideways off the track if struck by a live WAP-7 Express / Metro coach!
  enforceTrainCollisions() {
    if (this.player.active || this.activeMapId === 'jungle') return;
    const rs = this.world?.railwaySystem;
    if (!rs) return;
    const p = this.physics;
    const vehR = Math.max(1.2, (p.d?.width || 2.0) * 0.55);

    const checkAnchors = (anchors, halfW, halfL, isMetro) => {
      if (!anchors || anchors.length === 0) return;
      for (let i = 0; i < anchors.length; i++) {
        const a = anchors[i];
        if (!a || !Number.isFinite(a.x) || !Number.isFinite(a.z)) continue;
        // Skip vertical mismatch (e.g. ground car under elevated Metro viaduct!)
        if (Math.abs(p.y - a.y) > (isMetro ? 2.6 : 3.2)) continue;
        const dx = p.x - a.x;
        const dz = p.z - a.z;
        const distSq = dx * dx + dz * dz;
        if (distSq > (halfL + 4) * (halfL + 4)) continue;

        const cosY = Math.cos(a.yaw || 0);
        const sinY = Math.sin(a.yaw || 0);
        const lx = dx * cosY - dz * sinY;
        const lz = dx * sinY + dz * cosY;
        if (Math.abs(lx) < halfW + vehR && Math.abs(lz) < halfL + vehR) {
          // Deflect sideways perpendicular to the track so vehicle NEVER gets trapped inside a coach!
          const sideSign = lx >= 0 ? 1 : -1;
          const pushDist = (halfW + vehR) - Math.abs(lx) + 0.35;
          const nx = sideSign * cosY;
          const nz = -sideSign * sinY;
          p.x += nx * pushDist;
          p.z += nz * pushDist;
          p.vx = nx * 9.5 + p.vx * 0.35;
          p.vz = nz * 9.5 + p.vz * 0.35;
          if (this.obstacleBumpCooldown <= 0) {
            this.obstacleBumpCooldown = 0.35;
            this.sound.playBumpThud(0.68);
            this.cameraShake = Math.min(0.4, this.cameraShake + 0.22);
            this.particles.emitSparks(p.x - nx * vehR, p.y + 0.6, p.z - nz * vehR, 8);
          }
          return;
        }
      }
    };

    checkAnchors(rs.trainState?.carAnchors, 1.7, 7.6, false);
    checkAnchors(rs.metroState?.carAnchors, 1.5, 6.2, true);
  }

  cycleCamera() {
    this.cameraModeIdx = (this.cameraModeIdx + 1) % CAMERA_MODES.length;
    const mode = CAMERA_MODES[this.cameraModeIdx];
    this.hud.setCameraLabel(mode);
    if (mode === 'Orbit') {
      const baseYaw = this.player.active ? this.player.yaw : this.physics.yaw;
      this.input.orbitYaw = baseYaw + Math.PI;
      this.input.orbitPitch = 0.24;
    }
  }

  toggleDayNight() {
    this.timeModeIdx = (this.timeModeIdx + 1) % TIME_MODES.length;
    const mode = TIME_MODES[this.timeModeIdx];
    this.isNight = mode === 'night';
    this.world.setTimeMode(mode);
    this.hud.setTimeLabel?.(mode);
  }

  toggleHeadlights() {
    if (this.headlightMode === 'auto') this.headlightMode = 'on';
    else if (this.headlightMode === 'on') this.headlightMode = 'off';
    else this.headlightMode = 'auto';
    const label = this.headlightMode === 'on' ? 'On' : this.headlightMode === 'off' ? 'Off' : 'Auto';
    const isOn = this.headlightMode === 'on' || (this.headlightMode === 'auto' && this.world.nightFactor >= 0.3);
    this.hud.setLightsState?.(isOn, label);
  }

  toggleWeather() {
    this.isRain = !this.isRain;
    this.world.setRainMode(this.isRain);
    this.hud.setWeatherState?.(this.isRain);
  }

  toggleQuality() {
    const order = ['auto', 'low', 'balanced', 'high'];
    const nextIdx = (order.indexOf(this.gfxMode) + 1) % order.length;
    this.gfxMode = order[nextIdx];
    this.adaptiveDprOffset = 0;
    this._perfLowStreak = 0;
    this._perfHighStreak = 0;
    saveGfxMode(this.gfxMode);
    this.quality = resolveEffectivePresetId(this.gfxMode);
    this.applyPresetToSystems();
    this.hud.setQualityLabel(this.gfxMode, this.quality);
    this._logPerfSnapshot('PRESET');
  }

  toggleFpsCap() {
    this.fpsCap = this.fpsCap === 60 ? 30 : 60;
    saveFpsCap(this.fpsCap);
    this.hud.setFpsCapLabel(this.fpsCap);
    this.hud?.showBanner(this.fpsCap === 30 ? 'FPS CAP: 30' : 'FPS CAP: 60', this.fpsCap === 30 ? 'Cool battery mode active' : 'Smooth 60 FPS target', '', 1700);
  }

  toggleShowFps() {
    this.showFps = !this.showFps;
    saveShowFps(this.showFps);
    this.hud.setShowFpsState(this.showFps);
    if (this.showFps) this._logPerfSnapshot('BENCHMARK');
  }

  toggleMute() {
    this.sound.init();
    this.sound.setMuted(!this.sound.muted);
    this.hud.setMutedState(this.sound.muted);
  }

  _buildVyaraToJungleGate() {
    const pos = this.cityBorderGatePos;
    const gy = sampleHeight(pos.x, pos.z, false);
    const g = new THREE.Group();
    g.position.set(pos.x, gy, pos.z);
    g.rotation.y = pos.yaw;

    const wood = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.88 });
    [-5.8, 5.8].forEach((px) => {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.85, 6.2, 0.85), wood);
      pillar.position.set(px, 3.1, 0);
      pillar.castShadow = true;
      g.add(pillar);
    });
    const c = document.createElement('canvas');
    c.width = 512; c.height = 148;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#14532d'; ctx.fillRect(0, 0, 512, 148);
    ctx.strokeStyle = '#facc15'; ctx.lineWidth = 10; ctx.strokeRect(8, 8, 496, 132);
    ctx.fillStyle = '#fde047'; ctx.font = '900 34px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('TO JUNGLE HILLS →', 256, 54);
    ctx.fillStyle = '#fefce8'; ctx.font = '700 22px system-ui, sans-serif';
    ctx.fillText('DRIVE THROUGH TO ENTER SANCTUARY', 256, 102);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const board = new THREE.Mesh(new THREE.BoxGeometry(12.8, 1.85, 0.55), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.42 }));
    board.position.set(0, 5.6, 0);
    g.add(board);

    // Subtle glowing green highway portal strip on road surface
    const pad = new THREE.Mesh(
      new THREE.PlaneGeometry(10.5, 4.2).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0x22c55e, transparent: true, opacity: 0.34, depthWrite: false })
    );
    pad.position.set(0, 0.08, 0);
    g.add(pad);

    this.cityMapRoot.add(g);
  }

  _logNpcRoster(activeMap) {
    if (activeMap === 'jungle') {
      const r = this.jungleMap?.getRosterCounts?.() || { total: 0, jungle_roles: 0 };
      if (!r.total) return false;
      console.info(
        `[NPC ROSTER] map: jungle, total: ${r.total}, restaurant: 0, home: 0, work_gidc_market: 0, beach_sea: 0, walking_chatting: 0, transit: 0, jungle_roles: ${r.jungle_roles}`
      );
      return true;
    }
    const soc = this.world?.socialNpcs?.getRosterCounts?.() || { total: 0, restaurant: 0, home: 0, work_gidc_market: 0, beach_sea: 0, walking_chatting: 0 };
    const crowd = this.world?.npcCrowd?.totalCount || 0;
    const garden = (this.world?.flowerGarden?.getCount?.() || 0) + (this.world?.airport?.npcs?.length || 0) + (this.world?.worldWorkers?.getCount?.() || 0) + (this.world?.sports?.getCount?.() || 0) || 0;
    const transit = this.livingHumans?.getTransitCounts?.() || 0;
    const total = soc.total + crowd + transit + garden;
    if (!total) return false;
    console.info(
      `[NPC ROSTER] map: city, total: ${total}, restaurant: ${soc.restaurant}, home: ${soc.home}, work_gidc_market: ${soc.work_gidc_market}, beach_sea: ${soc.beach_sea}, walking_chatting: ${soc.walking_chatting}, transit: ${transit}, jungle_roles: 0`
    );
    return true;
  }

  _logMapReady(activeMap, spawnRoadY) {
    const activeAICars = activeMap === 'jungle'
      ? (this.jungleMap?.rangerJeeps?.length || 0)
      : (this.traffic?.vehicles?.filter((v) => v.activeByDensity !== false && v.mode === 'ai').length || 0);
    const cw = this.getActiveCollisionWorld();
    const activeColliders = cw ? ((cw.obbs?.length || 0) + (cw.cylinders?.length || 0)) : 0;
    const activeAnimals = activeMap === 'jungle' ? (this.jungleMap?.animals?.length || 0) : 0;
    logHumanModelReady(true);
    const loggedRoster = this._logNpcRoster(activeMap);
    this._pendingRosterLogMap = activeMap;
    this._pendingRosterLogDone = loggedRoster;
    console.info(
      `[MAP READY] activeMap: ${activeMap}, humanModelType: ${getHumanModelCacheStatus()}, activeAICars: ${activeAICars}, activeColliders: ${activeColliders}, activeAnimals: ${activeAnimals}, spawnRoadY: ${Number(spawnRoadY).toFixed(2)}, speedReset: true`
    );
  }

  switchMap(targetId, fromBorderGate = false) {
    const next = targetId === 'jungle' ? 'jungle' : 'vyara';
    if (next === this.activeMapId || this._switchingMap) return;
    this._switchingMap = true;
    this.sound.init();
    this.input?.clearAll?.();
    this.clearWaterDamageState?.();
    if (this.inGarage) this.closeGarage?.();

    const loadingTitle = next === 'jungle' ? 'Loading Jungle Hills…' : 'Loading Vyara City…';
    const loadingSub = next === 'jungle'
      ? 'Dang / Songadh Forested Ghats • Waterfall • Wildlife'
      : 'NH-53 • GIDC • Railway • Metro • Peaceful Gam';
    this.hud?.setRestOverlay?.(true, loadingTitle, loadingSub);

    setTimeout(() => {
      try {
        // Clear any stuck keys/touch buttons again right on arrival
        this.input?.clearAll?.();
        if (this.player.active) {
          this.player.enterCar();
          this.hud.setOnFootMode(false);
        }

        if (next === 'jungle') {
          // If driving a hijacked Vyara AI vehicle, park it cleanly back in Vyara City before leaving!
          if (this.activeTrafficVehicle) {
            this.traffic?.parkVehicle(this.activeTrafficVehicle, this.physics);
            this.activeTrafficVehicle = null;
            this.physics = new VehiclePhysics(this.personalSpec);
            this.spawnVehicleMesh(this.personalSpec);
          }
          this.setWaypoint?.(null);

          // Turn off Vyara City debug wireframes if active
          if (this.world?.collisionWorld?.debugEnabled) {
            this.world.collisionWorld.setDebugEnabled(false, this.cityMapRoot);
            this.npcPhysics?.updateDebugWireframes(false);
            this.traffic?.updateDebugWireframes(false, this.cityMapRoot);
          }

          // Strictly hide 100% of Vyara City (including any late async GLB humans, cars, bikes, trains & ghosts!)
          this.cityMapRoot.visible = false;

          // Build completely separate Jungle Hill Sanctuary map root + activate terrain override!
          if (this.jungleMap) {
            this.jungleMap.dispose();
            this.jungleMap = null;
          }
          this.jungleMap = new JungleHillMap(this.scene, {
            quality: this.quality,
            sound: this.sound,
            onCoinCollected: (amt) => {
              this.missions?.addCash?.(amt);
              this.sound?.playCheckpointChime?.(1);
              this.hud?.showBanner(`+₹ ${amt} WILDLIFE COIN!`, 'Keep climbing toward Summit 920m', 'is-mission-pass', 2000);
            },
            onSummitReached: (amt) => {
              this.missions?.addCash?.(amt);
              this.sound?.playMissionPassed?.();
              this.hud?.showBanner('SUMMIT REACHED! +₹ 500', '920m Sunset Viewpoint Conquered!', 'is-mission-pass', 3800);
            },
            onWildlifeToast: (title, sub) => {
              this.hud?.showBanner(title, sub, '', 2200);
            },
          });
          setActiveTerrainOverride(this.jungleMap.getTerrainDelegate());
          this.activeMapId = 'jungle';
          this.mapPortalCooldown = 4.5;

          // Misty green Dang forest fog
          if (this.scene.fog) {
            this.scene.fog.color.setHex(0x9ab89c);
            this.scene.fog.density = 0.0024;
          }

          // Re-apply saved vehicle customizations & place cleanly onto flat paved base entry lane facing forward!
          this.vehicleModel?.applyCustomization?.(saveManager.getEquipped(this.personalSpec.id), this.damageState.total || 0);
          const base = this.jungleMap.teleports.base;
          const spawnY = this.jungleMap.sampleHeight(base.x, base.z);
          this.physics.resetMotionState(base.x, base.z, base.yaw, spawnY);
          this.snapCamera();
          this.hud?.setActiveMap?.('jungle', this.jungleMap.getMapDataForHud());
          this.hud?.showBanner('JUNGLE HILL SANCTUARY', 'Drive up through dense forest & wildlife!', 'is-escaped', 2600);
          this._logMapReady('jungle', spawnY);
        } else {
          // Completely dispose Jungle Hill Sanctuary root/geometries/textures/animals to prevent RAM leaks!
          setActiveTerrainOverride(null);
          if (this.jungleMap) {
            this.jungleMap.dispose();
            this.jungleMap = null;
          }
          // Restore 100% of Vyara City root cleanly
          this.cityMapRoot.visible = true;
          this.activeMapId = 'vyara';
          this.mapPortalCooldown = 4.5;

          if (this.scene.fog && this._vyaraFogColor) {
            this.scene.fog.color.copy(this._vyaraFogColor);
            this.scene.fog.density = this._vyaraFogDensity;
          }
          this.hud?.setActiveMap?.('vyara', null);

          // Place cleanly onto flat NH-53 lane facing forward (near west gate if exiting border portal, else default spawn!)
          const spawnX = fromBorderGate ? -176 : WORLD_CONFIG.landmarks.spawn.x;
          const spawnZ = fromBorderGate ? 46 : WORLD_CONFIG.landmarks.spawn.z;
          const spawnYaw = fromBorderGate ? Math.PI * 0.5 : WORLD_CONFIG.landmarks.spawn.yaw;
          const spawnY = sampleHeight(spawnX, spawnZ, false);
          this.physics.resetMotionState(spawnX, spawnZ, spawnYaw, spawnY);
          this.snapCamera();
          this.hud?.showBanner('VYARA CITY', 'Returned to NH-53 & Vyara Open World', 'is-escaped', 2200);
          this._logMapReady('city', spawnY);
        }
        const lbl = document.getElementById('btn-debug-colliders-text');
        if (lbl) lbl.textContent = 'Debug Colliders: OFF';
      } catch (err) {
        console.error('[switchMap] error:', err);
      } finally {
        this._switchingMap = false;
        setTimeout(() => this.hud?.setRestOverlay?.(false), 260);
      }
    }, 45);
  }

  teleportInJungle(key = 'base') {
    if (!this.jungleMap || this.activeMapId !== 'jungle') return;
    const spot = this.jungleMap.teleports[key] || this.jungleMap.teleports.base;
    if (!spot) return;
    this.input?.clearAll?.();
    if (this.player.active) {
      this.player.enterCar();
      this.hud.setOnFootMode(false);
    }
    const gh = this.jungleMap.sampleHeight(spot.x, spot.z);
    this.physics.resetMotionState(spot.x, spot.z, spot.yaw || 0, gh);
    this.snapCamera();
    this.hud?.showBanner(spot.name.toUpperCase(), 'Jungle Hill Sanctuary', '', 1600);
  }

  resetCar() {
    this.clearWaterDamageState();
    if (this.player.active) {
      this.player.enterCar();
      this.hud.setOnFootMode(false);
    }
    if (this.activeMapId === 'jungle' && this.jungleMap) {
      this.input?.clearAll?.();
      const nr = this.jungleMap.nearestRoadSample(this.physics.x, this.physics.z);
      if (nr?.sample) {
        const s = nr.sample;
        this.physics.resetMotionState(s.x, s.z, Math.atan2(s.tx, s.tz), s.y);
        this.snapCamera();
      } else {
        this.teleportInJungle('base');
      }
      return;
    }
    this.physics.resetToRoad();
    this.snapCamera();
  }

  setWaypoint(dest) {
    this.activeWaypoint = dest;
    this.world.setWaypoint(dest);
    this.hud.setWaypoint(dest);
    if (dest) this.sound.playBumpThud(0.25);
  }

  teleportTo(dest) {
    if (!dest) return;
    this.clearWaterDamageState();
    // Safe drivable arrival points facing straight into each landmark!
    const safeSpots = {
      customGarage: { x: 162, z: -90, yaw: -Math.PI * 0.5 }, // Facing straight into open Vyara Custom Garage bay!
      gidc: { x: 218, z: -30, yaw: Math.PI * 0.25 },         // Facing GIDC Main Gate, Bus Stop & Metro Station!
      metroBridge: { x: 52, z: 184, yaw: -Math.PI * 0.65 },  // Scenic view of River Cable-Stayed Metro Pul!
      beach: { x: -10, z: -295, yaw: Math.PI - 0.58 },     // Diagonal coastal vista showing shacks, palms, sand & waves!
      gamHome: { x: 235, z: 206, yaw: 0.45 },             // Safe House courtyard facing cozy Kacha Ghar & door!
      city: { x: -24, z: 118, yaw: Math.PI * 0.5 },       // Sai Mall & Tower Rd facing all 8 Vyara shops
      station: { x: 88, z: 26, yaw: Math.PI * 0.5 },      // Facing Vyara Railway Station & express train!
      busStand: { x: 26, z: 118, yaw: Math.PI * 0.5 },    // Facing GSRTC Vyara Old Bus Stand!
      statue: { x: -108, z: 86, yaw: Math.PI },           // Facing Tadkuva Statue Circle roundabout!
      fort: { x: -104, z: -54, yaw: -Math.PI * 0.75 },    // Facing Vyara Fort (Kanpura) gateway & towers!
      repair: { x: 2, z: 114, yaw: Math.PI },             // Facing City Auto Garage Repair Bay!
      repairHw: { x: 64, z: -217, yaw: Math.PI },         // Facing NH-53 Highway Auto Service Bay!
      market: { x: 84, z: -92, yaw: Math.PI * 0.5 },      // Surti & DNC Market entry aisle
      village: { x: -64, z: -8, yaw: -Math.PI * 0.5 },    // Kanpura Gaam gate facing Mandir & well
      bridge: { x: -16, z: 205.5, yaw: Math.PI * 0.5 },   // NH-53 approaching River Bridge (Pull)
      riverGhat: { x: -34, z: 230, yaw: 0 },              // Facing Vyara River Front & boats!
      talav: { x: -24, z: -15, yaw: Math.PI * 0.5 },      // Facing Vyara Lake ghat stairs & lotuses
      toll: { x: 176.2, z: 42, yaw: Math.PI },
      dhabaE: { x: 192, z: 76, yaw: Math.PI * 0.5 },
      dhabaW: { x: -192, z: -38, yaw: -Math.PI * 0.5 },
      petrol: { x: 40, z: -222, yaw: Math.PI },
      ghat: { x: -302, z: -156, yaw: Math.PI * 0.5 },     // Saputara Valley Viewpoint overlooking Vyara!
      garden: { x: 288, z: 74, yaw: Math.PI * 0.5 },      // Facing straight East down Flower Blvd into Ful Baug archway!
      gam: { x: 234, z: 206, yaw: 0.45 },                 // Peaceful Gam Safe House courtyard
      river: { x: -34, z: 248, yaw: 0 },                  // Vyara River Front Ghat
      ring: { x: 185, z: 342, yaw: Math.PI * 0.5 },       // Grand Outer Ring South Straight facing East!
      airport: { x: -124, z: 434, yaw: 1.08 },            // Scenic Runway 09, Terminal, ATC Tower & Live Takeoff vista!
      ships: { x: 0, z: -308, yaw: Math.PI },             // Sandy Beach shoreline gazing straight North at big live ships!
      cricket: { x: 248, z: 280, yaw: Math.PI * 0.5 },    // Facing Vyara Grand Cricket Club live match!
      tennis: { x: 408, z: 74, yaw: Math.PI * 0.5 },      // Facing Garden Annex Tennis Court live rally!
    };
    const spot = safeSpots[dest.id] || { x: dest.x, z: dest.z, yaw: dest.yaw ?? 0 };
    if (this.player.active) {
      this.player.enterCar();
      this.hud.setOnFootMode(false);
    }
    this.physics.x = spot.x;
    this.physics.z = spot.z;
    this.physics.yaw = spot.yaw;
    this.physics.vx = 0;
    this.physics.vz = 0;
    this.physics.vy = 0;
    this.physics.yawRate = 0;
    const gh = sampleHeight(spot.x, spot.z);
    this.physics.y = gh + this.physics.d.rideHeight + (this.physics.p.meshGroundAnchored ? 0.06 : 0.35);
    this.physics.wheelHeights = [gh, gh, gh, gh];
    this.setWaypoint(null);
    this.snapCamera();
  }

  watchElectricTrain() {
    this.clearWaterDamageState();
    if (this.inGarage) this.closeGarage();
    const tState = this.world?.railwaySystem?.getMapState?.()?.train;
    let spot = { x: 96.5, z: 26, yaw: Math.PI * 0.5 }; // Fallback: Station Avenue facing Vyara Junction!
    let msgSub = 'Vyara Junction Platform 1 • 25 kV AC Live Loop';
    if (tState && Number.isFinite(tState.x) && Number.isFinite(tState.z)) {
      // Position safely 13.5m beside the track perpendicular to the live electric locomotive!
      const rx = -Math.cos(tState.yaw);
      const rz = Math.sin(tState.yaw);
      let sx = tState.x + rx * 14.5;
      let sz = tState.z + rz * 14.5;
      // Keep out of river/deep bounds gracefully
      if (Math.hypot(sx - 54, sz - 168) < 20) {
        sx = tState.x + Math.sin(tState.yaw) * 20;
        sz = tState.z + Math.cos(tState.yaw) * 20;
      }
      const faceYaw = Math.atan2(tState.x - sx, tState.z - sz);
      spot = { x: sx, z: sz, yaw: faceYaw };
      const kmh = Math.round((tState.speed || 0) * 3.6);
      msgSub = tState.halted ? `Halted at ${tState.haltedName || 'Station'} • Doors Open` : `WAP-7 Express • Live (${kmh} km/h)`;
    }
    if (this.player.active) {
      this.player.enterCar();
      this.hud.setOnFootMode(false);
    }
    this.physics.x = spot.x;
    this.physics.z = spot.z;
    this.physics.yaw = spot.yaw;
    this.physics.vx = 0;
    this.physics.vz = 0;
    this.physics.vy = 0;
    this.physics.yawRate = 0;
    const gh = sampleHeight(spot.x, spot.z);
    this.physics.y = gh + this.physics.d.rideHeight + (this.physics.p.meshGroundAnchored ? 0.06 : 0.35);
    this.physics.wheelHeights = [gh, gh, gh, gh];
    this.cameraModeIdx = 0;
    this.hud.setCameraLabel(CAMERA_MODES[this.cameraModeIdx]);
    this.snapCamera();
    this.hud.showBanner('LIVE ELECTRIC TRAIN', msgSub, 'is-escaped', 2800);
  }

  handleShortcut(id) {
    this.clearWaterDamageState();
    if (this.inGarage) this.closeGarage();
    const spots = {
      garden: { x: 304, z: 74, title: 'VYARA FLOWER GARDEN', sub: 'Ful Baug • Fountain, Swings & Gazebos' },
      beach: { x: 0, z: -274, title: 'SEA BEACH COAST', sub: 'Golden Sand • Palms & Waves' },
      gam: { x: 234, z: 206, title: 'PEACEFUL GAM (HOME)', sub: 'Village Safe House • Rest & Save' },
      market: { x: 102, z: -84, title: 'VYARA MARKET', sub: 'Surti & DNC Bazar • Busy Shops' },
      toll: { x: 176.2, z: -8, title: 'NH-53 TOLL PLAZA', sub: 'Highway Gates & Traffic' },
      ghat: { x: -298, z: -158, title: 'HILLTOP VIEWPOINT', sub: 'Saputara Ghat Valley Panorama' },
      river: { x: -34, z: 248, title: 'VYARA RIVER FRONT', sub: 'Swami Vivekanand Ghat & Bridge' },
      ring: { x: 185, z: 342, title: 'GRAND OUTER RING', sub: 'Scenic Expanded Valley Highway' },
      airport: { x: -124, z: 434, title: 'VYARA AIRPORT', sub: 'Runway 09/27 • Live Flights Taking Off!' },
      ships: { x: 0, z: -308, title: 'ARABIAN SEA SHIPS', sub: 'Cargo Ship, Cruise Ferry & Trawlers!' },
      cricket: { x: 248, z: 280, title: 'VYARA CRICKET GROUND', sub: 'Live Match • Batsman, Bowler & Fielders!' },
      tennis: { x: 408, z: 74, title: 'GARDEN TENNIS COURT', sub: 'Live Rally • Players, Rackets & Ball!' },
    };
    const sp = spots[id];
    if (!sp) return;
    this.teleportTo({ id, x: sp.x, z: sp.z });
    this.hud.showBanner(sp.title, sp.sub, 'is-escaped', 2400);
  }

  goToGidc() {
    this.clearWaterDamageState();
    if (this.inGarage) this.closeGarage();
    this.teleportTo({ id: 'gidc', x: 238, z: -48 });
    this.hud.showBanner('VYARA GIDC INDUSTRIAL', 'Units 1–5 • Bus Stop & Metro Gate', 'is-escaped', 2800);
  }

  watchMetroBridge() {
    this.clearWaterDamageState();
    if (this.inGarage) this.closeGarage();
    this.teleportTo({ id: 'metroBridge', x: 24, z: 176 });
    this.hud.showBanner('RIVER CABLE-STAYED PUL', 'Elevated Metro Bridge Viewpoint', 'is-escaped', 2800);
  }

  toggleWorkerLabels() {
    if (!this.livingHumans) return;
    const next = this.livingHumans.setWorkerLabelsEnabled(!this.livingHumans.labelsEnabled);
    const lbl = document.getElementById('btn-worker-labels-text');
    if (lbl) lbl.textContent = `Worker Labels: ${next ? 'ON' : 'OFF'}`;
    this.hud.showBanner(next ? 'WORKER LABELS: ON' : 'WORKER LABELS: OFF', next ? 'Showing up to 4 nearest NPCs (22m)' : 'Worker pills hidden', next ? 'is-escaped' : '', 1800);
  }

  toggleDebugColliders() {
    const cw = this.getActiveCollisionWorld();
    if (!cw) return;
    const next = cw.setDebugEnabled(!cw.debugEnabled, this.scene);
    if (this.activeMapId === 'vyara') {
      this.npcPhysics?.updateDebugWireframes(next);
      this.traffic?.updateDebugWireframes(next, this.scene);
    }
    const lbl = document.getElementById('btn-debug-colliders-text');
    if (lbl) lbl.textContent = `Debug Colliders: ${next ? 'ON' : 'OFF'}`;
    const legend = this.activeMapId === 'jungle'
      ? 'Green: Trees • Yellow: Barriers • Orange: Rocks • Red: Walls • Magenta: Animals'
      : 'Red: Walls • Yellow: Rail • Orange: Rocks • Magenta: Humans • Aqua: Traffic';
    this.hud.showBanner(
      next ? 'DEBUG COLLIDERS: ON' : 'DEBUG COLLIDERS: OFF',
      next ? legend : 'Wireframe outlines hidden',
      next ? 'is-escaped' : '',
      2400
    );
  }

  cycleTrafficDensity() {
    if (!this.traffic) return;
    const order = ['low', 'medium', 'high'];
    const cur = this.traffic.getDensity();
    const next = order[(order.indexOf(cur) + 1) % order.length];
    this.traffic.setDensity(next);
    const label = next.charAt(0).toUpperCase() + next.slice(1);
    const el = document.getElementById('btn-traffic-density-text');
    if (el) el.textContent = `Traffic: ${label}`;
    const stats = this.traffic.getTrafficStats(this.livingHumans?.commuterBikes?.length || 0);
    const total = stats.cruisingBikes + stats.autos + stats.carsSUVs + stats.temposTrucks + stats.buses + stats.tractors;
    this.hud.showBanner(`TRAFFIC: ${label.toUpperCase()}`, `${total} active mixed vehicles & bikes`, 'is-escaped', 1800);
  }

  snapCamera() {
    const fwdX = Math.sin(this.physics.yaw);
    const fwdZ = Math.cos(this.physics.yaw);
    this.camPos.set(
      this.physics.x - fwdX * 8.4,
      this.physics.y + 3.1,
      this.physics.z - fwdZ * 8.4
    );
    this.camLook.set(
      this.physics.x + fwdX * 6,
      this.physics.y + 1.1,
      this.physics.z + fwdZ * 6
    );
  }

  syncVehicleVisuals(dt = 0.016) {
    const p = this.physics;
    const m = this.vehicleModel;
    if (!m) return;

    // When driving a hijacked AI Truck/Bus/Auto (or walking away from it), keep the personal car parked!
    if (this.activeTrafficVehicle || (this.player?.active && this.personalCarPos)) {
      if (this.personalCarPos) {
        const pp = this.personalCarPos;
        m.root.position.set(pp.x, 0, pp.z);
        m.root.rotation.set(0, pp.yaw, 0);
        m.body.position.set(0, pp.y + (m.currentStanceY || 0), 0);
        m.body.rotation.order = 'ZYX';
        m.body.rotation.set(pp.pitch || 0, 0, pp.roll || 0);
        m.updateUnderglow?.(performance.now() * 0.001, pp.y - (p.d?.rideHeight || 0.4));
      }
      return;
    }

    // Smoothly lerp body stance height offset (wheels stay firmly grounded on road/hills/sand!)
    const targetStance = m.targetStanceY || 0;
    m.currentStanceY = (m.currentStanceY || 0) + (targetStance - (m.currentStanceY || 0)) * (1 - Math.exp(-dt * 8.5));

    // Position root at vehicle world XZ & average ground elevation
    const groundAvg = (p.wheelHeights[0] + p.wheelHeights[1] + p.wheelHeights[2] + p.wheelHeights[3]) * 0.25;
    m.root.position.set(p.x, 0, p.z);
    m.root.rotation.set(0, p.yaw, 0);

    // Body moves independently with suspension height, stance offset, pitch (dive/squat), and roll!
    // YXZ order applies longitudinal roll cleanly before lateral pitch — prevents uphill side from burying!
    if (p.spec?.isTwoWheeler) {
      const fY = (p.wheelHeights[0] + p.wheelHeights[1]) * 0.5;
      const rY = (p.wheelHeights[2] + p.wheelHeights[3]) * 0.5;
      const twoPtPitch = -Math.atan2(fY - rY, p.d.wheelBase || 1.38);
      const spdNorm = Math.min(1, Math.abs(p.speed) / 14);
      const targetLean = Math.max(-0.44, Math.min(0.44, -p.steer * spdNorm * 0.44));
      m.currentLean = (m.currentLean || 0) + (targetLean - (m.currentLean || 0)) * (1 - Math.exp(-dt * 10));
      m.body.position.set(0, p.y - p.d.rideHeight + (m.currentStanceY || 0), 0);
      m.body.rotation.order = 'YXZ';
      m.body.rotation.set(twoPtPitch * 0.85, 0, m.currentLean);
      if (m.bikeForkPivot) m.bikeForkPivot.rotation.y = p.steer * 0.72;
      if (m.bikeSpinWheels) {
        for (let i = 0; i < m.bikeSpinWheels.length; i++) {
          m.bikeSpinWheels[i].mesh.rotation.x = p.wheelSpin;
        }
      }
      if (m.riderMesh) m.riderMesh.visible = !this.player?.active;
    } else {
      m.body.position.set(0, p.y + m.currentStanceY, 0);
      m.body.rotation.order = 'YXZ';
      m.body.rotation.set(p.bodyPitch, 0, p.bodyRoll);
    }

    // Underglow additive radial neon hugs terrain smoothly directly beneath chassis
    m.updateUnderglow?.(performance.now() * 0.001, groundAvg);

    // Contact shadow hugs terrain directly beneath car
    m.contactShadow.position.y = groundAvg + 0.08;
    const heightGap = Math.max(0, p.y - groundAvg - p.d.rideHeight);
    m.contactShadow.scale.setScalar(1 + heightGap * 0.14);
    m.contactShadow.material.opacity = Math.max(0.2, 0.85 - heightGap * 0.3);

    if (!p.spec?.isTwoWheeler) {
      // Each wheel rides precisely on the ground sample beneath it!
      const r = p.d.wheelRadius;
      m.wheels.forEach((w, i) => {
        const wr = w.glbRadius || r;
        const targetWheelY = Math.max(p.wheelHeights[i] + wr, p.y - p.d.rideHeight - 0.16 + wr * 0.25);
        const maxWheelY = p.y + wr * 0.72;
        const wy = Math.min(targetWheelY, maxWheelY);

        const activePivot = w.glbPivot || w.pivot;
        const activeSpin = w.glbSpin || w.spin;
        activePivot.position.y = wy;
        activePivot.rotation.y = w.isFront ? p.steer : 0;
        activeSpin.rotation.x = p.wheelSpin;

        // Visible coil-over strut stretches between hub and chassis wheel well!
        const strutTop = p.y + 0.32;
        const strutLen = Math.max(0.28, strutTop - wy);
        w.strutGroup.position.y = wy;
        w.strutGroup.scale.y = strutLen / (p.d.rideHeight + 0.34);

        // Articulated lower control arm angles dynamically with wheel travel!
        const anchor = m.armAnchors[i];
        if (anchor) {
          const innerY = p.y + 0.08;
          const midY = (innerY + wy) * 0.5;
          const dy = wy - innerY;
          const dx = Math.sign(w.x) * 0.46;
          anchor.arm.position.set(w.x * 0.62, midY, w.z);
          anchor.arm.rotation.z = Math.atan2(dy, dx);
        }
      });
    }

    // Dynamic brake light flare & working headlights (Auto at Sunset/Night/Rain, or manual On/Off via L key / HUD button!)
    const night = this.world.nightFactor;
    const rain = this.world.rainFactor || 0;
    const autoPower = Math.max(
      THREE.MathUtils.clamp((night - 0.25) / 0.35, 0, 1),
      rain * 0.65
    );
    const headPower = this.headlightMode === 'on' ? 1.0 : this.headlightMode === 'off' ? 0.0 : autoPower;
    if (this.headlightMode === 'auto') {
      this.hud?.setLightsState?.(headPower > 0.25, 'Auto');
    }

    const brakeIntensity = p.isBraking ? 3.2 : (0.38 + headPower * 0.95);
    const headIntensity = 0.25 + headPower * 2.85;
    m.brakeLightMat.emissiveIntensity = brakeIntensity;
    m.headlightMat.emissiveIntensity = headIntensity;
    if (m.glbBrakeLightMats?.length) {
      for (let i = 0; i < m.glbBrakeLightMats.length; i++) {
        m.glbBrakeLightMats[i].emissiveIntensity = brakeIntensity;
      }
    }
    if (m.glbHeadlightMats?.length) {
      for (let i = 0; i < m.glbHeadlightMats.length; i++) {
        m.glbHeadlightMats[i].emissiveIntensity = headIntensity;
      }
    }
    if (m.glbSteeringWheel) {
      m.glbSteeringWheel.rotation.z = p.steer * 1.45;
    }
    m.beamMat.opacity = headPower * (this.quality === 'high' ? 0.19 : 0.12);
    m.headSpot.intensity = headPower * (this.quality === 'high' ? 110 : 48);
  }

  updateCamera(dt) {
    // Dedicated 360° showroom orbit camera while inside Vyara Custom Garage!
    if (this.inGarage) {
      const p = this.physics;
      if (this.input.dragging || Math.abs(this.input.orbitYaw - this.garageLastDragYaw) > 0.002) {
        this.garageIdleTime = 0;
        this.garageLastDragYaw = this.input.orbitYaw;
      } else {
        this.garageIdleTime += dt;
        if (this.garageIdleTime > 1.6) {
          this.input.orbitYaw += dt * 0.28;
          this.garageLastDragYaw = this.input.orbitYaw;
        }
      }
      const oy = this.input.orbitYaw;
      const op = Math.max(0.08, Math.min(0.68, this.input.orbitPitch));
      const d = Math.max(5.2, Math.min(9.0, this.garageOrbitDist));
      const isPortrait = window.innerHeight > window.innerWidth;
      const lookX = p.x;
      const lookY = p.y + (this.personalSpec.id === 'thar' ? 0.55 : 0.35) + (isPortrait ? -0.55 : 0.12);
      const lookZ = p.z;
      const desiredPos = new THREE.Vector3(
        lookX + Math.sin(oy) * Math.cos(op) * d,
        Math.max(p.y + 0.45, Math.min(p.y + 3.8, lookY + Math.sin(op) * d)),
        lookZ + Math.cos(oy) * Math.cos(op) * d
      );
      const sideShift = isPortrait ? 0 : 1.05;
      const camRightX = Math.cos(oy);
      const camRightZ = -Math.sin(oy);
      const desiredLook = new THREE.Vector3(
        lookX + camRightX * sideShift,
        lookY,
        lookZ + camRightZ * sideShift
      );
      const smooth = 1 - Math.exp(-dt * 9.0);
      this.camPos.lerp(desiredPos, smooth);
      this.camLook.lerp(desiredLook, smooth);
      this.camera.position.copy(this.camPos);
      this.camera.lookAt(this.camLook);
      return;
    }

    const mode = CAMERA_MODES[this.cameraModeIdx];

    const cw = this.getActiveCollisionWorld();
    const applyCamClip = (tx, ty, tz, outVec) => {
      if (!cw) return;
      const pulled = cw.resolveCameraPull(tx, ty, tz, outVec.x, outVec.y, outVec.z, (cx, cz) => sampleHeight(cx, cz, false));
      outVec.set(pulled.x, pulled.y, pulled.z);
    };

    if (this.player.active) {
      const pl = this.player;
      const fwdX = Math.sin(pl.yaw);
      const fwdZ = Math.cos(pl.yaw);

      if (mode === 'Orbit') {
        const d = Math.min(this.input.orbitDistance, 14);
        const oy = this.input.orbitYaw;
        const op = this.input.orbitPitch;
        const desiredPos = new THREE.Vector3(
          pl.x + Math.sin(oy) * Math.cos(op) * d,
          pl.y + Math.sin(op) * d + 1.5,
          pl.z + Math.cos(oy) * Math.cos(op) * d
        );
        applyCamClip(pl.x, pl.y + 1.35, pl.z, desiredPos);
        this.camPos.lerp(desiredPos, 1 - Math.exp(-dt * 9.5));
        this.camLook.set(pl.x, pl.y + 1.35, pl.z);
        this.camera.position.copy(this.camPos);
        this.camera.lookAt(this.camLook);
      } else {
        // Smooth over-the-shoulder / GTA third-person character camera
        const desiredPos = new THREE.Vector3(
          pl.x - fwdX * 4.8,
          pl.y + 2.55,
          pl.z - fwdZ * 4.8
        );
        applyCamClip(pl.x, pl.y + 1.45, pl.z, desiredPos);
        const desiredLook = new THREE.Vector3(
          pl.x + fwdX * 4.2,
          pl.y + 1.45,
          pl.z + fwdZ * 4.2
        );
        this.camPos.lerp(desiredPos, 1 - Math.exp(-dt * 8.5));
        this.camLook.lerp(desiredLook, 1 - Math.exp(-dt * 12));
        this.camera.position.copy(this.camPos);
        this.camera.lookAt(this.camLook);
      }
      return;
    }

    const p = this.physics;
    const fwdX = Math.sin(p.yaw);
    const fwdZ = Math.cos(p.yaw);
    const speedZoom = Math.min(2.6, (p.speed / 55) * 2.4);
    const camCfg = p.spec.camera || null;

    if (mode === 'Chase') {
      // Automatically pull Chase Camera further back & higher for heavy Indian Trucks & ST Buses!
      const baseDist = camCfg ? camCfg.dist : (p.spec.id === 'thar' ? 9.2 : 8.4);
      const baseHeight = camCfg ? camCfg.height : (p.spec.id === 'thar' ? 3.55 : 3.05);
      const lookY = camCfg ? camCfg.lookY : (p.spec.id === 'thar' ? 1.45 : 1.05);
      const dist = baseDist + speedZoom;
      const desiredPos = new THREE.Vector3(
        p.x - fwdX * dist,
        p.y + baseHeight + Math.max(0, -p.bodyPitch * 1.5),
        p.z - fwdZ * dist
      );
      applyCamClip(p.x, p.y + lookY, p.z, desiredPos);
      const desiredLook = new THREE.Vector3(
        p.x + fwdX * (camCfg && baseDist > 12 ? 10.5 : 7.5),
        p.y + lookY,
        p.z + fwdZ * (camCfg && baseDist > 12 ? 10.5 : 7.5)
      );
      const smooth = 1 - Math.exp(-dt * 7.2);
      this.camPos.lerp(desiredPos, smooth);
      this.camLook.lerp(desiredLook, 1 - Math.exp(-dt * 10.5));
      this.camera.position.copy(this.camPos);
      this.camera.lookAt(this.camLook);
    } else if (mode === 'Hood') {
      const hoodY = camCfg ? camCfg.hoodY : (p.spec.id === 'thar' ? 1.38 : 1.02);
      const hoodZ = camCfg ? camCfg.hoodZ : (p.spec.id === 'thar' ? 0.45 : 0.72);
      this.camera.position.set(
        p.x + fwdX * hoodZ,
        p.y + hoodY,
        p.z + fwdZ * hoodZ
      );
      this.camera.lookAt(
        p.x + fwdX * 26,
        p.y + hoodY - 0.55 - p.bodyPitch * 6.5,
        p.z + fwdZ * 26
      );
    } else {
      const d = Math.max(this.input.orbitDistance, camCfg && camCfg.dist > 12 ? 14.5 : 0);
      const oy = this.input.orbitYaw;
      const op = this.input.orbitPitch;
      const desiredPos = new THREE.Vector3(
        p.x + Math.sin(oy) * Math.cos(op) * d,
        p.y + Math.sin(op) * d + (camCfg ? camCfg.lookY + 0.5 : 1.2),
        p.z + Math.cos(oy) * Math.cos(op) * d
      );
      applyCamClip(p.x, p.y + (camCfg ? camCfg.lookY : 0.9), p.z, desiredPos);
      this.camPos.lerp(desiredPos, 1 - Math.exp(-dt * 9.5));
      this.camLook.set(p.x, p.y + (camCfg ? camCfg.lookY : 0.9), p.z);
      this.camera.position.copy(this.camPos);
      this.camera.lookAt(this.camLook);
    }
  }

  animate(now) {
    if (this._isPausedHidden) { this._rafId = null; return; }
    this._rafId = requestAnimationFrame(this.animate);
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    if (rawDt <= 0 || rawDt > 1.0) return;

    // Clean thermal FPS Cap (30 or 60) without speeding up/slowing down physics!
    const minInterval = this.fpsCap === 30 ? 31.5 : 0;
    if (minInterval > 0 && (now - this._lastRenderMs) < minInterval) {
      this._accumDt = Math.min(0.05, this._accumDt + rawDt);
      return;
    }
    this._lastRenderMs = now;
    const dt = Math.min(0.05, rawDt + this._accumDt);
    this._accumDt = 0;

    // Driving vs On-Foot update
    if (this.obstacleBumpCooldown > 0) this.obstacleBumpCooldown = Math.max(0, this.obstacleBumpCooldown - dt);
    if (this.mapPortalCooldown > 0) this.mapPortalCooldown = Math.max(0, this.mapPortalCooldown - dt);
    const rainFactor = this.world.rainFactor || 0;
    const isBusted = false;
    const lockDrive = isBusted || this.inGarage;
    const activeInput = lockDrive ? { gas: false, brake: false, left: false, right: false, handbrake: true, horn: false, sprint: false, jump: false } : this.input.state;
    let prevCarX = this.physics.x;
    let prevCarZ = this.physics.z;
    const activeCW = this.getActiveCollisionWorld();
    const isJungle = this.activeMapId === 'jungle' && !!this.jungleMap;
    if (this.player.active) {
      // Keep parked active vehicle settled on handbrake
      this.physics.update(dt, { gas: false, brake: false, left: false, right: false, handbrake: true }, rainFactor, activeCW);
      if (!this.isDrowning) {
        this.player.update(dt, activeInput, this.personalCarPos || this.physics, activeCW);
        if (this.player.drowning && !isJungle) {
          this.isDrowning = true;
          this.sound.playCrashSound(0.35);
          this.hud?.setRestOverlay(true, 'DROWNED!', 'Respawning safely on dry sandy beach…');
          setTimeout(() => {
            this.player.respawnOnDryBeach();
            this.snapCamera();
            this.hud?.setRestOverlay(false);
            this.hud?.showBanner('BACK ON SHORE', 'Stay near shallow water or dry sand', '', 2000);
            this.isDrowning = false;
          }, 1700);
        }
      }
      if (!isJungle) this.updateNearbyEnterTarget();
    } else {
      prevCarX = this.physics.x;
      prevCarZ = this.physics.z;
      this.physics.update(dt, activeInput, rainFactor, activeCW);
      if (!isJungle) this.enforceGhatGuardrails();
      this.enforceBridgeGuardrails();
      this.enforceWorldColliders(prevCarX, prevCarZ);
      this.enforceTrainCollisions();

      // Seamless car border crossing between Vyara City and Jungle Hill Sanctuary!
      if (!this.inGarage && !this._switchingMap && this.mapPortalCooldown <= 0) {
        if (!isJungle && this.cityBorderGatePos && Math.hypot(this.physics.x - this.cityBorderGatePos.x, this.physics.z - this.cityBorderGatePos.z) < 6.8) {
          this.switchMap('jungle', true);
        } else if (isJungle && this.jungleMap.baseExitGate && Math.hypot(this.physics.x - this.jungleMap.baseExitGate.x, this.physics.z - this.jungleMap.baseExitGate.z) < 6.8) {
          this.switchMap('vyara', true);
        }
      }

      // Deep-water engine stall & safe road respawn (Vyara City water bodies)
      if (!isJungle && this.physics.engineStalled && !this.waterDamageTriggered && !isBusted) {
        this.waterDamageTriggered = true;
        this.sound.playCrashSound(0.45);
        this.hud.showBanner('VEHICLE WATER-DAMAGED!', 'Respawning on road…', 'is-wanted-alert', 2350);
        if (this.waterRespawnTimer) clearTimeout(this.waterRespawnTimer);
        this.waterRespawnTimer = setTimeout(() => {
          this.waterRespawnTimer = null;
          this.waterDamageTriggered = false;
          this.physics.resetToRoad();
          if (this.activeTrafficVehicle) {
            this.traffic.syncPlayerDrivenVehicle(this.activeTrafficVehicle, this.physics, 0.016);
          }
          this.snapCamera();
        }, 2300);
      }

      if (!isJungle && this.activeTrafficVehicle) {
        this.traffic.syncPlayerDrivenVehicle(this.activeTrafficVehicle, this.physics, dt);
      }
      if (this.physics.lastBumpEvent > 0.25) {
        this.sound.playBumpThud(this.physics.lastBumpEvent);
      }
      if (this.physics.lastStuntBonus) {
        const bonus = this.physics.lastStuntBonus;
        this.physics.lastStuntBonus = null;
        this.hud.showStuntPopup(bonus.airTime, bonus.bonusNitro);
        this.sound.playStuntChime();
      }
    }

    const focusPos = this.player.active ? this.player : this.physics;

    if (isJungle) {
      // Separate Jungle Hill Sanctuary simulation loop (zero Vyara traffic/human/police CPU overhead!)
      this.nearRepairBay = false;
      this.nearSafeHouse = false;
      this.nearGarage = false;
      this.hud.setGaragePromptVisible?.(false);

      this.jungleMap.update(
        dt,
        focusPos,
        this.physics,
        this.player,
        !!activeInput.horn,
        this.world.nightFactor,
        (strength) => {
          this.sound.playBumpThud(Math.min(0.65, 0.2 + strength * 0.45));
          this.cameraShake = Math.min(0.28, this.cameraShake + 0.08 + strength * 0.1);
        }
      );

      // Keep shared sky dome, sun shadow frustum & misty forest fog centered on player up to Summit 920m!
      if (this.world.sky?.mesh) {
        this.world.sky.mesh.position.set(focusPos.x, focusPos.y * 0.55, focusPos.z);
      }
      if (this.world.sunLight) {
        this.world.sunLight.position.set(focusPos.x + 115, focusPos.y + 92, focusPos.z - 95);
        this.world.sunLight.target.position.set(focusPos.x, focusPos.y, focusPos.z);
        this.world.sunLight.target.updateMatrixWorld();
      }
      if (this.scene.fog) {
        const nf = this.world.nightFactor || 0;
        this.scene.fog.color.setHex(0x9ab89c).lerp(new THREE.Color(0x0c1a22), nf * 0.92);
        this.scene.fog.density = 0.0024 + nf * 0.0012;
        this.renderer.setClearColor(this.scene.fog.color, 1);
      }

      // Visual sync
      this.syncVehicleVisuals(dt);
      this.envManager?.updateLighting(this.world.nightFactor, this.world.rainFactor);
      this.particles.update(dt, this.physics, this.quality, this.damageState.total, this.player);
      this.updateCamera(dt);
      this.rain?.update(dt, this.camera.position, this.world.rainFactor, this.quality);
      if (this.livingHumans?.labelsEnabled && this.jungleMap.humanManager) {
        this.livingHumans.renderExternalLabelsOnly(
          this.camera,
          this.jungleMap.humanManager.getLabelCandidates(focusPos).concat(this.jungleMap.sports?.getLabelCandidates?.(focusPos) || [])
        );
      }
      if (!this._pendingRosterLogDone && this._pendingRosterLogMap === 'jungle' && this.jungleMap.humanManager?.ready) {
        this._pendingRosterLogDone = true;
        this._logNpcRoster('jungle');
      }
    } else {
      // Authentic NH-53 Indian Traffic AI (smart overtaking, honking, phatak stopping, pedestrian yielding & solid swept OBB!)
      this.traffic.update(
        dt,
        this.world.nightFactor,
        this.physics,
        this.player,
        activeInput.horn,
        (hit) => this.applyCrashDamage(hit, true),
        this.personalCarPos,
        (type, dist) => this.sound.playTrafficHorn(type, dist),
        this.world.railwaySystem,
        this.npcPhysics,
        prevCarX,
        prevCarZ
      );

      // Unified dynamic human NPC collisions, horn/approach dodge, knock-back/recover, on-foot spacing & magenta debug outlines!
      if (this.npcPhysics) {
        this.npcPhysics.syncCrowd(this.world.npcCrowd);
        this.npcPhysics.syncLivingHumans(this.livingHumans);
        this.npcPhysics.syncSocialNpcs(this.world.socialNpcs);
        const focusNpc = this.player.active ? this.player : this.physics;
        this.npcPhysics.update({
          dt,
          focusPos: focusNpc,
          playerCar: this.physics,
          prevCarX,
          prevCarZ,
          playerOnFoot: this.player,
          hornActive: !!activeInput.horn,
          traffic: this.traffic,
          collisionWorld: this.world.collisionWorld,
          sound: this.sound,
          onSafeToast: (title, sub) => {
            this.hud?.showBanner(title, sub, '', 1800);
            this.cameraShake = Math.min(0.22, this.cameraShake + 0.08);
          },
        });
      }

      // Check if player is inside either Auto Repair Shop drive-in bay or at Village Safe House door!
      this.nearRepairBay = false;
      const fxCheck = this.player.active ? this.player.x : this.physics.x;
      const fzCheck = this.player.active ? this.player.z : this.physics.z;
      if (this.world.repairPads) {
        for (let i = 0; i < this.world.repairPads.length; i++) {
          const rp = this.world.repairPads[i];
          if (Math.hypot(fxCheck - rp.x, fzCheck - rp.z) < 6.2) {
            this.nearRepairBay = true;
            break;
          }
        }
      }
      const sh = WORLD_CONFIG.landmarks.safeHouse;
      this.nearSafeHouse = !!(sh && !this.isResting && !this.inGarage && Math.hypot(fxCheck - sh.doorX, fzCheck - sh.doorZ) < (this.player.active ? 5.2 : 8.5));

      // Check if player drove into Vyara Custom Garage cyan marker ring at low speed (< ~15 km/h)
      const cg = WORLD_CONFIG.landmarks.customGarage;
      const speedKmh = Math.abs(this.physics.speed) * 3.6;
      this.nearGarage = !!(cg && !this.player.active && !this.inGarage && Math.hypot(fxCheck - cg.markerX, fzCheck - cg.markerZ) < 6.0 && speedKmh < 15);
      this.hud.setGaragePromptVisible?.(this.nearGarage);

      // Visual sync
      this.syncVehicleVisuals(dt);
      if (!this.activeTrafficVehicle && this.vehicleModel?.body.userData.twistZ) {
        this.vehicleModel.body.rotation.z += this.vehicleModel.body.userData.twistZ;
      }
      this.missions?.update(dt, focusPos, this.player.active ? 0 : this.physics.speed, this.player.active);
      this.world.update(dt, focusPos, !this.player.active, this.inGarage, this.sound);
      let socialLabels = this.livingHumans?.labelsEnabled ? (this.world?.socialNpcs?.getLabelCandidates?.(focusPos) || []) : null;
      if (socialLabels && this.world?.flowerGarden) {
        socialLabels = socialLabels.concat(this.world.flowerGarden.getLabelCandidates(focusPos));
      }
      if (socialLabels && this.world?.airport) {
        socialLabels = socialLabels.concat(this.world.airport.getLabelCandidates(focusPos));
      }
      if (socialLabels && this.world?.worldWorkers) {
        socialLabels = socialLabels.concat(this.world.worldWorkers.getLabelCandidates(focusPos));
      }
      if (socialLabels && this.world?.sports) {
        socialLabels = socialLabels.concat(this.world.sports.getLabelCandidates(focusPos));
      }
      this.livingHumans?.update(dt, focusPos, this.physics, this.world.railwaySystem, this.camera, socialLabels);
      if (!this._pendingRosterLogDone && this._pendingRosterLogMap === 'city' && this.world?.socialNpcs?.ready && this.livingHumans?.ready) {
        this._pendingRosterLogDone = true;
        this._logNpcRoster('city');
      }
      this.envManager?.updateLighting(this.world.nightFactor, this.world.rainFactor);
      if (this.world?.fog?.color) {
        this.renderer.setClearColor(this.world.fog.color, 1);
      }
      this.particles.update(dt, this.physics, this.quality, this.damageState.total, this.player);
      this.updateCamera(dt);
      this.rain?.update(dt, this.camera.position, this.world.rainFactor, this.quality);
    }

    // Dynamic Nitro Boost camera FOV rush!
    const baseFov = window.innerWidth < window.innerHeight ? 70 : 62;
    const nosBoostFov = (!this.player.active && this.physics.nitroActive) ? 10.5 : 0;
    const speedFov = (!this.player.active) ? Math.min(4.5, this.physics.speed * 0.06) : 0;
    const targetFov = baseFov + nosBoostFov + speedFov;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 6.5);
      this.camera.updateProjectionMatrix();
    }

    // Micro camera shake on hard traffic accident impacts!
    if (this.cameraShake > 0.004) {
      this.camera.position.x += (Math.random() - 0.5) * this.cameraShake * 0.65;
      this.camera.position.y += (Math.random() - 0.5) * this.cameraShake * 0.45;
      this.cameraShake *= Math.exp(-8.5 * dt);
    }

    // Sound & HUD update
    const engineDead = !this.player.active && this.physics.engineStalled;
    const gamPeaceFactor = isJungle ? 1.0 : getGamPeaceFactor(focusPos.x, focusPos.z);
    const beachWaveFactor = isJungle ? 0.0 : getBeachWaveFactor(focusPos.x, focusPos.z);
    const activeSurface = this.player.active
      ? (isJungle
          ? this.jungleMap.collisionWorld.resolveDriveSurface(this.player.x, this.player.z, this.player.y).surface
          : sampleSurface(this.player.x, this.player.z).surface)
      : this.physics.surface;
    this.sound.update({
      dt,
      rpmNorm: (this.player.active || engineDead) ? 0.04 : this.physics.rpmNorm,
      throttle: (!this.player.active && !engineDead && this.input.state.gas) ? 1 : 0,
      speedAbs: this.player.active ? Math.abs(this.player.speed) : this.physics.speed,
      skidAmount: this.player.active ? 0 : this.physics.skidAmount,
      isBraking: !this.player.active && (this.physics.isBraking || this.input.state.brake),
      handbrake: !this.player.active && this.input.state.handbrake,
      gear: this.physics.gear,
      surface: activeSurface,
      vehiclePhysics: this.physics.p,
      horn: this.input.state.horn,
      nitroActive: !this.player.active && !engineDead && this.physics.nitroActive,
      rainFactor: this.world.rainFactor,
      waterZone: this.player.active ? this.player.waterZone : this.physics.waterZone,
      gamPeaceFactor,
      beachWaveFactor,
      onFoot: this.player.active,
      playerSpeed: this.player.active ? Math.abs(this.player.speed) : 0,
      playerGrounded: this.player.grounded,
      playerRunning: !!(activeInput.sprint || activeInput.handbrake),
      policeStars: 0,
      policeDist: Infinity,
    });
    // Update floating 3D GPS Direction Arrow above player car/character
    const missionTgt = this.missions?.getActiveTarget?.();
    const arrowTarget = missionTgt
      ? missionTgt
      : (this.activeWaypoint
          ? (getGpsSteerTarget(this.hud?.activeRoute, focusPos.x, focusPos.z) || this.activeWaypoint)
          : null);
    this.gpsArrow3D?.update(focusPos, arrowTarget, this.player.active, now * 0.001);

    // Auto-clear GPS waypoint within 25m with soft arrival chime & "Arrived at [Destination]!" banner!
    if (this.activeWaypoint && !missionTgt) {
      const dist = Math.hypot(focusPos.x - this.activeWaypoint.x, focusPos.z - this.activeWaypoint.z);
      if (dist <= 25) {
        const destName = this.activeWaypoint.name || 'Destination';
        this.setWaypoint(null);
        this.sound.playArrivalChime();
        this.hud?.showBanner(`Arrived at ${destName}!`, 'GPS route cleared', 'is-escaped', 2800);
      }
    }

    this.hud.setLiveRadarExtras?.(this.world?.airport?.getPlaneMapPositions?.() || [], this.world?.seaBeach?.getShipPositions?.() || []);
    this.hud.update(this.physics, this.player, this.traffic, this.damageState.total, this.nearRepairBay, this.nearbyEnterTarget, null, this.missions, this.nearSafeHouse, this.world.railwaySystem);

    // Position lightweight contact blob shadow directly under active vehicle on Low/Balanced
    if (this.playerBlobShadow && this.playerBlobShadow.visible) {
      const gy = sampleHeight(this.physics.x, this.physics.z, false);
      this.playerBlobShadow.position.set(this.physics.x, gy + 0.06, this.physics.z);
      this.playerBlobShadow.rotation.y = this.physics.yaw;
    }

    this.renderer.render(this.scene, this.camera);

    // Throttled 2Hz Show FPS benchmark pill & Auto Adaptive Resolution Guard!
    this._badgeFrames++;
    if (this.showFps && (now - this._lastPerfBadgeMs >= 500)) {
      const elapsed = Math.max(1, now - this._badgeWinStart);
      const fps = Math.round((this._badgeFrames * 1000) / elapsed);
      const calls = this.renderer.info.render.calls;
      const dpr = this.renderer.getPixelRatio().toFixed(2);
      this.hud?.updatePerfBadge(`${fps} FPS | ${calls} Calls | DPR ${dpr}`);
      this._lastPerfBadgeMs = now;
      this._badgeWinStart = now;
      this._badgeFrames = 0;
    } else if (!this.showFps && (now - this._badgeWinStart >= 1000)) {
      this._badgeWinStart = now;
      this._badgeFrames = 0;
    }

    if (this.gfxMode === 'auto') {
      this._perfWinFrames++;
      if (now - this._perfWinStart >= 2500) {
        const winFps = (this._perfWinFrames * 1000) / (now - this._perfWinStart);
        this._perfWinStart = now;
        this._perfWinFrames = 0;
        if (winFps < 25) {
          this._perfLowStreak++;
          this._perfHighStreak = 0;
          if (this._perfLowStreak >= 2) {
            this._perfLowStreak = 0;
            this.adaptiveDprOffset = Math.max(-0.35, +(this.adaptiveDprOffset - 0.1).toFixed(2));
            this.updatePixelRatio();
          }
        } else if (winFps >= 50) {
          this._perfHighStreak++;
          this._perfLowStreak = 0;
          if (this._perfHighStreak >= 2 && this.adaptiveDprOffset < 0) {
            this._perfHighStreak = 0;
            this.adaptiveDprOffset = Math.min(0, +(this.adaptiveDprOffset + 0.1).toFixed(2));
            this.updatePixelRatio();
          }
        } else {
          this._perfLowStreak = 0;
          this._perfHighStreak = 0;
        }
      }
    }
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new BharatDriveGame();
});

if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

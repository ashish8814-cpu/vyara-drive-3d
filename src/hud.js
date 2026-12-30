// Minimalist Cockpit HUD, SVG Tachometer, Mini-Map, Interactive Full-Screen "Where to Go" Map & GPS Banner
import { VEHICLES, WORLD_CONFIG, MAP_DESTINATIONS, STUNT_RAMPS } from './config.js';
import { SMOOTH_DIRT_MAIN, SMOOTH_DIRT_SPUR, SMOOTH_GHAT_ROAD, SMOOTH_RIVER, SMOOTH_GAM_ROAD, SMOOTH_BEACH_CONN, SMOOTH_BEACH_BLVD, SMOOTH_GARDEN_ROAD, SMOOTH_OUTER_RING, SMOOTH_AIRPORT_ROAD } from './terrain.js';
import { MISSIONS, formatINR } from './missions.js';
import { computeGpsRoute, getGpsSteerTarget, getRouteDistance, formatGpsDistance } from './gps.js';
import { GARAGE_CATEGORIES, GARAGE_ITEMS, getGarageItem, makeItemKey } from './garageConfig.js';
import {
  SMOOTH_TOWN_ROADS,
  RAIL_LOOP,
  RAILWAY_STATIONS,
  DOUBLE_TRACK_SECTION,
  PHATAKS,
  GIDC_CONFIG,
  METRO_LOOP,
  METRO_BRIDGES,
  METRO_STATIONS,
  BUS_STOPS,
  CHOWK_ROUNDABOUT,
  BRIDGES_META,
  SMOOTH_GAM_CANAL,
} from './transitConfig.js';

export class HudManager {
  constructor(callbacks) {
    this.callbacks = callbacks;
    this.speedEl = document.getElementById('hud-speed');
    this.gearEl = document.getElementById('hud-gear');
    this.rpmArc = document.getElementById('hud-rpm-arc');
    this.surfaceEl = document.getElementById('hud-surface');
    this.headingEl = document.getElementById('hud-heading');
    this.carLabelEl = document.getElementById('hud-car-name');
    this.camLabelEl = document.getElementById('btn-cam-label');
    this.dayLabelEl = document.getElementById('btn-day-label');
    this.lightsBtn = document.getElementById('btn-lights');
    this.lightsLabelEl = document.getElementById('btn-lights-label');
    this.weatherBtn = document.getElementById('btn-weather');
    this.weatherLabelEl = document.getElementById('btn-weather-label');
    this.qualLabelEl = document.getElementById('btn-qual-label');
    this.fpsCapLabelEl = document.getElementById('btn-fps-cap-label');
    this.showFpsLabelEl = document.getElementById('btn-show-fps-label');
    this.perfBadgeEl = document.getElementById('perf-badge');
    this._lastRadarMs = 0;
    this._lastSpeedStr = '';
    this._lastGearStr = '';
    this._lastSurfaceStr = '';
    this._lastHeadingStr = '';
    this._lastGpsDistStr = '';
    this.exitLabelEl = document.getElementById('btn-exit-label');
    this.enterPromptEl = document.getElementById('enter-prompt');
    this.enterCarNameEl = document.getElementById('enter-car-name');
    this.repairPromptEl = document.getElementById('repair-prompt');
    this.homePromptEl = document.getElementById('home-prompt');
    this.garagePromptEl = document.getElementById('garage-prompt');
    this.garagePanelEl = document.getElementById('garage-panel');
    this.garageCarNameEl = document.getElementById('garage-car-name');
    this.garageTabsEl = document.getElementById('garage-tabs');
    this.garageItemsEl = document.getElementById('garage-items');
    this.garageNoticeEl = document.getElementById('garage-notice');
    this.garageSelNameEl = document.getElementById('garage-sel-name');
    this.garageSelSubEl = document.getElementById('garage-sel-sub');
    this.garageActionBtn = document.getElementById('btn-garage-action');
    this.resetModalEl = document.getElementById('reset-confirm-modal');
    this.garageCategory = 'paint';
    this.garageSelectedItem = 'stock';
    this.garageFlashTimer = null;
    this.garageNoticeTimer = null;
    this.restOverlayEl = document.getElementById('rest-fade-overlay');
    this.restTitleEl = document.getElementById('rest-fade-title');
    this.restSubEl = document.getElementById('rest-fade-sub');
    this.deepWaterWarnEl = document.getElementById('deep-water-warn');
    this.oxygenHudEl = document.getElementById('oxygen-hud');
    this.oxygenFillEl = document.getElementById('oxygen-fill');
    this.oxygenPctEl = document.getElementById('oxygen-pct');
    this.healthFillEl = document.getElementById('hud-health-fill');
    this.nosFillEl = document.getElementById('hud-nos-fill');
    this.nosBarEl = this.nosFillEl?.parentElement || null;
    this.stuntPopupEl = document.getElementById('stunt-popup');
    this.stuntTitleEl = document.getElementById('stunt-title');
    this.stuntSubEl = document.getElementById('stunt-sub');
    this.wantedHudEl = document.getElementById('wanted-hud');
    this.wantedStarEls = Array.from(document.querySelectorAll('.wanted-star'));
    this.wantedStatusEl = document.getElementById('wanted-status');
    this.bustedOverlayEl = document.getElementById('busted-overlay');
    this.minimapWrapEl = document.getElementById('minimap-open');
    this.cashWalletEl = document.getElementById('cash-wallet');
    this.cashAmountEl = document.getElementById('cash-amount');
    this.cashDeltaEl = document.getElementById('cash-delta');
    this.cashDeltaTimer = null;
    this.missionBarEl = document.getElementById('mission-bar');
    this.missionDotEl = document.getElementById('mission-dot');
    this.missionTextEl = document.getElementById('mission-text');
    this.missionDistEl = document.getElementById('mission-dist');
    this.missionTimerEl = document.getElementById('mission-timer');
    this.missionSafetyEl = document.getElementById('mission-safety');
    this.stuntTimer = null;
    this.gasBtnEl = document.getElementById('btn-gas');
    this.brakeBtnEl = document.getElementById('btn-brake');
    this.driftBtnEl = document.getElementById('btn-handbrake');
    this.touchExitBtnEl = document.getElementById('btn-touch-exit');
    this.nosBtnEl = document.getElementById('btn-nos');
    this.soundBtn = document.getElementById('btn-sound');
    this.soundOnIcon = document.getElementById('icon-sound-on');
    this.soundOffIcon = document.getElementById('icon-sound-off');
    this.menuToggleBtn = document.getElementById('btn-menu-toggle');
    this.menuDrawer = document.getElementById('hud-menu-drawer');

    // Modals & GPS Banner
    this.modal = document.getElementById('car-modal');
    this.carList = document.getElementById('car-list');
    this.mapModal = document.getElementById('map-modal');
    this.destListEl = document.getElementById('map-dest-list');
    this.gpsBanner = document.getElementById('gps-banner');
    this.gpsArrow = document.getElementById('gps-arrow');
    this.gpsName = document.getElementById('gps-name');
    this.gpsDist = document.getElementById('gps-dist');
    this.activeWaypoint = null;

    this.mapCanvas = document.getElementById('minimap-canvas');
    this.mapCtx = this.mapCanvas ? this.mapCanvas.getContext('2d') : null;
    this.fullMapCanvas = document.getElementById('fullmap-canvas');
    this.fullMapCtx = this.fullMapCanvas ? this.fullMapCanvas.getContext('2d') : null;
    this.arcLength = 220;

    this.buildCarSpawnerCards();
    this.buildDestinationList();
    this.bindButtons();
    // High-res label-free offscreen base for the zoomed GTA-style GPS radar (drawn in 1 GPU call/frame)
    this.radarBaseSize = 512;
    this.staticRadar = this.renderStaticMapBase(this.radarBaseSize, false, true);
    this.staticFull = this.renderStaticMapBase(440, true, false);
  }

  getMapConverter(sz) {
    return (wx, wz) => ({
      mx: sz * 0.5 + (wx / 515) * (sz * 0.44),
      my: sz * 0.5 + (wz / 515) * (sz * 0.44),
    });
  }

  renderStaticMapBase(sz, showLabels, radarOnly = false) {
    const c = document.createElement('canvas');
    c.width = sz;
    c.height = sz;
    const ctx = c.getContext('2d');
    const toMap = this.getMapConverter(sz);
    const scale = sz / 140;

    // Dark warm topographic backdrop
    ctx.fillStyle = showLabels ? '#131e24' : 'rgba(14, 18, 24, 0.78)';
    ctx.fillRect(0, 0, sz, sz);

    // Subtle lush valley tint
    ctx.fillStyle = showLabels ? 'rgba(62, 102, 56, 0.24)' : 'rgba(62, 102, 56, 0.14)';
    ctx.beginPath();
    ctx.arc(sz * 0.5, sz * 0.5, sz * 0.42, 0, Math.PI * 2);
    ctx.fill();

    // Expanded Talav (Banyan Lake)
    const pond = toMap(WORLD_CONFIG.landmarks.banyanPond.x, WORLD_CONFIG.landmarks.banyanPond.z);
    ctx.fillStyle = 'rgba(20, 148, 178, 0.85)';
    ctx.beginPath();
    ctx.arc(pond.mx, pond.my, 8.2 * scale, 0, Math.PI * 2);
    ctx.fill();

    // Flowing Winding River (Nadi) in sky blue!
    ctx.strokeStyle = 'rgba(29, 145, 200, 0.9)';
    ctx.lineWidth = 5.4 * scale;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    SMOOTH_RIVER.forEach((p, i) => {
      const m = toMap(p.x, p.z);
      if (i === 0) ctx.moveTo(m.mx, m.my);
      else ctx.lineTo(m.mx, m.my);
    });
    ctx.stroke();

    // Arabian Sea / Ocean & Golden Sandy Beach along North Coast!
    const seaNW = toMap(-360, -540);
    const seaSE = toMap(360, -314);
    ctx.fillStyle = 'rgba(14, 165, 198, 0.9)';
    ctx.fillRect(seaNW.mx, seaNW.my, seaSE.mx - seaNW.mx, seaSE.my - seaNW.my);
    const sandNW = toMap(-260, -318);
    const sandSE = toMap(155, -279);
    ctx.fillStyle = 'rgba(224, 192, 128, 0.88)';
    ctx.fillRect(sandNW.mx, sandNW.my, sandSE.mx - sandNW.mx, sandSE.my - sandNW.my);

    // Coastal Highway Connector & Palm-Lined Boulevard
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.92)';
    ctx.lineWidth = 2.8 * scale;
    [SMOOTH_BEACH_CONN, SMOOTH_BEACH_BLVD, SMOOTH_GARDEN_ROAD, SMOOTH_OUTER_RING, SMOOTH_AIRPORT_ROAD].forEach((road) => {
      ctx.beginPath();
      road.forEach((p, i) => {
        const m = toMap(p.x, p.z);
        if (i === 0) ctx.moveTo(m.mx, m.my);
        else ctx.lineTo(m.mx, m.my);
      });
      ctx.stroke();
    });

    // Western Ghats hill climb road
    ctx.strokeStyle = 'rgba(176, 196, 222, 0.8)';
    ctx.lineWidth = 3.0 * scale;
    ctx.beginPath();
    SMOOTH_GHAT_ROAD.forEach((p, i) => {
      const m = toMap(p.x, p.z);
      if (i === 0) ctx.moveTo(m.mx, m.my);
      else ctx.lineTo(m.mx, m.my);
    });
    ctx.stroke();

    // Red-Soil Dirt Trails + peaceful Gam countryside lane
    ctx.strokeStyle = 'rgba(205, 118, 66, 0.88)';
    ctx.lineWidth = 2.4 * scale;
    [SMOOTH_DIRT_MAIN, SMOOTH_DIRT_SPUR, SMOOTH_GAM_ROAD].forEach((trail) => {
      ctx.beginPath();
      trail.forEach((p, i) => {
        const m = toMap(p.x, p.z);
        if (i === 0) ctx.moveTo(m.mx, m.my);
        else ctx.lineTo(m.mx, m.my);
      });
      ctx.stroke();
    });

    // Town Zone footprints (Village, Market, City, peaceful Gam)
    const drawPad = (lx, lz, w, h, col) => {
      const m = toMap(lx, lz);
      ctx.fillStyle = col;
      ctx.fillRect(m.mx - (w * scale) / 2, m.my - (h * scale) / 2, w * scale, h * scale);
    };
    drawPad(WORLD_CONFIG.landmarks.village.x, WORLD_CONFIG.landmarks.village.z, 18, 16, 'rgba(34, 197, 94, 0.42)');
    if (WORLD_CONFIG.landmarks.gam) {
      drawPad(WORLD_CONFIG.landmarks.gam.x, WORLD_CONFIG.landmarks.gam.z, 24, 24, 'rgba(34, 197, 94, 0.46)');
    }
    drawPad(WORLD_CONFIG.landmarks.market.x, WORLD_CONFIG.landmarks.market.z, 16, 14, 'rgba(249, 115, 22, 0.45)');
    drawPad(WORLD_CONFIG.landmarks.city.x, WORLD_CONFIG.landmarks.city.z, 22, 16, 'rgba(168, 85, 247, 0.48)');
    drawPad(WORLD_CONFIG.landmarks.busStand.x, WORLD_CONFIG.landmarks.busStand.z, 10, 10, 'rgba(239, 68, 68, 0.42)');
    drawPad(WORLD_CONFIG.landmarks.vyaraFort.x, WORLD_CONFIG.landmarks.vyaraFort.z, 12, 10, 'rgba(217, 119, 6, 0.46)');
    if (WORLD_CONFIG.landmarks.flowerGarden) {
      drawPad(WORLD_CONFIG.landmarks.flowerGarden.x, WORLD_CONFIG.landmarks.flowerGarden.z, 26, 26, 'rgba(236, 72, 153, 0.52)');
    }
    if (WORLD_CONFIG.landmarks.airport) {
      const ap = WORLD_CONFIG.landmarks.airport;
      drawPad(ap.x, ap.z, 108, 9, 'rgba(51, 65, 85, 0.92)');
      drawPad(ap.terminalX, ap.terminalZ, 24, 6, 'rgba(56, 189, 248, 0.72)');
    }
    drawPad(280, 280, 14, 14, 'rgba(34, 197, 94, 0.75)');
    drawPad(424, 74, 8, 5, 'rgba(2, 132, 199, 0.85)');

    // Peaceful Gam Irrigation Canal (light blue narrow stream!)
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.8)';
    ctx.lineWidth = 2.0 * scale;
    ctx.beginPath();
    SMOOTH_GAM_CANAL.forEach((p, i) => {
      const m = toMap(p.x, p.z);
      if (i === 0) ctx.moveTo(m.mx, m.my);
      else ctx.lineTo(m.mx, m.my);
    });
    ctx.stroke();

    // Connected Town Roads (City Grid = light slate, Service = muted grey, Village Alleys/Galis = warm tan dashed!)
    SMOOTH_TOWN_ROADS.forEach((tr) => {
      ctx.save();
      if (tr.kind === 'gali') {
        ctx.strokeStyle = 'rgba(217, 169, 108, 0.85)';
        ctx.lineWidth = 1.6 * scale;
        ctx.setLineDash([2.5 * scale, 2.0 * scale]);
      } else if (tr.kind === 'service') {
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.72)';
        ctx.lineWidth = 1.8 * scale;
      } else {
        ctx.strokeStyle = 'rgba(226, 232, 240, 0.84)';
        ctx.lineWidth = 2.6 * scale;
      }
      ctx.beginPath();
      tr.points.forEach((p, i) => {
        const m = toMap(p.x, p.z);
        if (i === 0) ctx.moveTo(m.mx, m.my);
        else ctx.lineTo(m.mx, m.my);
      });
      ctx.stroke();
      ctx.restore();
    });

    // Central Vyara City Roundabout (Chowk) ring & green island
    const cwPt = toMap(CHOWK_ROUNDABOUT.x, CHOWK_ROUNDABOUT.z);
    ctx.strokeStyle = 'rgba(241, 245, 249, 0.94)';
    ctx.lineWidth = 3.2 * scale;
    ctx.beginPath();
    ctx.arc(cwPt.mx, cwPt.my, 4.4 * scale, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(34, 197, 94, 0.7)';
    ctx.beginPath();
    ctx.arc(cwPt.mx, cwPt.my, 2.4 * scale, 0, Math.PI * 2);
    ctx.fill();

    // All Bridges & Flyovers ("Pul") shaded in distinct warm amber/orange highlight!
    BRIDGES_META.forEach((br) => {
      const a = toMap(br.x0, br.z0);
      const b = toMap(br.x1, br.z1);
      ctx.save();
      ctx.strokeStyle = br.kind === 'flyover' ? '#fb923c' : br.kind === 'rail_bridge' ? '#a78bfa' : '#f59e0b';
      ctx.lineWidth = (br.kind === 'flyover' || br.width >= 16 ? 4.8 : 3.4) * scale;
      ctx.lineCap = 'butt';
      ctx.beginPath();
      ctx.moveTo(a.mx, a.my);
      ctx.lineTo(b.mx, b.my);
      ctx.stroke();
      ctx.restore();
    });

    // Ground Indian Railways expanded broad-gauge loop (classic black-and-white dashed railway symbol!)
    const traceMainRail = () => {
      ctx.beginPath();
      RAIL_LOOP.forEach((p, i) => {
        const m = toMap(p.x, p.z);
        if (i === 0) ctx.moveTo(m.mx, m.my);
        else ctx.lineTo(m.mx, m.my);
      });
      ctx.closePath();
    };
    ctx.save();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 3.2 * scale;
    traceMainRail();
    ctx.stroke();
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 1.9 * scale;
    ctx.setLineDash([4.2 * scale, 3.6 * scale]);
    traceMainRail();
    ctx.stroke();
    ctx.restore();

    // Vyara Junction Double-Track Passing Section (+4.8m east parallel rail line)
    ctx.save();
    const dtA = toMap(DOUBLE_TRACK_SECTION.xMain + DOUBLE_TRACK_SECTION.spacing, DOUBLE_TRACK_SECTION.zStart);
    const dtB = toMap(DOUBLE_TRACK_SECTION.xMain + DOUBLE_TRACK_SECTION.spacing, DOUBLE_TRACK_SECTION.zEnd);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.6 * scale;
    ctx.beginPath();
    ctx.moveTo(dtA.mx, dtA.my);
    ctx.lineTo(dtB.mx, dtB.my);
    ctx.stroke();
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1.4 * scale;
    ctx.setLineDash([3.6 * scale, 3.0 * scale]);
    ctx.beginPath();
    ctx.moveTo(dtA.mx, dtA.my);
    ctx.lineTo(dtB.mx, dtB.my);
    ctx.stroke();
    ctx.restore();

    // Static Phatak crossing bars (perpendicular crossing ticks)
    PHATAKS.forEach((ph) => {
      const mp = toMap(ph.trackX, ph.trackZ);
      ctx.save();
      ctx.translate(mp.mx, mp.my);
      ctx.rotate(-ph.railYaw);
      ctx.strokeStyle = '#fb7185';
      ctx.lineWidth = 2.0 * scale;
      ctx.beginPath();
      ctx.moveTo(-3.2 * scale, 0);
      ctx.lineTo(3.2 * scale, 0);
      ctx.stroke();
      ctx.restore();
    });

    // Elevated Metro Rail closed viaduct loop (solid bright cyan!)
    ctx.save();
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.94)';
    ctx.lineWidth = 2.3 * scale;
    ctx.beginPath();
    METRO_LOOP.forEach((p, i) => {
      const m = toMap(p.x, p.z);
      if (i === 0) ctx.moveTo(m.mx, m.my);
      else ctx.lineTo(m.mx, m.my);
    });
    ctx.closePath();
    ctx.stroke();
    ctx.restore();

    // Vyara GIDC Industrial Area shaded yard footprint
    const gNW = toMap(GIDC_CONFIG.minX, GIDC_CONFIG.minZ);
    const gSE = toMap(GIDC_CONFIG.maxX, GIDC_CONFIG.maxZ);
    ctx.save();
    ctx.fillStyle = 'rgba(245, 158, 11, 0.34)';
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.85)';
    ctx.lineWidth = 1.4 * scale;
    ctx.fillRect(gNW.mx, gNW.my, gSE.mx - gNW.mx, gSE.my - gNW.my);
    ctx.strokeRect(gNW.mx, gNW.my, gSE.mx - gNW.mx, gSE.my - gNW.my);
    if (showLabels) {
      ctx.font = 'bold 10px system-ui, sans-serif';
      ctx.fillStyle = '#fde047';
      ctx.textAlign = 'center';
      ctx.fillText('GIDC', (gNW.mx + gSE.mx) * 0.5, (gNW.my + gSE.my) * 0.5);
    }
    ctx.restore();

    // 3 Iconic Metro Bridges ("Pul") highlighted in distinct cyan-outlined span style!
    METRO_BRIDGES.forEach((mb) => {
      const a = toMap(mb.x0, mb.z0);
      const b = toMap(mb.x1, mb.z1);
      ctx.save();
      ctx.strokeStyle = '#082f49';
      ctx.lineWidth = 4.6 * scale;
      ctx.beginPath(); ctx.moveTo(a.mx, a.my); ctx.lineTo(b.mx, b.my); ctx.stroke();
      ctx.strokeStyle = '#67e8f9';
      ctx.lineWidth = 2.6 * scale;
      ctx.beginPath(); ctx.moveTo(a.mx, a.my); ctx.lineTo(b.mx, b.my); ctx.stroke();
      ctx.restore();
    });

    // Tadkuva Statue Circle roundabout ring
    const scPt = toMap(WORLD_CONFIG.landmarks.statueCircle.x, WORLD_CONFIG.landmarks.statueCircle.z);
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.9)';
    ctx.lineWidth = 2.2 * scale;
    ctx.beginPath();
    ctx.arc(scPt.mx, scPt.my, 5.2 * scale, 0, Math.PI * 2);
    ctx.stroke();

    // NH-48 Highway Loop (bold crisp road ribbon)
    const { hx, hz, radius } = WORLD_CONFIG.highway;
    const hwPts = [];
    for (let i = 0; i <= 10; i++) hwPts.push({ x: hx + radius, z: hz - (2 * hz) * (i / 10) });
    for (let i = 1; i <= 10; i++) {
      const a = -Math.PI / 2 * (i / 10);
      hwPts.push({ x: hx + Math.cos(a) * radius, z: -hz + Math.sin(a) * radius });
    }
    for (let i = 1; i <= 10; i++) hwPts.push({ x: hx - (2 * hx) * (i / 10), z: -hz - radius });
    for (let i = 1; i <= 10; i++) {
      const a = -Math.PI / 2 - Math.PI / 2 * (i / 10);
      hwPts.push({ x: -hx + Math.cos(a) * radius, z: -hz + Math.sin(a) * radius });
    }
    for (let i = 1; i <= 10; i++) hwPts.push({ x: -hx - radius, z: -hz + (2 * hz) * (i / 10) });
    for (let i = 1; i <= 10; i++) {
      const a = Math.PI - Math.PI / 2 * (i / 10);
      hwPts.push({ x: -hx + Math.cos(a) * radius, z: hz + Math.sin(a) * radius });
    }
    for (let i = 1; i <= 10; i++) hwPts.push({ x: -hx + (2 * hx) * (i / 10), z: hz + radius });
    for (let i = 1; i <= 10; i++) {
      const a = Math.PI / 2 - Math.PI / 2 * (i / 10);
      hwPts.push({ x: hx + Math.cos(a) * radius, z: hz + Math.sin(a) * radius });
    }

    ctx.strokeStyle = 'rgba(240, 236, 226, 0.92)';
    ctx.lineWidth = 4.4 * scale;
    ctx.beginPath();
    hwPts.forEach((p, i) => {
      const m = toMap(p.x, p.z);
      if (i === 0) ctx.moveTo(m.mx, m.my);
      else ctx.lineTo(m.mx, m.my);
    });
    ctx.closePath();
    ctx.stroke();

    // Landmark pins & crisp text labels on Full Map! (Radar draws upright live landmark icons!)
    if (!radarOnly) {
      MAP_DESTINATIONS.forEach((d) => {
        const m = toMap(d.x, d.z);
        ctx.fillStyle = d.color;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = showLabels ? 2 : 0.8;
        ctx.beginPath();
        ctx.arc(m.mx, m.my, showLabels ? 6.5 : 2.6, 0, Math.PI * 2);
        ctx.fill();
        if (showLabels) ctx.stroke();

        if (showLabels) {
          ctx.font = 'bold 11px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillStyle = '#0f172a';
          ctx.fillText(d.tag, m.mx + 1, m.my - 10);
          ctx.fillStyle = '#f8fafc';
          ctx.fillText(d.tag, m.mx, m.my - 11);
        }
      });
    }

    if (showLabels) {
      ctx.font = 'bold 12px system-ui, sans-serif';
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.textAlign = 'center';
      ctx.fillText('N', sz * 0.5, 18);
      ctx.fillText('S', sz * 0.5, sz - 10);
      ctx.fillText('W', 14, sz * 0.5 + 4);
      ctx.fillText('E', sz - 14, sz * 0.5 + 4);
    }

    return c;
  }

  buildDestinationList() {
    if (!this.destListEl) return;
    this.destListEl.innerHTML = '';

    // Highlighted Playable Missions section at top of Map list
    const mTitle = document.createElement('div');
    mTitle.className = 'dest-section-title';
    mTitle.textContent = '★ Playable Missions (Earn ₹)';
    this.destListEl.appendChild(mTitle);

    MISSIONS.forEach((m) => {
      const row = document.createElement('div');
      row.className = 'dest-item is-mission';
      row.dataset.missionId = m.id;
      row.innerHTML = `
        <div class="dest-info">
          <div class="dest-name">
            <span class="dest-dot" style="background:${m.colorCss}"></span>
            <span>${m.name}</span>
          </div>
          <div class="dest-meta">${m.vehicleLabel} • <span class="dest-reward">${formatINR(m.reward)}${m.timeBonusPerSec ? '+' : ''}</span> • <span class="mission-list-dist">—</span></div>
        </div>
        <button class="dest-go" type="button">Start</button>
      `;
      row.querySelector('.dest-info').addEventListener('click', () => {
        this.callbacks.onSetWaypoint({ id: `m_${m.id}`, name: m.name, x: m.start.x, z: m.start.z, color: m.colorCss });
        this.closeMapModal();
      });
      row.querySelector('.dest-go').addEventListener('click', () => {
        this.callbacks.onStartMission?.(m.id);
        this.closeMapModal();
      });
      this.destListEl.appendChild(row);
    });

    const lTitle = document.createElement('div');
    lTitle.className = 'dest-section-title';
    lTitle.textContent = 'Vyara Landmarks';
    this.destListEl.appendChild(lTitle);

    MAP_DESTINATIONS.forEach((d) => {
      const row = document.createElement('div');
      row.className = 'dest-item';
      row.dataset.destId = d.id;
      row.innerHTML = `
        <div class="dest-info">
          <div class="dest-name">
            <span class="dest-dot" style="background:${d.color}"></span>
            <span>${d.name}</span>
          </div>
          <div class="dest-meta">${d.tag} • <span class="dest-dist">—</span></div>
        </div>
        <button class="dest-go" type="button">Go Now</button>
      `;
      row.querySelector('.dest-info').addEventListener('click', () => {
        this.callbacks.onSetWaypoint(d);
        this.closeMapModal();
      });
      row.querySelector('.dest-go').addEventListener('click', () => {
        this.callbacks.onTeleport(d);
        this.closeMapModal();
      });
      this.destListEl.appendChild(row);
    });
  }

  buildCarSpawnerCards() {
    if (!this.carList) return;
    this.carList.innerHTML = '';
    VEHICLES.forEach((v, idx) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'car-card';
      card.dataset.vehicleId = v.id;
      const swatch = '#' + v.color.toString(16).padStart(6, '0');
      card.innerHTML = `
        <div class="car-card-head">
          <span class="car-swatch" style="background:${swatch}"></span>
          <div class="car-card-titles">
            <div class="car-card-name">${v.name}</div>
            <div class="car-card-sub">${v.subtitle}</div>
          </div>
          <span class="car-badge">${v.badge}</span>
        </div>
        <div class="car-stats">
          <div class="stat-row"><span>Speed</span><div class="stat-bar"><i style="width:${v.stats.speed}%"></i></div></div>
          <div class="stat-row"><span>Clearance</span><div class="stat-bar"><i style="width:${v.stats.clearance}%"></i></div></div>
          <div class="stat-row"><span>Torque</span><div class="stat-bar"><i style="width:${v.stats.torque}%"></i></div></div>
          <div class="stat-row"><span>Handling</span><div class="stat-bar"><i style="width:${v.stats.handling}%"></i></div></div>
        </div>
        <div class="car-card-foot">Press <kbd>${idx + 1}</kbd> or tap to spawn here</div>
      `;
      card.addEventListener('click', () => {
        this.callbacks.onSelectVehicle(v.id);
        this.closeCarModal();
      });
      this.carList.appendChild(card);
    });
  }

  bindButtons() {
    document.getElementById('btn-map')?.addEventListener('click', () => this.toggleMapModal());
    document.getElementById('minimap-open')?.addEventListener('click', () => this.toggleMapModal());
    document.getElementById('btn-close-map')?.addEventListener('click', () => this.closeMapModal());
    document.getElementById('gps-clear')?.addEventListener('click', () => this.callbacks.onSetWaypoint(null));
    document.getElementById('btn-cancel-mission')?.addEventListener('click', () => this.callbacks.onCancelMission?.());
    this.mapModal?.addEventListener('click', (e) => {
      if (e.target === this.mapModal) this.closeMapModal();
    });

    // Tap any landmark OR anywhere on the Full Map canvas to drop a custom GPS waypoint pin!
    this.fullMapCanvas?.addEventListener('click', (e) => {
      const rect = this.fullMapCanvas.getBoundingClientRect();
      const cx = ((e.clientX - rect.left) / rect.width) * 440;
      const cy = ((e.clientY - rect.top) / rect.height) * 440;
      const toMap = this.getMapConverter(440);
      let best = null;
      let bestD = 22;
      MAP_DESTINATIONS.forEach((d) => {
        const m = toMap(d.x, d.z);
        const dist = Math.hypot(cx - m.mx, cy - m.my);
        if (dist < bestD) {
          bestD = dist;
          best = d;
        }
      });
      if (best) {
        this.callbacks.onSetWaypoint(best);
      } else {
        // Inverse map projection -> world (wx, wz)
        const wx = ((cx - 220) / (440 * 0.44)) * 515;
        const wz = ((cy - 220) / (440 * 0.44)) * 515;
        const maxB = WORLD_CONFIG.halfSize - 55;
        const cxW = Math.max(-maxB, Math.min(maxB, wx));
        const czW = Math.max(-maxB, Math.min(maxB, wz));
        this.callbacks.onSetWaypoint({
          id: 'custom_pin',
          name: 'Custom Pin',
          x: cxW,
          z: czW,
          color: '#22d3ee',
          isCustom: true,
        });
      }
      this.closeMapModal();
    });

    document.getElementById('btn-exit-car')?.addEventListener('click', () => this.callbacks.onToggleExitCar());
    this.touchExitBtnEl?.addEventListener('click', () => this.callbacks.onToggleExitCar());
    this.enterPromptEl?.addEventListener('click', () => this.callbacks.onToggleExitCar());
    this.repairPromptEl?.addEventListener('click', () => this.callbacks.onRepair && this.callbacks.onRepair());
    this.homePromptEl?.addEventListener('click', () => this.callbacks.onRestAtHome?.());
    this.garagePromptEl?.addEventListener('click', () => this.callbacks.onOpenGarage?.(false));
    document.getElementById('btn-go-garage')?.addEventListener('click', () => {
      this.closeMenuDrawer();
      this.callbacks.onOpenGarage?.(true);
    });
    document.getElementById('btn-watch-train')?.addEventListener('click', () => {
      this.closeMenuDrawer();
      this.callbacks.onWatchElectricTrain?.();
    });
    document.getElementById('btn-go-gidc')?.addEventListener('click', () => {
      this.closeMenuDrawer();
      this.callbacks.onGoGidc?.();
    });
    document.getElementById('btn-watch-metro-bridge')?.addEventListener('click', () => {
      this.closeMenuDrawer();
      this.callbacks.onWatchMetroBridge?.();
    });
    document.getElementById('btn-worker-labels')?.addEventListener('click', () => {
      this.callbacks.onToggleWorkerLabels?.();
    });
    document.getElementById('btn-debug-colliders')?.addEventListener('click', () => {
      this.callbacks.onToggleDebugColliders?.();
    });
    document.getElementById('btn-traffic-density')?.addEventListener('click', () => {
      this.callbacks.onCycleTrafficDensity?.();
    });
    document.getElementById('btn-select-map')?.addEventListener('click', () => {
      this.closeMenuDrawer();
      this.callbacks.onSelectMap?.();
    });
    ['base', 'waterfall', 'watchtower', 'summit'].forEach((key) => {
      document.getElementById(`btn-jg-${key}`)?.addEventListener('click', () => {
        this.closeMenuDrawer();
        this.callbacks.onJungleTeleport?.(key);
      });
    });
    document.getElementById('btn-garage-exit')?.addEventListener('click', () => this.callbacks.onCloseGarage?.());
    this.garageActionBtn?.addEventListener('click', () => {
      this.callbacks.onGarageAction?.(this.garageCategory, this.garageSelectedItem);
    });
    document.getElementById('btn-reset-progress')?.addEventListener('click', () => {
      this.closeMenuDrawer();
      this.resetModalEl?.classList.add('is-open');
    });
    document.getElementById('btn-reset-cancel')?.addEventListener('click', () => {
      this.resetModalEl?.classList.remove('is-open');
    });
    document.getElementById('btn-reset-yes')?.addEventListener('click', () => {
      this.resetModalEl?.classList.remove('is-open');
      this.callbacks.onResetAllProgress?.();
    });
    this.resetModalEl?.addEventListener('click', (e) => {
      if (e.target === this.resetModalEl) this.resetModalEl.classList.remove('is-open');
    });
    // Prevent touch-drag / mouse-drag inside Garage UI from orbiting the 3D camera underneath!
    if (this.garagePanelEl) {
      ['pointerdown', 'pointermove', 'touchstart', 'touchmove', 'wheel'].forEach((evtName) => {
        this.garagePanelEl.addEventListener(evtName, (e) => e.stopPropagation(), { passive: true });
      });
    }
    document.getElementById('btn-switch-car')?.addEventListener('click', () => this.toggleCarModal());
    document.getElementById('btn-close-modal')?.addEventListener('click', () => this.closeCarModal());
    this.modal?.addEventListener('click', (e) => {
      if (e.target === this.modal) this.closeCarModal();
    });
    document.getElementById('btn-cam')?.addEventListener('click', () => this.callbacks.onCycleCamera());
    document.getElementById('btn-day')?.addEventListener('click', () => this.callbacks.onToggleDayNight());
    this.lightsBtn?.addEventListener('click', () => this.callbacks.onToggleHeadlights?.());
    this.weatherBtn?.addEventListener('click', () => this.callbacks.onToggleWeather?.());
    document.getElementById('btn-qual')?.addEventListener('click', () => this.callbacks.onToggleQuality());
    document.getElementById('btn-fps-cap')?.addEventListener('click', () => this.callbacks.onToggleFpsCap?.());
    document.getElementById('btn-show-fps')?.addEventListener('click', () => this.callbacks.onToggleShowFps?.());
    this.soundBtn?.addEventListener('click', () => this.callbacks.onToggleMute());
    ['garden', 'beach', 'gam', 'market', 'toll', 'ghat', 'river', 'ring', 'airport', 'ships', 'cricket', 'tennis'].forEach((id) => {
      document.getElementById(`btn-sc-${id}`)?.addEventListener('click', () => {
        this.callbacks.onShortcut?.(id);
        this.closeMenuDrawer?.();
      });
    });
    document.getElementById('btn-reset')?.addEventListener('click', () => this.callbacks.onResetCar());

    // Mobile-friendly Fullscreen toggle (hides browser bar & requests landscape lock on Android/Chrome)
    const fsBtn = document.getElementById('btn-fullscreen');
    const fsEnterIcon = document.getElementById('icon-fs-enter');
    const fsExitIcon = document.getElementById('icon-fs-exit');
    const fsLabel = document.getElementById('btn-fs-label');
    const syncFsState = () => {
      const isFs = !!(document.fullscreenElement || document.webkitFullscreenElement);
      if (fsEnterIcon) fsEnterIcon.style.display = isFs ? 'none' : '';
      if (fsExitIcon) fsExitIcon.style.display = isFs ? '' : 'none';
      if (fsLabel) fsLabel.textContent = isFs ? 'Exit' : 'Full';
      fsBtn?.classList.toggle('is-active', isFs);
      fsBtn?.setAttribute('aria-pressed', String(isFs));
    };
    fsBtn?.addEventListener('click', async () => {
      const isFs = !!(document.fullscreenElement || document.webkitFullscreenElement);
      try {
        if (!isFs) {
          const el = document.documentElement;
          if (el.requestFullscreen) await el.requestFullscreen({ navigationUI: 'hide' });
          else if (el.webkitRequestFullscreen) el.webkitRequestFullscreen();
          screen.orientation?.lock?.('landscape').catch(() => {});
        } else {
          if (document.exitFullscreen) await document.exitFullscreen();
          else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
          screen.orientation?.unlock?.();
        }
      } catch {
        // Ignore browser rejections (e.g. embedded preview or unsupported iOS fullscreen API)
      }
      syncFsState();
    });
    document.addEventListener('fullscreenchange', syncFsState);
    document.addEventListener('webkitfullscreenchange', syncFsState);
    syncFsState();

    this.menuToggleBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.toggleMenuDrawer();
    });
    document.addEventListener('click', (e) => {
      if (!this.menuDrawer?.classList.contains('is-open')) return;
      if (!e.target?.closest?.('.hud-menu-wrap')) this.closeMenuDrawer();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') this.closeMenuDrawer();
    });
  }

  toggleMenuDrawer() {
    if (!this.menuDrawer) return;
    const isOpen = this.menuDrawer.classList.toggle('is-open');
    this.menuToggleBtn?.classList.toggle('is-open', isOpen);
    this.menuToggleBtn?.setAttribute('aria-expanded', String(isOpen));
    this.menuDrawer.setAttribute('aria-hidden', String(!isOpen));
  }

  closeMenuDrawer() {
    this.menuDrawer?.classList.remove('is-open');
    this.menuToggleBtn?.classList.remove('is-open');
    this.menuToggleBtn?.setAttribute('aria-expanded', 'false');
    this.menuDrawer?.setAttribute('aria-hidden', 'true');
  }

  toggleMapModal() {
    this.closeMenuDrawer();
    this.modal?.classList.remove('is-open');
    this.mapModal?.classList.toggle('is-open');
  }

  closeMapModal() {
    this.mapModal?.classList.remove('is-open');
  }

  toggleCarModal() {
    this.closeMenuDrawer();
    this.mapModal?.classList.remove('is-open');
    this.modal?.classList.toggle('is-open');
  }

  closeCarModal() {
    this.modal?.classList.remove('is-open');
  }

  setWaypoint(dest) {
    this.activeWaypoint = dest;
    this.activeRoute = null;
    this.gpsBanner?.classList.toggle('is-visible', !!dest);
    if (dest && this.gpsName) this.gpsName.textContent = `📍 ${dest.name}`;
    this.destListEl?.querySelectorAll('.dest-item').forEach((el) => {
      el.classList.toggle('is-active', !!dest && el.dataset.destId === dest.id);
    });
  }

  setActiveVehicle(spec) {
    if (this.carLabelEl) this.carLabelEl.textContent = spec.name;
    if (this.enterCarNameEl) this.enterCarNameEl.textContent = spec.name;
    this.carList?.querySelectorAll('.car-card').forEach((el) => {
      el.classList.toggle('is-selected', el.dataset.vehicleId === spec.id);
    });
  }

  setOnFootMode(onFoot) {
    if (this.exitLabelEl) this.exitLabelEl.textContent = onFoot ? 'Enter Car' : 'Exit Car';
    if (this.touchExitBtnEl) this.touchExitBtnEl.textContent = onFoot ? 'CAR' : 'EXIT';
    if (this.gasBtnEl) this.gasBtnEl.textContent = onFoot ? 'WALK' : 'GAS';
    if (this.brakeBtnEl) this.brakeBtnEl.textContent = onFoot ? 'BACK' : 'BRK';
    if (this.driftBtnEl) this.driftBtnEl.textContent = onFoot ? 'RUN' : 'DRIFT';
    if (this.nosBtnEl) this.nosBtnEl.style.display = onFoot ? 'none' : '';
    if (!onFoot) this.enterPromptEl?.classList.remove('is-visible');
  }

  setCameraLabel(label) { if (this.camLabelEl) this.camLabelEl.textContent = label; }
  setDayLabel(isNight) { if (this.dayLabelEl) this.dayLabelEl.textContent = isNight ? 'Night' : 'Day'; }
  setTimeLabel(mode) {
    if (!this.dayLabelEl) return;
    const labels = { day: 'Day', sunset: 'Sunset', night: 'Night', auto: 'Auto' };
    this.dayLabelEl.textContent = labels[mode] || 'Day';
  }
  setLightsState(isOn, label = 'Auto') {
    this.lightsBtn?.classList.toggle('is-on', !!isOn);
    if (this.lightsLabelEl) this.lightsLabelEl.textContent = label;
  }
  setWeatherState(isRain) {
    this.weatherBtn?.classList.toggle('is-rain', !!isRain);
    if (this.weatherLabelEl) this.weatherLabelEl.textContent = isRain ? 'Rain' : 'Clear';
  }
  setQualityLabel(mode, effective = mode) {
    if (!this.qualLabelEl) return;
    const cap = (s) => s ? s.charAt(0).toUpperCase() + s.slice(1) : 'Auto';
    this.qualLabelEl.textContent = mode === 'auto' ? `Auto (${cap(effective)})` : `Graphics: ${cap(mode)}`;
  }
  setFpsCapLabel(cap) {
    if (this.fpsCapLabelEl) this.fpsCapLabelEl.textContent = cap === 30 ? 'FPS Cap: 30 (Cool)' : 'FPS Cap: 60';
  }
  setShowFpsState(on) {
    if (this.showFpsLabelEl) this.showFpsLabelEl.textContent = on ? 'Show FPS: ON' : 'Show FPS: OFF';
    if (this.perfBadgeEl) this.perfBadgeEl.style.display = on ? 'block' : 'none';
  }
  updatePerfBadge(text) {
    if (this.perfBadgeEl && this.perfBadgeEl.textContent !== text) this.perfBadgeEl.textContent = text;
  }
  setMutedState(muted) {
    this.soundBtn?.classList.toggle('is-muted', muted);
    if (this.soundOnIcon) this.soundOnIcon.style.display = muted ? 'none' : '';
    if (this.soundOffIcon) this.soundOffIcon.style.display = muted ? '' : 'none';
    const label = document.getElementById('btn-sound-label');
    if (label) label.textContent = muted ? 'Muted' : 'SFX';
  }

  getLandmarkGlyph(id) {
    const map = {
      beach: '⛱',
      gamHome: '⌂',
      petrol: 'F',
      dhabaE: 'D',
      dhabaW: 'D',
      repair: 'R',
      repairHw: 'R',
      toll: 'T',
      station: 'S',
      busStand: 'B',
      city: 'M',
      market: '₹',
      talav: '≈',
      riverGhat: '≈',
      bridge: 'P',
      village: 'G',
      fort: 'K',
      statue: 'O',
      airport: 'A',
      cricket: 'C',
      tennis: 'T',
      flowerGarden: '✿',
      outerRing: 'O',
      ghat: '▲',
    };
    return map[id] || '•';
  }

  setActiveMap(mapId = 'vyara', jungleData = null) {
    this.activeMapId = mapId;
    this.jungleMapData = jungleData;
    const btnTxt = document.getElementById('btn-select-map-text');
    if (btnTxt) btnTxt.textContent = mapId === 'jungle' ? 'Select Map: Jungle Hills' : 'Select Map: Vyara City';
    const jgGrp = document.getElementById('jungle-teleport-group');
    if (jgGrp) jgGrp.style.display = mapId === 'jungle' ? 'flex' : 'none';
    // Toggle Vyara-only quick jump buttons cleanly (Worker Labels stays available on BOTH maps!)
    ['vyara-shortcuts-group', 'btn-go-garage', 'btn-watch-train', 'btn-go-gidc', 'btn-watch-metro-bridge', 'btn-traffic-density'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.style.display = mapId === 'jungle' ? 'none' : '';
    });
  }

  drawJungleRadarOverlay(ctx, sz, activeX, activeZ, activeYaw) {
    const half = sz * 0.5;
    const jd = this.jungleMapData;
    ctx.clearRect(0, 0, sz, sz);
    ctx.save();
    ctx.beginPath();
    ctx.arc(half, half, half, 0, Math.PI * 2);
    ctx.clip();

    // Rich forested green topographic backdrop + concentric elevation contour rings
    ctx.fillStyle = '#14311e';
    ctx.fillRect(0, 0, sz, sz);
    const scale = sz / 560;
    const toR = (wx, wz) => ({ rx: half + (wx - activeX) * scale * 1.45, ry: half + (wz - activeZ) * scale * 1.45 });

    // Elevation contours around Summit (0, -148)
    const sm = toR(0, -148);
    [165, 120, 78, 42].forEach((rad, i) => {
      ctx.fillStyle = i === 3 ? 'rgba(101,163,13,0.28)' : 'rgba(34,197,94,0.11)';
      ctx.strokeStyle = 'rgba(187,247,208,0.22)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(sm.rx, sm.ry, rad * scale * 1.45, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    });

    // Winding Ghat Road polyline
    if (jd?.roadSamples?.length) {
      ctx.strokeStyle = '#d6d3d1';
      ctx.lineWidth = 5.2;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      for (let i = 0; i < jd.roadSamples.length; i += 3) {
        const pt = toR(jd.roadSamples[i].x, jd.roadSamples[i].z);
        if (i === 0) ctx.moveTo(pt.rx, pt.ry);
        else ctx.lineTo(pt.rx, pt.ry);
      }
      ctx.stroke();
      ctx.strokeStyle = '#374151';
      ctx.lineWidth = 3.2;
      ctx.stroke();
    }

    // Wildlife dots (subtle warm amber; predators orange-red, elephants larger) + nearby paw alert badge within 55m
    let nearestWild = null;
    let nearestWildD = 55;
    if (jd?.animals) {
      for (let i = 0; i < jd.animals.length; i++) {
        const a = jd.animals[i];
        const dw = Math.hypot(a.x - activeX, a.z - activeZ);
        if (dw < nearestWildD) {
          nearestWildD = dw;
          nearestWild = a;
        }
        const pt = toR(a.x, a.z);
        const isPred = a.kind === 'tiger' || a.kind === 'leopard';
        ctx.fillStyle = isPred ? 'rgba(249,115,22,0.92)' : a.kind === 'elephant' ? 'rgba(251,191,36,0.95)' : 'rgba(253,224,71,0.74)';
        ctx.beginPath();
        ctx.arc(pt.rx, pt.ry, a.kind === 'elephant' ? 3.5 : (isPred ? 2.6 : 1.9), 0, Math.PI * 2);
        ctx.fill();
      }
      if (nearestWild) {
        const np = toR(nearestWild.x, nearestWild.z);
        const pulse = 5.5 + Math.sin(performance.now() * 0.008) * 1.6;
        ctx.strokeStyle = 'rgba(251,191,36,0.85)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(np.rx, np.ry, pulse, 0, Math.PI * 2);
        ctx.stroke();

        // Compact wildlife alert badge at top inside radar rim
        ctx.fillStyle = 'rgba(120,53,15,0.88)';
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(half - 24, 8, 48, 13, 6);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#fef08a';
        ctx.font = '800 7.5px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('🐾 WILD', half, 14.8);
      }
    }

    // Remaining golden Wildlife Coins
    if (jd?.coins) {
      ctx.fillStyle = '#fde047';
      for (let i = 0; i < jd.coins.length; i++) {
        const c = jd.coins[i];
        if (c.collected) continue;
        const pt = toR(c.x, c.z);
        ctx.beginPath();
        ctx.arc(pt.rx, pt.ry, 2.3, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Landmark pins: Vyara Exit Gate (green V), Waterfall (blue W), Watchtower (orange T), Summit (gold S)
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 8px system-ui, sans-serif';
    if (jd?.baseExitGate) {
      const p = toR(jd.baseExitGate.x, jd.baseExitGate.z);
      ctx.fillStyle = '#16a34a'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(p.rx, p.ry, 6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.fillText('V', p.rx, p.ry + 0.5);
    }
    if (jd?.waterfall) {
      const p = toR(jd.waterfall.x, jd.waterfall.z);
      ctx.fillStyle = '#0ea5e9'; ctx.beginPath(); ctx.arc(p.rx, p.ry, 6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.fillText('W', p.rx, p.ry + 0.5);
    }
    if (jd?.watchtower) {
      const p = toR(jd.watchtower.x, jd.watchtower.z);
      ctx.fillStyle = '#f59e0b'; ctx.beginPath(); ctx.arc(p.rx, p.ry, 5.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#111827'; ctx.fillText('T', p.rx, p.ry + 0.5);
    }
    ctx.fillStyle = '#facc15';
    ctx.beginPath(); ctx.arc(sm.rx, sm.ry, 6.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#451a03'; ctx.fillText('S', sm.rx, sm.ry + 0.5);

    // Center player arrow
    ctx.save();
    ctx.translate(half, half);
    ctx.rotate(-activeYaw + Math.PI);
    ctx.fillStyle = '#f43f5e';
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, -8);
    ctx.lineTo(5.8, 6.5);
    ctx.lineTo(0, 3.2);
    ctx.lineTo(-5.8, 6.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    ctx.restore();
  }

  // Lightweight zoomed GTA-style GPS Radar: player always centered, arrow rotates with heading,
  // road network scrolls smoothly beneath, nearby landmark badges stay crisp & upright!
  drawRadarOverlay(ctx, staticImg, sz, activeX, activeZ, activeYaw, onFoot, physics, traffic, police = null, missionSystem = null, railwaySystem = null) {
    if (this.activeMapId === 'jungle' && this.jungleMapData) {
      this.drawJungleRadarOverlay(ctx, sz, activeX, activeZ, activeYaw);
      return;
    }
    const half = sz * 0.5;
    const baseSz = this.radarBaseSize;
    const zoom = 2.05; // Tight GTA-style street/highway radar zoom around the player!
    const baseScale = (baseSz * 0.44) / 515; // px per world meter in staticRadar
    const pxPerMeter = baseScale * zoom;

    ctx.clearRect(0, 0, sz, sz);
    ctx.save();
    ctx.beginPath();
    ctx.arc(half, half, half, 0, Math.PI * 2);
    ctx.clip();

    // Subtle dark ocean/radar backdrop outside map bounds
    ctx.fillStyle = '#111a22';
    ctx.fillRect(0, 0, sz, sz);

    // Draw zoomed pre-rendered road/river/rail/town layer centered on player (1 GPU drawImage!)
    const px = baseSz * 0.5 + activeX * baseScale;
    const py = baseSz * 0.5 + activeZ * baseScale;
    ctx.save();
    ctx.translate(half, half);
    ctx.scale(zoom, zoom);
    ctx.translate(-px, -py);
    ctx.drawImage(staticImg, 0, 0);
    ctx.restore();

    // Subtle concentric GPS range ring for crisp radar feel
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(half, half, half * 0.52, 0, Math.PI * 2);
    ctx.stroke();

    const toRadar = (wx, wz) => ({
      rx: half + (wx - activeX) * pxPerMeter,
      ry: half + (wz - activeZ) * pxPerMeter,
    });

    // Glowing purple/cyan road-following GPS route line pointing to active waypoint (or rim indicator if off-radar)
    if (this.activeWaypoint && this.activeRoute?.length >= 2) {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      const trace = () => {
        ctx.beginPath();
        for (let i = 0; i < this.activeRoute.length; i++) {
          const rp = toRadar(this.activeRoute[i].x, this.activeRoute[i].z);
          if (i === 0) ctx.moveTo(rp.rx, rp.ry);
          else ctx.lineTo(rp.rx, rp.ry);
        }
      };
      ctx.strokeStyle = 'rgba(168, 85, 247, 0.72)';
      ctx.lineWidth = 6.2;
      trace();
      ctx.stroke();
      ctx.strokeStyle = '#22d3ee';
      ctx.lineWidth = 2.6;
      trace();
      ctx.stroke();
      ctx.restore();

      const wp = toRadar(this.activeWaypoint.x, this.activeWaypoint.z);
      // Clamp waypoint dot cleanly onto radar rim if farther than zoom radius
      const dx = wp.rx - half;
      const dy = wp.ry - half;
      const dist = Math.hypot(dx, dy);
      const maxR = half - 11;
      const wx = dist > maxR ? half + (dx / dist) * maxR : wp.rx;
      const wy = dist > maxR ? half + (dy / dist) * maxR : wp.ry;
      ctx.fillStyle = '#22d3ee';
      ctx.strokeStyle = '#a855f7';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(wx, wy, 5.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Crisp nearby landmark icon pills (Petrol Pump, Dhaba, Repair, Station, etc.)
    ctx.font = 'bold 8px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < MAP_DESTINATIONS.length; i++) {
      const d = MAP_DESTINATIONS[i];
      const pt = toRadar(d.x, d.z);
      const dist = Math.hypot(pt.rx - half, pt.ry - half);
      if (dist > half + 4) continue;
      ctx.fillStyle = d.color;
      ctx.strokeStyle = 'rgba(12, 16, 22, 0.9)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(pt.rx, pt.ry, 6.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.fillText(this.getLandmarkGlyph(d.id), pt.rx, pt.ry + 0.5);
    }

    // Mission Start Marker badges (T / B / R) when no mission is active, or pulsing target beacon during mission!
    const mTarget = missionSystem?.getActiveTarget?.();
    if (mTarget) {
      const mp = toRadar(mTarget.x, mTarget.z);
      ctx.save();
      ctx.strokeStyle = mTarget.color;
      ctx.lineWidth = 2.8;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(half, half);
      ctx.lineTo(mp.rx, mp.ry);
      ctx.stroke();
      ctx.restore();

      const dx = mp.rx - half;
      const dy = mp.ry - half;
      const dist = Math.hypot(dx, dy);
      const maxR = half - 12;
      const tx = dist > maxR ? half + (dx / dist) * maxR : mp.rx;
      const ty = dist > maxR ? half + (dy / dist) * maxR : mp.ry;
      const pulseR = 6.2 + Math.sin(performance.now() * 0.01) * 1.4;
      ctx.fillStyle = mTarget.color;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(tx, ty, pulseR, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Tiny directional pointer chevron if target lies outside radar range
      if (dist > maxR) {
        const ang = Math.atan2(dy, dx);
        ctx.save();
        ctx.translate(half + (dx / dist) * (half - 4), half + (dy / dist) * (half - 4));
        ctx.rotate(ang);
        ctx.fillStyle = mTarget.color;
        ctx.beginPath();
        ctx.moveTo(4, 0);
        ctx.lineTo(-3, -3.5);
        ctx.lineTo(-3, 3.5);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    } else if (!missionSystem?.active) {
      ctx.font = '900 8.5px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let i = 0; i < MISSIONS.length; i++) {
        const m = MISSIONS[i];
        const pt = toRadar(m.start.x, m.start.z);
        let dx = pt.rx - half;
        let dy = pt.ry - half;
        const dist = Math.hypot(dx, dy);
        const maxR = half - 11;
        // Clamp mission icons cleanly to rim so player always spots all 3 missions!
        const mx = dist > maxR ? half + (dx / dist) * maxR : pt.rx;
        const my = dist > maxR ? half + (dy / dist) * maxR : pt.ry;
        ctx.fillStyle = m.colorCss;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(mx, my, 7.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#0f172a';
        ctx.fillText(m.icon, mx, my + 0.5);
      }
    }

    // Glowing Cyan "G" badge for Vyara Custom Garage (always easy to spot on minimap!)
    const cg = WORLD_CONFIG.landmarks.customGarage;
    if (cg) {
      const gpt = toRadar(cg.markerX, cg.markerZ);
      let gdx = gpt.rx - half;
      let gdy = gpt.ry - half;
      const gd = Math.hypot(gdx, gdy);
      const maxGR = half - 11;
      const gx = gd > maxGR ? half + (gdx / gd) * maxGR : gpt.rx;
      const gy = gd > maxGR ? half + (gdy / gd) * maxGR : gpt.ry;
      ctx.fillStyle = '#06b6d4';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(gx, gy, 7.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#082f49';
      ctx.font = '900 9.5px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('G', gx, gy + 0.5);
    }

    // Yellow hazard triangle markers for nearby Stunt Jump Ramps!
    for (let i = 0; i < STUNT_RAMPS.length; i++) {
      const r = STUNT_RAMPS[i];
      const pt = toRadar(r.x, r.z);
      if (Math.hypot(pt.rx - half, pt.ry - half) > half) continue;
      ctx.fillStyle = '#facc15';
      ctx.strokeStyle = '#111827';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(pt.rx, pt.ry - 5.5);
      ctx.lineTo(pt.rx + 4.8, pt.ry + 4);
      ctx.lineTo(pt.rx - 4.8, pt.ry + 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Bike Parking bay subtle cyan P markers (GIDC, Market, Station)
    const bikeBays = [
      { x: 230, z: -61 },
      { x: 92, z: -80 },
      { x: 98, z: 14 },
    ];
    for (let i = 0; i < bikeBays.length; i++) {
      const pt = toRadar(bikeBays[i].x, bikeBays[i].z);
      if (Math.hypot(pt.rx - half, pt.ry - half) > half) continue;
      ctx.fillStyle = '#0891b2';
      ctx.beginPath();
      ctx.arc(pt.rx, pt.ry, 3.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Moving highway & city traffic dots (cyan=bikes/scooties, yellow=autos, orange=tempos/trucks/tractors, white=cars/SUVs, blue=buses)
    if (traffic && traffic.vehicles) {
      for (let i = 0; i < traffic.vehicles.length; i++) {
        const tv = traffic.vehicles[i];
        if (tv.activeByDensity === false && tv.mode === 'ai') continue;
        const pt = toRadar(tv.x, tv.z);
        if (Math.hypot(pt.rx - half, pt.ry - half) > half) continue;
        if (tv.type === 'bus') {
          ctx.fillStyle = tv.isCommuterBus ? '#38bdf8' : '#fb923c';
          ctx.strokeStyle = '#0f172a';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.arc(pt.rx, pt.ry, 4.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        } else if (tv.type === 'bike' || tv.type === 'scooty' || tv.type === 'sportbike' || tv.type === 'bicycle') {
          ctx.fillStyle = '#22d3ee';
          ctx.beginPath();
          ctx.arc(pt.rx, pt.ry, 2.2, 0, Math.PI * 2);
          ctx.fill();
        } else if (tv.type === 'auto') {
          ctx.fillStyle = '#facc15';
          ctx.beginPath();
          ctx.arc(pt.rx, pt.ry, 2.5, 0, Math.PI * 2);
          ctx.fill();
        } else if (tv.type === 'truck' || tv.type === 'tempo' || tv.type === 'tractor') {
          ctx.fillStyle = '#fb923c';
          ctx.beginPath();
          ctx.arc(pt.rx, pt.ry, 3.1, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = '#f8fafc';
          ctx.beginPath();
          ctx.arc(pt.rx, pt.ry, 2.6, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // Compact Transit Station Icons: Bus Stops, Railway Stations (R), & Metro Stations (M)
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 7.2px system-ui, sans-serif';
    for (let i = 0; i < BUS_STOPS.length; i++) {
      const bs = BUS_STOPS[i];
      const pt = toRadar(bs.x, bs.z);
      if (Math.hypot(pt.rx - half, pt.ry - half) > half) continue;
      ctx.fillStyle = '#ea580c';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.1;
      ctx.fillRect(pt.rx - 4.2, pt.ry - 4.2, 8.4, 8.4);
      ctx.strokeRect(pt.rx - 4.2, pt.ry - 4.2, 8.4, 8.4);
      ctx.fillStyle = '#ffffff';
      ctx.fillText('B', pt.rx, pt.ry + 0.5);
    }
    for (let i = 0; i < RAILWAY_STATIONS.length; i++) {
      const rs = RAILWAY_STATIONS[i];
      const pt = toRadar(rs.trackX, rs.trackZ);
      if (Math.hypot(pt.rx - half, pt.ry - half) > half) continue;
      ctx.fillStyle = '#facc15';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(pt.rx, pt.ry, 5.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#0f172a';
      ctx.fillText('R', pt.rx, pt.ry + 0.5);
    }
    for (let i = 0; i < METRO_STATIONS.length; i++) {
      const ms = METRO_STATIONS[i];
      const pt = toRadar(ms.trackX, ms.trackZ);
      if (Math.hypot(pt.rx - half, pt.ry - half) > half) continue;
      ctx.fillStyle = '#06b6d4';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(pt.rx, pt.ry, 5.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#082f49';
      ctx.fillText('M', pt.rx, pt.ry + 0.5);
    }

    // Live moving Electric Train (rotating orange/red directional arrow!) & Metro Train (cyan 'M') + active Phataks!
    const tState = railwaySystem?.getMapState?.();
    if (tState) {
      if (tState.phataks) {
        const blink = Math.sin(performance.now() * 0.014) >= 0;
        for (let i = 0; i < tState.phataks.length; i++) {
          const ph = tState.phataks[i];
          if (!ph.closed) continue;
          const pp = toRadar(ph.x, ph.z);
          if (Math.hypot(pp.rx - half, pp.ry - half) > half + 4) continue;
          ctx.fillStyle = blink ? '#ef4444' : '#f59e0b';
          ctx.beginPath();
          ctx.arc(pp.rx, pp.ry, 3.6, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      const tp = toRadar(tState.train.x, tState.train.z);
      let tdx = tp.rx - half;
      let tdy = tp.ry - half;
      const td = Math.hypot(tdx, tdy);
      const maxTR = half - 10;
      const tx = td > maxTR ? half + (tdx / td) * maxTR : tp.rx;
      const ty = td > maxTR ? half + (tdy / td) * maxTR : tp.ry;
      ctx.save();
      ctx.translate(tx, ty);
      ctx.rotate(-tState.train.yaw + Math.PI);
      ctx.fillStyle = tState.train.halted ? '#facc15' : '#f97316';
      ctx.strokeStyle = '#991b1b';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(0, -7.8);
      ctx.lineTo(5.6, 5.2);
      ctx.lineTo(0, 2.2);
      ctx.lineTo(-5.6, 5.2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      const mp = toRadar(tState.metro.x, tState.metro.z);
      if (Math.hypot(mp.rx - half, mp.ry - half) <= half + 4) {
        ctx.fillStyle = '#06b6d4';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.arc(mp.rx, mp.ry, 6.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#082f49';
        ctx.font = '900 8px system-ui, sans-serif';
        ctx.fillText('M', mp.rx, mp.ry + 0.5);
      }
    }

    // Live Moving Airplanes & Big Sea Ships on Radar!
    if (this._liveShips?.length) {
      ctx.fillStyle = "#e0f2fe";
      ctx.strokeStyle = "#0369a1";
      ctx.lineWidth = 1.2;
      for (const sh of this._liveShips) {
        const sp = toRadar(sh.x, sh.z);
        if (Math.hypot(sp.rx - half, sp.ry - half) > half - 6) continue;
        ctx.beginPath();
        ctx.arc(sp.rx, sp.ry, 3.0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }
    if (this._livePlanes?.length) {
      for (const pl of this._livePlanes) {
        const pp = toRadar(pl.x, pl.z);
        let dx = pp.rx - half, dy = pp.ry - half;
        const d = Math.hypot(dx, dy);
        const maxR = half - 8;
        if (d > maxR) { dx = (dx / d) * maxR; dy = (dy / d) * maxR; }
        ctx.fillStyle = "#38bdf8";
        ctx.strokeStyle = "#082f49";
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(half + dx, half + dy, 4.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = "#ffffff";
        ctx.font = "900 7px system-ui, sans-serif";
        ctx.fillText("✈", half + dx, half + dy + 0.5);
      }
    }

    // Flashing Red/Blue Police Jeep blips (clamped to radar edge so player sees approach direction!)
    if (false && police && police.stars > 0 && police.units) {
      const redFlash = Math.sin(performance.now() * 0.015) >= 0;
      for (let i = 0; i < police.units.length; i++) {
        const pu = police.units[i];
        if (!pu.active) continue;
        const pt = toRadar(pu.x, pu.z);
        let dx = pt.rx - half;
        let dy = pt.ry - half;
        const d = Math.hypot(dx, dy);
        const maxR = half - 8;
        if (d > maxR) {
          dx = (dx / d) * maxR;
          dy = (dy / d) * maxR;
        }
        ctx.fillStyle = (redFlash !== (i % 2 === 1)) ? '#ef4444' : '#3b82f6';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(half + dx, half + dy, 4.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    // Parked car blip when player is walking on foot
    if (onFoot) {
      const cp = toRadar(physics.x, physics.z);
      ctx.fillStyle = '#38bdf8';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.4;
      ctx.fillRect(cp.rx - 3.5, cp.ry - 3.5, 7, 7);
      ctx.strokeRect(cp.rx - 3.5, cp.ry - 3.5, 7, 7);
    }

    // Center player directional arrow (rotates 360° with heading!)
    ctx.save();
    ctx.translate(half, half);
    ctx.rotate(-activeYaw + Math.PI);
    ctx.fillStyle = onFoot ? '#22c55e' : '#f97316';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(0, -8.5);
    ctx.lineTo(6.2, 6.5);
    ctx.lineTo(0, 3.0);
    ctx.lineTo(-6.2, 6.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.restore(); // end circle clip
  }

  drawDynamicMapOverlay(ctx, staticImg, sz, activeX, activeZ, activeYaw, onFoot, physics, traffic, missionSystem = null, railwaySystem = null) {
    if (this.activeMapId === 'jungle' && this.jungleMapData) {
      const jd = this.jungleMapData;
      ctx.clearRect(0, 0, sz, sz);
      ctx.fillStyle = '#14311e';
      ctx.fillRect(0, 0, sz, sz);
      const scale = sz / 620;
      const toM = (wx, wz) => ({ mx: sz * 0.5 + wx * scale, my: sz * 0.5 + wz * scale });

      // Elevation contours centered around Summit (0, -148)
      const sm = toM(0, -148);
      [215, 160, 108, 62, 30].forEach((rad, i) => {
        ctx.fillStyle = i === 4 ? 'rgba(132,204,22,0.32)' : 'rgba(34,197,94,0.12)';
        ctx.strokeStyle = 'rgba(187,247,208,0.22)';
        ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.arc(sm.mx, sm.my, rad * scale, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      });
      if (jd.roadSamples?.length) {
        ctx.strokeStyle = '#e7e5e4'; ctx.lineWidth = 7.5; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        ctx.beginPath();
        for (let i = 0; i < jd.roadSamples.length; i += 2) {
          const p = toM(jd.roadSamples[i].x, jd.roadSamples[i].z);
          if (i === 0) ctx.moveTo(p.mx, p.my); else ctx.lineTo(p.mx, p.my);
        }
        ctx.stroke();
        ctx.strokeStyle = '#374151'; ctx.lineWidth = 4.6; ctx.stroke();
      }
      if (jd.animals) {
        for (let i = 0; i < jd.animals.length; i++) {
          const a = jd.animals[i];
          const isPred = a.kind === 'tiger' || a.kind === 'leopard';
          ctx.fillStyle = isPred ? 'rgba(249,115,22,0.92)' : a.kind === 'elephant' ? 'rgba(251,191,36,0.95)' : 'rgba(253,224,71,0.78)';
          const p = toM(a.x, a.z);
          ctx.beginPath(); ctx.arc(p.mx, p.my, a.kind === 'elephant' ? 4.4 : (isPred ? 3.2 : 2.6), 0, Math.PI * 2); ctx.fill();
        }
      }
      if (jd.coins) {
        ctx.fillStyle = '#fde047';
        for (let i = 0; i < jd.coins.length; i++) {
          const c = jd.coins[i]; if (c.collected) continue;
          const p = toM(c.x, c.z);
          ctx.beginPath(); ctx.arc(p.mx, p.my, 3.0, 0, Math.PI * 2); ctx.fill();
        }
      }
      ctx.font = 'bold 12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const drawBadge = (wx, wz, bg, fg, ch, lbl) => {
        const p = toM(wx, wz);
        ctx.fillStyle = bg; ctx.beginPath(); ctx.arc(p.mx, p.my, 9.5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = fg; ctx.fillText(ch, p.mx, p.my + 0.5);
        ctx.fillStyle = '#f8fafc'; ctx.fillText(lbl, p.mx, p.my + 18);
      };
      if (jd.baseExitGate) drawBadge(jd.baseExitGate.x, jd.baseExitGate.z, '#16a34a', '#fff', 'V', 'To Vyara');
      if (jd.teleports?.base) drawBadge(jd.teleports.base.x, jd.teleports.base.z, '#15803d', '#fff', 'G', 'Checkpost');
      if (jd.waterfall) drawBadge(jd.waterfall.x, jd.waterfall.z, '#0ea5e9', '#fff', 'W', 'Zarnu Pul');
      if (jd.watchtower) drawBadge(jd.watchtower.x, jd.watchtower.z, '#f59e0b', '#111827', 'T', 'Watchtower');
      drawBadge(0, -148, '#facc15', '#451a03', 'S', 'Summit 920m');

      const pl = toM(activeX, activeZ);
      ctx.save(); ctx.translate(pl.mx, pl.my); ctx.rotate(-activeYaw + Math.PI);
      ctx.fillStyle = '#f43f5e'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(7, 8); ctx.lineTo(0, 4); ctx.lineTo(-7, 8); ctx.closePath();
      ctx.fill(); ctx.stroke(); ctx.restore();
      return;
    }
    ctx.clearRect(0, 0, sz, sz);
    ctx.drawImage(staticImg, 0, 0);
    const toMap = this.getMapConverter(sz);
    const scale = sz / 140;

    // Glowing purple/cyan road-following GPS route line (or mission route)
    const mTarget = missionSystem?.getActiveTarget?.();
    const routeTarget = mTarget || this.activeWaypoint;
    if (routeTarget) {
      const routePts = (!mTarget && this.activeRoute?.length >= 2)
        ? this.activeRoute
        : [{ x: activeX, z: activeZ }, { x: routeTarget.x, z: routeTarget.z }];
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      const trace = () => {
        ctx.beginPath();
        for (let i = 0; i < routePts.length; i++) {
          const rp = toMap(routePts[i].x, routePts[i].z);
          if (i === 0) ctx.moveTo(rp.mx, rp.my);
          else ctx.lineTo(rp.mx, rp.my);
        }
      };
      ctx.strokeStyle = mTarget ? mTarget.color : 'rgba(168, 85, 247, 0.78)';
      ctx.lineWidth = mTarget ? 2.4 * scale : 4.2 * scale;
      if (mTarget) ctx.setLineDash([4 * scale, 4 * scale]);
      trace();
      ctx.stroke();
      if (!mTarget) {
        ctx.strokeStyle = '#22d3ee';
        ctx.lineWidth = 1.9 * scale;
        trace();
        ctx.stroke();
      }
      ctx.restore();

      const p2 = toMap(routeTarget.x, routeTarget.z);
      ctx.fillStyle = mTarget ? mTarget.color : '#22d3ee';
      ctx.strokeStyle = mTarget ? '#ffffff' : '#a855f7';
      ctx.lineWidth = 2.2 * scale * 0.65;
      ctx.beginPath();
      ctx.arc(p2.mx, p2.my, 4.2 * scale * 0.85, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Playable Mission start marker badges on the full map
    if (!missionSystem?.active) {
      ctx.font = `900 ${Math.round(3.6 * scale)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      MISSIONS.forEach((m) => {
        const mm = toMap(m.start.x, m.start.z);
        ctx.fillStyle = m.colorCss;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(mm.mx, mm.my, 3.6 * scale, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#0f172a';
        ctx.fillText(m.icon, mm.mx, mm.my + 0.5);
      });
    }

    // Transit Station icons (Railway R, Metro M, Bus Stops B)
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `900 ${Math.round(2.7 * scale)}px system-ui, sans-serif`;
    BUS_STOPS.forEach((bs) => {
      const m = toMap(bs.x, bs.z);
      ctx.fillStyle = '#ea580c';
      ctx.fillRect(m.mx - 1.6 * scale, m.my - 1.6 * scale, 3.2 * scale, 3.2 * scale);
    });
    RAILWAY_STATIONS.forEach((rs) => {
      const m = toMap(rs.trackX, rs.trackZ);
      ctx.fillStyle = '#facc15';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(m.mx, m.my, 2.4 * scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#0f172a';
      ctx.fillText('R', m.mx, m.my + 0.5);
    });
    METRO_STATIONS.forEach((ms) => {
      const m = toMap(ms.trackX, ms.trackZ);
      ctx.fillStyle = '#06b6d4';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(m.mx, m.my, 2.4 * scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#082f49';
      ctx.fillText('M', m.mx, m.my + 0.5);
    });

    // Bike Parking bays on Full Map (GIDC, Market, Station)
    [
      { x: 230, z: -61, lbl: 'P' },
      { x: 92, z: -80, lbl: 'P' },
      { x: 98, z: 14, lbl: 'P' },
    ].forEach((bp) => {
      const m = toMap(bp.x, bp.z);
      ctx.fillStyle = '#0891b2';
      ctx.strokeStyle = '#cffafe';
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.arc(m.mx, m.my, 2.2 * scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.fillText(bp.lbl, m.mx, m.my + 0.4);
    });

    // Moving NH-53 & City traffic dots (cyan=bikes/scooties, yellow=autos, orange=tempos/trucks/tractors, white=cars/SUVs, blue=buses)
    if (traffic && traffic.vehicles) {
      for (let i = 0; i < traffic.vehicles.length; i++) {
        const tv = traffic.vehicles[i];
        if (tv.activeByDensity === false && tv.mode === 'ai') continue;
        const tm = toMap(tv.x, tv.z);
        if (tv.type === 'bus') {
          ctx.fillStyle = tv.isCommuterBus ? '#38bdf8' : '#fb923c';
          ctx.strokeStyle = '#0f172a';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(tm.mx, tm.my, 2.8 * scale, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        } else if (tv.type === 'bike' || tv.type === 'scooty' || tv.type === 'sportbike' || tv.type === 'bicycle') {
          ctx.fillStyle = '#22d3ee';
          ctx.beginPath();
          ctx.arc(tm.mx, tm.my, 1.7 * scale, 0, Math.PI * 2);
          ctx.fill();
        } else if (tv.type === 'auto') {
          ctx.fillStyle = '#facc15';
          ctx.beginPath();
          ctx.arc(tm.mx, tm.my, 1.9 * scale, 0, Math.PI * 2);
          ctx.fill();
        } else if (tv.type === 'truck' || tv.type === 'tempo' || tv.type === 'tractor') {
          ctx.fillStyle = '#fb923c';
          ctx.beginPath();
          ctx.arc(tm.mx, tm.my, 2.4 * scale, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = '#f8fafc';
          ctx.beginPath();
          ctx.arc(tm.mx, tm.my, 2.0 * scale, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // Live moving Electric Train (rotating orange/red directional arrow!) & Elevated Metro Train dot on Full Map!
    const tState = railwaySystem?.getMapState?.();
    if (tState) {
      if (tState.phataks) {
        const blink = Math.sin(performance.now() * 0.014) >= 0;
        for (let i = 0; i < tState.phataks.length; i++) {
          const ph = tState.phataks[i];
          if (!ph.closed) continue;
          const pp = toMap(ph.x, ph.z);
          ctx.fillStyle = blink ? '#ef4444' : '#f59e0b';
          ctx.beginPath();
          ctx.arc(pp.mx, pp.my, 1.8 * scale, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      const tp = toMap(tState.train.x, tState.train.z);
      ctx.save();
      ctx.translate(tp.mx, tp.my);
      ctx.rotate(-tState.train.yaw + Math.PI);
      ctx.fillStyle = tState.train.halted ? '#facc15' : '#f97316';
      ctx.strokeStyle = '#991b1b';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(0, -3.6 * scale);
      ctx.lineTo(2.6 * scale, 2.4 * scale);
      ctx.lineTo(0, 1.0 * scale);
      ctx.lineTo(-2.6 * scale, 2.4 * scale);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      const mp = toMap(tState.metro.x, tState.metro.z);
      ctx.fillStyle = '#22d3ee';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.arc(mp.mx, mp.my, 2.5 * scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Parked car pin when player is on foot
    if (onFoot) {
      const cm = toMap(physics.x, physics.z);
      ctx.fillStyle = '#38bdf8';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.2;
      const bs = 3.0 * scale;
      ctx.fillRect(cm.mx - bs, cm.my - bs, bs * 2, bs * 2);
      ctx.strokeRect(cm.mx - bs, cm.my - bs, bs * 2, bs * 2);
    }

    // Player directional arrow
    const pm = toMap(activeX, activeZ);
    ctx.save();
    ctx.translate(pm.mx, pm.my);
    ctx.rotate(-activeYaw + Math.PI);
    ctx.fillStyle = onFoot ? '#22c55e' : '#f97316';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, -6.5 * scale * 0.72);
    ctx.lineTo(4.8 * scale * 0.72, 5.2 * scale * 0.72);
    ctx.lineTo(0, 2.5 * scale * 0.72);
    ctx.lineTo(-4.8 * scale * 0.72, 5.2 * scale * 0.72);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  setCash(amount, delta = 0) {
    if (this.cashAmountEl) {
      this.cashAmountEl.textContent = formatINR(amount);
    }
    if (delta !== 0 && this.cashWalletEl && this.cashDeltaEl) {
      const isSpend = delta < 0;
      this.cashDeltaEl.textContent = isSpend ? `-${formatINR(Math.abs(delta))}` : `+${formatINR(delta)}`;
      this.cashDeltaEl.classList.toggle('is-spend', isSpend);
      this.cashWalletEl.classList.add('is-bump');
      this.cashDeltaEl.classList.add('is-visible');
      if (this.cashDeltaTimer) clearTimeout(this.cashDeltaTimer);
      this.cashDeltaTimer = setTimeout(() => {
        this.cashWalletEl?.classList.remove('is-bump');
        this.cashDeltaEl?.classList.remove('is-visible', 'is-spend');
      }, 2100);
    }
  }

  setGaragePromptVisible(visible) {
    this.garagePromptEl?.classList.toggle('is-visible', !!visible);
  }

  openGarageUI(carName, equipped, unlocked, rupees) {
    document.body.classList.add('in-garage');
    this.garagePanelEl?.classList.add('is-open');
    this.garagePanelEl?.setAttribute('aria-hidden', 'false');
    if (this.garageCarNameEl) this.garageCarNameEl.textContent = carName;
    this.garageCategory = 'paint';
    this.garageSelectedItem = equipped.paint || 'stock';
    this.showGarageNotice('');
    this.renderGarageUI(equipped, unlocked, rupees);
  }

  closeGarageUI() {
    document.body.classList.remove('in-garage');
    this.garagePanelEl?.classList.remove('is-open', 'is-buy-flash');
    this.garagePanelEl?.setAttribute('aria-hidden', 'true');
    this.showGarageNotice('');
  }

  showGarageNotice(msg, isError = false) {
    if (!this.garageNoticeEl) return;
    this.garageNoticeEl.textContent = msg || '';
    this.garageNoticeEl.classList.toggle('is-error', !!isError);
    if (this.garageNoticeTimer) clearTimeout(this.garageNoticeTimer);
    if (msg) {
      this.garageNoticeTimer = setTimeout(() => {
        if (this.garageNoticeEl) this.garageNoticeEl.textContent = '';
      }, 2400);
    }
  }

  flashGarageConfirm(msg = '✓ Purchased & Equipped!') {
    this.showGarageNotice(msg, false);
    this.garagePanelEl?.classList.remove('is-buy-flash');
    void this.garagePanelEl?.offsetWidth;
    this.garagePanelEl?.classList.add('is-buy-flash');
    if (this.garageFlashTimer) clearTimeout(this.garageFlashTimer);
    this.garageFlashTimer = setTimeout(() => {
      this.garagePanelEl?.classList.remove('is-buy-flash');
    }, 650);
  }

  renderGarageUI(equipped, unlocked, rupees) {
    if (!this.garageTabsEl || !this.garageItemsEl) return;
    const unlockedSet = new Set(unlocked || []);

    this.garageTabsEl.innerHTML = '';
    GARAGE_CATEGORIES.forEach((cat) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `garage-tab${cat.id === this.garageCategory ? ' is-active' : ''}`;
      btn.innerHTML = `<span>${cat.icon}</span><span>${cat.label}</span>`;
      btn.addEventListener('click', () => {
        this.garageCategory = cat.id;
        this.garageSelectedItem = equipped[cat.id] || GARAGE_ITEMS[cat.id][0].id;
        this.showGarageNotice('');
        this.callbacks.onGarageSelectCategory?.(cat.id, this.garageSelectedItem);
        this.renderGarageUI(equipped, unlocked, rupees);
      });
      this.garageTabsEl.appendChild(btn);
    });

    const list = GARAGE_ITEMS[this.garageCategory] || [];
    this.garageItemsEl.innerHTML = '';
    list.forEach((it) => {
      const key = makeItemKey(this.garageCategory, it.id);
      const isOwned = it.price === 0 || unlockedSet.has(key);
      const isEquipped = equipped[this.garageCategory] === it.id;
      const isSelected = this.garageSelectedItem === it.id;

      const card = document.createElement('button');
      card.type = 'button';
      card.className = `garage-item${isSelected ? ' is-selected' : ''}${isEquipped ? ' is-equipped' : ''}`;

      const swatchStyle = (typeof it.swatch === 'string' && (it.swatch.startsWith('#') || it.swatch.startsWith('rgb') || it.swatch.startsWith('linear-')))
        ? `style="background:${it.swatch}"`
        : '';
      const swatchText = swatchStyle ? '' : (it.swatch || '');

      const badgeText = isEquipped ? 'Equipped' : (isOwned ? 'Owned' : formatINR(it.price));
      const badgeCls = isEquipped ? ' is-equipped' : (isOwned ? ' is-owned' : '');

      card.innerHTML = `
        <div class="garage-swatch" ${swatchStyle}>${swatchText}</div>
        <div class="garage-item-name">${it.name}</div>
        <div class="garage-item-badge${badgeCls}">${badgeText}</div>
      `;
      card.addEventListener('click', () => {
        this.garageSelectedItem = it.id;
        this.showGarageNotice('');
        this.callbacks.onGaragePreview?.(this.garageCategory, it.id);
        this.renderGarageUI(equipped, unlocked, rupees);
      });
      this.garageItemsEl.appendChild(card);
    });

    const sel = getGarageItem(this.garageCategory, this.garageSelectedItem);
    if (!sel) return;
    const key = makeItemKey(this.garageCategory, sel.id);
    const isOwned = sel.price === 0 || unlockedSet.has(key);
    const isEquipped = equipped[this.garageCategory] === sel.id;
    const canAfford = rupees >= sel.price;

    if (this.garageSelNameEl) this.garageSelNameEl.textContent = sel.name;
    if (this.garageSelSubEl) {
      this.garageSelSubEl.textContent = isEquipped
        ? 'Equipped on this vehicle'
        : isOwned
          ? 'Unlocked • Tap to equip'
          : (canAfford ? `Previewing live • ${formatINR(sel.price)}` : `Need ${formatINR(sel.price - rupees)} more`);
    }
    if (this.garageActionBtn) {
      this.garageActionBtn.classList.remove('is-buy', 'is-equipped', 'is-locked-cash');
      if (isEquipped) {
        this.garageActionBtn.textContent = 'Equipped';
        this.garageActionBtn.classList.add('is-equipped');
      } else if (isOwned) {
        this.garageActionBtn.textContent = 'Equip';
      } else if (canAfford) {
        this.garageActionBtn.textContent = `Buy ${formatINR(sel.price)}`;
        this.garageActionBtn.classList.add('is-buy');
      } else {
        this.garageActionBtn.textContent = `Need ${formatINR(sel.price - rupees)}`;
        this.garageActionBtn.classList.add('is-locked-cash');
      }
    }
  }

  updateMissionHud(missionSystem, focusPos) {
    if (!this.missionBarEl) return;
    const st = missionSystem?.getHudState?.(focusPos);
    if (!st) {
      this.missionBarEl.classList.remove('is-active', 'is-urgent');
      return;
    }
    this.missionBarEl.classList.add('is-active');
    this.missionBarEl.classList.toggle('is-urgent', st.timeLeft <= 15);
    if (this.missionDotEl) this.missionDotEl.style.background = st.color;
    if (this.missionTextEl) this.missionTextEl.textContent = st.label;
    if (this.missionDistEl) {
      this.missionDistEl.textContent = st.dist >= 1000
        ? `${(st.dist / 1000).toFixed(2)} km`
        : `${Math.round(st.dist)} m`;
    }
    if (this.missionTimerEl) {
      const s = Math.max(0, Math.ceil(st.timeLeft));
      const mm = String(Math.floor(s / 60)).padStart(2, '0');
      const ss = String(s % 60).padStart(2, '0');
      this.missionTimerEl.textContent = `${mm}:${ss}`;
    }
    if (this.missionSafetyEl) {
      if (st.maxCrashes > 0) {
        this.missionSafetyEl.style.display = 'inline-block';
        this.missionSafetyEl.textContent = `♥ ${Math.max(0, st.maxCrashes - st.crashes)}/${st.maxCrashes}`;
      } else {
        this.missionSafetyEl.style.display = 'none';
      }
    }
    // Keep generic GPS banner tucked while mission objective bar is showing
    this.gpsBanner?.classList.remove('is-visible');
  }

  showBanner(title, sub = '', styleClass = '', ms = 2200) {
    if (!this.stuntPopupEl) return;
    this.stuntPopupEl.classList.remove('is-escaped', 'is-wanted-alert', 'is-mission-pass');
    if (styleClass) this.stuntPopupEl.classList.add(styleClass);
    if (this.stuntTitleEl) this.stuntTitleEl.textContent = title;
    if (this.stuntSubEl) this.stuntSubEl.textContent = sub;
    this.stuntPopupEl.classList.add('is-visible');
    if (this.stuntTimer) clearTimeout(this.stuntTimer);
    this.stuntTimer = setTimeout(() => {
      this.stuntPopupEl?.classList.remove('is-visible', 'is-escaped', 'is-wanted-alert', 'is-mission-pass');
    }, ms);
  }

  showStuntPopup(airTime, bonusNitro = 0) {
    this.showBanner(
      'STUNT JUMP!',
      `+${airTime.toFixed(1)}s Air Time${bonusNitro > 0 ? ` • +${bonusNitro}% NOS` : ''}`,
      '',
      2200
    );
  }

  setBustedVisible(visible) {
    this.bustedOverlayEl?.classList.toggle('is-visible', !!visible);
  }

  setPoliceEnabledLabel(enabled) {
    const btn = document.getElementById('btn-police-toggle');
    const lbl = document.getElementById('btn-police-label');
    if (lbl) lbl.textContent = enabled ? 'Police: ON' : 'Police: OFF';
    btn?.classList.toggle('is-police-on', !!enabled);
  }

  setLiveRadarExtras(planes = [], ships = []) {
    this._livePlanes = planes;
    this._liveShips = ships;
  }

  updatePoliceHud() {
    this.wantedHudEl?.classList.remove('is-active', 'is-evading');
    this.minimapWrapEl?.classList.remove('is-wanted');
    for (let i = 0; i < this.wantedStarEls.length; i++) {
      this.wantedStarEls[i].classList.remove('is-lit');
    }
    this.wantedStatusEl?.classList.remove('is-visible', 'is-evading');
  }

  setEnterPrompt(visible, label = '') {
    if (this.enterPromptEl) {
      this.enterPromptEl.classList.toggle('is-visible', !!visible);
    }
    if (label && this.enterCarNameEl) {
      this.enterCarNameEl.textContent = label;
    }
    if (this.touchExitBtnEl && visible) {
      this.touchExitBtnEl.textContent = 'ENTER';
    }
  }

  setRestOverlay(visible, title = null, sub = null) {
    if (title !== null && this.restTitleEl) this.restTitleEl.textContent = title;
    else if (visible && this.restTitleEl) this.restTitleEl.textContent = 'Resting at Home…';
    if (sub !== null && this.restSubEl) this.restSubEl.textContent = sub;
    else if (visible && this.restSubEl) this.restSubEl.textContent = '+6 Hours • Restoring Health, NOS & Saving Game';
    this.restOverlayEl?.classList.toggle('is-visible', !!visible);
  }

  update(physics, player = null, traffic = null, damageTotal = 0, nearRepairBay = false, enterTarget = null, police = null, missionSystem = null, nearSafeHouse = false, railwaySystem = null) {
    this.updatePoliceHud(police);
    const onFoot = !!(player && player.active);
    const speedVal = onFoot ? Math.abs(player.speed) : physics.speed;
    const spStr = String(Math.round(speedVal * 3.6));
    if (this.speedEl && spStr !== this._lastSpeedStr) { this._lastSpeedStr = spStr; this.speedEl.textContent = spStr; }
    const grStr = onFoot ? '🚶' : String(physics.gear);
    if (this.gearEl && grStr !== this._lastGearStr) { this._lastGearStr = grStr; this.gearEl.textContent = grStr; }

    if (enterTarget && onFoot && !nearSafeHouse) {
      this.setEnterPrompt(true, enterTarget.label);
    } else if (this.enterPromptEl) {
      this.enterPromptEl.classList.toggle('is-visible', onFoot && player.nearCar && !nearSafeHouse);
    }
    if (this.repairPromptEl) {
      this.repairPromptEl.classList.toggle('is-visible', nearRepairBay && damageTotal > 0.04 && !nearSafeHouse);
    }
    if (this.homePromptEl) {
      this.homePromptEl.classList.toggle('is-visible', !!nearSafeHouse);
    }
    const oxyVal = onFoot ? (player.oxygen ?? 100) : 100;
    const showOxy = onFoot && (player.swimming || oxyVal < 99.5);
    if (this.oxygenHudEl) {
      this.oxygenHudEl.classList.toggle('is-visible', showOxy);
      this.oxygenHudEl.classList.toggle('is-low', oxyVal < 35);
    }
    if (this.oxygenFillEl) {
      this.oxygenFillEl.style.width = `${Math.max(0, Math.min(100, oxyVal))}%`;
    }
    if (this.oxygenPctEl) {
      this.oxygenPctEl.textContent = `${Math.round(oxyVal)}%`;
    }
    if (this.deepWaterWarnEl) {
      this.deepWaterWarnEl.classList.toggle('is-visible', !!(onFoot && player.deepWarning && !player.drowning));
    }
    if (this.healthFillEl) {
      const pct = Math.max(8, Math.round((1 - damageTotal) * 100));
      this.healthFillEl.style.width = `${pct}%`;
      this.healthFillEl.style.background = damageTotal > 0.6 ? '#ef4444' : damageTotal > 0.25 ? '#f59e0b' : '#10b981';
    }
    if (this.nosFillEl) {
      const nosPct = Math.max(0, Math.min(100, Math.round(physics.nitro ?? 100)));
      this.nosFillEl.style.width = `${nosPct}%`;
    }
    if (this.nosBarEl) {
      this.nosBarEl.classList.toggle('is-firing', !!(physics.nitroActive && !onFoot));
    }

    if (this.rpmArc) {
      const arcNorm = onFoot ? Math.min(1, speedVal / 9.5) : Math.min(1, physics.rpmNorm);
      this.rpmArc.style.strokeDashoffset = String(this.arcLength * (1 - arcNorm));
      this.rpmArc.style.stroke = (!onFoot && physics.rpmNorm > 0.84) ? '#ef4444' : onFoot ? '#22c55e' : '#f59e0b';
    }

    const activeX = onFoot ? player.x : physics.x;
    const activeZ = onFoot ? player.z : physics.z;
    const activeYaw = onFoot ? player.yaw : physics.yaw;
    this.updateMissionHud(missionSystem, { x: activeX, z: activeZ });

    // Smart zone label in surface pill!
    if (this.surfaceEl) {
      if (this.activeMapId === 'jungle' && this.jungleMapData) {
        const jd = this.jungleMapData;
        if (Math.hypot(activeX, activeZ + 148) < 28) {
          this.surfaceEl.textContent = 'Summit 920m • Viewpoint';
        } else if (jd.waterfall && Math.hypot(activeX - jd.waterfall.x, activeZ - jd.waterfall.z) < 26) {
          this.surfaceEl.textContent = 'Zarnu Pul • Waterfall';
        } else if (jd.watchtower && Math.hypot(activeX - jd.watchtower.x, activeZ - jd.watchtower.z) < 24) {
          this.surfaceEl.textContent = 'Mid-Hill Watchtower';
        } else if (jd.teleports?.base && Math.hypot(activeX - jd.teleports.base.x, activeZ - jd.teleports.base.z) < 26) {
          this.surfaceEl.textContent = 'Forest Checkpost';
        } else {
          this.surfaceEl.textContent = 'Jungle Hill Sanctuary';
        }
      } else {
      const gam = WORLD_CONFIG.landmarks.gam;
      const fg = WORLD_CONFIG.landmarks.flowerGarden;
      const ap = WORLD_CONFIG.landmarks.airport;
      const inGam = gam && Math.hypot(activeX - gam.x, activeZ - gam.z) < 48;
      const inBeach = activeZ < -262 && Math.abs(activeX) < 310;
      const inGarden = fg && Math.max(Math.abs(activeX - fg.x), Math.abs(activeZ - fg.z)) < 46;
      const inAirport = ap && Math.abs(activeX - ap.x) < 190 && activeZ > 370 && activeZ < 476;
      const inCricket = Math.hypot(activeX - 280, activeZ - 280) < 34;
      const inTennis = Math.hypot(activeX - 424, activeZ - 74) < 18;
      if (inCricket) {
        this.surfaceEl.textContent = 'Vyara Cricket Ground';
      } else if (inTennis) {
        this.surfaceEl.textContent = 'Garden Tennis Court';
      } else if (inAirport) {
        this.surfaceEl.textContent = 'Vyara Regional Airport';
      } else if (inGarden) {
        this.surfaceEl.textContent = 'Vyara Flower Garden (Ful Baug)';
      } else if (inGam) {
        this.surfaceEl.textContent = nearSafeHouse ? 'My Home • Safe House' : 'Peaceful Gam (Village)';
      } else if (inBeach) {
        this.surfaceEl.textContent = activeZ < -314 ? 'Arabian Sea Surf' : 'Sea Beach Coast';
      } else if (onFoot) {
        this.surfaceEl.textContent = player.nearCar ? 'On Foot • Near Car' : 'On Foot • Exploring';
      } else {
        const { village, market, city, bridge, banyanPond, repairCity, repairHighway, riverGhat, station, busStand, statueCircle, vyaraFort, ghatViewpoint, customGarage } = WORLD_CONFIG.landmarks;
        let label = null;
        if (customGarage && Math.hypot(activeX - customGarage.markerX, activeZ - customGarage.markerZ) < 11) {
          label = 'Vyara Custom Garage';
        } else if (ghatViewpoint && Math.hypot(activeX - ghatViewpoint.x, activeZ - ghatViewpoint.z) < 24) {
          label = 'Saputara Viewpoint';
        } else if (Math.hypot(activeX - repairCity.x, activeZ - repairCity.z) < 8 || Math.hypot(activeX - repairHighway.x, activeZ - repairHighway.z) < 9) {
          label = 'Car Repair Shop';
        } else if (Math.hypot(activeX - station.x, activeZ - station.z) < 28) label = 'Vyara Railway Station';
        else if (Math.hypot(activeX - busStand.x, activeZ - busStand.z) < 16) label = 'Vyara Old Bus Stand';
        else if (Math.hypot(activeX - statueCircle.x, activeZ - statueCircle.z) < 22) label = 'Statue Circle (Tadkuva)';
        else if (Math.hypot(activeX - vyaraFort.x, activeZ - vyaraFort.z) < 22) label = 'Vyara Fort (Kanpura)';
        else if (Math.hypot(activeX - riverGhat.x, activeZ - riverGhat.z) < 22) label = 'Vyara River Front';
        else if (Math.hypot(activeX - city.x, activeZ - city.z) < 42) label = 'Sai Mall & Tower Rd';
        else if (Math.hypot(activeX - market.x, activeZ - market.z) < 30) label = 'Surti & DNC Market';
        else if (Math.hypot(activeX - village.x, activeZ - village.z) < 34) label = 'Kanpura Gaam';
        else if (Math.hypot(activeX - bridge.x, activeZ - bridge.z) < 26) label = 'Nadi Pull (Bridge)';
        else if (Math.hypot(activeX - banyanPond.x, activeZ - banyanPond.z) < 36) label = 'Vyara Lake (Talav)';
        if (!label) {
          const map = { asphalt: 'Vyara NH-53', ghat: 'Saputara Ghat Rd', dirt: 'Red Dirt Trail', grass: 'Tapi Plains' };
          label = map[physics.surface] || 'Off-Road';
        }
        this.surfaceEl.textContent = label;
      }
      }
    }

    // Update live road-aware GPS route, compact distance (m/km) & directional arrow toward next waypoint!
    if (this.activeWaypoint && !missionSystem?.active) {
      this.activeRoute = computeGpsRoute(activeX, activeZ, this.activeWaypoint.x, this.activeWaypoint.z);
      const routeDist = getRouteDistance(this.activeRoute, activeX, activeZ);
      const steerPt = getGpsSteerTarget(this.activeRoute, activeX, activeZ) || this.activeWaypoint;
      if (this.gpsDist) { const _gd = formatGpsDistance(routeDist); if (_gd !== this._lastGpsDistStr) { this._lastGpsDistStr = _gd; this.gpsDist.textContent = _gd; } }
      const dx = steerPt.x - activeX;
      const dz = steerPt.z - activeZ;
      const targetAng = Math.atan2(dx, dz);
      const rel = targetAng - activeYaw;
      if (this.gpsArrow) {
        this.gpsArrow.style.transform = `rotate(${(-rel * 180) / Math.PI}deg)`;
      }
    } else {
      this.activeRoute = null;
    }

    if (this.headingEl) {
      let deg = (Math.atan2(Math.sin(activeYaw), -Math.cos(activeYaw)) * 180) / Math.PI;
      deg = ((deg % 360) + 360) % 360;
      const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
      const _hd = dirs[Math.round(deg / 45) % 8]; if (_hd !== this._lastHeadingStr) { this._lastHeadingStr = _hd; this.headingEl.textContent = _hd; }
    }

    // Throttle compact GPS radar redraw to ~11 Hz (every ~88ms) instead of 60 Hz for Adreno 619 CPU/GPU savings!
    const _nowHud = performance.now();
    if (this.mapCtx && this.staticRadar && (_nowHud - this._lastRadarMs >= 88)) {
      this._lastRadarMs = _nowHud;
      this.drawRadarOverlay(this.mapCtx, this.staticRadar, 168, activeX, activeZ, activeYaw, onFoot, physics, traffic, police, missionSystem, railwaySystem);
    }

    // Update Full-Screen Interactive Map & live distances when open
    if (this.mapModal?.classList.contains('is-open') && this.fullMapCtx && this.staticFull) {
      this.drawDynamicMapOverlay(this.fullMapCtx, this.staticFull, 440, activeX, activeZ, activeYaw, onFoot, physics, traffic, missionSystem, railwaySystem);
      this.destListEl?.querySelectorAll('.dest-item').forEach((row) => {
        if (row.dataset.missionId) {
          const m = MISSIONS.find((x) => x.id === row.dataset.missionId);
          if (m) {
            const span = row.querySelector('.mission-list-dist');
            if (span) span.textContent = `${Math.round(Math.hypot(m.start.x - activeX, m.start.z - activeZ))} m away`;
          }
          return;
        }
        const dest = MAP_DESTINATIONS.find((d) => d.id === row.dataset.destId);
        if (dest) {
          const span = row.querySelector('.dest-dist');
          if (span) span.textContent = `${Math.round(Math.hypot(dest.x - activeX, dest.z - activeZ))} m away`;
        }
      });
    }
  }
}

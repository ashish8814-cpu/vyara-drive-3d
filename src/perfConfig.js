// Shared Performance Configuration & Presets tuned for POCO X4 Pro 5G
// (Snapdragon 695 5G, Adreno 619 GPU, 1080x2400 120Hz AMOLED, Android WebView)
import * as THREE from 'three';

export const DEBUG_PERF = false;

export const STORAGE_KEYS = {
  gfxMode: 'vyara_gfx_mode',   // 'auto' | 'low' | 'balanced' | 'high'
  fpsCap: 'vyara_fps_cap',     // '60' | '30'
  showFps: 'vyara_show_fps',   // '0' | '1'
};

export function isTouchMobileDevice() {
  if (typeof window === 'undefined') return false;
  const coarse = window.matchMedia?.('(pointer: coarse)')?.matches;
  const touchPts = (navigator?.maxTouchPoints || 0) > 0;
  const uaMobile = /Android|iPhone|iPad|iPod|Mobile|wv/i.test(navigator?.userAgent || '');
  return !!(coarse || uaMobile || (touchPts && window.innerWidth <= 1100));
}

export const PERF_PRESETS = {
  low: {
    id: 'low',
    label: 'Low',
    dprCap: 0.85,
    dprFloor: 0.8,
    antialias: false,
    shadowsEnabled: false,
    shadowSize: 512,
    shadowFrustum: 28,
    anisotropy: 1,
    trafficCount: 14,
    jungleTrees: 320,
    particleScale: 0.4,
    npcVisDist: 75,
    npcAnimTier1Dist: 22,
    npcAnimTier2Dist: 40,
    sportsVisDist: 85,
    sportsAnimDist: 55,
    rainEnabled: false,
    blobShadow: true,
    maxMixerTier1: 6,
    maxMixerTier2: 4,
  },
  balanced: {
    id: 'balanced',
    label: 'Balanced',
    dprCap: 1.15,
    dprFloor: 0.8,
    antialias: false,
    shadowsEnabled: true,
    shadowSize: 1024,
    shadowFrustum: 38,
    anisotropy: 1,
    trafficCount: 22,
    jungleTrees: 520,
    particleScale: 0.72,
    npcVisDist: 92,
    npcAnimTier1Dist: 28,
    npcAnimTier2Dist: 55,
    sportsVisDist: 115,
    sportsAnimDist: 75,
    rainEnabled: true,
    blobShadow: true,
    maxMixerTier1: 10,
    maxMixerTier2: 8,
  },
  high: {
    id: 'high',
    label: 'High',
    dprCap: 1.45,
    dprFloor: 0.85,
    antialias: true,
    shadowsEnabled: true,
    shadowSize: 1024,
    shadowFrustum: 52,
    anisotropy: 2,
    trafficCount: 52,
    jungleTrees: 820,
    particleScale: 1.0,
    npcVisDist: 120,
    npcAnimTier1Dist: 30,
    npcAnimTier2Dist: 58,
    sportsVisDist: 140,
    sportsAnimDist: 95,
    rainEnabled: true,
    blobShadow: false,
    maxMixerTier1: 12,
    maxMixerTier2: 8,
  },
};

export function loadSavedGfxMode() {
  try {
    const v = localStorage.getItem(STORAGE_KEYS.gfxMode);
    if (v === 'auto' || v === 'low' || v === 'balanced' || v === 'high') return v;
  } catch {}
  return 'auto';
}

export function saveGfxMode(mode) {
  try { localStorage.setItem(STORAGE_KEYS.gfxMode, mode); } catch {}
}

export function resolveEffectivePresetId(mode) {
  if (mode === 'low' || mode === 'balanced' || mode === 'high') return mode;
  // Auto defaults to Balanced on Android/touch phones (POCO X4 Pro 5G target) and High on desktop!
  return isTouchMobileDevice() ? 'balanced' : 'high';
}

export function loadSavedFpsCap() {
  try {
    const v = localStorage.getItem(STORAGE_KEYS.fpsCap);
    if (v === '30') return 30;
  } catch {}
  return 60;
}

export function saveFpsCap(cap) {
  try { localStorage.setItem(STORAGE_KEYS.fpsCap, String(cap === 30 ? 30 : 60)); } catch {}
}

export function loadSavedShowFps() {
  try {
    return localStorage.getItem(STORAGE_KEYS.showFps) === '1';
  } catch {}
  return false;
}

export function saveShowFps(on) {
  try { localStorage.setItem(STORAGE_KEYS.showFps, on ? '1' : '0'); } catch {}
}

export function getInitialAnisotropy() {
  const eff = resolveEffectivePresetId(loadSavedGfxMode());
  return PERF_PRESETS[eff]?.anisotropy ?? 1;
}

// Shared zero-cost additive radial glow sprite texture (replaces expensive real-time PointLights on Adreno!)
let _cachedGlowTex = null;
export function getSharedGlowSpriteTexture() {
  if (_cachedGlowTex) return _cachedGlowTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  g.addColorStop(0, 'rgba(255, 250, 225, 0.95)');
  g.addColorStop(0.28, 'rgba(255, 220, 150, 0.45)');
  g.addColorStop(0.65, 'rgba(255, 190, 100, 0.14)');
  g.addColorStop(1, 'rgba(255, 180, 90, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = false;
  _cachedGlowTex = tex;
  return tex;
}

export function createGlowSprite(colorHex = 0xffdfb0, scale = 12, baseOpacity = 0.0) {
  const mat = new THREE.SpriteMaterial({
    map: getSharedGlowSpriteTexture(),
    color: colorHex,
    transparent: true,
    opacity: baseOpacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(scale, scale, 1);
  sprite.visible = baseOpacity > 0.01;
  return sprite;
}

// Shared oval blob shadow texture (grounds vehicles & NPCs when real-time shadow maps are OFF on Low!)
let _cachedBlobTex = null;
export function getSharedBlobShadowTexture() {
  if (_cachedBlobTex) return _cachedBlobTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 10, 64, 64, 60);
  g.addColorStop(0, 'rgba(0, 0, 0, 0.58)');
  g.addColorStop(0.55, 'rgba(0, 0, 0, 0.30)');
  g.addColorStop(1, 'rgba(0, 0, 0, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.generateMipmaps = false;
  _cachedBlobTex = tex;
  return tex;
}

// Freeze transform matrices on static non-moving world props once after creation
export function freezeStaticHierarchy(rootObj) {
  if (!rootObj) return;
  rootObj.traverse((o) => {
    if (o.isMesh || o.isInstancedMesh) {
      o.updateMatrix();
      o.matrixAutoUpdate = false;
    }
  });
}

// Reusable GLTFLoader + DRACOLoader utility for remote & local .glb player characters and vehicles.
// Supports public CORS-enabled URLs (Three.js Ferrari 458 & Soldier), Draco decompression,
// SkeletonUtils cloning for SkinnedMeshes, auto-scaling, ground alignment, wheel rigging,
// steering wheel rotation, and graceful null fallback if any URL fails.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';

export const REMOTE_MODEL_URLS = {
  ferrari: 'https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/models/gltf/ferrari.glb',
  soldier: 'https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/models/gltf/Soldier.glb',
  michelle: 'https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/models/gltf/Michelle.glb',
  customPlayer: 'https://raw.githubusercontent.com/ashish8814-cpu/my-game-models/main/model.glb',
};

export const LOCAL_MODEL_URLS = {
  player: './models/model.glb',
};

// Preferred offline-first human model resolution chain (Android APK WebView safe — NO .git URLs!)
export const HUMAN_MODEL_SOURCES = [
  { source: 'local', file: 'model.glb', url: './models/model.glb' },
  { source: 'raw_github', file: 'model.glb', url: 'https://raw.githubusercontent.com/ashish8814-cpu/my-game-models/main/model.glb' },
];

const dracoLoader = new DRACOLoader();
// Local offline Draco 1.5.7 decoder bundled in public/draco/gltf/ -> dist/draco/gltf/
dracoLoader.setDecoderPath('./draco/gltf/');

const sharedLoader = new GLTFLoader();
sharedLoader.setCrossOrigin('anonymous');
sharedLoader.setDRACOLoader(dracoLoader);

THREE.Cache.enabled = true;

const modelCache = new Map();
let persistentHumanGLTF = null;
let persistentHumanPromise = null;
let persistentHumanStatus = 'loading';
let persistentHumanInfo = {
  source: 'local',
  file: 'model.glb',
  url: './models/model.glb',
  clips: [],
  boneCount: 0,
  cachePersistent: true,
};
let loggedHumanModelOnce = false;

export function getHumanModelCacheStatus() {
  if (persistentHumanGLTF) return 'glb_cached';
  return persistentHumanStatus;
}

export function getHumanModelLogInfo() {
  return { ...persistentHumanInfo, status: getHumanModelCacheStatus() };
}

export function logHumanModelReady(force = false) {
  if (!persistentHumanGLTF) return;
  if (loggedHumanModelOnce && !force) return;
  loggedHumanModelOnce = true;
  const info = persistentHumanInfo;
  console.info(
    `[HUMAN MODEL] source: ${info.source}, file: ${info.file}, clips: [${info.clips.join(', ')}], boneCount: ${info.boneCount}, cachePersistent: true`
  );
}

function countSkeletonBones(root) {
  const seen = new Set();
  root.traverse((obj) => {
    if (obj.isSkinnedMesh && obj.skeleton?.bones) {
      obj.skeleton.bones.forEach((b) => seen.add(b.uuid));
    } else if (obj.isBone) {
      seen.add(obj.uuid);
    }
  });
  return seen.size;
}

function loadRawGLTFOnce(url) {
  return new Promise((resolve, reject) => {
    sharedLoader.load(
      url,
      (gltf) => resolve(gltf),
      undefined,
      (err) => reject(err)
    );
  });
}

function loadPersistentHumanGLTF() {
  if (persistentHumanGLTF) return Promise.resolve(persistentHumanGLTF);
  if (persistentHumanPromise) return persistentHumanPromise;

  persistentHumanPromise = (async () => {
    const errors = [];
    for (const candidate of HUMAN_MODEL_SOURCES) {
      try {
        const gltf = await loadRawGLTFOnce(candidate.url);
        if (gltf && gltf.scene) {
          gltf.__persistentCache = true;
          // Mark cached template subtrees so map dispose() NEVER frees shared geometries/textures!
          gltf.scene.traverse((obj) => {
            obj.userData.isSharedHumanCache = true;
          });
          const clips = (gltf.animations || []).map((a) => a.name);
          const boneCount = countSkeletonBones(gltf.scene);
          persistentHumanGLTF = gltf;
          persistentHumanStatus = 'glb_cached';
          persistentHumanInfo = {
            source: candidate.source,
            file: candidate.file,
            url: candidate.url,
            clips,
            boneCount,
            cachePersistent: true,
          };
          logHumanModelReady(true);
          return gltf;
        }
      } catch (err) {
        const msg = err?.message || String(err);
        errors.push(`${candidate.url} -> ${msg}`);
        console.warn(`[modelLoader] Failed loading human GLB from ${candidate.url}: ${msg}`);
      }
    }
    persistentHumanStatus = 'procedural_fallback';
    console.error(`[modelLoader] ALL human GLB sources failed! Attempted:\n${errors.join('\n')}`);
    return null;
  })();

  return persistentHumanPromise;
}

function loadRawGLTF(url) {
  if (url === REMOTE_MODEL_URLS.customPlayer || url === LOCAL_MODEL_URLS.player || url === 'human') {
    return loadPersistentHumanGLTF();
  }
  if (!modelCache.has(url)) {
    const promise = new Promise((resolve) => {
      sharedLoader.load(
        url,
        (gltf) => resolve(gltf),
        undefined,
        (err) => {
          console.warn(`[modelLoader] Could not load GLB (${url}):`, err?.message || err);
          resolve(null);
        }
      );
    });
    modelCache.set(url, promise);
  }
  return modelCache.get(url);
}

function tuneMaterialsAndShadows(root, envIntensity = 1.25, opts = {}) {
  const { allowReceiveShadow = true, matteHuman = false } = opts;
  const seen = new Set();
  root.traverse((child) => {
    if (!child.isMesh) return;
    const isInterior = /interior|carpet|leather|steering|nuts|brake|center|centre/.test((child.name || '').toLowerCase());
    // Grounded soft contact shadow disc sits directly beneath the player's feet; skipping 51 extra
    // shadow-pass draw calls & self-shadow PCF sampling keeps on-foot mobile FPS crisp & avoids skin acne.
    child.castShadow = matteHuman ? false : (!isInterior && !child.isSkinnedMesh);
    child.receiveShadow = matteHuman ? false : (allowReceiveShadow && !child.isSkinnedMesh && !isInterior);
    const mats = Array.isArray(child.material) ? child.material : [child.material];
    mats.forEach((mat) => {
      if (!mat || seen.has(mat.uuid)) return;
      seen.add(mat.uuid);
      if (matteHuman) {
        // Ensure realistic daylight color accuracy on skin & fabric textures
        if (mat.map && mat.map.colorSpace !== THREE.SRGBColorSpace) {
          mat.map.colorSpace = THREE.SRGBColorSpace;
          mat.map.needsUpdate = true;
        }
        if (mat.emissiveMap && mat.emissiveMap.colorSpace !== THREE.SRGBColorSpace) {
          mat.emissiveMap.colorSpace = THREE.SRGBColorSpace;
          mat.emissiveMap.needsUpdate = true;
        }
        // Keep hair cards solid & crisp against sky/fog without alpha-sort glitches
        const matName = (mat.name || '').toLowerCase();
        if (/hair/.test(matName)) {
          mat.alphaTest = 0.42;
          mat.transparent = false;
          mat.depthWrite = true;
          mat.side = THREE.DoubleSide;
          if ('metalness' in mat) mat.metalness = 0.0;
          if ('roughness' in mat) mat.roughness = 0.88;
          if ('envMapIntensity' in mat) mat.envMapIntensity = 0.32;
          mat.needsUpdate = true;
          return;
        }
        // Keep skin, clothing, and shoes matte (Avaturn exports metallicFactor: 1 with MR textures!)
        const rawMetal = mat.metalness ?? 0;
        const isTrueAccent = /glass|lens|sunglass|chrome|buckle|watch|ring|eye/.test(matName);
        if (!isTrueAccent) {
          if ('metalness' in mat) mat.metalness = Math.min(rawMetal, 0.02);
          if ('roughness' in mat) mat.roughness = Math.max(mat.roughness ?? 0.72, 0.80);
          if ('specularIntensity' in mat && typeof mat.specularIntensity === 'number') {
            mat.specularIntensity = Math.min(mat.specularIntensity, 0.20);
          }
          if ('envMapIntensity' in mat) mat.envMapIntensity = 0.46;
        } else if ('envMapIntensity' in mat) {
          mat.envMapIntensity = 1.15;
        }
        mat.needsUpdate = true;
      } else if ('envMapIntensity' in mat) {
        const isGlossy = (mat.metalness ?? 0) > 0.35 || (mat.roughness ?? 1) < 0.35 || mat.transparent;
        mat.envMapIntensity = isGlossy ? envIntensity : Math.min(envIntensity, 0.9);
      }
    });
  });
}

function findClip(animations, candidates) {
  if (!animations || !animations.length) return null;
  for (const name of candidates) {
    const exact = animations.find((a) => a.name.toLowerCase() === name);
    if (exact) return exact;
  }
  for (const name of candidates) {
    const partial = animations.find((a) => a.name.toLowerCase().includes(name));
    if (partial) return partial;
  }
  return null;
}

const HUMANOID_BONE_PATTERNS = {
  hips: [/^pelvis$/i, /^hips$/i, /mixamorig.*hips/i, /root.*hips/i],
  spine: [/^spine$/i, /^spine1$/i, /mixamorig.*spine/i, /^torso$/i, /^chest$/i],
  head: [/^head$/i, /mixamorig.*head/i],
  leftHip: [/^lefthip$/i, /^leftupleg$/i, /mixamorig.*leftupleg/i, /thigh[._-]?l/i, /hip[._-]?l/i],
  rightHip: [/^righthip$/i, /^rightupleg$/i, /mixamorig.*rightupleg/i, /thigh[._-]?r/i, /hip[._-]?r/i],
  leftKnee: [/^leftknee$/i, /^leftleg$/i, /mixamorig.*leftleg/i, /shin[._-]?l/i, /calf[._-]?l/i, /knee[._-]?l/i],
  rightKnee: [/^rightknee$/i, /^rightleg$/i, /mixamorig.*rightleg/i, /shin[._-]?r/i, /calf[._-]?r/i, /knee[._-]?r/i],
  // Match upper arm directly — never grab the collarbone (LeftShoulder/RightShoulder) in Avaturn rigs!
  leftShoulder: [/^leftarm$/i, /mixamorig.*leftarm/i, /upperarm[._-]?l/i, /arm[._-]?l/i],
  rightShoulder: [/^rightarm$/i, /mixamorig.*rightarm/i, /upperarm[._-]?r/i, /arm[._-]?r/i],
  leftElbow: [/^leftelbow$/i, /^leftforearm$/i, /mixamorig.*leftforearm/i, /forearm[._-]?l/i, /elbow[._-]?l/i],
  rightElbow: [/^rightelbow$/i, /^rightforearm$/i, /mixamorig.*rightforearm/i, /forearm[._-]?r/i, /elbow[._-]?r/i],
};

function discoverHumanoidBones(root) {
  const bones = {};
  const boneRest = {};
  let isMixamo = false;
  let isAvaturn = false;
  root.traverse((obj) => {
    const n = obj.name || '';
    if (!n) return;
    if (/mixamorig/i.test(n)) isMixamo = true;
    if (/avaturn/i.test(n)) isAvaturn = true;
    for (const key of Object.keys(HUMANOID_BONE_PATTERNS)) {
      if (!bones[key] && matchesAny(n, HUMANOID_BONE_PATTERNS[key])) {
        bones[key] = obj;
        boneRest[key] = {
          pos: obj.position.clone(),
          rot: obj.rotation.clone(),
          quat: obj.quaternion.clone(),
        };
      }
    }
  });
  // Avaturn and Mixamo share identical local bone quaternion axes; only Hips rest space differs (cm Z-up vs m Y-up)
  const useQuatPose = isMixamo || isAvaturn;
  const hipMode = isMixamo ? 'mixamo-cm' : 'humanoid-m';
  return { bones, boneRest, isMixamo, isAvaturn, useQuatPose, hipMode };
}

/**
 * Load a rigged human character GLB (e.g. user's Avaturn model.glb, Mixamo Michelle.glb, or local "/models/player.glb").
 * Uses gltf.scene directly on first mount (SkeletonUtils.clone if reused), auto-scales to targetHeight (1.75m),
 * aligns feet flush at y = 0, enforces matte SRGBColorSpace skin & fabric materials for daylight realism,
 * discovers humanoid skeleton bones with rest quaternions, and binds THREE.AnimationMixer only when genuine
 * walk/run locomotion clips exist (otherwise drives smooth Idle/Walk/Run/Swim quaternion animation).
 */
export async function loadPlayerGLB(url = REMOTE_MODEL_URLS.customPlayer, opts = {}) {
  const {
    targetHeight = 1.75,
    facingOffsetY = 0,
    matteHuman = true,
  } = typeof opts === 'number' ? { targetHeight: opts, facingOffsetY: 0, matteHuman: true } : opts;

  const gltf = await loadRawGLTF(url);
  if (!gltf || !gltf.scene) return null;

  // Always clone from cached template so gltf.scene stays pristine for NPC SkeletonUtils cloning!
  const scene = SkeletonUtils.clone(gltf.scene);
  tuneMaterialsAndShadows(scene, 0.42, { allowReceiveShadow: true, matteHuman });

  const oriented = new THREE.Group();
  oriented.name = 'PlayerGLBOriented';
  oriented.rotation.y = facingOffsetY;
  oriented.add(scene);
  oriented.updateMatrixWorld(true);

  // Measure raw bounds and auto-scale to ~1.75m human height regardless of export units (cm vs m)
  const rawBox = new THREE.Box3().setFromObject(oriented);
  const rawSize = rawBox.getSize(new THREE.Vector3());
  const rawCenter = rawBox.getCenter(new THREE.Vector3());
  const scale = rawSize.y > 0.001 && Number.isFinite(rawSize.y) ? targetHeight / rawSize.y : 1;

  const pivot = new THREE.Group();
  pivot.name = 'PlayerGLBPivot';
  oriented.scale.setScalar(scale);
  oriented.position.set(-rawCenter.x * scale, -rawBox.min.y * scale, -rawCenter.z * scale);
  pivot.add(oriented);

  // Discover humanoid/Mixamo/Avaturn skeleton joints for smooth Idle/Walk/Run/Swim animation
  const { bones, boneRest, isMixamo, isAvaturn, useQuatPose, hipMode } = discoverHumanoidBones(scene);

  // Bind THREE.AnimationMixer only when walk or run locomotion clips exist (preventing idle-only/dance/T-pose locks)
  const animations = gltf.animations || [];
  let mixer = null;
  const actions = { idle: null, walk: null, run: null };

  if (animations.length > 0) {
    const idleClip = findClip(animations, ['idle', 'stand', 'breath']);
    const walkClip = findClip(animations, ['walk', 'locomotion', 'move']);
    const runClip = findClip(animations, ['run', 'sprint', 'jog']);

    if (walkClip || runClip) {
      mixer = new THREE.AnimationMixer(scene);
      const baseIdle = idleClip || walkClip || runClip;
      const baseWalk = walkClip || runClip || idleClip;
      const baseRun = runClip || walkClip || idleClip;
      actions.idle = mixer.clipAction(baseIdle);
      actions.walk = mixer.clipAction(baseWalk);
      actions.run = mixer.clipAction(baseRun);
    }
  }

  return {
    root: pivot,
    scene,
    mixer,
    actions,
    bones,
    boneRest,
    isMixamo,
    isAvaturn,
    useQuatPose,
    hipMode,
    clipCount: animations.length,
    clipNames: animations.map((a) => a.name),
  };
}

/**
 * Load & cache the realistic human GLB ONCE for spawning multiple independent NPC pedestrians.
 * Pre-computes base bounding box scale & foot offset so every clone aligns cleanly to y = 0.
 */
export async function loadCachedNpcTemplate(url = REMOTE_MODEL_URLS.customPlayer, baseHeight = 1.75) {
  const gltf = await loadRawGLTF(url);
  if (!gltf || !gltf.scene) return null;

  if (!gltf.__npcMeta) {
    gltf.scene.updateMatrixWorld(true);
    const rawBox = new THREE.Box3().setFromObject(gltf.scene);
    const rawSize = rawBox.getSize(new THREE.Vector3());
    const rawCenter = rawBox.getCenter(new THREE.Vector3());
    const baseScale = rawSize.y > 0.001 && Number.isFinite(rawSize.y) ? baseHeight / rawSize.y : 1;

    // Prepare ONE shared matte skin & shoe material copy to preserve GPU memory across all NPCs
    const sharedMats = {};
    gltf.scene.traverse((child) => {
      if (!child.isMesh || !child.material) return;
      const mat = child.material;
      const mn = (mat.name || '').toLowerCase();
      if (/body|shoe/.test(mn) && !sharedMats[mn]) {
        const cloned = mat.clone();
        if (cloned.map && cloned.map.colorSpace !== THREE.SRGBColorSpace) {
          cloned.map.colorSpace = THREE.SRGBColorSpace;
          cloned.map.needsUpdate = true;
        }
        if ('metalness' in cloned) cloned.metalness = 0.0;
        if ('roughness' in cloned) cloned.roughness = 0.82;
        if ('specularIntensity' in cloned && typeof cloned.specularIntensity === 'number') {
          cloned.specularIntensity = 0.18;
        }
        if ('envMapIntensity' in cloned) cloned.envMapIntensity = 0.4;
        cloned.needsUpdate = true;
        sharedMats[mn] = cloned;
      }
    });

    gltf.__npcMeta = {
      baseScale,
      offsetX: -rawCenter.x,
      offsetY: -rawBox.min.y,
      offsetZ: -rawCenter.z,
      sharedMats,
      idleClip: findClip(gltf.animations || [], ['idle', 'stand', 'breath']) || (gltf.animations?.[0] || null),
    };
  }

  return { gltf, meta: gltf.__npcMeta };
}

/**
 * Create an independent skinned NPC pedestrian using SkeletonUtils.clone(gltf.scene).
 * Gives each NPC its own AnimationMixer (staggered phase), slight height variation (0.92x–1.06x),
 * and matte SRGBColorSpace clothing/hair tint variety while keeping skin natural and matte.
 */
export function cloneHumanNpcInstance(template, opts = {}) {
  const {
    scaleMul = 1.0,
    clothingTint = 0xffffff,
    hairTint = 0xffffff,
    skinTint = 0xffffff,
    timeOffset = 0,
  } = opts;

  const { gltf, meta } = template;
  const scene = SkeletonUtils.clone(gltf.scene);
  scene.traverse((obj) => {
    obj.userData.isSharedHumanCache = true;
  });

  scene.traverse((child) => {
    if (!child.isMesh) return;
    // Skip expensive skinned shadow-map passes for mobile 60 FPS; each NPC uses a soft contact shadow disc
    child.castShadow = false;
    child.receiveShadow = false;
    if (!child.material) return;

    const mn = (child.material.name || '').toLowerCase();
    if (/look|cloth|shirt|pant|outfit/.test(mn)) {
      const m = child.material.clone();
      if (m.map && m.map.colorSpace !== THREE.SRGBColorSpace) {
        m.map.colorSpace = THREE.SRGBColorSpace;
        m.map.needsUpdate = true;
      }
      if ('color' in m) {
        m.color.setHex(clothingTint);
        if (clothingTint !== 0xffffff) {
          m.color.lerp(new THREE.Color(0xffffff), 0.35);
        }
      }
      if ('metalness' in m) m.metalness = 0.0;
      if ('roughness' in m) m.roughness = 0.85;
      if ('specularIntensity' in m && typeof m.specularIntensity === 'number') m.specularIntensity = 0.14;
      if ('envMapIntensity' in m) m.envMapIntensity = 0.42;
      m.needsUpdate = true;
      child.material = m;
    } else if (/hair/.test(mn)) {
      const m = child.material.clone();
      if (m.map && m.map.colorSpace !== THREE.SRGBColorSpace) {
        m.map.colorSpace = THREE.SRGBColorSpace;
        m.map.needsUpdate = true;
      }
      m.alphaTest = 0.42;
      m.transparent = false;
      m.depthWrite = true;
      m.side = THREE.DoubleSide;
      if ('color' in m) m.color.setHex(hairTint);
      if ('metalness' in m) m.metalness = 0.0;
      if ('roughness' in m) m.roughness = 0.88;
      if ('envMapIntensity' in m) m.envMapIntensity = 0.32;
      m.needsUpdate = true;
      child.material = m;
    } else if (/body/.test(mn)) {
      if (skinTint !== 0xffffff) {
        const m = (meta.sharedMats[mn] || child.material).clone();
        if ('color' in m) m.color.setHex(skinTint);
        m.metalness = 0.0;
        m.roughness = 0.82;
        m.needsUpdate = true;
        child.material = m;
      } else if (meta.sharedMats[mn]) {
        child.material = meta.sharedMats[mn];
      }
    } else if (meta.sharedMats[mn]) {
      child.material = meta.sharedMats[mn];
    }
  });

  const pivot = new THREE.Group();
  pivot.userData.isSharedHumanCache = true;
  const s = meta.baseScale * scaleMul;
  scene.scale.setScalar(s);
  scene.position.set(meta.offsetX * s, meta.offsetY * s, meta.offsetZ * s);
  pivot.add(scene);

  const { bones, boneRest, useQuatPose, hipMode } = discoverHumanoidBones(scene);

  let mixer = null;
  let idleAction = null;
  const extraActions = {};
  if (meta.idleClip) {
    mixer = new THREE.AnimationMixer(scene);
    idleAction = mixer.clipAction(meta.idleClip);
    idleAction.play();
    mixer.update(timeOffset);
    const anims = gltf.animations || [];
    const walkC = findClip(anims, ['walk', 'locomotion']);
    const runC = findClip(anims, ['run', 'sprint']);
    const sitC = findClip(anims, ['sit', 'seat']);
    const workC = findClip(anims, ['work', 'hammer', 'wave', 'talk']);
    if (walkC) extraActions.walk = mixer.clipAction(walkC);
    if (runC) extraActions.run = mixer.clipAction(runC);
    if (sitC) extraActions.sit = mixer.clipAction(sitC);
    if (workC) extraActions.work = mixer.clipAction(workC);
  }

  return {
    root: pivot,
    scene,
    mixer,
    idleAction,
    extraActions,
    bones,
    boneRest,
    useQuatPose,
    hipMode,
  };
}

const WHEEL_PATTERNS = {
  FL: [/^wheel_fl$/i, /wheel.*fl/i, /fl.*wheel/i, /front.*left/i, /tire.*fl/i, /^fl$/i, /wheel_lf/i],
  FR: [/^wheel_fr$/i, /wheel.*fr/i, /fr.*wheel/i, /front.*right/i, /tire.*fr/i, /^fr$/i, /wheel_rf/i],
  RL: [/^wheel_rl$/i, /wheel.*rl/i, /rl.*wheel/i, /rear.*left/i, /back.*left/i, /tire.*rl/i, /^rl$/i, /wheel_lr/i],
  RR: [/^wheel_rr$/i, /wheel.*rr/i, /rr.*wheel/i, /rear.*right/i, /back.*right/i, /tire.*rr/i, /^rr$/i, /wheel_rr/i],
};

function matchesAny(name, patterns) {
  return patterns.some((re) => re.test(name));
}

/**
 * Load a vehicle GLB (e.g. official Three.js Draco-compressed ferrari.glb).
 * Applies facingOffsetY (Math.PI for Ferrari 458 so front faces +Z), scales to spec.dimensions.length,
 * aligns bottom to y = 0, upgrades paint & glass to glossy clearcoat MeshPhysicalMaterials for HDRI/PMREM,
 * extracts the 4 named wheel nodes (FL/FR/RL/RR) into independent steer/spin/suspension rigs,
 * lifts the body for off-road Indian road clearance, and collects dynamic light/steering-wheel references.
 */
export async function loadVehicleGLB(url, spec, opts = {}) {
  const {
    facingOffsetY = Math.PI, // Three.js ferrari.glb faces -Z by default; rotate 180° to face +Z
    bodyLift = 0.14,         // Extra chassis lift for Indian speed-breakers & off-road clearance!
    paintColor = 0xdc1414,   // Iconic glossy Rosso Corsa Ferrari red
  } = opts;

  const gltf = await loadRawGLTF(url);
  if (!gltf || !gltf.scene) return null;

  const scene = gltf.scene.clone(true);

  const headlightMats = [];
  const brakeLightMats = [];
  const rimMats = [];
  const clonedMats = new Map();
  let paintMat = null;
  let glassMat = null;

  scene.traverse((child) => {
    if (!child.isMesh) return;
    child.castShadow = true;
    child.receiveShadow = true;

    const lname = (child.name || '').toLowerCase();
    const origMat = child.material;
    if (!origMat || Array.isArray(origMat)) return;

    const mname = (origMat.name || '').toLowerCase();

    // Ferrari alloy rim meshes only (rim_fl, rim_fr, rim_rl, rim_rr) — never recolor tires/calipers!
    if (/^rim_(fl|fr|rl|rr)$/.test(lname) || /^rim_(fl|fr|rl|rr)$/.test((child.parent?.name || '').toLowerCase())) {
      const key = `rim:${origMat.uuid}`;
      let rm = clonedMats.get(key);
      if (!rm) {
        rm = origMat.clone();
        rm.userData.baseColorHex = rm.color ? rm.color.getHex() : 0xd4d8de;
        clonedMats.set(key, rm);
        rimMats.push(rm);
      }
      child.material = rm;
      return;
    }

    // Photorealistic clearcoat metallic supercar paint (Ferrari Body_Color)
    if (mname === 'body_color' || lname === 'body') {
      const key = `paint:${origMat.uuid}`;
      let phys = clonedMats.get(key);
      if (!phys) {
        phys = new THREE.MeshPhysicalMaterial({
          name: 'Ferrari_Clearcoat_Paint',
          color: paintColor,
          metalness: 0.7,
          roughness: 0.2,
          clearcoat: 1.0,
          clearcoatRoughness: 0.04,
          reflectivity: 1.0,
          envMapIntensity: 1.75,
        });
        clonedMats.set(key, phys);
        paintMat = phys;
      }
      child.material = phys;
      return;
    }

    // Crisp reflective tinted automotive windshield & side glass
    if (mname === 'glass_gray' || lname === 'glass') {
      const key = `glass:${origMat.uuid}`;
      let glass = clonedMats.get(key);
      if (!glass) {
        glass = new THREE.MeshPhysicalMaterial({
          name: 'Ferrari_Glass',
          color: 0x0c1926,
          metalness: 0.22,
          roughness: 0.03,
          clearcoat: 1.0,
          clearcoatRoughness: 0.02,
          transparent: true,
          opacity: 0.50,
          envMapIntensity: 1.85,
        });
        clonedMats.set(key, glass);
        glassMat = glass;
      }
      child.material = glass;
      return;
    }

    // Headlights (Projector_Glass / lights)
    if (/headlight|head_light|projector_glass|drl|foglamp|light_pod/.test(lname) || /projector_glass|headlight|drl/.test(mname)) {
      const key = `hl:${origMat.uuid}`;
      let cloned = clonedMats.get(key);
      if (!cloned) {
        cloned = origMat.clone();
        cloned.emissive = new THREE.Color(0xfff3c4);
        cloned.emissiveIntensity = 1.0;
        clonedMats.set(key, cloned);
        headlightMats.push(cloned);
      }
      child.material = cloned;
      return;
    }

    // Taillights / Brake lights (Taillight_Glass / lights_red)
    if (/brakelight|brake_light|taillight|tail_light|lights_red|chmsl/.test(lname) || /taillight_glass|brakelight|taillight/.test(mname)) {
      const key = `bl:${origMat.uuid}`;
      let cloned = clonedMats.get(key);
      if (!cloned) {
        cloned = origMat.clone();
        cloned.color = new THREE.Color(0x991b1b);
        cloned.emissive = new THREE.Color(0xef4444);
        cloned.emissiveIntensity = 0.5;
        clonedMats.set(key, cloned);
        brakeLightMats.push(cloned);
      }
      child.material = cloned;
    }
  });

  tuneMaterialsAndShadows(scene, 1.45);

  // Orient forward along +Z BEFORE measuring and centering bounds
  const oriented = new THREE.Group();
  oriented.name = 'VehicleGLBOriented';
  oriented.rotation.y = facingOffsetY;
  oriented.add(scene);
  oriented.updateMatrixWorld(true);

  const rawBox = new THREE.Box3().setFromObject(oriented);
  const rawSize = rawBox.getSize(new THREE.Vector3());
  const rawCenter = rawBox.getCenter(new THREE.Vector3());
  const targetLen = spec.dimensions.length;
  const maxHoriz = Math.max(rawSize.z, rawSize.x);
  const scale = maxHoriz > 0.001 ? targetLen / maxHoriz : 1;

  const normalized = new THREE.Group();
  normalized.name = 'VehicleGLBNormalized';
  oriented.scale.setScalar(scale);
  oriented.position.set(-rawCenter.x * scale, -rawBox.min.y * scale, -rawCenter.z * scale);
  normalized.add(oriented);
  normalized.updateMatrixWorld(true);

  // Extract the 4 independent wheel nodes (wheel_fl, wheel_fr, wheel_rl, wheel_rr)
  const foundWheelNodes = {};
  let steeringWheel = null;
  normalized.traverse((obj) => {
    if (!obj.name) return;
    if (!steeringWheel && /^steering_wheel$/i.test(obj.name)) {
      steeringWheel = obj;
    }
    for (const key of ['FL', 'FR', 'RL', 'RR']) {
      if (!foundWheelNodes[key] && matchesAny(obj.name, WHEEL_PATTERNS[key])) {
        foundWheelNodes[key] = obj;
      }
    }
  });

  const wheels = [];
  const wheelKeys = ['FL', 'FR', 'RL', 'RR'];
  if (wheelKeys.every((k) => !!foundWheelNodes[k])) {
    for (const key of wheelKeys) {
      const node = foundWheelNodes[key];
      const worldPos = new THREE.Vector3();
      const worldQuat = new THREE.Quaternion();
      const worldScale = new THREE.Vector3();
      node.getWorldPosition(worldPos);
      node.getWorldQuaternion(worldQuat);
      node.getWorldScale(worldScale);

      const wBox = new THREE.Box3().setFromObject(node);
      const wSize = wBox.getSize(new THREE.Vector3());
      const radius = Math.max(0.22, wSize.y * 0.5);

      if (node.parent) node.parent.remove(node);
      node.position.set(0, 0, 0);
      node.quaternion.copy(worldQuat);
      node.scale.copy(worldScale);

      const pivot = new THREE.Group();
      pivot.name = `glb_wheel_pivot_${key}`;
      pivot.position.set(worldPos.x, worldPos.y, worldPos.z);

      const spin = new THREE.Group();
      spin.name = `glb_wheel_spin_${key}`;
      spin.add(node);
      pivot.add(spin);

      wheels.push({
        name: key,
        isFront: key === 'FL' || key === 'FR',
        x: worldPos.x,
        z: worldPos.z,
        baseY: worldPos.y,
        radius,
        pivot,
        spin,
      });
    }
  }

  // Offset body relative to physics rideHeight + extra off-road lift so chassis clears speed breakers!
  normalized.position.y = -spec.dimensions.rideHeight + bodyLift;

  const finalBox = new THREE.Box3().setFromObject(normalized);
  const finalSize = finalBox.getSize(new THREE.Vector3());

  return {
    bodyGroup: normalized,
    wheels,
    steeringWheel,
    headlightMats,
    brakeLightMats,
    paintMat,
    glassMat,
    rimMats,
    paintBaseRoughness: paintMat ? paintMat.roughness : 0.34,
    size: finalSize,
    scale,
  };
}

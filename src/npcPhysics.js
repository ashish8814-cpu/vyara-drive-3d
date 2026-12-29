// Unified Lightweight NPC Physics, Avoidance & Family-Friendly Collision Reactions for Vyara Drive 3D
// - ZERO external physics libraries, ZERO extra asset downloads (pure JS + Three.js LineSegments)
// - Dynamic solid cylinders (~0.40m radius, ~1.72m height) for ALL active standing/walking/working NPCs
//   (automatically skips AT_HOME, RIDING_BUS, RIDING_METRO, seated passengers & mid-doorway transitions)
// - Sub-stepped rotated vehicle footprint check (car/auto/truck/bus) — ZERO NOS tunneling!
// - Pre-hit awareness & HORN dodge (~10m vehicle path / ~18m horn) with safe one-arm surprise wave
// - Low-speed solid bump/stumble vs higher-speed non-violent tumble/sit-fall & smooth recovery (outer Group tilt!)
// - Player on-foot solid separation (~0.78m combined) + idle glance (<2.2m)
// - NPC-to-NPC crowd spacing (~20m range) + stationary worker home-spring return
// - AI traffic lane yield scanner (stop cleanly ~2.5m gap + gentle honk)
// - Magenta cylinder debug wireframes when Menu -> Debug Colliders is ON
import * as THREE from 'three';
import { sampleHeight, sampleWaterZone } from './terrain.js';
import { getRailDist } from './transitConfig.js';

const NPC_RADIUS = 0.40;
const NPC_HEIGHT = 1.72;
const PLAYER_FOOT_RADIUS = 0.38;
const ACTIVE_RANGE = 46;
const CROWD_RANGE = 22;
const HORN_DODGE_RANGE = 18;
const AWARENESS_RANGE = 16;
const MAX_DEBUG_NPCS = 48;

const _axX = new THREE.Vector3(1, 0, 0);
const _axZ = new THREE.Vector3(0, 0, 1);
const _qA = new THREE.Quaternion();
const _qB = new THREE.Quaternion();
const _qTgt = new THREE.Quaternion();

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function wrapAngleDiff(diff) {
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

// Safely raise/wave one arm on cloned GLB skeleton (or procedural armR) when startled or honked at
function applySurpriseArmPose(entry, amt) {
  try {
    const npcRef = entry.npcRef;
    if (!npcRef) return;
    if (npcRef.armR) {
      npcRef.armR.rotation.z = -2.2 * amt;
      npcRef.armR.rotation.x = -0.35 * amt;
      return;
    }
    const b = npcRef.bones;
    const r = npcRef.boneRest;
    if (b?.rightShoulder && r?.rightShoulder?.quat) {
      _qA.setFromAxisAngle(_axX, 0.35);
      _qB.setFromAxisAngle(_axZ, -1.65 * amt);
      _qA.multiply(_qB);
      _qTgt.copy(r.rightShoulder.quat).multiply(_qA);
      b.rightShoulder.quaternion.slerp(_qTgt, 0.35);
    }
  } catch { /* Safe fallback if bone names differ */ }
}

// Test circle (px, pz, r) against rotated vehicle OBB (vx, vz, yaw, hw, hl)
function testCircleVsVehicleObb(px, pz, r, vx, vz, yaw, hw, hl) {
  const cosY = Math.cos(yaw);
  const sinY = Math.sin(yaw);
  const dx = px - vx;
  const dz = pz - vz;
  const lx = dx * cosY - dz * sinY;
  const lz = dx * sinY + dz * cosY;

  const clx = clamp(lx, -hw, hw);
  const clz = clamp(lz, -hl, hl);
  const dlx = lx - clx;
  const dlz = lz - clz;
  const dSq = dlx * dlx + dlz * dlz;
  if (dSq >= r * r) return null;

  let lnx = 0;
  let lnz = 0;
  let push = 0;
  if (dSq > 1e-8) {
    const d = Math.sqrt(dSq);
    lnx = dlx / d;
    lnz = dlz / d;
    push = r - d;
  } else {
    const dL = lx + hw;
    const dR = hw - lx;
    const dB = lz + hl;
    const dF = hl - lz;
    const minFace = Math.min(dL, dR, dB, dF);
    if (minFace === dL) { lnx = -1; lnz = 0; push = dL + r; }
    else if (minFace === dR) { lnx = 1; lnz = 0; push = dR + r; }
    else if (minFace === dB) { lnx = 0; lnz = -1; push = dB + r; }
    else { lnx = 0; lnz = 1; push = dF + r; }
  }

  // Local normal -> world normal
  return {
    nx: lnx * cosY + lnz * sinY,
    nz: -lnx * sinY + lnz * cosY,
    push,
    sideSign: lx >= 0 ? 1 : -1,
  };
}

function isSafeDodgeSpot(x, z) {
  const w = sampleWaterZone(x, z);
  if (w.inWater && w.zone === 'deep') return false;
  if (getRailDist(x, z) < 3.0) return false;
  return true;
}

export class NpcPhysicsManager {
  constructor(scene = null) {
    this.scene = scene;
    this.entries = [];
    this.activeList = [];
    this.toastCooldown = 0;
    this.bumpCooldown = 0;
    this.debugGroup = null;
    this.debugLinePositions = null;
    this.debugGeo = null;
    this.loggedInit = false;
    this.radius = NPC_RADIUS;
    this.height = NPC_HEIGHT;
  }

  _makeEntry(opts) {
    const p = opts.getPos();
    return {
      id: opts.id || `npc_${this.entries.length}`,
      kind: opts.kind || 'walker',
      group: opts.group || null,
      npcRef: opts.npcRef || null,
      getPos: opts.getPos,
      setPos: opts.setPos,
      isCollidable: opts.isCollidable || (() => true),
      isStationary: !!opts.isStationary,
      homeX: p.x,
      homeZ: p.z,
      radius: opts.radius || NPC_RADIUS,
      height: opts.height || NPC_HEIGHT,
      // Dynamic reaction state (outer wrapper group tilted safely — bones never mangled!)
      reactState: 'normal', // 'normal' | 'dodge' | 'stumble' | 'knocked' | 'recover'
      reactTimer: 0,
      knockCooldown: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      hopY: 0,
      tiltX: 0,
      tiltZ: 0,
      armWaveTimer: 0,
      dodgeDirX: 0,
      dodgeDirZ: 0,
      baseY: p.y || 0,
    };
  }

  _addEntry(opts) {
    const entry = this._makeEntry(opts);
    if (entry.npcRef) entry.npcRef._physEntry = entry;
    this.entries.push(entry);
    return entry;
  }

  // Register static/procedural NPCs from world.npcs (vyara.js, zones.js, world.js)
  registerProceduralList(list) {
    if (!Array.isArray(list)) return;
    for (let i = 0; i < list.length; i++) {
      const npc = list[i];
      if (!npc?.group || npc._physReg) continue;
      npc._physReg = true;
      const g = npc.group;
      this._addEntry({
        id: `proc_${i}`,
        kind: 'worker',
        group: g,
        npcRef: npc,
        isStationary: true,
        isCollidable: () => !!g.visible,
        getPos: () => ({ x: g.position.x, y: g.position.y, z: g.position.z, yaw: g.rotation.y }),
        setPos: (x, y, z, yaw) => {
          g.position.set(x, y, z);
          if (yaw !== undefined) g.rotation.y = yaw;
        },
      });
    }
  }

  // Sync dynamic GLB arrays from NpcCrowdManager (called safely once ready)
  syncCrowd(npcCrowd) {
    if (!npcCrowd?.ready || !npcCrowd.zones) return;
    for (let zi = 0; zi < npcCrowd.zones.length; zi++) {
      const z = npcCrowd.zones[zi];
      for (let i = 0; i < z.npcs.length; i++) {
        const n = z.npcs[i];
        if (!n?.group || n._physReg) continue;
        n._physReg = true;
        this._addEntry({
          id: `crowd_${z.id}_${i}`,
          kind: n.role === 'idle' ? 'worker' : 'walker',
          group: n.group,
          npcRef: n,
          isStationary: n.role === 'idle',
          isCollidable: () => !!z.group.visible && !!n.group.visible,
          getPos: () => ({ x: n.x, y: n.group.position.y, z: n.z, yaw: n.rotY }),
          setPos: (x, y, zPos, yaw) => {
            n.x = x;
            n.z = zPos;
            n.group.position.set(x, y, zPos);
            if (yaw !== undefined) {
              n.rotY = yaw;
              n.group.rotation.y = yaw;
            }
          },
        });
      }
    }
  }

  // Sync living city workers, commuters, bus stop waiters & station platform NPCs
  // Explicitly SKIPS AT_HOME, RIDING_BUS, RIDING_METRO, seated passengers & mid-doorway boarding!
  syncLivingHumans(lh) {
    if (!lh?.ready) return;

    // 1. Live Commuters (home <-> bus/metro <-> work <-> home)
    for (let i = 0; i < (lh.commuters?.length || 0); i++) {
      const c = lh.commuters[i];
      if (!c?.npc?.group || c._physReg) continue;
      c._physReg = true;
      this._addEntry({
        id: `comm_${i}`,
        kind: 'commuter',
        group: c.npc.group,
        npcRef: c.npc,
        isStationary: false,
        isCollidable: () => (
          !!c.npc.group.visible &&
          c.lifeState !== 'AT_HOME' &&
          c.lifeState !== 'RIDING_BUS' &&
          c.lifeState !== 'RIDING_METRO' &&
          !(c.lifeState === 'ALIGHTING' && c.stateTimer > 1.1) // skip brief doorway step-out
        ),
        getPos: () => ({ x: c.x, y: c.y, z: c.z, yaw: c.yaw }),
        setPos: (x, y, zPos, yaw) => {
          c.x = x;
          c.y = y;
          c.z = zPos;
          c.npc.group.position.set(x, y, zPos);
          if (yaw !== undefined) {
            c.yaw = yaw;
            c.npc.group.rotation.y = yaw;
          }
        },
      });
    }

    // 2. Stationary/Waiting Groups (Bus stops, security cabin, pump, garage, shops, phatak staff)
    for (let gi = 0; gi < (lh.groups?.length || 0); gi++) {
      const grp = lh.groups[gi];
      for (let i = 0; i < (grp.npcs?.length || 0); i++) {
        const n = grp.npcs[i];
        if (!n?.group || n._physReg) continue;
        n._physReg = true;
        this._addEntry({
          id: `grp_${gi}_${i}`,
          kind: n.state === 'work' ? 'worker' : 'walker',
          group: n.group,
          npcRef: n,
          isStationary: n.state === 'work' || n.state === 'idle',
          isCollidable: () => !!grp.root.visible && !!n.group.visible && n.state !== 'boarding',
          getPos: () => ({ x: n.group.position.x, y: n.group.position.y, z: n.group.position.z, yaw: n.group.rotation.y }),
          setPos: (x, y, zPos, yaw) => {
            n.group.position.set(x, y, zPos);
            if (yaw !== undefined) n.group.rotation.y = yaw;
          },
        });
      }
    }

    // 3. Railway Platform Commuters (skips seated riders!)
    for (let ri = 0; ri < (lh.railGroups?.length || 0); ri++) {
      const rg = lh.railGroups[ri];
      for (let i = 0; i < (rg.npcs?.length || 0); i++) {
        const n = rg.npcs[i];
        if (!n?.group || n._physReg || n.state === 'seated') continue;
        n._physReg = true;
        this._addEntry({
          id: `rail_${ri}_${i}`,
          kind: 'platform',
          group: n.group,
          npcRef: n,
          isStationary: true,
          isCollidable: () => !!n.group.visible && n.state !== 'seated',
          getPos: () => ({ x: n.group.position.x, y: n.group.position.y, z: n.group.position.z, yaw: n.group.rotation.y }),
          setPos: (x, y, zPos, yaw) => {
            n.group.position.set(x, y, zPos);
            if (yaw !== undefined) n.group.rotation.y = yaw;
          },
        });
      }
    }

    // 4. Metro Platform Commuters (elevated deck height preserved!)
    for (let mi = 0; mi < (lh.metroGroups?.length || 0); mi++) {
      const mg = lh.metroGroups[mi];
      for (let i = 0; i < (mg.npcs?.length || 0); i++) {
        const n = mg.npcs[i];
        if (!n?.group || n._physReg || n.state === 'seated') continue;
        n._physReg = true;
        this._addEntry({
          id: `metro_${mi}_${i}`,
          kind: 'platform',
          group: n.group,
          npcRef: n,
          isStationary: true,
          isCollidable: () => !!n.group.visible && n.state !== 'seated',
          getPos: () => ({ x: n.group.position.x, y: n.group.position.y, z: n.group.position.z, yaw: n.group.rotation.y }),
          setPos: (x, y, zPos, yaw) => {
            n.group.position.set(x, y, zPos);
            if (yaw !== undefined) n.group.rotation.y = yaw;
          },
        });
      }
    }

    if (!this.loggedInit && this.entries.length > 0) {
      this.loggedInit = true;
      console.info(
        `[NPC PHYSICS] totalNPCs: ${this.entries.length}, dynamicColliders: true, hornDodge: true, solidBumpRecover: true, aiYield: true`
      );
    }
  }

  // Register open-air restaurant diners, waiters, cooks, home otla families, garage/pump/market & beach NPCs
  syncSocialNpcs(socialMgr) {
    if (!socialMgr?.ready || !socialMgr.npcs) return;
    for (let i = 0; i < socialMgr.npcs.length; i++) {
      const n = socialMgr.npcs[i];
      if (!n?.group || n._physReg) continue;
      n._physReg = true;
      this._addEntry({
        id: `soc_${i}`,
        kind: n.isSeated ? 'seated' : (n.behavior === 'work' ? 'worker' : 'walker'),
        group: n.group,
        npcRef: n,
        isStationary: n.isSeated || n.behavior === 'work' || n.behavior === 'chatting',
        isCollidable: () => !!n.enabledByQuality && !!n.group.visible,
        getPos: () => ({ x: n.x, y: n.y, z: n.z, yaw: n.rotY }),
        setPos: (x, y, zPos, yaw) => {
          if (n.isSeated) return; // Keep seated diners/otla/beach friends anchored in their seats!
          n.x = x; n.y = y; n.z = zPos;
          n.group.position.set(x, y, zPos);
          if (yaw !== undefined) { n.rotY = yaw; n.group.rotation.y = yaw; }
        },
      });
    }
  }

  _groundY(x, z, currY, collisionWorld) {
    if (collisionWorld?.resolveDriveSurface) {
      return collisionWorld.resolveDriveSurface(x, z, currY, NPC_HEIGHT).height;
    }
    return sampleHeight(x, z, false);
  }

  // Broad-phase collect all active standing/walking NPCs within ACTIVE_RANGE of player focus
  refreshActiveList(focusPos) {
    const out = this.activeList;
    out.length = 0;
    if (!focusPos) return out;
    const rSq = ACTIVE_RANGE * ACTIVE_RANGE;
    for (let i = 0; i < this.entries.length; i++) {
      const e = this.entries[i];
      if (!e.isCollidable()) continue;
      const p = e.getPos();
      const dx = p.x - focusPos.x;
      const dz = p.z - focusPos.z;
      if (dx * dx + dz * dz <= rSq) {
        e._px = p.x;
        e._py = p.y;
        e._pz = p.z;
        e._yaw = p.yaw;
        out.push(e);
      }
    }
    return out;
  }

  // AI traffic lane scanner: returns distance to closest blocking standing/walking human ahead (~2.5m gap stop!)
  getBlockingHumanAhead(vx, vz, vy, fwdX, fwdZ, halfW, lookAhead = 14.0) {
    const list = this.activeList;
    let closest = Infinity;
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (Math.abs(e._py - vy) > 2.4) continue;
      const dx = e._px - vx;
      const dz = e._pz - vz;
      const along = dx * fwdX + dz * fwdZ;
      if (along < 0.8 || along > lookAhead) continue;
      const across = Math.abs(-dx * fwdZ + dz * fwdX);
      if (across <= halfW + 0.85 && along < closest) {
        closest = along;
      }
    }
    return closest < Infinity ? closest : null;
  }

  // Main per-frame NPC physics pass (called right after player/vehicle/AI movement!)
  update({ dt, focusPos, playerCar, prevCarX, prevCarZ, playerOnFoot, hornActive, traffic, collisionWorld, sound, onSafeToast }) {
    const safeDt = Math.min(0.05, Math.max(0.001, dt));
    this.toastCooldown = Math.max(0, this.toastCooldown - safeDt);
    this.bumpCooldown = Math.max(0, this.bumpCooldown - safeDt);

    const active = this.refreshActiveList(focusPos);
    const carActive = playerCar && (!playerOnFoot || !playerOnFoot.active);

    // 1. Pre-hit awareness, horn dodge, ballistic knock-back/stumble, recovery & outer-group tilt!
    const carSpeed = carActive ? Math.hypot(playerCar.vx, playerCar.vz) : 0;
    const carFwdX = carActive ? Math.sin(playerCar.yaw) : 0;
    const carFwdZ = carActive ? Math.cos(playerCar.yaw) : 1;
    const carHW = carActive ? Math.max(0.95, (playerCar.d?.width || 2.0) * 0.5) : 1.0;
    const carHL = carActive ? Math.max(1.8, (playerCar.d?.length || 4.4) * 0.5) : 2.2;

    for (let i = 0; i < active.length; i++) {
      const e = active[i];
      e.knockCooldown = Math.max(0, e.knockCooldown - safeDt);
      e.armWaveTimer = Math.max(0, e.armWaveTimer - safeDt);
      let { _px: x, _py: y, _pz: z, _yaw: yaw } = e;

      // Active knock-back / tumble / sit-fall / recover state machine
      if (e.reactState === 'knocked') {
        e.reactTimer -= safeDt;
        // Ballistic horizontal slide + small upward hop arc (NEVER sinks underground or orbits!)
        const nextX = x + e.vx * safeDt;
        const nextZ = z + e.vz * safeDt;
        if (collisionWorld) {
          const wRes = collisionWorld.resolveCircleEntity(nextX, nextZ, e.radius, y, e.height, e.vx, e.vz, 0.1);
          x = wRes.x;
          z = wRes.z;
          e.vx = wRes.vx * Math.exp(-4.2 * safeDt);
          e.vz = wRes.vz * Math.exp(-4.2 * safeDt);
        } else {
          x = nextX;
          z = nextZ;
          e.vx *= Math.exp(-4.2 * safeDt);
          e.vz *= Math.exp(-4.2 * safeDt);
        }
        e.vy -= 13.5 * safeDt;
        e.hopY += e.vy * safeDt;
        if (e.hopY <= 0) {
          e.hopY = 0;
          e.vy = Math.abs(e.vy) > 1.8 ? -e.vy * 0.22 : 0;
        }
        // Smoothly tilt outer wrapper group into a gentle non-violent sit/fall posture
        e.tiltX += (1.18 - e.tiltX) * Math.min(1, safeDt * 7.5);
        e.tiltZ += (0.28 - e.tiltZ) * Math.min(1, safeDt * 6.0);
        const gY = this._groundY(x, z, y, collisionWorld);
        y = gY + Math.max(0, e.hopY);
        e.setPos(x, y, z, yaw);
        e._px = x; e._py = y; e._pz = z;
        if (e.group) {
          e.group.rotation.x = e.tiltX;
          e.group.rotation.z = e.tiltZ;
        }
        if (e.reactTimer <= 0 && e.hopY <= 0.02) {
          e.reactState = 'recover';
          e.reactTimer = 0.85;
        }
        continue;
      }

      if (e.reactState === 'recover') {
        e.reactTimer -= safeDt;
        e.tiltX *= Math.exp(-6.5 * safeDt);
        e.tiltZ *= Math.exp(-6.5 * safeDt);
        e.hopY = 0;
        const gY = this._groundY(x, z, y, collisionWorld);
        e.setPos(x, gY, z, yaw);
        if (e.group) {
          e.group.rotation.x = e.tiltX;
          e.group.rotation.z = e.tiltZ;
        }
        if (e.reactTimer <= 0) {
          e.reactState = 'normal';
          e.tiltX = 0;
          e.tiltZ = 0;
          if (e.group) { e.group.rotation.x = 0; e.group.rotation.z = 0; }
        }
        continue;
      }

      if (e.reactState === 'stumble') {
        e.reactTimer -= safeDt;
        const nx = x + e.vx * safeDt;
        const nz = z + e.vz * safeDt;
        e.vx *= Math.exp(-6.0 * safeDt);
        e.vz *= Math.exp(-6.0 * safeDt);
        const gY = this._groundY(nx, nz, y, collisionWorld);
        x = nx; z = nz; y = gY;
        e.tiltX += (0.18 - e.tiltX) * Math.min(1, safeDt * 8);
        e.setPos(x, y, z, yaw);
        e._px = x; e._py = y; e._pz = z;
        if (e.group) e.group.rotation.x = e.tiltX;
        if (e.reactTimer <= 0) {
          e.reactState = 'normal';
          e.tiltX = 0;
          if (e.group) e.group.rotation.x = 0;
        }
      }

      // Restore upright outer group cleanly during normal/dodge states
      if (e.group && (Math.abs(e.tiltX) > 0.01 || Math.abs(e.tiltZ) > 0.01)) {
        e.tiltX *= Math.exp(-8 * safeDt);
        e.tiltZ *= Math.exp(-8 * safeDt);
        e.group.rotation.x = e.tiltX;
        e.group.rotation.z = e.tiltZ;
      }

      // --- Vehicle Pre-Hit Awareness & HORN Dodge ---
      if (carActive) {
        const dxC = x - playerCar.x;
        const dzC = z - playerCar.z;
        const distC = Math.hypot(dxC, dzC);
        const heightOk = Math.abs(y - playerCar.y) < 3.0;

        if (heightOk && distC < HORN_DODGE_RANGE && e.reactState === 'normal') {
          const along = dxC * carFwdX + dzC * carFwdZ;
          const across = -dxC * carFwdZ + dzC * carFwdX;
          const approaching = carSpeed > 1.4 && distC < AWARENESS_RANGE && along > 0.2 && along < 11.5 && Math.abs(across) < carHW + 2.8;
          const startledByHorn = hornActive && distC < HORN_DODGE_RANGE;

          if (e.npcRef?.isSeated) {
            // Seated restaurant/otla/beach-chair NPCs glance briefly toward loud horns without warping out of seats!
            if (startledByHorn) {
              const targetYaw = Math.atan2(-dxC, -dzC);
              const diff = wrapAngleDiff(targetYaw - yaw);
              if (e.npcRef.bones?.head && e.npcRef.boneRest?.head?.quat) {
                _qA.setFromAxisAngle(new THREE.Vector3(0, 1, 0), clamp(diff, -0.82, 0.82));
                _qTgt.copy(e.npcRef.boneRest.head.quat).multiply(_qA);
                e.npcRef.bones.head.quaternion.slerp(_qTgt, 0.25);
              }
            }
          } else if (approaching || startledByHorn) {
            const sideSign = across >= 0 ? 1 : -1;
            let pxDir = -carFwdZ * sideSign;
            let pzDir = carFwdX * sideSign;
            // Pick safe side away from deep water / rail tracks
            if (!isSafeDodgeSpot(x + pxDir * 2.2, z + pzDir * 2.2)) {
              pxDir = -pxDir;
              pzDir = -pzDir;
            }
            if (isSafeDodgeSpot(x + pxDir * 1.5, z + pzDir * 1.5)) {
              e.reactState = 'dodge';
              e.reactTimer = startledByHorn ? 1.15 : 0.9;
              e.dodgeDirX = pxDir;
              e.dodgeDirZ = pzDir;
              e.armWaveTimer = 0.7;
              yaw = Math.atan2(-dxC, -dzC);
            }
          }
        }
      }

      if (e.reactState === 'dodge') {
        e.reactTimer -= safeDt;
        const jog = e.isStationary ? 1.8 : 3.6;
        const tx = x + e.dodgeDirX * jog * safeDt;
        const tz = z + e.dodgeDirZ * jog * safeDt;
        if (isSafeDodgeSpot(tx, tz)) {
          const clamped = collisionWorld
            ? collisionWorld.resolveCircleEntity(tx, tz, e.radius, y, e.height, 0, 0, 0.02)
            : { x: tx, z: tz };
          x = clamped.x;
          z = clamped.z;
          y = this._groundY(x, z, y, collisionWorld);
          e.setPos(x, y, z, yaw);
          e._px = x; e._py = y; e._pz = z;
        }
        if (e.reactTimer <= 0) {
          e.reactState = 'normal';
        }
      }

      // Brief startled arm wave
      if (e.armWaveTimer > 0) {
        applySurpriseArmPose(e, Math.min(1, e.armWaveTimer * 2));
      }

      // Stationary workers gently drift back to their desk/stall/post after slight bump!
      if (e.isStationary && e.reactState === 'normal') {
        const hx = e.homeX - x;
        const hz = e.homeZ - z;
        const hd = Math.hypot(hx, hz);
        if (hd > 0.25 && hd < 9.0) {
          const step = Math.min(hd, 1.35 * safeDt);
          const nx = x + (hx / hd) * step;
          const nz = z + (hz / hd) * step;
          y = this._groundY(nx, nz, y, collisionWorld);
          e.setPos(nx, y, nz);
          e._px = nx; e._py = y; e._pz = nz;
        }
      }
    }

    // 2. Sub-stepped SOLID Player Vehicle vs Human NPC Collision (ZERO NOS Tunneling!)
    if (carActive) {
      const sx = prevCarX !== null && prevCarX !== undefined ? prevCarX : playerCar.x;
      const sz = prevCarZ !== null && prevCarZ !== undefined ? prevCarZ : playerCar.z;
      const moveDist = Math.hypot(playerCar.x - sx, playerCar.z - sz);
      const steps = moveDist > 0.4 ? Math.min(10, Math.ceil(moveDist / 0.38)) : 1;

      for (let i = 0; i < active.length; i++) {
        const e = active[i];
        if (Math.abs(e._py - playerCar.y) > 2.6) continue;

        let hitRes = null;
        for (let s = 1; s <= steps; s++) {
          const f = s / steps;
          const cx = sx + (playerCar.x - sx) * f;
          const cz = sz + (playerCar.z - sz) * f;
          const test = testCircleVsVehicleObb(e._px, e._pz, e.radius, cx, cz, playerCar.yaw, carHW, carHL);
          if (test) {
            hitRes = test;
            break;
          }
        }
        if (!hitRes) continue;

        // Always eject NPC solidly OUTSIDE the vehicle hood/cabin!
        const pushX = e._px + hitRes.nx * (hitRes.push + 0.12);
        const pushZ = e._pz + hitRes.nz * (hitRes.push + 0.12);
        const newY = this._groundY(pushX, pushZ, e._py, collisionWorld);
        e.setPos(pushX, newY, pushZ, Math.atan2(-hitRes.nx, -hitRes.nz));
        e._px = pushX; e._py = newY; e._pz = pushZ;

        // Skip re-launching if already tumbling/in cooldown
        if (e.knockCooldown > 0) continue;

        const impactSpd = carSpeed;
        if (impactSpd >= 4.2) {
          // >= ~15 km/h: gentle non-violent outward/forward-sideways hop & tumble/sit-fall!
          const sideX = -carFwdZ * hitRes.sideSign;
          const sideZ = carFwdX * hitRes.sideSign;
          const launchMag = Math.min(10.5, 3.6 + impactSpd * 0.42);
          e.vx = (hitRes.nx * 0.55 + sideX * 0.55 + carFwdX * 0.35) * launchMag;
          e.vz = (hitRes.nz * 0.55 + sideZ * 0.55 + carFwdZ * 0.35) * launchMag;
          e.vy = clamp(2.6 + impactSpd * 0.12, 2.6, 4.4);
          e.hopY = 0.08;
          e.reactState = 'knocked';
          e.reactTimer = 2.0 + Math.random() * 0.4;
          e.knockCooldown = 2.6;
          e.armWaveTimer = 1.0;

          // Minor vehicle slowdown & subtle camera nudge
          playerCar.vx *= 0.9;
          playerCar.vz *= 0.9;
          if (this.bumpCooldown <= 0) {
            this.bumpCooldown = 0.3;
            sound?.playBumpThud?.(Math.min(0.42, 0.18 + impactSpd * 0.02));
          }
          if (this.toastCooldown <= 0 && onSafeToast) {
            this.toastCooldown = 4.0;
            onSafeToast('Careful! Drive safe', 'Give way to pedestrians');
          }
        } else {
          // < ~15 km/h: low-speed solid push & startled sidestep stumble
          e.vx = hitRes.nx * 2.2;
          e.vz = hitRes.nz * 2.2;
          e.reactState = 'stumble';
          e.reactTimer = 0.65;
          e.knockCooldown = 0.9;
          e.armWaveTimer = 0.65;
          playerCar.vx *= 0.92;
          playerCar.vz *= 0.92;
          if (this.bumpCooldown <= 0 && impactSpd > 0.8) {
            this.bumpCooldown = 0.32;
            sound?.playBumpThud?.(0.16);
          }
        }
      }
    }

    // 3. Player On-Foot (`EXIT` mode) Solid Separation & Idle Glance (< 2.2m)
    if (playerOnFoot?.active) {
      for (let i = 0; i < active.length; i++) {
        const e = active[i];
        if (Math.abs(e._py - playerOnFoot.y) > 2.2) continue;
        const dx = playerOnFoot.x - e._px;
        const dz = playerOnFoot.z - e._pz;
        const d = Math.hypot(dx, dz);
        const minSep = PLAYER_FOOT_RADIUS + e.radius;
        if (d < minSep && d > 1e-4) {
          const nx = dx / d;
          const nz = dz / d;
          const push = minSep - d;
          // Push walking player around NPC + nudge NPC slightly if non-stationary
          playerOnFoot.x += nx * push * (e.isStationary ? 1.0 : 0.72);
          playerOnFoot.z += nz * push * (e.isStationary ? 1.0 : 0.72);
          if (!e.isStationary && e.reactState === 'normal') {
            const tx = e._px - nx * push * 0.28;
            const tz = e._pz - nz * push * 0.28;
            const ny = this._groundY(tx, tz, e._py, collisionWorld);
            e.setPos(tx, ny, tz);
            e._px = tx; e._pz = tz;
          }
        } else if (d < 2.2 && e.reactState === 'normal' && e.isStationary) {
          // Subtle glance toward walking player
          const wantYaw = Math.atan2(dx, dz);
          const diff = wrapAngleDiff(wantYaw - e._yaw);
          e.setPos(e._px, e._py, e._pz, e._yaw + diff * Math.min(1, safeDt * 3.5));
        }
      }
    }

    // 4. Lightweight NPC-to-NPC Crowd Spacing (within ~22m of player)
    const crowdSq = CROWD_RANGE * CROWD_RANGE;
    const crowd = [];
    for (let i = 0; i < active.length; i++) {
      const e = active[i];
      if (e.reactState !== 'normal' && e.reactState !== 'dodge') continue;
      const dx = e._px - focusPos.x;
      const dz = e._pz - focusPos.z;
      if (dx * dx + dz * dz <= crowdSq) crowd.push(e);
    }
    const minCrowd = 0.86;
    for (let i = 0; i < crowd.length; i++) {
      const a = crowd[i];
      for (let j = i + 1; j < crowd.length; j++) {
        const b = crowd[j];
        if (Math.abs(a._py - b._py) > 1.8) continue;
        const dx = b._px - a._px;
        const dz = b._pz - a._pz;
        const dSq = dx * dx + dz * dz;
        if (dSq >= minCrowd * minCrowd || dSq < 1e-6) continue;
        const d = Math.sqrt(dSq);
        const halfPush = (minCrowd - d) * 0.5;
        const nx = dx / d;
        const nz = dz / d;
        if (!a.isStationary) {
          const ax = a._px - nx * halfPush;
          const az = a._pz - nz * halfPush;
          a.setPos(ax, a._py, az);
          a._px = ax; a._pz = az;
        }
        if (!b.isStationary) {
          const bx = b._px + nx * halfPush;
          const bz = b._pz + nz * halfPush;
          b.setPos(bx, b._py, bz);
          b._px = bx; b._pz = bz;
        }
      }
    }

    // 5. Update Magenta Debug Wireframe Cylinders when Menu -> Debug Colliders is ON!
    this.updateDebugWireframes(!!collisionWorld?.debugEnabled);
  }

  updateDebugWireframes(enabled) {
    if (!enabled || !this.scene) {
      if (this.debugGroup) this.debugGroup.visible = false;
      return;
    }
    if (!this.debugGroup) {
      const segs = 10;
      const vertsPerNpc = segs * 2 + 4; // 10 bottom + 10 top + 4 verticals = 24 segments -> 48 vertices
      this.debugLinePositions = new Float32Array(MAX_DEBUG_NPCS * vertsPerNpc * 2 * 3);
      this.debugGeo = new THREE.BufferGeometry();
      this.debugGeo.setAttribute('position', new THREE.BufferAttribute(this.debugLinePositions, 3));
      this.debugGeo.setDrawRange(0, 0);
      const mat = new THREE.LineBasicMaterial({ color: 0xff00ff, transparent: true, opacity: 0.92 });
      const lines = new THREE.LineSegments(this.debugGeo, mat);
      lines.frustumCulled = false;
      this.debugGroup = new THREE.Group();
      this.debugGroup.name = 'NpcDebugColliders';
      this.debugGroup.add(lines);
      this.scene.add(this.debugGroup);
    }
    this.debugGroup.visible = true;

    const arr = this.debugLinePositions;
    const count = Math.min(MAX_DEBUG_NPCS, this.activeList.length);
    const segs = 10;
    let ptr = 0;
    const push = (x1, y1, z1, x2, y2, z2) => {
      arr[ptr++] = x1; arr[ptr++] = y1; arr[ptr++] = z1;
      arr[ptr++] = x2; arr[ptr++] = y2; arr[ptr++] = z2;
    };

    for (let i = 0; i < count; i++) {
      const e = this.activeList[i];
      const y0 = e._py + 0.08;
      const y1 = e._py + e.height;
      for (let k = 0; k < segs; k++) {
        const a0 = (k / segs) * Math.PI * 2;
        const a1 = ((k + 1) / segs) * Math.PI * 2;
        const x0 = e._px + Math.cos(a0) * e.radius;
        const z0 = e._pz + Math.sin(a0) * e.radius;
        const x1 = e._px + Math.cos(a1) * e.radius;
        const z1 = e._pz + Math.sin(a1) * e.radius;
        push(x0, y0, z0, x1, y0, z1);
        push(x0, y1, z0, x1, y1, z1);
      }
      for (let k = 0; k < 4; k++) {
        const a = (k / 4) * Math.PI * 2;
        const vx = e._px + Math.cos(a) * e.radius;
        const vz = e._pz + Math.sin(a) * e.radius;
        push(vx, y0, vz, vx, y1, vz);
      }
    }
    this.debugGeo.attributes.position.needsUpdate = true;
    this.debugGeo.setDrawRange(0, ptr / 3);
  }
}

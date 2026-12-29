// Lightweight custom 4-wheel suspension & arcade-sim vehicle physics
// Fixed timestep sub-stepping for rock-solid mobile & desktop stability
import { sampleSurface, getHighwayInfo, sampleWaterZone } from './terrain.js';
import { WORLD_CONFIG } from './config.js';

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export class VehiclePhysics {
  constructor(spec) {
    this.setVehicle(spec, true);
  }

  setVehicle(spec, resetTransform = false, preserveState = null) {
    this.spec = spec;
    this.p = spec.physics;
    this.d = spec.dimensions;

    if (preserveState) {
      this.x = preserveState.x;
      this.z = preserveState.z;
      this.yaw = preserveState.yaw;
      const spd = preserveState.speed || 0;
      this.vx = Math.sin(this.yaw) * spd;
      this.vz = Math.cos(this.yaw) * spd;
      this.vy = 0;
      this.yawRate = 0;
      this.steer = 0;
      this.wheelSpin = 0;
      this.bodyPitch = preserveState.pitch || 0;
      this.bodyRoll = 0;
      this.pitchVel = 0;
      this.rollVel = 0;
      const gH = sampleSurface(this.x, this.z).height;
      this.y = gH + this.d.rideHeight + 0.04;
      this.wheelHeights = [gH, gH, gH, gH];
      this.wheelCompressions = [0.08, 0.08, 0.08, 0.08];
    } else if (resetTransform || this.x === undefined) {
      const sp = WORLD_CONFIG.landmarks.spawn;
      this.x = sp.x;
      this.z = sp.z;
      this.yaw = sp.yaw;
      this.vx = 0;
      this.vz = 0;
      this.vy = 0;
      this.yawRate = 0;
      this.steer = 0;
      this.wheelSpin = 0;
      this.bodyPitch = 0;
      this.bodyRoll = 0;
      this.pitchVel = 0;
      this.rollVel = 0;
      const gH = sampleSurface(this.x, this.z).height;
      this.y = gH + this.d.rideHeight + 0.14;
      this.wheelHeights = [gH, gH, gH, gH];
      this.wheelCompressions = [0.15, 0.15, 0.15, 0.15];
    } else {
      // Live car switch right on the spot! Gently pop up so taller SUV doesn't clip
      const gH = sampleSurface(this.x, this.z).height;
      this.y = Math.max(this.y, gH + this.d.rideHeight + 0.25);
      this.vy = Math.max(this.vy, 1.2);
    }

    this.speed = 0;
    this.forwardSpeed = 0;
    this.lateralSpeed = 0;
    this.gear = 1;
    this.rpmNorm = 0.18;
    this.surface = 'asphalt';
    this.isBraking = false;
    this.isDrifting = false;
    this.skidAmount = 0;
    this.lastBumpEvent = 0;
    this.airborne = false;
    this.nitro = 100;         // 0..100 rechargeable NOS tank
    this.nitroActive = false;
    this.airTime = 0;
    this.onRamp = false;
    this.rampLaunched = false;
    this.rampSlope = 0.22;
    this.lastStuntBonus = null;
    this.waterZone = 'dry';
    this.waterDepth = 0;
    this.waterLevel = -99;
    this.engineStalled = false;
    this.accum = 0;
  }

  resetToRoad() {
    if (this.waterBody === 'sea' || (this.z < -312 && Math.abs(this.x) < 185)) {
      this.x = Math.max(-105, Math.min(105, this.x));
      this.z = -296;
      this.yaw = 0; // Face south toward dry beach shacks & coastal boulevard
    } else {
      const hw = getHighwayInfo(this.x, this.z);
      if (hw.dist < 160) {
        this.x = hw.px;
        this.z = hw.pz;
        this.yaw = Math.atan2(-hw.nz, hw.nx) + Math.PI;
      } else {
        const sp = WORLD_CONFIG.landmarks.spawn;
        this.x = sp.x;
        this.z = sp.z;
        this.yaw = sp.yaw;
      }
    }
    const gH = sampleSurface(this.x, this.z).height;
    this.y = gH + this.d.rideHeight + 0.35;
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;
    this.yawRate = 0;
    this.bodyPitch = 0;
    this.bodyRoll = 0;
    this.pitchVel = 0;
    this.rollVel = 0;
    this.waterZone = 'dry';
    this.waterDepth = 0;
    this.waterBody = null;
    this.engineStalled = false;
  }

  resetMotionState(x, z, yaw, groundY) {
    this.x = x;
    this.z = z;
    this.yaw = yaw || 0;
    const baseY = Number.isFinite(groundY) ? groundY : sampleSurface(x, z).height;
    this.y = baseY + (this.p.meshGroundAnchored ? 0.03 : this.d.rideHeight + 0.08);
    this.wheelHeights = [baseY, baseY, baseY, baseY];
    this.wheelCompressions = [0, 0, 0, 0];
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;
    this.yawRate = 0;
    this.steer = 0;
    this.speed = 0;
    this.forwardSpeed = 0;
    this.lateralSpeed = 0;
    this.bodyPitch = 0;
    this.bodyRoll = 0;
    this.pitchVel = 0;
    this.rollVel = 0;
    this.airborne = false;
    this.airTime = 0;
    this.onRamp = false;
    this.rampLaunched = false;
    this.nitroActive = false;
    this.isBraking = false;
    this.isDrifting = false;
    this.skidAmount = 0;
    this.lastBumpEvent = 0;
    this.waterZone = 'dry';
    this.waterDepth = 0;
    this.waterBody = null;
    this.engineStalled = false;
    this.accum = 0;
  }

  update(dt, input, rainFactor = 0, collisionWorld = null) {
    // Clamp frame dt & sub-step at 120Hz for rock-solid suspension springs
    const safeDt = Math.min(dt, 0.05);
    this.accum += safeDt;
    const step = 1 / 120;
    while (this.accum >= step) {
      this.step(step, input, rainFactor, collisionWorld);
      this.accum -= step;
    }
  }

  step(dt, input, rainFactor = 0, collisionWorld = null) {
    const p = this.p;
    const d = this.d;

    // Input mapping
    const throttleIn = input.gas ? 1 : 0;
    const brakeIn = input.brake ? 1 : 0;
    const handbrake = !!input.handbrake;
    const steerIn = (input.left ? 1 : 0) - (input.right ? 1 : 0);

    // Steering response scales slightly softer at very high speeds for controllability
    const speedFactor = clamp(Math.abs(this.forwardSpeed) / 48, 0, 1);
    const maxSteer = p.maxSteerAngle * (1 - speedFactor * 0.42);
    const targetSteer = steerIn * maxSteer;
    const steerRate = steerIn !== 0 ? p.steerSpeed : p.steerReturn;
    this.steer += (targetSteer - this.steer) * Math.min(1, dt * steerRate);

    // World basis vectors (front = +Z, driver's right = -X)
    const sinY = Math.sin(this.yaw);
    const cosY = Math.cos(this.yaw);
    const fwdX = sinY;
    const fwdZ = cosY;
    const rightX = -cosY;
    const rightZ = sinY;

    // Decompose velocity into car local frame
    let vFwd = this.vx * fwdX + this.vz * fwdZ;
    let vLat = this.vx * rightX + this.vz * rightZ;

    // --- 4-WHEEL GROUND & SUSPENSION SAMPLING ---
    const halfWB = d.wheelBase * 0.5;
    const halfTW = d.trackWidth * 0.5;
    const wheelOffsets = [
      { lx: halfTW, lz: halfWB },   // FL (+X)
      { lx: -halfTW, lz: halfWB },  // FR (-X)
      { lx: halfTW, lz: -halfWB },  // RL
      { lx: -halfTW, lz: -halfWB }, // RR
    ];

    let groundedCount = 0;
    let totalSpringForce = 0;
    let surfCounts = { asphalt: 0, ghat: 0, dirt: 0, grass: 0 };
    let avgGroundH = 0;
    let hitBumpStrength = 0;
    const vehHeight = d.chassisHeight ? d.rideHeight + d.chassisHeight : 2.1;

    const wheelGrounds = [0, 0, 0, 0];
    for (let i = 0; i < 4; i++) {
      const wo = wheelOffsets[i];
      // Transform local offset to world XZ
      const wx = this.x - rightX * wo.lx + fwdX * wo.lz;
      const wz = this.z - rightZ * wo.lx + fwdZ * wo.lz;
      const sample = collisionWorld
        ? collisionWorld.resolveDriveSurface(wx, wz, this.y, vehHeight)
        : sampleSurface(wx, wz);
      wheelGrounds[i] = sample.height;
      avgGroundH += sample.height;
      surfCounts[sample.surface] = (surfCounts[sample.surface] || 0) + 1;

      const prevGH = this.wheelHeights[i];
      const deltaGH = sample.height - prevGH;
      if (sample.bumpType && Math.abs(vFwd) > 6 && Math.abs(deltaGH) > 0.008) {
        hitBumpStrength = Math.max(hitBumpStrength, Math.min(1, Math.abs(vFwd) * 0.025));
      }
      this.wheelHeights[i] = sample.height;

      // Wheel hub vertical position based on body heave, pitch & roll
      const attachY = this.y - this.bodyPitch * wo.lz + this.bodyRoll * wo.lx;
      const distToGround = attachY - sample.height;
      // Compensate for static gravity sag so vehicle floats proudly at true d.rideHeight
      const staticSag = (p.mass * 9.81) / p.springK;
      const desiredRest = d.rideHeight + staticSag;
      const compression = desiredRest - distToGround;

      if (compression > -0.14) {
        groundedCount++;
        const clampedComp = clamp(compression, 0, p.suspensionMaxTravel + staticSag + 0.12);
        this.wheelCompressions[i] = Math.max(0, clampedComp - staticSag * 0.5);
        // Spring force upward + vertical damping
        const springF = clampedComp * p.springK * 0.25;
        const dampF = -this.vy * p.dampingC * 0.25;
        totalSpringForce += Math.max(0, springF + dampF);
      } else {
        this.wheelCompressions[i] = 0;
      }
    }

    avgGroundH *= 0.25;
    this.airborne = groundedCount === 0;

    // Pick dominant surface
    let domSurf = 'asphalt';
    let bestC = 0;
    for (const k of Object.keys(surfCounts)) {
      if (surfCounts[k] > bestC) {
        bestC = surfCounts[k];
        domSurf = k;
      }
    }
    this.surface = domSurf;

    // Terrain pitch & roll targets (exact 4-wheel surface plane slope!)
    const frontH = (wheelGrounds[0] + wheelGrounds[1]) * 0.5;
    const rearH = (wheelGrounds[2] + wheelGrounds[3]) * 0.5;
    const leftH = (wheelGrounds[0] + wheelGrounds[2]) * 0.5;
    const rightH = (wheelGrounds[1] + wheelGrounds[3]) * 0.5;
    const maxWheelH = Math.max(wheelGrounds[0], wheelGrounds[1], wheelGrounds[2], wheelGrounds[3]);
    const centerGroundSample = collisionWorld
      ? collisionWorld.resolveDriveSurface(this.x, this.z, this.y, vehHeight)
      : sampleSurface(this.x, this.z);
    const centerGroundH = centerGroundSample.height;
    const terrainPitch = clamp(-Math.atan2(frontH - rearH, d.wheelBase), -0.68, 0.68);
    const terrainRoll = clamp(Math.atan2(leftH - rightH, d.trackWidth), -0.68, 0.68);

    // Highest supported contact plane prevents uphill side/bumper from burying inside convex hill crests or steep slopes!
    const supportPlaneH = Math.max(
      avgGroundH,
      centerGroundH,
      maxWheelH - Math.min(d.trackWidth, d.wheelBase) * 0.34
    );

    // Vertical integration with gravity & bumpstop clearance safety
    const gravity = 9.81;
    const prevVy = this.vy;
    const netAy = (totalSpringForce / p.mass) - gravity;
    this.vy += netAy * dt;
    this.y += this.vy * dt;

    // Soft bumpstop prevents chassis bottoming out or ever sinking into steep hillside triangles!
    const minBodyY = p.meshGroundAnchored
      ? supportPlaneH + 0.02
      : supportPlaneH + Math.max(0.18, d.rideHeight * 0.68);
    if (this.y < minBodyY) {
      if (prevVy < -2.4) {
        hitBumpStrength = Math.max(hitBumpStrength, Math.min(1, (-prevVy - 2.0) * 0.18));
      }
      this.y = minBodyY;
      this.vy = Math.max(0, this.vy * -0.16);
    }

    // Realistic gravity slide-down on absurdly steep cliffs (> ~34° slope) so cars don't climb/clip vertical ridges!
    const slopeGradX = ((frontH - rearH) / d.wheelBase) * fwdX + ((leftH - rightH) / d.trackWidth) * (-rightX);
    const slopeGradZ = ((frontH - rearH) / d.wheelBase) * fwdZ + ((leftH - rightH) / d.trackWidth) * (-rightZ);
    const slopeMag = Math.hypot(slopeGradX, slopeGradZ);
    if (groundedCount > 0 && slopeMag > 0.66) {
      const slideForce = Math.min(16.0, (slopeMag - 0.62) * 18.0) * dt;
      const gInv = 1 / slopeMag;
      this.vx -= slopeGradX * gInv * slideForce;
      this.vz -= slopeGradZ * gInv * slideForce;
      vFwd = this.vx * fwdX + this.vz * fwdZ;
      vLat = this.vx * rightX + this.vz * rightZ;
    }

    // Gentle realistic upward hop when blasting over steep speed breakers at high speed
    if (hitBumpStrength > 0.2 && !this.airborne) {
      this.lastBumpEvent = hitBumpStrength;
      if (Math.abs(vFwd) > 14 && frontH - rearH > 0.04) {
        const kick = (frontH - rearH) * Math.min(Math.abs(vFwd), 40) * 1.45 * p.bumpImpactScale * dt;
        this.vy = Math.min(this.vy + kick, 2.1 * p.bumpImpactScale);
      }
    } else {
      this.lastBumpEvent = Math.max(0, this.lastBumpEvent - dt * 3);
    }

    // Track stunt ramp contact & launch cleanly off the high lip with parabolic hang-time!
    const centerSample = collisionWorld?.isSeparateMap
      ? centerGroundSample
      : sampleSurface(this.x, this.z, true);
    const wasOnRamp = this.onRamp;
    this.onRamp = centerSample.bumpType === 'ramp';
    if (this.onRamp && centerSample.rampSlope) {
      this.rampSlope = centerSample.rampSlope;
      if (Math.abs(vFwd) > 10) {
        const launchVy = Math.min(12.2, Math.abs(vFwd) * this.rampSlope * 1.28);
        if (launchVy > this.vy) this.vy = launchVy;
        this.rampLaunched = true;
      }
    } else if (wasOnRamp && this.rampLaunched && Math.abs(vFwd) > 10) {
      // Extra crisp release kick as wheels clear the ramp crest!
      const lipVy = Math.min(12.6, Math.abs(vFwd) * this.rampSlope * 1.38);
      this.vy = Math.max(this.vy, lipVy);
    }

    // Air-time & clean landing stunt bonus detection!
    if (this.airborne || (this.y - avgGroundH > d.rideHeight + 0.45 && this.vy > -10)) {
      this.airTime += dt;
    } else if (this.airTime > 0) {
      if (this.rampLaunched && this.airTime >= 0.36) {
        this.lastStuntBonus = {
          airTime: this.airTime,
          bonusNitro: Math.min(40, Math.round(this.airTime * 22)),
        };
        this.nitro = Math.min(100, this.nitro + this.lastStuntBonus.bonusNitro);
      }
      this.airTime = 0;
      this.rampLaunched = false;
    }

    // --- WATER / POND / RIVER / SEA PHYSICS ---
    const waterInfo = sampleWaterZone(this.x, this.z, avgGroundH);
    this.waterZone = waterInfo.zone;
    this.waterDepth = waterInfo.depth;
    this.waterLevel = waterInfo.waterLevel;
    this.waterBody = waterInfo.body;
    // Tall vehicles (Thar/Truck/Bus) ford slightly deeper water before engine stalls!
    const stallThreshold = Math.max(0.62, d.rideHeight + d.chassisHeight * 0.42);
    if (waterInfo.inWater && waterInfo.depth >= stallThreshold) {
      this.waterZone = 'deep';
      this.engineStalled = true;
    } else if (!waterInfo.inWater && this.engineStalled) {
      // Keep stalled until rescued/respawned
    }

    // --- NITRO BOOST (NOS) TANK DRAIN & RECHARGE ---
    const wantsNitro = !!(input.sprint || input.nitro);
    const canNitro = !this.engineStalled && wantsNitro && this.nitro > 1.5 && !brakeIn && !handbrake;
    this.nitroActive = canNitro;
    if (this.nitroActive) {
      this.nitro = Math.max(0, this.nitro - 29 * dt);
    } else {
      // Recharge steadily, faster at high speed or while drifting!
      const baseCharge = 5.0;
      const speedBonus = Math.abs(vFwd) > 22 ? 6.5 : 0;
      const driftBonus = this.isDrifting ? 15.0 : 0;
      this.nitro = Math.min(100, this.nitro + (baseCharge + speedBonus + driftBonus) * dt);
    }

    // --- HORIZONTAL DRIVETRAIN & GRIP ---
    const wetGripScale = 1 - Math.min(1, Math.max(0, rainFactor)) * 0.24;
    const waterGripScale = this.waterZone === 'shallow' ? 0.72 : this.waterZone === 'deep' ? 0.45 : 1.0;
    const surfaceGrip = ((domSurf === 'asphalt' || domSurf === 'ghat')
      ? p.tireGripAsphalt
      : domSurf === 'dirt'
        ? p.tireGripDirt
        : domSurf === 'sand'
          ? p.tireGripDirt * 0.82 // Firm wet beach sand: softer, fun & driftier!
          : p.tireGripGrass) * wetGripScale * waterGripScale;
    const powerScale = (domSurf === 'asphalt' || domSurf === 'ghat')
      ? 1.0
      : domSurf === 'dirt'
        ? p.offroadPowerFactor
        : domSurf === 'sand'
          ? p.offroadPowerFactor * 0.9
          : p.offroadPowerFactor * 0.88;

    const isHeavy = p.engineType === 'heavy_diesel';
    const effectiveMaxSpeed = this.nitroActive ? p.maxSpeed * (isHeavy ? 1.18 : 1.32) : p.maxSpeed;
    let longAccel = 0;
    this.isBraking = false;

    if (groundedCount > 0) {
      // Authentic hill-climb slope gravity component (uphill terrainPitch < 0 pulls back gently!)
      const slopeFactor = p.slopeFactor ?? 0.55;
      if (Math.abs(vFwd) > 0.08 || throttleIn > 0 || !handbrake) {
        longAccel += 9.81 * Math.sin(terrainPitch) * slopeFactor;
      }

      if (!this.engineStalled && (throttleIn > 0 || this.nitroActive)) {
        if (vFwd < -1.0) {
          // Braking while reversing
          longAccel += p.brakeForce / p.mass;
          this.isBraking = true;
        } else {
          // Torque tapers smoothly near top speed; Nitro adds explosive burst on sports cars (modest turbo on trucks/buses)
          const speedRatio = clamp(vFwd / effectiveMaxSpeed, 0, 1);
          const torqueCurve = 1.0 - Math.pow(speedRatio, isHeavy ? 2.2 : 1.85) * 0.72;
          const nosMult = this.nitroActive ? (isHeavy ? 1.32 : 1.72) : 1.0;
          longAccel += (p.engineForce * powerScale * torqueCurve * nosMult) / p.mass;
        }
      }

      if (brakeIn > 0) {
        this.isBraking = true;
        if (vFwd > 0.8) {
          // Foot braking
          longAccel -= p.brakeForce / p.mass;
        } else if (!this.engineStalled) {
          // Smooth Reverse gear
          const revRatio = clamp(-vFwd / p.reverseSpeed, 0, 1);
          longAccel -= (p.engineForce * 0.62 * (1 - revRatio * 0.8)) / p.mass;
        }
      }

      if (handbrake) {
        this.isBraking = true;
        longAccel -= Math.sign(vFwd) * Math.min(Math.abs(vFwd) * 4.5, 9.5);
        if (Math.abs(vFwd) < 0.25 && !throttleIn && !brakeIn) vFwd = 0;
      }

      // Rolling resistance (stronger on dirt/sand/grass)
      const rrMult = domSurf === 'grass' ? 2.1 : domSurf === 'sand' ? 1.65 : domSurf === 'dirt' ? 1.4 : 1.0;
      if (Math.abs(vFwd) > 0.05) {
        longAccel -= Math.sign(vFwd) * (p.rollingResist * rrMult) / p.mass;
      } else if (!throttleIn && !brakeIn && !this.nitroActive && Math.abs(Math.sin(terrainPitch)) < 0.04) {
        vFwd = 0;
      }
    }

    // Hydrodynamic water drag & gentle deep-water bobbing/sinking
    if (this.waterZone === 'shallow') {
      const drag = Math.min(2.6, 0.95 + this.waterDepth * 2.4);
      vFwd *= Math.exp(-drag * dt);
      vLat *= Math.exp(-drag * 0.6 * dt);
    } else if (this.waterZone === 'deep') {
      vFwd *= Math.exp(-3.8 * dt);
      vLat *= Math.exp(-2.8 * dt);
      // Slowly float/sink gently below water surface!
      const floatTarget = this.waterLevel - 0.14;
      this.y += (floatTarget - this.y) * Math.min(1, dt * 1.45);
      this.vy *= 0.6;
    }

    // Aerodynamic drag
    longAccel -= (vFwd * Math.abs(vFwd) * p.dragCoeff) / p.mass;
    vFwd += longAccel * dt;
    vFwd = clamp(vFwd, -p.reverseSpeed, effectiveMaxSpeed * 1.05);

    // Steering yaw kinematics + realistic drift slip!
    const effectiveGrip = handbrake ? surfaceGrip * p.handbrakeGrip : surfaceGrip;
    const isSteering = Math.abs(this.steer) > 0.015;
    if (groundedCount > 0) {
      // Bicycle model yaw rate blended with speed sensitivity
      const speedTurn = Math.abs(vFwd) > 0.3 ? clamp(vFwd / d.wheelBase, -8.5, 8.5) : 0;
      const desiredYawRate = Math.tan(this.steer) * speedTurn * (handbrake ? 1.48 : 0.82);
      const yawLerp = handbrake ? 5.2 : 8.5;
      this.yawRate += (desiredYawRate - this.yawRate) * Math.min(1, dt * yawLerp);
      // Damp yaw gently when stopped
      if (Math.abs(vFwd) < 0.4) this.yawRate *= 0.85;
      this.yaw += this.yawRate * dt;

      // Lateral tire friction (allows smooth controllable powerslides on handbrake/dirt!)
      const latKill = effectiveGrip * (handbrake ? 1.9 : 5.2);
      vLat *= Math.exp(-latKill * dt);

      // Slight lateral push during hard handbrake turn for juicy drifting
      if (handbrake && isSteering && Math.abs(vFwd) > 6) {
        vLat -= Math.sign(this.steer) * Math.abs(vFwd) * 0.65 * dt;
      }
    } else {
      vLat *= Math.exp(-0.2 * dt);
      this.yawRate *= 0.96;
    }

    // Drift / skid telemetry for particles & tire audio
    const slip = Math.abs(vLat);
    this.isDrifting = (slip > 2.6 || (handbrake && Math.abs(vFwd) > 5)) && groundedCount > 0;
    this.skidAmount = clamp(
      (slip / 8.5) + (handbrake && Math.abs(vFwd) > 4 ? 0.55 : 0) + (brakeIn && Math.abs(vFwd) > 16 ? 0.45 : 0),
      0, 1
    );

    // Reconstruct world velocity
    const newSin = Math.sin(this.yaw);
    const newCos = Math.cos(this.yaw);
    this.vx = vFwd * newSin - vLat * newCos;
    this.vz = vFwd * newCos + vLat * newSin;

    this.x += this.vx * dt;
    this.z += this.vz * dt;

    // Gentle world boundary guard inside active map bounds (Vyara ±392m, Jungle ±296m)
    const maxBound = collisionWorld?.mapHalfBound || (WORLD_CONFIG.halfSize - 68);
    if (Math.abs(this.x) > maxBound) {
      this.x = Math.sign(this.x) * maxBound;
      this.vx *= -0.35;
    }
    if (Math.abs(this.z) > maxBound) {
      this.z = Math.sign(this.z) * maxBound;
      this.vz *= -0.35;
    }

    // Store kinematic telemetry
    this.forwardSpeed = vFwd;
    this.lateralSpeed = vLat;
    this.speed = Math.hypot(this.vx, this.vz);
    this.wheelSpin += (vFwd / d.wheelRadius) * dt;

    // Dynamic body Pitch (squat on accel, nose-dive on braking) & Roll (lean into turns!)
    const accelG = clamp(longAccel / 12, -1, 1);
    const latG = clamp((vFwd * this.yawRate) / 14, -1.2, 1.2);
    const targetPitch = terrainPitch - accelG * 0.052 * p.bumpImpactScale;
    const rollStiff = 15000 / Math.max(8000, p.antiRoll);
    const targetRoll = terrainRoll + latG * 0.068 * rollStiff;

    // Critically-damped spring for smooth realistic body motion (allows full steep hillside tilt!)
    this.pitchVel += (targetPitch - this.bodyPitch) * 68 * dt - this.pitchVel * 11.2 * dt;
    this.rollVel += (targetRoll - this.bodyRoll) * 64 * dt - this.rollVel * 10.6 * dt;
    this.bodyPitch = clamp(this.bodyPitch + this.pitchVel * dt, -0.68, 0.68);
    this.bodyRoll = clamp(this.bodyRoll + this.rollVel * dt, -0.68, 0.68);

    // Automatic transmission gear & RPM curve
    const absSpd = Math.abs(vFwd);
    if (vFwd < -0.5) {
      this.gear = 'R';
      this.rpmNorm = clamp(absSpd / p.reverseSpeed, 0.2, 0.92);
    } else if (absSpd < 0.4) {
      this.gear = 'N';
      this.rpmNorm = throttleIn ? 0.45 : 0.14;
    } else {
      const ratio = absSpd / p.maxSpeed;
      const gFloat = ratio * p.maxGears;
      const gNum = clamp(Math.floor(gFloat) + 1, 1, p.maxGears);
      this.gear = gNum;
      const bandMin = (gNum - 1) / p.maxGears;
      const bandWidth = 1 / p.maxGears;
      this.rpmNorm = clamp(0.28 + ((ratio - bandMin) / bandWidth) * 0.70, 0.22, 0.99);
    }
  }
}

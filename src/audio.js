// Procedural Web Audio API sound synthesizer (zero external MP3 assets required!)
// - Dynamic sports-car engine (sub-bass rumble + dual oscillators + soft exhaust waveshaper + gear-shift blip/pop)
// - Loud dual-tone Indian highway pressure horn (H key / touch button)
// - Dual-band tire screech (handbrake, drifting, & hard asphalt braking)
// - Gravel/dirt road rumble
// - Surface-aware footstep audio when exploring on foot (Idle/Walk/Run)
// - Suspension bump thuds, directional crash crunch, & repair shop ratchet + chime

function makeSaturationCurve(amount = 18) {
  const n = 256;
  const curve = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / n - 1;
    curve[i] = ((3 + amount) * x * 20 * (Math.PI / 180)) / (Math.PI + amount * Math.abs(x));
  }
  return curve;
}

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.initialized = false;
    this.engineOsc1 = null;
    this.engineOsc2 = null;
    this.engineSub = null;
    this.engineGain = null;
    this.engineFilter = null;
    this.hornGain = null;
    this.hornOsc1 = null;
    this.hornOsc2 = null;
    this.hornOsc3 = null;
    this.hornFilter = null;
    this.skidGain = null;
    this.skidFilter = null;
    this.skidHiFilter = null;
    this.gravelGain = null;
    this.masterGain = null;
    this.noiseBuf = null;
    this.lastThudTime = 0;
    this.lastGear = 'N';
    this.shiftDip = 0;
    this.stepAccum = 0;
  }

  init() {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.45;
      this.masterGain.connect(this.ctx.destination);

      // Gentle master limiter/compressor so horn + engine + crash never clip!
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -10;
      comp.ratio.value = 6;
      comp.attack.value = 0.004;
      comp.release.value = 0.14;
      comp.connect(this.masterGain);
      this.bus = comp;

      // Reusable 1.5s white noise buffer for tire skid, gravel, footsteps & crash crunch
      const bufSize = Math.floor(this.ctx.sampleRate * 1.5);
      this.noiseBuf = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
      const data = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) data[i] = Math.random() * 2 - 1;

      // === 1. SPORTS CAR ENGINE SYNTH (sub rumble + 2 detuned oscillators -> warm waveshaper -> lowpass) ===
      this.engineFilter = this.ctx.createBiquadFilter();
      this.engineFilter.type = 'lowpass';
      this.engineFilter.frequency.value = 340;
      this.engineFilter.Q.value = 3.1;

      const exhaustDrive = this.ctx.createWaveShaper();
      exhaustDrive.curve = makeSaturationCurve(14);
      exhaustDrive.oversample = '2x';

      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0.0;

      this.engineOsc1 = this.ctx.createOscillator();
      this.engineOsc2 = this.ctx.createOscillator();
      this.engineSub = this.ctx.createOscillator();
      this.engineOsc1.type = 'sawtooth';
      this.engineOsc2.type = 'sawtooth';
      this.engineSub.type = 'triangle';
      this.engineOsc1.frequency.value = 72;
      this.engineOsc2.frequency.value = 108;
      this.engineSub.frequency.value = 36;

      const osc2SubGain = this.ctx.createGain();
      osc2SubGain.gain.value = 0.34;
      const subGain = this.ctx.createGain();
      subGain.gain.value = 0.55;

      this.engineOsc1.connect(exhaustDrive);
      this.engineOsc2.connect(osc2SubGain);
      osc2SubGain.connect(exhaustDrive);
      this.engineSub.connect(subGain);
      subGain.connect(this.engineFilter);
      exhaustDrive.connect(this.engineFilter);
      this.engineFilter.connect(this.engineGain);
      this.engineGain.connect(this.bus);

      this.engineOsc1.start();
      this.engineOsc2.start();
      this.engineSub.start();

      // === 2. LOUD DUAL-TONE INDIAN HIGHWAY PRESSURE HORN ===
      this.hornGain = this.ctx.createGain();
      this.hornGain.gain.value = 0;

      this.hornOsc1 = this.ctx.createOscillator();
      this.hornOsc2 = this.ctx.createOscillator();
      this.hornOsc3 = this.ctx.createOscillator();
      this.hornOsc1.type = 'sawtooth';
      this.hornOsc2.type = 'sawtooth';
      this.hornOsc3.type = 'square';
      this.hornOsc1.frequency.value = 392;  // G4 deep truck/car air horn base
      this.hornOsc2.frequency.value = 494;  // B4 classic bright major-third dual-tone Indian horn!
      this.hornOsc3.frequency.value = 784;  // G5 crisp harmonic brass bite

      const horn3Gain = this.ctx.createGain();
      horn3Gain.gain.value = 0.16;

      this.hornFilter = this.ctx.createBiquadFilter();
      this.hornFilter.type = 'bandpass';
      this.hornFilter.frequency.value = 1280;
      this.hornFilter.Q.value = 0.85;

      this.hornOsc1.connect(this.hornFilter);
      this.hornOsc2.connect(this.hornFilter);
      this.hornOsc3.connect(horn3Gain);
      horn3Gain.connect(this.hornFilter);
      this.hornFilter.connect(this.hornGain);
      this.hornGain.connect(this.bus);

      this.hornOsc1.start();
      this.hornOsc2.start();
      this.hornOsc3.start();

      // === 3. DUAL-BAND TIRE SCREECH (drift / handbrake / hard braking on asphalt) ===
      const skidSrc = this.ctx.createBufferSource();
      skidSrc.buffer = this.noiseBuf;
      skidSrc.loop = true;

      this.skidFilter = this.ctx.createBiquadFilter();
      this.skidFilter.type = 'bandpass';
      this.skidFilter.frequency.value = 1480;
      this.skidFilter.Q.value = 4.2;

      this.skidHiFilter = this.ctx.createBiquadFilter();
      this.skidHiFilter.type = 'bandpass';
      this.skidHiFilter.frequency.value = 2580;
      this.skidHiFilter.Q.value = 6.0;

      const skidHiGain = this.ctx.createGain();
      skidHiGain.gain.value = 0.38;

      this.skidGain = this.ctx.createGain();
      this.skidGain.gain.value = 0;

      skidSrc.connect(this.skidFilter);
      skidSrc.connect(this.skidHiFilter);
      this.skidFilter.connect(this.skidGain);
      this.skidHiFilter.connect(skidHiGain);
      skidHiGain.connect(this.skidGain);
      this.skidGain.connect(this.bus);
      skidSrc.start();

      // === 4. GRAVEL / DIRT TRAIL ROLLING NOISE ===
      const gravelSrc = this.ctx.createBufferSource();
      gravelSrc.buffer = this.noiseBuf;
      gravelSrc.loop = true;
      const gravelFilter = this.ctx.createBiquadFilter();
      gravelFilter.type = 'lowpass';
      gravelFilter.frequency.value = 620;
      this.gravelGain = this.ctx.createGain();
      this.gravelGain.gain.value = 0;
      gravelSrc.connect(gravelFilter);
      gravelFilter.connect(this.gravelGain);
      this.gravelGain.connect(this.bus);
      gravelSrc.start();

      // === 5. SOFT AMBIENT MONSOON RAIN (gentle roof/road rain hiss + distant patter shimmer) ===
      const rainSrc = this.ctx.createBufferSource();
      rainSrc.buffer = this.noiseBuf;
      rainSrc.loop = true;
      const rainLp = this.ctx.createBiquadFilter();
      rainLp.type = 'lowpass';
      rainLp.frequency.value = 1850;
      const rainHp = this.ctx.createBiquadFilter();
      rainHp.type = 'highpass';
      rainHp.frequency.value = 420;
      this.rainGain = this.ctx.createGain();
      this.rainGain.gain.value = 0;
      rainSrc.connect(rainHp);
      rainHp.connect(rainLp);
      rainLp.connect(this.rainGain);
      this.rainGain.connect(this.bus);
      rainSrc.start();

      // === 6. INDIAN POLICE JEEP SIREN (alternating wail / yelp routed through Mute bus) ===
      this.sirenOsc = this.ctx.createOscillator();
      this.sirenOsc.type = 'sawtooth';
      this.sirenOsc.frequency.value = 720;
      this.sirenFilter = this.ctx.createBiquadFilter();
      this.sirenFilter.type = 'bandpass';
      this.sirenFilter.frequency.value = 1120;
      this.sirenFilter.Q.value = 1.65;
      this.sirenGain = this.ctx.createGain();
      this.sirenGain.gain.value = 0;
      this.sirenOsc.connect(this.sirenFilter);
      this.sirenFilter.connect(this.sirenGain);
      this.sirenGain.connect(this.bus);
      this.sirenOsc.start();

      // === 7. SUBTLE WATER SPLASH / WADING SOUND ===
      const splashSrc = this.ctx.createBufferSource();
      splashSrc.buffer = this.noiseBuf;
      splashSrc.loop = true;
      const splashBp = this.ctx.createBiquadFilter();
      splashBp.type = 'bandpass';
      splashBp.frequency.value = 1150;
      splashBp.Q.value = 0.7;
      this.splashGain = this.ctx.createGain();
      this.splashGain.gain.value = 0;
      splashSrc.connect(splashBp);
      splashBp.connect(this.splashGain);
      this.splashGain.connect(this.bus);
      splashSrc.start();

      // === 8. AMBIENT OCEAN WAVES (slow rolling surf swell near Sea Beach) ===
      const waveSrc = this.ctx.createBufferSource();
      waveSrc.buffer = this.noiseBuf;
      waveSrc.loop = true;
      this.waveLp = this.ctx.createBiquadFilter();
      this.waveLp.type = 'lowpass';
      this.waveLp.frequency.value = 340;
      this.waveGain = this.ctx.createGain();
      this.waveGain.gain.value = 0;
      waveSrc.connect(this.waveLp);
      this.waveLp.connect(this.waveGain);
      this.waveGain.connect(this.bus);
      waveSrc.start();

      this.initialized = true;
    } catch {
      // Fail gracefully if Web Audio is unavailable
    }
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.45, this.ctx.currentTime, 0.04);
    }
  }

  playGearShiftPop(isUpshift = true) {
    if (!this.initialized || !this.ctx || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const len = Math.floor(this.ctx.sampleRate * 0.075);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.24));
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = isUpshift ? 340 : 520;
    filter.Q.value = 1.8;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(isUpshift ? 0.16 : 0.09, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.bus);
    src.start(now);
  }

  playFootstep(surface = 'asphalt', isRunning = false) {
    if (!this.initialized || !this.ctx || this.muted || this.ctx.state !== 'running' || !this.noiseBuf) return;
    const now = this.ctx.currentTime;
    const isSoft = surface === 'grass' || surface === 'dirt';
    const dur = isSoft ? 0.085 : 0.05;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const offset = Math.random() * 1.1;

    const filter = this.ctx.createBiquadFilter();
    filter.type = isSoft ? 'lowpass' : 'bandpass';
    filter.frequency.value = isSoft
      ? (520 + Math.random() * 240)
      : (980 + Math.random() * 480);
    filter.Q.value = isSoft ? 0.9 : 2.1;

    const gain = this.ctx.createGain();
    const vol = (isRunning ? 0.14 : 0.085) * (isSoft ? 1.15 : 0.95);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.bus);
    src.start(now, offset, dur + 0.01);
  }

  update({
    dt = 0.016,
    rpmNorm = 0,
    throttle = 0,
    speedAbs = 0,
    skidAmount = 0,
    isBraking = false,
    handbrake = false,
    gear = 'N',
    surface = 'asphalt',
    vehiclePhysics,
    horn = false,
    nitroActive = false,
    rainFactor = 0,
    onFoot = false,
    playerSpeed = 0,
    playerGrounded = true,
    playerRunning = false,
    policeStars = 0,
    policeDist = Infinity,
    waterZone = 'dry',
    gamPeaceFactor = 0,
    beachWaveFactor = 0,
  }) {
    if (!this.initialized || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const peaceAtten = 1 - Math.max(0, Math.min(1, gamPeaceFactor)) * 0.45;

    // Detect forward gear shifts for crisp supercar upshift blip & exhaust pop
    if (!onFoot && gear !== this.lastGear) {
      const prevNum = Number(this.lastGear);
      const currNum = Number(gear);
      if (Number.isFinite(prevNum) && Number.isFinite(currNum) && prevNum >= 1 && currNum >= 1) {
        if (currNum > prevNum && speedAbs > 6) {
          this.shiftDip = 0.22;
          this.playGearShiftPop(true);
        } else if (currNum < prevNum && speedAbs > 8) {
          this.playGearShiftPop(false);
        }
      }
      this.lastGear = gear;
    }
    if (this.shiftDip > 0.001) {
      this.shiftDip *= Math.exp(-14 * dt);
    }

    const base = vehiclePhysics.enginePitchBase;
    const max = vehiclePhysics.enginePitchMax;
    const nosPitchBoost = (!onFoot && nitroActive) ? 1.24 : 1.0;
    const effectiveRpm = Math.max(0.04, rpmNorm * (1 - this.shiftDip));
    const targetFreq = (base + (max - base) * Math.min(1.08, effectiveRpm)) * nosPitchBoost;

    const isHeavyDiesel = vehiclePhysics.engineType === 'heavy_diesel';
    const isAuto = vehiclePhysics.engineType === 'auto';
    const isBike = vehiclePhysics.engineType === 'bike';
    // Subtle rhythmic combustion chug makes heavy diesel trucks & ST buses unmistakable!
    const chug = isHeavyDiesel ? Math.sin(now * (24 + effectiveRpm * 34)) * 0.14 : (isBike ? Math.sin(now * (42 + effectiveRpm * 76)) * 0.08 : 0);

    // Harmonic interval per engine type (exotic V8/V10 scream vs torquey diesel SUV vs bike single-cyl vs auto)
    const ratio = vehiclePhysics.engineType === 'v10'
      ? 1.5
      : (vehiclePhysics.engineType === 'diesel' || isHeavyDiesel)
        ? 0.5
        : isBike
          ? 2.0
          : isAuto
            ? 2.0
            : 1.25;

    this.engineOsc1.frequency.setTargetAtTime(targetFreq, now, 0.032);
    this.engineOsc2.frequency.setTargetAtTime(targetFreq * ratio, now, 0.032);
    this.engineSub.frequency.setTargetAtTime(targetFreq * (isHeavyDiesel ? 0.45 : 0.5), now, 0.04);

    const filterFreq = (isHeavyDiesel
      ? 165 + effectiveRpm * 240 + throttle * 135
      : isBike
        ? 520 + effectiveRpm * 1320 + throttle * 460
        : vehiclePhysics.engineType === 'diesel'
          ? 220 + effectiveRpm * 430 + throttle * 180
          : isAuto
            ? 420 + effectiveRpm * 760 + throttle * 260
            : 340 + effectiveRpm * 1080 + throttle * 520) + (nitroActive && !onFoot ? 680 : 0);
    this.engineFilter.frequency.setTargetAtTime(filterFreq, now, 0.04);

    // Fade engine down to a soft distant purr when walking on foot
    const engBaseVol = isHeavyDiesel ? 0.115 : (isBike ? 0.072 : 0.08);
    const engVol = onFoot
      ? 0.025
      : Math.max(0.02, (engBaseVol + throttle * (isHeavyDiesel ? 0.165 : (isBike ? 0.135 : 0.145)) + Math.min(0.085, speedAbs * 0.0022) + (nitroActive ? 0.095 : 0)) * (1 - this.shiftDip * 0.35) * (1 + chug));
    this.engineGain.gain.setTargetAtTime(engVol * peaceAtten, now, 0.06);

    // Dynamic Vehicle Horn: booming 3-tone air horn vs snappy bike beep-beep vs auto horn vs twin-tone car horn!
    const hornType = vehiclePhysics.hornType || 'car';
    const targetHorn = horn ? (hornType === 'air_horn' ? 0.44 : (hornType === 'bike_horn' ? 0.30 : 0.34)) : 0;
    this.hornGain.gain.setTargetAtTime(targetHorn, now, horn ? 0.008 : 0.03);
    if (horn) {
      if (hornType === 'air_horn') {
        // Classic deep Indian highway Truck/ST Bus musical 3-tone air horn (Bb3 + D4 + F4)!
        const airFlutter = Math.sin(now * 38) * 5.2;
        this.hornFilter.frequency.setTargetAtTime(860, now, 0.02);
        this.hornOsc1.frequency.setTargetAtTime(233 + airFlutter, now, 0.015);
        this.hornOsc2.frequency.setTargetAtTime(294 + airFlutter * 1.08, now, 0.015);
        this.hornOsc3.frequency.setTargetAtTime(349 + airFlutter * 1.15, now, 0.015);
      } else if (hornType === 'bike_horn') {
        // Sharp Indian motorcycle "beep-beep" piezo tone!
        const pulse = Math.sin(now * 26) > 0.05 ? 1.0 : 0.25;
        this.hornGain.gain.setTargetAtTime(targetHorn * pulse, now, 0.008);
        this.hornFilter.frequency.setTargetAtTime(2150, now, 0.015);
        this.hornOsc1.frequency.setTargetAtTime(740, now, 0.01);
        this.hornOsc2.frequency.setTargetAtTime(988, now, 0.01);
        this.hornOsc3.frequency.setTargetAtTime(1480, now, 0.01);
      } else if (hornType === 'auto_horn') {
        const buzz = Math.sin(now * 52) * 3.0;
        this.hornFilter.frequency.setTargetAtTime(1650, now, 0.02);
        this.hornOsc1.frequency.setTargetAtTime(587 + buzz, now, 0.015);
        this.hornOsc2.frequency.setTargetAtTime(740 + buzz, now, 0.015);
        this.hornOsc3.frequency.setTargetAtTime(1174 + buzz, now, 0.015);
      } else {
        const flutter = Math.sin(now * 44) * 3.5;
        this.hornFilter.frequency.setTargetAtTime(1280, now, 0.02);
        this.hornOsc1.frequency.setTargetAtTime(392 + flutter, now, 0.015);
        this.hornOsc2.frequency.setTargetAtTime(494 + flutter * 1.15, now, 0.015);
        this.hornOsc3.frequency.setTargetAtTime(784 + flutter, now, 0.015);
      }
    }

    // Dual-band tire screech on handbrake, drifting, or hard braking on asphalt
    const isPaved = surface === 'asphalt' || surface === 'ghat';
    const brakeSlip = (isPaved && !onFoot && isBraking && speedAbs > 8.5)
      ? Math.min(0.45, (speedAbs - 8.5) * 0.028)
      : 0;
    const handbrakeSlip = (isPaved && !onFoot && handbrake && speedAbs > 4.5)
      ? Math.min(0.7, speedAbs * 0.038)
      : 0;
    const combinedSkid = onFoot ? 0 : Math.max(skidAmount, brakeSlip, handbrakeSlip);
    const skidVol = isPaved ? Math.min(0.19, combinedSkid * 0.15) * peaceAtten : 0;
    this.skidGain.gain.setTargetAtTime(skidVol, now, 0.035);
    const squealBase = 1320 + Math.min(620, speedAbs * 14);
    this.skidFilter.frequency.setTargetAtTime(squealBase, now, 0.05);
    this.skidHiFilter.frequency.setTargetAtTime(squealBase * 1.72, now, 0.05);

    // Gravel / dirt trail noise (quieter inside peaceful Gam)
    const gravelVol = (!onFoot && !isPaved && speedAbs > 2)
      ? Math.min(0.14, (speedAbs / 35) * 0.11 + skidAmount * 0.05) * peaceAtten
      : 0;
    this.gravelGain.gain.setTargetAtTime(gravelVol, now, 0.05);

    // Soft ambient Monsoon (Varsad) rain hiss (respects Mute button via masterGain!)
    if (this.rainGain) {
      const rainVol = Math.max(0, Math.min(1, rainFactor)) * 0.14;
      this.rainGain.gain.setTargetAtTime(rainVol, now, 0.18);
    }

    // Soft ambient bird chirps inside peaceful Gam countryside!
    if (gamPeaceFactor > 0.2 && !this.muted) {
      this.birdTimer = (this.birdTimer ?? 0.5) - dt;
      if (this.birdTimer <= 0) {
        this.birdTimer = 1.6 + Math.random() * 2.5;
        this.playBirdChirp(gamPeaceFactor);
      }
    }

    // Realistic alternating wail / yelp Police Siren (fades cleanly with distance & respects Mute!)
    if (this.sirenGain && this.sirenOsc) {
      if (policeStars > 0 && policeDist < 120) {
        const proximity = Math.pow(Math.max(0, 1 - policeDist / 120), 1.45);
        const isYelp = policeDist < 30;
        const rate = isYelp ? 5.6 : 1.75; // Fast urgent yelp close up, sweeping wail from afar!
        const sweep = (Math.sin(now * Math.PI * rate) + 1) * 0.5;
        const freq = isYelp ? (710 + sweep * 740) : (620 + sweep * 660);
        this.sirenOsc.frequency.setTargetAtTime(freq, now, 0.025);
        this.sirenFilter.frequency.setTargetAtTime(980 + sweep * 650, now, 0.03);
        this.sirenGain.gain.setTargetAtTime(0.025 + proximity * 0.145, now, 0.06);
      } else {
        this.sirenGain.gain.setTargetAtTime(0, now, 0.1);
      }
    }

    // Subtle water wading / splash hiss scaled by vehicle speed!
    if (this.splashGain) {
      const targetSplash = (waterZone !== 'dry' && !onFoot && speedAbs > 0.6)
        ? Math.min(0.22, 0.04 + speedAbs * 0.015 + (waterZone === 'deep' ? 0.05 : 0))
        : 0;
      this.splashGain.gain.setTargetAtTime(targetSplash, now, 0.08);
    }

    // Relaxing rolling ambient Ocean Waves near Sea Beach Coast (respects Mute via this.bus)
    if (this.waveGain && this.waveLp) {
      if (beachWaveFactor > 0.04) {
        const swell = (Math.sin(now * 0.85) + 1) * 0.5; // Slow ~7.4s ocean wave swell!
        const wVol = beachWaveFactor * (0.045 + swell * 0.095);
        this.waveLp.frequency.setTargetAtTime(220 + swell * 520, now, 0.25);
        this.waveGain.gain.setTargetAtTime(wVol, now, 0.22);
      } else {
        this.waveGain.gain.setTargetAtTime(0, now, 0.25);
      }
    }

    // Realistic surface-aware footsteps while walking/running on foot!
    if (onFoot && playerGrounded && playerSpeed > 0.35) {
      const interval = playerRunning ? 0.28 : 0.44;
      this.stepAccum += dt;
      if (this.stepAccum >= interval) {
        this.stepAccum = 0;
        this.playFootstep(surface, playerRunning);
      }
    } else {
      this.stepAccum = 0.22; // Trigger quickly on next first stride
    }
  }

  playBumpThud(strength = 0.5) {
    if (!this.initialized || !this.ctx || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    if (now - this.lastThudTime < 0.16) return;
    this.lastThudTime = now;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    const amp = Math.min(0.28, 0.08 + strength * 0.18);
    osc.frequency.setValueAtTime(95 + strength * 30, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.11);
    gain.gain.setValueAtTime(amp, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    osc.connect(gain);
    gain.connect(this.bus);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  playCrashSound(strength = 0.7) {
    if (!this.initialized || !this.ctx || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const s = Math.max(0.25, Math.min(1, strength));

    const bass = this.ctx.createOscillator();
    const bGain = this.ctx.createGain();
    bass.type = 'sawtooth';
    bass.frequency.setValueAtTime(140 + s * 60, now);
    bass.frequency.exponentialRampToValueAtTime(28, now + 0.22);
    bGain.gain.setValueAtTime(0.32 * s, now);
    bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    bass.connect(bGain);
    bGain.connect(this.bus);
    bass.start(now);
    bass.stop(now + 0.25);

    const len = Math.floor(this.ctx.sampleRate * 0.18);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.35));
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 950 + s * 1100;
    filter.Q.value = 1.6;
    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.34 * s, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    src.connect(filter);
    filter.connect(nGain);
    nGain.connect(this.bus);
    src.start(now);
  }

  playRepairSound() {
    if (!this.initialized || !this.ctx || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    for (let i = 0; i < 3; i++) {
      const t = now + i * 0.08;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'square';
      o.frequency.setValueAtTime(280 + i * 70, t);
      g.gain.setValueAtTime(0.08, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.055);
      o.connect(g);
      g.connect(this.bus);
      o.start(t);
      o.stop(t + 0.06);
    }
    [523.25, 659.25, 783.99].forEach((freq, i) => {
      const t = now + 0.24 + i * 0.07;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.14, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
      o.connect(g);
      g.connect(this.bus);
      o.start(t);
      o.stop(t + 0.26);
    });
  }

  playStuntChime() {
    if (!this.initialized || !this.ctx || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    [587.33, 739.99, 880.0, 1174.66].forEach((freq, i) => {
      const t = now + i * 0.06;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.14, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
      o.connect(g);
      g.connect(this.bus);
      o.start(t);
      o.stop(t + 0.36);
    });
  }

  playEscapeChime() {
    if (!this.initialized || !this.ctx || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      const t = now + i * 0.08;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.16, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
      o.connect(g);
      g.connect(this.bus);
      o.start(t);
      o.stop(t + 0.44);
    });
  }

  playBustedSting() {
    if (!this.initialized || !this.ctx || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    [130.8, 98.0, 65.4].forEach((freq, i) => {
      const t = now + i * 0.14;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(freq, t);
      o.frequency.exponentialRampToValueAtTime(freq * 0.82, t + 0.55);
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 340;
      g.gain.setValueAtTime(0.24, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.6);
      o.connect(lp);
      lp.connect(g);
      g.connect(this.bus);
      o.start(t);
      o.stop(t + 0.62);
    });
  }

  playTrafficHorn(type = 'car', dist = 16) {
    if (!this.initialized || !this.ctx || this.muted || this.ctx.state !== 'running') return;
    if (dist > 70) return;
    const now = this.ctx.currentTime;
    const vol = Math.min(0.24, Math.max(0.03, (1 - dist / 70) * 0.22));
    const freqs = (type === 'truck' || type === 'bus')
      ? [233, 294]
      : type === 'auto'
        ? [587, 740]
        : [392, 494];
    const dur = (type === 'truck' || type === 'bus') ? 0.38 : 0.22;
    freqs.forEach((f) => {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(f, now);
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'bandpass';
      lp.frequency.value = f * 2.1;
      lp.Q.value = 1.2;
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(vol * 0.65, now + 0.02);
      g.gain.setValueAtTime(vol * 0.65, now + dur * 0.72);
      g.gain.exponentialRampToValueAtTime(0.001, now + dur);
      o.connect(lp);
      lp.connect(g);
      g.connect(this.bus);
      o.start(now);
      o.stop(now + dur + 0.02);
    });
  }

  playMissionStart() {
    if (!this.initialized || !this.ctx || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    [392, 493.88, 587.33].forEach((freq, i) => {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      const t = now + i * 0.09;
      o.type = 'triangle';
      o.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.18, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
      o.connect(g);
      g.connect(this.bus);
      o.start(t);
      o.stop(t + 0.36);
    });
  }

  playCheckpointChime(index = 0) {
    if (!this.initialized || !this.ctx || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const semitones = Math.min(12, index);
    const freq = 523.25 * Math.pow(2, semitones / 12);
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(freq, now);
    o.frequency.exponentialRampToValueAtTime(freq * 1.25, now + 0.08);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.22, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
    o.connect(g);
    g.connect(this.bus);
    o.start(now);
    o.stop(now + 0.34);
  }

  playMissionPassed() {
    if (!this.initialized || !this.ctx || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const notes = [
      { f: 523.25, t: 0.0, d: 0.22 },
      { f: 659.25, t: 0.11, d: 0.24 },
      { f: 783.99, t: 0.22, d: 0.28 },
      { f: 1046.5, t: 0.36, d: 0.72 },
      { f: 783.99, t: 0.36, d: 0.72 },
      { f: 659.25, t: 0.36, d: 0.72 },
    ];
    notes.forEach(({ f, t, d }) => {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'triangle';
      const st = now + t;
      o.frequency.setValueAtTime(f, st);
      g.gain.setValueAtTime(0.001, st);
      g.gain.linearRampToValueAtTime(0.16, st + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, st + d);
      o.connect(g);
      g.connect(this.bus);
      o.start(st);
      o.stop(st + d + 0.04);
    });
  }

  playMissionFailed() {
    if (!this.initialized || !this.ctx || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    [293.66, 261.63, 220].forEach((freq, i) => {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      const t = now + i * 0.16;
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(freq, t);
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 650;
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.14, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
      o.connect(lp);
      lp.connect(g);
      g.connect(this.bus);
      o.start(t);
      o.stop(t + 0.4);
    });
  }

  playBirdChirp(peace = 1) {
    if (!this.initialized || !this.ctx || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const vol = Math.min(0.12, 0.075 * peace);
    const base = 2400 + Math.random() * 1100;
    const chirps = Math.random() > 0.4 ? 2 : 3;
    for (let i = 0; i < chirps; i++) {
      const t = now + i * (0.11 + Math.random() * 0.05);
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(base, t);
      o.frequency.exponentialRampToValueAtTime(base * (1.22 + Math.random() * 0.15), t + 0.045);
      o.frequency.exponentialRampToValueAtTime(base * 0.94, t + 0.095);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(vol, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
      o.connect(g);
      g.connect(this.bus);
      o.start(t);
      o.stop(t + 0.11);
    }
  }

  playRestChime() {
    if (!this.initialized || !this.ctx || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    [392, 493.88, 587.33, 783.99].forEach((f, i) => {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      const t = now + i * 0.12;
      o.type = 'sine';
      o.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.11, t + 0.04);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.85);
      o.connect(g);
      g.connect(this.bus);
      o.start(t);
      o.stop(t + 0.9);
    });
  }

  playArrivalChime() {
    if (!this.initialized || !this.ctx || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    [587.33, 880, 1174.66].forEach((f, i) => {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      const t = now + i * 0.085;
      o.type = 'sine';
      o.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.14, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
      o.connect(g);
      g.connect(this.bus);
      o.start(t);
      o.stop(t + 0.48);
    });
  }

  // Deep Indian Railways WAP locomotive dual-tone horn (fades naturally with distance!)
  playTrainHorn(dist = 40) {
    if (!this.initialized || !this.ctx || this.muted || this.ctx.state !== 'running') return;
    if (dist > 260) return;
    const now = this.ctx.currentTime;
    const vol = Math.min(0.28, Math.max(0.025, (1 - dist / 260) * 0.28));
    [146.83, 185.0, 293.66].forEach((f, idx) => {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      const lp = this.ctx.createBiquadFilter();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(f, now);
      lp.type = 'lowpass';
      lp.frequency.value = idx === 2 ? 980 : 620;
      const gainMul = idx === 2 ? 0.28 : 0.55;
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(vol * gainMul, now + 0.08);
      g.gain.setValueAtTime(vol * gainMul, now + 0.95);
      g.gain.exponentialRampToValueAtTime(0.001, now + 1.45);
      o.connect(lp);
      lp.connect(g);
      g.connect(this.bus);
      o.start(now);
      o.stop(now + 1.5);
    });
  }

  // Classic railway level crossing (phatak) metallic warning ding-ding chime
  playCrossingChime(dist = 35) {
    if (!this.initialized || !this.ctx || this.muted || this.ctx.state !== 'running') return;
    if (dist > 110) return;
    const now = this.ctx.currentTime;
    const vol = Math.min(0.14, Math.max(0.015, (1 - dist / 110) * 0.14));
    [0, 0.22].forEach((offset) => {
      const t = now + offset;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(1480, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(vol, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      o.connect(g);
      g.connect(this.bus);
      o.start(t);
      o.stop(t + 0.2);
    });
  }

  // Soft modern elevated Metro station chime
  playMetroChime(dist = 35) {
    if (!this.initialized || !this.ctx || this.muted || this.ctx.state !== 'running') return;
    if (dist > 130) return;
    const now = this.ctx.currentTime;
    const vol = Math.min(0.13, Math.max(0.015, (1 - dist / 130) * 0.13));
    [659.25, 987.77].forEach((f, i) => {
      const t = now + i * 0.14;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(vol, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.36);
      o.connect(g);
      g.connect(this.bus);
      o.start(t);
      o.stop(t + 0.38);
    });
  }

  // Gentle Metro electric hum pulse when gliding overhead near player
  playMetroHum(dist = 30, speedRatio = 0.7) {
    if (!this.initialized || !this.ctx || this.muted || this.ctx.state !== 'running') return;
    if (dist > 85 || speedRatio < 0.12) return;
    const now = this.ctx.currentTime;
    const vol = Math.min(0.065, Math.max(0.008, (1 - dist / 85) * 0.06 * speedRatio));
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(118 + speedRatio * 145, now);
    o.frequency.linearRampToValueAtTime(124 + speedRatio * 155, now + 0.45);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.08);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
    o.connect(g);
    g.connect(this.bus);
    o.start(now);
    o.stop(now + 0.58);
  }

  // Subtle 25 kV AC electric loco traction inverter hum when player is within ~90m
  playElectricTrainHum(dist = 40, speedRatio = 0.7) {
    if (!this.initialized || !this.ctx || this.muted || this.ctx.state !== 'running') return;
    if (dist > 95 || speedRatio < 0.08) return;
    const now = this.ctx.currentTime;
    const prox = Math.pow(Math.max(0, 1 - dist / 95), 1.25);
    const vol = Math.min(0.09, Math.max(0.006, prox * 0.08 * Math.max(0.3, speedRatio)));
    const fBase = 78 + speedRatio * 140;
    [fBase, fBase * 2.01].forEach((f, idx) => {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      const lp = this.ctx.createBiquadFilter();
      o.type = idx === 0 ? 'triangle' : 'sine';
      o.frequency.setValueAtTime(f, now);
      o.frequency.linearRampToValueAtTime(f * 1.03, now + 0.42);
      lp.type = 'lowpass';
      lp.frequency.value = 520;
      const gScale = idx === 0 ? 0.75 : 0.25;
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(vol * gScale, now + 0.07);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
      o.connect(lp);
      lp.connect(g);
      g.connect(this.bus);
      o.start(now);
      o.stop(now + 0.5);
    });
  }

  // Rhythmic Indian Railways "dhadak-dhadak" rail-joint click-clack sound within ~90m
  playRailClickClack(dist = 35, speedRatio = 0.8) {
    if (!this.initialized || !this.ctx || this.muted || this.ctx.state !== 'running' || !this.noiseBuf) return;
    if (dist > 92 || speedRatio < 0.14) return;
    const now = this.ctx.currentTime;
    const prox = Math.pow(Math.max(0, 1 - dist / 92), 1.2);
    const vol = Math.min(0.11, Math.max(0.01, prox * 0.1 * speedRatio));
    [0, 0.11].forEach((offset, i) => {
      const t = now + offset;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = i === 0 ? 640 : 790;
      bp.Q.value = 2.4;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(vol * (i === 0 ? 1.0 : 0.82), t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.045);
      src.connect(bp);
      bp.connect(g);
      g.connect(this.bus);
      src.start(t, Math.random() * 0.8, 0.055);
    });
  }

  // Tiny electric pantograph arc zap crackle when close
  playPantographSpark(dist = 40) {
    if (!this.initialized || !this.ctx || this.muted || this.ctx.state !== 'running' || !this.noiseBuf) return;
    if (dist > 110) return;
    const now = this.ctx.currentTime;
    const vol = Math.min(0.075, Math.max(0.008, (1 - dist / 110) * 0.07));
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 2400;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    src.connect(hp);
    hp.connect(g);
    g.connect(this.bus);
    src.start(now, Math.random() * 0.8, 0.08);
  }

  // Soft distance-attenuated elephant trumpet near Zarnu Pul / lower valley
  playElephantTrumpet(dist = 40) {
    if (!this.initialized || !this.ctx || this.muted || this.ctx.state !== 'running' || dist > 90) return;
    const now = this.ctx.currentTime;
    const vol = Math.min(0.11, (1 - dist / 90) * 0.11);
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(280, now);
    o.frequency.exponentialRampToValueAtTime(520, now + 0.18);
    o.frequency.exponentialRampToValueAtTime(240, now + 0.65);
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = 680; bp.Q.value = 1.6;
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.06);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.7);
    o.connect(bp); bp.connect(g); g.connect(this.bus);
    o.start(now); o.stop(now + 0.74);
  }

  // Subtle low big-cat rumble only when player ventures near tiger/leopard zone
  playBigCatRumble(dist = 35) {
    if (!this.initialized || !this.ctx || this.muted || this.ctx.state !== 'running' || dist > 70) return;
    const now = this.ctx.currentTime;
    const vol = Math.min(0.12, (1 - dist / 70) * 0.12);
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(88, now);
    o.frequency.linearRampToValueAtTime(62, now + 0.55);
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 190;
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.09);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.62);
    o.connect(lp); lp.connect(g); g.connect(this.bus);
    o.start(now); o.stop(now + 0.65);
  }

  // Continuous lightweight Jungle Hill Sanctuary audio bed (waterfall rush + leaf wind + occasional wildlife calls)
  updateJungleAudio({ dt = 0.016, active = false, waterfallDist = 999, elephantDist = 999, tigerDist = 999 }) {
    if (!this.initialized || !this.ctx || this.ctx.state !== 'running' || !this.noiseBuf) return;
    const now = this.ctx.currentTime;
    if (!this._jungleFallGain) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      src.loop = true;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.value = 780;
      const hp = this.ctx.createBiquadFilter();
      hp.type = 'highpass'; hp.frequency.value = 180;
      this._jungleFallGain = this.ctx.createGain();
      this._jungleFallGain.gain.value = 0;
      src.connect(hp); hp.connect(lp); lp.connect(this._jungleFallGain);
      this._jungleFallGain.connect(this.bus);
      src.start();
    }
    if (!active || this.muted) {
      this._jungleFallGain.gain.setTargetAtTime(0, now, 0.15);
      return;
    }
    // Gentle rushing waterfall noise near Zarnu Pul + soft mountain wind everywhere
    const wfGain = waterfallDist < 85 ? (1 - waterfallDist / 85) * 0.18 : 0;
    const windGain = 0.022;
    this._jungleFallGain.gain.setTargetAtTime(Math.max(windGain, wfGain), now, 0.2);

    this._jgBirdT = (this._jgBirdT ?? 2.2) - dt;
    if (this._jgBirdT <= 0) {
      this._jgBirdT = 2.4 + Math.random() * 3.8;
      this.playBirdChirp?.(0.7);
    }
    this._jgEleT = (this._jgEleT ?? 6) - dt;
    if (elephantDist < 68 && this._jgEleT <= 0) {
      this._jgEleT = 10 + Math.random() * 8;
      this.playElephantTrumpet(elephantDist);
    }
    this._jgTigT = (this._jgTigT ?? 5) - dt;
    if (tigerDist < 52 && this._jgTigT <= 0) {
      this._jgTigT = 9 + Math.random() * 7;
      this.playBigCatRumble(tigerDist);
    }
  }
}

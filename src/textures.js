import { getInitialAnisotropy } from './perfConfig.js';
// Procedural CanvasTexture generators for Indian highway aesthetics (zero external image downloads!)
import * as THREE from 'three';

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return { canvas: c, ctx: c.getContext('2d') };
}

function finalizeTexture(canvas, repeatX = 1, repeatY = 1, isColor = true) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = getInitialAnisotropy();
  if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createAsphaltTexture() {
  const { canvas, ctx } = makeCanvas(512, 512);
  // Deep weathered dark-grey Indian highway asphalt base
  ctx.fillStyle = '#25282e';
  ctx.fillRect(0, 0, 512, 512);

  // Fine high-density aggregate stone grain & subtle mineral sparkle
  for (let i = 0; i < 28000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const r = Math.random();
    const v = r > 0.94 ? 86 + Math.floor(Math.random() * 34) : 24 + Math.floor(Math.random() * 38);
    ctx.fillStyle = `rgba(${v},${v + 1},${v + 3},${r > 0.94 ? 0.42 : 0.38})`;
    ctx.fillRect(x, y, Math.random() > 0.72 ? 2 : 1, Math.random() > 0.72 ? 2 : 1);
  }

  // Subtle dusty edge wear along road shoulders (U = 0 and U = 1)
  const leftDust = ctx.createLinearGradient(0, 0, 78, 0);
  leftDust.addColorStop(0, 'rgba(148, 108, 72, 0.62)');
  leftDust.addColorStop(0.45, 'rgba(118, 92, 68, 0.25)');
  leftDust.addColorStop(1, 'rgba(138, 102, 72, 0)');
  ctx.fillStyle = leftDust;
  ctx.fillRect(0, 0, 78, 512);

  const rightDust = ctx.createLinearGradient(512, 0, 434, 0);
  rightDust.addColorStop(0, 'rgba(148, 108, 72, 0.62)');
  rightDust.addColorStop(0.45, 'rgba(118, 92, 68, 0.25)');
  rightDust.addColorStop(1, 'rgba(138, 102, 72, 0)');
  ctx.fillStyle = rightDust;
  ctx.fillRect(434, 0, 78, 512);

  // Realistic soft-edged dark worn tire tracks in both travel lanes
  [104, 174, 338, 408].forEach((tx) => {
    const tg = ctx.createLinearGradient(tx - 24, 0, tx + 24, 0);
    tg.addColorStop(0, 'rgba(14,16,20,0)');
    tg.addColorStop(0.5, 'rgba(14,16,20,0.42)');
    tg.addColorStop(1, 'rgba(14,16,20,0)');
    ctx.fillStyle = tg;
    ctx.fillRect(tx - 24, 0, 48, 512);
  });

  // Solid weathered white edge lines
  ctx.fillStyle = 'rgba(238, 236, 224, 0.88)';
  ctx.fillRect(22, 0, 9, 512);
  ctx.fillRect(481, 0, 9, 512);

  // Double yellow median line (classic NH-53)
  ctx.fillStyle = 'rgba(238, 190, 44, 0.92)';
  ctx.fillRect(247, 0, 6, 512);
  ctx.fillRect(259, 0, 6, 512);

  // Dashed lane dividers
  ctx.fillStyle = 'rgba(236, 234, 222, 0.86)';
  for (let y = 16; y < 512; y += 128) {
    ctx.fillRect(134, y, 6, 70);
    ctx.fillRect(372, y, 6, 70);
  }

  // Tar-sealed weathered micro-cracks & slight oil patch wear
  ctx.strokeStyle = 'rgba(12, 13, 16, 0.48)';
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 8; i++) {
    let cx = 56 + Math.random() * 400;
    let cy = Math.random() * 512;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    for (let s = 0; s < 5; s++) {
      cx += (Math.random() - 0.5) * 26;
      cy += Math.random() * 28;
      ctx.lineTo(cx, cy);
    }
    ctx.stroke();
  }

  return finalizeTexture(canvas, 1, 1, true);
}

export function createAsphaltRoughnessMap() {
  const { canvas, ctx } = makeCanvas(256, 256);
  ctx.fillStyle = '#dcdcdc'; // High dry roughness
  ctx.fillRect(0, 0, 256, 256);
  // Subtle polished darker roughness along worn tire paths
  [52, 87, 169, 204].forEach((tx) => {
    const tg = ctx.createLinearGradient(tx - 14, 0, tx + 14, 0);
    tg.addColorStop(0, 'rgba(130,130,130,0)');
    tg.addColorStop(0.5, 'rgba(110,110,110,0.45)');
    tg.addColorStop(1, 'rgba(130,130,130,0)');
    ctx.fillStyle = tg;
    ctx.fillRect(tx - 14, 0, 28, 256);
  });
  for (let i = 0; i < 5000; i++) {
    const v = 165 + Math.floor(Math.random() * 80);
    ctx.fillStyle = `rgba(${v},${v},${v},0.28)`;
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  return finalizeTexture(canvas, 1, 1, false);
}

export function createCurbTexture() {
  const { canvas, ctx } = makeCanvas(64, 256);
  // Black & white painted Indian highway curbs with light dust
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#ebe7dd' : '#202226';
    ctx.fillRect(0, i * 64, 64, 64);
  }
  for (let i = 0; i < 650; i++) {
    ctx.fillStyle = `rgba(148,108,72,${Math.random() * 0.22})`;
    ctx.fillRect(Math.random() * 64, Math.random() * 256, 3, 2);
  }
  return finalizeTexture(canvas, 1, 1, true);
}

export function createSpeedBreakerTexture() {
  const { canvas, ctx } = makeCanvas(512, 128);
  ctx.fillStyle = '#25272b';
  ctx.fillRect(0, 0, 512, 128);
  // Classic yellow-black diagonal stripes
  ctx.fillStyle = '#eab308';
  for (let x = -128; x < 640; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 32, 0);
    ctx.lineTo(x + 64, 128);
    ctx.lineTo(x + 32, 128);
    ctx.closePath();
    ctx.fill();
  }
  // White chevron warning ticks on edges
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.fillRect(0, 4, 512, 6);
  ctx.fillRect(0, 118, 512, 6);
  // Subtle wear
  for (let i = 0; i < 1800; i++) {
    ctx.fillStyle = `rgba(38,40,45,${Math.random() * 0.35})`;
    ctx.fillRect(Math.random() * 512, Math.random() * 128, 3, 2);
  }
  return finalizeTexture(canvas, 1, 1, true);
}

export function createTerrainTexture() {
  const { canvas, ctx } = makeCanvas(512, 512);
  // Multi-layered Indian countryside soil, dry straw & grass patch blend
  ctx.fillStyle = '#627345';
  ctx.fillRect(0, 0, 512, 512);

  // Broad organic soil/dry-grass patches (eliminates flat uniform green!)
  for (let i = 0; i < 180; i++) {
    const px = Math.random() * 512;
    const py = Math.random() * 512;
    const rad = 18 + Math.random() * 52;
    const g = ctx.createRadialGradient(px, py, 2, px, py, rad);
    const kind = Math.random();
    if (kind < 0.36) {
      g.addColorStop(0, 'rgba(138, 102, 68, 0.34)'); // Warm dry Indian soil patch
      g.addColorStop(1, 'rgba(138, 102, 68, 0)');
    } else if (kind < 0.68) {
      g.addColorStop(0, 'rgba(128, 134, 68, 0.30)'); // Sun-dried golden grass
      g.addColorStop(1, 'rgba(128, 134, 68, 0)');
    } else {
      g.addColorStop(0, 'rgba(66, 94, 46, 0.34)');   // Deeper lush grass clump
      g.addColorStop(1, 'rgba(66, 94, 46, 0)');
    }
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(px, py, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  // Fine blade strokes, soil pebbles & dry dust grain
  for (let i = 0; i < 24000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const r = Math.random();
    if (r < 0.35) ctx.fillStyle = 'rgba(116, 132, 64, 0.34)';
    else if (r < 0.65) ctx.fillStyle = 'rgba(68, 86, 44, 0.34)';
    else if (r < 0.88) ctx.fillStyle = 'rgba(162, 122, 82, 0.30)'; // soil flecks
    else ctx.fillStyle = 'rgba(196, 168, 118, 0.28)';              // tiny pebbles/dry straw
    const w = 1 + Math.random() * 3.5;
    const h = 1 + Math.random() * 4.5;
    ctx.fillRect(x, y, w, h);
  }
  return finalizeTexture(canvas, 34, 34, true);
}

// Crisp alpha-cutout botanical leaf cluster for realistic wide-spreading Indian neem/banyan canopies!
export function createFoliageClusterTexture() {
  const { canvas, ctx } = makeCanvas(128, 128);
  ctx.clearRect(0, 0, 128, 128);
  // Subtle branching twig stems radiating sideways
  ctx.strokeStyle = '#3d2d22';
  ctx.lineWidth = 2;
  for (let t = 0; t < 7; t++) {
    const a = (t / 7) * Math.PI * 2 + 0.15;
    ctx.beginPath();
    ctx.moveTo(64, 68);
    ctx.lineTo(64 + Math.cos(a) * 44, 68 + Math.sin(a) * 28);
    ctx.stroke();
  }
  // 130 smaller clustered leaves in natural sunlit & shaded olive/neem greens
  const greens = ['#1c3818', '#254c20', '#316027', '#3f732e', '#518736', '#67993f', '#78a54c'];
  for (let i = 0; i < 130; i++) {
    const ang = Math.random() * Math.PI * 2;
    const rad = Math.pow(Math.random(), 0.65);
    const lx = 64 + Math.cos(ang) * rad * 54;
    const ly = 66 + Math.sin(ang) * rad * 38;
    const rw = 4.5 + Math.random() * 5.2;
    const rh = 3.2 + Math.random() * 3.8;
    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(ang + (Math.random() - 0.5) * 1.2);
    // Darker underside, brighter sunlit top rim!
    const topBias = Math.max(0, (68 - ly) / 42);
    const idx = Math.min(greens.length - 1, Math.floor((rad * 0.45 + topBias * 0.6 + Math.random() * 0.45) * (greens.length - 1)));
    ctx.fillStyle = greens[idx];
    ctx.beginPath();
    ctx.ellipse(0, 0, rw, rh, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// Crisp alpha-cutout feathered pinnate Coconut Palm Frond!
export function createPalmFrondTexture() {
  const { canvas, ctx } = makeCanvas(128, 256);
  ctx.clearRect(0, 0, 128, 256);

  // Tapered central rib stem
  ctx.strokeStyle = '#6c7c32';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(64, 250);
  ctx.lineTo(64, 14);
  ctx.stroke();

  // Feathered leaflet pairs along both sides
  for (let y = 24; y < 242; y += 9) {
    const t = (y - 24) / 218; // 0 (tip) -> 1 (base)
    const span = Math.sin(Math.pow(t, 0.72) * Math.PI) * 56;
    if (span < 6) continue;
    [-1, 1].forEach((side) => {
      ctx.fillStyle = y % 18 === 0 ? '#44792f' : '#2e5d24';
      ctx.beginPath();
      ctx.moveTo(64, y);
      ctx.quadraticCurveTo(64 + side * span * 0.6, y - 8, 64 + side * span, y + 6);
      ctx.quadraticCurveTo(64 + side * span * 0.55, y + 4, 64, y + 5);
      ctx.closePath();
      ctx.fill();
    });
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// Alpha-cutout roadside Indian grass tuft (crossed blade clusters)
export function createGrassTuftTexture() {
  const { canvas, ctx } = makeCanvas(64, 64);
  ctx.clearRect(0, 0, 64, 64);
  for (let i = 0; i < 15; i++) {
    const bx = 14 + Math.random() * 36;
    const h = 24 + Math.random() * 36;
    const lean = (Math.random() - 0.5) * 26;
    const grad = ctx.createLinearGradient(bx, 64, bx + lean, 64 - h);
    grad.addColorStop(0, '#3a4a24');
    grad.addColorStop(0.55, Math.random() > 0.35 ? '#667f36' : '#8d8342');
    grad.addColorStop(1, Math.random() > 0.4 ? '#9ab056' : '#bda25a');
    ctx.strokeStyle = grad;
    ctx.lineWidth = 2.6 + Math.random() * 1.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(bx, 64);
    ctx.quadraticCurveTo(bx + lean * 0.4, 64 - h * 0.6, bx + lean, 64 - h);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createDirtTexture() {
  const { canvas, ctx } = makeCanvas(256, 256);
  // Indian red laterite off-road trail
  ctx.fillStyle = '#9c5f3d';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 6500; i++) {
    const r = Math.random();
    ctx.fillStyle = r < 0.4
      ? 'rgba(128, 72, 44, 0.38)'
      : r < 0.75
        ? 'rgba(180, 122, 78, 0.28)'
        : 'rgba(92, 58, 38, 0.35)';
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2 + Math.random() * 4, 2 + Math.random() * 3);
  }
  // Subtle wheel ruts
  ctx.fillStyle = 'rgba(72, 42, 26, 0.26)';
  ctx.fillRect(58, 0, 24, 256);
  ctx.fillRect(174, 0, 24, 256);
  return finalizeTexture(canvas, 1, 1, true);
}

export function createTireTreadTexture() {
  const { canvas, ctx } = makeCanvas(128, 256);
  ctx.fillStyle = '#181a1e';
  ctx.fillRect(0, 0, 128, 256);
  ctx.fillStyle = '#2d3138';
  for (let y = 0; y < 256; y += 22) {
    // Chunky all-terrain chevron tread blocks
    ctx.fillRect(8, y, 30, 14);
    ctx.fillRect(90, y + 6, 30, 14);
    ctx.fillRect(46, y + 4, 36, 12);
  }
  return finalizeTexture(canvas, 1, 2, true);
}

export function createHighwaySignTexture(lines, shieldText = 'NH 48') {
  const { canvas, ctx } = makeCanvas(512, 256);
  // Classic Indian National Highway emerald green board
  ctx.fillStyle = '#0d6b3d';
  ctx.fillRect(0, 0, 512, 256);

  // Reflective white inner border
  ctx.strokeStyle = '#f4f6f4';
  ctx.lineWidth = 10;
  ctx.strokeRect(12, 12, 488, 232);

  // NH Shield box (top-right header)
  ctx.fillStyle = '#facc15';
  ctx.fillRect(382, 22, 102, 42);
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 3;
  ctx.strokeRect(382, 22, 102, 42);
  ctx.fillStyle = '#111827';
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(shieldText, 433, 44);

  // Destination text lines (clear below shield)
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'left';
  lines.forEach((item, idx) => {
    const y = 104 + idx * 54;
    ctx.font = 'bold 34px system-ui, sans-serif';
    ctx.fillText(item.name, 34, y);
    if (item.dist) {
      ctx.textAlign = 'right';
      ctx.font = '600 30px system-ui, sans-serif';
      ctx.fillStyle = '#f0fdf4';
      ctx.fillText(item.dist, 476, y);
      ctx.textAlign = 'left';
      ctx.fillStyle = '#ffffff';
    }
    if (idx < lines.length - 1) {
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.fillRect(34, y + 24, 442, 2);
      ctx.fillStyle = '#ffffff';
    }
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = getInitialAnisotropy();
  return tex;
}

export function createDhabaSignTexture(title, subtitle) {
  const { canvas, ctx } = makeCanvas(512, 160);
  // Warm saffron/maroon classic roadside dhaba board
  ctx.fillStyle = '#7c1d1d';
  ctx.fillRect(0, 0, 512, 160);
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, 496, 144);
  ctx.strokeStyle = '#fb923c';
  ctx.lineWidth = 3;
  ctx.strokeRect(20, 20, 472, 120);

  ctx.fillStyle = '#fde047';
  ctx.font = 'bold 46px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 256, 66);

  ctx.fillStyle = '#fef3c7';
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillText(subtitle, 256, 114);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createTollBannerTexture() {
  const { canvas, ctx } = makeCanvas(1024, 160);
  ctx.fillStyle = '#0f3d7a';
  ctx.fillRect(0, 0, 1024, 160);
  // Saffron accent stripe
  ctx.fillStyle = '#f97316';
  ctx.fillRect(0, 0, 1024, 18);
  ctx.fillStyle = '#16a34a';
  ctx.fillRect(0, 142, 1024, 18);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 50px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('FASTag  •  VYARA NH-53 TOLL PLAZA', 512, 68);

  ctx.fillStyle = '#fde047';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillText('LANE 1: ALL VEHICLES     |     LANE 2: FASTag     |     LANE 3: FASTag', 512, 116);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = getInitialAnisotropy();
  return tex;
}

export function createMilestoneTexture(city, km) {
  const { canvas, ctx } = makeCanvas(128, 192);
  ctx.fillStyle = '#f5f2eb';
  ctx.fillRect(0, 0, 128, 192);
  // Classic NH yellow top cap
  ctx.fillStyle = '#eab308';
  ctx.fillRect(0, 0, 128, 62);
  ctx.fillStyle = '#111827';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('NH-48', 64, 40);

  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText(city, 64, 108);
  ctx.font = 'bold 34px system-ui, sans-serif';
  ctx.fillText(km, 64, 152);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createLicensePlateTexture(plateText = 'GJ 01 TC 4800', isCommercial = false) {
  const { canvas, ctx } = makeCanvas(256, 64);
  ctx.fillStyle = isCommercial ? '#facc15' : '#f4f4f6';
  ctx.fillRect(0, 0, 256, 64);
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 252, 60);

  // Authentic IND blue strip
  ctx.fillStyle = '#1d4ed8';
  ctx.fillRect(4, 4, 30, 56);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('IND', 19, 44);
  ctx.beginPath();
  ctx.arc(19, 20, 6, 0, Math.PI * 2);
  ctx.fillStyle = '#bae6fd';
  ctx.fill();

  // Registration text
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 28px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(plateText, 144, 34);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createTruckRearTexture(bgHex = '#9a1c1c') {
  const { canvas, ctx } = makeCanvas(512, 512);
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 512, 512);

  // Ornamental yellow/saffron/green truck-art frame
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 18;
  ctx.strokeRect(18, 18, 476, 476);
  ctx.strokeStyle = '#22c55e';
  ctx.lineWidth = 6;
  ctx.strokeRect(36, 36, 440, 440);

  // Painted floral corner dots (classic Indian highway folk art)
  const corners = [[62, 62], [450, 62], [62, 450], [450, 450]];
  corners.forEach(([cx, cy]) => {
    ctx.fillStyle = '#f97316';
    ctx.beginPath();
    ctx.arc(cx, cy, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(cx, cy, 9, 0, Math.PI * 2);
    ctx.fill();
  });

  // Top arch banner: HORN  OK  PLEASE
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(58, 72, 396, 118);
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 5;
  ctx.strokeRect(58, 72, 396, 118);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fde047';
  ctx.font = 'bold 46px system-ui, sans-serif';
  ctx.fillText('HORN   PLEASE', 256, 118);
  ctx.fillStyle = '#22c55e';
  ctx.font = 'bold 42px system-ui, sans-serif';
  ctx.fillText('•  O K  •', 256, 162);

  // Center lotus/diamond medallion
  ctx.save();
  ctx.translate(256, 290);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(-52, -52, 104, 104);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 5;
  ctx.strokeRect(-42, -42, 84, 84);
  ctx.fillStyle = '#0e7490';
  ctx.fillRect(-26, -26, 52, 52);
  ctx.restore();

  // Horizontal painted plank grooves
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  for (let y = 210; y < 440; y += 38) {
    ctx.fillRect(42, y, 428, 3);
  }

  // Bottom slogan
  ctx.fillStyle = '#1e3a8a';
  ctx.fillRect(62, 384, 388, 62);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillText('USE DIPPER AT NIGHT', 256, 416);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createTruckSideTexture(baseHex = '#1e40af') {
  const { canvas, ctx } = makeCanvas(512, 256);
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 512, 256);

  // Painted plank grooves
  ctx.fillStyle = 'rgba(0,0,0,0.24)';
  for (let y = 24; y < 240; y += 28) {
    ctx.fillRect(0, y, 512, 4);
  }

  // Tricolor highway stripe across middle
  ctx.fillStyle = '#f97316';
  ctx.fillRect(0, 96, 512, 22);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 118, 512, 22);
  ctx.fillStyle = '#16a34a';
  ctx.fillRect(0, 140, 512, 22);

  // Vertical structural steel ribs
  ctx.fillStyle = 'rgba(15,23,42,0.35)';
  for (let x = 32; x < 512; x += 64) {
    ctx.fillRect(x, 0, 10, 256);
  }

  // Center folk crest
  ctx.fillStyle = '#facc15';
  ctx.fillRect(148, 102, 216, 52);
  ctx.strokeStyle = '#7c2d12';
  ctx.lineWidth = 4;
  ctx.strokeRect(148, 102, 216, 52);
  ctx.fillStyle = '#7c2d12';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('ALL INDIA PERMIT', 256, 129);

  // Yellow bottom painted border
  ctx.fillStyle = '#eab308';
  ctx.fillRect(0, 232, 512, 16);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createTruckCrownTexture() {
  const { canvas, ctx } = makeCanvas(512, 128);
  ctx.fillStyle = '#b91c1c';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = '#fde047';
  ctx.lineWidth = 10;
  ctx.strokeRect(6, 6, 500, 116);
  ctx.fillStyle = '#14532d';
  ctx.fillRect(20, 20, 472, 88);
  ctx.fillStyle = '#fef08a';
  ctx.font = 'bold 38px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('★  GOODS CARRIER  ★', 256, 64);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createBusLiveryTexture(brand = 'GSRTC EXPRESS', route = 'MUMBAI • SURAT', baseHex = '#c2410c', stripeHex = '#fef3c7') {
  const { canvas, ctx } = makeCanvas(1024, 320);
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 1024, 320);

  // Dynamic sweeping side stripe
  ctx.fillStyle = stripeHex;
  ctx.fillRect(0, 164, 1024, 46);
  ctx.fillStyle = '#facc15';
  ctx.fillRect(0, 210, 1024, 14);

  // Lower luggage compartment doors
  ctx.strokeStyle = 'rgba(0,0,0,0.42)';
  ctx.lineWidth = 4;
  for (let x = 220; x < 760; x += 130) {
    ctx.strokeRect(x, 232, 120, 72);
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(x + 52, 260, 16, 6);
  }

  // Individual tinted passenger window bays with vertical mullions & subtle curtains
  const winY = 44;
  const winH = 104;
  for (let i = 0; i < 7; i++) {
    const wx = 44 + i * 134;
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(wx - 4, winY - 4, 124, winH + 8);
    const wg = ctx.createLinearGradient(0, winY, 0, winY + winH);
    wg.addColorStop(0, '#334155');
    wg.addColorStop(0.5, '#1e293b');
    wg.addColorStop(1, '#0f172a');
    ctx.fillStyle = wg;
    ctx.fillRect(wx, winY, 116, winH);
    // Subtle warm curtain edge inside sleeper/express bus
    ctx.fillStyle = 'rgba(251, 191, 36, 0.25)';
    ctx.fillRect(wx, winY, 18, winH);
    ctx.fillRect(wx + 98, winY, 18, winH);
    // Glass diagonal sheen
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.beginPath();
    ctx.moveTo(wx + 12, winY + winH);
    ctx.lineTo(wx + 48, winY);
    ctx.lineTo(wx + 66, winY);
    ctx.lineTo(wx + 30, winY + winH);
    ctx.closePath();
    ctx.fill();
  }

  // Brand & route lettering along stripe
  ctx.fillStyle = '#1e293b';
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(brand, 48, 188);
  ctx.textAlign = 'right';
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillStyle = '#7c2d12';
  ctx.fillText(route, 976, 188);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = getInitialAnisotropy();
  return tex;
}

export function createBusFrontBoardTexture(route = 'MUMBAI → SURAT') {
  const { canvas, ctx } = makeCanvas(512, 96);
  ctx.fillStyle = '#09090b';
  ctx.fillRect(0, 0, 512, 96);
  ctx.strokeStyle = '#3f3f46';
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, 504, 88);
  ctx.fillStyle = '#fbbf24';
  ctx.font = 'bold 36px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(route, 256, 50);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createHazardStripeTexture() {
  const { canvas, ctx } = makeCanvas(256, 32);
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 256, 32);
  ctx.fillStyle = '#dc2626';
  for (let x = -32; x < 288; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 24, 0);
    ctx.lineTo(x + 40, 32);
    ctx.lineTo(x + 16, 32);
    ctx.closePath();
    ctx.fill();
  }
  return finalizeTexture(canvas, 2, 1, true);
}

export function createShopSignTexture(title, subtitle, bgHex = '#1e3a8a', accentHex = '#facc15', textHex = '#ffffff') {
  const { canvas, ctx } = makeCanvas(512, 128);
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 8;
  ctx.strokeRect(6, 6, 500, 116);
  ctx.fillStyle = accentHex;
  ctx.fillRect(6, 86, 500, 36);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = textHex;
  ctx.font = 'bold 40px system-ui, sans-serif';
  ctx.fillText(title, 256, 48);

  ctx.fillStyle = '#111827';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText(subtitle, 256, 104);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createBuildingFacadeTexture(wallHex = '#f1dec4', accentHex = '#b45309', floors = 3) {
  const { canvas, ctx } = makeCanvas(256, 256);
  ctx.fillStyle = wallHex;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle plaster grain
  for (let i = 0; i < 1200; i++) {
    ctx.fillStyle = `rgba(0,0,0,${Math.random() * 0.04})`;
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 3, 2);
  }

  const fh = 256 / floors;
  for (let f = 0; f < floors; f++) {
    const y0 = f * fh;
    // Floor ledge stripe
    ctx.fillStyle = accentHex;
    ctx.fillRect(0, y0 + fh - 10, 256, 10);

    // 3 windows per floor with metal safety grilles
    for (let w = 0; w < 3; w++) {
      const wx = 20 + w * 82;
      const wy = y0 + 18;
      const ww = 52;
      const wh = fh - 40;
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(wx, wy, ww, wh);
      ctx.fillStyle = f % 2 === 0 && w === 1 ? 'rgba(253, 224, 71, 0.25)' : 'rgba(148, 163, 184, 0.22)';
      ctx.fillRect(wx + 4, wy + 4, ww - 8, wh - 8);
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.7)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(wx + ww / 2, wy);
      ctx.lineTo(wx + ww / 2, wy + wh);
      ctx.moveTo(wx, wy + wh / 2);
      ctx.lineTo(wx + ww, wy + wh / 2);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createAwningStripeTexture(c1 = '#dc2626', c2 = '#fef9c3') {
  const { canvas, ctx } = makeCanvas(128, 128);
  for (let x = 0; x < 128; x += 32) {
    ctx.fillStyle = (x / 32) % 2 === 0 ? c1 : c2;
    ctx.fillRect(x, 0, 32, 128);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createRailwaySignTexture(stationEn = 'VYARA', stationGu = 'વ્યારા', code = 'VYA • 394650') {
  const { canvas, ctx } = makeCanvas(512, 200);
  // Iconic Indian Railways bright yellow concrete platform board
  ctx.fillStyle = '#facc15';
  ctx.fillRect(0, 0, 512, 200);
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, 496, 184);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#111827';
  ctx.font = 'bold 54px system-ui, sans-serif';
  ctx.fillText(stationGu, 256, 60);
  ctx.font = 'bold 46px system-ui, sans-serif';
  ctx.fillText(stationEn, 256, 118);
  ctx.font = 'bold 20px monospace';
  ctx.fillStyle = '#334155';
  ctx.fillText(`WESTERN RAILWAY  •  ${code}`, 256, 166);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createBusStandBoardTexture() {
  const { canvas, ctx } = makeCanvas(512, 140);
  ctx.fillStyle = '#991b1b';
  ctx.fillRect(0, 0, 512, 140);
  ctx.fillStyle = '#facc15';
  ctx.fillRect(0, 0, 512, 14);
  ctx.fillRect(0, 126, 512, 14);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fef9c3';
  ctx.font = 'bold 38px system-ui, sans-serif';
  ctx.fillText('GSRTC • VYARA BUS STAND', 256, 54);
  ctx.fillStyle = '#fde047';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText('SURAT  •  BARDOLI  •  SONGADH  •  UKAI', 256, 98);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createHairpinSignTexture(bendNum = 1, turnLeft = true) {
  const { canvas, ctx } = makeCanvas(256, 256);
  // Crisp reflective Indian IRC highway warning yellow
  ctx.fillStyle = '#facc15';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = '#18181b';
  ctx.lineWidth = 14;
  ctx.strokeRect(10, 10, 236, 236);

  // Bold hairpin U-turn arrow icon
  ctx.save();
  ctx.translate(128, 102);
  if (!turnLeft) ctx.scale(-1, 1);
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 18;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(32, 46);
  ctx.lineTo(32, -16);
  ctx.arc(0, -16, 32, 0, Math.PI, true);
  ctx.lineTo(-32, 24);
  ctx.stroke();
  // Arrowhead
  ctx.fillStyle = '#111827';
  ctx.beginPath();
  ctx.moveTo(-32, 42);
  ctx.lineTo(-56, 10);
  ctx.lineTo(-8, 10);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = '#111827';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 28px system-ui, sans-serif';
  ctx.fillText(`HAIRPIN BEND ${bendNum}`, 128, 186);
  ctx.fillStyle = '#b91c1c';
  ctx.font = '900 26px system-ui, sans-serif';
  ctx.fillText('SLOW DOWN', 128, 220);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createGhatViewpointSignTexture(title = 'SAPUTARA VALLEY VIEWPOINT', sub = 'ELEV. 1020m  •  USE LOW GEAR  •  PARKING') {
  const { canvas, ctx } = makeCanvas(512, 160);
  ctx.fillStyle = '#0f5132';
  ctx.fillRect(0, 0, 512, 160);
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, 496, 144);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 29px system-ui, sans-serif';
  ctx.fillText(title, 256, 62);
  ctx.fillStyle = '#fde047';
  ctx.font = 'bold 21px system-ui, sans-serif';
  ctx.fillText(sub, 256, 114);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}


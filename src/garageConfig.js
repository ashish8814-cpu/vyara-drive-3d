// Lightweight Customization Catalog for Vyara Custom Garage
// Pure data + starter-friendly ₹ prices so players can unlock several upgrades with ₹5,000.

export const GARAGE_CATEGORIES = [
  { id: 'paint', label: 'Paint', icon: '🎨' },
  { id: 'finish', label: 'Finish', icon: '✨' },
  { id: 'neon', label: 'Neon', icon: '💡' },
  { id: 'stance', label: 'Stance', icon: '🔧' },
  { id: 'rims', label: 'Rims', icon: '⚙️' },
  { id: 'tint', label: 'Tint', icon: '🪟' },
  { id: 'spoiler', label: 'Spoiler', icon: '🪽' },
];

export const GARAGE_ITEMS = {
  paint: [
    { id: 'stock', name: 'Stock Default', price: 0, color: null, swatch: 'linear-gradient(135deg,#dc1414,#3b5239,#1d4e89)' },
    { id: 'blue', name: 'Racing Blue', price: 400, color: 0x1d4ed8, swatch: '#1d4ed8' },
    { id: 'black', name: 'Matte Black', price: 500, color: 0x1a1d22, swatch: '#1a1d22', forceMatteHint: false },
    { id: 'white', name: 'Pearl White', price: 350, color: 0xf1f5f9, swatch: '#f1f5f9' },
    { id: 'yellow', name: 'Sunset Yellow', price: 400, color: 0xfacc15, swatch: '#facc15' },
    { id: 'green', name: 'Emerald Green', price: 450, color: 0x059669, swatch: '#059669' },
    { id: 'purple', name: 'Royal Purple', price: 500, color: 0x7e22ce, swatch: '#7e22ce' },
  ],
  finish: [
    { id: 'glossy', name: 'Glossy', price: 0, swatch: 'linear-gradient(135deg,#e2e8f0 0%,#64748b 45%,#0f172a 100%)', desc: 'Mirror clearcoat' },
    { id: 'matte', name: 'Matte', price: 250, swatch: 'linear-gradient(135deg,#64748b 0%,#475569 100%)', desc: 'Satin flat coat' },
  ],
  neon: [
    { id: 'off', name: 'Off', price: 0, color: null, swatch: '#1e293b' },
    { id: 'cyan', name: 'Electric Cyan', price: 500, color: 0x00f0ff, swatch: '#00f0ff' },
    { id: 'pink', name: 'Hot Pink', price: 500, color: 0xff2fa6, swatch: '#ff2fa6' },
    { id: 'lime', name: 'Lime Green', price: 500, color: 0x4dff3b, swatch: '#4dff3b' },
    { id: 'amber', name: 'Warm Amber', price: 500, color: 0xffa61a, swatch: '#ffa61a' },
    { id: 'rgb', name: 'RGB Pulse', price: 800, color: 'rgb', swatch: 'linear-gradient(90deg,#ff2fa6,#ffa61a,#4dff3b,#00f0ff,#8b5cf6)' },
  ],
  stance: [
    { id: 'stock', name: 'Stock Height', price: 0, offsetY: 0, swatch: '0.00m', desc: 'Factory ride' },
    { id: 'lowered', name: 'Lowered Street', price: 400, offsetY: -0.08, swatch: '-0.08m', desc: 'Slammed stance' },
    { id: 'lifted', name: 'Lifted Off-Road', price: 450, offsetY: 0.14, swatch: '+0.14m', desc: 'Extra clearance' },
  ],
  rims: [
    { id: 'stock', name: 'Stock Silver', price: 0, color: null, swatch: 'linear-gradient(135deg,#e2e8f0,#94a3b8)' },
    { id: 'gold', name: 'Sport Gold', price: 450, color: 0xd4a017, swatch: '#d4a017' },
    { id: 'black', name: 'Stealth Black', price: 400, color: 0x18181b, swatch: '#18181b' },
    { id: 'cyan', name: 'Cyan Rim Accent', price: 500, color: 0x06b6d4, swatch: '#06b6d4' },
  ],
  tint: [
    { id: 'clear', name: 'Clear Glass', price: 0, color: 0x1e3a52, opacity: 0.42, swatch: 'rgba(148,163,184,0.35)' },
    { id: 'light', name: 'Light Smoke', price: 250, color: 0x0c1926, opacity: 0.68, swatch: 'rgba(30,41,59,0.7)' },
    { id: 'dark', name: 'Dark Limo', price: 350, color: 0x05080d, opacity: 0.9, swatch: 'rgba(5,8,13,0.94)' },
  ],
  spoiler: [
    { id: 'none', name: 'None', price: 0, swatch: 'OFF', desc: 'Clean trunk' },
    { id: 'gt_wing', name: 'Sport GT Wing', price: 600, swatch: 'GT', desc: 'Carbon aero wing' },
  ],
};

export const DEFAULT_LOADOUT = {
  paint: 'stock',
  finish: 'glossy',
  neon: 'off',
  stance: 'stock',
  rims: 'stock',
  tint: 'clear',
  spoiler: 'none',
};

export const DEFAULT_UNLOCKED_KEYS = Object.entries(DEFAULT_LOADOUT).map(
  ([cat, id]) => `${cat}:${id}`
);

export function getGarageItem(category, itemId) {
  const list = GARAGE_ITEMS[category];
  if (!list) return null;
  return list.find((it) => it.id === itemId) || list[0];
}

export function makeItemKey(category, itemId) {
  return `${category}:${itemId}`;
}

export function sanitizeLoadout(raw) {
  const out = { ...DEFAULT_LOADOUT };
  if (!raw || typeof raw !== 'object') return out;
  for (const cat of Object.keys(DEFAULT_LOADOUT)) {
    const val = raw[cat];
    if (typeof val === 'string' && GARAGE_ITEMS[cat]?.some((it) => it.id === val)) {
      out[cat] = val;
    }
  }
  return out;
}

export function createDefaultVehicleSave() {
  return {
    unlocked: [...DEFAULT_UNLOCKED_KEYS],
    equipped: { ...DEFAULT_LOADOUT },
  };
}

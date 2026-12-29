// Versioned, WebView-safe localStorage auto-save manager for Vyara Drive 3D
// Single source of truth under key "vyara_drive_3d_save_v1"
import {
  createDefaultVehicleSave,
  DEFAULT_UNLOCKED_KEYS,
  sanitizeLoadout,
} from './garageConfig.js';

const DEFAULT_START_RUPEES = 5000;
export const SAVE_STORAGE_KEY = 'vyara_drive_3d_save_v1';
const LEGACY_CASH_KEY = 'vyara_drive_cash_v1';
const LEGACY_SAVE_KEY = 'vyara_drive_save_v1';

function createFreshState() {
  return {
    version: 1,
    rupees: DEFAULT_START_RUPEES,
    selectedCarId: 'sterrato',
    timeModeIdx: 0,
    vehicles: {},
    savedAt: Date.now(),
  };
}

class SaveManager {
  constructor() {
    this.state = this.load();
  }

  hasStorage() {
    try {
      return typeof localStorage !== 'undefined' && localStorage !== null;
    } catch {
      return false;
    }
  }

  load() {
    const fresh = createFreshState();
    if (!this.hasStorage()) return fresh;

    try {
      const raw = localStorage.getItem(SAVE_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          fresh.rupees = Number.isFinite(parsed.rupees) && parsed.rupees >= 0
            ? Math.round(parsed.rupees)
            : DEFAULT_START_RUPEES;
          fresh.selectedCarId = typeof parsed.selectedCarId === 'string' && parsed.selectedCarId
            ? parsed.selectedCarId
            : 'sterrato';
          fresh.timeModeIdx = Number.isInteger(parsed.timeModeIdx) && parsed.timeModeIdx >= 0 && parsed.timeModeIdx <= 3
            ? parsed.timeModeIdx
            : 0;
          if (parsed.vehicles && typeof parsed.vehicles === 'object') {
            for (const [vid, vdata] of Object.entries(parsed.vehicles)) {
              const unlockedSet = new Set(DEFAULT_UNLOCKED_KEYS);
              if (Array.isArray(vdata?.unlocked)) {
                vdata.unlocked.forEach((k) => {
                  if (typeof k === 'string') unlockedSet.add(k);
                });
              }
              fresh.vehicles[vid] = {
                unlocked: Array.from(unlockedSet),
                equipped: sanitizeLoadout(vdata?.equipped),
              };
            }
          }
          fresh.savedAt = Number(parsed.savedAt) || Date.now();
          return fresh;
        }
      }

      // One-time gentle migration from pre-garage keys (if present)
      const legacySaveRaw = localStorage.getItem(LEGACY_SAVE_KEY);
      if (legacySaveRaw) {
        try {
          const legacy = JSON.parse(legacySaveRaw);
          if (legacy?.carId) fresh.selectedCarId = legacy.carId;
          if (Number.isInteger(legacy?.timeModeIdx)) fresh.timeModeIdx = legacy.timeModeIdx;
          if (Number.isFinite(legacy?.cash) && legacy.cash >= 0) fresh.rupees = Math.round(legacy.cash);
        } catch {
          // Ignore malformed legacy save
        }
      }
      const legacyCash = localStorage.getItem(LEGACY_CASH_KEY);
      if (legacyCash !== null) {
        const num = Number(legacyCash);
        if (Number.isFinite(num) && num >= 0) fresh.rupees = Math.round(num);
      }

      this.state = fresh;
      this.persist();
      return fresh;
    } catch {
      return fresh;
    }
  }

  persist() {
    this.state.savedAt = Date.now();
    if (!this.hasStorage()) return false;
    try {
      localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(this.state));
      return true;
    } catch {
      return false;
    }
  }

  getRupees() {
    return Math.max(0, Math.round(this.state.rupees || 0));
  }

  setRupees(amount) {
    this.state.rupees = Math.max(0, Math.round(Number(amount) || 0));
    this.persist();
    return this.state.rupees;
  }

  addRupees(delta) {
    return this.setRupees(this.getRupees() + Math.round(Number(delta) || 0));
  }

  getSelectedCarId() {
    return this.state.selectedCarId || 'sterrato';
  }

  setSelectedCarId(carId) {
    if (!carId) return;
    this.state.selectedCarId = carId;
    this.persist();
  }

  getTimeModeIdx() {
    return this.state.timeModeIdx ?? 0;
  }

  setTimeModeIdx(idx) {
    if (!Number.isInteger(idx) || idx < 0 || idx > 3) return;
    this.state.timeModeIdx = idx;
    this.persist();
  }

  ensureVehicle(carId) {
    if (!this.state.vehicles[carId]) {
      this.state.vehicles[carId] = createDefaultVehicleSave();
    }
    return this.state.vehicles[carId];
  }

  isUnlocked(carId, itemKey) {
    if (DEFAULT_UNLOCKED_KEYS.includes(itemKey)) return true;
    const v = this.ensureVehicle(carId);
    return v.unlocked.includes(itemKey);
  }

  unlockItem(carId, itemKey) {
    const v = this.ensureVehicle(carId);
    if (!v.unlocked.includes(itemKey)) {
      v.unlocked.push(itemKey);
      this.persist();
    }
  }

  getEquipped(carId) {
    const v = this.ensureVehicle(carId);
    return { ...v.equipped };
  }

  equipItem(carId, category, itemId) {
    const v = this.ensureVehicle(carId);
    v.equipped = sanitizeLoadout({ ...v.equipped, [category]: itemId });
    this.persist();
    return { ...v.equipped };
  }

  getUnlocked(carId) {
    return [...this.ensureVehicle(carId).unlocked];
  }

  resetAll() {
    this.state = createFreshState();
    if (this.hasStorage()) {
      try {
        localStorage.removeItem(LEGACY_CASH_KEY);
        localStorage.removeItem(LEGACY_SAVE_KEY);
        localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(this.state));
      } catch {
        // Ignore storage errors
      }
    }
    return this.state;
  }
}

export const saveManager = new SaveManager();

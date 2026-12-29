// Multi-touch mobile controls + desktop keyboard + Free Orbit drag handler

export class InputController {
  constructor(canvas, callbacks = {}) {
    this.canvas = canvas;
    this.callbacks = callbacks;
    this.state = {
      left: false,
      right: false,
      gas: false,
      brake: false,
      handbrake: false,
      horn: false,
      sprint: false,
      jump: false,
    };

    // Orbit camera drag state
    this.orbitYaw = 0;
    this.orbitPitch = 0.24;
    this.orbitDistance = 9.5;
    this.dragging = false;
    this.lastPX = 0;
    this.lastPY = 0;

    this.bindKeyboard();
    this.bindTouchButtons();
    this.bindOrbitDrag();
  }

  bindKeyboard() {
    const keyMap = (code, pressed) => {
      switch (code) {
        case 'KeyW':
        case 'ArrowUp':
          this.state.gas = pressed;
          return true;
        case 'KeyS':
        case 'ArrowDown':
          this.state.brake = pressed;
          return true;
        case 'KeyA':
        case 'ArrowLeft':
          this.state.left = pressed;
          return true;
        case 'KeyD':
        case 'ArrowRight':
          this.state.right = pressed;
          return true;
        case 'Space':
          this.state.handbrake = pressed;
          this.state.jump = pressed;
          return true;
        case 'ShiftLeft':
        case 'ShiftRight':
          this.state.sprint = pressed;
          return true;
        case 'KeyH':
          this.state.horn = pressed;
          return true;
        default:
          return false;
      }
    };

    window.addEventListener('keydown', (e) => {
      if (this.callbacks.onFirstGesture) this.callbacks.onFirstGesture();
      if (keyMap(e.code, true)) {
        e.preventDefault();
        return;
      }
      if (e.repeat) return;
      if (e.code === 'KeyM' && this.callbacks.onToggleMap) this.callbacks.onToggleMap();
      if (e.code === 'KeyF' && this.callbacks.onToggleExitCar) this.callbacks.onToggleExitCar();
      if (e.code === 'KeyE' && this.callbacks.onInteract) this.callbacks.onInteract();
      if (e.code === 'KeyC' && this.callbacks.onCycleCamera) this.callbacks.onCycleCamera();
      if (e.code === 'KeyL' && this.callbacks.onToggleHeadlights) this.callbacks.onToggleHeadlights();
      if (e.code === 'KeyN' && this.callbacks.onToggleDayNight) this.callbacks.onToggleDayNight();
      if (e.code === 'KeyR' && this.callbacks.onResetCar) this.callbacks.onResetCar();
      if (e.code === 'Digit1' && this.callbacks.onSelectVehicle) this.callbacks.onSelectVehicle('sterrato');
      if (e.code === 'Digit2' && this.callbacks.onSelectVehicle) this.callbacks.onSelectVehicle('thar');
      if (e.code === 'Digit3' && this.callbacks.onSelectVehicle) this.callbacks.onSelectVehicle('gtcoupe');
    });

    window.addEventListener('keyup', (e) => {
      keyMap(e.code, false);
    });

    window.addEventListener('blur', () => {
      this.clearAll();
    });
  }

  clearAll() {
    Object.keys(this.state).forEach((k) => { this.state[k] = false; });
    document.querySelectorAll('.touch-btn.is-active, .hud-btn.is-active').forEach((el) => {
      el.classList.remove('is-active');
    });
    this.dragging = false;
  }

  bindTouchButtons() {
    const bindings = [
      { id: 'btn-left', key: 'left' },
      { id: 'btn-right', key: 'right' },
      { id: 'btn-gas', key: 'gas' },
      { id: 'btn-brake', key: 'brake' },
      { id: 'btn-handbrake', key: 'handbrake' },
      { id: 'btn-nos', key: 'sprint' },
      { id: 'btn-horn', key: 'horn' },
      { id: 'btn-horn-hud', key: 'horn' },
    ];

    bindings.forEach(({ id, key }) => {
      const el = document.getElementById(id);
      if (!el) return;
      const activePointers = new Set();

      const updatePressed = () => {
        const down = activePointers.size > 0;
        this.state[key] = down;
        el.classList.toggle('is-active', down);
      };

      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (this.callbacks.onFirstGesture) this.callbacks.onFirstGesture();
        el.setPointerCapture?.(e.pointerId);
        activePointers.add(e.pointerId);
        updatePressed();
      });

      const release = (e) => {
        activePointers.delete(e.pointerId);
        updatePressed();
      };
      el.addEventListener('pointerup', release);
      el.addEventListener('pointercancel', release);
      el.addEventListener('lostpointercapture', release);
      el.addEventListener('contextmenu', (e) => e.preventDefault());
    });
  }

  bindOrbitDrag() {
    this.canvas.addEventListener('pointerdown', (e) => {
      if (this.callbacks.onFirstGesture) this.callbacks.onFirstGesture();
      this.dragging = true;
      this.lastPX = e.clientX;
      this.lastPY = e.clientY;
    });

    window.addEventListener('pointermove', (e) => {
      if (!this.dragging) return;
      const dx = e.clientX - this.lastPX;
      const dy = e.clientY - this.lastPY;
      this.lastPX = e.clientX;
      this.lastPY = e.clientY;
      this.orbitYaw -= dx * 0.0065;
      this.orbitPitch = Math.max(0.06, Math.min(1.12, this.orbitPitch + dy * 0.005));
    });

    window.addEventListener('pointerup', () => {
      this.dragging = false;
    });
    window.addEventListener('pointercancel', () => {
      this.dragging = false;
    });

    this.canvas.addEventListener('wheel', (e) => {
      this.orbitDistance = Math.max(5.5, Math.min(19, this.orbitDistance + e.deltaY * 0.008));
    }, { passive: true });

    // Prevent accidental pinch-zoom, double-tap zoom, pull-to-refresh, and long-press menus on mobile
    const blockGesture = (e) => e.preventDefault();
    document.addEventListener('gesturestart', blockGesture, { passive: false });
    document.addEventListener('gesturechange', blockGesture, { passive: false });
    document.addEventListener('gestureend', blockGesture, { passive: false });
    document.addEventListener('contextmenu', (e) => e.preventDefault());

    document.addEventListener('touchstart', (e) => {
      if (e.touches.length > 1) e.preventDefault();
    }, { passive: false });

    document.addEventListener('touchmove', (e) => {
      // Allow vertical/horizontal scrolling inside open modal panels, lists & Garage customization panel
      const inScrollable = e.target?.closest?.('.car-modal-panel, .map-dest-list, .hud-menu-drawer, .garage-panel, .garage-items, .garage-tabs');
      if (e.touches.length > 1 || !inScrollable) {
        e.preventDefault();
      }
    }, { passive: false });

    let lastTouchEnd = 0;
    document.addEventListener('touchend', (e) => {
      const now = Date.now();
      const onInteractive = e.target?.closest?.('.t-btn, #game-canvas, .hud-btn');
      if (onInteractive && now - lastTouchEnd < 320) {
        e.preventDefault();
      }
      lastTouchEnd = now;
    }, { passive: false });
  }
}

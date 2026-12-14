export const IS_COARSE_POINTER =
  matchMedia('(pointer: coarse)').matches ||
  (navigator.maxTouchPoints > 0 && matchMedia('(hover: none)').matches);

export class InputController {
  canvas;
  action;
  look;
  modeChanged;
  touch = IS_COARSE_POINTER;
  pointers = new Map();
  keys = new Set();
  stickX = 0;
  stickY = 0;
  free = false;
  locked = false;
  playing = false;

  constructor(canvas, action, look, modeChanged) {
    this.canvas = canvas;
    this.action = action;
    this.look = look;
    this.modeChanged = modeChanged;
    document.documentElement.classList.toggle('touch', this.touch);

    window.addEventListener('pointerdown', this.start, { capture: true, passive: false });
    window.addEventListener('pointermove', this.drag);
    window.addEventListener('pointerup', this.end);
    window.addEventListener('pointercancel', this.end);
    document.addEventListener('lostpointercapture', this.end);
    document.addEventListener('contextmenu', (e) => e.preventDefault());
    document.addEventListener('gesturestart', (e) => e.preventDefault(), { passive: false });
    document.addEventListener(
      'touchmove',
      (e) => {
        if (this.playing || e.touches.length > 1) e.preventDefault();
      },
      { passive: false }
    );

    document.addEventListener('pointerlockchange', () => {
      const wasLocked = this.locked;
      this.locked = document.pointerLockElement === canvas;
      if (this.locked && (!this.playing || this.touch)) {
        document.exitPointerLock();
      }
      if (wasLocked && !this.locked && this.playing && !this.touch) {
        this.action('pause');
      }
    });
    document.addEventListener('pointerlockerror', () => {
      this.free = true;
    });
    document.addEventListener('mousemove', (e) => {
      if (this.playing && !this.touch && (this.locked || this.free)) {
        this.look(e.movementX * 0.00185, e.movementY * 0.00185);
      }
    });
    canvas.addEventListener('mousedown', (e) => {
      if (!this.playing || this.touch) return;
      if (this.free && !this.locked) this.lock();
      if (e.button === 2) this.action('cancel');
      if (e.button === 0) this.action('down');
    });
    document.addEventListener('mouseup', (e) => {
      if (e.button === 0 && this.playing && !this.touch) this.action('up');
    });
    window.addEventListener('keydown', (e) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.code === 'Escape') {
        this.action('back');
        return;
      }
      if (e.code === 'Tab' && (this.playing || document.querySelector('#ui.journal'))) {
        e.preventDefault();
        this.action('journal');
        return;
      }
      if (!this.playing) return;
      if (/^(Key[WASDEH]|Arrow.*|Space|Shift.*)$/.test(e.code)) {
        this.switchMode(false);
        e.preventDefault();
        this.keys.add(e.code);
      }
      if (e.code === 'KeyH') this.action('hud');
      if (e.code === 'KeyE') this.action('interact');
      if (e.code === 'Space') this.action('spaceDown');
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
      if (e.code === 'Space' && this.playing && !this.touch) this.action('spaceUp');
    });
    window.addEventListener('blur', () => {
      this.reset();
      if (this.playing) this.action('pause');
    });
  }

  switchMode(isTouch) {
    if (isTouch === this.touch) return;
    this.reset();
    this.touch = isTouch;
    document.documentElement.classList.toggle('touch', isTouch);
    if (isTouch && document.pointerLockElement) document.exitPointerLock();
    if (!isTouch && this.playing) this.free = true;
    if (this.playing) this.action('interrupt');
    this.modeChanged();
  }

  lock() {
    this.free = false;
    try {
      this.canvas.requestPointerLock()?.catch(() => {
        this.free = true;
      });
    } catch {
      this.free = true;
    }
  }

  setPlaying(active) {
    this.playing = active;
    this.reset();
    if (active && !this.touch) this.lock();
    else if (document.pointerLockElement) document.exitPointerLock();
  }

  reset() {
    this.keys.clear();
    const active = [...this.pointers];
    this.pointers.clear();
    this.stickX = 0;
    this.stickY = 0;
    for (const [pid, state] of active) {
      state.el.classList.remove('pressed');
      if (state.role === 'stick') state.el.firstElementChild.style.transform = '';
      if (state.el.hasPointerCapture(pid)) state.el.releasePointerCapture(pid);
    }
  }

  start = (e) => {
    this.switchMode(e.pointerType !== 'mouse');
    if (!this.playing || !this.touch) return;
    const el = e.target.closest('[data-control]') ?? this.canvas;
    let role = el.dataset.control;
    if (!role) {
      if (document.querySelector('.hud[hidden]')) role = 'scenic';
      else if (e.clientX > innerWidth * 0.34) role = 'look';
      else return;
    }
    e.preventDefault();
    if ([...this.pointers.values()].some((p) => p.role === role)) return;
    const state = { role, x: e.clientX, y: e.clientY, r: 1, el, dragged: false };
    this.pointers.set(e.pointerId, state);
    el.setPointerCapture(e.pointerId);
    el.classList.add('pressed');
    if (role === 'stick') {
      const rect = el.getBoundingClientRect();
      state.x = rect.left + rect.width / 2;
      state.y = rect.top + rect.height / 2;
      state.r = rect.width * 0.34;
      this.drag(e);
    } else if (role === 'primary') {
      this.action('down');
    } else if (role === 'shake') {
      this.action('shake');
    } else if (role === 'jump') {
      this.action('jump');
    }
  };

  drag = (e) => {
    const state = this.pointers.get(e.pointerId);
    if (!state) return;
    const dx = e.clientX - state.x;
    const dy = e.clientY - state.y;
    if (state.role === 'stick') {
      const dist = Math.hypot(dx, dy);
      const scale = Math.min(1, Math.max(0, (dist / state.r - 0.1) / 0.9)) / Math.max(1, dist);
      this.stickX = dx * scale;
      this.stickY = dy * scale;
      state.el.firstElementChild.style.transform = `translate(${this.stickX * state.r}px,${this.stickY * state.r}px)`;
    } else if (state.role === 'look' || state.role === 'scenic') {
      if (state.role === 'scenic' && !state.dragged && Math.hypot(dx, dy) < 7) return;
      state.dragged = true;
      const sens = 3.25 / Math.min(1040, innerWidth);
      this.look(dx * sens, dy * sens);
      state.x = e.clientX;
      state.y = e.clientY;
    }
  };

  end = (e) => {
    const state = this.pointers.get(e.pointerId);
    if (!state) return;
    this.pointers.delete(e.pointerId);
    state.el.classList.remove('pressed');
    const isUp = e.type === 'pointerup';
    if (state.role === 'stick') {
      this.stickX = 0;
      this.stickY = 0;
      state.el.firstElementChild.style.transform = '';
    } else if (state.role === 'primary') {
      this.action(isUp ? 'up' : 'interrupt');
    } else if (state.role === 'scenic' && isUp && !state.dragged) {
      this.action('hud');
    } else if (isUp && state.role !== 'jump' && state.role !== 'look' && state.role !== 'shake' && !state.el.hidden) {
      const rect = state.el.getBoundingClientRect();
      if (
        e.clientX >= rect.left - 10 &&
        e.clientX <= rect.right + 10 &&
        e.clientY >= rect.top - 10 &&
        e.clientY <= rect.bottom + 10
      ) {
        this.action(state.role);
      }
    }
  };

  poll(dt) {
    const k = (code) => Number(this.keys.has(code));
    this.look((k('ArrowRight') - k('ArrowLeft')) * dt * 1.7, (k('ArrowDown') - k('ArrowUp')) * dt);
    return {
      u: k('KeyW') - k('KeyS') - this.stickY,
      v: k('KeyD') - k('KeyA') + this.stickX,
      run: !!(k('ShiftLeft') || k('ShiftRight')) || Math.hypot(this.stickX, this.stickY) > 0.96
    };
  }

  vibrate() {
    try {
      if (this.touch && navigator.vibrate) navigator.vibrate(42);
    } catch {}
  }
}

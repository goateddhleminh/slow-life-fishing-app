import { clamp, DEFAULT_LOADOUT, getTackleStats, SPECIES_BY_ID, TIER_STRENGTH } from '../data/fish.js';

const GREEN_MIN = 0.16;
const GREEN_MAX = 0.34;
const YELLOW_MAX = 0.5;
const GREEN_CENTER = (GREEN_MIN + GREEN_MAX) * 0.5;

export class FishingController {
  phase = 'ready';
  held = false;
  age = 0;
  wait = 0;
  distance = 0;
  remaining = 0;
  tension = 0;
  danger = 0;
  surge = 0;
  drift = 0;
  fish;
  tackle = getTackleStats(DEFAULT_LOADOUT);

  // Stage 1: Cast timing bar
  castCursor = 0;
  castGrade = 'good';
  perfectFlash = 0;

  // Stage 2: Active shake while waiting
  shakeCooldown = 0;
  shakeCount = 0;
  shakeKick = 0;
  shakePos = { x: 50, y: 40 };
  onShake = () => {};

  // Stage 3: Catch-bar vs wriggling fish + progress meter
  barPos = 0.35;
  barVel = 0;
  barWidth = 0.25;
  fishPos = 0.45;
  fishVel = 0;
  fishTarget = 0.5;
  fishMoveTimer = 0.5;
  fishTilt = 0;
  onTarget = true;
  progress = 0.24;

  onChange = () => {};

  get castZone() {
    if (this.castCursor >= GREEN_MIN && this.castCursor <= GREEN_MAX) return 'perfect';
    if (this.castCursor <= YELLOW_MAX) return 'good';
    return 'weak';
  }

  get power() {
    const closeness = 1 - clamp(Math.abs(this.castCursor - GREEN_CENTER) / 0.75);
    return clamp(0.28 + closeness * 0.72);
  }

  get aim() {
    return 4 + this.power * this.tackle.range;
  }

  get duration() {
    return 0.45 + this.distance * 0.028;
  }

  get nibble() {
    return this.phase === 'wait' && this.wait - this.age < 1.2;
  }

  change(nextPhase, message) {
    this.phase = nextPhase;
    this.age = 0;
    if (nextPhase === 'charge') {
      this.castCursor = 0.02;
    } else if (nextPhase === 'wait') {
      this.shakeCooldown = 0.15;
      this.shakeCount = 0;
      this.shakeKick = 0;
      this.pickShakePos();
    }
    this.onChange(nextPhase, message);
  }

  pickShakePos() {
    const prevX = this.shakePos.x;
    let nx = 26 + Math.random() * 48;
    if (Math.abs(nx - prevX) < 12) nx = prevX > 50 ? 28 + Math.random() * 18 : 54 + Math.random() * 18;
    const ny = 30 + Math.random() * 28;
    this.shakePos = { x: nx, y: ny };
  }

  shake() {
    if (this.phase !== 'wait' || this.shakeCooldown > 0) return false;
    this.shakeCooldown = 0.24;
    this.shakeCount++;
    this.shakeKick = 1;
    this.age += 1.45;
    const prevPos = { ...this.shakePos };
    this.pickShakePos();
    this.onShake(prevPos, this.shakeCount);
    return true;
  }

  down(loadout = DEFAULT_LOADOUT) {
    if (this.phase === 'ready') {
      this.tackle = getTackleStats(loadout);
      this.held = true;
      this.change('charge');
      return;
    }
    if (this.phase === 'wait') {
      this.shake();
      return;
    }
    if (this.phase === 'bite') {
      this.held = true;
      this.initFight();
      this.change('fight');
      return;
    }
    if (this.phase === 'fight') {
      this.held = true;
    }
  }

  initFight() {
    const sp = SPECIES_BY_ID[this.fish.speciesId];
    this.barWidth = clamp(0.18 + this.tackle.control * 0.085 - sp.fightPower * 0.04, 0.16, 0.36);
    this.fishPos = 0.42 + Math.random() * 0.16;
    this.barPos = clamp(this.fishPos - this.barWidth * 0.5, 0, 1 - this.barWidth);
    this.barVel = 0;
    this.fishVel = 0;
    this.fishTarget = this.fishPos;
    this.fishMoveTimer = 0.45;
    this.fishTilt = 0;
    this.onTarget = true;
    this.progress = 0.24;
    this.tension = 0.48;
    this.danger = 0;
    this.drift = 0;
    this.surge = 0;
  }

  release(validTarget) {
    this.held = false;
    if (this.phase === 'charge') {
      if (!validTarget) {
        this.change('ready', 'Hãy hướng cần về vùng nước trống');
        return;
      }
      this.castGrade = this.castZone;
      if (this.castGrade === 'perfect') this.perfectFlash = 1.25;
      this.remaining = this.distance = this.aim;
      this.change('fly');
    }
  }

  cancel() {
    if (this.phase === 'landed' || this.phase === 'ready') return;
    this.held = false;
    this.change(this.phase === 'charge' ? 'ready' : 'retrieve');
  }

  update(dt, spawnFish, env = { waitScale: 1, pull: 1 }) {
    this.age += dt;
    if (this.perfectFlash > 0) this.perfectFlash = Math.max(0, this.perfectFlash - dt);
    if (this.shakeCooldown > 0) this.shakeCooldown = Math.max(0, this.shakeCooldown - dt);
    if (this.shakeKick > 0) this.shakeKick = Math.max(0, this.shakeKick - dt * 4.5);

    switch (this.phase) {
      case 'charge': {
        const cycle = (this.age * 1.12) % 2;
        this.castCursor = cycle <= 1 ? cycle : 2 - cycle;
        break;
      }
      case 'fly':
        if (this.age >= this.duration) {
          const gradeWait = this.castGrade === 'perfect' ? 0.78 : this.castGrade === 'weak' ? 1.15 : 1;
          this.wait = clamp((5.5 + Math.random() * 5.5) * env.waitScale * gradeWait, 3.5, 13);
          this.change('wait');
        }
        break;
      case 'wait':
        if (this.age >= this.wait) {
          this.fish = spawnFish();
          this.change('bite');
        }
        break;
      case 'bite':
        if (this.age > 2.6) {
          this.change('ready', 'Cá đã nhả mồi. Nhấn chuột trái khi phao chìm.');
        }
        break;
      case 'retrieve':
        if (this.age > 0.55) {
          this.change('ready');
        }
        break;
      case 'fight': {
        const sp = SPECIES_BY_ID[this.fish.speciesId];
        const tierMul = TIER_STRENGTH[this.fish.fishLevel - 1];
        const power = sp.fightPower * tierMul;
        const burst = Math.min(0.75, sp.burstStrength * tierMul);

        // 1. Player catch-bar inertia physics (hold = right, release = left)
        const accel = this.held ? 2.75 : -2.75;
        this.barVel += accel * dt;
        this.barVel *= Math.exp(-dt * 2.9);
        this.barVel = clamp(this.barVel, -1.4, 1.4);
        this.barPos += this.barVel * dt;
        const maxBar = 1 - this.barWidth;
        if (this.barPos <= 0) {
          this.barPos = 0;
          if (this.barVel < 0) this.barVel = -this.barVel * 0.25;
        } else if (this.barPos >= maxBar) {
          this.barPos = maxBar;
          if (this.barVel > 0) this.barVel = -this.barVel * 0.25;
        }

        // 2. Wriggling fish AI movement along track [0.05..0.95]
        this.fishMoveTimer -= dt * env.pull;
        this.surge = Math.max(0, this.surge - dt * 1.4);
        if (this.fishMoveTimer <= 0) {
          const isBurst = Math.random() < 0.22 + burst * 0.45;
          const span = (isBurst ? 0.26 + burst * 0.5 : 0.12 + power * 0.22);
          const dir =
            this.fishPos < 0.16 ? 1 : this.fishPos > 0.84 ? -1 : Math.random() < 0.5 ? -1 : 1;
          const nextTarget = clamp(this.fishPos + dir * (0.08 + Math.random() * span), 0.05, 0.95);
          if (isBurst && Math.abs(nextTarget - this.fishPos) > 0.25) {
            this.surge = clamp(0.28 + burst * 0.55);
          }
          this.fishTarget = nextTarget;
          this.fishMoveTimer = clamp((isBurst ? 0.52 : 0.72) + Math.random() * (0.95 - power * 0.35), 0.34, 1.55);
        }

        const fishMaxSpeed = (0.34 + power * 0.52 + this.surge * 0.55) * env.pull;
        const diff = this.fishTarget - this.fishPos;
        const desiredVel = clamp(diff * (3.2 + power * 2.4), -fishMaxSpeed, fishMaxSpeed);
        this.fishVel += (desiredVel - this.fishVel) * (1 - Math.exp(-dt * (5.5 + power * 3)));
        const wriggle = Math.sin(this.age * (10 + power * 7)) * (0.015 + burst * 0.02);
        this.fishPos = clamp(this.fishPos + (this.fishVel + wriggle) * dt, 0.04, 0.96);
        this.fishTilt = clamp(this.fishVel * 24 + Math.sin(this.age * 16) * 10, -24, 24);

        // 3. Overlap check & progress meter
        this.onTarget =
          this.fishPos >= this.barPos - 0.016 && this.fishPos <= this.barPos + this.barWidth + 0.016;

        const fillRate = (0.215 * this.tackle.reel) / (0.68 + sp.reelResistance * tierMul * 0.65);
        const drainRate = (0.1 + power * 0.055) / this.tackle.strength;
        this.progress = clamp(this.progress + dt * (this.onTarget ? fillRate : -drainRate));

        // 4. Sync 3D fishing rig state (bobber distance, lateral drift, rod bend)
        this.remaining = this.distance * (1 - this.progress);
        this.drift = (this.fishPos - 0.5) * 2.6;
        this.tension = this.onTarget ? clamp(0.48 + this.surge * 0.46) : 0.16;
        this.danger = this.onTarget ? 0 : clamp((0.32 - this.progress) / 0.32);

        if (this.progress <= 0) {
          this.change('ready', 'Cá đã tuột mất. Giữ khung bám theo cá để kéo lên nhé.');
          return;
        }
        if (this.progress >= 1) {
          this.remaining = 0;
          this.change('landed');
        }
        break;
      }
    }
  }
}

import { clamp, DEFAULT_LOADOUT, getTackleStats, SPECIES_BY_ID, TIER_STRENGTH } from '../data/fish.js';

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
  onChange = () => {};

  get power() {
    return clamp(this.age / 1.6);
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
    this.onChange(nextPhase, message);
  }

  down(loadout = DEFAULT_LOADOUT) {
    if (this.phase === 'ready') {
      this.tackle = getTackleStats(loadout);
    }
    this.held = true;
    if (this.phase === 'ready') {
      this.change('charge');
    } else if (this.phase === 'bite') {
      this.tension = 0.43;
      this.danger = 0;
      this.drift = 0;
      this.surge = 0;
      this.change('fight');
    }
  }

  release(validTarget) {
    this.held = false;
    if (this.phase === 'charge') {
      if (!validTarget) {
        this.change('ready', 'Hãy hướng cần về vùng nước trống');
        return;
      }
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
    switch (this.phase) {
      case 'fly':
        if (this.age >= this.duration) {
          this.wait = clamp((3.5 + Math.random() * 7) * env.waitScale, 3, 12);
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
        const burst = Math.min(0.64, sp.burstStrength * tierMul);
        const reelSpeed = 4.1 / (1 + sp.reelResistance * tierMul);
        const phaseT = this.age * env.pull;

        this.surge =
          burst *
          env.pull *
          Math.max(0, Math.sin(phaseT * (2.1 + power + tierMul * 0.34) + Math.sin(phaseT * 3.4))) ** 2;
        this.drift =
          Math.sin(phaseT * (sp.id === 'climbing_perch' ? 3.7 : 1.6) + Math.sin(phaseT * 2.5) * power) *
          (0.25 + power + this.surge);

        const tensionDelta =
          (this.held
            ? ((0.29 + power * 0.24) * env.pull) / this.tackle.control
            : -0.45 - power * 0.14) +
          (this.surge * 0.58) / this.tackle.strength;
        this.tension = clamp(this.tension + dt * tensionDelta);

        const dangerRate =
          this.tension > 0.92
            ? 1.2 / this.tackle.strength
            : this.tension < 0.09
              ? 0.8
              : -1.8;
        this.danger = clamp(this.danger + dt * dangerRate);

        if (this.danger >= 1) {
          this.change(
            'ready',
            this.tension > 0.92 ? 'Dây đã đứt. Thả chuột sớm hơn nhé.' : 'Dây quá chùng, cá đã thoát.'
          );
          return;
        }

        const distDelta =
          this.held && this.tension < 0.98
            ? -reelSpeed * 1.24 * this.tackle.reel + this.surge
            : 0.16 + this.surge * 0.55;
        this.remaining = Math.min(this.distance, this.remaining + dt * distDelta);
        if (this.remaining <= 0) {
          this.remaining = 0;
          this.change('landed');
        }
        break;
      }
    }
  }
}

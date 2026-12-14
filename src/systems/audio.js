export const audioMixer = {
  nature: 1,
  weather: 1,
  interaction: 1,
  ambient: 'all'
};

const channelGain = (channel) =>
  audioMixer[channel] * (audioMixer.ambient === 'all' || audioMixer.ambient === channel ? 1 : 0);

let ctx;
let masterGain;
let noiseBuffer;
const ambientGains = [];
let masterVolume = 0.52;

export function setAudioSuspended(hidden) {
  if (!ctx) return;
  if (hidden) ctx.suspend().catch(() => {});
  else ctx.resume().catch(() => {});
}

export function initOrSetVolume(vol = masterVolume) {
  masterVolume = vol;
  if (!ctx) {
    const AudioCtx = window.AudioContext ?? window.webkitAudioContext;
    if (!AudioCtx) return;
    try {
      ctx = new AudioCtx();
    } catch {
      return;
    }
    masterGain = ctx.createGain();
    masterGain.connect(ctx.destination);
    noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 5, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

    for (const [freq, q] of [
      [365, 0.66],
      [890, 0.9],
      [4500, 0.6],
      [1450, 1],
      [130, 1]
    ]) {
      const src = ctx.createBufferSource();
      const gain = ctx.createGain();
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = freq;
      filter.Q.value = q;
      gain.gain.value = 0;
      src.buffer = noiseBuffer;
      src.loop = true;
      src.connect(filter).connect(gain).connect(masterGain);
      src.start(0, Math.random() * 4);
      ambientGains.push(gain);
    }
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  masterGain.gain.setTargetAtTime(masterVolume, ctx.currentTime, 0.055);
}

export function playTone(
  startFreq,
  endFreq,
  gainLevel,
  duration,
  delay = 0,
  isNoise = false,
  channel = 'interaction'
) {
  if (!ctx) return;
  gainLevel *= channelGain(channel);
  if (!gainLevel) return;

  const t0 = ctx.currentTime + delay;
  const gain = ctx.createGain();
  let freqParam;

  if (isNoise) {
    const src = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    src.buffer = noiseBuffer;
    filter.type = 'bandpass';
    freqParam = filter.frequency;
    filter.Q.value = 1.16;
    src.connect(filter).connect(gain);
    src.start(t0, Math.random() * 2);
    src.stop(t0 + duration);
  } else {
    const osc = ctx.createOscillator();
    freqParam = osc.frequency;
    osc.connect(gain);
    osc.start(t0);
    osc.stop(t0 + duration);
  }

  freqParam.setValueAtTime(startFreq, t0);
  freqParam.exponentialRampToValueAtTime(endFreq, t0 + duration * 0.86);
  gain.gain.setValueAtTime(0, t0);
  gain.gain.linearRampToValueAtTime(gainLevel, t0 + 0.016);
  gain.gain.exponentialRampToValueAtTime(1e-4, t0 + duration);
  gain.connect(masterGain);
}

export function playSfx(name, intensity = 1) {
  switch (name) {
    case 'fire':
      playTone(1600, 210, 0.14 * intensity, 0.124, 0, true, 'nature');
      playTone(320, 140, 0.08 * intensity, 0.24, 0.064, true, 'nature');
      break;
    case 'sip':
      playTone(870, 440, 0.13, 0.42, 0.77, true);
      playTone(580, 364, 0.05, 0.18, 1, true);
      break;
    case 'pet':
      playTone(390, 230, 0.048, 0.19, 0, true);
      playTone(340, 480, 0.027, 0.24, 0.17);
      break;
    case 'paddle':
      playTone(320, 1300, 0.23, 0.46, 0, true);
      playTone(520, 170, 0.09, 0.23, 0.25, true);
      break;
    case 'cast':
      playTone(720, 5500, 0.26, 0.72, 0, true);
      playTone(2400, 420, 0.03, 0.56);
      break;
    case 'perfect':
      playTone(659, 659, 0.075, 0.32, 0);
      playTone(987, 987, 0.085, 0.46, 0.07);
      playTone(1318, 1318, 0.07, 0.62, 0.14);
      break;
    case 'shake':
      playTone(1450, 2900, 0.08, 0.14, 0, true);
      playTone(880, 1240, 0.055, 0.16, 0.02);
      break;
    case 'water':
      playTone(960, 4100, 0.42, 0.54, 0, true);
      playTone(390, 97, 0.12, 0.24);
      for (let i = 0; i < 6; i++) {
        playTone(400 + Math.random() * 400, 1060, 0.03, 0.1, 0.04 * i);
      }
      break;
    case 'bite':
      playSfx('water');
      playTone(932, 932, 0.14, 0.9);
      playTone(1397, 1397, 0.089, 1.4, 0.13);
      break;
    case 'caught':
      for (let i = 0; i < 4; i++) {
        const f = 440 * [1, 1.25, 1.5, 2][i];
        playTone(f, f, 0.082, 1.7, 0.18 * i);
      }
      break;
    case 'door':
      playTone(192, 63, 0.19, 0.32);
      playTone(940, 380, 0.11, 0.42, 0, true);
      break;
    case 'wood':
      playTone(145, 52, 0.148, 0.23);
      playTone(720, 310, 0.128, 0.18, 0, true);
      break;
    case 'stone':
      playTone(2000, 685, 0.125, 0.19, 0, true);
      playTone(150, 56, 0.07, 0.1);
      break;
    case 'grass':
      playTone(2800, 760, 0.095, 0.32, 0, true);
      playTone(446, 150, 0.13, 0.22, 0.07, true);
      break;
    default:
      playTone(650, 387, 0.057, 0.125);
  }
}

let wildlifeTimer = 2;
let reelClickTimer = 0;
let surgeSplashTimer = 0;

export function updateAmbientAudio(dt, indoors, bankDist, atmosphere, fishing) {
  if (!ctx) return;
  const { t, light, rain, fog, wind } = atmosphere;
  const targets = [
    (0.085 + 0.025 * Math.sin(t * 0.63)) * wind * (indoors ? 0.32 : 1),
    (0.066 + 0.042 * Math.sin(t * 1.51)) * Math.exp(-Math.max(0, bankDist) * 0.31) * (indoors ? 0.18 : 1),
    rain * (indoors ? 0.045 : 0.115),
    rain * (indoors ? 0.18 : 0.018),
    indoors ? 0.16 : 0
  ];
  const now = ctx.currentTime;
  ambientGains.forEach((g, idx) => {
    g.gain.setTargetAtTime(targets[idx] * channelGain(idx === 2 || idx === 3 ? 'weather' : 'nature'), now, 0.26);
  });

  if ((wildlifeTimer -= dt) < 0) {
    wildlifeTimer =
      (3 + Math.random() * 8) *
      (1 + rain * 0.7 + fog * 0.34) *
      (1 - Math.max(0, 1 - Math.abs(atmosphere.solar - 6) / 2) * 0.38);
    const amp = 0.034 * Math.max(0.1, 1 - 0.8 * rain - 0.4 * fog) * (0.7 + atmosphere.warmth * 0.5) * (indoors ? 0.23 : 1);
    const baseFreq = 1750 + Math.random() * 1100;
    if (light > 0.36) {
      for (let i = 0; i < 3; i++) {
        playTone(baseFreq, baseFreq * 1.44, amp, 0.19, i * 0.31, false, 'nature');
        playTone(baseFreq * 1.4, baseFreq * 0.89, amp * 0.85, 0.19, i * 0.31 + 0.088, false, 'nature');
      }
    } else {
      for (let i = 0; i < 6; i++) {
        playTone(4100, 4280, amp * 0.4, 0.086, 0.116 * i, false, 'nature');
      }
    }
  }

  if (Math.random() < dt * 10 && indoors) {
    playTone(1400, 460, 0.05, 0.066, 0, true);
  }
  if (Math.random() < dt * 18 * rain) {
    playTone(indoors ? 930 : 3700, 640, 0.046, 0.109, 0, true, 'weather');
  }
  if ((reelClickTimer -= dt) < 0 && (fishing.phase === 'retrieve' || (fishing.phase === 'fight' && fishing.onTarget))) {
    reelClickTimer = 0.071;
    playTone(1160, 590, 0.04, 0.06);
    playTone(3600, 1000, 0.09, 0.06, 0, true);
  }
  if ((surgeSplashTimer -= dt) < 0 && fishing.phase === 'fight' && fishing.surge > 0.07) {
    surgeSplashTimer = 0.46;
    playTone(1900, 710, 0.26, 0.51, 0, true);
  }
}

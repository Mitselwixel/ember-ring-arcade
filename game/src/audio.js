// WebAudio synthesis only — no audio files, no network. Every sound is an
// oscillator or a filtered noise burst. The AudioContext is created/resumed
// on the first user gesture (autoplay rule); screenshots stay silent.
let ctx = null;
let master = null;
let muted = false;
let musicTimer = null;
let musicStep = 0;

// Bassline: 8-step loop, quiet sawtooth + a soft pad underneath.
const BASSLINE = [55, 0, 55, 65.41, 55, 0, 49, 58.27]; // A1, rest, A1, C2, A1, rest, G1, A#1

export function ensureAudio() {
  if (typeof window === 'undefined') return;
  try {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.5;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') void ctx.resume();
  } catch { /* audio is best-effort; the game must never crash without it */ }
}

export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}
export function isMuted() { return muted; }

function tone({ freq = 440, freqEnd = null, dur = 0.1, type = 'square', vol = 0.2, when = 0 }) {
  if (!ctx || !master || muted) return;
  const t0 = ctx.currentTime + when;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (freqEnd !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(1, freqEnd), t0 + dur);
  g.gain.setValueAtTime(vol, t0);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  osc.connect(g); g.connect(master);
  osc.start(t0); osc.stop(t0 + dur + 0.02);
}

function noiseBurst({ dur = 0.2, vol = 0.25, freq = 1200 }) {
  if (!ctx || !master || muted) return;
  const t0 = ctx.currentTime;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass'; filter.frequency.value = freq;
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, t0);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  src.connect(filter); filter.connect(g); g.connect(master);
  src.start(t0);
}

export function sfx(name) {
  if (!ctx) return;
  switch (name) {
    case 'shoot':   tone({ freq: 880, freqEnd: 520, dur: 0.06, type: 'square', vol: 0.08 }); break;
    case 'explode': noiseBurst({ dur: 0.22, vol: 0.28, freq: 900 }); tone({ freq: 160, freqEnd: 40, dur: 0.25, type: 'sawtooth', vol: 0.15 }); break;
    case 'coreHit': tone({ freq: 90, freqEnd: 45, dur: 0.3, type: 'sine', vol: 0.4 }); break;
    case 'playerHit': tone({ freq: 220, freqEnd: 60, dur: 0.35, type: 'sawtooth', vol: 0.25 }); noiseBurst({ dur: 0.15, vol: 0.2, freq: 700 }); break;
    case 'powerup': [523, 659, 784, 1047].forEach((f, i) => tone({ freq: f, dur: 0.09, type: 'triangle', vol: 0.16, when: i * 0.07 })); break;
    case 'nova':    tone({ freq: 1200, freqEnd: 60, dur: 0.7, type: 'sawtooth', vol: 0.3 }); noiseBurst({ dur: 0.5, vol: 0.2, freq: 2400 }); break;
    case 'waveClear': [392, 523, 659].forEach((f, i) => tone({ freq: f, dur: 0.12, type: 'triangle', vol: 0.18, when: i * 0.09 })); break;
    case 'boss':    tone({ freq: 65, freqEnd: 130, dur: 0.5, type: 'sawtooth', vol: 0.25 }); break;
    case 'gameover': [392, 311, 233].forEach((f, i) => tone({ freq: f, dur: 0.3, type: 'triangle', vol: 0.2, when: i * 0.25 })); break;
    case 'extraLife': [659, 880, 1319].forEach((f, i) => tone({ freq: f, dur: 0.1, type: 'square', vol: 0.12, when: i * 0.06 })); break;
    case 'dash':    noiseBurst({ dur: 0.12, vol: 0.12, freq: 3000 }); break;
    default: break;
  }
}

export function startMusic() {
  if (!ctx || musicTimer) return;
  musicTimer = setInterval(() => {
    if (muted || !ctx) return;
    const f = BASSLINE[musicStep % BASSLINE.length];
    musicStep++;
    if (f > 0) tone({ freq: f, dur: 0.22, type: 'sawtooth', vol: 0.05 });
    if (musicStep % 8 === 1) tone({ freq: 220, dur: 1.6, type: 'sine', vol: 0.03 });
  }, 240);
}

export function stopMusic() {
  if (musicTimer) { clearInterval(musicTimer); musicTimer = null; }
}

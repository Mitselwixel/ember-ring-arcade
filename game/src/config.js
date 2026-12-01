// Ember Ring — all tuning in one place. The rebuild worker changes tuning
// ONLY here, so a balance tweak never means hunting numbers across modules.
export const W = 960;
export const H = 540;

export const CORE = { x: W / 2, y: H / 2, r: 34, hp: 100 };

export const PLAYER = {
  r: 14,
  speed: 270,          // px/s
  accel: 2400,
  friction: 6.5,       // exponential damping per second
  fireInterval: 0.16,  // s between shots
  bulletSpeed: 620,
  bulletDamage: 1,
  dashSpeed: 780,
  dashTime: 0.16,      // s
  dashCooldown: 1.5,   // s
  invulnTime: 1.2,     // s after a hit
  respawnSafeR: 120,   // respawn ring radius from the core
};

export const COLORS = {
  bg: '#050814',
  star: '#8FA3C8',
  nebulaOrange: 'rgba(255,122,26,0.10)',
  nebulaCyan: 'rgba(34,211,238,0.08)',
  nebulaMagenta: 'rgba(244,114,182,0.06)',
  core: '#FF9F1C',
  coreHot: '#FFD166',
  coreHurt: '#FF5C5C',
  player: '#22D3EE',
  playerFlame: '#F97316',
  bullet: '#7DD3FC',
  enemyBullet: '#F472B6',
  drifter: '#FB923C',
  darter: '#FACC15',
  splitter: '#A78BFA',
  mini: '#C4B5FD',
  bulwark: '#94A3B8',
  orbiter: '#34D399',
  boss: '#EF4444',
  popup: '#FDE68A',
  hudLabel: '#9FB3C8',
  hudValue: '#FFFFFF',
  hudCyan: '#22D3EE',
  panel: 'rgba(8,12,28,0.55)',
  nova: '#F472B6',
};

export const ENEMIES = {
  drifter:  { hp: 1, speed: 55,  score: 100, coreDamage: 5,  r: 14 },
  darter:   { hp: 1, speed: 115, score: 150, coreDamage: 5,  r: 11 },
  splitter: { hp: 2, speed: 45,  score: 200, coreDamage: 8,  r: 18 },
  mini:     { hp: 1, speed: 130, score: 50,  coreDamage: 3,  r: 8 },
  bulwark:  { hp: 4, speed: 32,  score: 300, coreDamage: 12, r: 20 },
  orbiter:  { hp: 2, speed: 70,  score: 250, coreDamage: 5,  r: 13 },
  boss:     { hp: 40, speed: 26, score: 1000, coreDamage: 20, r: 44 },
};

// Which enemy types may appear in a wave (unlocked gradually).
export function waveComposition(wave) {
  const types = ['drifter'];
  if (wave >= 2) types.push('darter');
  if (wave >= 3) types.push('splitter');
  if (wave >= 4) types.push('bulwark');
  if (wave >= 5) types.push('orbiter');
  return types;
}

// How many enemies a wave holds (boss extra on every 5th wave).
export function waveCount(wave) { return 8 + 4 * wave; }

// Spawn interval in seconds: 1.1s on wave 1 down to 0.35s from wave 10.
export function spawnInterval(wave) {
  return Math.max(0.35, 1.1 - 0.075 * (wave - 1));
}

// Enemy speed grows 8% per wave.
export function waveSpeedMul(wave) { return 1 + 0.08 * (wave - 1); }

// Boss hp: 40 + 20 per boss index (boss #1 on wave 5, #2 on wave 10, ...).
export function bossHp(bossIndex) { return 40 + 20 * bossIndex; }

export const COMBO_LADDER = [1, 2, 3, 4, 6, 8];
export const COMBO_WINDOW = 2.5; // s: a kill inside this window steps the combo up

export const POWERUPS = {
  rapid:   { label: 'RAPID FIRE',  color: '#FACC15', duration: 8 },
  spread:  { label: 'SPREAD SHOT', color: '#22D3EE', duration: 10 },
  shield:  { label: 'SHIELD',      color: '#60A5FA', duration: Infinity },
  cache:   { label: 'EMBER CACHE', color: '#FB923C', duration: 0 },
  life:    { label: '1UP',         color: '#34D399', duration: 0 },
};
export const POWERUP_DROP_CHANCE = 0.12;
export const POWERUP_LIFE = 8; // s before a dropped power-up blinks out

export const NOVA = { start: 1, max: 3, damage: 3, radius: 9999 };
export const LIVES_START = 3;
export const LIVES_MAX = 5;
export const EXTRA_LIFE_EVERY = 10000; // score points
export const WAVE_CLEAR_BONUS = (wave) => 250 * wave;
export const BOSS_NOVA_REWARD = 1;

export const BULLET = { r: 4, life: 1.4 };
export const ENEMY_BULLET = { r: 6, speed: 110 };

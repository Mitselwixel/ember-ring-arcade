// Ember Ring world: entities, spawning, collisions, waves, score, combo,
// power-ups, nova bombs and the Ember Warden boss. Pure simulation — no
// drawing here (render.js) and no DOM except localStorage for the best score.
import {
  W, H, CORE, PLAYER, ENEMIES, COMBO_LADDER, COMBO_WINDOW, POWERUPS,
  POWERUP_DROP_CHANCE, POWERUP_LIFE, NOVA, LIVES_START, LIVES_MAX,
  EXTRA_LIFE_EVERY, WAVE_CLEAR_BONUS, BOSS_NOVA_REWARD, BULLET,
  ENEMY_BULLET, waveComposition, waveCount, spawnInterval, waveSpeedMul, bossHp,
} from './config.js';
import { makeRand } from './random.js';

export const TAU = Math.PI * 2;

export function bestScore() {
  try { return Number(window.localStorage.getItem('ember-ring-best') || 0) || 0; } catch { return 0; }
}
function saveBest(score) {
  try { window.localStorage.setItem('ember-ring-best', String(score)); } catch { /* ignore */ }
}

export function newGame(seed) {
  const rand = makeRand(seed >>> 0 || 1);
  const world = {
    seed,
    rand,
    time: 0,
    state: 'menu', // menu | playing | waveclear | paused | gameover
    prevState: 'playing',
    player: {
      x: CORE.x, y: CORE.y + 150, vx: 0, vy: 0, angle: -Math.PI / 2,
      r: PLAYER.r,
      lives: LIVES_START, invuln: 0, dashCd: 0, dashTime: 0, dashX: 0, dashY: 0,
      fireCd: 0, shield: false, trail: [],
    },
    core: { hp: CORE.hp },
    bullets: [],
    enemies: [],
    enemyBullets: [],
    particles: [],
    powerups: [],
    popups: [],
    floaters: [], // decorative menu drifters
    score: 0,
    best: bestScore(),
    combo: { mult: 1, step: 0, timer: 0 },
    wave: 0,
    spawnQueue: 0,
    spawnTimer: 0,
    spawnedThisWave: 0,
    boss: null,
    bossIndex: 0,
    novaStock: NOVA.start,
    powerTimers: { rapid: 0, spread: 0 }, // remaining seconds
    banner: null, // {title, sub, t, dur}
    waveClearTimer: 0,
    gameOverAt: 0,
    kills: 0,
    nextExtraLifeAt: EXTRA_LIFE_EVERY,
    shake: 0,
    flash: 0,
    stats: { shotsFired: 0, hits: 0 },
    muted: false,
  };
  seedFloaters(world);
  return world;
}

// A few slow drifters behind the menu so the title screen is alive.
function seedFloaters(world) {
  for (let i = 0; i < 7; i++) {
    const a = world.rand.angle();
    const r = world.rand.range(150, 320);
    world.floaters.push({
      x: CORE.x + Math.cos(a) * r, y: CORE.y + Math.sin(a) * r,
      type: world.rand.pick(['drifter', 'darter', 'splitter']),
      angle: world.rand.angle(), spin: world.rand.range(-0.6, 0.6),
      speed: world.rand.range(8, 22),
    });
  }
}

export function startGame(world) {
  world.state = 'playing';
  world.score = 0;
  world.kills = 0;
  world.wave = 0;
  world.combo = { mult: 1, step: 0, timer: 0 };
  world.core.hp = CORE.hp;
  world.player.lives = LIVES_START;
  world.player.x = CORE.x; world.player.y = CORE.y + 150;
  world.player.vx = 0; world.player.vy = 0;
  world.player.invuln = 0; world.player.shield = false;
  world.novaStock = NOVA.start;
  world.powerTimers = { rapid: 0, spread: 0 };
  world.bullets = []; world.enemies = []; world.enemyBullets = [];
  world.particles = []; world.powerups = []; world.popups = [];
  world.nextExtraLifeAt = EXTRA_LIFE_EVERY;
  world.boss = null; world.bossIndex = 0;
  startWave(world, 1);
}

export function startWave(world, n) {
  world.wave = n;
  world.spawnQueue = waveCount(n);
  world.spawnedThisWave = 0;
  world.spawnTimer = 0.6;
  world.state = 'playing';
  if (n % 5 === 0) {
    world.bossIndex++;
    spawnBoss(world);
  }
  setBanner(world, `WAVE ${n}`, n % 5 === 0
    ? 'the Ember Warden approaches'
    : `${waveCount(n)} hostiles inbound — defend the Core`);
}

function setBanner(world, title, sub, dur = 2.5) {
  world.banner = { title, sub, t: 0, dur };
}

function spawnBoss(world) {
  const a = world.rand.angle();
  const boss = {
    type: 'boss', hp: bossHp(world.bossIndex), maxHp: bossHp(world.bossIndex),
    x: CORE.x + Math.cos(a) * 420, y: CORE.y + Math.sin(a) * 300,
    vx: 0, vy: 0, r: ENEMIES.boss.r, speed: ENEMIES.boss.speed,
    angle: 0, spin: 0.4, fireTimer: 2.0, spiral: 0, flash: 0, hitNova: false,
  };
  world.enemies.push(boss);
  world.boss = boss;
}

export function spawnEnemy(world, type) {
  // Spawn on an edge, at least 220px from the player.
  let x, y, tries = 0;
  do {
    const edge = world.rand.int(0, 3);
    if (edge === 0) { x = world.rand.range(20, W - 20); y = -24; }
    else if (edge === 1) { x = world.rand.range(20, W - 20); y = H + 24; }
    else if (edge === 2) { x = -24; y = world.rand.range(20, H - 20); }
    else { x = W + 24; y = world.rand.range(20, H - 20); }
    tries++;
  } while (tries < 8 && Math.hypot(x - world.player.x, y - world.player.y) < 220);
  const def = ENEMIES[type];
  const e = {
    type, hp: def.hp, maxHp: def.hp,
    x, y, vx: 0, vy: 0, r: def.r,
    speed: def.speed * waveSpeedMul(world.wave) * world.rand.range(0.9, 1.1),
    angle: world.rand.angle(), spin: world.rand.range(-1.2, 1.2),
    zigPhase: world.rand.range(0, TAU), zigSpeed: world.rand.range(2.2, 3.4),
    orbitR: world.rand.range(120, 165), orbitDir: world.rand.chance(0.5) ? 1 : -1,
    orbitA: world.rand.angle(), fireTimer: world.rand.range(1.2, 2.4),
    flash: 0, cracked: false, hitNova: false, wobble: world.rand.range(0, TAU),
  };
  world.enemies.push(e);
  world.spawnedThisWave++;
}

// --- scoring ---------------------------------------------------------------

function addScore(world, base, x, y, showPopup = true) {
  const gained = base * world.combo.mult;
  world.score += gained;
  if (showPopup) world.popups.push({ x, y, text: `+${gained}${world.combo.mult > 1 ? ' ×' + world.combo.mult : ''}`, t: 0, dur: 0.8 });
  if (world.score >= world.nextExtraLifeAt) {
    world.nextExtraLifeAt += EXTRA_LIFE_EVERY;
    if (world.player.lives < LIVES_MAX) {
      world.player.lives++;
      setBanner(world, 'EXTRA LIFE!', 'the Ember rewards you', 1.6);
      return 'extraLife';
    }
  }
  return null;
}

function registerKill(world) {
  world.kills++;
  world.combo.timer = COMBO_WINDOW;
  if (world.combo.step < COMBO_LADDER.length - 1) {
    world.combo.step++;
    world.combo.mult = COMBO_LADDER[world.combo.step];
  }
}

// --- combat ----------------------------------------------------------------

export function fireBullet(world) {
  const p = world.player;
  const n = world.powerTimers.spread > 0 ? 3 : 1;
  const base = p.angle;
  const spread = n === 3 ? [-0.16, 0, 0.16] : [0];
  for (const off of spread) {
    const a = base + off;
    world.bullets.push({
      x: p.x + Math.cos(a) * (p.r + 6), y: p.y + Math.sin(a) * (p.r + 6),
      vx: Math.cos(a) * PLAYER.bulletSpeed, vy: Math.sin(a) * PLAYER.bulletSpeed,
      r: BULLET.r, life: BULLET.life, damage: PLAYER.bulletDamage,
    });
  }
  world.stats.shotsFired++;
}

export function fireNova(world) {
  if (world.novaStock <= 0 || world.state !== 'playing') return false;
  world.novaStock--;
  world.flash = 0.35;
  world.shake = 10;
  burst(world, CORE.x, CORE.y, '#F472B6', 60, 420);
  // Nova clears the screen: every enemy takes NOVA.damage; Bulwark (hp 4)
  // survives one nova at 1 hp, exactly as the spec promises.
  for (const e of [...world.enemies]) {
    damageEnemy(world, e, NOVA.damage, true);
  }
  world.enemyBullets = [];
  return true;
}

function burst(world, x, y, color, count, speed) {
  for (let i = 0; i < count; i++) {
    const a = world.rand.angle();
    const s = world.rand.range(speed * 0.25, speed);
    world.particles.push({
      x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s,
      t: 0, dur: world.rand.range(0.3, 0.8), color,
      size: world.rand.range(1.5, 4), drag: 2.2,
    });
  }
}

function damageEnemy(world, e, dmg, byNova = false) {
  if (e.hp <= 0) return;
  if (e.type === 'bulwark' && !e.cracked && !byNova) {
    // Armour: the first bullet only cracks it (white flash, no hp lost).
    e.cracked = true;
    e.flash = 0.25;
    return;
  }
  e.hp -= dmg;
  e.flash = 0.12;
  if (e.hp <= 0) killEnemy(world, e);
}

function killEnemy(world, e) {
  e.hp = 0;
  registerKill(world);
  const def = ENEMIES[e.type];
  const sfxName = addScore(world, def.score, e.x, e.y);
  if (sfxName) world.pendingSfx = sfxName;
  burst(world, e.x, e.y, colorOf(e.type), e.type === 'boss' ? 90 : 22, e.type === 'boss' ? 520 : 300);
  world.shake = Math.max(world.shake, e.type === 'boss' ? 12 : 3);
  world.pendingSfx = world.pendingSfx || 'explode';
  if (e.type === 'splitter') {
    // Splits into 2 fast minis that keep hunting the core.
    for (let i = 0; i < 2; i++) {
      const a = world.rand.angle();
      world.enemies.push({
        type: 'mini', hp: 1, maxHp: 1,
        x: e.x + Math.cos(a) * 16, y: e.y + Math.sin(a) * 16,
        vx: 0, vy: 0, r: ENEMIES.mini.r,
        speed: ENEMIES.mini.speed * waveSpeedMul(world.wave),
        angle: world.rand.angle(), spin: 2, zigPhase: 0, zigSpeed: 0,
        orbitR: 0, orbitDir: 1, orbitA: 0, fireTimer: 0, flash: 0,
        cracked: false, hitNova: false, wobble: 0,
      });
    }
  }
  if (e.type === 'boss') {
    world.boss = null;
    world.novaStock = Math.min(NOVA.max, world.novaStock + BOSS_NOVA_REWARD);
    setBanner(world, 'WARDEN DOWN', `+1000 — nova restocked to ×${world.novaStock}`, 2.2);
    world.pendingSfx = 'bossDown';
    burst(world, e.x, e.y, '#FFD166', 60, 480);
  }
  // Power-up drop (~12%).
  if (e.type !== 'mini' && world.rand.chance(POWERUP_DROP_CHANCE)) {
    const kinds = ['rapid', 'spread', 'shield', 'cache', 'life'];
    world.powerups.push({
      kind: world.rand.pick(kinds), x: e.x, y: e.y,
      vx: world.rand.range(-14, 14), vy: world.rand.range(-14, 14),
      t: 0, life: POWERUP_LIFE,
    });
  }
}

export function colorOf(type) {
  return {
    drifter: '#FB923C', darter: '#FACC15', splitter: '#A78BFA', mini: '#C4B5FD',
    bulwark: '#94A3B8', orbiter: '#34D399', boss: '#EF4444',
  }[type] || '#FFFFFF';
}

function damageCore(world, amount) {
  if (world.player.shield) {
    world.player.shield = false;
    world.popups.push({ x: CORE.x, y: CORE.y - 60, text: 'SHIELD!', t: 0, dur: 0.9 });
    return;
  }
  world.core.hp = Math.max(0, world.core.hp - amount);
  world.flash = 0.25;
  world.shake = Math.max(world.shake, 6);
  world.pendingSfx = 'coreHit';
  burst(world, CORE.x, CORE.y, '#FF5C5C', 18, 260);
  if (world.core.hp <= 0) gameOver(world);
}

function hitPlayer(world) {
  const p = world.player;
  if (p.invuln > 0 || world.state !== 'playing') return;
  if (p.shield) {
    p.shield = false;
    p.invuln = 1.0;
    world.popups.push({ x: p.x, y: p.y - 24, text: 'SHIELD!', t: 0, dur: 0.9 });
    return;
  }
  p.lives--;
  p.invuln = PLAYER.invulnTime;
  world.shake = 9;
  world.flash = 0.3;
  burst(world, p.x, p.y, '#22D3EE', 30, 340);
  world.pendingSfx = 'playerHit';
  if (p.lives <= 0) { gameOver(world); return; }
  // Respawn near the core, clear of enemies.
  const a = world.rand.angle();
  p.x = CORE.x + Math.cos(a) * PLAYER.respawnSafeR;
  p.y = CORE.y + Math.sin(a) * PLAYER.respawnSafeR;
  p.vx = 0; p.vy = 0;
}

export function gameOver(world) {
  if (world.state === 'gameover') return;
  world.state = 'gameover';
  world.gameOverAt = world.time;
  if (world.score > world.best) { world.best = world.score; saveBest(world.score); }
  world.pendingSfx = 'gameover';
  burst(world, CORE.x, CORE.y, '#FF9F1C', 80, 460);
}

// --- per-frame update ------------------------------------------------------

function updatePlayer(world, dt, input) {
  const p = world.player;
  const ax = input.axis();
  p.angle = Math.atan2(input.mouseY - p.y, input.mouseX - p.x);
  if (p.dashTime > 0) {
    p.dashTime -= dt;
    p.vx = p.dashX * PLAYER.dashSpeed;
    p.vy = p.dashY * PLAYER.dashSpeed;
    if (world.rand.chance(0.6)) {
      world.particles.push({ x: p.x, y: p.y, vx: 0, vy: 0, t: 0, dur: 0.25, color: '#22D3EE', size: 9, drag: 0, afterimage: true, angle: p.angle });
    }
  } else {
    p.vx += ax.x * PLAYER.accel * dt;
    p.vy += ax.y * PLAYER.accel * dt;
    const damp = Math.exp(-PLAYER.friction * dt);
    p.vx *= damp; p.vy *= damp;
    const sp = Math.hypot(p.vx, p.vy);
    if (sp > PLAYER.speed) { p.vx = (p.vx / sp) * PLAYER.speed; p.vy = (p.vy / sp) * PLAYER.speed; }
  }
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  // Soft arena bounds with a small bounce.
  const m = 18;
  if (p.x < m) { p.x = m; p.vx = Math.abs(p.vx) * 0.4; }
  if (p.x > W - m) { p.x = W - m; p.vx = -Math.abs(p.vx) * 0.4; }
  if (p.y < m) { p.y = m; p.vy = Math.abs(p.vy) * 0.4; }
  if (p.y > H - m) { p.y = H - m; p.vy = -Math.abs(p.vy) * 0.4; }
  // The core has a safe radius: the ship is pushed gently out of it.
  const dc = Math.hypot(p.x - CORE.x, p.y - CORE.y);
  const minD = CORE.r + p.r + 6;
  if (dc < minD && dc > 0.01) {
    const push = (minD - dc);
    p.x += ((p.x - CORE.x) / dc) * push;
    p.y += ((p.y - CORE.y) / dc) * push;
  }
  // Dash (Shift, held): burst of speed with a 1.5s cooldown.
  if (p.dashCd > 0) p.dashCd -= dt;
  if (input.keys.has('shift') && p.dashCd <= 0 && p.dashTime <= 0 && (ax.x !== 0 || ax.y !== 0)) {
    p.dashTime = PLAYER.dashTime;
    p.dashCd = PLAYER.dashCooldown;
    const len = Math.hypot(ax.x, ax.y) || 1;
    p.dashX = ax.x / len; p.dashY = ax.y / len;
    world.pendingSfx = 'dash';
  }
  if (p.invuln > 0) p.invuln -= dt;
  // Firing (hold left mouse): auto-fire while held.
  p.fireCd -= dt;
  const interval = world.powerTimers.rapid > 0 ? PLAYER.fireInterval / 2 : PLAYER.fireInterval;
  if (input.mouseDown && p.fireCd <= 0) {
    fireBullet(world);
    p.fireCd = interval;
    world.pendingSfx = world.pendingSfx || 'shoot';
  }
  // Nova (Space or right-click).
  if (input.consume(' ') || input.consume('nova')) fireNova(world);
  // Power-up timers.
  for (const k of ['rapid', 'spread']) if (world.powerTimers[k] > 0) world.powerTimers[k] -= dt;
  // Afterimage trail.
  p.trail.push({ x: p.x, y: p.y, angle: p.angle, t: 0 });
  if (p.trail.length > 10) p.trail.shift();
  for (const t of p.trail) t.t += dt;
}

function updateEnemies(world, dt) {
  const cx = CORE.x, cy = CORE.y;
  for (const e of world.enemies) {
    if (e.flash > 0) e.flash -= dt;
    const dx = cx - e.x, dy = cy - e.y;
    const dist = Math.hypot(dx, dy) || 1;
    const nx = dx / dist, ny = dy / dist;
    if (e.type === 'darter') {
      // Zig-zag toward the core.
      e.zigPhase += e.zigSpeed * dt;
      const px = -ny * Math.sin(e.zigPhase) * 0.9;
      const py = nx * Math.sin(e.zigPhase) * 0.9;
      e.vx = (nx + px) * e.speed; e.vy = (ny + py) * e.speed;
      e.angle = Math.atan2(e.vy, e.vx);
    } else if (e.type === 'orbiter') {
      // Circle the core at ~140px, shooting slow bullets at the player.
      e.orbitA += (e.speed / e.orbitR) * e.orbitDir * dt;
      const tx = cx + Math.cos(e.orbitA) * e.orbitR;
      const ty = cy + Math.sin(e.orbitA) * e.orbitR;
      e.x += (tx - e.x) * Math.min(1, 3 * dt);
      e.y += (ty - e.y) * Math.min(1, 3 * dt);
      e.angle += dt * 1.5;
      e.fireTimer -= dt;
      if (e.fireTimer <= 0 && dist > 60) {
        e.fireTimer = 2.4;
        const pa = Math.atan2(world.player.y - e.y, world.player.x - e.x);
        world.enemyBullets.push({
          x: e.x, y: e.y,
          vx: Math.cos(pa) * ENEMY_BULLET.speed, vy: Math.sin(pa) * ENEMY_BULLET.speed,
          r: ENEMY_BULLET.r, life: 6,
        });
      }
    } else if (e.type === 'boss') {
      // Slow hover toward a ring ~200px from the core, radial fire.
      const targetR = 200;
      const want = dist > targetR + 20 ? 1 : dist < targetR - 20 ? -1 : 0;
      e.vx = nx * e.speed * want + -ny * 14;
      e.vy = ny * e.speed * want + nx * 14;
      e.x += e.vx * dt; e.y += e.vy * dt;
      e.angle += e.spin * dt;
      e.fireTimer -= dt;
      if (e.fireTimer <= 0) {
        e.fireTimer = 2.2;
        const n = 8;
        const enraged = e.hp < e.maxHp * 0.3;
        for (let i = 0; i < n; i++) {
          const a = (i / n) * TAU + (enraged ? e.spiral : 0);
          world.enemyBullets.push({
            x: e.x, y: e.y,
            vx: Math.cos(a) * ENEMY_BULLET.speed, vy: Math.sin(a) * ENEMY_BULLET.speed,
            r: ENEMY_BULLET.r, life: 6,
          });
        }
        if (enraged) e.spiral += 0.5;
      }
    } else {
      // Drifter / splitter / mini / bulwark: straight at the core.
      e.wobble += dt * 2;
      const wob = Math.sin(e.wobble) * 0.12;
      e.vx = (nx + -ny * wob) * e.speed;
      e.vy = (ny + nx * wob) * e.speed;
      e.angle += e.spin * dt;
    }
    if (e.type !== 'orbiter' && e.type !== 'boss') { e.x += e.vx * dt; e.y += e.vy * dt; }
    // Reached the core: damage it and explode.
    if (dist < CORE.r + e.r * 0.6) {
      const def = ENEMIES[e.type];
      if (e.type === 'boss') { e.hp = Math.max(1, e.hp - 5); } // boss bumps, does not die on the core
      else e.hp = 0;
      burst(world, e.x, e.y, colorOf(e.type), 14, 220);
      damageCore(world, def.coreDamage);
      if (e.type === 'boss') { e.x = cx + nx * (CORE.r + e.r + 30); e.y = cy + ny * (CORE.r + e.r + 30); }
    }
  }
  world.enemies = world.enemies.filter((e) => e.hp > 0);
}

function updateBullets(world, dt) {
  for (const b of world.bullets) {
    b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
    for (const e of world.enemies) {
      if (e.hp <= 0) continue;
      const rr = e.r + b.r;
      if ((b.x - e.x) ** 2 + (b.y - e.y) ** 2 < rr * rr) {
        b.life = 0;
        world.stats.hits++;
        damageEnemy(world, e, b.damage);
        world.particles.push({ x: b.x, y: b.y, vx: 0, vy: 0, t: 0, dur: 0.15, color: '#FFFFFF', size: 5, drag: 0, spark: true });
        break;
      }
    }
  }
  world.bullets = world.bullets.filter((b) => b.life > 0 && b.x > -20 && b.x < W + 20 && b.y > -20 && b.y < H + 20);
  for (const b of world.enemyBullets) {
    b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
    const p = world.player;
    const rr = p.r * 0.8 + b.r;
    if (world.state === 'playing' && p.invuln <= 0 && (b.x - p.x) ** 2 + (b.y - p.y) ** 2 < rr * rr) {
      b.life = 0;
      hitPlayer(world);
    }
    const cd = Math.hypot(b.x - CORE.x, b.y - CORE.y);
    if (cd < CORE.r + b.r) { b.life = 0; damageCore(world, 3); }
  }
  world.enemyBullets = world.enemyBullets.filter((b) => b.life > 0 && b.x > -30 && b.x < W + 30 && b.y > -30 && b.y < H + 30);
}

function updateCollisions(world) {
  const p = world.player;
  if (world.state !== 'playing') return;
  for (const e of world.enemies) {
    if (e.hp <= 0) continue;
    const rr = e.r + p.r * 0.85;
    if ((e.x - p.x) ** 2 + (e.y - p.y) ** 2 < rr * rr) {
      if (p.invuln <= 0) {
        hitPlayer(world);
        // The enemy that rammed the player is knocked back, not killed.
        const d = Math.hypot(e.x - p.x, e.y - p.y) || 1;
        e.x = p.x + ((e.x - p.x) / d) * (rr + 10);
        e.y = p.y + ((e.y - p.y) / d) * (rr + 10);
      }
    }
  }
  for (const pu of world.powerups) {
    const rr = 22 + p.r;
    if ((pu.x - p.x) ** 2 + (pu.y - p.y) ** 2 < rr * rr) {
      pu.t = 999; // consumed
      applyPowerup(world, pu.kind);
    }
  }
  world.powerups = world.powerups.filter((pu) => pu.t < pu.life);
}

function applyPowerup(world, kind) {
  const p = world.player;
  const label = POWERUPS[kind].label;
  if (kind === 'rapid') world.powerTimers.rapid = POWERUPS.rapid.duration;
  else if (kind === 'spread') world.powerTimers.spread = POWERUPS.spread.duration;
  else if (kind === 'shield') p.shield = true;
  else if (kind === 'cache') addScore(world, 500, p.x, p.y - 20, true);
  else if (kind === 'life') { if (p.lives < LIVES_MAX) p.lives++; }
  world.popups.push({ x: p.x, y: p.y - 30, text: label, t: 0, dur: 1.1 });
  world.pendingSfx = 'powerup';
  burst(world, p.x, p.y, POWERUPS[kind].color, 16, 200);
}

function updateSpawning(world, dt) {
  if (world.spawnQueue <= 0) return;
  world.spawnTimer -= dt;
  if (world.spawnTimer > 0) return;
  world.spawnTimer = spawnInterval(world.wave);
  const types = waveComposition(world.wave);
  // Later waves spawn several at once.
  const burstN = world.wave >= 6 ? 2 : 1;
  for (let i = 0; i < burstN && world.spawnQueue > 0; i++) {
    // Weight toward the basic type early, harder types later.
    const weights = types.map((t) => (t === 'drifter' ? 3 : t === 'darter' ? 2 : 1));
    const total = weights.reduce((a, b) => a + b, 0);
    let roll = world.rand.next() * total;
    let type = types[0];
    for (let j = 0; j < types.length; j++) { roll -= weights[j]; if (roll <= 0) { type = types[j]; break; } }
    spawnEnemy(world, type);
    world.spawnQueue--;
  }
}

function updateFx(world, dt) {
  for (const pt of world.particles) {
    pt.t += dt;
    pt.x += pt.vx * dt; pt.y += pt.vy * dt;
    const damp = Math.exp(-(pt.drag || 0) * dt);
    pt.vx *= damp; pt.vy *= damp;
  }
  world.particles = world.particles.filter((pt) => pt.t < pt.dur);
  for (const pp of world.popups) { pp.t += dt; pp.y -= 26 * dt; }
  world.popups = world.popups.filter((pp) => pp.t < pp.dur);
  for (const pu of world.powerups) {
    pu.t += dt;
    pu.x += pu.vx * dt; pu.y += pu.vy * dt;
    if (pu.x < 20 || pu.x > W - 20) pu.vx *= -1;
    if (pu.y < 20 || pu.y > H - 20) pu.vy *= -1;
  }
  if (world.banner) {
    world.banner.t += dt;
    if (world.banner.t >= world.banner.dur) world.banner = null;
  }
  if (world.shake > 0) world.shake = Math.max(0, world.shake - dt * 30);
  if (world.flash > 0) world.flash -= dt;
  // Combo timer drains; expiry resets the multiplier.
  if (world.combo.timer > 0) {
    world.combo.timer -= dt;
    if (world.combo.timer <= 0) { world.combo.step = 0; world.combo.mult = 1; }
  }
  // Menu drifters keep floating behind the title.
  for (const f of world.floaters) {
    f.angle += f.spin * dt;
    f.x += Math.cos(f.angle) * f.speed * dt;
    f.y += Math.sin(f.angle) * f.speed * dt;
    const d = Math.hypot(f.x - CORE.x, f.y - CORE.y);
    if (d > 340 || d < 90) f.angle += Math.PI;
  }
}

// --- main step -------------------------------------------------------------

export function update(world, dt, input) {
  world.time += dt;
  world.pendingSfx = null;
  if (world.state === 'menu' || world.state === 'gameover') {
    updateFx(world, dt);
    return world.pendingSfx;
  }
  if (world.state === 'paused') return null;
  if (world.state === 'waveclear') {
    updateFx(world, dt);
    world.waveClearTimer -= dt;
    updatePlayer(world, dt, input); // ship may still drift between waves
    if (world.waveClearTimer <= 0) startWave(world, world.wave + 1);
    return world.pendingSfx;
  }
  // playing
  updatePlayer(world, dt, input);
  updateSpawning(world, dt);
  updateEnemies(world, dt);
  updateBullets(world, dt);
  updateCollisions(world);
  updateFx(world, dt);
  if (world.state !== 'playing') return world.pendingSfx;
  // Wave cleared: no enemies left, nothing queued, no boss alive.
  if (world.spawnQueue <= 0 && world.enemies.length === 0 && !world.boss) {
    const bonus = WAVE_CLEAR_BONUS(world.wave);
    world.score += bonus;
    world.popups.push({ x: CORE.x, y: CORE.y - 80, text: `WAVE BONUS +${bonus}`, t: 0, dur: 1.4 });
    world.pendingSfx = 'waveClear';
    world.state = 'waveclear';
    world.waveClearTimer = 2.2;
    setBanner(world, `WAVE ${world.wave} CLEAR`, `bonus +${bonus} — next wave incoming`, 2.0);
  }
  return world.pendingSfx;
}

// How many hostiles are still on the board (HUD "ENEMIES LEFT").
export function enemiesLeft(world) {
  return world.enemies.length + world.spawnQueue;
}

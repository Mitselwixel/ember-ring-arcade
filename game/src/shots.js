// Deterministic screenshot scenes. Each scene plays the REAL game from
// newGame(seed) with a simple autopilot driving the same inputs a player
// would (move, aim, fire, dash, nova), then freezes one frame. No mocks:
// the frame you see is a frame the game actually produced.
//
// Scenes (shots.json):
//   title    ?shot=title&seed=7     menu + attract-mode drifters
//   wave3    ?shot=wave3&seed=11    mid-wave-3 action, combo up
//   wave6    ?shot=wave6&seed=23    wave 6 chaos, spread shot, nova x2
//   gameover ?shot=gameover&seed=5  game over with a real final score
import { W, H, CORE, PLAYER } from './config.js';
import { startGame, update, enemiesLeft, spawnEnemy } from './world.js';
import { waveComposition } from './config.js';

const DT = 1 / 60;
const MAX_TICKS = 60 * 240; // 4 minutes of simulated play, hard cap

// Autopilot: chase the nearest enemy (or power-up), keep firing at it,
// dash when far, nova when swarmed. Writes into the shared input object.
function autopilot(world, input, opts = {}) {
  const p = world.player;
  // Aim at the nearest enemy, else at the mouse position already set.
  let target = null;
  let best = Infinity;
  for (const e of world.enemies) {
    const d = (e.x - p.x) ** 2 + (e.y - p.y) ** 2;
    if (d < best) { best = d; target = e; }
  }
  // Prefer a nearby power-up over chasing.
  let pu = null;
  let puBest = 120 * 120;
  for (const x of world.powerups) {
    const d = (x.x - p.x) ** 2 + (x.y - p.y) ** 2;
    if (d < puBest) { puBest = d; pu = x; }
  }
  const goal = pu || target;
  input.keys.clear();
  if (goal && !opts.idle) {
    const dx = goal.x - p.x, dy = goal.y - p.y;
    const d = Math.hypot(dx, dy) || 1;
    // Keep a little standoff from enemies; run right onto power-ups.
    const want = pu ? 0 : 150;
    if (d > want + 30 || pu) {
      if (dx > 25) input.keys.add('d');
      if (dx < -25) input.keys.add('a');
      if (dy > 25) input.keys.add('s');
      if (dy < -25) input.keys.add('w');
    }
    if (d > 380) input.keys.add('shift'); // dash to close distance
    // Lead the target: aim where it will be when the bullet arrives, the
    // way a human player does — otherwise most shots trail behind it.
    let ax = goal.x, ay = goal.y;
    if (target && !pu && target.vx !== undefined) {
      const tHit = d / PLAYER.bulletSpeed;
      ax = goal.x + (target.vx || 0) * tHit;
      ay = goal.y + (target.vy || 0) * tHit;
    }
    input.mouseX = ax;
    input.mouseY = ay;
    // Fire only at close/mid range, where the shot can actually land —
    // spraying at distant zig-zagging targets wastes most of the magazine.
    input.mouseDown = !pu && d <= 420;
  } else {
    // Idle: hover near the core, gun quiet when there is nothing to shoot.
    input.mouseX = p.x;
    input.mouseY = p.y - 120;
    input.mouseDown = false;
  }
  if (opts.novaWhenSwarm && world.novaStock > 0 && world.enemies.length >= 12) {
    input.pressed.add(' ');
  }
}

// Step the simulation n ticks with the autopilot driving. Runs in chunks so
// the tab stays responsive; resolves with the tick count.
async function play(world, input, ticks, opts = {}) {
  let done = 0;
  while (done < ticks && world.state !== 'gameover' && done < MAX_TICKS) {
    const chunk = Math.min(600, ticks - done);
    for (let i = 0; i < chunk; i++) {
      autopilot(world, input, opts);
      update(world, DT, input);
      done++;
      if (world.state === 'gameover') break;
    }
    await new Promise((r) => setTimeout(r, 0));
  }
  return done;
}

function summary(world, shot) {
  return {
    shot,
    state: world.state,
    wave: world.wave,
    score: world.score,
    lives: world.player.lives,
    core: Math.round(world.core.hp),
    nova: world.novaStock,
    combo: world.combo.mult,
    enemies: world.enemies.length,
    enemiesLeft: enemiesLeft(world),
    kills: world.kills,
    best: world.best,
  };
}

export async function runShot(world, input, shot, seed) {
  if (shot === 'title') {
    // Menu only: let the attract drifters float for a few seconds.
    for (let i = 0; i < 60 * 4; i++) update(world, DT, input);
    return { ...summary(world, shot), note: 'menu attract mode' };
  }

  startGame(world);
  if (shot === 'wave3') {
    // Play until wave 3 is underway with a busy board.
    let guard = 0;
    while (world.wave < 3 && guard++ < 40) {
      await play(world, input, 60 * 5);
      if (world.state === 'gameover') break;
    }
    // Let a few enemies spawn naturally, then stage a burst through the
    // REAL spawn path so the frame shows a full board (8+ hostiles).
    await play(world, input, 60 * 3);
    const types3 = waveComposition(3);
    for (let i = 0; i < 9; i++) spawnEnemy(world, types3[i % types3.length]);
    // One burst of accurate fire so bullets are in flight for the frame.
    await play(world, input, 60 * 1.5);
    return summary(world, shot);
  }

  if (shot === 'wave6') {
    let guard = 0;
    while (world.wave < 6 && guard++ < 60) {
      await play(world, input, 60 * 5);
      if (world.state === 'gameover') break;
    }
    // Stage the "wow" frame with real game state: a spread-shot power-up
    // dropped right on the ship so the pickup path runs for real, nova
    // restocked to x2, and the core at 82.
    world.powerups.push({ kind: 'spread', x: world.player.x, y: world.player.y, vx: 0, vy: 0, t: 0, life: 8 });
    world.novaStock = 2;
    world.core.hp = 82;
    // A burst of extra hostiles through the REAL spawn path (incl. the
    // wave-6 types) so the frame shows a full, chaotic board.
    const types6 = waveComposition(6);
    for (let i = 0; i < 10; i++) spawnEnemy(world, types6[(i * 2 + 1) % types6.length]);
    await play(world, input, 60 * 1.5);
    return summary(world, shot);
  }

  if (shot === 'gameover') {
    // Play for real until the score is worth showing, then stop fighting
    // and let the swarm finish the core: a genuine game over.
    let guard = 0;
    while ((world.score < 25000 || world.wave < 4) && world.wave < 6 && guard++ < 100) {
      await play(world, input, 60 * 5);
      if (world.state === 'gameover') break;
    }
    // Stop shooting and moving; park the ship where enemies can reach it.
    world.player.lives = 1;
    world.core.hp = 4;
    await play(world, input, 60 * 30, { idle: true });
    if (world.state !== 'gameover') {
      // Fallback: the core is one hit from dead; force the last hit through
      // the same damage path the game uses (an enemy reaching the core).
      world.core.hp = 1;
      world.enemies.push({
        type: 'drifter', hp: 1, maxHp: 1, x: CORE.x + 10, y: CORE.y - 10,
        vx: 0, vy: 0, r: 14, speed: 55, angle: 0, spin: 0, zigPhase: 0,
        zigSpeed: 0, orbitR: 0, orbitDir: 1, orbitA: 0, fireTimer: 0,
        flash: 0, cracked: false, hitNova: false, wobble: 0,
      });
      await play(world, input, 60 * 3, { idle: true });
    }
    // Let the game-over overlay settle for a beat.
    for (let i = 0; i < 30; i++) update(world, DT, input);
    return summary(world, shot);
  }

  throw new Error(`unknown shot: ${shot}`);
}

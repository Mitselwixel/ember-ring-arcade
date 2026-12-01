// Ember Ring bootstrap: canvas setup, requestAnimationFrame loop with a
// clamped dt, the menu | playing | waveclear | paused | gameover state
// machine, and the ?shot= / ?seed= hook that shots.js drives.
import { W, H } from './config.js';
import { newGame, startGame, update, gameOver } from './world.js';
import { draw } from './render.js';
import { createInput } from './input.js';
import { ensureAudio, sfx, startMusic, stopMusic, toggleMute } from './audio.js';
import { runShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed') || (Date.now() % 2147483647)) >>> 0;
const shot = params.get('shot');

const world = newGame(seed);
const input = createInput(canvas);
// Debug hook: lets a play-test re-draw the frozen world on demand.
window.__world = world;
window.__redraw = () => draw(ctx, world);
let last = performance.now();
let shotDone = false;

function handleKeys() {
  if (input.consume('enter') || input.consume('click')) {
    ensureAudio();
    if (world.state === 'menu') { startGame(world); startMusic(); }
    else if (world.state === 'gameover') { startGame(world); startMusic(); }
  }
  if (input.consume('r') && world.state === 'gameover') {
    ensureAudio(); startGame(world); startMusic();
  }
  if (input.consume('p') || input.consume('escape')) {
    if (world.state === 'playing') { world.prevState = 'playing'; world.state = 'paused'; stopMusic(); }
    else if (world.state === 'paused') { world.state = 'playing'; startMusic(); }
  }
  if (input.consume('m')) { world.muted = toggleMute(); }
  // First gesture unlocks audio even mid-game.
  if (input.mouseDown) ensureAudio();
}

function frame(now) {
  const dt = Math.min(1 / 30, Math.max(0, (now - last) / 1000));
  last = now;
  if (!shot) {
    handleKeys();
    const s = update(world, dt, input);
    if (s) sfx(s === 'bossDown' ? 'explode' : s);
    if (world.state === 'gameover') stopMusic();
  }
  draw(ctx, world);
  if (!shot) requestAnimationFrame(frame);
}

// Deterministic screenshot mode: run the scene off the rAF loop, freeze one
// frame, then signal Playwright. The game code is the same code the player
// plays — shots.js only drives the inputs.
if (shot) {
  // Render one menu frame immediately so a failure still shows something.
  draw(ctx, world);
  runShot(world, input, shot, seed).then((summary) => {
    window.__shotSummary = summary;
    draw(ctx, world);
    window.__shotReady = true;
  }).catch((err) => {
    window.__shotError = String(err && err.message || err);
    window.__shotReady = true;
  });
} else {
  requestAnimationFrame(frame);
}

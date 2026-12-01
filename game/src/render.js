// Ember Ring renderer: arena, entities, effects and the HUD (spec §3 —
// score top-center, lives top-left, wave top-right, core bar bottom-center,
// nova bottom-left, active power-ups above it). Canvas API only, no assets.
import { W, H, CORE, COLORS, POWERUPS, NOVA } from './config.js';
import { colorOf, enemiesLeft } from './world.js';

let stars = null;
let starSeed = 0;

function buildStars(seed) {
  // Deterministic starfield from the seed so screenshots are reproducible.
  let a = seed >>> 0;
  const next = () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  stars = [];
  for (let i = 0; i < 130; i++) {
    stars.push({ x: next() * W, y: next() * H, r: 0.5 + next() * 1.4, tw: next() * Math.PI * 2, sp: 0.5 + next() * 1.5 });
  }
}

function text(ctx, str, x, y, size, color, align = 'center', weight = 800, font = '"Arial Black", "Segoe UI", system-ui, sans-serif') {
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

function outlinedText(ctx, str, x, y, size, color, align = 'center', weight = 800) {
  ctx.font = `${weight} ${size}px "Arial Black", "Segoe UI", system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(3,6,18,0.85)';
  ctx.strokeText(str, x, y);
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = COLORS.panel;
  ctx.fillRect(x, y, w, h);
}

function drawBackground(ctx, world, t) {
  ctx.fillStyle = COLORS.bg;
  ctx.fillRect(0, 0, W, H);
  // Nebula washes: orange around the core, cyan and magenta at the corners.
  let g = ctx.createRadialGradient(CORE.x, CORE.y, 20, CORE.x, CORE.y, 320);
  g.addColorStop(0, COLORS.nebulaOrange);
  g.addColorStop(1, 'rgba(255,122,26,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  g = ctx.createRadialGradient(120, 80, 10, 120, 80, 260);
  g.addColorStop(0, COLORS.nebulaCyan);
  g.addColorStop(1, 'rgba(34,211,238,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  g = ctx.createRadialGradient(860, 470, 10, 860, 470, 240);
  g.addColorStop(0, COLORS.nebulaMagenta);
  g.addColorStop(1, 'rgba(244,114,182,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  // Stars.
  if (!stars || starSeed !== world.seed) { starSeed = world.seed; buildStars(world.seed); }
  for (const s of stars) {
    const a = 0.35 + 0.45 * (0.5 + 0.5 * Math.sin(t * s.sp + s.tw));
    ctx.globalAlpha = a;
    ctx.fillStyle = COLORS.star;
    ctx.fillRect(s.x, s.y, s.r, s.r);
  }
  ctx.globalAlpha = 1;
  // Faint arena grid.
  ctx.strokeStyle = 'rgba(143,163,200,0.07)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 60; x < W; x += 60) { ctx.moveTo(x, 0); ctx.lineTo(x, H); }
  for (let y = 60; y < H; y += 60) { ctx.moveTo(0, y); ctx.lineTo(W, y); }
  ctx.stroke();
  // Orbit rings around the core.
  for (const [r, dash] of [[86, [4, 10]], [150, [2, 14]]]) {
    ctx.strokeStyle = 'rgba(255,159,28,0.28)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash(dash);
    ctx.beginPath();
    ctx.arc(CORE.x, CORE.y, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  // Arena border.
  ctx.strokeStyle = 'rgba(143,163,200,0.25)';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, W - 2, H - 2);
}

function drawCore(ctx, world, t) {
  const hpFrac = world.core.hp / 100;
  const pulse = 1 + 0.08 * Math.sin(t * 3.2);
  const r = CORE.r * pulse;
  const low = hpFrac < 0.3;
  const blink = low ? (Math.sin(t * 10) > 0 ? 1 : 0.55) : 1;
  // Glow.
  const g = ctx.createRadialGradient(CORE.x, CORE.y, 4, CORE.x, CORE.y, r * 3.2);
  const hot = low ? COLORS.coreHurt : COLORS.core;
  g.addColorStop(0, hot);
  g.addColorStop(0.35, 'rgba(255,159,28,0.35)');
  g.addColorStop(1, 'rgba(255,159,28,0)');
  ctx.globalAlpha = blink;
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(CORE.x, CORE.y, r * 3.2, 0, Math.PI * 2); ctx.fill();
  // Crystal: a faceted ember diamond.
  ctx.globalAlpha = 1;
  ctx.save();
  ctx.translate(CORE.x, CORE.y);
  ctx.rotate(Math.sin(t * 0.7) * 0.08);
  const grad = ctx.createLinearGradient(0, -r, 0, r);
  grad.addColorStop(0, COLORS.coreHot);
  grad.addColorStop(0.55, low ? '#FF7A5C' : COLORS.core);
  grad.addColorStop(1, '#C2410C');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(0, -r); ctx.lineTo(r * 0.72, 0); ctx.lineTo(0, r); ctx.lineTo(-r * 0.72, 0);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // Inner facet lines.
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, -r); ctx.lineTo(0, r);
  ctx.moveTo(-r * 0.72, 0); ctx.lineTo(r * 0.72, 0);
  ctx.stroke();
  // Cracks when the core is hurt.
  if (hpFrac < 0.6) {
    ctx.strokeStyle = 'rgba(20,5,5,0.7)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-r * 0.3, -r * 0.5); ctx.lineTo(-r * 0.1, 0); ctx.lineTo(-r * 0.4, r * 0.5);
    ctx.moveTo(r * 0.35, -r * 0.4); ctx.lineTo(r * 0.15, r * 0.1); ctx.lineTo(r * 0.45, r * 0.55);
    ctx.stroke();
  }
  ctx.restore();
  // Low-integrity alarm: pulsing red vignette.
  if (low && world.state === 'playing') {
    ctx.strokeStyle = `rgba(255,92,92,${0.25 + 0.2 * Math.sin(t * 6)})`;
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, W - 6, H - 6);
  }
}

function drawShip(ctx, world, t) {
  const p = world.player;
  if (world.state === 'gameover') return;
  // Blink while invulnerable.
  if (p.invuln > 0 && Math.floor(t * 14) % 2 === 0) return;
  // Afterimage trail.
  for (const tr of p.trail) {
    const a = Math.max(0, 0.22 - tr.t * 0.9);
    if (a <= 0) continue;
    ctx.save();
    ctx.globalAlpha = a;
    ctx.translate(tr.x, tr.y);
    ctx.rotate(tr.angle);
    ctx.fillStyle = COLORS.player;
    ctx.beginPath(); ctx.moveTo(16, 0); ctx.lineTo(-10, -9); ctx.lineTo(-5, 0); ctx.lineTo(-10, 9); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.angle);
  // Engine flame.
  const flame = 8 + Math.sin(t * 40) * 3 + Math.hypot(p.vx, p.vy) * 0.02;
  const fg = ctx.createLinearGradient(-10, 0, -10 - flame, 0);
  fg.addColorStop(0, '#FDE68A');
  fg.addColorStop(1, 'rgba(249,115,22,0)');
  ctx.fillStyle = fg;
  ctx.beginPath(); ctx.moveTo(-10, -4); ctx.lineTo(-10 - flame, 0); ctx.lineTo(-10, 4); ctx.closePath(); ctx.fill();
  // Hull: a sleek arrow.
  ctx.fillStyle = COLORS.player;
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(17, 0); ctx.lineTo(-11, -10); ctx.lineTo(-6, 0); ctx.lineTo(-11, 10);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  // Cockpit.
  ctx.fillStyle = '#E0F2FE';
  ctx.beginPath(); ctx.arc(4, 0, 3.5, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  // Shield ring.
  if (p.shield) {
    ctx.strokeStyle = 'rgba(96,165,250,0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r + 8 + Math.sin(t * 5) * 1.5, 0, Math.PI * 2); ctx.stroke();
  }
  // Dash cooldown pip under the ship.
  if (p.dashCd > 0) {
    const f = 1 - p.dashCd / 1.5;
    ctx.fillStyle = 'rgba(34,211,238,0.5)';
    ctx.fillRect(p.x - 12, p.y + p.r + 6, 24 * f, 2.5);
  }
}

function drawEnemy(ctx, e, t) {
  const col = colorOf(e.type);
  ctx.save();
  ctx.translate(e.x, e.y);
  const flash = e.flash > 0;
  ctx.fillStyle = flash ? '#FFFFFF' : col;
  ctx.strokeStyle = flash ? '#FFFFFF' : 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 1.5;
  switch (e.type) {
    case 'drifter': {
      ctx.rotate(e.angle);
      ctx.beginPath(); ctx.moveTo(e.r, 0); ctx.lineTo(-e.r * 0.8, -e.r * 0.8); ctx.lineTo(-e.r * 0.4, 0); ctx.lineTo(-e.r * 0.8, e.r * 0.8); ctx.closePath(); ctx.fill(); ctx.stroke();
      break;
    }
    case 'darter': {
      ctx.rotate(e.angle);
      ctx.beginPath(); ctx.moveTo(e.r + 4, 0); ctx.lineTo(-e.r, -5); ctx.lineTo(-e.r * 0.4, 0); ctx.lineTo(-e.r, 5); ctx.closePath(); ctx.fill(); ctx.stroke();
      break;
    }
    case 'splitter': {
      ctx.rotate(e.angle);
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const px = Math.cos(a) * e.r, py = Math.sin(a) * e.r;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(5,8,20,0.8)';
      ctx.beginPath(); ctx.arc(0, 0, e.r * 0.4, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'mini': {
      ctx.rotate(e.angle);
      ctx.beginPath(); ctx.moveTo(e.r, 0); ctx.lineTo(-e.r, -e.r * 0.7); ctx.lineTo(-e.r, e.r * 0.7); ctx.closePath(); ctx.fill(); ctx.stroke();
      break;
    }
    case 'bulwark': {
      ctx.rotate(e.angle * 0.4);
      ctx.fillRect(-e.r * 0.8, -e.r * 0.8, e.r * 1.6, e.r * 1.6);
      ctx.strokeRect(-e.r * 0.8, -e.r * 0.8, e.r * 1.6, e.r * 1.6);
      if (e.cracked) {
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-e.r * 0.5, -e.r * 0.5); ctx.lineTo(0, 0); ctx.lineTo(e.r * 0.5, -e.r * 0.3);
        ctx.moveTo(0, 0); ctx.lineTo(-e.r * 0.2, e.r * 0.6);
        ctx.stroke();
      } else {
        ctx.fillStyle = 'rgba(5,8,20,0.55)';
        ctx.beginPath(); ctx.arc(0, 0, e.r * 0.35, 0, Math.PI * 2); ctx.fill();
      }
      break;
    }
    case 'orbiter': {
      ctx.rotate(e.angle);
      ctx.beginPath(); ctx.arc(0, 0, e.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0, e.r * 0.5, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = 'rgba(5,8,20,0.85)';
      ctx.beginPath(); ctx.arc(0, 0, e.r * 0.22, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'boss': {
      // Ember Warden: big spiked ring with a burning heart.
      ctx.rotate(e.angle);
      ctx.beginPath();
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const rr = i % 2 === 0 ? e.r : e.r * 0.72;
        const px = Math.cos(a) * rr, py = Math.sin(a) * rr;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#FFD166';
      ctx.beginPath(); ctx.arc(0, 0, e.r * 0.34 + Math.sin(t * 6) * 2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#7F1D1D';
      ctx.beginPath(); ctx.arc(0, 0, e.r * 0.16, 0, Math.PI * 2); ctx.fill();
      break;
    }
    default: break;
  }
  ctx.restore();
  // HP bar for tough enemies.
  if (e.maxHp > 2 && e.hp < e.maxHp) {
    const w = e.r * 2;
    ctx.fillStyle = 'rgba(5,8,20,0.7)';
    ctx.fillRect(e.x - w / 2, e.y - e.r - 10, w, 4);
    ctx.fillStyle = e.type === 'boss' ? '#EF4444' : '#FACC15';
    ctx.fillRect(e.x - w / 2, e.y - e.r - 10, w * (e.hp / e.maxHp), 4);
  }
}

function drawPowerup(ctx, pu, t) {
  const def = POWERUPS[pu.kind];
  const blink = pu.t > pu.life - 2 && Math.floor(t * 8) % 2 === 0;
  if (blink) return;
  const bob = Math.sin(t * 4 + pu.x) * 2;
  ctx.save();
  ctx.translate(pu.x, pu.y + bob);
  ctx.globalAlpha = 0.9;
  ctx.fillStyle = def.color;
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(0, 0, 12, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#050814';
  ctx.font = '800 13px "Arial Black", sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const glyph = { rapid: '⚡', spread: '⋔', shield: '◉', cache: '◆', life: '♥' }[pu.kind];
  ctx.fillText(glyph, 0, 1);
  ctx.restore();
}

function drawHud(ctx, world) {
  const p = world.player;
  // --- Score, top center, on a dark panel with an orange underline.
  // The panel covers the combo readout too, so no enemy ever shows
  // through behind the score or the combo text.
  panel(ctx, W / 2 - 110, 8, 220, 70);
  ctx.fillStyle = COLORS.core;
  ctx.fillRect(W / 2 - 110, 50, 220, 2);
  text(ctx, 'S C O R E', W / 2, 24, 11, COLORS.hudLabel, 'center', 800, 'monospace');
  outlinedText(ctx, String(world.score).padStart(6, '0'), W / 2, 46, 26, COLORS.hudValue);
  // --- Combo bar just under the score.
  if (world.combo.mult > 1 && world.combo.timer > 0) {
    const frac = world.combo.timer / 2.5;
    ctx.fillStyle = 'rgba(34,211,238,0.25)';
    ctx.fillRect(W / 2 - 70, 56, 140, 4);
    ctx.fillStyle = COLORS.hudCyan;
    ctx.fillRect(W / 2 - 70, 56, 140 * frac, 4);
    outlinedText(ctx, `×${world.combo.mult} COMBO`, W / 2, 72, 11, COLORS.hudCyan);
  }
  // --- Lives, top left, as icons + an explicit count.
  panel(ctx, 10, 8, 180, 30);
  for (let i = 0; i < Math.min(p.lives, 5); i++) {
    const x = 26 + i * 18;
    ctx.fillStyle = COLORS.core;
    ctx.beginPath(); ctx.moveTo(x + 6, 16); ctx.lineTo(x - 4, 12); ctx.lineTo(x - 4, 28); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 1; ctx.stroke();
  }
  text(ctx, `LIVES ×${p.lives}`, 112, 30, 13, COLORS.hudValue, 'left', 800, 'monospace');
  // --- Wave, top right.
  panel(ctx, W - 160, 8, 150, 44);
  text(ctx, 'WAVE', W - 24, 24, 11, COLORS.hudCyan, 'right', 800, 'monospace');
  outlinedText(ctx, String(world.wave), W - 24, 46, 26, COLORS.hudValue, 'right');
  panel(ctx, W - 160, 54, 150, 18);
  text(ctx, `ENEMIES LEFT ${enemiesLeft(world)}`, W - 24, 66, 11, COLORS.hudLabel, 'right', 800, 'monospace');
  // --- Core integrity bar, bottom center.
  const bw = 260, bx = W / 2 - bw / 2, by = H - 28;
  panel(ctx, bx - 52, by - 6, bw + 104, 22);
  text(ctx, 'CORE', bx - 10, by + 9, 11, COLORS.hudValue, 'right', 800, 'monospace');
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 1;
  ctx.strokeRect(bx, by, bw, 10);
  const frac = world.core.hp / 100;
  const coreCol = frac > 0.5 ? '#34D399' : frac > 0.3 ? '#FACC15' : '#EF4444';
  ctx.fillStyle = coreCol;
  ctx.fillRect(bx + 1, by + 1, (bw - 2) * frac, 8);
  text(ctx, `${Math.ceil(world.core.hp)}`, bx + bw + 10, by + 9, 11, COLORS.hudValue, 'left', 800, 'monospace');
  // --- Nova stock, bottom left.
  panel(ctx, 10, H - 34, 190, 26);
  for (let i = 0; i < NOVA.max; i++) {
    const x = 24 + i * 20;
    ctx.fillStyle = i < world.novaStock ? COLORS.nova : 'rgba(100,116,139,0.6)';
    ctx.beginPath();
    ctx.moveTo(x, H - 28); ctx.lineTo(x + 3, H - 20); ctx.lineTo(x + 10, H - 20);
    ctx.lineTo(x + 5, H - 14); ctx.lineTo(x + 7, H - 7); ctx.lineTo(x, H - 11);
    ctx.lineTo(x - 7, H - 7); ctx.lineTo(x - 5, H - 14); ctx.lineTo(x - 10, H - 20);
    ctx.lineTo(x - 3, H - 20);
    ctx.closePath(); ctx.fill();
  }
  text(ctx, world.novaStock > 0 ? `NOVA ×${world.novaStock} [SPACE]` : 'NOVA ×0 (empty)', 78, H - 12, 12, world.novaStock > 0 ? COLORS.nova : '#64748B', 'left', 800, 'monospace');
  // --- Active power-ups, above the nova row.
  let py = H - 46;
  for (const kind of ['rapid', 'spread']) {
    if (world.powerTimers[kind] > 0) {
      const def = POWERUPS[kind];
      const dur = def.duration;
      panel(ctx, 10, py - 14, 170, 20);
      ctx.fillStyle = def.color;
      ctx.beginPath(); ctx.arc(22, py - 4, 6, 0, Math.PI * 2); ctx.fill();
      text(ctx, def.label, 34, py, 11, COLORS.hudValue, 'left', 800, 'monospace');
      ctx.fillStyle = 'rgba(255,255,255,0.25)';
      ctx.fillRect(120, py - 8, 52, 5);
      ctx.fillStyle = def.color;
      ctx.fillRect(120, py - 8, 52 * (world.powerTimers[kind] / dur), 5);
      py -= 24;
    }
  }
  if (p.shield) {
    panel(ctx, 10, py - 14, 170, 20);
    ctx.fillStyle = '#60A5FA';
    ctx.beginPath(); ctx.arc(22, py - 4, 6, 0, Math.PI * 2); ctx.fill();
    text(ctx, 'SHIELD', 34, py, 11, COLORS.hudValue, 'left', 800, 'monospace');
  }
  // --- Mute / pause hint, bottom right (on a panel so it stays readable).
  panel(ctx, W - 140, H - 26, 130, 18);
  text(ctx, 'P pause · M mute', W - 14, H - 12, 10, '#64748B', 'right', 600, 'monospace');
  if (world.muted) text(ctx, '🔇 MUTED', W - 14, H - 30, 10, '#64748B', 'right', 800, 'monospace');
}

function drawBanner(ctx, world) {
  const b = world.banner;
  if (!b) return;
  const a = Math.min(1, b.t * 4) * Math.min(1, (b.dur - b.t) * 2);
  ctx.save();
  ctx.globalAlpha = Math.max(0, a);
  outlinedText(ctx, b.title, W / 2, 205, 44, '#FFFFFF');
  text(ctx, b.sub, W / 2, 232, 15, COLORS.hudCyan, 'center', 700);
  ctx.restore();
}

function drawPopups(ctx, world) {
  for (const pp of world.popups) {
    const a = 1 - pp.t / pp.dur;
    ctx.globalAlpha = a;
    outlinedText(ctx, pp.text, pp.x, pp.y, 14, COLORS.popup);
  }
  ctx.globalAlpha = 1;
}

function drawMenu(ctx, world, t) {
  // Attract mode: drifters float behind the title.
  for (const f of world.floaters) {
    ctx.save();
    ctx.translate(f.x, f.y);
    ctx.rotate(f.angle);
    ctx.globalAlpha = 0.7;
    ctx.fillStyle = colorOf(f.type);
    ctx.beginPath(); ctx.moveTo(14, 0); ctx.lineTo(-11, -11); ctx.lineTo(-5, 0); ctx.lineTo(-11, 11); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  ctx.globalAlpha = 1;
  // Title block on a dark veil so the text always reads.
  ctx.fillStyle = 'rgba(5,8,20,0.55)';
  ctx.fillRect(0, 96, W, 300);
  outlinedText(ctx, 'EMBER RING', W / 2, 178, 64, '#FF9F1C');
  text(ctx, 'DEFEND THE CORE · SURVIVE THE WAVES', W / 2, 210, 15, COLORS.hudCyan, 'center', 800, 'monospace');
  text(ctx, 'WASD move · mouse aim · hold click to fire', W / 2, 252, 14, COLORS.hudValue, 'center', 600);
  text(ctx, 'SHIFT dash · SPACE nova bomb · P pause · M mute', W / 2, 276, 14, COLORS.hudValue, 'center', 600);
  text(ctx, 'Enemies that reach the Core hurt it. Lose all lives — or the Core — and it is over.', W / 2, 300, 12, COLORS.hudLabel, 'center', 600);
  const blink = 0.65 + 0.35 * Math.sin(t * 4);
  ctx.globalAlpha = blink;
  outlinedText(ctx, 'CLICK OR PRESS ENTER TO START', W / 2, 352, 20, '#FFFFFF');
  ctx.globalAlpha = 1;
  if (world.best > 0) text(ctx, `BEST  ${world.best.toLocaleString('en-US')}`, W / 2, 386, 14, COLORS.popup, 'center', 800, 'monospace');
}

function drawPaused(ctx, world) {
  ctx.fillStyle = 'rgba(5,8,20,0.72)';
  ctx.fillRect(0, 0, W, H);
  outlinedText(ctx, 'PAUSED', W / 2, 250, 48, '#FFFFFF');
  text(ctx, 'press P to resume', W / 2, 286, 15, COLORS.hudCyan, 'center', 700);
}

function drawGameOver(ctx, world) {
  ctx.fillStyle = 'rgba(5,8,20,0.88)';
  ctx.fillRect(0, 0, W, H);
  outlinedText(ctx, 'GAME OVER', W / 2, 150, 56, '#FF5C5C');
  text(ctx, 'FINAL SCORE', W / 2, 205, 13, COLORS.hudLabel, 'center', 800, 'monospace');
  outlinedText(ctx, world.score.toLocaleString('en-US'), W / 2, 252, 40, '#FFFFFF');
  text(ctx, `WAVE REACHED  ${world.wave}`, W / 2, 296, 16, COLORS.hudValue, 'center', 800, 'monospace');
  text(ctx, `BEST  ${world.best.toLocaleString('en-US')}`, W / 2, 322, 16, COLORS.popup, 'center', 800, 'monospace');
  text(ctx, `KILLS  ${world.kills}   ·   ACCURACY  ${world.stats.shotsFired ? Math.round((100 * world.stats.hits) / world.stats.shotsFired) : 0}%`, W / 2, 348, 13, COLORS.hudLabel, 'center', 700, 'monospace');
  const blink = 0.65 + 0.35 * Math.sin(world.time * 4);
  ctx.globalAlpha = blink;
  text(ctx, 'Press R to retry — or click to play again', W / 2, 396, 14, COLORS.hudValue, 'center', 700);
  ctx.globalAlpha = 1;
  text(ctx, 'WASD move · mouse aim · click fire · SHIFT dash · SPACE nova', W / 2, 430, 11, '#64748B', 'center', 600);
}

export function draw(ctx, world) {
  const t = world.time;
  ctx.save();
  if (world.shake > 0) {
    ctx.translate((Math.random() - 0.5) * world.shake, (Math.random() - 0.5) * world.shake);
  }
  drawBackground(ctx, world, t);
  drawCore(ctx, world, t);
  for (const pu of world.powerups) drawPowerup(ctx, pu, t);
  for (const e of world.enemies) drawEnemy(ctx, e, t);
  // Enemy bullets (magenta, always dodgeable).
  for (const b of world.enemyBullets) {
    ctx.fillStyle = '#F472B6';
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  // Player bullets.
  for (const b of world.bullets) {
    ctx.strokeStyle = COLORS.bullet;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(b.x - b.vx * 0.02, b.y - b.vy * 0.02);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath(); ctx.arc(b.x, b.y, 2, 0, Math.PI * 2); ctx.fill();
  }
  // Particles.
  for (const pt of world.particles) {
    const a = 1 - pt.t / pt.dur;
    ctx.globalAlpha = a;
    ctx.fillStyle = pt.color;
    if (pt.afterimage) {
      ctx.save(); ctx.translate(pt.x, pt.y); ctx.rotate(pt.angle || 0);
      ctx.beginPath(); ctx.moveTo(16, 0); ctx.lineTo(-10, -9); ctx.lineTo(-5, 0); ctx.lineTo(-10, 9); ctx.closePath(); ctx.fill();
      ctx.restore();
    } else {
      ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.size * a, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
  drawShip(ctx, world, t);
  drawPopups(ctx, world);
  if (world.state !== 'menu') drawHud(ctx, world);
  drawBanner(ctx, world);
  if (world.state === 'menu') drawMenu(ctx, world, t);
  if (world.state === 'paused') drawPaused(ctx, world);
  if (world.state === 'gameover') drawGameOver(ctx, world);
  // White flash (nova / core hit).
  if (world.flash > 0) {
    ctx.fillStyle = `rgba(255,255,255,${Math.min(0.5, world.flash)})`;
    ctx.fillRect(0, 0, W, H);
  }
  ctx.restore();
}

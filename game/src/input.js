// Keyboard + mouse state, in canvas coordinates (letterbox-corrected).
// Edge-triggered actions (nova, pause, restart, mute) are consumed once.
import { W, H } from './config.js';

export function createInput(canvas) {
  const keys = new Set();
  const state = {
    keys,
    mouseX: W / 2,
    mouseY: H / 2 - 160,
    mouseDown: false,
    rightDown: false,
    // Edge-triggered flags, set on keydown/mousedown, cleared by consume().
    pressed: new Set(),
    clicked: false,
  };

  function toCanvas(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * W,
      y: ((clientY - rect.top) / rect.height) * H,
    };
  }

  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
    if (!e.repeat) state.pressed.add(k);
    keys.add(k);
  });
  window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  window.addEventListener('blur', () => { keys.clear(); state.mouseDown = false; state.rightDown = false; });

  canvas.addEventListener('mousemove', (e) => {
    const p = toCanvas(e.clientX, e.clientY);
    state.mouseX = p.x; state.mouseY = p.y;
  });
  canvas.addEventListener('mousedown', (e) => {
    const p = toCanvas(e.clientX, e.clientY);
    state.mouseX = p.x; state.mouseY = p.y;
    if (e.button === 0) { state.mouseDown = true; state.clicked = true; }
    if (e.button === 2) { state.rightDown = true; state.pressed.add('nova'); }
  });
  window.addEventListener('mouseup', (e) => {
    if (e.button === 0) state.mouseDown = false;
    if (e.button === 2) state.rightDown = false;
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  state.axis = () => {
    let x = 0, y = 0;
    if (keys.has('a') || keys.has('arrowleft')) x -= 1;
    if (keys.has('d') || keys.has('arrowright')) x += 1;
    if (keys.has('w') || keys.has('arrowup')) y -= 1;
    if (keys.has('s') || keys.has('arrowdown')) y += 1;
    if (x !== 0 && y !== 0) { x *= Math.SQRT1_2; y *= Math.SQRT1_2; }
    return { x, y };
  };
  state.consume = (name) => {
    if (name === 'click') { const v = state.clicked; state.clicked = false; return v; }
    const v = state.pressed.has(name);
    if (v) state.pressed.delete(name);
    return v;
  };
  state.clearPressed = () => { state.pressed.clear(); state.clicked = false; };
  return state;
}

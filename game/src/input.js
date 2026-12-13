// Bannerfall Vale — input: mouse, touch and keyboard, all funnelled into
// tile coordinates and named commands for src/main.js to interpret.

import { COLS, ROWS, TILE } from './data.js';
import { G } from './state.js';

export function attachInput(canvas, handlers) {
  const tileFromEvent = (event) => {
    const rect = canvas.getBoundingClientRect();
    const x = Math.floor((event.clientX - rect.left) / rect.width * COLS);
    const y = Math.floor((event.clientY - rect.top) / rect.height * ROWS);
    return (x >= 0 && y >= 0 && x < COLS && y < ROWS) ? { x, y } : null;
  };

  canvas.addEventListener('pointermove', (event) => {
    const tile = tileFromEvent(event);
    if (tile) handlers.onHover(tile.x, tile.y);
  });
  canvas.addEventListener('pointerdown', (event) => {
    const tile = tileFromEvent(event);
    if (tile) { event.preventDefault(); handlers.onTile(tile.x, tile.y); }
  });
  canvas.addEventListener('pointerleave', () => handlers.onHover(null, null));

  window.addEventListener('keydown', (event) => {
    const k = event.key.toLowerCase();
    const cursor = G.cursor;
    let handled = true;
    if (k === 'arrowleft' || k === 'a') cursor.x = Math.max(0, cursor.x - 1);
    else if (k === 'arrowright' || k === 'd') cursor.x = Math.min(COLS - 1, cursor.x + 1);
    else if (k === 'arrowup' || k === 'w') cursor.y = Math.max(0, cursor.y - 1);
    else if (k === 'arrowdown' || k === 's') cursor.y = Math.min(ROWS - 1, cursor.y + 1);
    else if (k === 'enter' || k === ' ') handlers.onTile(cursor.x, cursor.y);
    else if (k === 'tab') handlers.onCommand('next-unit');
    else if (k === 'e') handlers.onCommand('end-turn');
    else if (k === 'h' || k === '?') handlers.onCommand('help');
    else if (k === 'm') handlers.onCommand('mute');
    else if (k === 'u') handlers.onCommand('undo');
    else if (k === '1') handlers.onCommand('attack');
    else if (k === '2') handlers.onCommand('ability');
    else if (k === '3') handlers.onCommand('wait');
    else if (k === 'escape') handlers.onCommand('cancel');
    else handled = false;
    if (handled) {
      event.preventDefault();
      if (k.startsWith('arrow') || 'wasd'.includes(k)) handlers.onHover(cursor.x, cursor.y, true);
    }
  });
}

// Keep the fixed 1280x720 stage fitted to the window, letterboxed.
export function fitStage() {
  const stage = document.getElementById('stage');
  const scale = Math.min(window.innerWidth / 1280, window.innerHeight / 720);
  stage.style.transform = `scale(${scale})`;
}
window.addEventListener('resize', fitStage);
export { TILE };

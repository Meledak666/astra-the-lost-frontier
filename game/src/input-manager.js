// Input: keyboard state for the rover plus helpers for mouse clicks.
// No input handler mutates game state directly; the loop reads this.

export const keys = {
  up: false,
  down: false,
  left: false,
  right: false,
};

const KEY_MAP = {
  KeyW: 'up',
  ArrowUp: 'up',
  KeyS: 'down',
  ArrowDown: 'down',
  KeyA: 'left',
  ArrowLeft: 'left',
  KeyD: 'right',
  ArrowRight: 'right',
};

export function initInput(onKey) {
  window.addEventListener('keydown', (e) => {
    const dir = KEY_MAP[e.code];
    if (dir) {
      keys[dir] = true;
      e.preventDefault();
    }
    if (onKey) onKey(e);
  });
  window.addEventListener('keyup', (e) => {
    const dir = KEY_MAP[e.code];
    if (dir) keys[dir] = false;
  });
  window.addEventListener('blur', () => {
    keys.up = keys.down = keys.left = keys.right = false;
  });
}

export function roverInput() {
  return { up: keys.up, down: keys.down, left: keys.left, right: keys.right };
}

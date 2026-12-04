// Keyboard and pointer input. Held keys give a steering direction; one-shot presses (start,
// pause, mute) are queued as bit flags and taken once by the loop, so a press between two
// frames is never lost and never counted twice. Holding E scans/collects. Clicking the ground
// sets a drive target and latches scanning on, so a mouse-only player can scan and collect a
// site by clicking near it; steering keys clear the latch.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;

const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const SCAN = new Set(['KeyE', 'KeyF']);
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const MUTE = new Set(['KeyM']);

export function createInput(target, toWorldX) {
  let left = false;
  let right = false;
  let scan = false;
  let scanLatch = false;
  let actions = 0;
  let targetX = null;

  window.addEventListener('keydown', (event) => {
    if (LEFT.has(event.code)) {
      left = true;
      scanLatch = false;
    } else if (RIGHT.has(event.code)) {
      right = true;
      scanLatch = false;
    } else if (SCAN.has(event.code)) scan = true;
    else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (MUTE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_MUTE;
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (LEFT.has(event.code)) left = false;
    else if (RIGHT.has(event.code)) right = false;
    else if (SCAN.has(event.code)) scan = false;
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    left = false;
    right = false;
    scan = false;
  });
  target.addEventListener('pointerdown', (event) => {
    const rect = target.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * 1280;
    targetX = toWorldX(x);
    scanLatch = true;
    actions |= ACTION_CONFIRM;
  });

  return {
    /** -1 for left, 1 for right, 0 for neither or both. */
    direction() {
      return (right ? 1 : 0) - (left ? 1 : 0);
    },
    scanHeld() {
      return scan || scanLatch;
    },
    clearScanLatch() {
      scanLatch = false;
    },
    /** The drive target set by a click, or null; consumed by the caller. */
    takeTarget() {
      const taken = targetX;
      targetX = null;
      return taken;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}

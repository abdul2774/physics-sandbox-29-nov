// Beamworks input: keyboard and pointer. Held keys and the mouse position are
// read every frame; one-shot presses (start, pause, reset, quake, next, clear)
// are queued as bit flags and taken once by the loop, so a press between two
// frames is never lost and never counted twice. A beam is placed by dragging
// from one point to another; every other tool places on a click.

import { FIELD, TOOL_BEAM, TOOL_STEEL, TOOL_BALL, TOOL_CRATE, TOOL_WRECKER, TOOL_ERASE, TOOL_SPRING, TOOL_ROPE, TOOL_WHEEL, TOOL_PIN, TOOL_BOMB } from './config.js';

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESET = 4;
export const ACTION_QUAKE = 8;
export const ACTION_NEXT = 16;
export const ACTION_MUTE = 32;
export const ACTION_CLEAR = 64;
export const ACTION_WIND = 128;
export const ACTION_GRAVITY = 256;
export const ACTION_SLOWMO = 512;

const TOOL_KEYS = {
  Digit1: TOOL_BEAM, KeyB: TOOL_BEAM,
  Digit2: TOOL_STEEL, KeyS: TOOL_STEEL,
  Digit3: TOOL_BALL, KeyC: TOOL_BALL,
  Digit4: TOOL_CRATE, KeyX: TOOL_CRATE,
  Digit5: TOOL_WRECKER, KeyW: TOOL_WRECKER,
  Digit6: TOOL_ERASE, KeyE: TOOL_ERASE,
  Digit7: TOOL_SPRING, KeyV: TOOL_SPRING,
  Digit8: TOOL_ROPE, KeyY: TOOL_ROPE,
  Digit9: TOOL_WHEEL, KeyH: TOOL_WHEEL,
  Digit0: TOOL_PIN, KeyO: TOOL_PIN,
  KeyU: TOOL_BOMB,
};

export function createInput(canvas) {
  let actions = 0;
  let tool = TOOL_BEAM;
  // Queues, not single slots: two fast clicks (or a click and a drag) must
  // both land, and each one keeps the tool that was selected when it happened
  // — reading the current tool a frame later would place the wrong thing.
  const clicks = [];
  const drags = [];

  const mouse = { x: 0, y: 0, inside: false, down: false, dragX: 0, dragY: 0, dragging: false };

  /** Client pixels to logical field pixels, through the renderer's letterbox. */
  function toLogical(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const scale = Math.min(rect.width / FIELD.width, rect.height / FIELD.height);
    const ox = (rect.width - FIELD.width * scale) / 2;
    const oy = (rect.height - FIELD.height * scale) / 2;
    return {
      x: (clientX - rect.left - ox) / scale,
      y: (clientY - rect.top - oy) / scale,
    };
  }

  window.addEventListener('keydown', (event) => {
    if (TOOL_KEYS[event.code]) {
      tool = TOOL_KEYS[event.code];
      event.preventDefault();
      return;
    }
    if (event.code === 'Space' || event.code === 'Enter') {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (event.code === 'KeyP' || event.code === 'Escape') {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (event.code === 'KeyR') {
      if (!event.repeat) actions |= ACTION_RESET;
    } else if (event.code === 'KeyQ') {
      if (!event.repeat) actions |= ACTION_QUAKE;
    } else if (event.code === 'KeyN') {
      if (!event.repeat) actions |= ACTION_NEXT;
    } else if (event.code === 'KeyM') {
      if (!event.repeat) actions |= ACTION_MUTE;
    } else if (event.code === 'KeyF') {
      if (!event.repeat) actions |= ACTION_WIND;
    } else if (event.code === 'KeyG') {
      if (!event.repeat) actions |= ACTION_GRAVITY;
    } else if (event.code === 'KeyT') {
      if (!event.repeat) actions |= ACTION_SLOWMO;
    } else if (event.code === 'Delete' || event.code === 'Backspace') {
      if (!event.repeat) actions |= ACTION_CLEAR;
    } else return;
    event.preventDefault();
  });
  window.addEventListener('blur', () => {
    mouse.down = false;
    mouse.dragging = false;
  });

  canvas.addEventListener('pointerdown', (event) => {
    const p = toLogical(event.clientX, event.clientY);
    mouse.x = p.x;
    mouse.y = p.y;
    mouse.inside = true;
    mouse.down = true;
    mouse.dragX = p.x;
    mouse.dragY = p.y;
    // A beam, spring or rope starts as a drag; every other tool places on the matching click.
    mouse.dragging = tool === TOOL_BEAM || tool === TOOL_STEEL || tool === TOOL_SPRING || tool === TOOL_ROPE;
    event.preventDefault();
  });
  canvas.addEventListener('pointermove', (event) => {
    const p = toLogical(event.clientX, event.clientY);
    mouse.x = p.x;
    mouse.y = p.y;
    mouse.inside = true;
  });
  canvas.addEventListener('pointerup', (event) => {
    const p = toLogical(event.clientX, event.clientY);
    mouse.x = p.x;
    mouse.y = p.y;
    if (!mouse.down) return;
    mouse.down = false;
    if (mouse.dragging) {
      const moved = Math.hypot(p.x - mouse.dragX, p.y - mouse.dragY);
      if (moved > 6) {
        drags.push({ x1: mouse.dragX, y1: mouse.dragY, x2: p.x, y2: p.y, tool });
      } else {
        clicks.push({ x: p.x, y: p.y, tool });
      }
      mouse.dragging = false;
    } else {
      clicks.push({ x: p.x, y: p.y, tool });
    }
  });
  canvas.addEventListener('pointerleave', () => {
    mouse.inside = false;
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  return {
    mouse,
    /** The selected tool right now. */
    get tool() {
      return tool;
    },
    set tool(t) {
      tool = t;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** The next finished beam drag, or null. */
    takeDrag() {
      return drags.shift() ?? null;
    },
    /** The next click, or null. */
    takeClick() {
      return clicks.shift() ?? null;
    },
  };
}

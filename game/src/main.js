// Beamworks boot and the one loop: input is read every frame, the world
// advances in fixed 1/60 s steps (several in a slow frame, none in a fast one),
// and the renderer paints what is there. The game moves between five screens:
// title, play, paused, level clear and level failed.
//
// ?seed=N fixes the scenery and the quake. ?shot=skyline|bridge|tower|collapse|sandbox
// (with &seed=N) stages that scene instead of running the loop, paints it twice
// and sets window.__shotReady for a screenshot.
import { BEST_KEY, FIELD, STEP, TOOL_BEAM, TOOL_STEEL, TOOL_BALL, TOOL_CRATE, TOOL_WRECKER, TOOL_ERASE, TOOL_SPRING, TOOL_ROPE, TOOL_WHEEL, TOOL_PIN, TOOL_BOMB, BEAM } from './config.js';
import { createRandom } from './random.js';
import { createWorld } from './world.js';
import { ACTION_CLEAR, ACTION_CONFIRM, ACTION_GRAVITY, ACTION_MUTE, ACTION_NEXT, ACTION_PAUSE, ACTION_QUAKE, ACTION_RESET, ACTION_SLOWMO, ACTION_WIND, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_DONE, SCREEN_FAILED, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, levelTabAt, toolbarToolAt, chaosBarButtonAt } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

// The playtest hooks into this: the world and the input, live.
window.__beamworks = { world };

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, 0, null, TOOL_BEAM, 0);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  window.__beamworks.input = input;
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let time = 0;

  function announce(message) {
    status.textContent = message;
  }

  function setLevel(index) {
    world.reset(index);
    accumulator = 0;
    if (screen === SCREEN_DONE || screen === SCREEN_FAILED) screen = SCREEN_PLAY;
  }

  function startGame() {
    world.reset(world.state.levelIndex);
    screen = SCREEN_PLAY;
    announce('Playing. Build with the toolbar, Space sends the cart.');
  }

  function applyClick(click) {
    if (click.x < 150) return; // The toolbar owns the left strip; clicks there are handled below.
    const tool = click.tool;
    let result = null;
    if (tool === TOOL_BALL) result = world.placeBall(click.x, click.y);
    else if (tool === TOOL_CRATE) result = world.placeCrate(click.x, click.y);
    else if (tool === TOOL_WRECKER) result = world.placeWrecker(click.x);
    else if (tool === TOOL_WHEEL) result = world.placeWheel(click.x, click.y);
    else if (tool === TOOL_PIN) result = world.placePin(click.x, click.y);
    else if (tool === TOOL_BOMB) result = world.placeBomb(click.x, click.y);
    else if (tool === TOOL_ERASE) result = world.eraseAt(click.x, click.y);
    if (result && result.ok) audio.click();
    else if (result && result.reason) world.say(result.reason, 2);
  }

  function applyDrag(drag) {
    if (drag.x1 < 150) return;
    if (drag.tool === TOOL_SPRING) {
      const result = world.placeSpring(drag.x1, drag.y1, drag.x2, drag.y2);
      if (result.ok) audio.click();
      else world.say(result.reason, 2);
      return;
    }
    if (drag.tool === TOOL_ROPE) {
      const result = world.placeRope(drag.x1, drag.y1, drag.x2, drag.y2);
      if (result.ok) audio.click();
      else world.say(result.reason, 2);
      return;
    }
    const material = drag.tool === TOOL_STEEL ? 'steel' : 'wood';
    const result = world.placeBeam(drag.x1, drag.y1, drag.x2, drag.y2, material);
    if (result.ok) audio.click();
    else world.say(result.reason, 2);
  }

  function handleToolbarClick(x, y) {
    // The chaos bar sits under the HUD: GO, quake, wind, gravity, slow-mo, clear.
    const chaos = chaosBarButtonAt(x, y);
    if (chaos === 'go') {
      if (!world.startTest()) world.say('Already running — build away, or press R to restart!', 2);
      return true;
    }
    if (chaos === 'quake') {
      world.quake();
      audio.rumble();
      return true;
    }
    if (chaos === 'wind') {
      world.cycleWind();
      return true;
    }
    if (chaos === 'gravity') {
      world.toggleGravity();
      return true;
    }
    if (chaos === 'slowmo') {
      world.toggleSlowmo();
      return true;
    }
    if (chaos === 'clear') {
      world.clearParts();
      world.say('Cleared. Fresh ground.', 2);
      return true;
    }
    const tab = levelTabAt(x, y);
    if (tab !== null) {
      setLevel(tab);
      announce(`Level ${tab + 1}.`);
      return true;
    }
    const tool = toolbarToolAt(x, y);
    if (tool) {
      input.tool = tool;
      audio.unlock();
      return true;
    }
    return false;
  }

  function ghostFor() {
    const m = input.mouse;
    if (!m.inside || screen !== SCREEN_PLAY) return null;
    const tool = input.tool;
    if ((tool === TOOL_BEAM || tool === TOOL_STEEL || tool === TOOL_SPRING || tool === TOOL_ROPE) && m.dragging) {
      const len = Math.hypot(m.x - m.dragX, m.y - m.dragY);
      const material = tool === TOOL_STEEL ? 'steel' : 'wood';
      const maxLen = tool === TOOL_ROPE ? 400 : BEAM.maxLength;
      const ok = len >= BEAM.minLength && len <= maxLen
        && world.budgetLeft() >= (tool === TOOL_SPRING || tool === TOOL_ROPE ? 1 : BEAM[material].cost);
      const label = len < BEAM.minLength ? 'too short'
        : len > maxLen ? `too long — ${maxLen} px max`
        : world.budgetLeft() < 1 ? 'budget spent'
        : `${tool === TOOL_SPRING ? 'spring' : tool === TOOL_ROPE ? 'rope' : `${Math.round(len)} px`}`;
      return { kind: 'beam', x1: m.dragX, y1: m.dragY, x2: m.x, y2: m.y, ok, label };
    }
    if (tool === TOOL_BALL) return { kind: 'ball', x: m.x, y: m.y, r: 16 };
    if (tool === TOOL_CRATE) return { kind: 'crate', x: m.x, y: m.y, r: 17 };
    if (tool === TOOL_WRECKER) return { kind: 'wrecker', x: m.x, y: 120, r: 30 };
    if (tool === TOOL_WHEEL) return { kind: 'wheel', x: m.x, y: m.y, r: 20 };
    if (tool === TOOL_PIN) return { kind: 'pin', x: m.x, y: m.y, r: 7 };
    if (tool === TOOL_BOMB) return { kind: 'bomb', x: m.x, y: m.y, r: 16 };
    return null;
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      world.say(muted ? 'Sound off.' : 'Sound on.', 1.5);
    }
    if (actions & ACTION_CONFIRM) {
      audio.unlock();
      if (screen === SCREEN_TITLE) startGame();
      else if (screen === SCREEN_DONE) setLevel((world.state.levelIndex + 1) % 3);
      else if (screen === SCREEN_FAILED) setLevel(world.state.levelIndex);
      else if (screen === SCREEN_PAUSED) screen = SCREEN_PLAY;
      else if (screen === SCREEN_PLAY) world.startTest();
    }
    if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_PLAY) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
    }
    if (actions & ACTION_RESET) {
      if (screen !== SCREEN_TITLE) setLevel(world.state.levelIndex);
    }
    if (actions & ACTION_NEXT) {
      if (screen !== SCREEN_TITLE) setLevel((world.state.levelIndex + 1) % 3);
    }
    if (actions & ACTION_QUAKE) {
      if (screen === SCREEN_PLAY) {
        world.quake();
        audio.rumble();
      }
    }
    if (actions & ACTION_WIND) {
      if (screen === SCREEN_PLAY) world.cycleWind();
    }
    if (actions & ACTION_GRAVITY) {
      if (screen === SCREEN_PLAY) world.toggleGravity();
    }
    if (actions & ACTION_SLOWMO) {
      if (screen === SCREEN_PLAY) world.toggleSlowmo();
    }
    if (actions & ACTION_CLEAR) {
      if (screen === SCREEN_PLAY) {
        world.clearParts();
        world.say('Cleared. Fresh ground.', 2);
      }
    }
  }

  function handlePointer() {
    let click = input.takeClick();
    while (click) {
      if (!handleToolbarClick(click.x, click.y)) applyClick(click);
      click = input.takeClick();
    }
    let drag = input.takeDrag();
    while (drag) {
      applyDrag(drag);
      drag = input.takeDrag();
    }
  }

  function step() {
    const events = world.step(STEP);
    if (events.broke > 0) audio.snap();
    for (const impact of events.impacts) {
      if (impact.speed > 500) audio.thud(Math.min(1, impact.speed / 1400));
    }
    if (events.done) {
      screen = SCREEN_DONE;
      audio.win();
      if (world.state.score > best) {
        best = world.state.score;
        saveBest(best);
      }
      announce(`Level clear. ${world.state.stars} stars. Score ${world.state.score}.`);
    } else if (events.failed) {
      screen = SCREEN_FAILED;
      audio.fail();
      announce(events.failed.reason);
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    time += dt;
    handleActions();
    handlePointer();
    if (screen === SCREEN_PLAY) {
      // Slow motion stretches the simulation's clock, not the frame rate.
      accumulator += dt * world.state.timeScale;
      while (accumulator >= STEP) {
        step();
        accumulator -= STEP;
        if (screen !== SCREEN_PLAY) {
          accumulator = 0;
          break;
        }
      }
    } else {
      accumulator = 0;
      // The title screen still shows the world settling behind the overlay.
      if (screen === SCREEN_TITLE) world.step(STEP);
    }
    renderer.draw(world.state, screen, best, ghostFor(), input.tool, time);
  }

  // Leaving the tab pauses a running game rather than letting it fall unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Beamworks. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();

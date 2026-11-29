// The screenshot scenes behind ?shot=bridge|tower|collapse|sandbox. Each one
// builds the level for real — the same placeBeam / placeCrate calls a player
// makes — then plays the real simulation forward a fixed number of steps, so
// the frame is what a short game really looks like and the same seed always
// gives the same frame.

import { STEP } from './config.js';
import { SCREEN_PLAY } from './render.js';

/** Step the world forward, stopping early when `until` says so. */
function runFor(world, maxSteps, until) {
  for (let i = 0; i < maxSteps; i += 1) {
    world.step(STEP);
    if (until && until()) break;
  }
}

/** A truss bridge over the gap, the cart released and caught mid-crossing. */
function stageBridge(world) {
  world.reset(0);
  const deck = 658;
  // Deck.
  world.placeBeam(540, deck, 660, deck, 'steel');
  world.placeBeam(660, deck, 780, deck, 'steel');
  // Triangular truss underneath: two triangles sharing the middle joint.
  world.placeBeam(540, deck, 640, 706, 'steel');
  world.placeBeam(640, 706, 660, deck, 'steel');
  world.placeBeam(660, deck, 720, 706, 'steel');
  world.placeBeam(720, 706, 780, deck, 'steel');
  world.placeBeam(640, 706, 720, 706, 'steel');
  world.releaseCart();
  runFor(world, 420, () => {
    const cart = world.state.cart;
    if (!cart) return true;
    const cx = (cart.corners[0].x + cart.corners[1].x) / 2;
    return cx >= 640;
  });
  return { screen: SCREEN_PLAY, best: 0 };
}

/** An A-frame tower past the star line, the wrecking ball mid-swing at it. */
function stageTower(world) {
  world.reset(1);
  // Legs: two segments a side, meeting at the apex above the star line.
  world.placeBeam(560, 664, 640, 450, 'wood');
  world.placeBeam(640, 450, 660, 200, 'wood');
  world.placeBeam(760, 664, 680, 450, 'wood');
  world.placeBeam(680, 450, 660, 200, 'wood');
  // Cross brace and diagonals.
  world.placeBeam(599, 560, 721, 560, 'wood');
  world.placeBeam(599, 560, 672, 350, 'wood');
  world.placeBeam(721, 560, 648, 350, 'wood');
  // Start the test so the tower stands on its own, not pinned in place.
  world.startTest();
  runFor(world, 300, () => world.state.reached);
  // The ball arrives from the right, aimed at the tower's top — freeze it
  // mid-swing, before it lands.
  world.placeWrecker(920);
  runFor(world, 30);
  return { screen: SCREEN_PLAY, best: 0 };
}

/** A tall crate stack, quaked, caught mid-collapse with chips in the air. */
function stageCollapse(world) {
  world.reset(2);
  const cx = 640;
  for (let i = 0; i < 6; i += 1) {
    world.placeCrate(cx, 664 - 17 - i * 34);
  }
  world.placeBeam(cx - 90, 664, cx - 40, 560, 'wood');
  world.placeBeam(cx + 90, 664, cx + 40, 560, 'wood');
  world.placeBeam(cx - 40, 560, cx + 40, 560, 'wood');
  world.placeBall(cx - 160, 300);
  world.placeBall(cx + 170, 240);
  runFor(world, 40);
  world.quake();
  runFor(world, 55);
  return { screen: SCREEN_PLAY, best: 0 };
}

/** The free sandbox: a beam house, a ball pit and a swinging wrecker. */
function stageSandbox(world) {
  world.reset(2);
  // A little house: square walls, a pitched roof, a door beam.
  world.placeBeam(300, 664, 300, 520, 'wood');
  world.placeBeam(440, 664, 440, 520, 'wood');
  world.placeBeam(300, 520, 440, 520, 'wood');
  world.placeBeam(300, 520, 370, 450, 'wood');
  world.placeBeam(440, 520, 370, 450, 'wood');
  world.placeBeam(330, 664, 330, 580, 'steel');
  world.placeBeam(330, 580, 410, 580, 'steel');
  world.placeBeam(410, 664, 410, 580, 'steel');
  // Balls and crates scattered on the right.
  world.placeBall(760, 200);
  world.placeBall(830, 120);
  world.placeBall(900, 260);
  world.placeCrate(780, 640);
  world.placeCrate(820, 600);
  world.placeCrate(800, 560);
  world.placeBeam(700, 664, 980, 664, 'steel');
  world.placeWrecker(1060);
  // Let go so the house settles and the balls bounce for real.
  world.startTest();
  runFor(world, 150);
  return { screen: SCREEN_PLAY, best: 0 };
}

/**
 * Set `world` to the named scene (bridge, tower, collapse or sandbox; any other
 * name is the bridge) and return the screen to draw over it and the best score
 * to show.
 */
export function stageShot(name, world) {
  if (name === 'tower') return stageTower(world);
  if (name === 'collapse') return stageCollapse(world);
  if (name === 'sandbox') return stageSandbox(world);
  return stageBridge(world);
}

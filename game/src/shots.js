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

/**
 * The cover: a wood under-truss bridge (the deck braced from below, the only
 * truss this engine holds), the cart rolling home to the flag, the wrecking
 * ball swinging in from the right. The level is finished first, so the HUD
 * shows a real score and two stars. (A peaked top chord was tried and
 * dropped: it pulls the deck ends together and the bridge folds.)
 */
function stageBridge(world) {
  world.reset(0);
  // Steel deck, wood under-truss: two triangles and a bottom chord, 9 budget.
  world.placeBeam(540, 658, 660, 658, 'steel');
  world.placeBeam(660, 658, 780, 658, 'steel');
  world.placeBeam(540, 658, 640, 706, 'wood');
  world.placeBeam(640, 706, 660, 658, 'wood');
  world.placeBeam(660, 658, 720, 706, 'wood');
  world.placeBeam(720, 706, 780, 658, 'wood');
  world.placeBeam(640, 706, 720, 706, 'wood');
  world.releaseCart();
  // Let the cart get most of the way home, then swing the ball in while it
  // finishes — so the frame catches the cart at the flag, not parked at the
  // far edge, and the ball already mid-swing.
  runFor(world, 700, () => {
    const cart = world.state.cart;
    return cart && (cart.corners[0].x + cart.corners[1].x) / 2 >= 900;
  });
  world.placeWrecker(1120);
  runFor(world, 700, () => world.state.cart && world.state.cart.done);
  runFor(world, 5);
  return { screen: SCREEN_PLAY, best: 0 };
}

/**
 * A vertical scaffold tower with X-bracing and a spire past the sky line,
 * the wrecking ball mid-swing at it, the hold timer counting down. Tall
 * leaning truss towers buckle in this engine, so the legs are vertical and
 * the frame is caught early — before the ball lands.
 */
function stageTower(world) {
  world.reset(1);
  // Vertical legs, two bays a side; top chord split so the spire shares a joint.
  world.placeBeam(520, 664, 520, 520, 'wood');
  world.placeBeam(520, 520, 520, 380, 'wood');
  world.placeBeam(680, 664, 680, 520, 'wood');
  world.placeBeam(680, 520, 680, 380, 'wood');
  world.placeBeam(520, 380, 600, 380, 'wood');
  world.placeBeam(600, 380, 680, 380, 'wood');
  world.placeBeam(520, 520, 680, 520, 'wood');
  world.placeBeam(520, 520, 680, 380, 'wood');
  world.placeBeam(680, 520, 520, 380, 'wood');
  // The spire reaches past the sky line, so the hold timer runs.
  world.placeBeam(600, 380, 600, 130, 'wood');
  // Start the test so the tower stands on its own, not pinned in place.
  world.startTest();
  runFor(world, 60);
  // The ball arrives on its own two seconds in; place one now and catch it
  // mid-swing, before it lands on the tower.
  world.placeWrecker(760);
  runFor(world, 35);
  return { screen: SCREEN_PLAY, best: 0 };
}

/**
 * A tall crate stack with a beam teepee and a bomb, quaked, caught mid-fall
 * with crates and chips in the air.
 */
function stageCollapse(world) {
  world.reset(2);
  const cx = 640;
  for (let i = 0; i < 8; i += 1) {
    world.placeCrate(cx, 664 - 17 - i * 34);
  }
  world.placeBeam(520, 664, 620, 480, 'wood');
  world.placeBeam(760, 664, 660, 480, 'wood');
  world.placeBeam(620, 480, 660, 480, 'wood');
  world.placeBall(480, 200);
  world.placeBall(800, 200);
  world.placeBomb(700, 630);
  world.startTest();
  // Let the stack settle, then quake late so the frame catches the crates
  // still high and scattered — the bomb goes off in the last few steps.
  runFor(world, 60);
  world.quake();
  runFor(world, 40);
  return { screen: SCREEN_PLAY, best: 0 };
}

/**
 * The free sandbox at sunset: a two-room house, a spring line to a pole, a
 * rope dangling from a pin, a crate pyramid, balls, a wheel and a swinging
 * wrecker — the frame full.
 */
function stageSandbox(world) {
  world.reset(2);
  // Two-room house: ground floor, upper floor, peaked roof, steel door frame.
  world.placeBeam(280, 664, 280, 520, 'wood');
  world.placeBeam(460, 664, 460, 520, 'wood');
  world.placeBeam(640, 664, 640, 520, 'wood');
  world.placeBeam(280, 520, 460, 520, 'wood');
  world.placeBeam(460, 520, 640, 520, 'wood');
  world.placeBeam(280, 520, 280, 400, 'wood');
  world.placeBeam(640, 520, 640, 400, 'wood');
  world.placeBeam(280, 400, 460, 320, 'wood');
  world.placeBeam(640, 400, 460, 320, 'wood');
  world.placeBeam(330, 664, 330, 580, 'steel');
  world.placeBeam(330, 580, 410, 580, 'steel');
  world.placeBeam(410, 664, 410, 580, 'steel');
  // A pole with a spring line from the house, and a pin with a dangling rope.
  world.placeBeam(700, 664, 700, 560, 'wood');
  world.placeSpring(640, 520, 700, 560);
  world.placePin(880, 300);
  world.placeRope(880, 300, 880, 430);
  // Crate pyramid, balls and a wheel on the right.
  world.placeCrate(760, 647);
  world.placeCrate(800, 647);
  world.placeCrate(840, 647);
  world.placeCrate(780, 613);
  world.placeCrate(820, 613);
  world.placeCrate(800, 579);
  world.placeBall(700, 200);
  world.placeBall(760, 140);
  world.placeBall(900, 220);
  world.placeBall(860, 120);
  world.placeWheel(960, 620);
  world.placeWrecker(1120);
  // Let go so the house settles and the balls bounce for real.
  world.startTest();
  runFor(world, 150);
  return { screen: SCREEN_PLAY, best: 0 };
}

/**
 * The v3 cover: a full-height skyline on the tower level — a braced crane on
 * the left, the X-braced scaffold tower in the middle with its spire past the
 * star, and a crate stack on the right with a bomb at its foot. Caught 20
 * steps after the bomb goes off: crates mid-flight, chips in the air, the
 * wrecking ball mid-swing at the tower, two balls dropping high, the hold
 * timer counting down. The bomb sits far enough right that its 280 px blast
 * never reaches the tower.
 */
function stageSkyline(world) {
  world.reset(1);
  // Crane, left: an A-frame mast (two legs meeting at the top, so the frame
  // is a triangle) with a spire past the star. No jib: one sticking out to
  // the side tips the frame onto the tower (tried twice, both times it fell).
  world.placeBeam(280, 664, 300, 450, 'wood');
  world.placeBeam(300, 450, 320, 250, 'wood');
  world.placeBeam(360, 664, 340, 450, 'wood');
  world.placeBeam(340, 450, 320, 250, 'wood');
  world.placeBeam(320, 250, 320, 90, 'wood');
  // The scaffold tower, centre (the v2 tower, proven to stand): X-braced,
  // two bays, the top chord split so the spire shares a joint, the spire
  // past the star line.
  world.placeBeam(520, 664, 520, 520, 'wood');
  world.placeBeam(520, 520, 520, 380, 'wood');
  world.placeBeam(680, 664, 680, 520, 'wood');
  world.placeBeam(680, 520, 680, 380, 'wood');
  world.placeBeam(520, 380, 600, 380, 'wood');
  world.placeBeam(600, 380, 680, 380, 'wood');
  world.placeBeam(520, 520, 680, 520, 'wood');
  world.placeBeam(520, 520, 680, 380, 'wood');
  world.placeBeam(680, 520, 520, 380, 'wood');
  world.placeBeam(600, 380, 600, 130, 'wood');
  // Crate stack, right: eight high, a ball on top, a bomb at its foot, a
  // wheel rolling in from the far right.
  const cx = 950;
  for (let i = 0; i < 8; i += 1) {
    world.placeCrate(cx, 664 - 17 - i * 34);
  }
  world.placeBall(cx, 376);
  world.placeBomb(970, 630);
  world.placeWheel(1140, 640);
  // Start the test: the spire touches the star, Skyhook completes, the hold
  // timer runs. The bomb's fuse (1.5 s) starts ticking now.
  world.startTest();
  runFor(world, 75);
  // The wrecking ball swings in at the tower; two balls drop high in the air.
  world.placeWrecker(760);
  world.placeBall(720, 150);
  world.placeBall(1100, 190);
  // The bomb went off at step 90; catch the frame 20 steps later — crates
  // mid-flight, chips in the air, the ball still mid-swing.
  runFor(world, 35);
  return { screen: SCREEN_PLAY, best: 0 };
}

/**
 * The v4 cover ("grand finale"): the proven v2 bridge, stretched across
 * more of the frame, with the Skyhook spire toppled at the far left, a bomb
 * going off at the far right just as the cart reaches the flag, the
 * wrecking ball mid-swing, two crates on the deck and a second ball
 * dropping high. Target: SCORE 620 (Skyhook +150, BOOM +100, level clear
 * +220 at 2 stars, Bridge +150), 2/3 challenges, two fresh popups.
 *
 * Timing (measured, deterministic at seed 1): the cart reaches x=900 ~93
 * steps after release and finishes ~109 steps after release. The bomb goes
 * in 10 steps after release, so its 1.5 s fuse (90 steps) goes off ~9
 * steps before the cart finishes — the "+100 BOOM!" popup and the debris
 * are still fresh in the captured frame, and the blast (280 px) never
 * reaches the bridge (its right end is 300 px from the bomb). A
 * bomb-launched Moonshot was ruled out first: the blast's shove tops out
 * near 430 px/s, so a ball can rise only ~67 px — it can never climb from
 * inside the blast to the sky line at y=140.
 */
function stageFinale(world) {
  world.reset(0);
  // Long steel deck + wood under-truss: v2's topology stretched (the deck
  // spans 400-920 instead of 540-780), same 9 budget.
  world.placeBeam(400, 658, 660, 658, 'steel');
  world.placeBeam(660, 658, 920, 658, 'steel');
  world.placeBeam(400, 658, 530, 706, 'wood');
  world.placeBeam(530, 706, 660, 658, 'wood');
  world.placeBeam(660, 658, 790, 706, 'wood');
  world.placeBeam(790, 706, 920, 658, 'wood');
  world.placeBeam(530, 706, 790, 706, 'wood');
  // Skyhook spire: a stack leaning left at the far left, its top past the
  // sky line (y < 140). It completes Skyhook on the first running step,
  // then topples left onto the near bank, clear of the cart.
  world.placeBeam(200, 664, 190, 490, 'wood');
  world.placeBeam(190, 490, 180, 315, 'wood');
  world.placeBeam(180, 315, 170, 120, 'wood');
  world.releaseCart();
  // The bomb goes in 10 steps after release: it goes off ~9 steps before
  // the cart finishes, so the boom is fresh in the frame.
  runFor(world, 10);
  world.placeBomb(1220, 630);
  // Cart most of the way home, then the wrecker swings in and two crates
  // land on the deck behind the cart (it has already passed them).
  runFor(world, 700, () => {
    const cart = world.state.cart;
    return cart && (cart.corners[0].x + cart.corners[1].x) / 2 >= 900;
  });
  world.placeWrecker(1120);
  world.placeCrate(610, 630);
  world.placeCrate(650, 630);
  runFor(world, 700, () => world.state.cart && world.state.cart.done);
  // Second ball dropping high at the right, caught mid-fall.
  world.placeBall(1180, 170);
  runFor(world, 5);
  return { screen: SCREEN_PLAY, best: 0 };
}

/**
 * Set `world` to the named scene (skyline, bridge, tower, collapse or
 * sandbox; any other name is the bridge) and return the screen to draw over
 * it and the best score to show.
 */
export function stageShot(name, world) {
  if (name === 'finale') return stageFinale(world);
  if (name === 'skyline') return stageSkyline(world);
  if (name === 'tower') return stageTower(world);
  if (name === 'collapse') return stageCollapse(world);
  if (name === 'sandbox') return stageSandbox(world);
  return stageBridge(world);
}

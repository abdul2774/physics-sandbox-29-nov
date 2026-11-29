// Beamworks world: the game on top of the physics engine. It knows the three
// levels, what the player builds, and when a level is won or lost. Parts are
// beams, balls, crates and wrecking balls; every part owns its particles and
// constraints, so erasing one takes exactly that part away. Joints are shared:
// a beam end dropped near another part's joint joins it, which is how a bridge
// becomes one structure instead of a pile of sticks.

import { BEAM, BALL, BOMB, CHALLENGES, CRATE, FIELD, JOINT_SNAP, GRID, LEVELS, PART_CAP, PIN, ROPE, SKY_LINE_Y, SPRING, STEP, TOOL_BALL, TOOL_BEAM, TOOL_CRATE, TOOL_ERASE, TOOL_STEEL, TOOL_WRECKER, WHEEL, WRECKER } from './config.js';
import { createPhysics } from './physics.js';

const CART = { x: 430, bodyW: 56, bodyH: 34, wheelR: 13, wheelDX: 24 };
const HOLD_SECONDS = 5;

export function createWorld(random) {
  const physics = createPhysics();
  let partId = 1;

  const state = {
    levelIndex: 0,
    /** build | running | done | failed */
    levelState: 'build',
    score: 0,
    stars: 0,
    best: 0,
    time: 0,
    beamsUsed: 0,
    message: '',
    messageT: 0,
    /** Seconds left of the tower hold, 0 when not holding. */
    holdT: 0,
    reached: false,
    wreckerSent: false,
    shake: 0,
    cart: null,
    flagX: 0,
    starLineY: 0,
    parts: [],
    fx: [],
    clouds: [],
    hills: [],
    /** Which of the three challenges are done this session (persist across levels). */
    challenges: { skyhook: false, bridge: false, moonshot: false },
    /** Floating score popups: {x, y, text, life, max, colour}. */
    popups: [],
    /** Wind: -1 blows left, 0 calm, +1 blows right. */
    wind: 0,
    /** Gravity flipped (everything falls up) while true. */
    gravityFlip: false,
    /** Time scale: 1 normal, 0.35 slow motion. */
    timeScale: 1,
    /** Sky theme: 'day' or 'sunset' (the sandbox). */
    sky: 'day',
    stepCount: 0,
  };

  function say(message, seconds = 3) {
    state.message = message;
    state.messageT = seconds;
  }

  /** A floating score popup that rises and fades over ~1.2 s. */
  function spawnPopup(x, y, text, colour = '#ffc93c') {
    if (state.popups.length >= 8) return;
    state.popups.push({ x, y, text, life: 1.2, max: 1.2, colour });
  }

  /** Complete a challenge once: +150 points, a popup, and a shout. */
  function completeChallenge(id, x, y) {
    if (state.challenges[id]) return;
    state.challenges[id] = true;
    state.score += 150;
    const challenge = CHALLENGES.find((c) => c.id === id);
    const name = challenge ? challenge.name.toUpperCase() : id.toUpperCase();
    spawnPopup(x, y, `+150 ${name}!`);
    say(`Challenge complete: ${challenge ? challenge.name : id}! +150 points`, 3);
  }

  /** Cycle the wind: calm → right → left → calm. */
  function cycleWind() {
    state.wind = state.wind === 0 ? 1 : state.wind === 1 ? -1 : 0;
    say(state.wind === 0 ? 'Wind died down.' : state.wind > 0 ? 'Wind blowing right!' : 'Wind blowing left!', 1.5);
  }

  /** Flip gravity: everything falls up until flipped back. */
  function toggleGravity() {
    state.gravityFlip = !state.gravityFlip;
    say(state.gravityFlip ? 'Gravity flipped — hold on tight!' : 'Gravity back to normal.', 1.5);
  }

  /** Toggle slow motion. */
  function toggleSlowmo() {
    state.timeScale = state.timeScale === 1 ? 0.35 : 1;
    say(state.timeScale === 1 ? 'Back to full speed.' : 'Slow motion…', 1.5);
  }

  function level() {
    return LEVELS[state.levelIndex];
  }

  function budgetLeft() {
    const b = level().budget;
    return b === 0 ? Infinity : b - state.beamsUsed;
  }

  function makeScenery() {
    state.clouds = [];
    for (let i = 0; i < 6; i += 1) {
      state.clouds.push({ x: random() * FIELD.width, y: 40 + random() * 130, s: 0.6 + random() * 0.9, v: 4 + random() * 6 });
    }
    state.hills = [];
    for (let i = 0; i < 5; i += 1) {
      state.hills.push({ x: i * 320 - 80 + random() * 60, r: 180 + random() * 120 });
    }
  }

  function buildGround() {
    const g = FIELD.groundY;
    const gap = level().gap;
    if (gap) {
      physics.addStatic(0, g, gap.from, g);
      physics.addStatic(gap.to, g, FIELD.width, g);
    } else {
      physics.addStatic(0, g, FIELD.width, g);
    }
  }

  function buildCart() {
    const cx = CART.x;
    const top = FIELD.groundY - CART.wheelR * 2 - CART.bodyH;
    const corners = [
      physics.addParticle(cx - CART.bodyW / 2, top, { mass: 1.2, r: 7, group: 'cart' }),
      physics.addParticle(cx + CART.bodyW / 2, top, { mass: 1.2, r: 7, group: 'cart' }),
      // Heavy bottom corners drop the centre of mass, so the cart hangs level
      // instead of pitching up into a wheelie on every bump.
      physics.addParticle(cx + CART.bodyW / 2, top + CART.bodyH, { mass: 4, r: 7, group: 'cart' }),
      physics.addParticle(cx - CART.bodyW / 2, top + CART.bodyH, { mass: 4, r: 7, group: 'cart' }),
    ];
    const wheels = [
      physics.addParticle(cx - CART.wheelDX, FIELD.groundY - CART.wheelR, { mass: 2, r: CART.wheelR, group: 'wheel' }),
      physics.addParticle(cx + CART.wheelDX, FIELD.groundY - CART.wheelR, { mass: 2, r: CART.wheelR, group: 'wheel' }),
    ];
    const cons = [];
    for (let i = 0; i < 4; i += 1) {
      cons.push(physics.addConstraint(corners[i], corners[(i + 1) % 4], { stiff: 1, breakStrain: Infinity, kind: 'cart' }));
    }
    cons.push(physics.addConstraint(corners[0], corners[2], { stiff: 1, breakStrain: Infinity, kind: 'cart' }));
    cons.push(physics.addConstraint(corners[1], corners[3], { stiff: 1, breakStrain: Infinity, kind: 'cart' }));
    cons.push(physics.addConstraint(wheels[0], corners[3], { stiff: 1, breakStrain: Infinity, kind: 'cart' }));
    cons.push(physics.addConstraint(wheels[0], corners[2], { stiff: 1, breakStrain: Infinity, kind: 'cart' }));
    cons.push(physics.addConstraint(wheels[1], corners[2], { stiff: 1, breakStrain: Infinity, kind: 'cart' }));
    cons.push(physics.addConstraint(wheels[1], corners[3], { stiff: 1, breakStrain: Infinity, kind: 'cart' }));
    state.cart = { corners, wheels, cons, released: false, done: false };
  }

  function reset(levelIndex) {
    physics.clear();
    state.parts = [];
    state.fx = [];
    state.levelIndex = levelIndex;
    state.levelState = 'build';
    state.time = 0;
    state.beamsUsed = 0;
    state.stars = 0;
    state.holdT = 0;
    state.reached = false;
    state.wreckerSent = false;
    state.shake = 0;
    state.cart = null;
    state.flagX = level().flagX || 0;
    state.starLineY = level().starLineY || 0;
    // The sandbox plays at sunset; the two goal levels stay daytime.
    state.sky = level().id === 'sandbox' ? 'sunset' : 'day';
    makeScenery();
    buildGround();
    if (level().id === 'bridge') buildCart();
    say(level().goal, 5);
  }

  /** The joint a point would snap to, or null when it stays free. */
  function nearestJoint(x, y) {
    let best = null;
    let bestD = JOINT_SNAP;
    for (const p of physics.particles) {
      // Beam ends snap to beam joints and to pins — a pin is an anchor a
      // beam can be bolted to, so it counts as a joint too. A joint counts
      // even while it is pinned in place during the build, or no two beams
      // would ever share a joint and the truss would be loose sticks, not
      // a structure.
      if (p.dead || (p.group !== 'beam' && p.group !== 'pin')) continue;
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    return best;
  }

  function snapFree(x, y) {
    return { x: Math.round(x / GRID) * GRID, y: Math.round(y / GRID) * GRID };
  }

  function registerPart(kind, particles, constraints, cost) {
    const part = { id: partId++, kind, particles, constraints, cost, broken: false };
    state.parts.push(part);
    return part;
  }

  function beamCost(material) {
    return BEAM[material].cost;
  }

  /** Where a beam end lands: an existing joint, or a fresh snapped point. */
  function beamEnd(x, y, material, length) {
    const joint = nearestJoint(x, y);
    if (joint) {
      // A shared joint carries the new beam's weight too. The mass lives on
      // the particle, so unpinning it later restores the right weight.
      joint.mass += length * BEAM[material].density * 0.02;
      if (!joint.pinned) joint.invMass = 1 / joint.mass;
      // While building, a joint stays exactly where it was put — a bridge
      // is drawn first and tested after, so a half-built deck cannot droop
      // into the pit before its truss exists. The test unpins it all.
      if (state.levelState === 'build') physics.setPinned(joint, true);
      return joint;
    }
    const s = snapFree(x, y);
    return physics.addParticle(s.x, s.y, {
      mass: length * BEAM[material].density * 0.02 + 0.6,
      r: 6, group: 'beam', pinned: state.levelState === 'build',
    });
  }

  /** Let the structure go: every beam joint stops being pinned at once. */
  function beginTest() {
    if (state.levelState !== 'build') return false;
    state.levelState = 'running';
    for (const p of physics.particles) {
      if (p.group === 'beam') physics.setPinned(p, false);
    }
    return true;
  }

  /**
   * The GO button / Space: start the test on this level. The bridge sends
   * its cart, the tower starts its hold, the sandbox lets go of everything.
   */
  function startTest() {
    if (state.levelState !== 'build') return false;
    beginTest();
    if (level().id === 'bridge' && state.cart && !state.cart.released) {
      state.cart.released = true;
      for (const p of [...state.cart.wheels, ...state.cart.corners]) p.pushX = 5000;
      say('Cart rolling — hold the bridge!', 2.5);
    } else if (level().id === 'tower') {
      say('Testing — hold the tower above the line!', 2.5);
    } else {
      say('Let it fall!', 2);
    }
    return true;
  }

  function placeBeam(x1, y1, x2, y2, material) {
    const length = Math.hypot(x2 - x1, y2 - y1);
    if (length < BEAM.minLength) return { ok: false, reason: 'Too short — drag further.' };
    if (length > BEAM.maxLength) return { ok: false, reason: 'Too long — one beam spans 260 px at most.' };
    if (x1 < 0 || x1 > FIELD.width || x2 < 0 || x2 > FIELD.width || y1 < 0 || y2 > FIELD.height || y1 < 0 || y2 < 0) {
      return { ok: false, reason: 'Keep beams inside the field.' };
    }
    const cost = beamCost(material);
    if (state.beamsUsed + cost > level().budget && level().budget !== 0) {
      return { ok: false, reason: 'Budget spent — erase a beam to free it up.' };
    }
    if (state.parts.length >= PART_CAP) return { ok: false, reason: 'Too many parts — erase some first.' };
    const a = beamEnd(x1, y1, material, length);
    const b = beamEnd(x2, y2, material, length);
    if (a === b) return { ok: false, reason: 'Both ends on the same joint.' };
    const spec = BEAM[material];
    const c = physics.addConstraint(a, b, { stiff: 1, breakStrain: spec.breakStrain, kind: material });
    registerPart(material, [a, b], [c], cost);
    state.beamsUsed += cost;
    return { ok: true };
  }

  function placeBall(x, y) {
    if (state.parts.length >= PART_CAP) return { ok: false, reason: 'Too many parts — erase some first.' };
    const p = physics.addParticle(x, y, { mass: 2.4, r: BALL.radius, group: 'ball' });
    registerPart('ball', [p], [], BALL.cost);
    return { ok: true };
  }

  function placeCrate(x, y) {
    if (state.parts.length >= PART_CAP) return { ok: false, reason: 'Too many parts — erase some first.' };
    const h = CRATE.size / 2;
    const corners = [
      physics.addParticle(x - h, y - h, { mass: 1.4, r: 7, group: 'crate' }),
      physics.addParticle(x + h, y - h, { mass: 1.4, r: 7, group: 'crate' }),
      physics.addParticle(x + h, y + h, { mass: 1.4, r: 7, group: 'crate' }),
      physics.addParticle(x - h, y + h, { mass: 1.4, r: 7, group: 'crate' }),
    ];
    const cons = [];
    for (let i = 0; i < 4; i += 1) {
      cons.push(physics.addConstraint(corners[i], corners[(i + 1) % 4], { stiff: 1, breakStrain: Infinity, kind: 'crate' }));
    }
    // Diagonals brace the crate but are inside it, so they are not solid.
    cons.push(physics.addConstraint(corners[0], corners[2], { stiff: 1, breakStrain: Infinity, kind: 'brace' }));
    cons.push(physics.addConstraint(corners[1], corners[3], { stiff: 1, breakStrain: Infinity, kind: 'brace' }));
    registerPart('crate', corners, cons, CRATE.cost);
    return { ok: true };
  }

  function placeWrecker(x) {
    if (state.parts.length >= PART_CAP) return { ok: false, reason: 'Too many parts — erase some first.' };
    const anchor = physics.addParticle(x, 36, { pinned: true, r: 4, group: 'rope' });
    const linkLen = 34;
    let prev = anchor;
    const links = [anchor];
    for (let i = 1; i <= WRECKER.ropeLinks; i += 1) {
      const p = physics.addParticle(x, 36 + i * linkLen, { mass: 0.7, r: 4, group: 'rope' });
      physics.addConstraint(prev, p, { stiff: 1, breakStrain: Infinity, kind: 'rope' });
      links.push(p);
      prev = p;
    }
    const ball = physics.addParticle(x, 36 + (WRECKER.ropeLinks + 1) * linkLen, { mass: 14, r: WRECKER.radius, group: 'wrecker' });
    physics.addConstraint(prev, ball, { stiff: 1, breakStrain: Infinity, kind: 'rope' });
    links.push(ball);
    ball.pushX = -5200;
    registerPart('wrecker', links, [], WRECKER.cost);
    return { ok: true };
  }

  /** A spring: a beam that stretches. Same drag as a beam, floppier solver. */
  function placeSpring(x1, y1, x2, y2) {
    const length = Math.hypot(x2 - x1, y2 - y1);
    if (length < BEAM.minLength) return { ok: false, reason: 'Too short — drag further.' };
    if (length > BEAM.maxLength) return { ok: false, reason: 'Too long — one spring spans 260 px at most.' };
    if (x1 < 0 || x1 > FIELD.width || x2 < 0 || x2 > FIELD.width || y1 < 0 || y2 > FIELD.height || y1 < 0 || y2 < 0) {
      return { ok: false, reason: 'Keep springs inside the field.' };
    }
    if (state.beamsUsed + SPRING.cost > level().budget && level().budget !== 0) {
      return { ok: false, reason: 'Budget spent — erase a beam to free it up.' };
    }
    if (state.parts.length >= PART_CAP) return { ok: false, reason: 'Too many parts — erase some first.' };
    const a = beamEnd(x1, y1, 'wood', length);
    const b = beamEnd(x2, y2, 'wood', length);
    if (a === b) return { ok: false, reason: 'Both ends on the same joint.' };
    const c = physics.addConstraint(a, b, { stiff: SPRING.stiff, breakStrain: SPRING.breakStrain, kind: 'spring' });
    registerPart('spring', [a, b], [c], SPRING.cost);
    state.beamsUsed += SPRING.cost;
    return { ok: true };
  }

  /** A rope: a chain of short links between two points. It pulls, never pushes. */
  function placeRope(x1, y1, x2, y2) {
    const length = Math.hypot(x2 - x1, y2 - y1);
    if (length < BEAM.minLength) return { ok: false, reason: 'Too short — drag further.' };
    if (length > BEAM.maxLength * 1.6) return { ok: false, reason: 'Too long — one rope spans 400 px at most.' };
    if (state.beamsUsed + ROPE.cost > level().budget && level().budget !== 0) {
      return { ok: false, reason: 'Budget spent — erase a beam to free it up.' };
    }
    if (state.parts.length >= PART_CAP) return { ok: false, reason: 'Too many parts — erase some first.' };
    const a = beamEnd(x1, y1, 'wood', length);
    const b = beamEnd(x2, y2, 'wood', length);
    if (a === b) return { ok: false, reason: 'Both ends on the same joint.' };
    const links = Math.max(2, Math.min(ROPE.maxLinks, Math.round(length / ROPE.linkLen)));
    const particles = [a];
    let prev = a;
    const cons = [];
    for (let i = 1; i < links; i += 1) {
      const t = i / links;
      const p = physics.addParticle(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, { mass: 0.5, r: 4, group: 'rope' });
      cons.push(physics.addConstraint(prev, p, { stiff: 1, breakStrain: Infinity, kind: 'rope' }));
      particles.push(p);
      prev = p;
    }
    cons.push(physics.addConstraint(prev, b, { stiff: 1, breakStrain: Infinity, kind: 'rope' }));
    particles.push(b);
    registerPart('rope', particles, cons, ROPE.cost);
    state.beamsUsed += ROPE.cost;
    return { ok: true };
  }

  /** A wheel: a heavy, low-friction roller that keeps rolling. */
  function placeWheel(x, y) {
    if (state.parts.length >= PART_CAP) return { ok: false, reason: 'Too many parts — erase some first.' };
    const p = physics.addParticle(x, y, { mass: 5, r: WHEEL.radius, group: 'wheel' });
    registerPart('wheel', [p], [], WHEEL.cost);
    return { ok: true };
  }

  /** A pin: a bolt driven into the world that never moves — beams snap to it. */
  function placePin(x, y) {
    if (state.parts.length >= PART_CAP) return { ok: false, reason: 'Too many parts — erase some first.' };
    const p = physics.addParticle(x, y, { mass: 1, r: 7, group: 'pin', pinned: true });
    registerPart('pin', [p], [], PIN.cost);
    return { ok: true };
  }

  /** A bomb: ticks once the test runs, then throws everything nearby. */
  function placeBomb(x, y) {
    if (state.parts.length >= PART_CAP) return { ok: false, reason: 'Too many parts — erase some first.' };
    const p = physics.addParticle(x, y, { mass: 3, r: BOMB.radius, group: 'bomb' });
    const part = registerPart('bomb', [p], [], BOMB.cost);
    part.fuse = BOMB.fuse;
    return { ok: true };
  }

  /** Detonate a bomb: a radial shove, chips, dust, shake and +100 points. */
  function explodeBomb(part) {
    const p = part.particles[0];
    if (!p || p.dead) return;
    const cx = p.x;
    const cy = p.y;
    for (const q of physics.particles) {
      if (q.dead || q.pinned) continue;
      const dx = q.x - cx;
      const dy = q.y - cy;
      const d = Math.hypot(dx, dy);
      if (d > BOMB.blast || d < 0.001) continue;
      const f = 1 - d / BOMB.blast;
      q.pushX += (dx / d) * 26000 * f;
      q.pushY += (dy / d) * 26000 * f - 5000 * f;
    }
    spawnChips(cx, cy, '#e5534b', 10);
    spawnChips(cx, cy, '#ffc93c', 8);
    spawnChips(cx, cy, '#7d8aa0', 6);
    spawnDust(cx, cy, 8);
    state.shake = 0.6;
    state.score += 100;
    spawnPopup(cx, cy - 30, '+100 BOOM!');
    say('BOOM!', 1.5);
    removePart(part);
  }

  /** Remove a part and any of its joints nothing else holds. */
  function removePart(part) {
    for (const c of part.constraints) physics.removeConstraint(c);
    for (const p of part.particles) {
      const held = physics.constraints.some((c) => c.alive && (c.a === p || c.b === p));
      const shared = state.parts.some((other) => other !== part && !other.broken && other.particles.includes(p));
      // A pin's particle is pinned by design — it still goes when its own part is removed.
      if (!held && !shared && (!p.pinned || part.kind === 'pin')) physics.removeParticle(p);
    }
    part.broken = true;
    state.parts = state.parts.filter((p) => p !== part);
    if (part.kind === 'wood' || part.kind === 'steel' || part.kind === 'spring' || part.kind === 'rope') {
      state.beamsUsed = Math.max(0, state.beamsUsed - part.cost);
    }
  }

  function eraseAt(x, y) {
    let best = null;
    let bestD = 30;
    for (const part of state.parts) {
      for (const p of part.particles) {
        const d = Math.hypot(p.x - x, p.y - y);
        if (d < bestD) {
          bestD = d;
          best = part;
        }
      }
      for (const c of part.constraints) {
        if (!c.alive) continue;
        const mx = (c.a.x + c.b.x) / 2;
        const my = (c.a.y + c.b.y) / 2;
        const d = Math.hypot(mx - x, my - y);
        if (d < bestD) {
          bestD = d;
          best = part;
        }
      }
    }
    if (!best) return { ok: false };
    // A pin holding beams stays: erase the beams first, or the pin would
    // leave its structure floating on a ghost joint.
    if (best.kind === 'pin') {
      const p = best.particles[0];
      const held = physics.constraints.some((c) => c.alive && (c.a === p || c.b === p));
      if (held) return { ok: false, reason: 'Pin is holding beams — erase them first.' };
    }
    removePart(best);
    return { ok: true };
  }

  function clearParts() {
    for (const part of [...state.parts]) removePart(part);
    state.beamsUsed = 0;
  }

  function quake() {
    // A quake during the build starts the test first: the structure has to
    // stand on its own before it can be shaken.
    beginTest();
    for (const p of physics.particles) {
      if (p.pinned || p.dead) continue;
      p.pushX += (random() - 0.5) * 26000;
      p.pushY -= random() * 9000;
    }
    state.shake = 0.45;
    say('Quake!', 1.5);
  }

  function releaseCart() {
    return startTest();
  }

  function spawnChips(x, y, colour, count) {
    for (let i = 0; i < count; i += 1) {
      state.fx.push({
        x, y,
        vx: (random() - 0.5) * 260,
        vy: -random() * 220 - 40,
        life: 0.5 + random() * 0.5,
        max: 1,
        size: 3 + random() * 5,
        colour,
        spin: (random() - 0.5) * 12,
        rot: random() * Math.PI,
      });
    }
  }

  function spawnDust(x, y, count) {
    for (let i = 0; i < count; i += 1) {
      state.fx.push({
        x: x + (random() - 0.5) * 20,
        y: y + (random() - 0.5) * 10,
        vx: (random() - 0.5) * 60,
        vy: -random() * 40,
        life: 0.4 + random() * 0.4,
        max: 0.8,
        size: 4 + random() * 7,
        colour: 'rgba(210, 200, 170, 0.5)',
        spin: 0,
        rot: 0,
      });
    }
  }

  function topmostPlayerY() {
    let top = Infinity;
    let topX = FIELD.width / 2;
    for (const part of state.parts) {
      if (part.broken || part.kind === 'wrecker') continue;
      for (const p of part.particles) {
        if (!p.dead && p.y < top) {
          top = p.y;
          topX = p.x;
        }
      }
    }
    return { top, topX };
  }

  function starsFor() {
    const par = level().par;
    if (par === 0) return 3;
    if (state.beamsUsed <= par) return 3;
    if (state.beamsUsed <= par + 4) return 2;
    return 1;
  }

  function finishLevel() {
    state.levelState = 'done';
    state.stars = starsFor();
    const gained = 100 * state.stars + Math.max(0, (level().budget - state.beamsUsed)) * 10;
    state.score += gained;
    say(`Level clear! ${'★'.repeat(state.stars)}  +${gained} points`, 6);
    return { done: true, stars: state.stars, gained };
  }

  function failLevel(reason) {
    if (state.levelState === 'failed' || state.levelState === 'done') return { failed: false };
    state.levelState = 'failed';
    say(reason, 5);
    return { failed: true, reason };
  }

  function step(dt) {
    state.time += dt;
    state.stepCount += 1;
    if (state.messageT > 0) state.messageT -= dt;
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt);
    for (const c of state.clouds) {
      c.x += c.v * dt;
      if (c.x > FIELD.width + 120) c.x = -120;
    }
    // Wind pushes everything unpinned sideways, a little every step.
    if (state.wind !== 0) {
      for (const p of physics.particles) {
        if (p.pinned || p.dead) continue;
        p.pushX += state.wind * 700;
      }
      // Drifting motes show the wind.
      if (state.stepCount % 2 === 0) {
        state.fx.push({
          x: state.wind > 0 ? -10 : FIELD.width + 10,
          y: 60 + random() * 500,
          vx: state.wind * 420, vy: 0,
          life: 0.5, max: 0.5, size: 2, colour: 'rgba(255, 255, 255, 0.35)',
          spin: 0, rot: 0,
        });
      }
    }

    const drive = state.cart && state.cart.released && state.levelState === 'running'
      // The motor pushes the whole cart, not just its wheels — driving only
      // the wheels would pitch the body up into a wheelie on every bump.
      ? (p) => (state.cart.wheels.includes(p) || state.cart.corners.includes(p) ? 350 : 0)
      : null;
    const gravity = state.gravityFlip ? -1400 : 1400;
    const { broken, impacts } = physics.step(dt, drive, gravity);

    // Broken beams burst into chips, cost their part, and pay +25 a break.
    const brokeParts = [];
    for (const { constraint } of broken) {
      for (const part of state.parts) {
        if (!part.broken && part.constraints.includes(constraint)) {
          part.broken = true;
          brokeParts.push(part);
          const mx = (constraint.a.x + constraint.b.x) / 2;
          const my = (constraint.a.y + constraint.b.y) / 2;
          spawnChips(mx, my, constraint.kind === 'steel' ? '#7d8aa0' : '#b07a3e', 7);
          if (part.kind === 'wood' || part.kind === 'steel' || part.kind === 'spring' || part.kind === 'rope') {
            state.beamsUsed = Math.max(0, state.beamsUsed - part.cost);
          }
          if (state.levelState === 'running' && (part.kind === 'wood' || part.kind === 'steel' || part.kind === 'spring')) {
            state.score += 25;
            spawnPopup(mx, my - 16, '+25 TOPPLED!', '#ff9a7a');
          }
          break;
        }
      }
    }
    // A broken part's orphan joints drift away on their own.
    for (const part of brokeParts) {
      for (const p of part.particles) {
        const held = physics.constraints.some((c) => c.alive && (c.a === p || c.b === p));
        const shared = state.parts.some((other) => other !== part && !other.broken && other.particles.includes(p));
        if (!held && !shared && !p.pinned) physics.removeParticle(p);
      }
    }
    state.parts = state.parts.filter((p) => !p.broken);

    for (const { particle, speed } of impacts) {
      if (speed > 420) spawnDust(particle.x, particle.y, 3);
    }

    // Visual chips fall and fade.
    for (let i = state.fx.length - 1; i >= 0; i -= 1) {
      const f = state.fx[i];
      f.life -= dt;
      f.vy += 900 * dt;
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.rot += f.spin * dt;
      if (f.life <= 0 || f.y > FIELD.height) state.fx.splice(i, 1);
    }

    // Score popups rise and fade.
    for (let i = state.popups.length - 1; i >= 0; i -= 1) {
      const p = state.popups[i];
      p.life -= dt;
      p.y -= 34 * dt;
      if (p.life <= 0) state.popups.splice(i, 1);
    }

    // A rolling cart kicks up dust at its wheels.
    if (state.cart && state.cart.released && state.levelState === 'running' && state.stepCount % 5 === 0) {
      const w = state.cart.wheels[0];
      const speed = Math.abs(w.x - w.px) / dt;
      if (speed > 200) spawnDust(w.x, w.y + 8, 1);
    }

    // Bomb fuses tick only while the test runs; a spent fuse goes off.
    if (state.levelState === 'running') {
      const spent = [];
      for (const part of state.parts) {
        if (part.kind === 'bomb' && !part.broken) {
          part.fuse -= dt;
          if (part.fuse <= 0) spent.push(part);
        }
      }
      for (const part of spent) explodeBomb(part);
    }

    // Challenges: Skyhook (a built part touches the star) and Moonshot (a
    // ball, crate or wheel flies past the sky line, moving up).
    if (state.levelState === 'running') {
      let skyTop = Infinity;
      let skyX = FIELD.width / 2;
      for (const part of state.parts) {
        if (part.broken) continue;
        if (part.kind !== 'wood' && part.kind !== 'steel' && part.kind !== 'spring' && part.kind !== 'rope') continue;
        for (const p of part.particles) {
          if (!p.dead && p.y < skyTop) {
            skyTop = p.y;
            skyX = p.x;
          }
        }
      }
      if (!state.challenges.skyhook && skyTop <= SKY_LINE_Y) {
        completeChallenge('skyhook', skyX, skyTop + 20);
      }
      if (!state.challenges.moonshot) {
        for (const part of state.parts) {
          if (part.broken) continue;
          if (part.kind !== 'ball' && part.kind !== 'crate' && part.kind !== 'wheel') continue;
          for (const p of part.particles) {
            // Moving up fast: a dropped ball falls, a launched one flies.
            if (!p.dead && p.y <= SKY_LINE_Y && (p.y - p.py) < -3) {
              completeChallenge('moonshot', p.x, p.y + 20);
              break;
            }
          }
          if (state.challenges.moonshot) break;
        }
      }
    }

    const events = { broke: brokeParts.length, impacts, done: null, failed: null };

    // Level goals.
    if (level().id === 'bridge' && state.cart && state.cart.released && state.levelState === 'running') {
      const cx = (state.cart.corners[0].x + state.cart.corners[1].x) / 2;
      const cy = (state.cart.corners[0].y + state.cart.corners[2].y) / 2;
      if (cx >= state.flagX - 20 && cy < FIELD.groundY) {
        state.cart.done = true;
        events.done = finishLevel();
        completeChallenge('bridge', state.flagX, FIELD.groundY - 120);
      } else if (cy > FIELD.groundY + 130 || state.cart.corners.some((p) => p.dead)) {
        events.failed = failLevel('The cart fell in the gap! Strengthen the bridge and try again.');
      }
    }
    if (level().id === 'tower' && state.levelState === 'running') {
      const { top, topX } = topmostPlayerY();
      if (!state.reached && top <= state.starLineY) {
        state.reached = true;
        state.holdT = HOLD_SECONDS;
        say('Star line reached! Hold it for 5 seconds…', 4);
      }
      if (state.reached) {
        if (!state.wreckerSent && state.holdT <= HOLD_SECONDS - 2) {
          state.wreckerSent = true;
          placeWrecker(Math.max(120, Math.min(FIELD.width - 120, topX + 160)));
          say('Wrecking ball incoming!', 2);
        }
        state.holdT -= dt;
        if (top > state.starLineY + 190) {
          events.failed = failLevel('The tower came down below the line. Build it stronger.');
        } else if (state.holdT <= 0) {
          events.done = finishLevel();
        }
      }
    }
    return events;
  }

  reset(0);

  return {
    state, physics,
    level, budgetLeft, reset,
    placeBeam, placeBall, placeCrate, placeWrecker,
    placeSpring, placeRope, placeWheel, placePin, placeBomb,
    cycleWind, toggleGravity, toggleSlowmo,
    eraseAt, clearParts, quake, releaseCart, startTest,
    nearestJoint, snapFree, say, step,
  };
}

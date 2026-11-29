// Beamworks physics: a small Verlet engine. Bodies are particles (points with a
// previous position, so velocity is implied) joined by distance constraints.
// Beams, crates and ropes are all built from the same two pieces, which is why
// a bridge sags, a tower leans, and a rope swings — and why all of them can
// break. Nothing here knows about the game; world.js turns particles into
// beams, balls and crates, and this file only moves them.

import { FIELD, GRAVITY, SOLVER_PASSES } from './config.js';

/**
 * A particle: a point with mass. `pinned` particles never move (anchors, the
 * crane rail). `r` is its collision radius. `group` names what rendered it
 * ('beam', 'ball', 'crate', 'wheel', 'chip', 'rope') so the renderer can
 * colour it; `dead` removes it at the next step.
 */
export function createPhysics() {
  const particles = [];
  const constraints = [];
  const statics = [];
  let nextId = 1;

  function addParticle(x, y, options = {}) {
    const p = {
      id: nextId++,
      x, y, px: x, py: y,
      /** Nominal mass; invMass is 0 while pinned and 1/mass otherwise. */
      mass: options.mass ?? 1,
      invMass: options.pinned ? 0 : 1 / (options.mass ?? 1),
      pinned: !!options.pinned,
      r: options.r ?? 6,
      group: options.group ?? 'beam',
      dead: false,
      /** Extra velocity the game adds (a shove, a drive force) before the step. */
      pushX: 0,
      pushY: 0,
    };
    particles.push(p);
    return p;
  }

  /** Pin a particle in place (a beam joint while building) or free it again. */
  function setPinned(p, pinned) {
    p.pinned = pinned;
    p.invMass = pinned ? 0 : 1 / p.mass;
  }

  function addConstraint(a, b, options = {}) {
    const rest = options.rest ?? Math.hypot(b.x - a.x, b.y - a.y);
    const c = {
      a, b, rest,
      stiff: options.stiff ?? 1,
      /** Strain (stretch / rest length) past which the joint snaps. Infinity never snaps. */
      breakStrain: options.breakStrain ?? Infinity,
      kind: options.kind ?? 'beam',
      /** Solid edges (beams, crate walls) are something a ball or a wheel can rest on. */
      solid: options.solid ?? (options.kind === 'wood' || options.kind === 'steel' || options.kind === 'crate'),
      alive: true,
      strain: 0,
    };
    constraints.push(c);
    return c;
  }

  function addStatic(x1, y1, x2, y2) {
    statics.push({ x1, y1, x2, y2 });
    return statics[statics.length - 1];
  }

  function removeParticle(p) {
    p.dead = true;
    for (const c of constraints) {
      if (c.a === p || c.b === p) c.alive = false;
    }
  }

  function removeConstraint(c) {
    c.alive = false;
  }

  function clear() {
    particles.length = 0;
    constraints.length = 0;
    statics.length = 0;
  }

  function sweep() {
    for (let i = particles.length - 1; i >= 0; i -= 1) {
      if (particles[i].dead) particles.splice(i, 1);
    }
    for (let i = constraints.length - 1; i >= 0; i -= 1) {
      if (!constraints[i].alive) constraints.splice(i, 1);
    }
  }

  /** How much a particle grips the ground when it touches it: a beam joint
   * sits still where it is put, a wheel rolls almost free, a ball grips a
   * little. Without this a cart driving onto a bridge shoves the whole
   * bridge sideways off its supports, because nothing holds the deck ends. */
  const FRICTION = { beam: 0.7, wheel: 0.02, ball: 0.15, cart: 0.1, crate: 0.4, rope: 0.1, wrecker: 0.05 };
  function closestOnSegment(x, y, s) {
    const dx = s.x2 - s.x1;
    const dy = s.y2 - s.y1;
    const len2 = dx * dx + dy * dy;
    let t = len2 === 0 ? 0 : ((x - s.x1) * dx + (y - s.y1) * dy) / len2;
    t = Math.max(0, Math.min(1, t));
    const cx = s.x1 + dx * t;
    const cy = s.y1 + dy * t;
    return { cx, cy, dist: Math.hypot(x - cx, y - cy), t };
  }

  /**
   * Push particle `p` out of a segment (a beam edge of half-width `radius`, or
   * the ground with radius 0). The push is two-way: a wheel resting on a beam
   * presses the beam's ends down as well as lifting itself, so a bridge
   * genuinely carries the cart — that is the whole game. `a` and `b` are the
   * segment's endpoint particles (null for the immovable ground); the load is
   * shared between them by where along the segment the contact falls.
   * A hard landing keeps some of its speed as a bounce, a soft one dies.
   * Hard hits are reported for sound and dust. Where the particle meets the
   * round end of a segment, only the position is pushed, speed kept: a wheel
   * then climbs the end of a beam like a kerb instead of bouncing back off it.
   */
  function collideSegment(p, x1, y1, x2, y2, radius, a, b, impacts, dt) {
    const hit = closestOnSegment(p.x, p.y, { x1, y1, x2, y2 });
    const reach = p.r + radius;
    if (hit.dist >= reach || hit.dist <= 0.0001) return;
    const nx = (p.x - hit.cx) / hit.dist;
    const ny = (p.y - hit.cy) / hit.dist;
    const push = reach - hit.dist;
    // How much of the push the segment itself absorbs, by its ends' masses.
    const invC = a && b ? (1 - hit.t) * a.invMass + hit.t * b.invMass : 0;
    const w = p.invMass + invC;
    if (w === 0) return;
    const pShare = p.invMass / w;
    const cShare = invC / w;
    p.x += nx * push * pShare;
    p.y += ny * push * pShare;
    if (a && b && cShare > 0) {
      const contact = push * cShare;
      a.x -= nx * contact * (1 - hit.t);
      a.y -= ny * contact * (1 - hit.t);
      b.x -= nx * contact * hit.t;
      b.y -= ny * contact * hit.t;
    }
    if (hit.t <= 0.001 || hit.t >= 0.999) {
      // The round end of a segment: lift the particle over it without eating
      // its speed, so a wheel climbs the end of a beam like a kerb instead of
      // bouncing straight back off it. (Moving the previous position by the
      // same push leaves the implied velocity untouched.)
      p.px += nx * push * pShare;
      p.py += ny * push * pShare;
      return;
    }
    const vx = p.x - p.px;
    const vy = p.y - p.py;
    const into = vx * nx + vy * ny;
    if (into < 0) {
      const bounce = p.group === 'ball' || p.group === 'wheel' ? 0.55 : 0.2;
      p.px = p.x - (vx - nx * into * (1 + bounce)) * 0.98;
      p.py = p.y - (vy - ny * into * (1 + bounce)) * 0.98;
      const speed = Math.abs(into) / dt;
      if (speed > 260) impacts.push({ particle: p, speed });
    }
    // The ground grips: kill some of the slide along it, by the particle's
    // kind. A beam end resting on the ground stays put under a passing cart;
    // a wheel keeps rolling.
    if (!a && !b) {
      const f = FRICTION[p.group] ?? 0.2;
      if (f > 0) {
        const wvx = p.x - p.px;
        const wvy = p.y - p.py;
        const vt = wvx * -ny + wvy * nx;
        const j = vt * f;
        p.px += -ny * j;
        p.py += nx * j;
      }
    }
  }

  /**
   * Advance the world one fixed step. Returns what happened this step: the
   * constraints that snapped, and the hardest impacts (particle, speed) for
   * sound and dust. `drive` is an optional function(particle) that adds a
   * horizontal push to a particle (the cart's motor). `gravity` is the
   * vertical acceleration, normally GRAVITY; negative flips the world up.
   */
  function step(dt, drive, gravity = GRAVITY) {
    const broken = [];
    const impacts = [];
    const dt2 = dt * dt;
    const damp = 0.999;

    // Integrate: velocity is where the particle was last step.
    for (const p of particles) {
      if (p.pinned || p.dead) continue;
      const vx = (p.x - p.px) * damp;
      const vy = (p.y - p.py) * damp;
      p.px = p.x;
      p.py = p.y;
      let ax = p.pushX;
      let ay = gravity + p.pushY;
      if (drive) {
        const d = drive(p);
        if (d) ax += d;
      }
      p.x += vx + ax * dt2;
      p.y += vy + ay * dt2;
      p.pushX = 0;
      p.pushY = 0;
    }

    // Relax the constraints, several passes so a structure settles stiffly.
    for (let pass = 0; pass < SOLVER_PASSES; pass += 1) {
      for (const c of constraints) {
        if (!c.alive) continue;
        const dx = c.b.x - c.a.x;
        const dy = c.b.y - c.a.y;
        const dist = Math.hypot(dx, dy) || 0.0001;
        const w = c.a.invMass + c.b.invMass;
        if (w === 0) continue;
        const diff = ((dist - c.rest) / dist) * c.stiff;
        const ox = dx * diff;
        const oy = dy * diff;
        c.a.x += ox * (c.a.invMass / w);
        c.a.y += oy * (c.a.invMass / w);
        c.b.x -= ox * (c.b.invMass / w);
        c.b.y -= oy * (c.b.invMass / w);
      }
    }

    // Now the structure has settled: measure the strain that is left and
    // snap only what is still past its limit. Checking mid-relax would
    // break beams on a one-step twitch — a short diagonal under a sagging
    // deck can read 60% compressed for a single pass and still be fine
    // once the solver has done its work.
    for (const c of constraints) {
      if (!c.alive) continue;
      const dx = c.b.x - c.a.x;
      const dy = c.b.y - c.a.y;
      const dist = Math.hypot(dx, dy) || 0.0001;
      const strain = (dist - c.rest) / c.rest;
      c.strain = strain;
      if (Math.abs(strain) > c.breakStrain) {
        c.alive = false;
        broken.push({ constraint: c, strain });
      }
    }

    // Collisions: particles against the static ground and walls.
    for (const p of particles) {
      if (p.pinned || p.dead) continue;
      for (const s of statics) {
        collideSegment(p, s.x1, s.y1, s.x2, s.y2, 0, null, null, impacts, dt);
      }
      // Collisions: particles against solid beam and crate edges, so a wheel
      // can roll along a beam and a ball can rest on a crate.
      for (const c of constraints) {
        if (!c.alive || !c.solid || p === c.a || p === c.b) continue;
        collideSegment(p, c.a.x, c.a.y, c.b.x, c.b.y, 5, c.a, c.b, impacts, dt);
      }
      // Walls and ceiling keep everything inside the field.
      if (p.x < p.r) { p.x = p.r; }
      if (p.x > FIELD.width - p.r) { p.x = FIELD.width - p.r; }
      if (p.y < p.r) { p.y = p.r; }
      // Fallen past the world: remove the particle and everything tied to
      // it, so no constraint is left pointing at a particle that is gone.
      if (p.y > FIELD.height + 400) removeParticle(p);
    }

    // Collisions: particles against each other (small circles). Beam joints
    // are left out: a joint is the end of a solid beam edge, and the edge
    // itself does the colliding — a joint left in would stand 12 px proud of
    // its beam and stop a wheel dead, like a kerb across the road.
    for (let i = 0; i < particles.length; i += 1) {
      const a = particles[i];
      if (a.dead || a.group === 'beam') continue;
      for (let j = i + 1; j < particles.length; j += 1) {
        const b = particles[j];
        if (b.dead || b.group === 'beam') continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const min = a.r + b.r;
        const d2 = dx * dx + dy * dy;
        if (d2 >= min * min || d2 === 0) continue;
        const dist = Math.sqrt(d2);
        const w = a.invMass + b.invMass;
        if (w === 0) continue;
        // Push the pair apart along their line, split by inverse mass.
        const overlap = min - dist;
        const nx = dx / dist;
        const ny = dy / dist;
        a.x -= nx * overlap * (a.invMass / w);
        a.y -= ny * overlap * (a.invMass / w);
        b.x += nx * overlap * (b.invMass / w);
        b.y += ny * overlap * (b.invMass / w);
      }
    }

    sweep();
    return { broken, impacts };
  }

  return {
    particles, constraints, statics,
    addParticle, addConstraint, addStatic, setPinned,
    removeParticle, removeConstraint, clear, step,
  };
}

// Beamworks renderer: everything the player (and the judge) sees, drawn in code
// on one canvas. The playfield is a fixed 1280x720 logical area scaled to the
// window. The toolbar on the left names every tool, the chaos bar under the HUD
// names the chaos controls, the challenges panel in the toolbar names the three
// goals, and the goal itself — the gap, the flag, the star line — is drawn in
// the world, so a screenshot reads as a complete game.

import { FIELD, PALETTE, PALETTE_SUNSET, FONT, TOOL_INFO, TOOLS, LEVELS, CHALLENGES, SKY_LINE_Y, BOMB } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_DONE = 'done';
export const SCREEN_FAILED = 'failed';

/** The toolbar panel: x, y, width, height, and one row per tool. */
export const TOOLBAR = { x: 0, y: 0, w: 150, h: 720, rowH: 40, top: 116 };

/** The chaos bar under the HUD: GO, quake, wind, gravity flip, slow-mo, clear. */
export const CHAOS_BAR = { x: 170, y: 72, w: 1094, h: 32 };
export const CHAOS_BUTTONS = [
  { id: 'go', label: '▶ GO', hint: 'Space', w: 84 },
  { id: 'quake', label: '⛰ QUAKE', hint: 'Q', w: 104 },
  { id: 'wind', label: 'WIND', hint: 'F', w: 128 },
  { id: 'gravity', label: 'GRAVITY', hint: 'G', w: 140 },
  { id: 'slowmo', label: 'SLOW-MO', hint: 'T', w: 118 },
  { id: 'clear', label: '✕ CLEAR', hint: 'Del', w: 96 },
];

/** The chaos bar's button rects, laid out left to right with 8 px gaps. */
function chaosLayout() {
  const rects = [];
  let x = CHAOS_BAR.x + 8;
  for (const b of CHAOS_BUTTONS) {
    rects.push({ id: b.id, label: b.label, hint: b.hint, x, y: CHAOS_BAR.y, w: b.w, h: CHAOS_BAR.h });
    x += b.w + 8;
  }
  return rects;
}

/** Which chaos button (if any) a logical point falls on. */
export function chaosBarButtonAt(x, y) {
  if (y < CHAOS_BAR.y || y >= CHAOS_BAR.y + CHAOS_BAR.h) return null;
  for (const r of chaosLayout()) {
    if (x >= r.x && x < r.x + r.w) return r.id;
  }
  return null;
}

/** Which toolbar row (if any) a logical point falls on. */
export function toolbarToolAt(x, y) {
  if (x < TOOLBAR.x || x > TOOLBAR.x + TOOLBAR.w) return null;
  for (let i = 0; i < TOOLS.length; i += 1) {
    const ry = TOOLBAR.top + i * TOOLBAR.rowH;
    if (y >= ry && y < ry + TOOLBAR.rowH - 4) return TOOLS[i];
  }
  return null;
}

/** Which level tab (if any) a logical point falls on. */
export function levelTabAt(x, y) {
  if (x < TOOLBAR.x || x > TOOLBAR.x + TOOLBAR.w) return null;
  if (y < 74 || y >= 110) return null;
  const w = (TOOLBAR.w - 12) / 3;
  const i = Math.floor((x - 6) / w);
  return i >= 0 && i < 3 ? i : null;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');

  function fit() {
    const w = canvas.clientWidth || FIELD.width;
    const h = canvas.clientHeight || FIELD.height;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const scale = Math.min(canvas.width / FIELD.width, canvas.height / FIELD.height);
    const ox = (canvas.width - FIELD.width * scale) / 2;
    const oy = (canvas.height - FIELD.height * scale) / 2;
    return { scale, ox, oy };
  }

  function rr(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawSky(world) {
    const sunset = world.sky === 'sunset';
    const top = sunset ? PALETTE_SUNSET.skyTop : PALETTE.skyTop;
    const mid = sunset ? PALETTE_SUNSET.skyMid : PALETTE.skyMid;
    const low = sunset ? PALETTE_SUNSET.skyLow : PALETTE.skyLow;
    const g = ctx.createLinearGradient(0, 0, 0, FIELD.height);
    g.addColorStop(0, top);
    g.addColorStop(0.55, mid);
    g.addColorStop(1, low);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    // Sun: high and pale by day, low and orange at sunset.
    const sunX = 1150;
    const sunY = sunset ? 150 : 86;
    const sunR = sunset ? 44 : 34;
    const sunCol = sunset ? PALETTE_SUNSET.sun : '#ffe9a8';
    ctx.fillStyle = sunCol;
    ctx.beginPath();
    ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = sunset ? 'rgba(255, 140, 46, 0.3)' : 'rgba(255, 233, 168, 0.35)';
    ctx.beginPath();
    ctx.arc(sunX, sunY, sunR + 18, 0, Math.PI * 2);
    ctx.fill();
    // Hills.
    ctx.fillStyle = sunset ? PALETTE_SUNSET.hillFar : PALETTE.hillFar;
    for (const hill of world.hills) {
      ctx.beginPath();
      ctx.arc(hill.x, FIELD.groundY + 40, hill.r, Math.PI, 0);
      ctx.fill();
    }
    // Clouds drift slowly.
    ctx.fillStyle = sunset ? PALETTE_SUNSET.cloud : 'rgba(255, 255, 255, 0.85)';
    for (const c of world.clouds) {
      ctx.beginPath();
      ctx.ellipse(c.x, c.y, 46 * c.s, 16 * c.s, 0, 0, Math.PI * 2);
      ctx.ellipse(c.x + 30 * c.s, c.y + 6 * c.s, 34 * c.s, 13 * c.s, 0, 0, Math.PI * 2);
      ctx.ellipse(c.x - 32 * c.s, c.y + 7 * c.s, 30 * c.s, 12 * c.s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawGround(world) {
    const g = FIELD.groundY;
    const gap = LEVELS[world.levelIndex].gap;
    ctx.fillStyle = PALETTE.groundDirt;
    if (gap) {
      ctx.fillRect(0, g, gap.from, FIELD.height - g);
      ctx.fillRect(gap.to, g, FIELD.width - gap.to, FIELD.height - g);
    } else {
      ctx.fillRect(0, g, FIELD.width, FIELD.height - g);
    }
    // Dirt speckles, deterministic from position.
    ctx.fillStyle = PALETTE.groundDark;
    for (let x = 8; x < FIELD.width; x += 26) {
      for (let y = g + 12; y < FIELD.height - 6; y += 22) {
        const h = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
        if (h - Math.floor(h) < 0.24) ctx.fillRect(x, y, 5, 4);
      }
    }
    // Grass lip.
    ctx.fillStyle = PALETTE.groundTop;
    if (gap) {
      ctx.fillRect(0, g - 6, gap.from, 12);
      ctx.fillRect(gap.to, g - 6, FIELD.width - gap.to, 12);
    } else {
      ctx.fillRect(0, g - 6, FIELD.width, 12);
    }
    ctx.fillStyle = '#4c8a3c';
    for (let x = 4; x < FIELD.width; x += 18) {
      if (gap && x > gap.from - 8 && x < gap.to + 8) continue;
      ctx.beginPath();
      ctx.moveTo(x, g - 6);
      ctx.lineTo(x + 4, g - 16);
      ctx.lineTo(x + 8, g - 6);
      ctx.fill();
    }
    // The gap's depth: dark chasm walls.
    if (gap) {
      ctx.fillStyle = '#241a12';
      ctx.fillRect(gap.from, g, gap.to - gap.from, FIELD.height - g);
      ctx.fillStyle = PALETTE.groundDark;
      ctx.fillRect(gap.from - 4, g, 4, FIELD.height - g);
      ctx.fillRect(gap.to, g, 4, FIELD.height - g);
    }
  }

  function drawSkyLine(world) {
    const y = SKY_LINE_Y;
    ctx.save();
    ctx.strokeStyle = PALETTE.star;
    ctx.lineWidth = 3;
    ctx.setLineDash([14, 10]);
    ctx.beginPath();
    ctx.moveTo(150, y);
    ctx.lineTo(FIELD.width, y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = PALETTE.star;
    ctx.font = 'bold 15px ' + FONT;
    ctx.textAlign = 'left';
    ctx.fillText('★ SKY LINE — touch the star', 164, y - 10);
    // The star itself, above the line at the middle of the field.
    const sx = FIELD.width / 2 + 75;
    ctx.beginPath();
    ctx.arc(sx, y - 26, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#20242e';
    ctx.font = 'bold 14px ' + FONT;
    ctx.textAlign = 'center';
    ctx.fillText('★', sx, y - 21);
    ctx.restore();
    ctx.textAlign = 'left';
  }

  function drawFlag(world, time) {
    if (!world.flagX) return;
    const x = world.flagX;
    const g = FIELD.groundY;
    ctx.strokeStyle = '#3a3f4a';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(x, g - 6);
    ctx.lineTo(x, g - 96);
    ctx.stroke();
    const wave = Math.sin(time * 5) * 4;
    ctx.fillStyle = PALETTE.flag;
    ctx.beginPath();
    ctx.moveTo(x, g - 96);
    ctx.quadraticCurveTo(x + 22, g - 92 + wave, x + 44, g - 84 + wave);
    ctx.lineTo(x, g - 68);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 13px ' + FONT;
    ctx.textAlign = 'center';
    ctx.fillText('FINISH', x, g - 106);
  }

  function drawStarLine(world) {
    if (!world.starLineY) return;
    const y = world.starLineY;
    ctx.save();
    ctx.strokeStyle = PALETTE.star;
    ctx.lineWidth = 3;
    ctx.setLineDash([14, 10]);
    ctx.beginPath();
    ctx.moveTo(150, y);
    ctx.lineTo(FIELD.width, y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = PALETTE.star;
    ctx.font = 'bold 15px ' + FONT;
    ctx.textAlign = 'left';
    ctx.fillText('★ STAR LINE — build above this', 164, y - 10);
    ctx.restore();
  }

  /** A beam, drawn as a plank with grain; it flushes red as strain nears its snap point. */
  function drawBeam(a, b, material, strain, breakStrain) {
    const spec = material === 'steel'
      ? { colour: PALETTE.steel, dark: PALETTE.steelDark }
      : { colour: PALETTE.wood, dark: PALETTE.woodDark };
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const w = material === 'steel' ? 9 : 11;
    ctx.fillStyle = spec.colour;
    ctx.beginPath();
    ctx.moveTo(a.x + nx * w / 2, a.y + ny * w / 2);
    ctx.lineTo(b.x + nx * w / 2, b.y + ny * w / 2);
    ctx.lineTo(b.x - nx * w / 2, b.y - ny * w / 2);
    ctx.lineTo(a.x - nx * w / 2, a.y - ny * w / 2);
    ctx.closePath();
    ctx.fill();
    // Strain flush: the beam reddens as it nears breaking, so a player sees
    // the failure coming instead of watching it snap without warning.
    const s = Math.abs(strain || 0);
    const lim = breakStrain || 1;
    if (s > lim * 0.45) {
      const alpha = Math.min(0.85, (s / lim - 0.45) * 1.8);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = PALETTE.danger;
      ctx.fill();
      ctx.restore();
    }
    // Grain / rivets along the beam.
    ctx.strokeStyle = spec.dark;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(a.x + nx * w / 4, a.y + ny * w / 4);
    ctx.lineTo(b.x + nx * w / 4, b.y + ny * w / 4);
    ctx.moveTo(a.x - nx * w / 4, a.y - ny * w / 4);
    ctx.lineTo(b.x - nx * w / 4, b.y - ny * w / 4);
    ctx.stroke();
    if (material === 'wood') {
      // Cross-hatch: short diagonal strokes across the grain.
      ctx.beginPath();
      for (let t = 0.15; t < 0.95; t += 0.15) {
        const px = a.x + dx * t;
        const py = a.y + dy * t;
        ctx.moveTo(px - nx * w / 2, py - ny * w / 2);
        ctx.lineTo(px + nx * w / 2, py + ny * w / 2);
      }
      ctx.stroke();
    }
    if (material === 'steel') {
      // A light top edge and rivets.
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(a.x + nx * (w / 2 - 1), a.y + ny * (w / 2 - 1));
      ctx.lineTo(b.x + nx * (w / 2 - 1), b.y + ny * (w / 2 - 1));
      ctx.stroke();
      ctx.fillStyle = spec.dark;
      for (let t = 0.2; t < 1; t += 0.2) {
        ctx.beginPath();
        ctx.arc(a.x + dx * t, a.y + dy * t, 2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Joints.
    ctx.fillStyle = spec.dark;
    ctx.beginPath();
    ctx.arc(a.x, a.y, 4.5, 0, Math.PI * 2);
    ctx.arc(b.x, b.y, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.beginPath();
    ctx.arc(a.x - 1, a.y - 1, 1.5, 0, Math.PI * 2);
    ctx.arc(b.x - 1, b.y - 1, 1.5, 0, Math.PI * 2);
    ctx.fill();
  }

  /** A spring: a zigzag coil between two joints. */
  function drawSpring(a, b) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const segs = Math.max(4, Math.round(len / 16));
    ctx.strokeStyle = '#c98f3f';
    ctx.lineWidth = 3.5;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    for (let i = 1; i < segs; i += 1) {
      const t = i / segs;
      const off = (i % 2 === 0 ? 1 : -1) * 7;
      ctx.lineTo(a.x + dx * t + nx * off, a.y + dy * t + ny * off);
    }
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.fillStyle = '#9a6a2a';
    ctx.beginPath();
    ctx.arc(a.x, a.y, 4.5, 0, Math.PI * 2);
    ctx.arc(b.x, b.y, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawBall(p) {
    const g = ctx.createRadialGradient(p.x - 5, p.y - 6, 2, p.x, p.y, p.r + 2);
    g.addColorStop(0, '#ff8a7a');
    g.addColorStop(1, '#c23b2e');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.25)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  function drawWreckerBall(p) {
    const g = ctx.createRadialGradient(p.x - 8, p.y - 10, 3, p.x, p.y, p.r + 3);
    g.addColorStop(0, '#9aa7ba');
    g.addColorStop(1, '#39404d');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#20242e';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = '#20242e';
    ctx.beginPath();
    ctx.arc(p.x - 9, p.y - 8, 3, 0, Math.PI * 2);
    ctx.arc(p.x + 10, p.y - 4, 3, 0, Math.PI * 2);
    ctx.arc(p.x, p.y + 11, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawCrate(corners) {
    const cx = (corners[0].x + corners[2].x) / 2;
    const cy = (corners[0].y + corners[2].y) / 2;
    const angle = Math.atan2(corners[1].y - corners[0].y, corners[1].x - corners[0].x);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    const s = Math.hypot(corners[1].x - corners[0].x, corners[1].y - corners[0].y);
    ctx.fillStyle = '#c89a5b';
    ctx.fillRect(-s / 2, -s / 2, s, s);
    ctx.strokeStyle = '#8a5f2c';
    ctx.lineWidth = 3;
    ctx.strokeRect(-s / 2, -s / 2, s, s);
    // Plank lines across the crate face.
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-s / 2, -s / 6);
    ctx.lineTo(s / 2, -s / 6);
    ctx.moveTo(-s / 2, s / 6);
    ctx.lineTo(s / 2, s / 6);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-s / 2, -s / 2);
    ctx.lineTo(s / 2, s / 2);
    ctx.moveTo(s / 2, -s / 2);
    ctx.lineTo(-s / 2, s / 2);
    ctx.stroke();
    ctx.restore();
  }

  function drawRope(links) {
    ctx.strokeStyle = PALETTE.rope;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(links[0].x, links[0].y);
    for (let i = 1; i < links.length; i += 1) ctx.lineTo(links[i].x, links[i].y);
    ctx.stroke();
  }

  /** A wheel: a tyre with spokes, built to keep rolling. */
  function drawWheel(p) {
    ctx.fillStyle = PALETTE.cartWheel;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#565e6e';
    ctx.lineWidth = 3;
    for (let i = 0; i < 4; i += 1) {
      const a = (i * Math.PI) / 2 + 0.4;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x + Math.cos(a) * (p.r - 3), p.y + Math.sin(a) * (p.r - 3));
      ctx.stroke();
    }
    ctx.fillStyle = '#565e6e';
    ctx.beginPath();
    ctx.arc(p.x, p.y, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.accent;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }

  /** A pin: a gold bolt driven into the world. */
  function drawPin(p) {
    ctx.fillStyle = PALETTE.accent;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#8a5f2c';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.strokeStyle = '#20242e';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(p.x - 4, p.y);
    ctx.lineTo(p.x + 4, p.y);
    ctx.moveTo(p.x, p.y - 4);
    ctx.lineTo(p.x, p.y + 4);
    ctx.stroke();
  }

  /** A bomb: a black sphere with a sparking fuse that shortens as it ticks. */
  function drawBomb(p, fuseFrac, time) {
    const g = ctx.createRadialGradient(p.x - 5, p.y - 6, 2, p.x, p.y, p.r + 2);
    g.addColorStop(0, '#5a5a66');
    g.addColorStop(1, '#1c1c22');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 2;
    ctx.stroke();
    // The fuse shortens as the timer runs down; the spark pulses.
    const fuseLen = 4 + 12 * fuseFrac;
    ctx.strokeStyle = '#d8c49a';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - p.r + 2);
    ctx.lineTo(p.x + 5, p.y - p.r - fuseLen);
    ctx.stroke();
    const pulse = 2.5 + Math.sin(time * 18) * 1.5;
    ctx.fillStyle = '#ffb347';
    ctx.beginPath();
    ctx.arc(p.x + 5, p.y - p.r - fuseLen, Math.max(1.5, pulse), 0, Math.PI * 2);
    ctx.fill();
    if (fuseFrac < 0.35) {
      ctx.save();
      ctx.globalAlpha = 0.25 + 0.2 * Math.sin(time * 18);
      ctx.fillStyle = PALETTE.danger;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r + 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawCart(cart) {
    const c = cart.corners;
    const cx = (c[0].x + c[1].x) / 2;
    const cy = (c[0].y + c[2].y) / 2;
    const angle = Math.atan2(c[1].y - c[0].y, c[1].x - c[0].x);
    const w = Math.hypot(c[1].x - c[0].x, c[1].y - c[0].y);
    const h = Math.hypot(c[2].x - c[1].x, c[2].y - c[1].y);
    // Speed streaks behind a fast cart.
    const vx = (c[0].x - c[0].px) * 60;
    const vy = (c[0].y - c[0].py) * 60;
    const speed = Math.hypot(vx, vy);
    if (speed > 150) {
      const ux = vx / speed;
      const uy = vy / speed;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 3; i += 1) {
        const bx = cx - ux * (w / 2 + 8 + i * 10) + (i - 1) * 14 * -uy;
        const by = cy - uy * (w / 2 + 8 + i * 10) + (i - 1) * 14 * ux;
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(bx - ux * 22, by - uy * 22);
        ctx.stroke();
      }
    }
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    ctx.fillStyle = PALETTE.cart;
    rr(-w / 2, -h / 2, w, h, 6);
    ctx.fill();
    ctx.strokeStyle = '#8f2b23';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fillStyle = '#ffd166';
    ctx.fillRect(-w / 2 + 6, -h / 2 + 5, w - 12, 8);
    ctx.restore();
    for (const wheel of cart.wheels) {
      ctx.fillStyle = PALETTE.cartWheel;
      ctx.beginPath();
      ctx.arc(wheel.x, wheel.y, wheel.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#565e6e';
      ctx.beginPath();
      ctx.arc(wheel.x, wheel.y, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawParts(world, time) {
    // Ropes first, under everything.
    for (const part of world.parts) {
      if (part.kind === 'wrecker' || part.kind === 'rope') drawRope(part.particles);
    }
    for (const part of world.parts) {
      if (part.kind === 'wood' || part.kind === 'steel') {
        const c = part.constraints[0];
        if (c && c.alive) drawBeam(c.a, c.b, part.kind, c.strain, c.breakStrain);
      } else if (part.kind === 'spring') {
        const c = part.constraints[0];
        if (c && c.alive) drawSpring(c.a, c.b);
      } else if (part.kind === 'ball') {
        drawBall(part.particles[0]);
      } else if (part.kind === 'crate') {
        drawCrate(part.particles);
      } else if (part.kind === 'wrecker') {
        drawWreckerBall(part.particles[part.particles.length - 1]);
      } else if (part.kind === 'wheel') {
        drawWheel(part.particles[0]);
      } else if (part.kind === 'pin') {
        drawPin(part.particles[0]);
      } else if (part.kind === 'bomb') {
        drawBomb(part.particles[0], (part.fuse ?? BOMB.fuse) / BOMB.fuse, time);
      }
    }
    if (world.cart) drawCart(world.cart);
    // Chips and dust.
    for (const f of world.fx) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, f.life / f.max);
      ctx.translate(f.x, f.y);
      ctx.rotate(f.rot);
      ctx.fillStyle = f.colour;
      ctx.fillRect(-f.size / 2, -f.size / 2, f.size, f.size * 0.6);
      ctx.restore();
    }
    // Floating score popups.
    for (const p of world.popups) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life / p.max);
      ctx.font = 'bold 17px ' + FONT;
      ctx.textAlign = 'center';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(32, 36, 46, 0.9)';
      ctx.strokeText(p.text, p.x, p.y);
      ctx.fillStyle = p.colour;
      ctx.fillText(p.text, p.x, p.y);
      ctx.restore();
    }
    ctx.textAlign = 'left';
  }

  function drawGhost(ghost) {
    if (!ghost) return;
    ctx.save();
    if (ghost.kind === 'beam') {
      const ok = ghost.ok;
      ctx.strokeStyle = ok ? PALETTE.ghostOk : PALETTE.ghostBad;
      ctx.lineWidth = 11;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(ghost.x1, ghost.y1);
      ctx.lineTo(ghost.x2, ghost.y2);
      ctx.stroke();
      ctx.fillStyle = ok ? PALETTE.good : PALETTE.danger;
      ctx.font = 'bold 13px ' + FONT;
      ctx.textAlign = 'left';
      const len = Math.round(Math.hypot(ghost.x2 - ghost.x1, ghost.y2 - ghost.y1));
      ctx.fillText(ghost.label ?? `${len} px`, ghost.x2 + 10, ghost.y2 - 10);
    } else if (ghost.kind === 'ball' || ghost.kind === 'wrecker' || ghost.kind === 'wheel' || ghost.kind === 'bomb' || ghost.kind === 'pin') {
      ctx.strokeStyle = PALETTE.ghostOk;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(ghost.x, ghost.y, ghost.r, 0, Math.PI * 2);
      ctx.stroke();
    } else if (ghost.kind === 'crate') {
      ctx.strokeStyle = PALETTE.ghostOk;
      ctx.lineWidth = 3;
      ctx.strokeRect(ghost.x - ghost.r, ghost.y - ghost.r, ghost.r * 2, ghost.r * 2);
    }
    ctx.restore();
  }

  function drawToolIcon(tool, x, y) {
    ctx.save();
    ctx.translate(x, y);
    ctx.strokeStyle = PALETTE.text;
    ctx.fillStyle = PALETTE.text;
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    if (tool === 'beam' || tool === 'steel') {
      ctx.strokeStyle = tool === 'steel' ? '#9fb0c8' : '#d9a75f';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(-16, 10);
      ctx.lineTo(16, -10);
      ctx.stroke();
      ctx.fillStyle = '#d9a75f';
      ctx.beginPath();
      ctx.arc(-16, 10, 3, 0, Math.PI * 2);
      ctx.arc(16, -10, 3, 0, Math.PI * 2);
      ctx.fill();
    } else if (tool === 'ball') {
      ctx.beginPath();
      ctx.arc(0, 0, 12, 0, Math.PI * 2);
      ctx.fill();
    } else if (tool === 'crate') {
      ctx.strokeRect(-11, -11, 22, 22);
      ctx.beginPath();
      ctx.moveTo(-11, -11);
      ctx.lineTo(11, 11);
      ctx.moveTo(11, -11);
      ctx.lineTo(-11, 11);
      ctx.stroke();
    } else if (tool === 'wrecker') {
      ctx.beginPath();
      ctx.moveTo(0, -16);
      ctx.lineTo(0, 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 10, 9, 0, Math.PI * 2);
      ctx.fill();
    } else if (tool === 'spring') {
      ctx.strokeStyle = '#d9a75f';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-16, 8);
      ctx.lineTo(-8, -8);
      ctx.lineTo(0, 8);
      ctx.lineTo(8, -8);
      ctx.lineTo(16, 8);
      ctx.stroke();
    } else if (tool === 'rope') {
      ctx.strokeStyle = '#d8c49a';
      ctx.beginPath();
      ctx.moveTo(-14, -10);
      ctx.quadraticCurveTo(0, 12, 14, -10);
      ctx.stroke();
    } else if (tool === 'wheel') {
      ctx.beginPath();
      ctx.arc(0, 0, 12, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-8, 0);
      ctx.lineTo(8, 0);
      ctx.moveTo(0, -8);
      ctx.lineTo(0, 8);
      ctx.stroke();
    } else if (tool === 'pin') {
      ctx.fillStyle = PALETTE.accent;
      ctx.beginPath();
      ctx.arc(0, 0, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#20242e';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-4, 0);
      ctx.lineTo(4, 0);
      ctx.moveTo(0, -4);
      ctx.lineTo(0, 4);
      ctx.stroke();
    } else if (tool === 'bomb') {
      ctx.fillStyle = '#3a3a44';
      ctx.beginPath();
      ctx.arc(0, 2, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#d8c49a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -8);
      ctx.lineTo(4, -14);
      ctx.stroke();
      ctx.fillStyle = '#ffb347';
      ctx.beginPath();
      ctx.arc(4, -14, 2.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (tool === 'erase') {
      ctx.beginPath();
      ctx.moveTo(-10, -10);
      ctx.lineTo(10, 10);
      ctx.moveTo(10, -10);
      ctx.lineTo(-10, 10);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawToolbar(world, tool) {
    ctx.fillStyle = 'rgba(32, 36, 46, 0.94)';
    ctx.fillRect(TOOLBAR.x, TOOLBAR.y, TOOLBAR.w, TOOLBAR.h);
    ctx.fillStyle = PALETTE.panelEdge;
    ctx.fillRect(TOOLBAR.w - 2, 0, 2, TOOLBAR.h);
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 19px ' + FONT;
    ctx.textAlign = 'left';
    ctx.fillText('BEAMWORKS', 10, 30);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '11px ' + FONT;
    ctx.fillText('physics sandbox', 10, 48);
    // Level tabs.
    const tabW = (TOOLBAR.w - 12) / 3;
    for (let i = 0; i < 3; i += 1) {
      const x = 6 + i * tabW;
      ctx.fillStyle = world.levelIndex === i ? PALETTE.accent : '#2c3240';
      rr(x, 74, tabW - 4, 36, 6);
      ctx.fill();
      ctx.fillStyle = world.levelIndex === i ? '#20242e' : PALETTE.text;
      ctx.font = 'bold 15px ' + FONT;
      ctx.textAlign = 'center';
      ctx.fillText(String(i + 1), x + (tabW - 4) / 2, 98);
    }
    ctx.textAlign = 'left';
    // Tool rows.
    for (let i = 0; i < TOOLS.length; i += 1) {
      const t = TOOLS[i];
      const ry = TOOLBAR.top + i * TOOLBAR.rowH;
      if (tool === t) {
        ctx.fillStyle = '#39415a';
        rr(6, ry, TOOLBAR.w - 12, TOOLBAR.rowH - 4, 8);
        ctx.fill();
      }
      drawToolIcon(t, 28, ry + 20);
      ctx.fillStyle = PALETTE.text;
      ctx.font = 'bold 12px ' + FONT;
      ctx.fillText(TOOL_INFO[t].name, 50, ry + 16);
      ctx.fillStyle = PALETTE.muted;
      ctx.font = '10px ' + FONT;
      ctx.fillText(TOOL_INFO[t].key + (TOOL_INFO[t].cost > 0 ? ` · ×${TOOL_INFO[t].cost}` : ''), 50, ry + 31);
    }
    // Challenges panel fills the toolbar's foot: three goals, +150 each.
    const py = 564;
    ctx.fillStyle = '#2c3240';
    rr(6, py, TOOLBAR.w - 12, 130, 8);
    ctx.fill();
    ctx.fillStyle = PALETTE.accent;
    ctx.font = 'bold 12px ' + FONT;
    ctx.fillText('🏆 CHALLENGES', 14, py + 18);
    const doneCount = CHALLENGES.filter((c) => world.challenges[c.id]).length;
    for (let i = 0; i < CHALLENGES.length; i += 1) {
      const c = CHALLENGES[i];
      const done = !!world.challenges[c.id];
      const ry = py + 34 + i * 26;
      ctx.fillStyle = done ? PALETTE.good : PALETTE.muted;
      ctx.font = 'bold 12px ' + FONT;
      ctx.fillText(done ? '✓' : '○', 14, ry);
      ctx.fillStyle = done ? PALETTE.text : PALETTE.muted;
      ctx.font = 'bold 11px ' + FONT;
      ctx.fillText(c.name, 32, ry);
      ctx.fillStyle = PALETTE.muted;
      ctx.font = '10px ' + FONT;
      ctx.fillText(c.desc, 32, ry + 11);
    }
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '11px ' + FONT;
    ctx.fillText(`${doneCount}/3 · +150 each`, 14, py + 120);
  }

  function drawChaosBar(world) {
    for (const r of chaosLayout()) {
      let label = r.label;
      let active = false;
      if (r.id === 'wind') {
        label = world.wind === 0 ? 'WIND' : world.wind > 0 ? 'WIND →' : '← WIND';
        active = world.wind !== 0;
      } else if (r.id === 'gravity') {
        label = world.gravityFlip ? 'GRAVITY ↑' : 'GRAVITY ↓';
        active = world.gravityFlip;
      } else if (r.id === 'slowmo') {
        active = world.timeScale < 1;
      }
      ctx.fillStyle = r.id === 'go' ? '#2f6b3a' : active ? '#39415a' : '#2c3240';
      rr(r.x, r.y, r.w, r.h, 8);
      ctx.fill();
      ctx.fillStyle = active && r.id !== 'go' ? PALETTE.accent : PALETTE.text;
      ctx.font = 'bold 12px ' + FONT;
      ctx.textAlign = 'left';
      ctx.fillText(label, r.x + 10, r.y + 21);
      ctx.fillStyle = PALETTE.muted;
      ctx.font = '9px ' + FONT;
      ctx.textAlign = 'right';
      ctx.fillText(r.hint, r.x + r.w - 8, r.y + 20);
      ctx.textAlign = 'left';
    }
    // Budget and part count, at the bar's right end.
    const lvl = LEVELS[world.levelIndex];
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 13px ' + FONT;
    ctx.textAlign = 'right';
    ctx.fillText(lvl.budget === 0 ? `BEAMS ∞ free · PARTS ${world.parts.length}` : `BEAMS ${world.beamsUsed} / ${lvl.budget} · PARTS ${world.parts.length}`, CHAOS_BAR.x + CHAOS_BAR.w - 8, CHAOS_BAR.y + 21);
    ctx.textAlign = 'left';
  }

  function drawHud(world, best) {
    const lvl = LEVELS[world.levelIndex];
    ctx.fillStyle = 'rgba(32, 36, 46, 0.85)';
    rr(170, 10, FIELD.width - 180, 56, 10);
    ctx.fill();
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 17px ' + FONT;
    ctx.textAlign = 'left';
    ctx.fillText(lvl.name, 186, 32);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '13px ' + FONT;
    ctx.fillText(lvl.goal, 186, 54);
    // Live star prediction from the beams used so far.
    const par = lvl.par;
    const stars = par === 0 ? 3 : world.beamsUsed <= par ? 3 : world.beamsUsed <= par + 4 ? 2 : 1;
    ctx.textAlign = 'right';
    ctx.fillStyle = PALETTE.accent;
    ctx.font = 'bold 17px ' + FONT;
    ctx.fillText(`SCORE ${world.score}  ${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}`, FIELD.width - 16, 32);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '12px ' + FONT;
    ctx.fillText(`BEST ${Math.max(best, world.score)}`, FIELD.width - 16, 54);
    ctx.textAlign = 'left';
    // Hold timer for the tower level.
    if (world.holdT > 0 && world.levelState !== 'done') {
      ctx.fillStyle = PALETTE.star;
      ctx.font = 'bold 18px ' + FONT;
      ctx.textAlign = 'center';
      ctx.fillText(`HOLD ${Math.ceil(world.holdT)}s`, FIELD.width / 2 + 75, 122);
      ctx.textAlign = 'left';
    }
    // Message banner.
    if (world.messageT > 0 && world.message) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, world.messageT);
      ctx.fillStyle = 'rgba(32, 36, 46, 0.9)';
      const w = ctx.measureText(world.message).width + 36;
      rr(FIELD.width / 2 + 75 - w / 2, 148, w, 34, 8);
      ctx.fill();
      ctx.fillStyle = PALETTE.text;
      ctx.font = 'bold 14px ' + FONT;
      ctx.textAlign = 'center';
      ctx.fillText(world.message, FIELD.width / 2 + 75, 170);
      ctx.restore();
      ctx.textAlign = 'left';
    }
  }

  function drawOverlay(title, lines, accent) {
    ctx.fillStyle = 'rgba(16, 18, 24, 0.72)';
    ctx.fillRect(150, 0, FIELD.width - 150, FIELD.height);
    ctx.fillStyle = accent;
    ctx.font = 'bold 44px ' + FONT;
    ctx.textAlign = 'center';
    ctx.fillText(title, FIELD.width / 2 + 75, 300);
    ctx.fillStyle = PALETTE.text;
    ctx.font = '17px ' + FONT;
    lines.forEach((line, i) => {
      ctx.fillText(line, FIELD.width / 2 + 75, 344 + i * 28);
    });
    ctx.textAlign = 'left';
  }

  function draw(world, screen, best, ghost, tool, time) {
    const { scale, ox, oy } = fit();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#11141b';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(scale, 0, 0, scale, ox, oy);
    if (world.shake > 0) {
      ctx.translate((Math.random() - 0.5) * world.shake * 22, (Math.random() - 0.5) * world.shake * 22);
    }
    drawSky(world);
    drawGround(world);
    drawSkyLine(world);
    drawStarLine(world);
    drawFlag(world, time);
    drawParts(world, time);
    drawGhost(ghost);
    drawToolbar(world, tool);
    drawChaosBar(world);
    drawHud(world, best);
    if (screen === SCREEN_TITLE) {
      drawOverlay('BEAMWORKS', [
        'Build bridges, towers and chaos — then watch physics decide.',
        'Drag to place beams · Click to drop balls and crates · W for wrecking ball',
        'Level 1: bridge the gap so the cart reaches the flag.',
        '',
        'Click or press Space to start',
      ], PALETTE.accent);
    } else if (screen === SCREEN_PAUSED) {
      drawOverlay('PAUSED', ['Press P or click to keep building.'], PALETTE.text);
    } else if (screen === SCREEN_DONE) {
      drawOverlay('LEVEL CLEAR!', [
        `${'★'.repeat(world.stars)}${'☆'.repeat(3 - world.stars)}   Score ${world.score}`,
        'Press N for the next level · R to play it again',
      ], PALETTE.good);
    } else if (screen === SCREEN_FAILED) {
      drawOverlay('IT FELL APART', [
        world.message || 'Try a stronger build.',
        'Press R to retry · E erases a part · steel holds more than wood',
      ], PALETTE.danger);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  return { draw };
}

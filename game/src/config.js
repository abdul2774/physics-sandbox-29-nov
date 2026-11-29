// Beamworks — every tuning number and colour in one place. The playfield is a
// fixed 1280x720 logical area; the renderer scales it to the window, so no rule
// below depends on the screen size.

export const FIELD = { width: 1280, height: 720, groundY: 664 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Gravity, in pixels per second squared. */
export const GRAVITY = 1400;

/** How many times the constraint solver relaxes the structure per step. */
export const SOLVER_PASSES = 12;

/** A beam's endpoints snap to an existing joint this close (pixels). */
export const JOINT_SNAP = 26;

/** Beams snap their endpoints to this grid (pixels) when placed freehand. */
export const GRID = 10;

export const BEAM = {
  maxLength: 260,
  minLength: 24,
  /** Wood: light, cheap, snaps under strain. Steel: heavy, dear, holds far more. */
  wood: { cost: 1, breakStrain: 0.16, density: 0.9, colour: '#b07a3e', dark: '#8a5f2c' },
  steel: { cost: 2, breakStrain: 0.42, density: 2.0, colour: '#7d8aa0', dark: '#5a6678' },
};

export const BALL = { radius: 16, cost: 1, bounce: 0.55, density: 1.0 };
export const CRATE = { size: 34, cost: 1, density: 1.0 };
export const WRECKER = { radius: 30, ropeLinks: 7, cost: 1 };

/** How many player parts a level allows (0 means no cap, only the pool cap). */
export const PART_CAP = 140;

export const PALETTE = {
  skyTop: '#7fb2e8',
  skyMid: '#a8cdf0',
  skyLow: '#e8d9a8',
  hillFar: '#8fae7e',
  hillNear: '#6d9a63',
  groundTop: '#5da24a',
  groundDirt: '#7a5230',
  groundDark: '#5d3d22',
  panel: '#20242e',
  panelEdge: '#3a4152',
  text: '#f2f4f7',
  muted: '#9aa3b2',
  accent: '#ffc93c',
  danger: '#e5534b',
  good: '#58c472',
  ghostOk: 'rgba(88, 196, 114, 0.55)',
  ghostBad: 'rgba(229, 83, 75, 0.55)',
  wood: '#b07a3e',
  woodDark: '#8a5f2c',
  steel: '#7d8aa0',
  steelDark: '#5a6678',
  rope: '#d8c49a',
  cart: '#e5534b',
  cartWheel: '#2b2f38',
  flag: '#e5534b',
  star: '#ffc93c',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'beamworks.best';

export const TOOL_BEAM = 'beam';
export const TOOL_STEEL = 'steel';
export const TOOL_BALL = 'ball';
export const TOOL_CRATE = 'crate';
export const TOOL_WRECKER = 'wrecker';
export const TOOL_ERASE = 'erase';

export const TOOLS = [TOOL_BEAM, TOOL_STEEL, TOOL_BALL, TOOL_CRATE, TOOL_WRECKER, TOOL_ERASE];

export const TOOL_INFO = {
  [TOOL_BEAM]: { name: 'Wood beam', key: 'B / 1', cost: 1 },
  [TOOL_STEEL]: { name: 'Steel beam', key: 'S / 2', cost: 2 },
  [TOOL_BALL]: { name: 'Ball', key: 'C / 3', cost: 1 },
  [TOOL_CRATE]: { name: 'Crate', key: 'X / 4', cost: 1 },
  [TOOL_WRECKER]: { name: 'Wrecking ball', key: 'W / 5', cost: 1 },
  [TOOL_ERASE]: { name: 'Erase', key: 'E / 6', cost: 0 },
};

/** The three levels: name, goal line, beam budget (0 = free), and par beams for 3 stars. */
export const LEVELS = [
  {
    id: 'bridge',
    name: '1 · Cross the Gap',
    goal: 'Bridge the gap so the cart reaches the flag. Fewer beams = more stars.',
    budget: 14,
    par: 8,
    gap: { from: 560, to: 760 },
    flagX: 1080,
  },
  {
    id: 'tower',
    name: '2 · Tower Up',
    goal: 'Build above the star line, then hold it through the wrecking ball.',
    budget: 20,
    par: 12,
    starLineY: 210,
  },
  {
    id: 'sandbox',
    name: '3 · Free Sandbox',
    goal: 'No goal, no budget — build, smash, and watch it all fall.',
    budget: 0,
    par: 0,
  },
];

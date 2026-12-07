// Striker Street — every tuning number and colour in one place.
// The pitch is a fixed 1280x720 logical area; the renderer scales it to the
// window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720 };

/** The pitch lines: goals sit on the left (x = PITCH.x0) and right edges. */
export const PITCH = { x0: 70, y0: 90, x1: 1210, y1: 630 };

/** Goal mouth: centred vertically, 150 units tall, 26 deep. */
export const GOAL = { halfHeight: 75, depth: 26, crossbar: 26 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** A match lasts 90 real seconds; the clock shows one match minute per second. */
export const MATCH_SECONDS = 90;

/** How long the goal celebration holds the game, in seconds. */
export const CELEBRATION_SECONDS = 2.6;

export const PLAYER = {
  radius: 13,
  accel: 1500,
  maxSpeed: 255,
  sprintSpeed: 335,
  /** Stamina drained per second of sprinting, and regained while not sprinting. */
  sprintDrain: 26,
  regen: 16,
  /** Below this stamina a player cannot sprint and moves slower. */
  exhaustedAt: 18,
  /** How close the ball must be to count as controlled. */
  trapRadius: 26,
};

export const BALL = {
  radius: 8,
  /** Rolling friction: velocity kept per second. */
  friction: 0.86,
  dribbleSpeed: 235,
  passSpeed: 540,
  shootSpeed: 780,
  /** A shot leaves the ground with this much upward speed; gravity brings it back. */
  shootRise: 170,
  gravity: 520,
};

export const TEAMS = {
  home: { name: 'HARBOR FC', short: 'HAR', kit: '#19b8a6', trim: '#eafaf7', number: '#0b3b36' },
  away: { name: 'EMBER ROVERS', short: 'EMB', kit: '#e4572e', trim: '#fff3ec', number: '#4a1503' },
};

/** Formation spots, as fractions of the pitch, for each side's five players. */
export const FORMATION = {
  gk: [0.06, 0.5],
  def1: [0.24, 0.24],
  def2: [0.24, 0.76],
  fwd1: [0.46, 0.32],
  fwd2: [0.46, 0.68],
};

export const PALETTE = {
  backdrop: '#0d1f14',
  stripeA: '#2e8b57',
  stripeB: '#2a7d4f',
  line: 'rgba(255,255,255,0.92)',
  lineSoft: 'rgba(255,255,255,0.55)',
  net: 'rgba(255,255,255,0.85)',
  panel: 'rgba(8, 20, 13, 0.88)',
  text: '#f2f7f3',
  muted: '#a9bfae',
  gold: '#f2c94c',
  ball: '#f8f8f2',
  shadow: 'rgba(0,0,0,0.35)',
  banner: '#f2c94c',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the win tally is kept between visits (this browser only). */
export const BEST_KEY = 'striker-street.wins';

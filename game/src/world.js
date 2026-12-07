// The match itself: players, ball, goals, clock, stamina and the AI for both sides.
// Everything here runs on the seeded random only, so the same seed replays the same match.
import { BALL, CELEBRATION_SECONDS, FORMATION, GOAL, MATCH_SECONDS, PITCH, PLAYER, TEAMS } from './config.js';

export const EVENT_NONE = 0;
export const EVENT_GOAL_HOME = 1;
export const EVENT_GOAL_AWAY = 2;
export const EVENT_FULLTIME = 4;
export const EVENT_KICK = 8;
export const EVENT_SAVE = 16;
export const EVENT_WHISTLE = 32;

const CENTRE_Y = (PITCH.y0 + PITCH.y1) / 2;
const ROLES = ['gk', 'def1', 'def2', 'fwd1', 'fwd2'];

function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** Formation spot of a role, mirrored for the away side. */
function homeSpot(role, team) {
  const [fx, fy] = FORMATION[role];
  const x = team === 'home'
    ? PITCH.x0 + fx * (PITCH.x1 - PITCH.x0)
    : PITCH.x1 - fx * (PITCH.x1 - PITCH.x0);
  const y = PITCH.y0 + fy * (PITCH.y1 - PITCH.y0);
  return { x, y };
}

function makePlayer(team, role, number) {
  const spot = homeSpot(role, team);
  return {
    team, role, number,
    x: spot.x, y: spot.y, vx: 0, vy: 0,
    hx: spot.x, hy: spot.y,
    fx: team === 'home' ? 1 : -1, fy: 0,
    stamina: 100, controlled: false,
    contact: 0, kickCooldown: 0, dive: 0,
  };
}

export function createWorld(random) {
  const state = {
    players: [],
    ball: { x: 0, y: CENTRE_Y, z: 0, vz: 0, vx: 0, vy: 0, owner: null },
    score: { home: 0, away: 0 },
    clock: 0,
    phase: 'kickoff',
    celebration: 0,
    lastGoal: null,
    banner: '',
    excitement: 0,
    confetti: [],
    events: EVENT_NONE,
  };

  function resetPositions(kickoffTeam) {
    state.players = [];
    for (const team of ['home', 'away']) {
      ROLES.forEach((role, index) => {
        state.players.push(makePlayer(team, role, index + 1));
      });
    }
    state.ball.x = (PITCH.x0 + PITCH.x1) / 2;
    state.ball.y = CENTRE_Y;
    state.ball.z = 0;
    state.ball.vz = 0;
    state.ball.vx = 0;
    state.ball.vy = 0;
    state.ball.owner = null;
    if (kickoffTeam) {
      const kicker = state.players.find((p) => p.team === kickoffTeam && p.role === 'fwd1');
      state.ball.owner = kicker;
      state.ball.x = kicker.x;
      state.ball.y = kicker.y + 4;
    }
  }

  function reset() {
    state.score.home = 0;
    state.score.away = 0;
    state.clock = 0;
    state.phase = 'kickoff';
    state.celebration = 0;
    state.lastGoal = null;
    state.banner = '';
    state.excitement = 0;
    state.confetti = [];
    resetPositions('home');
  }

  function goalFor(team) {
    return team === 'home' ? PITCH.x1 : PITCH.x0;
  }

  function attackDirection(team) {
    return team === 'home' ? 1 : -1;
  }

  function goalkeeperOf(team) {
    return state.players.find((p) => p.team === team && p.role === 'gk');
  }

  function teamMates(team) {
    return state.players.filter((p) => p.team === team);
  }

  /** The home player the human (or the autopilot) steers right now. */
  function controlledPlayer() {
    return state.players.find((p) => p.controlled) ?? null;
  }

  function pickControlled() {
    for (const p of state.players) p.controlled = false;
    const ball = state.ball;
    let chosen = null;
    if (ball.owner && ball.owner.team === 'home') {
      chosen = ball.owner;
    } else {
      let best = Infinity;
      for (const p of state.players) {
        if (p.team !== 'home') continue;
        const d = distance(p.x, p.y, ball.x, ball.y);
        if (d < best) {
          best = d;
          chosen = p;
        }
      }
    }
    if (chosen) chosen.controlled = true;
    return chosen;
  }

  function movePlayer(player, mx, my, sprinting, dt) {
    const length = Math.hypot(mx, my);
    const nx = length > 0 ? mx / length : 0;
    const ny = length > 0 ? my / length : 0;
    const wantsSprint = sprinting && player.stamina > PLAYER.exhaustedAt && length > 0;
    if (wantsSprint) player.stamina = Math.max(0, player.stamina - PLAYER.sprintDrain * dt);
    else player.stamina = Math.min(100, player.stamina + PLAYER.regen * dt);
    const tired = player.stamina < PLAYER.exhaustedAt;
    const top = (wantsSprint ? PLAYER.sprintSpeed : PLAYER.maxSpeed) * (tired ? 0.78 : 1);
    player.vx += nx * PLAYER.accel * dt;
    player.vy += ny * PLAYER.accel * dt;
    const speed = Math.hypot(player.vx, player.vy);
    if (speed > top) {
      player.vx = (player.vx / speed) * top;
      player.vy = (player.vy / speed) * top;
    }
    if (length === 0) {
      player.vx *= Math.pow(0.0001, dt);
      player.vy *= Math.pow(0.0001, dt);
    }
    player.x = clamp(player.x + player.vx * dt, PITCH.x0 - 30, PITCH.x1 + 30);
    player.y = clamp(player.y + player.vy * dt, PITCH.y0 - 24, PITCH.y1 + 24);
    if (length > 0) {
      player.fx = nx;
      player.fy = ny;
    }
  }

  function kickBall(from, tx, ty, speed, rise) {
    const ball = state.ball;
    const dx = tx - ball.x;
    const dy = ty - ball.y;
    const length = Math.hypot(dx, dy) || 1;
    ball.vx = (dx / length) * speed;
    ball.vy = (dy / length) * speed;
    ball.vz = rise;
    ball.owner = null;
    from.kickCooldown = 0.35;
    state.events |= EVENT_KICK;
  }

  function shoot(player) {
    const goalX = goalFor(player.team);
    const aimY = CENTRE_Y + (random() - 0.5) * GOAL.halfHeight * 1.4;
    const dist = distance(player.x, player.y, goalX, aimY);
    const power = clamp(1 - dist / 1400, 0.55, 1);
    kickBall(player, goalX, aimY, BALL.shootSpeed * power, BALL.shootRise * (0.7 + random() * 0.6));
  }

  function passBall(player, toward) {
    const mates = teamMates(player.team).filter((m) => m !== player);
    let best = null;
    let bestScore = -Infinity;
    for (const mate of mates) {
      const dx = mate.x - player.x;
      const dy = mate.y - player.y;
      const length = Math.hypot(dx, dy) || 1;
      const alignment = toward ? (dx * toward.x + dy * toward.y) / length : 0;
      const forward = attackDirection(player.team) * (dx / length);
      const score = alignment * 2 + forward + (length < 420 ? 0.6 : 0) - length / 900;
      if (score > bestScore) {
        bestScore = score;
        best = mate;
      }
    }
    if (!best) return;
    const lead = 0.35;
    kickBall(player, best.x + best.vx * lead, best.y + best.vy * lead, BALL.passSpeed, 0);
  }

  function nearestOpponent(player) {
    let best = null;
    let bestDistance = Infinity;
    for (const other of state.players) {
      if (other.team === player.team) continue;
      const d = distance(player.x, player.y, other.x, other.y);
      if (d < bestDistance) {
        bestDistance = d;
        best = other;
      }
    }
    return best;
  }

  function nearestToBall(team) {
    let best = null;
    let bestDistance = Infinity;
    for (const p of state.players) {
      if (p.team !== team || p.role === 'gk') continue;
      const d = distance(p.x, p.y, state.ball.x, state.ball.y);
      if (d < bestDistance) {
        bestDistance = d;
        best = p;
      }
    }
    return best;
  }

  function steerGoalkeeper(gk, dt) {
    const ball = state.ball;
    const goalX = goalFor(gk.team === 'home' ? 'away' : 'home');
    const lineX = goalX + (gk.team === 'home' ? -14 : 14);
    const ballComing = Math.abs(ball.vx) > 240
      && Math.sign(ball.vx) === Math.sign(goalX - ball.x)
      && distance(ball.x, ball.y, goalX, CENTRE_Y) < 420;
    if (ballComing && gk.dive <= 0) {
      gk.dive = 0.55;
      const interceptY = clamp(ball.y + (ball.vy / ball.vx) * (goalX - ball.x), CENTRE_Y - GOAL.halfHeight - 30, CENTRE_Y + GOAL.halfHeight + 30);
      const dx = lineX - gk.x;
      const dy = interceptY - gk.y;
      const length = Math.hypot(dx, dy) || 1;
      gk.vx = (dx / length) * 520;
      gk.vy = (dy / length) * 520;
    }
    if (gk.dive > 0) {
      gk.dive -= dt;
      gk.x = clamp(gk.x + gk.vx * dt, PITCH.x0 - 30, PITCH.x1 + 30);
      gk.y = clamp(gk.y + gk.vy * dt, PITCH.y0 - 24, PITCH.y1 + 24);
      return;
    }
    const targetY = clamp(ball.y, CENTRE_Y - GOAL.halfHeight - 10, CENTRE_Y + GOAL.halfHeight + 10);
    movePlayer(gk, lineX - gk.x, targetY - gk.y, false, dt);
  }

  function steerAi(player, dt) {
    const ball = state.ball;
    const goalX = goalFor(player.team);
    if (ball.owner === player) {
      // Carry it upfield; pass when pressed, shoot when in range.
      const distToGoal = distance(player.x, player.y, goalX, CENTRE_Y);
      const nearestFoe = nearestOpponent(player);
      if (nearestFoe && distance(player.x, player.y, nearestFoe.x, nearestFoe.y) < 46) {
        passBall(player, null);
        return;
      }
      if (distToGoal < 300 && player.role !== 'gk') {
        shoot(player);
        return;
      }
      const mx = attackDirection(player.team);
      const my = clamp((CENTRE_Y - player.y) / 200, -1, 1) * 0.4;
      movePlayer(player, mx, my, false, dt);
      return;
    }
    if (player.role === 'gk') {
      steerGoalkeeper(player, dt);
      return;
    }
    const pressing = nearestToBall(player.team) === player;
    if (!ball.owner || ball.owner.team !== player.team) {
      if (pressing) {
        movePlayer(player, ball.x - player.x, ball.y - player.y, true, dt);
      } else {
        const sx = player.hx + (ball.x - (PITCH.x0 + PITCH.x1) / 2) * 0.25;
        const sy = player.hy + (ball.y - CENTRE_Y) * 0.25;
        movePlayer(player, sx - player.x, sy - player.y, false, dt);
      }
      return;
    }
    // Own team has the ball: find space upfield of it.
    const sx = player.hx + attackDirection(player.team) * 60 + (ball.x - (PITCH.x0 + PITCH.x1) / 2) * 0.3;
    const sy = player.hy + (ball.y - CENTRE_Y) * 0.3;
    movePlayer(player, sx - player.x, sy - player.y, false, dt);
  }

  function spawnConfetti(team) {
    const goalX = goalFor(team);
    const colours = ['#f2c94c', '#ffffff', TEAMS[team].kit, '#ff7a59'];
    for (let i = 0; i < 90; i += 1) {
      state.confetti.push({
        x: goalX + (random() - 0.5) * 260,
        y: CENTRE_Y + (random() - 0.5) * 200,
        vx: (random() - 0.5) * 160,
        vy: -40 - random() * 140,
        colour: colours[Math.floor(random() * colours.length)],
        life: 1.6 + random() * 1.2,
        size: 3 + random() * 4,
      });
    }
  }

  function scoreGoal(team) {
    state.score[team] += 1;
    state.lastGoal = team;
    state.phase = 'goal';
    state.celebration = CELEBRATION_SECONDS;
    state.excitement = 1;
    state.banner = team === 'home' ? 'GOAL! HARBOR FC!' : 'GOAL! EMBER ROVERS!';
    state.ball.vx = 0;
    state.ball.vy = 0;
    state.ball.vz = 0;
    state.ball.z = 0;
    state.ball.owner = null;
    spawnConfetti(team);
    state.events |= team === 'home' ? EVENT_GOAL_HOME : EVENT_GOAL_AWAY;
  }

  function updateBall(dt) {
    const ball = state.ball;
    if (ball.owner) {
      const owner = ball.owner;
      ball.x = owner.x + owner.fx * 20;
      ball.y = owner.y + owner.fy * 20;
      ball.z = 0;
      ball.vx = 0;
      ball.vy = 0;
      return;
    }
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    ball.z += ball.vz * dt;
    ball.vz -= BALL.gravity * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      ball.vz = 0;
    }
    ball.vx *= Math.pow(0.985, dt * 60);
    ball.vy *= Math.pow(0.985, dt * 60);
    // Goal mouths: the ball crosses the line under the bar and it is a goal.
    // Only during open play — in the celebration the ball rests in the net.
    const inMouth = Math.abs(ball.y - CENTRE_Y) < GOAL.halfHeight;
    if (state.phase === 'play' && ball.x < PITCH.x0 - GOAL.depth && inMouth && ball.z < GOAL.crossbar) {
      scoreGoal('away');
      return;
    }
    if (state.phase === 'play' && ball.x > PITCH.x1 + GOAL.depth && inMouth && ball.z < GOAL.crossbar) {
      scoreGoal('home');
      return;
    }
    // Walls and goal frames: bounce, never leave the arena.
    if (ball.x < PITCH.x0) {
      if (!inMouth || ball.z >= GOAL.crossbar) {
        ball.x = PITCH.x0;
        ball.vx = Math.abs(ball.vx) * 0.55;
      } else if (ball.x < PITCH.x0 - GOAL.depth) {
        ball.x = PITCH.x0 - GOAL.depth;
        ball.vx = Math.abs(ball.vx) * 0.4;
      }
    }
    if (ball.x > PITCH.x1) {
      if (!inMouth || ball.z >= GOAL.crossbar) {
        ball.x = PITCH.x1;
        ball.vx = -Math.abs(ball.vx) * 0.55;
      } else if (ball.x > PITCH.x1 + GOAL.depth) {
        ball.x = PITCH.x1 + GOAL.depth;
        ball.vx = -Math.abs(ball.vx) * 0.4;
      }
    }
    if (ball.y < PITCH.y0) {
      ball.y = PITCH.y0;
      ball.vy = Math.abs(ball.vy) * 0.55;
    }
    if (ball.y > PITCH.y1) {
      ball.y = PITCH.y1;
      ball.vy = -Math.abs(ball.vy) * 0.55;
    }
  }

  function trapAndTackle(dt) {
    const ball = state.ball;
    for (const p of state.players) {
      if (p.kickCooldown > 0) p.kickCooldown -= dt;
    }
    if (ball.owner) {
      const owner = ball.owner;
      // A defender leaning on the carrier can win it back.
      for (const foe of state.players) {
        if (foe.team === owner.team || foe.kickCooldown > 0) continue;
        const d = distance(foe.x, foe.y, ball.x, ball.y);
        if (d < 17) {
          foe.contact += dt;
          if (foe.contact > 0.55) {
            foe.contact = 0;
            foe.kickCooldown = 0.5;
            ball.owner = null;
            ball.vx = (foe.x - owner.x) * 4 + (random() - 0.5) * 120;
            ball.vy = (foe.y - owner.y) * 4 + (random() - 0.5) * 120;
            ball.vz = 40;
            return;
          }
        } else {
          foe.contact = 0;
        }
      }
      return;
    }
    if (ball.z > 30) return;
    const speed = Math.hypot(ball.vx, ball.vy);
    let best = null;
    let bestDistance = Infinity;
    for (const p of state.players) {
      const d = distance(p.x, p.y, ball.x, ball.y);
      if (d < bestDistance) {
        bestDistance = d;
        best = p;
      }
    }
    if (!best || bestDistance > PLAYER.trapRadius) return;
    // A flying ball is parried by a goalkeeper, not trapped.
    if (best.role === 'gk' && speed > 420) {
      ball.vx = -ball.vx * 0.5 + (random() - 0.5) * 160;
      ball.vy = -ball.vy * 0.5 + (random() - 0.5) * 160;
      ball.vz = 90;
      best.kickCooldown = 0.4;
      state.events |= EVENT_SAVE;
      return;
    }
    if (speed < 620) {
      ball.owner = best;
    }
  }

  function updateConfetti(dt) {
    for (const piece of state.confetti) {
      piece.x += piece.vx * dt;
      piece.y += piece.vy * dt;
      piece.vy += 260 * dt;
      piece.life -= dt;
    }
    state.confetti = state.confetti.filter((piece) => piece.life > 0 && piece.y < PITCH.y1 + 60);
    state.excitement = Math.max(0, state.excitement - dt * 0.25);
  }

  /**
   * One fixed step. `control` is what the human did this frame
   * ({move, sprint, shoot, pass, click}); with `auto` the home side is AI-driven too.
   */
  function step(dt, control, auto) {
    state.events = EVENT_NONE;
    if (state.phase === 'fulltime') {
      updateConfetti(dt);
      return state.events;
    }
    if (state.phase === 'goal') {
      state.celebration -= dt;
      updateBall(dt);
      updateConfetti(dt);
      if (state.celebration <= 0) {
        state.banner = '';
        state.phase = 'kickoff';
        resetPositions(state.lastGoal === 'home' ? 'away' : 'home');
        state.events |= EVENT_WHISTLE;
      }
      return state.events;
    }
    if (state.phase === 'kickoff') {
      state.phase = 'play';
      state.events |= EVENT_WHISTLE;
    }
    state.clock += dt;
    if (state.clock >= MATCH_SECONDS) {
      state.clock = MATCH_SECONDS;
      state.phase = 'fulltime';
      state.banner = state.score.home === state.score.away
        ? 'FULL TIME — DRAW'
        : state.score.home > state.score.away
          ? 'FULL TIME — HARBOR FC WIN!'
          : 'FULL TIME — EMBER ROVERS WIN!';
      state.events |= EVENT_FULLTIME | EVENT_WHISTLE;
      return state.events;
    }

    const controlled = pickControlled();
    for (const player of state.players) {
      if (player.team === 'away') {
        steerAi(player, dt);
      } else if (player === controlled && !auto) {
        const move = control?.move ?? { x: 0, y: 0 };
        movePlayer(player, move.x, move.y, control?.sprint ?? false, dt);
        if (state.ball.owner === player) {
          if (control?.shoot) shoot(player);
          else if (control?.pass) passBall(player, null);
          else if (control?.click) {
            const goalX = goalFor('home');
            const nearGoal = distance(control.click.x, control.click.y, goalX, CENTRE_Y) < 170;
            if (nearGoal) shoot(player);
            else {
              const dx = control.click.x - player.x;
              const dy = control.click.y - player.y;
              const length = Math.hypot(dx, dy) || 1;
              passBall(player, { x: dx / length, y: dy / length });
            }
          }
        }
      } else if (player.team === 'home') {
        steerAi(player, dt);
      }
    }
    updateBall(dt);
    trapAndTackle(dt);
    updateConfetti(dt);
    return state.events;
  }

  reset();

  return {
    state,
    reset,
    step,
    controlledPlayer,
    goalkeeperOf,
    /** Match clock as "MM:SS" (one match minute per real second). */
    clockText() {
      const total = Math.floor(state.clock);
      const minutes = Math.floor(total / 60);
      const seconds = total % 60;
      return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
    },
  };
}

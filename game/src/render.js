// Drawing only: the world's state and the current screen in, pixels out. The 1280x720
// pitch is scaled to fit the window and centred, the margin filled with the backdrop
// colour. The crowd is a ring of dots that jumps when the excitement rises; a shot that
// leaves the ground draws its shadow on the grass and the ball above it, smaller as it climbs.
import { FIELD, FONT, GOAL, PALETTE, PITCH, PLAYER, TEAMS } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const PANEL = { width: 640, top: 120, line: 34, bottom: 66 };
const CENTRE_Y = (PITCH.y0 + PITCH.y1) / 2;
const CROWD_COLOURS = ['#e8e4d8', '#d94f3d', '#4f8fd9', '#f2c94c', '#7ec850', '#e88bb0'];

/** The crowd dots are placed once, from a fixed seed, so they never shimmer between frames. */
function crowdDots() {
  let seed = 20261207;
  const next = () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };
  const dots = [];
  for (let x = 16; x < FIELD.width - 16; x += 18) {
    dots.push({ x, y: 26 + next() * 34, colour: CROWD_COLOURS[Math.floor(next() * CROWD_COLOURS.length)], phase: next() * 6.28 });
    dots.push({ x, y: FIELD.height - 26 - next() * 34, colour: CROWD_COLOURS[Math.floor(next() * CROWD_COLOURS.length)], phase: next() * 6.28 });
  }
  for (let y = PITCH.y0 + 20; y < PITCH.y1 - 20; y += 18) {
    dots.push({ x: 18 + next() * 22, y, colour: CROWD_COLOURS[Math.floor(next() * CROWD_COLOURS.length)], phase: next() * 6.28 });
    dots.push({ x: FIELD.width - 18 - next() * 22, y, colour: CROWD_COLOURS[Math.floor(next() * CROWD_COLOURS.length)], phase: next() * 6.28 });
  }
  return dots;
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const dots = crowdDots();
  let scale = 1;
  let offsetX = 0;
  let offsetY = 0;

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const width = Math.max(1, Math.floor(rect.width));
    const height = Math.max(1, Math.floor(rect.height));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    scale = Math.min(width / FIELD.width, height / FIELD.height);
    offsetX = (width - FIELD.width * scale) / 2;
    offsetY = (height - FIELD.height * scale) / 2;
  }

  function drawCrowd(state, time) {
    const jump = state.excitement * 7;
    for (const dot of dots) {
      const y = dot.y - Math.abs(Math.sin(time * 5 + dot.phase)) * jump;
      context.fillStyle = dot.colour;
      context.beginPath();
      context.arc(dot.x, y, 4, 0, 6.2832);
      context.fill();
    }
  }

  function drawPitch() {
    // Mowing stripes.
    const stripeWidth = (PITCH.x1 - PITCH.x0) / 12;
    for (let i = 0; i < 12; i += 1) {
      context.fillStyle = i % 2 === 0 ? PALETTE.stripeA : PALETTE.stripeB;
      context.fillRect(PITCH.x0 + i * stripeWidth, PITCH.y0, stripeWidth + 1, PITCH.y1 - PITCH.y0);
    }
    context.strokeStyle = PALETTE.line;
    context.lineWidth = 3;
    context.strokeRect(PITCH.x0, PITCH.y0, PITCH.x1 - PITCH.x0, PITCH.y1 - PITCH.y0);
    // Halfway line and centre circle.
    context.beginPath();
    context.moveTo((PITCH.x0 + PITCH.x1) / 2, PITCH.y0);
    context.lineTo((PITCH.x0 + PITCH.x1) / 2, PITCH.y1);
    context.stroke();
    context.beginPath();
    context.arc((PITCH.x0 + PITCH.x1) / 2, CENTRE_Y, 72, 0, 6.2832);
    context.stroke();
    context.fillStyle = PALETTE.line;
    context.beginPath();
    context.arc((PITCH.x0 + PITCH.x1) / 2, CENTRE_Y, 4, 0, 6.2832);
    context.fill();
    // Penalty boxes and six-yard boxes, both ends.
    for (const side of [0, 1]) {
      const x0 = side === 0 ? PITCH.x0 : PITCH.x1 - 168;
      context.strokeRect(x0, CENTRE_Y - 132, 168, 264);
      const sx0 = side === 0 ? PITCH.x0 : PITCH.x1 - 64;
      context.strokeRect(sx0, CENTRE_Y - 72, 64, 144);
      // Penalty spot.
      context.beginPath();
      context.arc(side === 0 ? PITCH.x0 + 118 : PITCH.x1 - 118, CENTRE_Y, 4, 0, 6.2832);
      context.fill();
      // Corner arcs.
      const cx = side === 0 ? PITCH.x0 : PITCH.x1;
      for (const cy of [PITCH.y0, PITCH.y1]) {
        context.beginPath();
        context.arc(cx, cy, 14, side === 0 ? (cy === PITCH.y0 ? 0 : -1.5708) : (cy === PITCH.y0 ? 1.5708 : 3.1416), side === 0 ? (cy === PITCH.y0 ? 1.5708 : 0) : (cy === PITCH.y0 ? 3.1416 : 1.5708));
        context.stroke();
      }
    }
  }

  function drawGoals() {
    for (const side of [0, 1]) {
      const x = side === 0 ? PITCH.x0 - GOAL.depth : PITCH.x1;
      context.fillStyle = 'rgba(255,255,255,0.08)';
      context.fillRect(x, CENTRE_Y - GOAL.halfHeight, GOAL.depth, GOAL.halfHeight * 2);
      context.strokeStyle = PALETTE.net;
      context.lineWidth = 2;
      context.strokeRect(x, CENTRE_Y - GOAL.halfHeight, GOAL.depth, GOAL.halfHeight * 2);
      context.beginPath();
      for (let gy = CENTRE_Y - GOAL.halfHeight + 12; gy < CENTRE_Y + GOAL.halfHeight; gy += 12) {
        context.moveTo(x, gy);
        context.lineTo(x + GOAL.depth, gy);
      }
      context.stroke();
      // Posts.
      context.fillStyle = '#ffffff';
      context.fillRect(side === 0 ? PITCH.x0 - 3 : PITCH.x1 - 3, CENTRE_Y - GOAL.halfHeight - 3, 6, 6);
      context.fillRect(side === 0 ? PITCH.x0 - 3 : PITCH.x1 - 3, CENTRE_Y + GOAL.halfHeight - 3, 6, 6);
    }
  }

  function drawPlayer(player, time) {
    const team = TEAMS[player.team];
    const bob = Math.hypot(player.vx, player.vy) > 40 ? Math.sin(time * 14 + player.number) * 1.5 : 0;
    // Shadow.
    context.fillStyle = PALETTE.shadow;
    context.beginPath();
    context.ellipse(player.x, player.y + PLAYER.radius * 0.75, PLAYER.radius * 0.9, PLAYER.radius * 0.4, 0, 0, 6.2832);
    context.fill();
    // Kit circle, ring for the controlled player, number on top.
    context.fillStyle = team.kit;
    context.beginPath();
    context.arc(player.x, player.y + bob, PLAYER.radius, 0, 6.2832);
    context.fill();
    context.strokeStyle = team.trim;
    context.lineWidth = 2.5;
    context.stroke();
    if (player.controlled) {
      context.strokeStyle = '#ffffff';
      context.lineWidth = 2.5;
      context.beginPath();
      context.arc(player.x, player.y + bob, PLAYER.radius + 5, 0, 6.2832);
      context.stroke();
      context.fillStyle = '#ffffff';
      context.beginPath();
      context.moveTo(player.x, player.y - PLAYER.radius - 16);
      context.lineTo(player.x - 6, player.y - PLAYER.radius - 26);
      context.lineTo(player.x + 6, player.y - PLAYER.radius - 26);
      context.closePath();
      context.fill();
    }
    if (player.role === 'gk') {
      context.strokeStyle = PALETTE.gold;
      context.lineWidth = 2;
      context.beginPath();
      context.arc(player.x, player.y + bob, PLAYER.radius - 4, 0, 6.2832);
      context.stroke();
    }
    context.fillStyle = team.number;
    context.font = `bold 15px ${FONT}`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(String(player.number), player.x, player.y + bob + 0.5);
  }

  function drawBall(ball) {
    const height = ball.z;
    const lift = height * 0.55;
    const shadowScale = Math.max(0.45, 1 - height / 260);
    context.fillStyle = PALETTE.shadow;
    context.beginPath();
    context.ellipse(ball.x, ball.y + 6, 9 * shadowScale, 4.5 * shadowScale, 0, 0, 6.2832);
    context.fill();
    context.fillStyle = PALETTE.ball;
    context.beginPath();
    context.arc(ball.x, ball.y - lift, 8, 0, 6.2832);
    context.fill();
    context.strokeStyle = '#222222';
    context.lineWidth = 1.5;
    context.stroke();
    context.fillStyle = '#222222';
    context.beginPath();
    context.arc(ball.x, ball.y - lift, 2.5, 0, 6.2832);
    context.fill();
  }

  function drawConfetti(state) {
    for (const piece of state.confetti) {
      context.globalAlpha = Math.max(0, Math.min(1, piece.life));
      context.fillStyle = piece.colour;
      context.fillRect(piece.x, piece.y, piece.size, piece.size * 0.6);
    }
    context.globalAlpha = 1;
  }

  function drawScoreboard(state, clockText, screen) {
    const width = 460;
    const height = 56;
    const x = (FIELD.width - width) / 2;
    const y = 8;
    context.fillStyle = PALETTE.panel;
    context.beginPath();
    context.roundRect(x, y, width, height, 10);
    context.fill();
    context.font = `bold 24px ${FONT}`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillStyle = TEAMS.home.kit;
    context.fillText('HAR', x + 52, y + height / 2);
    context.fillStyle = PALETTE.text;
    context.fillText(`${state.score.home}  —  ${state.score.away}`, x + width / 2, y + height / 2);
    context.fillStyle = TEAMS.away.kit;
    context.fillText('EMB', x + width - 52, y + height / 2);
    context.font = `600 20px ${FONT}`;
    context.fillStyle = PALETTE.gold;
    context.fillText(clockText, x + width / 2, y + height + 18);
    context.font = `500 13px ${FONT}`;
    context.fillStyle = PALETTE.muted;
    context.textAlign = 'left';
    context.fillText(screen === SCREEN_PLAY ? 'WASD / arrows move · Shift sprint · X shoot · Z pass · click to pass' : '', 16, FIELD.height - 14);
  }

  function drawStamina(state) {
    const controlled = state.players.find((p) => p.controlled);
    if (!controlled) return;
    const width = 220;
    const height = 10;
    const x = (FIELD.width - width) / 2;
    const y = FIELD.height - 34;
    context.fillStyle = 'rgba(0,0,0,0.55)';
    context.beginPath();
    context.roundRect(x - 8, y - 18, width + 16, 34, 8);
    context.fill();
    context.fillStyle = '#1c2b21';
    context.fillRect(x, y, width, height);
    context.fillStyle = controlled.stamina > 30 ? '#7ec850' : '#e5534b';
    context.fillRect(x, y, (width * controlled.stamina) / 100, height);
    context.font = `600 11px ${FONT}`;
    context.fillStyle = PALETTE.muted;
    context.textAlign = 'center';
    context.fillText(`STAMINA  #${controlled.number}`, x + width / 2, y - 6);
  }

  function drawBanner(state) {
    if (!state.banner) return;
    const pulse = 1 + Math.sin(performance.now() / 160) * 0.03;
    context.save();
    context.translate(FIELD.width / 2, 300);
    context.scale(pulse, pulse);
    context.font = `900 64px ${FONT}`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.lineWidth = 10;
    context.strokeStyle = 'rgba(0,0,0,0.6)';
    context.strokeText(state.banner, 0, 0);
    context.fillStyle = PALETTE.banner;
    context.fillText(state.banner, 0, 0);
    context.restore();
    if (state.phase === 'goal') {
      context.font = `600 22px ${FONT}`;
      context.fillStyle = PALETTE.text;
      context.textAlign = 'center';
      context.fillText(`${TEAMS.home.short} ${state.score.home} — ${state.score.away} ${TEAMS.away.short}`, FIELD.width / 2, 348);
    }
  }

  function drawPanel(lines, prompt, best) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = 'rgba(6, 16, 10, 0.92)';
    context.beginPath();
    context.roundRect(x, y, PANEL.width, height, 16);
    context.fill();
    context.strokeStyle = PALETTE.gold;
    context.lineWidth = 2;
    context.stroke();
    let lineY = y + 58;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.font = `900 44px ${FONT}`;
    context.fillStyle = PALETTE.gold;
    context.fillText(lines[0], FIELD.width / 2, lineY);
    lineY += 54;
    context.font = `500 20px ${FONT}`;
    context.fillStyle = PALETTE.text;
    for (let i = 1; i < lines.length; i += 1) {
      context.fillText(lines[i], FIELD.width / 2, lineY);
      lineY += PANEL.line;
    }
    context.font = `600 20px ${FONT}`;
    context.fillStyle = PALETTE.muted;
    context.fillText(prompt, FIELD.width / 2, y + height - 34);
    if (best > 0) {
      context.font = `600 16px ${FONT}`;
      context.fillStyle = PALETTE.gold;
      context.fillText(`Matches won: ${best}`, FIELD.width / 2, y + height - 58);
    }
  }

  return {
    draw(state, screen, best, clockText) {
      resize();
      const time = performance.now() / 1000;
      context.setTransform(1, 0, 0, 1, 0, 0);
      context.fillStyle = PALETTE.backdrop;
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.setTransform(scale, 0, 0, scale, offsetX, offsetY);
      drawCrowd(state, time);
      drawPitch();
      drawGoals();
      for (const player of state.players) drawPlayer(player, time);
      drawBall(state.ball);
      drawConfetti(state);
      drawScoreboard(state, clockText, screen);
      if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED) drawStamina(state);
      // The banner is the in-play celebration; on the full-time screen the panel
      // already states the result, so the banner would only bleed through it.
      if (screen !== SCREEN_OVER) drawBanner(state);
      if (screen === SCREEN_TITLE) {
        drawPanel(
          ['STRIKER STREET', 'Harbor FC vs Ember Rovers — 5-a-side, 90 minutes in 90 seconds.', 'Dribble, pass, sprint and shoot. First to the final whistle wins.'],
          'Press Space or click to kick off',
          best,
        );
      } else if (screen === SCREEN_PAUSED) {
        drawPanel(['PAUSED', 'Take a breath. The crowd waits.'], 'Press P or Space to resume', best);
      } else if (screen === SCREEN_OVER) {
        const result = state.score.home > state.score.away
          ? 'HARBOR FC WIN THE MATCH!'
          : state.score.home < state.score.away
            ? 'EMBER ROVERS WIN THE MATCH'
            : 'IT ENDS ALL SQUARE';
        drawPanel(
          ['FULL TIME', `${TEAMS.home.name} ${state.score.home} — ${state.score.away} ${TEAMS.away.name}`, result],
          'Press Space or click to play again',
          best,
        );
      }
    },
  };
}

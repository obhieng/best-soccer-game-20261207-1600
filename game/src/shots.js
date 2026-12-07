// The screenshot scenes behind ?shot=start|play|goal|end. Each one plays the real rules
// forward from a fresh world for a fixed number of steps, with the home side driven by the
// same AI that steers the away side, so the frame is what a real match looks like and the
// same seed always gives the same frame.
import { STEP } from './config.js';
import { EVENT_FULLTIME, EVENT_GOAL_AWAY, EVENT_GOAL_HOME } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 6;
const PLAY_SECONDS = 34;
const MATCH_LIMIT_SECONDS = 400;

function playFor(world, seconds, stopOn) {
  const steps = Math.floor(seconds / STEP);
  for (let index = 0; index < steps; index += 1) {
    const events = world.step(STEP, null, true);
    if (stopOn && (events & stopOn)) return events;
    if (events & EVENT_FULLTIME) return events;
  }
  return 0;
}

/**
 * Set `world` to the named scene (start, play, goal or end; any other name is start) and
 * return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'goal' && name !== 'end') {
    playFor(world, START_SECONDS, 0);
    world.state.clock = 0;
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'play') {
    playFor(world, PLAY_SECONDS, 0);
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'goal') {
    // Play until somebody scores, then freeze mid-celebration.
    const events = playFor(world, MATCH_LIMIT_SECONDS, EVENT_GOAL_HOME | EVENT_GOAL_AWAY);
    void events;
    return { screen: SCREEN_PLAY, best: 0 };
  }
  // End: a whole match, played out to the final whistle (celebrations eat steps, so the
  // limit is generous and the loop stops the moment full time is reached).
  playFor(world, MATCH_LIMIT_SECONDS, 0);
  return { screen: SCREEN_OVER, best: 0 };
}

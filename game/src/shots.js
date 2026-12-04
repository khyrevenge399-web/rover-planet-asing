// The screenshot scenes behind ?shot=start|play|discover|end. Each one plays the real rules
// forward from a fresh world for a fixed number of steps, steered by a simple autopilot (drive
// to the nearest unfinished site, scan it, collect its samples, move on; detour to the lander
// when energy runs low), so the frame is what a real game looks like and the same seed always
// gives the same frame.
import { MISSION, ROVER, STEP } from './config.js';
import { EVENT_OVER, EVENT_WIN } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';

const START_SECONDS = 4;
const PLAY_SECONDS = 24;
const DISCOVER_SECONDS = 55;
const END_LIMIT_SECONDS = 600;
const SAMPLE = 1 / 30;

/** The site the autopilot is working on: the nearest one not yet finished. */
function targetSite(state) {
  let best = null;
  let bestD = Infinity;
  for (const site of state.sites) {
    if (site.scanned && site.samples >= MISSION.samplesPerSite) continue;
    const d = Math.abs(site.x - state.rover.x);
    if (d < bestD) {
      bestD = d;
      best = site;
    }
  }
  return best;
}

function autopilot(state, ctx) {
  const rover = state.rover;
  // Low energy: latch a recharge trip to the lander until the battery is nearly full.
  // The threshold leaves room for the drive home from the far sites.
  if (state.energy < 45) ctx.recharging = true;
  if (ctx.recharging) {
    if (state.energy > 85) ctx.recharging = false;
    else if (rover.x > 120) return { dir: -1, scan: false, targetX: null };
    else return { dir: 0, scan: false, targetX: null };
  }
  const site = targetSite(state);
  if (!site) return { dir: 0, scan: false, targetX: null };
  const dx = site.x - rover.x;
  if (Math.abs(dx) > ROVER.scanRange - 20) {
    return { dir: dx > 0 ? 1 : -1, scan: false, targetX: null };
  }
  return { dir: 0, scan: true, targetX: null };
}

/**
 * Set `world` to the named scene (start, play, discover or end; any other name is start) and
 * return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'discover' && name !== 'end') {
    for (let index = 0; index < START_SECONDS / STEP; index += 1) world.step(STEP, { dir: 0, scan: false, targetX: null }, true);
    return { screen: SCREEN_TITLE, best: 0 };
  }
  const limit = name === 'end' ? END_LIMIT_SECONDS : name === 'discover' ? DISCOVER_SECONDS : PLAY_SECONDS;
  const ctx = { recharging: false };
  let events = 0;
  for (let index = 0; index < limit / STEP; index += 1) {
    events = world.step(STEP, autopilot(world.state, ctx), false);
    if (events & (EVENT_OVER | EVENT_WIN)) break;
  }
  const over = world.state.over;
  const won = world.state.won;
  return { screen: won ? SCREEN_WIN : over ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
}

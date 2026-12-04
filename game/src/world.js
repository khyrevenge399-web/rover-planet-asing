// The game's rules and state, with no drawing and no browser in it: the rover, the planet's
// terrain and rocks, the six survey sites, scanning and sampling, energy, resources, the
// discovery log, score and the win/lose conditions. step() advances one fixed step and returns
// what happened as bit flags, so the caller can react without the world knowing about screens
// or sound. Nothing here allocates after createWorld returns (the log reuses its slots).
import { ENERGY, FIELD, MISSION, RESOURCE_POINTS, ROVER, SITES, WORLD_WIDTH } from './config.js';

export const EVENT_SCAN = 1;
export const EVENT_COLLECT = 2;
export const EVENT_HIT = 4;
export const EVENT_WIN = 8;
export const EVENT_OVER = 16;

const LOG_MAX = 6;

function terrainHeightAt(phases, x) {
  return (
    352 +
    26 * Math.sin(x * 0.0016 + phases[0]) +
    14 * Math.sin(x * 0.0042 + phases[1]) +
    8 * Math.sin(x * 0.0091 + phases[2])
  );
}

export function createWorld(random) {
  // The planet itself, fixed for this seed: terrain phases, stars, rocks.
  const phases = [random() * 6.283, random() * 6.283, random() * 6.283];
  const stars = [];
  for (let i = 0; i < 90; i += 1) {
    stars.push({ x: random() * FIELD.width, y: random() * 250, r: 0.6 + random() * 1.4, tw: random() * 6.283 });
  }
  const rocks = [];
  for (let i = 0; i < 15; i += 1) {
    const x = 320 + random() * (WORLD_WIDTH - 640);
    if (SITES.some((s) => Math.abs(s.x - x) < 150)) continue;
    rocks.push({ x, w: 18 + random() * 14, h: 12 + random() * 10 });
  }

  const rover = { x: 90, vx: 0, dir: 1 };
  const sites = SITES.map((s) => ({ ...s, scanned: false, samples: 0, scanProgress: 0 }));
  const logSlots = [];
  for (let i = 0; i < LOG_MAX; i += 1) logSlots.push({ t: '', text: '' });
  const resources = { mineral: 0, kristal: 0, data: 0 };
  const state = {
    rover,
    sites,
    rocks,
    stars,
    phases,
    resources,
    log: logSlots,
    logCount: 0,
    energy: ENERGY.max,
    samples: 0,
    scanned: 0,
    score: 0,
    elapsed: 0,
    cameraX: 0,
    scanning: null, // the site being scanned, or null
    collectTimer: 0,
    hitCooldown: 0,
    over: false,
    won: false,
  };

  function missionClock() {
    const total = Math.floor(state.elapsed);
    const mm = String(Math.floor(total / 60)).padStart(2, '0');
    const ss = String(total % 60).padStart(2, '0');
    return `Sol 1 · ${mm}:${ss}`;
  }

  function addLog(text) {
    const slot = logSlots[state.logCount % LOG_MAX];
    slot.t = missionClock();
    slot.text = text;
    state.logCount += 1;
  }

  function groundY(x) {
    return terrainHeightAt(phases, x);
  }

  function nearestSite(range) {
    let best = null;
    let bestD = Infinity;
    for (const site of sites) {
      const d = Math.abs(site.x - rover.x);
      if (d < range && d < bestD) {
        best = site;
        bestD = d;
      }
    }
    return best;
  }

  function recomputeScore() {
    state.score =
      resources.mineral * RESOURCE_POINTS.mineral +
      resources.kristal * RESOURCE_POINTS.kristal +
      resources.data * RESOURCE_POINTS.data +
      state.scanned * 50;
  }

  function reset() {
    rover.x = 90;
    rover.vx = 0;
    rover.dir = 1;
    for (const site of sites) {
      site.scanned = false;
      site.samples = 0;
      site.scanProgress = 0;
    }
    resources.mineral = 0;
    resources.kristal = 0;
    resources.data = 0;
    state.logCount = 0;
    for (const slot of logSlots) {
      slot.t = '';
      slot.text = '';
    }
    state.energy = ENERGY.max;
    state.samples = 0;
    state.scanned = 0;
    state.score = 0;
    state.elapsed = 0;
    state.cameraX = 0;
    state.scanning = null;
    state.collectTimer = 0;
    state.hitCooldown = 0;
    state.over = false;
    state.won = false;
    addLog('Rover R-7 mendarat di planet Veloria. Misi: survei 6 situs, kumpulkan 30 sampel.');
  }

  /**
   * One fixed step. `control` is { dir (-1, 0, 1), scan (held), targetX (world x to drive to,
   * or null) }. With `harmless` set (the title screen's backdrop) the rover idles and nothing
   * drains, scores or ends.
   */
  function step(dt, control, harmless) {
    let events = 0;
    state.elapsed += dt;
    if (state.hitCooldown > 0) state.hitCooldown -= dt;

    // Steering: a mouse target overrides the keys.
    let dir = control.dir;
    if (control.targetX !== null && control.targetX !== undefined) {
      const dx = control.targetX - rover.x;
      dir = Math.abs(dx) < 6 ? 0 : dx > 0 ? 1 : -1;
    }
    const scanning = state.scanning !== null;
    if (!harmless && !scanning) {
      if (dir !== 0) {
        rover.vx += dir * ROVER.accel * dt;
        rover.dir = dir;
      } else {
        const f = ROVER.friction * dt;
        rover.vx = Math.abs(rover.vx) <= f ? 0 : rover.vx - Math.sign(rover.vx) * f;
      }
      rover.vx = Math.max(-ROVER.maxSpeed, Math.min(ROVER.maxSpeed, rover.vx));
      rover.x += rover.vx * dt;
    }

    // Rocks: ramming one at speed costs energy and throws the rover back a little, and
    // crawling over one is slow — but a rock never blocks the road for good, so the mission
    // can always be finished.
    let onRock = false;
    for (const rock of rocks) {
      const overlap = rover.x + ROVER.width / 2 > rock.x - rock.w / 2 && rover.x - ROVER.width / 2 < rock.x + rock.w / 2;
      if (!overlap) continue;
      onRock = true;
      if (Math.abs(rover.vx) > 150 && state.hitCooldown <= 0) {
        rover.vx *= 0.4;
        state.energy = Math.max(0, state.energy - ENERGY.rockHit);
        state.hitCooldown = 1;
        events |= EVENT_HIT;
      }
    }
    if (onRock) rover.vx = Math.max(-90, Math.min(90, rover.vx));
    rover.x = Math.max(40, Math.min(WORLD_WIDTH - 40, rover.x));

    // Energy: driving and scanning drain it; parked at the lander recharges it.
    if (!harmless) {
      const atLander = rover.x < 180;
      if (atLander && Math.abs(rover.vx) < 5) state.energy = Math.min(ENERGY.max, state.energy + ENERGY.landerRecharge * dt);
      else {
        let drain = ENERGY.idleDrain;
        if (Math.abs(rover.vx) > 5) drain += ENERGY.driveDrain;
        if (scanning) drain += ENERGY.scanDrain;
        state.energy = Math.max(0, state.energy - drain * dt);
      }
      if (state.energy <= 0 && rover.x >= 180) {
        state.over = true;
        return events | EVENT_OVER;
      }
    }

    // Scan / collect: hold E (or click a site) near a site.
    if (!harmless && control.scan && !state.over && !state.won) {
      const site = nearestSite(ROVER.scanRange);
      if (site && !site.scanned) {
        state.scanning = site;
        site.scanProgress += dt / MISSION.scanSeconds;
        if (site.scanProgress >= 1) {
          site.scanned = true;
          state.scanning = null;
          state.scanned += 1;
          state.resources.data += 1;
          recomputeScore();
          addLog(`Pindai ${site.name}: ${site.blurb}`);
          events |= EVENT_SCAN;
          if (state.scanned >= MISSION.sitesToWin && state.samples >= MISSION.samplesToWin) {
            state.won = true;
            return events | EVENT_WIN;
          }
        }
      } else if (site && site.scanned && site.samples < MISSION.samplesPerSite) {
        state.collectTimer -= dt;
        if (state.collectTimer <= 0) {
          state.collectTimer = 0.45;
          site.samples += 1;
          state.samples += 1;
          state.resources[site.resource] += 1;
          recomputeScore();
          addLog(`Sampel ${site.resource} dari ${site.name} (${site.samples}/${MISSION.samplesPerSite}).`);
          events |= EVENT_COLLECT;
          if (state.scanned >= MISSION.sitesToWin && state.samples >= MISSION.samplesToWin) {
            state.won = true;
            return events | EVENT_WIN;
          }
        }
      } else {
        state.scanning = null;
      }
    } else {
      state.scanning = null;
    }

    state.cameraX = Math.max(0, Math.min(WORLD_WIDTH - FIELD.width, rover.x - FIELD.width / 2));
    return events;
  }

  reset();
  return { state, reset, step, groundY };
}

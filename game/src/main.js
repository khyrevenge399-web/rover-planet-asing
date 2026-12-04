// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s steps
// (several in a slow frame, none in a fast one), and the renderer paints what is there. The game
// moves between five screens: title, play, paused, game over and mission complete. Sounds are
// tiny WebAudio bleeps, synthesised at runtime, so the game ships no audio files.
//
// ?seed=N fixes the planet. ?shot=start|play|discover|end (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a screenshot.
import { BEST_KEY, MISSION, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_COLLECT, EVENT_HIT, EVENT_OVER, EVENT_SCAN, EVENT_WIN } from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas, world);

// Read-only probe for automated play-tests (score, energy, progress, rover position).
window.__debugState = () => ({
  score: world.state.score,
  energy: Math.round(world.state.energy * 10) / 10,
  scanned: world.state.scanned,
  samples: world.state.samples,
  x: Math.round(world.state.rover.x),
  over: world.state.over,
  won: world.state.won,
});

/** Tiny synth: one oscillator blip per game event, nothing fetched, nothing stored. */
const sound = (() => {
  let context = null;
  let muted = false;
  function ensure() {
    if (context === null) {
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        context = AC ? new AC() : null;
      } catch {
        context = null;
      }
    }
    if (context && context.state === 'suspended') context.resume().catch(() => {});
    return context;
  }
  function blip(freq, dur, type, gain) {
    if (muted) return;
    const ac = ensure();
    if (!ac) return;
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    g.gain.setValueAtTime(gain, ac.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dur);
    osc.connect(g);
    g.connect(ac.destination);
    osc.start();
    osc.stop(ac.currentTime + dur);
  }
  return {
    toggleMute() {
      muted = !muted;
      return muted;
    },
    isMuted() {
      return muted;
    },
    scan() {
      blip(880, 0.12, 'sine', 0.12);
      window.setTimeout(() => blip(1318, 0.14, 'sine', 0.12), 110);
    },
    collect() {
      blip(1046, 0.09, 'triangle', 0.14);
    },
    hit() {
      blip(140, 0.2, 'sawtooth', 0.16);
    },
    win() {
      [523, 659, 784, 1046].forEach((f, i) => window.setTimeout(() => blip(f, 0.22, 'triangle', 0.14), i * 130));
    },
    over() {
      [330, 262, 196].forEach((f, i) => window.setTimeout(() => blip(f, 0.25, 'sine', 0.12), i * 160));
    },
  };
})();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, false);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas, (screenX) => world.state.cameraX + screenX);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let muted = false;
  let accumulator = 0;
  let last = performance.now();
  let driveTarget = null;

  // Screen readers (and anyone watching the page's text) hear the screen changes and each hit.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    driveTarget = null;
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Bermain. Survei 6 situs dan kumpulkan 30 sampel.');
  }

  function endGame(won) {
    screen = won ? SCREEN_WIN : SCREEN_OVER;
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    if (won) {
      sound.win();
      announce(`Misi selesai! Skor ${world.state.score}. Terbaik ${best}.`);
    } else {
      sound.over();
      announce(`Rover kehabisan energi. Skor ${world.state.score}. Terbaik ${best}.`);
    }
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      muted = sound.toggleMute();
      announce(muted ? 'Suara mati.' : 'Suara hidup.');
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_WIN)) startGame();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Jeda.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Bermain.');
    }
    const target = input.takeTarget();
    if (target !== null) driveTarget = Math.max(40, Math.min(3800, target));
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, { dir: 0, scan: false, targetX: null }, true);
      return;
    }
    const control = { dir: input.direction(), scan: input.scanHeld(), targetX: driveTarget };
    const events = world.step(STEP, control, false);
    if (control.dir !== 0) driveTarget = null;
    if (events & EVENT_WIN) endGame(true);
    else if (events & EVENT_OVER) endGame(false);
    else {
      if (events & EVENT_SCAN) {
        sound.scan();
        announce('Situs dipindai.');
      }
      if (events & EVENT_COLLECT) sound.collect();
      if (events & EVENT_HIT) {
        sound.hit();
        announce('Menabrak batu! Energi berkurang.');
      }
    }
    // The mouse-scan latch ends once there is nothing to do where the rover stands.
    if (input.scanHeld()) {
      const near = world.state.sites.some(
        (s) => Math.abs(s.x - world.state.rover.x) < 110 && (!s.scanned || s.samples < MISSION.samplesPerSite),
      );
      if (!near) input.clearScanLatch();
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best, muted);
  }

  // Leaving the tab pauses a running game rather than letting the battery drain unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Jeda.');
    }
  });

  announce('Rover Planet Asing. Tekan Spasi atau klik untuk mulai.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();

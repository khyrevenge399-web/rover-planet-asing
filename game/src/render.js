// Drawing only: the world's state and the current screen in, pixels out. The 1280x480
// playfield is scaled to fit the window and centred, the margin filled with the backdrop
// colour. Flat shapes, gradients and canvas text for the HUD, the minimap, the discovery log
// and the panels. Text that holds a number is rebuilt only when the number changes, so a
// frame allocates nothing.
import { FIELD, FONT, MISSION, PALETTE, RESOURCE_LABEL, WORLD_WIDTH } from './config.js';
import { ROVER } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

const PANEL = { width: 640, top: 118, line: 30, bottom: 64 };

function cachedLabel(prefix) {
  let value = null;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

export function createRenderer(canvas, world) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const mineralLabel = cachedLabel('◆ Mineral ');
  const kristalLabel = cachedLabel('◆ Kristal ');
  const dataLabel = cachedLabel('◆ Data ');
  const sitesLabel = cachedLabel('Situs ');
  const scoreLabel = cachedLabel('Skor ');
  const bestLabel = cachedLabel('Terbaik ');
  const finalLabel = cachedLabel('Skor ');
  const energyLabel = cachedLabel('');

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align) {
    if (!fonts.has(size)) fonts.set(size, `${size}px ${FONT}`);
    context.font = fonts.get(size);
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(value, x, y);
  }

  function sky(state, time) {
    const grad = context.createLinearGradient(0, 0, 0, FIELD.height);
    grad.addColorStop(0, PALETTE.skyTop);
    grad.addColorStop(1, PALETTE.skyBottom);
    context.fillStyle = grad;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    // Stars, barely moving with the camera.
    for (const star of state.stars) {
      const sx = (((star.x - state.cameraX * 0.05) % FIELD.width) + FIELD.width) % FIELD.width;
      const tw = 0.5 + 0.5 * Math.sin(time * 1.5 + star.tw);
      context.globalAlpha = 0.35 + 0.65 * tw;
      context.fillStyle = '#e8ecff';
      context.beginPath();
      context.arc(sx, star.y, star.r, 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
    // The ringed giant Veloria Prime, hanging over the eastern sky.
    const px = 1020 - state.cameraX * 0.08;
    const py = 92;
    context.fillStyle = PALETTE.planet;
    context.beginPath();
    context.arc(px, py, 58, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = 'rgba(0,0,0,0.18)';
    context.beginPath();
    context.arc(px - 14, py - 10, 44, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = PALETTE.planetRing;
    context.lineWidth = 7;
    context.beginPath();
    context.ellipse(px, py, 92, 20, -0.32, 0, Math.PI * 2);
    context.stroke();
    // Two small moons.
    context.fillStyle = PALETTE.moon;
    context.beginPath();
    context.arc(300 - state.cameraX * 0.03, 64, 13, 0, Math.PI * 2);
    context.arc(430 - state.cameraX * 0.03, 44, 8, 0, Math.PI * 2);
    context.fill();
  }

  function mountains(state, factor, baseY, color, amp) {
    context.fillStyle = color;
    context.beginPath();
    context.moveTo(0, FIELD.height);
    const off = state.cameraX * factor;
    for (let x = 0; x <= FIELD.width; x += 16) {
      const wx = x + off;
      const y = baseY - amp * (0.6 + 0.4 * Math.sin(wx * 0.004 + 1.7)) * (0.6 + 0.4 * Math.sin(wx * 0.011));
      context.lineTo(x, y);
    }
    context.lineTo(FIELD.width, FIELD.height);
    context.closePath();
    context.fill();
  }

  function terrain(state) {
    const cam = state.cameraX;
    context.beginPath();
    context.moveTo(-4, FIELD.height);
    for (let x = -16; x <= FIELD.width + 16; x += 16) {
      context.lineTo(x, world.groundY(x + cam));
    }
    context.lineTo(FIELD.width + 4, FIELD.height);
    context.closePath();
    const grad = context.createLinearGradient(0, 300, 0, FIELD.height);
    grad.addColorStop(0, PALETTE.groundTop);
    grad.addColorStop(0.35, PALETTE.ground);
    grad.addColorStop(1, PALETTE.groundDark);
    context.fillStyle = grad;
    context.fill();
    // A darker crust line along the surface.
    context.strokeStyle = 'rgba(0,0,0,0.35)';
    context.lineWidth = 3;
    context.beginPath();
    for (let x = -16; x <= FIELD.width + 16; x += 16) {
      const y = world.groundY(x + cam);
      if (x === -16) context.moveTo(x, y);
      else context.lineTo(x, y);
    }
    context.stroke();
  }

  function drawLander(state) {
    const x = 90 - state.cameraX;
    if (x < -160 || x > FIELD.width + 160) return;
    const gy = world.groundY(90);
    context.fillStyle = PALETTE.lander;
    context.fillRect(x - 34, gy - 58, 68, 34); // body
    context.fillStyle = '#9aa3b5';
    context.fillRect(x - 44, gy - 26, 10, 26); // legs
    context.fillRect(x + 34, gy - 26, 10, 26);
    context.fillRect(x - 50, gy - 4, 100, 5);
    context.strokeStyle = PALETTE.lander;
    context.lineWidth = 4;
    context.beginPath();
    context.moveTo(x, gy - 58);
    context.lineTo(x + 22, gy - 84);
    context.stroke();
    context.beginPath();
    context.arc(x + 26, gy - 86, 12, Math.PI, 0);
    context.stroke();
    const blink = Math.floor(state.elapsed * 2) % 2 === 0;
    context.fillStyle = blink ? '#ff5d5d' : '#7a2020';
    context.beginPath();
    context.arc(x, gy - 64, 4, 0, Math.PI * 2);
    context.fill();
    text('LANDER', x, gy - 96, 13, PALETTE.muted, 'center');
  }

  function drawSite(state, site) {
    const x = site.x - state.cameraX;
    if (x < -220 || x > FIELD.width + 220) return;
    const gy = world.groundY(site.x);
    const done = site.scanned && site.samples >= MISSION.samplesPerSite;
    // Beacon beam while the site still has work to do.
    if (!done) {
      const pulse = 0.25 + 0.15 * Math.sin(state.elapsed * 2.4 + site.x);
      context.fillStyle = site.color;
      context.globalAlpha = pulse;
      context.beginPath();
      context.moveTo(x - 7, gy - 8);
      context.lineTo(x + 7, gy - 8);
      context.lineTo(x + 2, gy - 150);
      context.lineTo(x - 2, gy - 150);
      context.closePath();
      context.fill();
      context.globalAlpha = 1;
    }
    context.fillStyle = site.color;
    if (site.kind === 'crater') {
      context.beginPath();
      context.ellipse(x, gy - 2, 64, 12, 0, 0, Math.PI * 2);
      context.fillStyle = '#2c1f16';
      context.fill();
      context.fillStyle = site.color;
      for (let i = 0; i < 5; i += 1) {
        const sx = x - 44 + i * 22;
        context.beginPath();
        context.moveTo(sx, gy - 4);
        context.lineTo(sx + 8, gy - 30 - (i % 2) * 8);
        context.lineTo(sx + 16, gy - 4);
        context.closePath();
        context.fill();
      }
    } else if (site.kind === 'crystal') {
      for (let i = 0; i < 6; i += 1) {
        const sx = x - 50 + i * 20;
        const h = 34 + ((i * 37) % 34);
        context.beginPath();
        context.moveTo(sx, gy);
        context.lineTo(sx + 10, gy - h);
        context.lineTo(sx + 20, gy);
        context.closePath();
        context.fill();
      }
    } else if (site.kind === 'ruins') {
      for (let i = 0; i < 3; i += 1) {
        const sx = x - 48 + i * 40;
        context.fillRect(sx, gy - 58 - (i % 2) * 14, 18, 58 + (i % 2) * 14);
      }
      context.fillRect(x - 58, gy - 84, 116, 10);
      context.fillStyle = '#1a1438';
      context.font = '15px ' + FONT;
      context.textAlign = 'center';
      context.fillText('◈ ◇ ◈', x, gy - 40);
    } else if (site.kind === 'lake') {
      context.beginPath();
      context.ellipse(x, gy - 2, 70, 11, 0, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = 'rgba(255,255,255,0.5)';
      context.beginPath();
      context.ellipse(x - 18, gy - 4, 26, 4, 0, 0, Math.PI * 2);
      context.fill();
    } else if (site.kind === 'fungus') {
      for (let i = 0; i < 5; i += 1) {
        const sx = x - 52 + i * 26;
        const h = 26 + ((i * 53) % 30);
        context.fillStyle = '#3f7a4a';
        context.fillRect(sx + 6, gy - h, 6, h);
        context.fillStyle = site.color;
        context.beginPath();
        context.arc(sx + 9, gy - h, 13, Math.PI, 0);
        context.fill();
      }
    } else {
      // peak: floating magnetic rocks
      for (let i = 0; i < 4; i += 1) {
        const fx = x - 54 + i * 36;
        const fy = gy - 46 - ((i * 29) % 26) + Math.sin(state.elapsed * 1.4 + i) * 4;
        context.fillStyle = PALETTE.rock;
        context.beginPath();
        context.arc(fx, fy, 10 - i, 0, Math.PI * 2);
        context.fill();
      }
      context.strokeStyle = site.color;
      context.lineWidth = 2;
      context.beginPath();
      context.arc(x, gy - 30, 44, 0.4, Math.PI - 0.4);
      context.stroke();
    }
    // Label + progress pips.
    context.fillStyle = done ? '#8dff9e' : site.color;
    text((done ? '✓ ' : '') + site.name, x, gy - 158, 15, done ? '#8dff9e' : site.color, 'center');
    if (site.scanned) {
      for (let i = 0; i < MISSION.samplesPerSite; i += 1) {
        context.fillStyle = i < site.samples ? site.color : 'rgba(255,255,255,0.22)';
        context.fillRect(x - 33 + i * 11, gy - 138, 8, 8);
      }
    } else if (site.scanProgress > 0) {
      context.fillStyle = 'rgba(255,255,255,0.25)';
      context.fillRect(x - 30, gy - 138, 60, 6);
      context.fillStyle = PALETTE.scan;
      context.fillRect(x - 30, gy - 138, 60 * site.scanProgress, 6);
    }
  }

  function drawRocks(state) {
    context.fillStyle = PALETTE.rock;
    for (const rock of state.rocks) {
      const x = rock.x - state.cameraX;
      if (x < -60 || x > FIELD.width + 60) continue;
      const gy = world.groundY(rock.x);
      context.beginPath();
      context.ellipse(x, gy - rock.h / 2 + 2, rock.w / 2, rock.h / 2, 0, Math.PI, 0);
      context.fill();
    }
  }

  function drawRover(state, time) {
    const rover = state.rover;
    const x = rover.x - state.cameraX;
    const gy = world.groundY(rover.x);
    const y = gy - ROVER.height;
    // Dust kicked up while driving.
    if (Math.abs(rover.vx) > 40) {
      context.fillStyle = 'rgba(190,160,120,0.35)';
      for (let i = 0; i < 3; i += 1) {
        const px = x - Math.sign(rover.vx) * (ROVER.width / 2 + 6 + i * 8) + Math.sin(time * 9 + i * 2) * 3;
        context.beginPath();
        context.arc(px, gy - 4 - i * 3, 4 + i, 0, Math.PI * 2);
        context.fill();
      }
    }
    const blink = Math.floor(time * 2) % 2 === 0;
    // Wheels.
    context.fillStyle = '#22242e';
    for (const wx of [-20, 0, 20]) {
      context.beginPath();
      context.arc(x + wx, gy - 8, 9, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = '#5a5e70';
      context.lineWidth = 2;
      context.beginPath();
      const a = (rover.x / 9) % (Math.PI * 2);
      context.moveTo(x + wx - Math.cos(a) * 6, gy - 8 - Math.sin(a) * 6);
      context.lineTo(x + wx + Math.cos(a) * 6, gy - 8 + Math.sin(a) * 6);
      context.stroke();
    }
    // Body.
    context.fillStyle = PALETTE.roverBody;
    context.beginPath();
    context.roundRect(x - ROVER.width / 2, y, ROVER.width, ROVER.height - 6, 7);
    context.fill();
    context.fillStyle = PALETTE.roverDark;
    context.fillRect(x - ROVER.width / 2, y + ROVER.height - 12, ROVER.width, 6);
    // Glass dome + antenna.
    context.fillStyle = PALETTE.roverGlass;
    context.beginPath();
    context.arc(x + 8, y + 2, 9, Math.PI, 0);
    context.fill();
    context.strokeStyle = PALETTE.roverDark;
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(x - 18, y);
    context.lineTo(x - 26, y - 18);
    context.stroke();
    context.fillStyle = blink ? '#ff5d5d' : '#7a2020';
    context.beginPath();
    context.arc(x - 26, y - 20, 3.5, 0, Math.PI * 2);
    context.fill();
    // Sample arm while scanning.
    if (state.scanning) {
      context.strokeStyle = '#dfe6f2';
      context.lineWidth = 3;
      context.beginPath();
      context.moveTo(x + ROVER.width / 2 - 4, y + 8);
      context.lineTo(x + ROVER.width / 2 + 16, gy - 14);
      context.stroke();
      text('MEMINDAI…', x, y - 30, 15, PALETTE.scan, 'center');
    }
  }

  function drawHud(state, muted) {
    context.fillStyle = 'rgba(7, 11, 26, 0.82)';
    context.fillRect(0, 0, FIELD.width, 46);
    context.textBaseline = 'top';
    text('ROVER R-7 · VELORIA', 14, 14, 17, PALETTE.text, 'left');
    text(mineralLabel(state.resources.mineral), 250, 14, 17, '#7fd4ff', 'left');
    text(kristalLabel(state.resources.kristal), 400, 14, 17, '#c58cff', 'left');
    text(dataLabel(state.resources.data), 550, 14, 17, '#ffd166', 'left');
    text(sitesLabel(state.scanned + '/' + MISSION.sitesToWin), 690, 14, 17, PALETTE.text, 'left');
    text(scoreLabel(state.score), 800, 14, 17, PALETTE.text, 'left');
    // Energy bar.
    const low = state.energy < 25;
    text('Energi', 920, 14, 17, low ? PALETTE.energyLow : PALETTE.text, 'left');
    context.fillStyle = 'rgba(255,255,255,0.2)';
    context.fillRect(990, 15, 150, 16);
    context.fillStyle = low ? PALETTE.energyLow : PALETTE.energy;
    context.fillRect(990, 15, 150 * (state.energy / 100), 16);
    text(energyLabel(Math.round(state.energy) + '%'), 1150, 14, 17, low ? PALETTE.energyLow : PALETTE.text, 'left');
    if (muted) text('🔇', 1240, 12, 17, PALETTE.muted, 'left');

    // Minimap strip: the whole planet at a glance.
    const mapY = 50;
    const mapH = 12;
    context.fillStyle = 'rgba(255,255,255,0.10)';
    context.fillRect(0, mapY, FIELD.width, mapH);
    context.fillStyle = PALETTE.lander;
    context.fillRect(90 * (FIELD.width / WORLD_WIDTH) - 2, mapY, 4, mapH);
    for (const site of state.sites) {
      const sx = site.x * (FIELD.width / WORLD_WIDTH);
      context.fillStyle = site.scanned && site.samples >= MISSION.samplesPerSite ? '#8dff9e' : site.color;
      context.beginPath();
      context.arc(sx, mapY + mapH / 2, site.scanned ? 5 : 4, 0, Math.PI * 2);
      context.fill();
    }
    const rx = state.rover.x * (FIELD.width / WORLD_WIDTH);
    context.fillStyle = '#ffffff';
    context.beginPath();
    context.moveTo(rx, mapY - 2);
    context.lineTo(rx - 5, mapY - 10);
    context.lineTo(rx + 5, mapY - 10);
    context.closePath();
    context.fill();
    // Camera window on the minimap.
    context.strokeStyle = 'rgba(255,255,255,0.45)';
    context.lineWidth = 1;
    context.strokeRect(state.cameraX * (FIELD.width / WORLD_WIDTH), mapY, FIELD.width * (FIELD.width / WORLD_WIDTH), mapH);
  }

  function drawLog(state) {
    const count = Math.min(4, state.logCount);
    if (count === 0) return;
    const lineH = 19;
    const h = 12 + count * lineH + 8;
    const y0 = FIELD.height - h - 10;
    context.fillStyle = PALETTE.panel;
    context.fillRect(12, y0, 560, h);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1;
    context.strokeRect(12, y0, 560, h);
    text('LOG PENEMUAN', 24, y0 + 8, 13, PALETTE.muted, 'left');
    const start = Math.max(0, state.logCount - count);
    for (let i = 0; i < count; i += 1) {
      const entry = state.log[(start + i) % 6];
      text(entry.t + '  ' + entry.text, 24, y0 + 28 + i * lineH, 13, PALETTE.log, 'left');
    }
  }

  function drawHint(state) {
    let hint = '';
    let nearest = null;
    let bestD = Infinity;
    for (const site of state.sites) {
      const d = Math.abs(site.x - state.rover.x);
      if (d < bestD) {
        bestD = d;
        nearest = site;
      }
    }
    if (nearest && bestD < 110) {
      hint = nearest.scanned
        ? (nearest.samples >= MISSION.samplesPerSite ? nearest.name + ' selesai disurvei.' : 'Tahan E / klik: kumpulkan sampel ' + RESOURCE_LABEL[nearest.resource] + '.')
        : 'Tahan E / klik: pindai ' + nearest.name + '.';
    } else if (state.rover.x < 180 && state.energy < 99) {
      hint = 'Di lander: energi mengisi ulang.';
    } else if (nearest) {
      hint = 'Tujuan terdekat: ' + nearest.name + ' (' + Math.round(Math.abs(nearest.x - state.rover.x)) + ' m). Ikuti titik di minimap.';
    }
    if (hint) text(hint, FIELD.width / 2, 74, 15, PALETTE.text, 'center');
  }

  function drawPanel(title, lines, prompt) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, PANEL.width, height);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.strokeRect(x, y, PANEL.width, height);
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 66, 44, PALETTE.text, 'center');
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + PANEL.top + index * PANEL.line, 20, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 30, 22, '#e8b13c', 'center');
  }

  const TITLE_LINES = [
    'Planet Veloria, 2147. Rover R-7 mendarat sendirian.',
    'Survei 6 situs, kumpulkan 30 sampel, sebelum energi habis.',
    '← → / A D mengemudi · tahan E memindai & mengambil sampel',
    'Klik tanah untuk melaju ke sana · P jeda · M suara',
    '',
  ];
  const PAUSED_LINES = ['Rover menunggu perintahmu.'];
  const OVER_LINES = ['', ''];
  const WIN_LINES = ['', '', ''];

  /** Paint one frame: sky, world, HUD, log, then a panel for the screen the game is on. */
  function draw(state, screen, best, muted) {
    const time = state.elapsed;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    sky(state, time);
    mountains(state, 0.12, 330, PALETTE.mountainsFar, 46);
    mountains(state, 0.3, 352, PALETTE.mountainsNear, 34);
    terrain(state);
    drawLander(state);
    for (const site of state.sites) drawSite(state, site);
    drawRocks(state);
    drawRover(state, time);
    if (screen === SCREEN_TITLE) {
      TITLE_LINES[4] = bestLabel(best);
      drawPanel('ROVER PLANET ASING', TITLE_LINES, 'Tekan Spasi atau klik untuk mulai');
      return;
    }
    drawHud(state, muted);
    drawLog(state);
    if (screen === SCREEN_PLAY) drawHint(state);
    else if (screen === SCREEN_PAUSED) drawPanel('Jeda', PAUSED_LINES, 'Tekan P untuk lanjut');
    else if (screen === SCREEN_OVER) {
      OVER_LINES[0] = finalLabel(state.score) + '  ·  Situs ' + state.scanned + '/' + MISSION.sitesToWin + '  ·  Sampel ' + state.samples;
      OVER_LINES[1] = bestLabel(best);
      drawPanel('Rover Kehabisan Energi', OVER_LINES, 'Tekan Spasi atau klik untuk coba lagi');
    } else if (screen === SCREEN_WIN) {
      WIN_LINES[0] = 'Semua 6 situs tersurvei · ' + state.samples + ' sampel kembali ke lander.';
      WIN_LINES[1] = finalLabel(state.score);
      WIN_LINES[2] = bestLabel(best);
      drawPanel('MISI SELESAI!', WIN_LINES, 'Tekan Spasi atau klik untuk main lagi');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}

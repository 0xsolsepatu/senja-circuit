// Race state and rules for Senja Circuit.
// One game object owns the track, the four cars, the clock, the lap logic,
// the dust and skid marks, and the camera. It knows nothing about the DOM
// except through the callbacks main.js wires up.

import { buildTrack, gridSlot, nearestSample } from './track.js';
import { makeCar, stepCar, carOffTrack, speedKmh } from './car.js';
import { RIVALS, driveAi } from './ai.js';
import { buildScenery, drawTrack, drawScenery, drawSkids, drawParticles, drawCar, drawHud, drawTitle, drawResults, drawPaused } from './render.js';
import { makeAudio } from './audio.js';
import { mulberry32, range } from './rng.js';

export const TOTAL_LAPS = 3;
const VIEW_W = 1280;
const VIEW_H = 720;

export function createGame(canvas) {
  const ctx = canvas.getContext('2d');
  const track = buildTrack();
  const scenery = buildScenery(track, 20261202);
  const audio = makeAudio();
  const patchRng = mulberry32(77);
  const grassPatches = [];
  for (let i = 0; i < 140; i += 1) {
    grassPatches.push({
      x: range(patchRng, 0, 2600),
      y: range(patchRng, 0, 1700),
      r: range(patchRng, 30, 110),
      shade: patchRng() > 0.5 ? 'rgba(255,190,110,0.05)' : 'rgba(10,40,10,0.08)',
    });
  }

  const game = {
    canvas,
    ctx,
    track,
    scenery,
    audio,
    phase: 'title',
    frozen: false,
    cars: [],
    player: null,
    raceTimeMs: 0,
    countdownMs: 0,
    countdownShown: 0,
    message: null,
    messageUntil: 0,
    deltaMs: null,
    bestLapMs: null,
    results: null,
    skids: [],
    particles: [],
    cam: { x: 1300, y: 850, zoom: 0.85 },
    buttons: [],
    grassPatches,
    wrongWaySince: null,
    bestSplits: null,
    input: { up: false, down: false, left: false, right: false, brake: false },
    shotMode: null,
    finishedCount: 0,
  };

  resetGrid(game);
  return game;
}

// Place the four cars on the grid, reset the clock and the lap books.
export function resetGrid(game) {
  const { track } = game;
  const grid = [
    { name: 'YOU', color: '#ffd23e', accent: '#e8823a', isPlayer: true },
    { name: RIVALS[0].name, color: RIVALS[0].color, accent: RIVALS[0].accent },
    { name: RIVALS[1].name, color: RIVALS[1].color, accent: RIVALS[1].accent },
    { name: RIVALS[2].name, color: RIVALS[2].color, accent: RIVALS[2].accent },
  ];
  game.cars = grid.map((g, i) => {
    const slot = gridSlot(track, i);
    const car = makeCar({ ...g, x: slot.x, y: slot.y, angle: slot.angle });
    car.sampleIndex = nearestSample(track, car.x, car.y);
    car.lastIndex = car.sampleIndex;
    car.raceDist = -distanceBehind(track, car.sampleIndex);
    car.totalDist = car.raceDist;
    return car;
  });
  game.player = game.cars[0];
  game.raceTimeMs = 0;
  game.countdownMs = 0;
  game.countdownShown = 0;
  game.message = null;
  game.deltaMs = null;
  game.results = null;
  game.skids = [];
  game.particles = [];
  game.finishedCount = 0;
  game.wrongWaySince = null;
  game.bestSplits = null;
  game.cam.x = game.player.x + 200;
  game.cam.y = game.player.y;
}

function distanceBehind(track, index) {
  // Distance from the given sample forward to the start line along the
  // track: the grid sits just behind the line, so this is a short walk.
  let d = 0;
  let i = index;
  while (i !== track.startIndex) {
    d += track.samples[i].seg;
    i = (i + 1) % track.count;
    if (d > track.length) break;
  }
  return d;
}

export function startRace(game) {
  resetGrid(game);
  game.phase = 'countdown';
  game.countdownMs = 3200;
  game.countdownShown = 4;
  game.audio.unlock();
  game.message = null;
  for (const car of game.cars) car.lapStartMs = 0;
}

function showMessage(game, text, ms) {
  game.message = text;
  game.messageUntil = performance.now() + ms;
}

// Total progress of a car in world units since the green light.
function advanceCar(game, car, dt) {
  const idx = car.sampleIndex;
  let delta = idx - car.lastIndex;
  const n = game.track.count;
  if (delta > n / 2) delta -= n;
  if (delta < -n / 2) delta += n;
  car.lastIndex = idx;
  const avgSeg = game.track.length / n;
  car.raceDist += delta * avgSeg;
  car.totalDist = car.raceDist;
  // Wrong-way watch: sustained backwards progress.
  if (car.isPlayer) {
    if (delta < -2) {
      if (game.wrongWaySince == null) game.wrongWaySince = game.raceTimeMs;
      else if (game.raceTimeMs - game.wrongWaySince > 1200) showMessage(game, 'WRONG WAY!', 1200);
    } else if (delta >= 0) {
      game.wrongWaySince = null;
    }
  }
  // Lap bookkeeping.
  const lapsDone = Math.floor(car.raceDist / game.track.length);
  if (lapsDone >= car.lap && car.raceDist > 0) {
    const lapMs = game.raceTimeMs - car.lapStartMs;
    car.lapStartMs = game.raceTimeMs;
    car.lastLapMs = lapMs;
    if (car.bestLapMs == null || lapMs < car.bestLapMs) {
      car.bestLapMs = lapMs;
      if (car.isPlayer) {
        game.bestLapMs = lapMs;
        game.bestSplits = game.currentSplits;
      }
    }
    car.lap = lapsDone + 1;
    if (car.isPlayer) {
      if (car.lap > TOTAL_LAPS) {
        finishCar(game, car);
      } else {
        game.audio.lapChime();
        showMessage(game, car.lap === TOTAL_LAPS ? 'FINAL LAP!' : `LAP ${car.lap}/${TOTAL_LAPS}`, 1600);
      }
    } else if (car.lap > TOTAL_LAPS) {
      finishCar(game, car);
    }
  }
  // Split delta: current lap pace vs the best lap at the same fraction.
  if (car.isPlayer && game.bestLapMs != null && car.raceDist > 0) {
    const frac = (car.raceDist % game.track.length) / game.track.length;
    const elapsed = game.raceTimeMs - car.lapStartMs;
    game.deltaMs = Math.round(elapsed - game.bestLapMs * frac);
  }
}

function finishCar(game, car) {
  if (car.finished) return;
  car.finished = true;
  car.finishTime = game.raceTimeMs;
  game.finishedCount += 1;
  if (car.isPlayer) {
    game.audio.fanfare();
    finishRace(game);
  }
}

function finishRace(game) {
  game.phase = 'finished';
  const order = [...game.cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.totalDist - a.totalDist;
  });
  const playerPlace = order.indexOf(game.player) + 1;
  const rows = order.map((c, i) => ({
    place: ['1st', '2nd', '3rd', '4th'][i],
    name: c.isPlayer ? 'YOU' : c.name,
    isPlayer: c.isPlayer,
    time: c.finished ? fmtRaceTime(c.finishTime) : `+${((game.player.finishTime - 0) / 1000).toFixed(1)}s behind`,
  }));
  // Unfinished rivals get a projected gap instead of a fake time.
  order.forEach((c, i) => {
    if (!c.finished) {
      const gap = Math.max(0.5, (game.player.totalDist - c.totalDist) / 400);
      rows[i].time = `+${gap.toFixed(1)}s`;
    }
  });
  const titles = ['CHAMPION OF THE DUSK!', 'SO CLOSE — 2ND PLACE', 'PODIUM — 3RD PLACE', '4TH — THE SUNSET WINS'];
  game.results = {
    title: titles[playerPlace - 1],
    subtitle: `You finished ${['1st', '2nd', '3rd', '4th'][playerPlace - 1]} in ${fmtRaceTime(game.player.finishTime)}`,
    rows,
    bestLapMs: game.player.bestLapMs,
  };
}

function fmtRaceTime(ms) {
  const total = Math.max(0, Math.floor(ms));
  const m = Math.floor(total / 60000);
  const s = Math.floor((total % 60000) / 1000);
  const rem = total % 1000;
  return `${m}:${String(s).padStart(2, '0')}.${String(rem).padStart(3, '0')}`;
}

// Position of the player right now (1-4).
function playerPosition(game) {
  const order = [...game.cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.totalDist - a.totalDist;
  });
  return order.indexOf(game.player) + 1;
}

function standings(game) {
  const order = [...game.cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.totalDist - a.totalDist;
  });
  const leader = order[0];
  return order.map((c) => ({
    name: c.isPlayer ? 'YOU' : c.name,
    isPlayer: c.isPlayer,
    gapMs: c === leader ? null : Math.round(((leader.totalDist - c.totalDist) / Math.max(120, Math.abs(c.speed))) * 1000),
  }));
}

// Autopilot for the player: used by the shot scenes so the screenshots show
// a real driven race, not a staged pose.
export function autopilotInput(game, car) {
  const driver = { skill: 0.96, wobble: 0.7, offset: 8 };
  return driveAi(car, driver, 1 / 60, game.track, game.raceTimeMs / 1000, car.totalDist);
}

export function update(game, dt, playerInputOverride) {
  if (game.frozen) return;
  if (game.phase === 'countdown') {
    game.countdownMs -= dt * 1000;
    const shown = Math.ceil(game.countdownMs / 1000);
    if (shown !== game.countdownShown && shown > 0 && shown <= 3) {
      game.countdownShown = shown;
      game.audio.countdown(false);
    }
    if (game.countdownMs <= 0) {
      game.phase = 'racing';
      game.countdownShown = 0;
      game.audio.countdown(true);
      showMessage(game, 'GO!', 900);
      for (const car of game.cars) car.lapStartMs = 0;
      game.raceTimeMs = 0;
    }
    return;
  }
  if (game.phase !== 'racing') return;
  game.raceTimeMs += dt * 1000;
  const raceSec = game.raceTimeMs / 1000;

  // Player input.
  const input = playerInputOverride || readPlayerInput(game);
  stepCar(game.player, input, dt, game.track);

  // Rivals.
  for (let i = 1; i < game.cars.length; i += 1) {
    const car = game.cars[i];
    if (car.finished) continue;
    const ai = driveAi(car, RIVALS[i - 1], dt, game.track, raceSec, game.player.totalDist);
    stepCar(car, ai, dt, game.track);
  }

  // Gentle car-to-car collision: push apart overlapping cars.
  for (let i = 0; i < game.cars.length; i += 1) {
    for (let j = i + 1; j < game.cars.length; j += 1) {
      const a = game.cars[i];
      const b = game.cars[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      if (d > 0.01 && d < 40) {
        const push = (40 - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
        a.speed *= 0.985;
        b.speed *= 0.985;
      }
    }
  }

  // Lap bookkeeping + splits.
  game.currentSplits = null;
  for (const car of game.cars) {
    if (!car.finished) advanceCar(game, car, dt);
  }

  // Skid marks + dust.
  for (const car of game.cars) {
    if (car.skidding) {
      const bx = car.x - Math.cos(car.angle) * 16;
      const by = car.y - Math.sin(car.angle) * 16;
      const px = -Math.sin(car.angle);
      const py = Math.cos(car.angle);
      for (const side of [-9, 9]) {
        const x = bx + px * side;
        const y = by + py * side;
        game.skids.push({ x1: x, y1: y, x2: x - Math.cos(car.angle) * car.speed * dt * 1.4, y2: y - Math.sin(car.angle) * car.speed * dt * 1.4, life: 1 });
      }
    }
    if (car.offTrack && Math.abs(car.speed) > 120 && game.particles.length < 160) {
      game.particles.push({
        x: car.x - Math.cos(car.angle) * 18 + (Math.random() - 0.5) * 20,
        y: car.y - Math.sin(car.angle) * 18 + (Math.random() - 0.5) * 20,
        r: 3 + Math.random() * 5,
        life: 1,
      });
    }
  }
  game.skids = game.skids.filter((m) => {
    m.life -= dt * 0.12;
    return m.life > 0;
  }).slice(-400);
  game.particles = game.particles.filter((p) => {
    p.life -= dt * 1.4;
    p.r += dt * 8;
    return p.life > 0;
  });

  // Camera follows the player with a look-ahead in the direction of travel.
  const lookX = game.player.x + Math.cos(game.player.angle) * 130;
  const lookY = game.player.y + Math.sin(game.player.angle) * 130;
  const k = Math.min(1, dt * 4.5);
  game.cam.x += (lookX - game.cam.x) * k;
  game.cam.y += (lookY - game.cam.y) * k;

  // Audio follows the player.
  game.audio.update(speedKmh(game.player), game.player.skidding, game.player.offTrack, true);
}

function readPlayerInput(game) {
  const k = game.input;
  const steer = (k.left ? -1 : 0) + (k.right ? 1 : 0);
  return {
    throttle: k.up ? 1 : 0,
    brake: k.brake ? 1 : k.down ? 0.6 : 0,
    steer,
  };
}

export function render(game) {
  const { ctx } = game;
  const W = VIEW_W;
  const H = VIEW_H;
  game.buttons = [];
  ctx.clearRect(0, 0, W, H);

  // Camera transform.
  const cam = game.cam;
  const viewW = W / cam.zoom;
  const viewH = H / cam.zoom;
  const cx = Math.max(viewW / 2 - 200, Math.min(2600 - viewW / 2 + 200, cam.x));
  const cy = Math.max(viewH / 2 - 200, Math.min(1700 - viewH / 2 + 200, cam.y));
  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.scale(cam.zoom, cam.zoom);
  ctx.translate(-cx, -cy);

  // Grass base + warm dusk patches.
  const g = ctx.createLinearGradient(cx - viewW / 2, cy - viewH / 2, cx + viewW / 2, cy + viewH / 2);
  g.addColorStop(0, '#3d5c26');
  g.addColorStop(0.55, '#334f20');
  g.addColorStop(1, '#2c4420');
  ctx.fillStyle = g;
  ctx.fillRect(cx - viewW / 2 - 10, cy - viewH / 2 - 10, viewW + 20, viewH + 20);
  for (const p of game.grassPatches || []) {
    if (Math.abs(p.x - cx) > viewW / 2 + 150 || Math.abs(p.y - cy) > viewH / 2 + 150) continue;
    ctx.fillStyle = p.shade;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, p.r, p.r * 0.6, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  drawScenery(ctx, game.scenery, cam);
  drawTrack(ctx, game.track);
  drawSkids(ctx, game.skids);
  drawParticles(ctx, game.particles);
  for (const car of game.cars) drawCar(ctx, car, car.isPlayer);
  ctx.restore();

  // Warm sunset wash over everything, stronger toward the west.
  const wash = ctx.createLinearGradient(0, 0, W, 0);
  wash.addColorStop(0, 'rgba(255,150,60,0.10)');
  wash.addColorStop(0.5, 'rgba(255,150,60,0.02)');
  wash.addColorStop(1, 'rgba(80,60,140,0.06)');
  ctx.fillStyle = wash;
  ctx.fillRect(0, 0, W, H);

  if (game.phase === 'title') {
    drawTitle(ctx, W, H, game.bestLapMs, game.buttons);
    return;
  }
  const countdown = game.phase === 'countdown' ? game.countdownShown : null;
  drawHud(ctx, {
    player: game.player,
    cars: game.cars,
    track: game.track,
    raceTimeMs: game.raceTimeMs,
    message: game.message,
    messageUntil: game.messageUntil,
    deltaMs: game.deltaMs,
    speedKmh: speedKmh(game.player),
    position: playerPosition(game),
    standings: standings(game),
    countdown,
  }, W, H);
  if (game.phase === 'finished' && game.results) {
    drawResults(ctx, W, H, game.results, game.buttons);
  } else if (game.phase === 'paused') {
    drawPaused(ctx, W, H, game.buttons);
  }
}

// Expose a small read-only snapshot for the screenshot driver and tests.
export function snapshot(game) {
  return {
    phase: game.phase,
    lap: game.player.lap,
    speedKmh: speedKmh(game.player),
    position: playerPosition(game),
    raceTimeMs: Math.round(game.raceTimeMs),
    bestLapMs: game.player.bestLapMs,
    finished: game.player.finished,
    cars: game.cars.map((c) => ({ name: c.name, lap: c.lap, x: Math.round(c.x), y: Math.round(c.y), speedKmh: speedKmh(c) })),
  };
}

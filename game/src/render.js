// Rendering for Senja Circuit: one canvas, everything drawn by hand.
// The look is dusk at a volcano-side circuit — warm low sun from the west,
// long shadows to the east, floodlights warming up, deep green grass and
// dark asphalt with red-and-white kerbs. The HUD is drawn on the same
// canvas so every screenshot carries the lap counter, speed and position.

import { mulberry32, range } from './rng.js';
import { CAR_LENGTH, CAR_WIDTH } from './car.js';

// Scenery is placed once from a fixed seed so the track looks the same in
// every run and every screenshot.
export function buildScenery(track, seed) {
  const rng = mulberry32(seed);
  const trees = [];
  const tyreStacks = [];
  let tries = 0;
  while (trees.length < 90 && tries < 3000) {
    tries += 1;
    const x = range(rng, 80, 2520);
    const y = range(rng, 80, 1620);
    // Keep trees off the asphalt and its run-off.
    let clear = true;
    for (let i = 0; i < track.count; i += 12) {
      const s = track.samples[i];
      if (Math.hypot(s.x - x, s.y - y) < track.halfWidth + 55) {
        clear = false;
        break;
      }
    }
    if (clear) trees.push({ x, y, r: range(rng, 13, 22), hue: range(rng, 0, 1) });
  }
  tries = 0;
  while (tyreStacks.length < 26 && tries < 2000) {
    tries += 1;
    const i = Math.floor(rng() * track.count);
    const s = track.samples[i];
    const side = rng() > 0.5 ? 1 : -1;
    const off = track.halfWidth + range(rng, 26, 60);
    tyreStacks.push({
      x: s.x + s.nx * side * off,
      y: s.y + s.ny * side * off,
      r: range(rng, 10, 15),
    });
  }
  // A small lake in the infield, south-west of the circuit.
  const lake = { x: 1080, y: 1080, rx: 210, ry: 120 };
  // Grandstands along the main straight, north side.
  const stands = [];
  for (let i = 0; i < 5; i += 1) {
    stands.push({ x: 560 + i * 190, y: 150, w: 150, h: 34 });
  }
  // Floodlight poles around the circuit.
  const lights = [];
  for (let i = 0; i < 8; i += 1) {
    const s = track.samples[Math.floor((i / 8) * track.count)];
    const side = i % 2 === 0 ? 1 : -1;
    lights.push({ x: s.x + s.nx * side * (track.halfWidth + 48), y: s.y + s.ny * side * (track.halfWidth + 48) });
  }
  return { trees, tyreStacks, lake, stands, lights };
}

function fmtTime(ms) {
  if (ms == null) return '--:--.---';
  const total = Math.max(0, Math.floor(ms));
  const m = Math.floor(total / 60000);
  const s = Math.floor((total % 60000) / 1000);
  const rem = total % 1000;
  return `${m}:${String(s).padStart(2, '0')}.${String(rem).padStart(3, '0')}`;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// ---- world drawing ----

export function drawTrack(ctx, track, view) {
  const s = track.samples;
  const n = track.count;
  const hw = track.halfWidth;
  // Asphalt: one filled polygon from the two edge polylines.
  ctx.beginPath();
  for (let i = 0; i < n; i += 1) ctx.lineTo(s[i].x + s[i].nx * hw, s[i].y + s[i].ny * hw);
  for (let i = n - 1; i >= 0; i -= 1) ctx.lineTo(s[i].x - s[i].nx * hw, s[i].y - s[i].ny * hw);
  ctx.closePath();
  ctx.fillStyle = '#3a3a40';
  ctx.fill();
  // Subtle asphalt tone variation: a lighter centre band.
  ctx.beginPath();
  for (let i = 0; i < n; i += 1) ctx.lineTo(s[i].x + s[i].nx * hw * 0.55, s[i].y + s[i].ny * hw * 0.55);
  for (let i = n - 1; i >= 0; i -= 1) ctx.lineTo(s[i].x - s[i].nx * hw * 0.55, s[i].y - s[i].ny * hw * 0.55);
  ctx.closePath();
  ctx.fillStyle = 'rgba(255,255,255,0.045)';
  ctx.fill();
  // Edge lines, white, both sides.
  ctx.strokeStyle = '#e8e6df';
  ctx.lineWidth = 4;
  for (const side of [1, -1]) {
    ctx.beginPath();
    for (let i = 0; i <= n; i += 1) {
      const p = s[i % n];
      const x = p.x + p.nx * hw * side;
      const y = p.y + p.ny * hw * side;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.stroke();
  }
  // Kerbs: red/white blocks on the outside of the corners.
  for (let i = 0; i < n; i += 1) {
    if (Math.abs(s[i].curve) < 0.055) continue;
    const side = s[i].curve > 0 ? -1 : 1;
    const a = s[i];
    const b = s[(i + 3) % n];
    ctx.strokeStyle = Math.floor(i / 3) % 2 === 0 ? '#d23b2e' : '#f2efe6';
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.moveTo(a.x + a.nx * hw * side, a.y + a.ny * hw * side);
    ctx.lineTo(b.x + b.nx * hw * side, b.y + b.ny * hw * side);
    ctx.stroke();
  }
  // Start/finish: a checkered band across the track.
  const si = track.startIndex;
  const c = s[si];
  const cols = 8;
  const rows = 2;
  for (let r = 0; r < rows; r += 1) {
    for (let col = 0; col < cols; col += 1) {
      const across = -hw + (col + 0.5) * ((hw * 2) / cols);
      const along = (r - 0.5) * 11;
      ctx.fillStyle = (r + col) % 2 === 0 ? '#111111' : '#f5f2e8';
      ctx.save();
      ctx.translate(c.x + c.nx * across + c.tx * along, c.y + c.ny * across + c.ty * along);
      ctx.rotate(Math.atan2(c.ty, c.tx));
      ctx.fillRect(-((hw * 2) / cols) / 2 - 1, -5.5, (hw * 2) / cols + 2, 11);
      ctx.restore();
    }
  }
  // Start line label painted on the asphalt just past the line.
  ctx.save();
  ctx.translate(c.x + c.tx * 46, c.y + c.ty * 46);
  ctx.rotate(Math.atan2(c.ty, c.tx));
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = 'bold 26px Verdana, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SENJA CIRCUIT', 0, 9);
  ctx.restore();
}

export function drawScenery(ctx, scenery, cam) {
  const { trees, tyreStacks, lake, stands, lights } = scenery;
  // Lake: dusk sky reflected in still water.
  ctx.save();
  ctx.translate(lake.x, lake.y);
  ctx.fillStyle = '#2c4a6b';
  ctx.beginPath();
  ctx.ellipse(0, 0, lake.rx, lake.ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,170,90,0.16)';
  ctx.beginPath();
  ctx.ellipse(-40, -18, lake.rx * 0.45, lake.ry * 0.32, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(230,220,190,0.5)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(0, 0, lake.rx, lake.ry, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
  // Grandstands: stepped blocks with a warm roofline.
  for (const st of stands) {
    ctx.fillStyle = '#5a5148';
    ctx.fillRect(st.x, st.y, st.w, st.h);
    ctx.fillStyle = '#e8823a';
    ctx.fillRect(st.x, st.y, st.w, 7);
    ctx.fillStyle = 'rgba(255,240,200,0.85)';
    for (let k = 0; k < 6; k += 1) ctx.fillRect(st.x + 12 + k * 24, st.y + 13, 12, 5);
  }
  // Tyre stacks: dark rings with a pale top.
  for (const t of tyreStacks) {
    ctx.fillStyle = '#151515';
    ctx.beginPath();
    ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2c2c2c';
    ctx.beginPath();
    ctx.arc(t.x, t.y, t.r * 0.55, 0, Math.PI * 2);
    ctx.fill();
  }
  // Trees: long dusk shadows to the east, then the canopy.
  for (const tree of trees) {
    ctx.fillStyle = 'rgba(20,30,12,0.35)';
    ctx.beginPath();
    ctx.ellipse(tree.x + 34, tree.y + 10, tree.r * 1.9, tree.r * 0.55, 0.16, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = tree.hue > 0.5 ? '#2f5d23' : '#3a6b28';
    ctx.beginPath();
    ctx.arc(tree.x, tree.y, tree.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,200,120,0.25)';
    ctx.beginPath();
    ctx.arc(tree.x - tree.r * 0.3, tree.y - tree.r * 0.3, tree.r * 0.55, 0, Math.PI * 2);
    ctx.fill();
  }
  // Floodlights: pole, head, and a warm pool of light on the ground.
  for (const l of lights) {
    const g = ctx.createRadialGradient(l.x, l.y, 4, l.x, l.y, 150);
    g.addColorStop(0, 'rgba(255,214,140,0.20)');
    g.addColorStop(1, 'rgba(255,214,140,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(l.x, l.y, 150, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3d3d3d';
    ctx.fillRect(l.x - 3, l.y - 3, 6, 6);
    ctx.fillStyle = '#ffe9b0';
    ctx.beginPath();
    ctx.arc(l.x, l.y, 4, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function drawSkids(ctx, skids) {
  ctx.lineCap = 'round';
  for (const m of skids) {
    ctx.strokeStyle = `rgba(12,12,12,${0.5 * m.life})`;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(m.x1, m.y1);
    ctx.lineTo(m.x2, m.y2);
    ctx.stroke();
  }
}

export function drawParticles(ctx, particles) {
  for (const p of particles) {
    ctx.fillStyle = `rgba(214,196,160,${0.55 * p.life})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function drawCar(ctx, car, isPlayer) {
  // Ground shadow, stretched to the east by the low sun.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.save();
  ctx.translate(car.x + 10, car.y + 7);
  ctx.rotate(car.angle);
  ctx.beginPath();
  ctx.ellipse(0, 0, CAR_LENGTH * 0.62, CAR_WIDTH * 0.62, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle + car.slide * 0.5);
  // Body.
  ctx.fillStyle = car.color;
  roundRect(ctx, -CAR_LENGTH / 2, -CAR_WIDTH / 2, CAR_LENGTH, CAR_WIDTH, 7);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  roundRect(ctx, -CAR_LENGTH / 2, -CAR_WIDTH / 2, CAR_LENGTH, CAR_WIDTH / 2.4, 7);
  ctx.fill();
  // Nose stripe and number roundel.
  ctx.fillStyle = car.accent;
  ctx.fillRect(CAR_LENGTH / 2 - 12, -CAR_WIDTH / 2 + 3, 6, CAR_WIDTH - 6);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(-2, 0, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1c1c1c';
  ctx.font = 'bold 9px Verdana, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(isPlayer ? '1' : car.name[0], -2, 0.5);
  // Cockpit and rear wing.
  ctx.fillStyle = '#181d26';
  roundRect(ctx, -6, -7, 14, 14, 4);
  ctx.fill();
  ctx.fillStyle = '#101010';
  ctx.fillRect(-CAR_LENGTH / 2 - 3, -CAR_WIDTH / 2 - 2, 5, CAR_WIDTH + 4);
  // Headlight beams at dusk.
  const beam = ctx.createLinearGradient(CAR_LENGTH / 2, 0, CAR_LENGTH / 2 + 90, 0);
  beam.addColorStop(0, 'rgba(255,240,190,0.30)');
  beam.addColorStop(1, 'rgba(255,240,190,0)');
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(CAR_LENGTH / 2, -7);
  ctx.lineTo(CAR_LENGTH / 2 + 90, -20);
  ctx.lineTo(CAR_LENGTH / 2 + 90, 20);
  ctx.lineTo(CAR_LENGTH / 2, 7);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  // Player marker: a floating chevron so the eye finds your car at once.
  if (isPlayer) {
    ctx.fillStyle = '#ffd23e';
    ctx.save();
    ctx.translate(car.x, car.y - 34);
    ctx.beginPath();
    ctx.moveTo(0, 10);
    ctx.lineTo(-8, -2);
    ctx.lineTo(8, -2);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

// ---- HUD ----

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(12,10,8,0.72)';
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,210,62,0.45)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

export function drawHud(ctx, ui, W, H) {
  const { player, cars, raceTimeMs, message, messageUntil, deltaMs, countdown } = ui;
  ctx.textBaseline = 'alphabetic';
  // Top-left: lap + times.
  panel(ctx, 16, 14, 250, 108);
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 34px Verdana, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`LAP ${Math.min(player.lap, 3)}/3`, 32, 56);
  ctx.fillStyle = '#f5f2e8';
  ctx.font = 'bold 17px Verdana, sans-serif';
  ctx.fillText(fmtTime(raceTimeMs), 32, 84);
  ctx.fillStyle = '#c9c2ae';
  ctx.font = '13px Verdana, sans-serif';
  ctx.fillText(`LAST ${fmtTime(player.lastLapMs)}`, 32, 106);
  ctx.fillText(`BEST ${fmtTime(player.bestLapMs)}`, 150, 106);
  // Top-centre: position.
  panel(ctx, W / 2 - 78, 14, 156, 66);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 40px Verdana, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`P${ui.position}`, W / 2, 58);
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 12px Verdana, sans-serif';
  ctx.fillText('OF 4  ·  SENJA CIRCUIT', W / 2, 72);
  // Top-right: speed.
  panel(ctx, W - 266, 14, 250, 108);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 44px Verdana, sans-serif';
  ctx.fillText(`${ui.speedKmh}`, W - 88, 62);
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 15px Verdana, sans-serif';
  ctx.fillText('km/h', W - 32, 60);
  ctx.fillStyle = '#c9c2ae';
  ctx.font = '13px Verdana, sans-serif';
  const deltaText = deltaMs == null ? 'DELTA --.--' : `DELTA ${deltaMs >= 0 ? '+' : ''}${(deltaMs / 1000).toFixed(2)}s`;
  ctx.fillStyle = deltaMs != null && deltaMs < 0 ? '#7ef0c1' : '#c9c2ae';
  ctx.fillText(deltaText, W - 32, 106);
  // Centre message (countdown, final lap, wrong way, finished).
  const now = performance.now();
  if (countdown != null && countdown > 0) {
    ctx.fillStyle = 'rgba(12,10,8,0.6)';
    ctx.beginPath();
    ctx.arc(W / 2, H / 2 - 40, 64, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffd23e';
    ctx.font = 'bold 72px Verdana, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(countdown), W / 2, H / 2 - 14);
  } else if (message && now < messageUntil) {
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 34px Verdana, sans-serif';
    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(0,0,0,0.8)';
    ctx.shadowBlur = 8;
    ctx.fillText(message, W / 2, 190);
    ctx.shadowBlur = 0;
  }
  // Bottom-right: minimap.
  drawMinimap(ctx, ui.track, cars, W - 236, H - 166, 220, 150);
  // Bottom-left: live standings strip.
  panel(ctx, 16, H - 100, 250, 84);
  const order = ui.standings.slice(0, 4);
  // Standings rows, one line each.
  ctx.font = '13px Verdana, sans-serif';
  ctx.textAlign = 'left';
  order.forEach((c, i) => {
    ctx.fillStyle = c.isPlayer ? '#ffd23e' : '#d8d2c0';
    const gap = c.gapMs == null ? '' : i === 0 ? '  LEADER' : `  +${(c.gapMs / 1000).toFixed(1)}s`;
    ctx.fillText(`${i + 1}. ${c.name}${gap}`, 30, H - 76 + i * 17);
  });
}

function drawMinimap(ctx, track, cars, x, y, w, h) {
  panel(ctx, x, y, w, h);
  const pad = 14;
  const sx = (w - pad * 2) / 2600;
  const sy = (h - pad * 2) / 1700;
  const k = Math.min(sx, sy);
  const ox = x + (w - 2600 * k) / 2;
  const oy = y + (h - 1700 * k) / 2;
  ctx.strokeStyle = '#8f8a7c';
  ctx.lineWidth = 5;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  track.samples.forEach((p, i) => {
    const px = ox + p.x * k;
    const py = oy + p.y * k;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.closePath();
  ctx.stroke();
  // Start line tick.
  const st = track.samples[track.startIndex];
  ctx.fillStyle = '#ffd23e';
  ctx.fillRect(ox + st.x * k - 3, oy + st.y * k - 3, 6, 6);
  for (const car of cars) {
    ctx.fillStyle = car.isPlayer ? '#ffd23e' : car.color;
    ctx.beginPath();
    ctx.arc(ox + car.x * k, oy + car.y * k, car.isPlayer ? 6 : 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.6)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  ctx.fillStyle = '#c9c2ae';
  ctx.font = 'bold 10px Verdana, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('TRACK MAP', x + 10, y + 14);
}

// ---- screens ----

export function drawTitle(ctx, W, H, bestLapMs, buttons) {
  ctx.fillStyle = 'rgba(10,8,6,0.55)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 15px Verdana, sans-serif';
  ctx.fillText('D U S K   G R A N D   P R I X', W / 2, 168);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 84px Verdana, sans-serif';
  ctx.shadowColor = 'rgba(0,0,0,0.7)';
  ctx.shadowBlur = 18;
  ctx.fillText('SENJA CIRCUIT', W / 2, 252);
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#f5e9c8';
  ctx.font = '20px Verdana, sans-serif';
  ctx.fillText('Three laps. Four cars. One sunset. Beat the volcano road.', W / 2, 292);
  // Start button.
  const btn = { id: 'start', x: W / 2 - 150, y: 330, w: 300, h: 64 };
  buttons.push(btn);
  ctx.fillStyle = '#e8823a';
  roundRect(ctx, btn.x, btn.y, btn.w, btn.h, 12);
  ctx.fill();
  ctx.strokeStyle = '#ffd23e';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#1a1208';
  ctx.font = 'bold 26px Verdana, sans-serif';
  ctx.fillText('START RACE', W / 2, btn.y + 42);
  ctx.fillStyle = '#d8d2c0';
  ctx.font = '15px Verdana, sans-serif';
  ctx.fillText('Arrows / WASD to drive · Space to brake · R to restart', W / 2, 428);
  if (bestLapMs != null) {
    ctx.fillStyle = '#7ef0c1';
    ctx.font = 'bold 16px Verdana, sans-serif';
    ctx.fillText(`YOUR BEST LAP  ${fmtTime(bestLapMs)}`, W / 2, 460);
  }
  ctx.fillStyle = 'rgba(245,242,232,0.75)';
  ctx.font = '13px Verdana, sans-serif';
  ctx.fillText('Ayu · Bimo · Sari are already on the grid. Don\'t let the sunset beat you to the line.', W / 2, 500);
}

export function drawResults(ctx, W, H, results, buttons) {
  ctx.fillStyle = 'rgba(10,8,6,0.62)';
  ctx.fillRect(0, 0, W, H);
  panel(ctx, W / 2 - 300, 110, 600, 400);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 40px Verdana, sans-serif';
  ctx.fillText(results.title, W / 2, 168);
  ctx.fillStyle = '#f5f2e8';
  ctx.font = '17px Verdana, sans-serif';
  ctx.fillText(results.subtitle, W / 2, 200);
  ctx.textAlign = 'left';
  results.rows.forEach((row, i) => {
    const y = 248 + i * 44;
    ctx.fillStyle = row.isPlayer ? '#ffd23e' : '#f5f2e8';
    ctx.font = 'bold 19px Verdana, sans-serif';
    ctx.fillText(`${row.place}`, W / 2 - 260, y);
    ctx.fillText(row.name, W / 2 - 210, y);
    ctx.textAlign = 'right';
    ctx.fillText(row.time, W / 2 + 260, y);
    ctx.textAlign = 'left';
  });
  ctx.textAlign = 'center';
  ctx.fillStyle = '#c9c2ae';
  ctx.font = '15px Verdana, sans-serif';
  ctx.fillText(`Best lap ${fmtTime(results.bestLapMs)}  ·  Press R or click below to race again`, W / 2, 448);
  const btn = { id: 'again', x: W / 2 - 150, y: 470, w: 300, h: 56 };
  buttons.push(btn);
  ctx.fillStyle = '#e8823a';
  roundRect(ctx, btn.x, btn.y, btn.w, btn.h, 12);
  ctx.fill();
  ctx.fillStyle = '#1a1208';
  ctx.font = 'bold 22px Verdana, sans-serif';
  ctx.fillText('RACE AGAIN', W / 2, btn.y + 37);
}

export function drawPaused(ctx, W, H, buttons) {
  ctx.fillStyle = 'rgba(10,8,6,0.6)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 52px Verdana, sans-serif';
  ctx.fillText('PAUSED', W / 2, 330);
  ctx.fillStyle = '#d8d2c0';
  ctx.font = '17px Verdana, sans-serif';
  ctx.fillText('Press P to resume · R to restart', W / 2, 368);
  const btn = { id: 'resume', x: W / 2 - 130, y: 400, w: 260, h: 54 };
  buttons.push(btn);
  ctx.fillStyle = '#e8823a';
  roundRect(ctx, btn.x, btn.y, btn.w, btn.h, 12);
  ctx.fill();
  ctx.fillStyle = '#1a1208';
  ctx.font = 'bold 22px Verdana, sans-serif';
  ctx.fillText('RESUME', W / 2, btn.y + 36);
}

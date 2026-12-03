// AI drivers for Senja Circuit.
// Each rival follows the racing line: a point ahead on the centreline,
// shifted toward the inside of the corner ahead, at a speed the corner
// allows. Small per-driver skill and wobble keep them from looking glued
// to the same line, and a gentle rubber band keeps the race close without
// ever letting a rival teleport or cheat the track.

import { pointAhead } from './track.js';

export const RIVALS = [
  { name: 'AYU', color: '#e2483d', accent: '#ffd23e', skill: 0.97, wobble: 0.9, offset: -26 },
  { name: 'BIMO', color: '#2f7fe0', accent: '#ffffff', skill: 0.93, wobble: 1.3, offset: 22 },
  { name: 'SARI', color: '#8a4fd0', accent: '#7ef0c1', skill: 0.90, wobble: 1.7, offset: 0 },
];

// Angle difference wrapped to [-PI, PI].
function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

// Drive one AI car for a step. `raceTime` is seconds since the green light,
// `playerProgress` is the player's total race distance (for rubber banding).
export function driveAi(car, driver, dt, track, raceTime, playerProgress) {
  // Look ahead further the faster the car goes.
  const look = 90 + Math.abs(car.speed) * 0.42;
  const target = pointAhead(track, car.sampleIndex, look);

  // Racing line: drift to the inside of the corner ahead.
  const aheadFar = pointAhead(track, car.sampleIndex, look * 2.4);
  const inside = aheadFar.curve > 0.04 ? 1 : aheadFar.curve < -0.04 ? -1 : 0;
  const wob = Math.sin(raceTime * driver.wobble + driver.offset) * 8;
  const lat = driver.offset * 0.6 + inside * 18 + wob;
  const nx = -Math.sin(target.angle);
  const ny = Math.cos(target.angle);
  const tx = target.x + nx * lat;
  const ty = target.y + ny * lat;

  const want = Math.atan2(ty - car.y, tx - car.x);
  const steer = Math.max(-1, Math.min(1, angleDiff(want, car.angle) * 2.4));

  // Corner speed: slow for the bend ahead, flat out on the straights.
  const corner = Math.abs(aheadFar.curve);
  let targetSpeed = 660;
  if (corner > 0.10) targetSpeed = 340;
  else if (corner > 0.06) targetSpeed = 470;
  else if (corner > 0.03) targetSpeed = 560;
  targetSpeed *= driver.skill;

  // Rubber band: a rival far behind the player finds a little extra pace,
  // one far ahead eases off, so the pack stays a race instead of a parade.
  const gap = playerProgress - car.progress;
  if (gap > 700) targetSpeed *= 1.06;
  else if (gap < -900) targetSpeed *= 0.94;

  const throttle = car.speed < targetSpeed ? 1 : 0;
  const brake = car.speed > targetSpeed + 40 ? 1 : 0;
  return { throttle, brake, steer };
}

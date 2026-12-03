// Car physics for Senja Circuit: one arcade model shared by the player and
// the AI drivers. A car has a position, a heading, a forward speed and a
// lateral slide; steering bites harder the faster the car goes, the grass
// drags it down, and hard cornering leaves skid marks behind.

import { nearestSample } from './track.js';

export const CAR_LENGTH = 44;
export const CAR_WIDTH = 22;

export function makeCar(opts) {
  return {
    name: opts.name,
    color: opts.color,
    accent: opts.accent,
    isPlayer: !!opts.isPlayer,
    x: opts.x,
    y: opts.y,
    angle: opts.angle,
    speed: 0,
    slide: 0,
    // Race state
    sampleIndex: 0,
    lap: 1,
    progress: 0,
    finished: false,
    finishTime: null,
    lastLapMs: null,
    bestLapMs: null,
    lapStartMs: 0,
    // Feel
    offTrack: false,
    skidding: false,
    steerVisual: 0,
  };
}

// One physics step. `input` is { throttle: 0..1, brake: 0..1, steer: -1..1 }.
// `dt` is seconds. Returns nothing; the car is mutated in place.
export function stepCar(car, input, dt, track) {
  const onGrass = carOffTrack(car, track);
  car.offTrack = onGrass;

  // Longitudinal: engine pull, braking, drag and the grass penalty.
  const maxSpeed = onGrass ? 250 : 660;
  const accel = onGrass ? 150 : 540;
  if (input.throttle > 0) car.speed += accel * input.throttle * dt;
  // Down is a brake while moving, and reverse gear once nearly stopped, so
  // a car pinned against the barrier can always back out.
  if (input.brake > 0) {
    if (car.speed > 30) car.speed -= (input.brake > 0.9 ? 900 : 520) * input.brake * dt;
    else car.speed -= 260 * input.brake * dt;
  }
  car.speed -= car.speed * (onGrass ? 0.9 : 0.22) * dt;
  if (car.speed > maxSpeed) car.speed = maxSpeed;
  if (car.speed < -120) car.speed = -120;
  if (Math.abs(car.speed) < 4 && input.throttle === 0) car.speed = 0;

  // Steering: grip falls off at very high speed, and the car slides when
  // the wheel is hard over while fast.
  const speedFactor = Math.min(1, Math.abs(car.speed) / 260);
  const grip = onGrass ? 1.1 : 2.6;
  const steerRate = grip * (1.25 - 0.55 * speedFactor);
  car.angle += input.steer * steerRate * speedFactor * dt * Math.sign(car.speed || 1);
  car.steerVisual += (input.steer - car.steerVisual) * Math.min(1, dt * 10);

  const sliding = Math.abs(input.steer) > 0.82 && Math.abs(car.speed) > 380;
  car.skidding = sliding && !onGrass;
  const targetSlide = sliding ? input.steer * 0.35 : 0;
  car.slide += (targetSlide - car.slide) * Math.min(1, dt * 6);

  // Integrate: forward motion plus a sideways slide component.
  const fx = Math.cos(car.angle);
  const fy = Math.sin(car.angle);
  const px = -fy;
  const py = fx;
  car.x += (fx * car.speed + px * car.slide * car.speed * 0.45) * dt;
  car.y += (fy * car.speed + py * car.slide * car.speed * 0.45) * dt;

  // Soft wall: the run-off ends in a tyre barrier that bleeds speed.
  const pos = nearestSample(track, car.x, car.y);
  car.sampleIndex = pos;
  const s = track.samples[pos];
  const lateral = (car.x - s.x) * s.nx + (car.y - s.y) * s.ny;
  const limit = track.halfWidth + 95;
  if (Math.abs(lateral) > limit) {
    const push = Math.abs(lateral) - limit;
    const sign = lateral > 0 ? 1 : -1;
    car.x -= s.nx * sign * push;
    car.y -= s.ny * sign * push;
    car.speed *= 0.55;
  }
}

// Is the car off the asphalt? Used for drag, dust and the off-track flag.
export function carOffTrack(car, track) {
  const s = track.samples[car.sampleIndex];
  const lateral = (car.x - s.x) * s.nx + (car.y - s.y) * s.ny;
  return Math.abs(lateral) > track.halfWidth;
}

// Speed shown on the HUD, in km/h, from world units per second.
export function speedKmh(car) {
  return Math.round(Math.abs(car.speed) * 0.36);
}

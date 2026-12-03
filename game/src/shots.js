// Screenshot scenes for Senja Circuit.
// The game is driven for real — the same update loop, the same physics, a
// fixed timestep and an autopilot for the player — then frozen, so each
// screenshot is a genuine frame of a race that was actually played, not a
// staged pose. A shot is chosen with ?shot=<name>&seed=<n> in the URL.
//
//   cover    lap 2, mid-pack fight on the main straight, speed up
//   start    the grid under the countdown lights
//   overtake lap 3, side by side through the hairpin
//   finish   the podium screen after a full three-lap race

import { startRace, update, autopilotInput } from './game.js';

const DT = 1 / 60;

function simulateRace(game, racingSeconds) {
  startRace(game);
  const steps = Math.round((racingSeconds + 4) * 60);
  for (let i = 0; i < steps; i += 1) {
    if (game.phase === 'finished') break;
    update(game, DT, autopilotInput(game, game.player));
  }
  game.frozen = true;
}

export function applyShot(game, name) {
  game.shotMode = name;
  if (name === 'start') {
    // Grid, countdown showing 3, cars waiting for the lights.
    startRace(game);
    game.countdownMs = 2500;
    game.countdownShown = 3;
    game.frozen = true;
    return { scene: 'start' };
  }
  if (name === 'overtake') {
    simulateRace(game, 40);
    return { scene: 'overtake' };
  }
  if (name === 'finish') {
    simulateRace(game, 240);
    return { scene: 'finish' };
  }
  // Default: cover — lap 2, flat out.
  simulateRace(game, 26);
  return { scene: 'cover' };
}

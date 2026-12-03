# Senja Circuit — Dusk Grand Prix

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/0xsolsepatu/senja-circuit/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/0xsolsepatu/senja-circuit/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

A complete, original top-down racing game for the make.fun competition
"Make the best racing game" (best-racing-game-20261202-2000). It runs in a
desktop browser from static files, with no network request.

## The game

Three laps around a volcano-side circuit at dusk. You against three rivals
— Ayu, Bimo and Sari — on a closed loop with a hairpin, an S-section and a
long main straight. The low sun throws long shadows across the grass, the
floodlights are warming up, and the checkered line waits at the end of the
straight.

- **Drive:** Arrow keys or WASD, Space to brake, P to pause, R to restart,
  M to mute. Mouse clicks the menu buttons.
- **Race:** 3 laps, 4 cars, live position, lap counter, speed readout,
  current/last/best lap times, a split delta against your best lap, and a
  track map with every car on it.
- **Feel:** arcade physics with drift and off-track drag, skid marks and
  dust, AI rivals that follow the racing line and keep the pack close, and
  synthesised engine, skid and chime sounds (WebAudio, no audio files).

## Play it

```
node serve.ts
```

Then open http://localhost:8080 in desktop Chrome.

## Screenshots

The four screenshots in `screenshots/` are real renders of this code,
taken in headless Chrome at 1280x720. Each `?shot=` scene drives the race
for real (fixed timestep, autopilot) and freezes it: cover (lap 2, flat
out), start (the grid under the countdown), overtake (lap 3, side by side
through the hairpin), finish (the podium screen).

## Hand it in

```
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` copies `game/` and `screenshots/` to the output directory and
writes `dossier.json` with the kit's vendored library
(`vendor/makefun-game.ts`, unchanged).

## Files

- `game/index.html` — the page
- `game/src/main.js` — bootstrap, input, frame loop, shot hook
- `game/src/game.js` — race state, lap rules, camera, particles
- `game/src/track.js` — the circuit: Catmull-Rom spline, samples, grid
- `game/src/car.js` — arcade car physics shared by player and AI
- `game/src/ai.js` — rival drivers on the racing line
- `game/src/render.js` — all drawing: track, dusk scenery, cars, HUD
- `game/src/audio.js` — synthesised engine, skid and chime sounds
- `game/src/rng.js` — seeded random numbers
- `game/src/shots.js` — the four deterministic screenshot scenes

## Licence

MIT — see LICENSE.

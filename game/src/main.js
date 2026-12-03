// Bootstrap for Senja Circuit: input, the frame loop and the shot hook.
// Nothing here is game logic; that lives in game.js. This file wires the
// canvas to the keyboard and mouse, runs the loop at the display's pace,
// and answers ?shot= URLs for the screenshot driver.

import { createGame, startRace, update, render, snapshot } from './game.js';
import { applyShot } from './shots.js';

const canvas = document.getElementById('game');
const game = createGame(canvas);
window.__senja = game;
window.__senjaSnapshot = () => snapshot(game);

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');

const KEYMAP = {
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  Space: 'brake',
};

window.addEventListener('keydown', (event) => {
  const mapped = KEYMAP[event.code];
  if (mapped) {
    game.input[mapped] = true;
    event.preventDefault();
  }
  if (event.code === 'KeyM') {
    game.audio.setMuted(!game.audio.muted);
  }
  if (event.code === 'KeyP') {
    if (game.phase === 'racing') game.phase = 'paused';
    else if (game.phase === 'paused') game.phase = 'racing';
  }
  if (event.code === 'KeyR') {
    if (game.phase !== 'title') startRace(game);
  }
  if (event.code === 'Enter' || event.code === 'Space') {
    if (game.phase === 'title') startRace(game);
    else if (game.phase === 'finished') startRace(game);
  }
  game.audio.unlock();
});

window.addEventListener('keyup', (event) => {
  const mapped = KEYMAP[event.code];
  if (mapped) game.input[mapped] = false;
});

canvas.addEventListener('mousedown', (event) => {
  game.audio.unlock();
  const rect = canvas.getBoundingClientRect();
  const x = ((event.clientX - rect.left) / rect.width) * 1280;
  const y = ((event.clientY - rect.top) / rect.height) * 720;
  for (const btn of game.buttons) {
    if (x >= btn.x && x <= btn.x + btn.w && y >= btn.y && y <= btn.y + btn.h) {
      if (btn.id === 'start' || btn.id === 'again') startRace(game);
      else if (btn.id === 'resume') game.phase = 'racing';
      break;
    }
  }
});

canvas.addEventListener('mousemove', (event) => {
  const rect = canvas.getBoundingClientRect();
  const x = ((event.clientX - rect.left) / rect.width) * 1280;
  const y = ((event.clientY - rect.top) / rect.height) * 720;
  canvas.style.cursor = game.buttons.some(
    (b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h,
  )
    ? 'pointer'
    : 'default';
});

let last = performance.now();
let firstFrame = true;

function frame(now) {
  const dt = Math.min(0.05, Math.max(0.0001, (now - last) / 1000));
  last = now;
  update(game, dt);
  render(game);
  if (firstFrame) {
    firstFrame = false;
    window.__shotReady = true;
  }
  requestAnimationFrame(frame);
}

if (shot) {
  // A screenshot scene: drive the race, freeze it, then render once.
  applyShot(game, shot);
  render(game);
  window.__shotReady = true;
  // Keep rendering the frozen frame so the page never goes blank.
  requestAnimationFrame(function still(now) {
    last = now;
    render(game);
    requestAnimationFrame(still);
  });
} else {
  requestAnimationFrame(frame);
}

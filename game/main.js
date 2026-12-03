// main.js — Senja Circuit game loop: menu, 3-2-1-GO countdown, the 3-lap
// race against three AI rivals, and the results screen. Also stages the
// deterministic ?shot= scenes (cover / corner / drift / finish) used for the
// entry screenshots, frozen so every capture renders the same frame.

import { buildTrack, pointAtDistance, trackBounds } from './track.js';
import { RaceCar, TOP_SPEED, kmh, resolveCarCollision } from './car.js';
import { makeRivals, racePositions, updateRival } from './rivals.js';
import { drawCar, drawMinimap, drawParticles, drawSkids, drawWorld, makeScenery } from './render.js';
import { RaceAudio } from './audio.js';
import { makeRng, seedFromUrl, shotFromUrl } from './rng.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const W = canvas.width;
const H = canvas.height;

const hudLap = document.getElementById('hud-lap');
const hudPos = document.getElementById('hud-pos');
const hudSpeed = document.getElementById('hud-speed');
const hudBest = document.getElementById('hud-best');
const hudTime = document.getElementById('hud-time');
const hudMsg = document.getElementById('hud-msg');
const minimap = document.getElementById('minimap');
const menuEl = document.getElementById('menu');
const countdownEl = document.getElementById('countdown');
const finishEl = document.getElementById('finish');
const finishRows = document.getElementById('finish-rows');
const finishTitle = document.getElementById('finish-title');

const seed = seedFromUrl();
const rng = makeRng(seed);
const track = buildTrack();
const bounds = trackBounds(track);
const scenery = makeScenery(rng, bounds);
const audio = new RaceAudio();

const PLAYER_DEF = { name: 'KAMU', color: '#ff5a3c', accent: '#5c150a', silhouette: 'f1' };

let player;
let rivals;
let state = 'menu'; // menu | countdown | racing | finished
let raceTime = 0;
let countdownT = 0;
let lastCountdownShown = '';
let particles = [];
let camera = { x: 0, y: 0 };
let frozenShot = false;
let finishShown = false;

const input = { up: false, down: false, left: false, right: false };

function formatTime(t) {
  if (t === null || t === undefined || !Number.isFinite(t)) return '--:--.--';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${String(m).padStart(2, '0')}:${s.toFixed(2).padStart(5, '0')}`;
}

function ordinal(n) {
  return ['1st', '2nd', '3rd', '4th'][n - 1] || `${n}th`;
}

function resetRace() {
  player = new RaceCar({ ...PLAYER_DEF, x: 0, y: 0, angle: 0 });
  player.placeOnTrack(track, -30, -26);
  player.progress = -30;
  rivals = makeRivals(track);
  raceTime = 0;
  countdownT = 0;
  lastCountdownShown = '';
  particles = [];
  finishShown = false;
  player.lapStart = 0;
  for (const r of rivals) r.lapStart = 0;
  updateHud();
}

function startCountdown() {
  resetRace();
  state = 'countdown';
  countdownT = 3.999;
  menuEl.classList.add('hidden');
  finishEl.classList.add('hidden');
  countdownEl.classList.remove('hidden');
  audio.ensure();
}

function beginRace() {
  state = 'racing';
  countdownEl.classList.add('hidden');
  countdownEl.textContent = '';
  audio.goBeep();
  showMessage('GO!', 900);
}

function showMessage(text, ms) {
  hudMsg.textContent = text;
  hudMsg.classList.remove('hidden');
  window.clearTimeout(showMessage._t);
  showMessage._t = window.setTimeout(() => hudMsg.classList.add('hidden'), ms);
}

function updateHud() {
  const { positionOf } = racePositions(player, rivals);
  hudLap.textContent = `LAP ${Math.max(1, Math.min(player.lap, 3))}/3`;
  hudPos.textContent = ordinal(positionOf(player));
  hudSpeed.textContent = `${kmh(player.speed)}`;
  hudBest.textContent = `BEST ${formatTime(player.bestLap)}`;
  hudTime.textContent = formatTime(raceTime);
  drawMinimap(minimap, track, [player, ...rivals], player);
}

function spawnConfetti(x, y) {
  const colors = ['#ff5a3c', '#f5c518', '#19b8a6', '#9b59d0', '#ffffff'];
  for (let i = 0; i < 60; i++) {
    // Spread wide around the car so the winner stays visible under it.
    const a = rng.range(0, Math.PI * 2);
    const r = rng.range(70, 220);
    particles.push({
      x: x + Math.cos(a) * r,
      y: y + Math.sin(a) * r,
      vx: rng.range(-120, 120),
      vy: rng.range(-160, -20),
      rot: rng.range(0, Math.PI * 2),
      vr: rng.range(-6, 6),
      life: 1,
      color: rng.pick(colors),
    });
  }
}

function showFinish() {
  if (finishShown) return;
  finishShown = true;
  state = 'finished';
  const { sorted, positionOf } = racePositions(player, rivals);
  finishTitle.textContent =
    positionOf(player) === 1 ? 'JUARA! Senja Circuit milikmu!' : `FINISH — ${ordinal(positionOf(player))} dari 4`;
  finishRows.innerHTML = '';
  sorted.forEach((car, i) => {
    const row = document.createElement('div');
    row.className = 'finish-row' + (car === player ? ' me' : '');
    const time = car.finishTime !== null ? formatTime(car.finishTime) : 'DNF';
    const best = car.bestLap !== null ? formatTime(car.bestLap) : '--:--.--';
    row.innerHTML = `<span class="pos">${ordinal(i + 1)}</span><span class="dot" style="background:${car.color}"></span><span class="nm">${car.name}</span><span class="tm">${time}</span><span class="bt">best ${best}</span>`;
    finishRows.appendChild(row);
  });
  finishEl.classList.remove('hidden');
  audio.finishFanfare();
  spawnConfetti(player.x, player.y);
}

// --- deterministic screenshot staging -------------------------------------

function stageShot(shot) {
  resetRace();
  state = 'racing';
  menuEl.classList.add('hidden');
  finishEl.classList.add('hidden');
  countdownEl.classList.add('hidden');
  frozenShot = true;
  const total = track.totalLength;
  if (shot === 'cover') {
    // The full grid, just past the line, accelerating into lap 1.
    raceTime = 4.2;
    player.placeOnTrack(track, 120, -26);
    player.progress = 120;
    player.vx = Math.cos(player.angle) * 260;
    player.vy = Math.sin(player.angle) * 260;
    player.speed = 260;
    rivals.forEach((r, i) => {
      const d = 80 - i * 55;
      r.placeOnTrack(track, d, i % 2 === 0 ? 26 : -26);
      r.progress = d;
      r.vx = Math.cos(r.angle) * 240;
      r.vy = Math.sin(r.angle) * 240;
      r.speed = 240;
    });
    showMessage('GO!', 10 ** 9);
  } else if (shot === 'corner') {
    // The hairpin at the north: player on the inside line, rivals behind.
    raceTime = 12.4;
    player.lap = 1;
    const d = total * 0.30;
    player.placeOnTrack(track, d, -18);
    player.progress = d;
    player.vx = Math.cos(player.angle) * 210;
    player.vy = Math.sin(player.angle) * 210;
    player.speed = 210;
    rivals.forEach((r, i) => {
      const rd = d - 90 - i * 70;
      r.placeOnTrack(track, rd, 20 - i * 18);
      r.progress = rd;
      r.vx = Math.cos(r.angle) * 200;
      r.vy = Math.sin(r.angle) * 200;
      r.speed = 200;
    });
  } else if (shot === 'drift') {
    // Mid S-curve, player sliding sideways with fresh skid marks.
    raceTime = 29.8;
    player.lap = 2;
    player.bestLap = 18.05;
    const d = total * 0.66;
    player.placeOnTrack(track, d, 10);
    player.progress = d;
    player.angle += 0.42;
    player.drifting = true;
    player.vx = Math.cos(player.angle - 0.42) * 380;
    player.vy = Math.sin(player.angle - 0.42) * 380;
    player.speed = 380;
    for (let i = 0; i < 18; i++) {
      const back = pointAtDistance(track, d - 36 - i * 14);
      const px = -Math.sin(back.heading);
      const py = Math.cos(back.heading);
      for (const side of [-11, 11]) {
        player.skid.push({
          x: back.x + px * side,
          y: back.y + py * side,
          angle: back.heading,
          life: 1 - i * 0.02,
        });
      }
    }
    rivals.forEach((r, i) => {
      const rd = d - 320 - i * 100;
      r.placeOnTrack(track, rd, -20 + i * 22);
      r.progress = rd;
      r.vx = Math.cos(r.angle) * 330;
      r.vy = Math.sin(r.angle) * 330;
      r.speed = 330;
    });
  } else if (shot === 'finish') {
    // Final lap, player crossing the checkered line in 1st.
    raceTime = 54.6;
    player.lap = 3;
    player.bestLap = 17.42;
    player.lapTimes = [18.31, 17.42];
    const d = total * 2 + total - 40;
    player.placeOnTrack(track, d % total, -10);
    player.progress = d;
    player.vx = Math.cos(player.angle) * 480;
    player.vy = Math.sin(player.angle) * 480;
    player.speed = 480;
    player.boosting = true;
    rivals.forEach((r, i) => {
      const rd = d - 160 - i * 110;
      r.placeOnTrack(track, rd % total, 22 - i * 20);
      r.progress = rd;
      r.vx = Math.cos(r.angle) * 430;
      r.vy = Math.sin(r.angle) * 430;
      r.speed = 430;
    });
    spawnConfetti(player.x, player.y);
  }
  updateHud();
  snapCameraToPlayer();
}

function snapCameraToPlayer() {
  camera.x = player.x - W / 2;
  camera.y = player.y - H / 2;
}

// --- input ----------------------------------------------------------------

const KEYMAP = {
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
};

window.addEventListener('keydown', (e) => {
  if (KEYMAP[e.code]) {
    input[KEYMAP[e.code]] = true;
    e.preventDefault();
    audio.ensure();
    if (state === 'menu') startCountdown();
  }
  if (e.code === 'KeyM') {
    const muted = audio.toggleMute();
    showMessage(muted ? 'SUARA MATI (M)' : 'SUARA NYALA (M)', 1200);
  }
  if (e.code === 'Enter') {
    audio.ensure();
    if (state === 'menu' || state === 'finished') startCountdown();
  }
});
window.addEventListener('keyup', (e) => {
  if (KEYMAP[e.code]) input[KEYMAP[e.code]] = false;
});
document.getElementById('start-btn').addEventListener('click', () => {
  audio.ensure();
  startCountdown();
});
document.getElementById('again-btn').addEventListener('click', () => {
  audio.ensure();
  startCountdown();
});
document.getElementById('mute-btn').addEventListener('click', () => {
  audio.ensure();
  const muted = audio.toggleMute();
  document.getElementById('mute-btn').textContent = muted ? 'SUARA: MATI' : 'SUARA: NYALA';
});

// --- render ---------------------------------------------------------------

function render() {
  ctx.save();
  ctx.clearRect(0, 0, W, H);
  // Camera: follow the player, clamped to the world.
  const pad = 80;
  camera.x += (player.x - W / 2 - camera.x) * 0.12;
  camera.y += (player.y - H / 2 - camera.y) * 0.12;
  camera.x = Math.max(bounds.minX - 500 - pad, Math.min(bounds.maxX + 500 + pad - W, camera.x));
  camera.y = Math.max(bounds.minY - 400 - pad, Math.min(bounds.maxY + 400 + pad - H, camera.y));
  ctx.translate(-Math.round(camera.x), -Math.round(camera.y));
  const view = { x0: camera.x - 40, y0: camera.y - 40, x1: camera.x + W + 40, y1: camera.y + H + 40 };
  drawWorld(ctx, track, scenery, view);
  const all = [player, ...rivals];
  drawSkids(ctx, all);
  // Draw far cars first so the player sits on top when overlapped.
  const sorted = [...all].sort((a, b) => (a === player ? 1 : b === player ? -1 : 0));
  for (const car of sorted) drawCar(ctx, car);
  drawParticles(ctx, particles);
  ctx.restore();
}

// --- loop -----------------------------------------------------------------

let lastT = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastT) / 1000);
  lastT = now;
  if (!frozenShot) {
    if (state === 'countdown') {
      countdownT -= dt;
      const shown = countdownT > 3 ? '3' : countdownT > 2 ? '2' : countdownT > 1 ? '1' : 'GO!';
      if (shown !== lastCountdownShown) {
        lastCountdownShown = shown;
        countdownEl.textContent = shown;
        countdownEl.classList.toggle('go', shown === 'GO!');
        if (shown !== 'GO!') audio.countdownTick();
      }
      if (countdownT <= 0) beginRace();
    } else if (state === 'racing') {
      raceTime += dt;
      const wasBoosting = player.boosting;
      player.update(dt, input, track, raceTime);
      if (player.boosting && !wasBoosting) audio.boostBeep();
      for (const r of rivals) updateRival(r, dt, track, player, raceTime);
      const all = [player, ...rivals];
      for (let i = 0; i < all.length; i++) {
        for (let j = i + 1; j < all.length; j++) resolveCarCollision(all[i], all[j]);
      }
      for (const p of particles) {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 260 * dt;
        p.rot += p.vr * dt;
        p.life -= dt * 0.5;
      }
      particles = particles.filter((p) => p.life > 0);
      audio.update(player.speed / TOP_SPEED, player.drifting, true);
      updateHud();
      if (player.finished) showFinish();
    } else if (state === 'finished') {
      for (const p of particles) {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 260 * dt;
        p.rot += p.vr * dt;
        p.life -= dt * 0.5;
      }
      particles = particles.filter((p) => p.life > 0);
      audio.update(0, false, false);
    }
  }
  render();
  requestAnimationFrame(frame);
}

// --- boot -----------------------------------------------------------------

resetRace();
const shot = shotFromUrl();
if (shot === 'cover' || shot === 'corner' || shot === 'drift' || shot === 'finish') {
  stageShot(shot);
} else {
  // Menu backdrop: park the camera over the start straight.
  player.placeOnTrack(track, 60, 0);
  player.progress = 60;
  snapCameraToPlayer();
}
requestAnimationFrame(frame);

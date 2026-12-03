// render.js — everything Senja Circuit draws on its canvas: the sunset
// coast (sea, beach, grass), the asphalt loop with its checkered start line
// and boost pads, the four cars in distinct silhouettes, skid marks,
// particles, and the track minimap.

import { BOOST_PADS, TRACK_HALF_WIDTH, pointAtDistance } from './track.js';
import { CAR_LENGTH, CAR_WIDTH } from './car.js';

const SEA = '#1d6f8e';
const SEA_DEEP = '#155a75';
const SAND = '#e8c98f';
const SAND_DARK = '#d9b878';
const GRASS = '#5d8a4a';
const GRASS_DARK = '#527d41';
const ASPHALT = '#43434b';
const ASPHALT_EDGE = '#f2ede2';

/** Precomputed scenery so the menu backdrop and the race share one coast. */
export function makeScenery(rng, bounds) {
  const clouds = [];
  for (let i = 0; i < 14; i++) {
    clouds.push({
      x: rng.range(bounds.minX - 200, bounds.maxX + 200),
      y: rng.range(bounds.minY - 200, bounds.maxY + 200),
      r: rng.range(40, 110),
      a: rng.range(0.08, 0.2),
    });
  }
  const palms = [];
  for (let i = 0; i < 26; i++) {
    palms.push({
      x: rng.range(bounds.minX, bounds.maxX),
      y: rng.range(bounds.minY, bounds.maxY),
      s: rng.range(0.8, 1.4),
      lean: rng.range(-0.4, 0.4),
    });
  }
  const dunes = [];
  for (let i = 0; i < 40; i++) {
    dunes.push({
      x: rng.range(bounds.minX, bounds.maxX),
      y: rng.range(bounds.minY, bounds.maxY),
      r: rng.range(14, 46),
    });
  }
  return { clouds, palms, dunes };
}

function traceCentreline(ctx, track) {
  ctx.beginPath();
  track.samples.forEach((p, i) => {
    if (i === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  });
  ctx.closePath();
}

function drawPalm(ctx, x, y, s, lean) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.rotate(lean);
  ctx.strokeStyle = '#6b4a2f';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, -26);
  ctx.stroke();
  ctx.strokeStyle = '#2f7d3a';
  ctx.lineWidth = 4;
  for (let i = 0; i < 5; i++) {
    const a = -Math.PI / 2 + (i - 2) * 0.55;
    ctx.beginPath();
    ctx.moveTo(0, -26);
    ctx.quadraticCurveTo(Math.cos(a) * 16, -26 + Math.sin(a) * 16, Math.cos(a) * 24, -26 + Math.sin(a) * 24 + 8);
    ctx.stroke();
  }
  ctx.restore();
}

/** The world behind the cars: sea east, beach, grass, then the track. */
export function drawWorld(ctx, track, scenery, view) {
  const { x0, y0, x1, y1 } = view;
  // Sunset sky tint over everything off the ground.
  const sky = ctx.createLinearGradient(x0, y0, x1, y1);
  sky.addColorStop(0, '#f7b267');
  sky.addColorStop(0.5, '#e8875a');
  sky.addColorStop(1, '#c65d7b');
  ctx.fillStyle = sky;
  ctx.fillRect(x0, y0, x1 - x0, y1 - y0);

  // Ground: grass everywhere first.
  ctx.fillStyle = GRASS;
  ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
  ctx.fillStyle = GRASS_DARK;
  for (const d of scenery.dunes) {
    if (d.x < x0 - 60 || d.x > x1 + 60 || d.y < y0 - 60 || d.y > y1 + 60) continue;
    ctx.beginPath();
    ctx.ellipse(d.x, d.y, d.r, d.r * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Sea along the whole east edge, with a sandy beach band before it.
  const seaX = 2080;
  const beachGrad = ctx.createLinearGradient(seaX - 170, 0, seaX + 40, 0);
  beachGrad.addColorStop(0, SAND);
  beachGrad.addColorStop(1, SAND_DARK);
  ctx.fillStyle = beachGrad;
  ctx.fillRect(Math.max(seaX - 170, x0), y0, Math.min(x1, seaX + 40) - Math.max(seaX - 170, x0), y1 - y0);
  const seaGrad = ctx.createLinearGradient(seaX, 0, x1, 0);
  seaGrad.addColorStop(0, SEA);
  seaGrad.addColorStop(1, SEA_DEEP);
  ctx.fillStyle = seaGrad;
  ctx.fillRect(Math.max(seaX, x0), y0, x1 - Math.max(seaX, x0), y1 - y0);
  // Waves lapping the beach.
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 3;
  for (let y = Math.floor(y0 / 90) * 90; y < y1; y += 90) {
    ctx.beginPath();
    for (let px = seaX - 8; px < seaX + 60; px += 12) {
      const wy = y + Math.sin(px * 0.12 + y) * 5;
      if (px === seaX - 8) ctx.moveTo(px, wy);
      else ctx.lineTo(px, wy);
    }
    ctx.stroke();
  }

  // Track: pale shoulder, asphalt, edge lines, dashed centre line.
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  traceCentreline(ctx, track);
  ctx.strokeStyle = ASPHALT_EDGE;
  ctx.lineWidth = TRACK_HALF_WIDTH * 2 + 14;
  ctx.stroke();
  traceCentreline(ctx, track);
  ctx.strokeStyle = ASPHALT;
  ctx.lineWidth = TRACK_HALF_WIDTH * 2;
  ctx.stroke();
  traceCentreline(ctx, track);
  ctx.strokeStyle = 'rgba(242,237,226,0.85)';
  ctx.lineWidth = 3;
  ctx.setLineDash([26, 30]);
  ctx.stroke();
  ctx.setLineDash([]);

  // Start / finish: checkered band across the asphalt at distance 0.
  drawFinishLine(ctx, track);
  // Boost pads.
  for (const pad of BOOST_PADS) {
    const p = pointAtDistance(track, pad.at * track.totalLength);
    drawBoostPad(ctx, p.x, p.y, p.heading);
  }

  // Palm trees dotted around the infield and the beach (never on the road).
  for (const palm of scenery.palms) {
    if (palm.x < x0 - 40 || palm.x > x1 + 40 || palm.y < y0 - 40 || palm.y > y1 + 40) continue;
    drawPalm(ctx, palm.x, palm.y, palm.s, palm.lean);
  }
  // Sunset clouds drifting over the coast.
  for (const c of scenery.clouds) {
    if (c.x < x0 - 140 || c.x > x1 + 140 || c.y < y0 - 80 || c.y > y1 + 80) continue;
    ctx.fillStyle = `rgba(255,214,170,${c.a})`;
    ctx.beginPath();
    ctx.ellipse(c.x, c.y, c.r, c.r * 0.38, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawFinishLine(ctx, track) {
  const p = pointAtDistance(track, 0);
  const nx = -Math.sin(p.heading);
  const ny = Math.cos(p.heading);
  const fx = Math.cos(p.heading);
  const fy = Math.sin(p.heading);
  const cell = 16;
  const rows = 2;
  const cols = Math.floor((TRACK_HALF_WIDTH * 2) / cell);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const across = -TRACK_HALF_WIDTH + c * cell + cell / 2;
      const along = (r - rows / 2) * cell + cell / 2;
      ctx.fillStyle = (r + c) % 2 === 0 ? '#f5f2ea' : '#1c1c22';
      ctx.fillRect(
        p.x + nx * across + fx * along - cell / 2,
        p.y + ny * across + fy * along - cell / 2,
        cell,
        cell,
      );
    }
  }
}

function drawBoostPad(ctx, x, y, heading) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(heading);
  ctx.fillStyle = 'rgba(255,122,26,0.9)';
  ctx.fillRect(-34, -TRACK_HALF_WIDTH + 14, 68, TRACK_HALF_WIDTH * 2 - 28);
  ctx.fillStyle = '#ffe14d';
  for (let i = -1; i <= 1; i++) {
    ctx.beginPath();
    ctx.moveTo(-14 + i * 22, -26);
    ctx.lineTo(6 + i * 22, 0);
    ctx.lineTo(-14 + i * 22, 26);
    ctx.lineTo(-26 + i * 22, 0);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

/** One car, drawn top-down, its silhouette telling it apart at a glance. */
export function drawCar(ctx, car) {
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(2, 4, CAR_LENGTH / 2 + 2, CAR_WIDTH / 2 + 3, 0, 0, Math.PI * 2);
  ctx.fill();
  // Wheels.
  ctx.fillStyle = '#141414';
  const wheelX = [-15, 15];
  for (const wx of wheelX) {
    ctx.fillRect(wx - 6, -CAR_WIDTH / 2 - 3, 12, 6);
    ctx.fillRect(wx - 6, CAR_WIDTH / 2 - 3, 12, 6);
  }
  // Body by silhouette.
  ctx.fillStyle = car.color;
  ctx.strokeStyle = car.accent;
  ctx.lineWidth = 2;
  if (car.silhouette === 'f1') {
    // Long nose, wide rear wing.
    ctx.beginPath();
    ctx.moveTo(CAR_LENGTH / 2, 0);
    ctx.lineTo(8, -9);
    ctx.lineTo(-12, -11);
    ctx.lineTo(-CAR_LENGTH / 2, -11);
    ctx.lineTo(-CAR_LENGTH / 2, 11);
    ctx.lineTo(-12, 11);
    ctx.lineTo(8, 9);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = car.accent;
    ctx.fillRect(-CAR_LENGTH / 2 - 2, -15, 5, 30);
  } else if (car.silhouette === 'pickup') {
    // Boxy bed at the rear.
    ctx.beginPath();
    ctx.roundRect(-CAR_LENGTH / 2, -CAR_WIDTH / 2, CAR_LENGTH, CAR_WIDTH, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = car.accent;
    ctx.fillRect(-CAR_LENGTH / 2 + 3, -CAR_WIDTH / 2 + 3, 14, CAR_WIDTH - 6);
  } else {
    ctx.beginPath();
    ctx.roundRect(-CAR_LENGTH / 2, -CAR_WIDTH / 2, CAR_LENGTH, CAR_WIDTH, 9);
    ctx.fill();
    ctx.stroke();
  }
  // Cabin / windshield.
  ctx.fillStyle = 'rgba(20,30,45,0.85)';
  if (car.silhouette === 'hatch') {
    ctx.beginPath();
    ctx.roundRect(-6, -8, 16, 16, 5);
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.roundRect(-8, -8, 18, 16, 5);
    ctx.fill();
  }
  // Racing stripe down the middle.
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fillRect(-CAR_LENGTH / 2 + 2, -2.5, CAR_LENGTH - 4, 5);
  // Headlights.
  ctx.fillStyle = '#fff8c9';
  ctx.fillRect(CAR_LENGTH / 2 - 3, -CAR_WIDTH / 2 + 3, 3, 5);
  ctx.fillRect(CAR_LENGTH / 2 - 3, CAR_WIDTH / 2 - 8, 3, 5);
  // Boost flame.
  if (car.boosting) {
    ctx.fillStyle = '#ff9d00';
    ctx.beginPath();
    ctx.moveTo(-CAR_LENGTH / 2, -7);
    ctx.lineTo(-CAR_LENGTH / 2 - 16 - Math.random() * 10, 0);
    ctx.lineTo(-CAR_LENGTH / 2, 7);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  // Name tag above the car.
  ctx.save();
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillText(car.name, car.x + 1, car.y - CAR_WIDTH / 2 - 9);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(car.name, car.x, car.y - CAR_WIDTH / 2 - 10);
  ctx.restore();
}

/** Skid marks left by drifting cars, fading with age. */
export function drawSkids(ctx, cars) {
  ctx.save();
  ctx.strokeStyle = '#1a1a1a';
  ctx.lineCap = 'round';
  for (const car of cars) {
    for (const mark of car.skid) {
      ctx.globalAlpha = mark.life * 0.8;
      ctx.lineWidth = 6;
      const dx = Math.cos(mark.angle);
      const dy = Math.sin(mark.angle);
      ctx.beginPath();
      ctx.moveTo(mark.x - dy * 8 - dx * 10, mark.y + dx * 8 - dy * 10);
      ctx.lineTo(mark.x - dy * 8 + dx * 10, mark.y + dx * 8 + dy * 10);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/** Confetti burst for the finish. */
export function drawParticles(ctx, particles) {
  for (const p of particles) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.fillStyle = p.color;
    ctx.fillRect(-4, -2, 8, 4);
    ctx.restore();
  }
}

/** The minimap: the whole loop, dots for every car, player ringed in white. */
export function drawMinimap(canvas, track, cars, player) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of track.samples) {
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x);
    maxY = Math.max(maxY, p.y);
  }
  const scale = Math.min((w - 16) / (maxX - minX), (h - 16) / (maxY - minY));
  const ox = (w - (maxX - minX) * scale) / 2 - minX * scale;
  const oy = (h - (maxY - minY) * scale) / 2 - minY * scale;
  const px = (x) => x * scale + ox;
  const py = (y) => y * scale + oy;
  ctx.beginPath();
  track.samples.forEach((p, i) => {
    if (i === 0) ctx.moveTo(px(p.x), py(p.y));
    else ctx.lineTo(px(p.x), py(p.y));
  });
  ctx.closePath();
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 3;
  ctx.stroke();
  for (const car of cars) {
    ctx.beginPath();
    ctx.arc(px(car.x), py(car.y), car === player ? 5 : 3.5, 0, Math.PI * 2);
    ctx.fillStyle = car.color;
    ctx.fill();
    if (car === player) {
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }
}

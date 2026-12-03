// car.js — player car physics for Senja Circuit.
// A velocity-vector model: the car accelerates along its nose, grips the road
// sideways when calm, and slides (drifts) when steered hard at speed. Going
// off the asphalt drags hard; boost pads shove the car forward.

import { TRACK_HALF_WIDTH, boostPadAt, isOffTrack, nearestSampleIndex, pointAtDistance } from './track.js';

export const CAR_LENGTH = 46;
export const CAR_WIDTH = 24;
export const TOP_SPEED = 520; // world units per second (~ 240 km/h on the HUD scale)
export const BOOST_SPEED = 640;

export function kmh(speed) {
  return Math.round((speed / TOP_SPEED) * 240);
}

export class RaceCar {
  constructor(opts) {
    this.name = opts.name;
    this.color = opts.color;
    this.accent = opts.accent;
    this.silhouette = opts.silhouette; // 'gt' | 'hatch' | 'f1' | 'pickup'
    this.x = opts.x;
    this.y = opts.y;
    this.angle = opts.angle; // nose direction, radians
    this.vx = 0;
    this.vy = 0;
    this.speed = 0;
    this.steer = 0;
    this.drifting = false;
    this.offTrack = false;
    this.boosting = false;
    this.boostTimer = 0;
    this.progress = 0; // metres along the race, grows past lap ends
    this.lastDist = 0; // distance along the current lap, for lap math
    this.lap = 1;
    this.finished = false;
    this.finishTime = null;
    this.bestLap = null;
    this.lapStart = 0;
    this.skid = []; // recent rear-wheel skid segments, drawn fading
    this.lapTimes = [];
  }

  placeOnTrack(track, distAlong, lateral) {
    // Distance-based (not sample-index-based): the spline samples are not
    // evenly spaced, so an index fraction is not a distance fraction.
    const p = pointAtDistance(track, distAlong);
    const heading = p.heading;
    const nx = -Math.sin(heading);
    const ny = Math.cos(heading);
    this.x = p.x + nx * lateral;
    this.y = p.y + ny * lateral;
    this.angle = heading;
    this.vx = 0;
    this.vy = 0;
    this.speed = 0;
    this.lastDist = ((distAlong % track.totalLength) + track.totalLength) % track.totalLength;
    this.progress = distAlong;
    // Lap is left to the caller / the update loop: progress may span several
    // laps (the finish staging sits at 3 laps minus 40 m) while distAlong
    // wraps to one lap, so deriving lap here would be wrong.
  }

  /** One physics step. input: {up, down, left, right} booleans. */
  update(dt, input, track, raceTime) {
    const forwardX = Math.cos(this.angle);
    const forwardY = Math.sin(this.angle);
    const forwardSpeed = this.vx * forwardX + this.vy * forwardY;
    const lateralSpeed = this.vx * -forwardY + this.vy * forwardX;

    const near = nearestSampleIndex(track, this.x, this.y);
    this.offTrack = near.dist > TRACK_HALF_WIDTH + 6;

    // Throttle / brake / reverse.
    const top = this.boostTimer > 0 ? BOOST_SPEED : TOP_SPEED;
    if (input.up) {
      const accel = this.offTrack ? 260 : 430;
      this.vx += forwardX * accel * dt;
      this.vy += forwardY * accel * dt;
    }
    if (input.down) {
      if (forwardSpeed > 40) {
        this.vx -= forwardX * 620 * dt;
        this.vy -= forwardY * 620 * dt;
      } else {
        this.vx -= forwardX * 200 * dt;
        this.vy -= forwardY * 200 * dt;
      }
    }
    if (!input.up && !input.down) {
      // Engine braking + rolling drag.
      const drag = 0.55;
      this.vx -= this.vx * drag * dt;
      this.vy -= this.vy * drag * dt;
    }

    // Steering: sharper at low speed, lazier at full speed. Hard steering at
    // speed breaks the rear loose — that is the drift.
    const steerInput = (input.left ? -1 : 0) + (input.right ? 1 : 0);
    const speedFactor = Math.min(1, Math.abs(forwardSpeed) / 180);
    const steerRate = 2.6 * (1 - 0.45 * Math.min(1, Math.abs(forwardSpeed) / TOP_SPEED));
    this.steer += (steerInput - this.steer) * Math.min(1, dt * 10);
    const wantDrift = Math.abs(this.steer) > 0.85 && Math.abs(forwardSpeed) > 300;
    this.drifting = wantDrift;
    const turn = this.steer * steerRate * speedFactor * (forwardSpeed >= 0 ? 1 : -1);
    this.angle += turn * dt * (this.drifting ? 1.35 : 1);

    // Grip: kill lateral velocity fast on asphalt, slowly while drifting or off it.
    const grip = this.offTrack ? 2.2 : this.drifting ? 1.6 : 9.0;
    const newForward = this.vx * forwardX + this.vy * forwardY;
    const newLateral = this.vx * -forwardY + this.vy * forwardX;
    const keptLateral = newLateral * Math.exp(-grip * dt);
    this.vx = forwardX * newForward - forwardY * keptLateral;
    this.vy = forwardY * newForward + forwardX * keptLateral;

    // Cap speed, extra drag off-track and on grass.
    const sp = Math.hypot(this.vx, this.vy);
    if (sp > top) {
      this.vx = (this.vx / sp) * top;
      this.vy = (this.vy / sp) * top;
    }
    if (this.offTrack) {
      this.vx *= Math.exp(-0.9 * dt);
      this.vy *= Math.exp(-0.9 * dt);
    }

    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.speed = Math.hypot(this.vx, this.vy);

    // Boost pads.
    if (this.boostTimer > 0) this.boostTimer -= dt;
    const pad = boostPadAt(track, this.x, this.y);
    this.boosting = pad !== null;
    if (pad && this.boostTimer <= 0) {
      this.boostTimer = 1.1;
      this.vx += forwardX * 180;
      this.vy += forwardY * 180;
    }

    // Skid marks while drifting or braking hard.
    if (this.drifting || (input.down && forwardSpeed > 260)) {
      const bx = this.x - forwardX * 16;
      const by = this.y - forwardY * 16;
      this.skid.push({ x: bx, y: by, angle: this.angle, life: 1 });
    }
    for (const mark of this.skid) mark.life -= dt * 0.25;
    this.skid = this.skid.filter((m) => m.life > 0).slice(-220);

    // Lap progress: advance along the centreline, wrap-aware.
    const dist = track.cum[near.index];
    let delta = dist - this.lastDist;
    const total = track.totalLength;
    if (delta < -total / 2) delta += total;
    if (delta > total / 2) delta -= total;
    // Ignore jumps while off-track far from the line (cutting across the infield).
    if (near.dist < TRACK_HALF_WIDTH + 260) this.progress += delta;
    this.lastDist = dist;
    const lap = Math.floor(this.progress / total) + 1;
    if (lap !== this.lap) {
      // Only count a lap once the car has really raced it: the grid sits
      // behind the line, so the 0 -> 1 crossing just (re)starts the clock.
      if (this.lap >= 1 && lap > this.lap) {
        const lapTime = raceTime - this.lapStart;
        this.lapTimes.push(lapTime);
        if (this.bestLap === null || lapTime < this.bestLap) this.bestLap = lapTime;
      }
      this.lapStart = raceTime;
      this.lap = lap;
    }
    if (this.lap > 3 && !this.finished) {
      this.finished = true;
      this.finishTime = raceTime;
    }
  }
}

/** Push two overlapping cars apart and trade a little speed. */
export function resolveCarCollision(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.hypot(dx, dy);
  const min = CAR_LENGTH * 0.82;
  if (d === 0 || d >= min) return;
  const nx = dx / d;
  const ny = dy / d;
  const push = (min - d) / 2;
  a.x -= nx * push;
  a.y -= ny * push;
  b.x += nx * push;
  b.y += ny * push;
  const av = a.vx * nx + a.vy * ny;
  const bv = b.vx * nx + b.vy * ny;
  const exchange = (av - bv) * 0.4;
  a.vx -= nx * exchange;
  a.vy -= ny * exchange;
  b.vx += nx * exchange;
  b.vy += ny * exchange;
}

// rivals.js — the three AI rivals of Senja Circuit.
// Each rival steers toward a look-ahead point on the racing line, brakes for
// tight corners, and runs at its own pace: the yellow hatch is quickest off
// the line, the teal sedan is steady, the purple pickup is fast on straights
// but slow in the hairpin. A gentle rubber-band keeps the field close so a
// race stays a race for all three laps.

import { RaceCar } from './car.js';
import { pointAtDistance } from './track.js';

const RIVAL_DEFS = [
  {
    name: 'SARI',
    color: '#f5c518',
    accent: '#1c1c1c',
    silhouette: 'hatch',
    skill: 1.0,
    aggression: 0.9,
    lateral: -26,
  },
  {
    name: 'BAYU',
    color: '#19b8a6',
    accent: '#083b36',
    silhouette: 'gt',
    skill: 0.98,
    aggression: 0.7,
    lateral: 24,
  },
  {
    name: 'DEWI',
    color: '#9b59d0',
    accent: '#2c1445',
    silhouette: 'pickup',
    skill: 0.955,
    aggression: 0.55,
    lateral: 0,
  },
];

export function makeRivals(track) {
  return RIVAL_DEFS.map((def, i) => {
    const car = new RaceCar({
      name: def.name,
      color: def.color,
      accent: def.accent,
      silhouette: def.silhouette,
      x: 0,
      y: 0,
      angle: 0,
    });
    car.skill = def.skill;
    car.aggression = def.aggression;
    car.rivalLateral = def.lateral;
    car.gridSlot = i + 1;
    car.placeOnTrack(track, -46 - i * 52, def.lateral);
    car.progress = -46 - i * 52;
    return car;
  });
}

/** One AI step: chase the racing line, brake for corners, mind the player. */
export function updateRival(car, dt, track, player, raceTime) {
  const total = track.totalLength;
  const myDist = ((car.progress % total) + total) % total;
  // Look further ahead the faster we go.
  const speed = Math.hypot(car.vx, car.vy);
  const lookAhead = 130 + speed * 0.55;
  const target = pointAtDistance(track, myDist + lookAhead);
  // Racing line: hug the inside of the next corner by offsetting toward the
  // centre of curvature — approximated by the lateral offset of the point
  // further ahead versus the near one.
  const far = pointAtDistance(track, myDist + lookAhead * 2.2);
  const turnSign = Math.sign(
    (far.x - target.x) * Math.sin(target.heading) - (far.y - target.y) * Math.cos(target.heading),
  );
  const cornering = Math.abs(far.heading - target.heading);
  const lateral = car.rivalLateral - turnSign * Math.min(30, cornering * 260);

  const tx = target.x - Math.sin(target.heading) * lateral;
  const ty = target.y + Math.cos(target.heading) * lateral;
  const dx = tx - car.x;
  const dy = ty - car.y;
  const wantAngle = Math.atan2(dy, dx);
  let diff = wantAngle - car.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;

  // Corner speed: slow down when the road ahead bends hard.
  const bend = Math.abs(((far.heading - target.heading + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
  let targetSpeed = 500 * car.skill;
  if (bend > 0.25) targetSpeed = 500 * car.skill * (1 - Math.min(0.45, bend * 0.9));

  // Rubber-band: a rival far behind the player finds a little extra pace,
  // one far ahead eases off, so the field never spreads out.
  const gap = player.progress - car.progress;
  if (gap > 500) targetSpeed *= 1.1;
  else if (gap < -500) targetSpeed *= 0.94;
  // Small per-rival wobble so no two laps look identical.
  targetSpeed *= 1 + 0.02 * Math.sin(raceTime * 0.7 + car.gridSlot * 2.1);

  const input = { up: false, down: false, left: false, right: false };
  if (speed < targetSpeed) input.up = true;
  if (speed > targetSpeed + 60) input.down = true;
  if (diff > 0.06) input.right = true;
  else if (diff < -0.06) input.left = true;
  car.update(dt, input, track, raceTime);
}

/** Race positions (1st..4th) from lap progress, player included. */
export function racePositions(player, rivals) {
  const all = [player, ...rivals];
  const sorted = [...all].sort((a, b) => b.progress - a.progress);
  const pos = new Map(sorted.map((car, i) => [car, i + 1]));
  return { sorted, positionOf: (car) => pos.get(car) };
}

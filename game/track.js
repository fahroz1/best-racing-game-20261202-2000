// track.js — Senja Circuit: a closed coastal loop for a top-down racer.
// The centreline is a Catmull-Rom spline through hand-placed control points:
// a long beach straight on the east (sea side), a tight hairpin at the north,
// S-curves down the west, and a flat start/finish straight in the south.
// Everything lap, position and off-track logic needs lives here.

export const TRACK_HALF_WIDTH = 64;
export const TRACK_LENGTH_METERS = 4200;

// Control points of the loop, world units (y grows downwards). Clockwise.
export const CONTROL_POINTS = [
  { x: 700, y: 1380 },
  { x: 1150, y: 1380 },
  { x: 1650, y: 1360 },
  { x: 2050, y: 1280 },
  { x: 2240, y: 1000 },
  { x: 2260, y: 700 },
  { x: 2140, y: 450 },
  { x: 1920, y: 300 },
  { x: 1620, y: 235 },
  { x: 1300, y: 270 },
  { x: 1000, y: 330 },
  { x: 720, y: 480 },
  { x: 560, y: 700 },
  { x: 470, y: 920 },
  { x: 620, y: 1080 },
  { x: 470, y: 1240 },
  { x: 540, y: 1380 },
];

/** Two boost pads, as fractions of the lap (0..1) along the centreline. */
export const BOOST_PADS = [
  { at: 0.18, label: 'PANTAI BOOST' },
  { at: 0.62, label: 'SENJA BOOST' },
];

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return {
    x:
      0.5 *
      (2 * p1.x +
        (-p0.x + p2.x) * t +
        (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 +
        (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
    y:
      0.5 *
      (2 * p1.y +
        (-p0.y + p2.y) * t +
        (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 +
        (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
  };
}

/** Sample the spline into a dense centreline with cumulative distances. */
export function buildTrack() {
  const pts = CONTROL_POINTS;
  const samples = [];
  const stepsPerSegment = 36;
  for (let i = 0; i < pts.length; i++) {
    const p0 = pts[(i - 1 + pts.length) % pts.length];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % pts.length];
    const p3 = pts[(i + 2) % pts.length];
    for (let s = 0; s < stepsPerSegment; s++) {
      samples.push(catmullRom(p0, p1, p2, p3, s / stepsPerSegment));
    }
  }
  const cum = [0];
  for (let i = 1; i <= samples.length; i++) {
    const a = samples[i - 1];
    const b = samples[i % samples.length];
    cum.push(cum[i - 1] + Math.hypot(b.x - a.x, b.y - a.y));
  }
  const totalLength = cum[samples.length];
  // Heading of the centreline at each sample, for placing cars on the grid.
  const headings = samples.map((_, i) => {
    const a = samples[(i - 1 + samples.length) % samples.length];
    const b = samples[(i + 1) % samples.length];
    return Math.atan2(b.y - a.y, b.x - a.x);
  });
  return { samples, cum, totalLength, headings };
}

/** Index of the centreline sample nearest to (x, y). Full scan: 612 samples, cheap. */
export function nearestSampleIndex(track, x, y) {
  let best = 0;
  let bestD = Infinity;
  for (let i = 0; i < track.samples.length; i++) {
    const p = track.samples[i];
    const d = (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return { index: best, dist: Math.sqrt(bestD) };
}

/** Distance along the lap (0..totalLength) of a centreline sample index. */
export function distanceAtIndex(track, index) {
  return track.cum[index];
}

/** Centreline point + heading at a distance along the lap (wraps). */
export function pointAtDistance(track, dist) {
  const total = track.totalLength;
  let d = ((dist % total) + total) % total;
  let lo = 0;
  let hi = track.cum.length - 1;
  while (lo < hi - 1) {
    const mid = (lo + hi) >> 1;
    if (track.cum[mid] <= d) lo = mid;
    else hi = mid;
  }
  const i = lo % track.samples.length;
  const a = track.samples[i];
  const b = track.samples[(i + 1) % track.samples.length];
  const segLen = track.cum[i + 1] - track.cum[i] || 1;
  const t = (d - track.cum[i]) / segLen;
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    heading: track.headings[i],
  };
}

/** True when (x, y) is off the asphalt (outside the track edges). */
export function isOffTrack(track, x, y) {
  return nearestSampleIndex(track, x, y).dist > TRACK_HALF_WIDTH + 6;
}

/** True when (x, y) is on a boost pad; returns the pad or null. */
export function boostPadAt(track, x, y) {
  for (const pad of BOOST_PADS) {
    const p = pointAtDistance(track, pad.at * track.totalLength);
    if (Math.hypot(p.x - x, p.y - y) < 58) return pad;
  }
  return null;
}

/** World bounds of the whole circuit, for the menu backdrop and minimap. */
export function trackBounds(track) {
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
  return { minX, minY, maxX, maxY };
}

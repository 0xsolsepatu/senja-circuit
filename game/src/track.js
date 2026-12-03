// Senja Circuit track geometry.
// The circuit is a closed Catmull-Rom spline through hand-placed control
// points. It is sampled once into a dense polyline; every later question
// (where is the car, how far along the lap, how curvy is the road ahead) is
// answered from those samples, so the race logic never re-solves the spline.

// Control points of the circuit, clockwise, in world units (world is
// 2600 x 1700). The lap opens on the long top straight, dives through a
// hairpin at the east end, an S through the south, and a fast kink home.
export const CONTROL_POINTS = [
  [420, 300],
  [760, 250],
  [1180, 235],
  [1620, 280],
  [2040, 250],
  [2310, 420],
  [2330, 720],
  [2100, 900],
  [2240, 1180],
  [1980, 1440],
  [1560, 1380],
  [1240, 1520],
  [840, 1440],
  [470, 1500],
  [300, 1220],
  [430, 940],
  [270, 640],
];

export const TRACK_HALF_WIDTH = 72;
export const SAMPLE_COUNT = 720;

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  const x =
    0.5 *
    (2 * p1[0] +
      (-p0[0] + p2[0]) * t +
      (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
      (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
  const y =
    0.5 *
    (2 * p1[1] +
      (-p0[1] + p2[1]) * t +
      (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
      (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
  return [x, y];
}

// Sample the closed spline into evenly indexed points with tangents,
// normals, cumulative distance and curvature. Returns the track object the
// rest of the game uses.
export function buildTrack() {
  const pts = CONTROL_POINTS;
  const n = pts.length;
  const raw = [];
  const perSegment = Math.floor(SAMPLE_COUNT / n);
  for (let i = 0; i < n; i += 1) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let s = 0; s < perSegment; s += 1) {
      raw.push(catmullRom(p0, p1, p2, p3, s / perSegment));
    }
  }
  const count = raw.length;
  const samples = [];
  let total = 0;
  for (let i = 0; i < count; i += 1) {
    const p = raw[i];
    const q = raw[(i + 1) % count];
    const dx = q[0] - p[0];
    const dy = q[1] - p[1];
    const seg = Math.hypot(dx, dy);
    samples.push({
      x: p[0],
      y: p[1],
      tx: dx / seg,
      ty: dy / seg,
      nx: -dy / seg,
      ny: dx / seg,
      dist: total,
      seg,
      curve: 0,
    });
    total += seg;
  }
  // Curvature from the turn of the tangent over a small window; used for
  // kerbs, AI braking and the racing-line offset.
  for (let i = 0; i < count; i += 1) {
    const a = samples[(i - 6 + count) % count];
    const b = samples[(i + 6) % count];
    const angA = Math.atan2(a.ty, a.tx);
    const angB = Math.atan2(b.ty, b.tx);
    let d = angB - angA;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    samples[i].curve = d;
  }
  // The start/finish line sits on the top straight, at the sample nearest
  // to the second control point, heading east.
  let startIndex = 0;
  let best = Infinity;
  for (let i = 0; i < count; i += 1) {
    const d = Math.hypot(samples[i].x - 760, samples[i].y - 250);
    if (d < best) {
      best = d;
      startIndex = i;
    }
  }
  return { samples, count, length: total, startIndex, halfWidth: TRACK_HALF_WIDTH };
}

// Nearest sample index to a world point. Brute force over the samples is
// cheap at this count and exact, which matters for lap counting.
export function nearestSample(track, x, y) {
  let bestI = 0;
  let bestD = Infinity;
  const s = track.samples;
  for (let i = 0; i < track.count; i += 1) {
    const dx = s[i].x - x;
    const dy = s[i].y - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      bestI = i;
    }
  }
  return bestI;
}

// Signed lateral offset of a point from the centreline (positive = left of
// the direction of travel) and its along-track distance.
export function trackPosition(track, x, y) {
  const i = nearestSample(track, x, y);
  const s = track.samples[i];
  const lateral = (x - s.x) * s.nx + (y - s.y) * s.ny;
  return { index: i, lateral, dist: s.dist };
}

// Point on the centreline a given distance ahead of a sample index.
export function pointAhead(track, index, distance) {
  let d = distance;
  let i = index;
  while (d > track.samples[i].seg) {
    d -= track.samples[i].seg;
    i = (i + 1) % track.count;
  }
  const s = track.samples[i];
  return { x: s.x + s.tx * d, y: s.y + s.ty * d, angle: Math.atan2(s.ty, s.tx), curve: s.curve };
}

// Grid slot world position: two rows of two, just behind the start line.
export function gridSlot(track, slot) {
  const row = Math.floor(slot / 2);
  const col = slot % 2;
  const behind = 46 + row * 52;
  const side = col === 0 ? -34 : 34;
  // Walk back along the centreline by `behind` world units.
  let idx = track.startIndex;
  let d = behind;
  while (d > 0) {
    idx = (idx - 1 + track.count) % track.count;
    d -= track.samples[idx].seg;
  }
  const c = track.samples[idx];
  return {
    x: c.x + c.nx * side,
    y: c.y + c.ny * side,
    angle: Math.atan2(c.ty, c.tx),
  };
}

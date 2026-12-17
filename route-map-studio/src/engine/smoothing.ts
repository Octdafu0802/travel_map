import type { LngLat, Point2D, RouteEdge } from '../types';

function distSq(a: Point2D, b: Point2D): number {
  const dx = a[0] - b[0];
  const dy = a[1] - b[1];
  return dx * dx + dy * dy;
}

function dist(a: Point2D, b: Point2D): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

function pointToSegmentDistSq(p: Point2D, v: Point2D, w: Point2D): number {
  const l2 = distSq(v, w);
  if (l2 === 0) return distSq(p, v);
  let t = ((p[0] - v[0]) * (w[0] - v[0]) + (p[1] - v[1]) * (w[1] - v[1])) / l2;
  t = Math.max(0, Math.min(1, t));
  const proj: Point2D = [v[0] + t * (w[0] - v[0]), v[1] + t * (w[1] - v[1])];
  return distSq(p, proj);
}

/**
 * Douglas-Peucker polyline simplification in 2D pixel space.
 */
export function simplifyDP(points: Point2D[], epsilon: number): Point2D[] {
  if (points.length <= 2 || epsilon <= 0) return points.slice();
  const epsSq = epsilon * epsilon;

  const keep = new Uint8Array(points.length);
  keep[0] = 1;
  keep[points.length - 1] = 1;

  const stack: Array<[number, number]> = [[0, points.length - 1]];
  while (stack.length > 0) {
    const [start, end] = stack.pop()!;
    let maxD = 0;
    let maxIdx = -1;
    for (let i = start + 1; i < end; i++) {
      const d = pointToSegmentDistSq(points[i], points[start], points[end]);
      if (d > maxD) {
        maxD = d;
        maxIdx = i;
      }
    }
    if (maxD > epsSq && maxIdx !== -1) {
      keep[maxIdx] = 1;
      stack.push([start, maxIdx], [maxIdx, end]);
    }
  }

  const out: Point2D[] = [];
  for (let i = 0; i < points.length; i++) {
    if (keep[i]) out.push(points[i]);
  }
  return out;
}

/**
 * Remove overly tight micro-segments so Catmull-Rom tangents stay graceful.
 */
function mergeClosePoints(points: Point2D[], minSpacing: number): Point2D[] {
  if (points.length <= 2 || minSpacing <= 0) return points;
  const out: Point2D[] = [points[0]];
  for (let i = 1; i < points.length - 1; i++) {
    if (dist(out[out.length - 1], points[i]) >= minSpacing) {
      out.push(points[i]);
    }
  }
  const last = points[points.length - 1];
  if (out.length > 1 && dist(out[out.length - 1], last) < minSpacing * 0.5) {
    out[out.length - 1] = last;
  } else {
    out.push(last);
  }
  return out;
}

/**
 * Gentle Laplacian relaxation on interior control points (endpoints pinned)
 * to melt sharp highway interchanges / hairpins into organic Illustrator strokes.
 */
function relaxInterior(points: Point2D[], iterations: number, factor: number): Point2D[] {
  if (points.length <= 2 || iterations <= 0 || factor <= 0) return points;
  let curr = points.map((p) => [p[0], p[1]] as Point2D);
  for (let iter = 0; iter < iterations; iter++) {
    const next: Point2D[] = [curr[0]];
    for (let i = 1; i < curr.length - 1; i++) {
      const prev = curr[i - 1];
      const p = curr[i];
      const nxt = curr[i + 1];
      const avgX = (prev[0] + nxt[0]) * 0.5;
      const avgY = (prev[1] + nxt[1]) * 0.5;
      next.push([p[0] + (avgX - p[0]) * factor, p[1] + (avgY - p[1]) * factor]);
    }
    next.push(curr[curr.length - 1]);
    curr = next;
  }
  return curr;
}

/**
 * Convert an ordered list of 2D points into a smooth SVG cubic Bezier path
 * using Centripetal Catmull-Rom (alpha = 0.5), guaranteed loop/cusp-free
 * and directly editable in Figma / Illustrator.
 */
export function pointsToCatmullRomSvgPath(points: Point2D[], tension = 0.5): string {
  const n = points.length;
  if (n === 0) return '';
  if (n === 1) return `M ${points[0][0].toFixed(2)} ${points[0][1].toFixed(2)}`;
  if (n === 2) {
    return `M ${points[0][0].toFixed(2)} ${points[0][1].toFixed(2)} L ${points[1][0].toFixed(2)} ${points[1][1].toFixed(2)}`;
  }

  // Pad virtual start & end points by mirroring
  const pts: Point2D[] = [
    [2 * points[0][0] - points[1][0], 2 * points[0][1] - points[1][1]],
    ...points,
    [2 * points[n - 1][0] - points[n - 2][0], 2 * points[n - 1][1] - points[n - 2][1]],
  ];

  const alpha = 0.5; // Centripetal
  const fmt = (v: number) => v.toFixed(2);
  let d = `M ${fmt(points[0][0])} ${fmt(points[0][1])}`;

  for (let i = 1; i < pts.length - 2; i++) {
    const p0 = pts[i - 1];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2];

    const d1 = Math.max(1e-3, Math.pow(dist(p0, p1), alpha));
    const d2 = Math.max(1e-3, Math.pow(dist(p1, p2), alpha));
    const d3 = Math.max(1e-3, Math.pow(dist(p2, p3), alpha));

    // Centripetal Catmull-Rom tangents scaled by tension (0..1, 1 = standard CR)
    const m1x =
      tension *
      ((p2[0] - p1[0]) / d2 - (p2[0] - p0[0]) / (d1 + d2) + (p1[0] - p0[0]) / d1) *
      d2;
    const m1y =
      tension *
      ((p2[1] - p1[1]) / d2 - (p2[1] - p0[1]) / (d1 + d2) + (p1[1] - p0[1]) / d1) *
      d2;

    const m2x =
      tension *
      ((p3[0] - p2[0]) / d3 - (p3[0] - p1[0]) / (d2 + d3) + (p2[0] - p1[0]) / d2) *
      d2;
    const m2y =
      tension *
      ((p3[1] - p2[1]) / d3 - (p3[1] - p1[1]) / (d2 + d3) + (p2[1] - p1[1]) / d2) *
      d2;

    const c1x = p1[0] + m1x / 3;
    const c1y = p1[1] + m1y / 3;
    const c2x = p2[0] - m2x / 3;
    const c2y = p2[1] - m2y / 3;

    d += ` C ${fmt(c1x)} ${fmt(c1y)}, ${fmt(c2x)} ${fmt(c2y)}, ${fmt(p2[0])} ${fmt(p2[1])}`;
  }

  return d;
}

/**
 * Build a graceful 2-point curved arc when in free-curve mode with no viaPoints.
 */
function buildFreeArcPath(from: Point2D, to: Point2D, arch = 0.16): string {
  const fmt = (v: number) => v.toFixed(2);
  if (Math.abs(arch) < 0.005) {
    return `M ${fmt(from[0])} ${fmt(from[1])} L ${fmt(to[0])} ${fmt(to[1])}`;
  }
  const mx = (from[0] + to[0]) * 0.5;
  const my = (from[1] + to[1]) * 0.5;
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  // Perpendicular vector
  const nx = -dy;
  const ny = dx;
  const cx = mx + nx * arch;
  const cy = my + ny * arch;
  // Convert quadratic to cubic Bezier for maximum Figma/Illustrator compatibility
  const c1x = from[0] + (2 / 3) * (cx - from[0]);
  const c1y = from[1] + (2 / 3) * (cy - from[1]);
  const c2x = to[0] + (2 / 3) * (cx - to[0]);
  const c2y = to[1] + (2 / 3) * (cy - to[1]);
  return `M ${fmt(from[0])} ${fmt(from[1])} C ${fmt(c1x)} ${fmt(c1y)}, ${fmt(c2x)} ${fmt(c2y)}, ${fmt(to[0])} ${fmt(to[1])}`;
}

export interface BuiltRoutePath {
  svgPath: string;
  controlPoints: Point2D[];
  midpoint: Point2D;
}

/**
 * Main organic curve builder: transforms a RouteEdge into a clean, Illustrator-style
 * SVG cubic Bezier path in current viewport pixel coordinates.
 */
export function buildOrganicRoutePath(
  edge: RouteEdge,
  fromLngLat: LngLat,
  toLngLat: LngLat,
  globalSmoothness: number,
  project: (coord: LngLat) => Point2D
): BuiltRoutePath {
  const pFrom = project(fromLngLat);
  const pTo = project(toLngLat);

  // Free Bezier Curve mode
  if (edge.mode === 'free-curve' || edge.rawCoords.length < 2) {
    if (edge.viaPoints.length === 0) {
      const arch = edge.curveArch ?? (edge.mode === 'free-curve' ? 0.16 : 0.08);
      const svgPath = buildFreeArcPath(pFrom, pTo, arch);
      const dx = pTo[0] - pFrom[0];
      const dy = pTo[1] - pFrom[1];
      const midpoint: Point2D = [
        (pFrom[0] + pTo[0]) * 0.5 - dy * arch * 0.5,
        (pFrom[1] + pTo[1]) * 0.5 + dx * arch * 0.5,
      ];
      return { svgPath, controlPoints: [pFrom, pTo], midpoint };
    }
    const pts: Point2D[] = [pFrom, ...edge.viaPoints.map(project), pTo];
    const svgPath = pointsToCatmullRomSvgPath(pts, 0.85);
    const midpoint = pts[Math.floor(pts.length / 2)];
    return { svgPath, controlPoints: pts, midpoint };
  }

  // Real road routing + organic Illustrator smoothing
  const s = Math.max(0, Math.min(1, edge.smoothness ?? globalSmoothness));
  const projected = edge.rawCoords.map(project);
  // Pin endpoints accurately to node marker centers
  projected[0] = pFrom;
  projected[projected.length - 1] = pTo;

  const chord = Math.max(1, dist(pFrom, pTo));

  if (s <= 0.02) {
    // Nearly raw road geometry
    const simple = simplifyDP(projected, 0.7);
    const d = simple
      .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p[0].toFixed(2)} ${p[1].toFixed(2)}`)
      .join(' ');
    const midpoint = simple[Math.floor(simple.length / 2)];
    return { svgPath: d, controlPoints: simple, midpoint };
  }

  // Nonlinear tolerance tuned specifically for map-scale organic pen curves:
  // s = 0.65..0.75 removes highway ramp jitter while preserving coastlines & mountain valleys
  const maxEps = Math.min(28, Math.max(8, chord * 0.13));
  const epsilon = 0.9 + Math.pow(s, 2.05) * maxEps;

  // Preserve pinned viaPoints by splitting simplification at closest raw index
  let simplified: Point2D[];
  if (edge.viaPoints.length > 0) {
    const splitIndices: number[] = [0];
    const projectedVias = edge.viaPoints.map(project);
    let searchStart = 1;
    for (const vp of projectedVias) {
      let bestIdx = searchStart;
      let bestDist = Infinity;
      for (let i = searchStart; i < projected.length - 1; i++) {
        const d = distSq(projected[i], vp);
        if (d < bestDist) {
          bestDist = d;
          bestIdx = i;
        }
      }
      splitIndices.push(bestIdx);
      searchStart = Math.min(projected.length - 2, bestIdx + 1);
    }
    splitIndices.push(projected.length - 1);

    simplified = [];
    for (let k = 0; k < splitIndices.length - 1; k++) {
      const seg = projected.slice(splitIndices[k], splitIndices[k + 1] + 1);
      const simpSeg = simplifyDP(seg, epsilon);
      if (k > 0) simpSeg.shift();
      simplified.push(...simpSeg);
    }
  } else {
    simplified = simplifyDP(projected, epsilon);
  }

  const minSpacing = Math.min(18, epsilon * 0.95);
  const spaced = mergeClosePoints(simplified, minSpacing);

  // Subtle interior relaxation for organic flow
  const relaxIters = s > 0.3 ? (s > 0.7 ? 2 : 1) : 0;
  const relaxFactor = s * 0.24;
  const organicPts = relaxInterior(spaced, relaxIters, relaxFactor);

  const tension = 0.55 + s * 0.4;
  const svgPath = pointsToCatmullRomSvgPath(organicPts, tension);
  const midpoint = organicPts[Math.floor(organicPts.length / 2)];
  return { svgPath, controlPoints: organicPts, midpoint };
}

/**
 * Find the closest point along a polyline to a clicked pixel point,
 * returning the insertion index for adding a new viaPoint.
 */
export function findInsertIndexForViaPoint(
  clickPx: Point2D,
  fromPx: Point2D,
  viaPxs: Point2D[],
  toPx: Point2D
): number {
  const chain: Point2D[] = [fromPx, ...viaPxs, toPx];
  let bestIdx = 0;
  let bestDist = Infinity;
  for (let i = 0; i < chain.length - 1; i++) {
    const d = pointToSegmentDistSq(clickPx, chain[i], chain[i + 1]);
    if (d < bestDist) {
      bestDist = d;
      bestIdx = i;
    }
  }
  return bestIdx;
}

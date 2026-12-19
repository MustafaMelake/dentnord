import * as THREE from "three";

// Geometry of the home hero's dental implant, computed here: no model file to load or license.
// Units: the assembled implant is about 3.4 tall; the fixture runs from its apex at y = -2.2 to the
// platform at y = -0.2. Edges are bevelled and normals are exact, so metal reflects like metal.

const { clamp, smoothstep, lerp } = THREE.MathUtils;
const TAU = Math.PI * 2;

// ── Fixture ──────────────────────────────────────────────────────────────────

const APEX = -2.2;
const BODY_TOP = -0.46;
const PITCH = 0.15;

/** Thread cross-section over one pitch (0 = root, 1 = crest): flat root, steep flanks, narrow crest. */
function threadProfile(phase: number) {
  const p = phase - Math.floor(phase);
  return smoothstep(p, 0.3, 0.56) * (1 - smoothstep(p, 0.66, 0.96));
}

/** Radius of the threaded body at angle `a` and height `y`. */
function bodyRadius(a: number, y: number) {
  const t = clamp((y - APEX) / (BODY_TOP - APEX), 0, 1); // 0 at the apex, 1 under the collar
  const tip = Math.sqrt(clamp((y - APEX) / 0.16, 0, 1)); // rounds the apex
  const core = lerp(0.23, 0.355, Math.pow(t, 0.7));
  const phase = (y - APEX) / PITCH - a / TAU;

  // Deep cutting threads, then fine micro-threads (same lead, three starts) below the collar.
  const micro = smoothstep(t, 0.8, 0.84);
  const depth = lerp(0.085, 0.06, t) * smoothstep(t, 0.02, 0.12) * (1 - micro);
  const top = smoothstep(t, 0.97, 1);
  let r =
    core +
    depth * threadProfile(phase) +
    micro * (0.03 + 0.016 * threadProfile(phase * 3)) * (1 - top) +
    top * 0.035;

  // Three self-tapping flutes, cut flat into the apical third and twisting with the thread.
  const cut = lerp(0.17, 0.46, smoothstep(t, 0.04, 0.42));
  for (let k = 0; k < 3; k++) {
    const c = Math.cos(a - (k * TAU) / 3 - t * 1.6);
    if (c > 0.2) r = Math.min(r, cut / c);
  }
  return Math.max(r * tip, 1e-4);
}

/**
 * The threaded body as one watertight surface. Grid rows climb with the (right-handed) helix, so
 * every thread crest is a clean continuous edge rather than a stair-step.
 */
export function fixtureBodyGeometry(segments = 128, rowsPerTurn = 22) {
  const rows = Math.ceil(((BODY_TOP - APEX) / PITCH + 1) * rowsPerTurn);
  const cols = segments + 1;
  const count = (rows + 1) * cols;
  const position = new Float32Array(count * 3);
  const normal = new Float32Array(count * 3);
  const uv = new Float32Array(count * 2);
  const index: number[] = [];
  const n = new THREE.Vector3();
  const e = 0.002;

  for (let i = 0; i <= rows; i++) {
    const s = APEX - PITCH + (i / rowsPerTurn) * PITCH;
    for (let j = 0; j < cols; j++) {
      const a = (j / segments) * TAU;
      const y = clamp(s + (PITCH * a) / TAU, APEX, BODY_TOP);
      const r = bodyRadius(a, y);
      const cos = Math.cos(a);
      const sin = Math.sin(a);
      const v = i * cols + j;
      position.set([r * cos, y, -r * sin], v * 3);
      uv.set([(a / TAU) * 5, y * 2], v * 2);

      // Normal of a surface of radius r(a, y): radial - dr/dy · up - (dr/da / r) · tangent.
      const ry = (bodyRadius(a, y + e) - bodyRadius(a, y - e)) / (2 * e);
      const ra = (bodyRadius(a + e, y) - bodyRadius(a - e, y)) / (2 * e) / Math.max(r, 0.02);
      n.set(cos + ra * sin, -ry, -sin + ra * cos).normalize();
      normal.set([n.x, n.y, n.z], v * 3);

      if (i < rows && j < segments) {
        index.push(v, v + 1, v + cols, v + 1, v + cols + 1, v + cols);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(position, 3));
  geo.setAttribute("normal", new THREE.BufferAttribute(normal, 3));
  geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  geo.setIndex(index);
  return geo;
}

// ── Turned parts ─────────────────────────────────────────────────────────────

/** Lathe through [radius, y, bevel?] points. Corners get a small round bevel that catches light. */
export function turned(points: [number, number, number?][], segments = 128) {
  const out: THREE.Vector2[] = [];
  points.forEach(([r, y, bevel = 0.012], i) => {
    const p = new THREE.Vector2(r, y);
    const prev = points[i - 1];
    const next = points[i + 1];
    if (!prev || !next || bevel === 0) {
      out.push(p);
      return;
    }
    const a = new THREE.Vector2(prev[0], prev[1]).sub(p);
    const b = new THREE.Vector2(next[0], next[1]).sub(p);
    const start = p.clone().addScaledVector(a.normalize(), Math.min(bevel, a.length() * 0.4));
    const end = p.clone().addScaledVector(b.normalize(), Math.min(bevel, b.length() * 0.4));
    out.push(...new THREE.QuadraticBezierCurve(start, p, end).getPoints(5));
  });
  return new THREE.LatheGeometry(out, segments);
}

/** Machined collar and platform, with the internal connection bored into it. */
export function fixtureCollarGeometry() {
  return turned([
    [0.36, -0.475],
    [0.385, -0.455],
    [0.42, -0.4],
    [0.42, -0.2, 0.02],
    [0.26, -0.2, 0.01],
    [0.205, -0.29, 0.01],
    [0.2, -0.62],
    [0, -0.62],
  ]);
}

/** Abutment, base at y = 0: concave emergence, shoulder, tapered post with retention grooves. */
export function abutmentGeometry() {
  const emergence = new THREE.CubicBezierCurve(
    new THREE.Vector2(0.385, 0),
    new THREE.Vector2(0.385, 0.12),
    new THREE.Vector2(0.43, 0.2),
    new THREE.Vector2(0.505, 0.27),
  )
    .getPoints(20)
    .map((p): [number, number, number] => [p.x, p.y, 0]);
  const post: [number, number, number?][] = [];
  const postRadius = (y: number) => lerp(0.345, 0.27, (y - 0.36) / 0.7);
  for (const y of [0.52, 0.64, 0.76]) {
    post.push(
      [postRadius(y), y, 0.006],
      [postRadius(y) - 0.014, y + 0.012, 0.006],
      [postRadius(y) - 0.014, y + 0.03, 0.006],
      [postRadius(y), y + 0.042, 0.006],
    );
  }
  return turned([
    [0, 0],
    [0.385, 0, 0.01],
    ...emergence.slice(1),
    [0.505, 0.315, 0.014],
    [0.385, 0.33, 0.02],
    [0.345, 0.37, 0.02],
    ...post,
    [0.27, 1.06, 0.03],
    [0.13, 1.06, 0.01],
    [0.12, 0.8],
    [0, 0.8],
  ]);
}

/** Hexagonal key under the abutment; it drops into the fixture as the parts come together. */
export function abutmentKeyGeometry() {
  const shape = new THREE.Shape();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    shape[i ? "lineTo" : "moveTo"](Math.cos(a) * 0.185, Math.sin(a) * 0.185);
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.26,
    bevelSize: 0.01,
    bevelThickness: 0.015,
    bevelSegments: 3,
  });
  geo.rotateX(Math.PI / 2); // extrudes downwards from y = 0
  return geo;
}

// ── Crown ────────────────────────────────────────────────────────────────────

/** Cusp tips of a lower first molar, [x, z, height]: three on the cheek side (+z), two lingual. */
const CUSPS = [
  [-0.4, 0.33, 0.125],
  [0.06, 0.4, 0.115],
  [0.47, 0.22, 0.085],
  [-0.36, -0.34, 0.145],
  [0.28, -0.35, 0.135],
] as const;

/** Occlusal relief at (x, z): rounded cusps that meet in fissures. Also how deep in a fissure. */
function occlusal(x: number, z: number) {
  let near = Infinity;
  let second = Infinity;
  let height = 0;
  for (const [cx, cz, h] of CUSPS) {
    const d = Math.hypot(x - cx, z - cz);
    if (d < near) {
      second = near;
      near = d;
      height = h;
    } else if (d < second) second = d;
  }
  const edge = second - near; // 0 exactly between two cusps
  const fissure = Math.exp(-((edge / 0.07) ** 2));
  const slope = smoothstep(edge, 0, 0.5);
  const basin = Math.exp(-((x / 0.42) ** 2 + (z / 0.26) ** 2));
  return { y: height * slope - 0.035 * fissure - 0.1 * basin, fissure };
}

/**
 * Molar crown, margin at y = 0, hollow underneath where it seats on the abutment. Vertex colours
 * carry the shade of natural teeth: warm at the neck, lighter and cooler towards the cusps.
 */
export function crownGeometry(segments = 192, rows = 150) {
  const inner = [
    [0, 0.5],
    [0.2, 0.5],
    [0.33, 0.46],
    [0.39, 0.06],
    [0.43, 0],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const outer = new THREE.SplineCurve(
    [
      [0.46, 0],
      [0.525, 0.05],
      [0.63, 0.2],
      [0.74, 0.4],
      [0.78, 0.63],
      [0.75, 0.86],
      [0.64, 1.02],
      [0.46, 1.08],
      [0.22, 1.08],
      [0, 1.08],
    ].map(([r, y]) => new THREE.Vector2(r, y)),
  ).getSpacedPoints(rows);
  const profile = [...inner, ...outer];

  const neck = new THREE.Color("#e6d6b8");
  const body = new THREE.Color("#f1e6d2");
  const tip = new THREE.Color("#f3f2ee");
  const stain = new THREE.Color("#c9a877");
  const c = new THREE.Color();
  const position: number[] = [];
  const color: number[] = [];
  const index: number[] = [];

  profile.forEach((p, i) => {
    const height = clamp(p.y / 1.08, 0, 1);
    const onOuter = i >= inner.length;
    const square = onOuter ? smoothstep(height, 0.05, 0.6) : 0; // round neck, squarish crown
    const top = onOuter ? smoothstep(p.y, 0.74, 1.04) : 0;
    for (let j = 0; j < segments; j++) {
      const a = (j / segments) * TAU;
      const cos = Math.cos(a);
      const sin = Math.sin(a);
      const n = 2 + 0.9 * square;
      const outline = Math.pow(Math.abs(cos) ** n + Math.abs(sin) ** n, -1 / n);
      let r = p.x * lerp(1, outline, 0.85);
      // Developmental grooves run down the cheek and tongue sides from between the cusps.
      const groove = (at: number, width: number) => {
        const d = Math.atan2(Math.sin(a - at), Math.cos(a - at));
        return Math.exp(-((d / width) ** 2));
      };
      const grooves = groove(1.95, 0.13) + 0.8 * groove(0.85, 0.12) + groove(-1.65, 0.14);
      r *= 1 - 0.05 * grooves * smoothstep(height, 0.35, 0.8) * (1 - 0.6 * top);

      // A molar is wider mesio-distally than bucco-lingually.
      const x = r * cos * lerp(1, 1.1, square);
      const z = r * sin * lerp(1, 0.96, square);
      const relief = occlusal(x, z);
      position.push(x, p.y + top * relief.y, z);

      c.copy(neck).lerp(body, smoothstep(height, 0, 0.4));
      c.lerp(tip, smoothstep(height, 0.5, 1) * 0.85);
      c.lerp(stain, top * relief.fissure * 0.4);
      color.push(c.r, c.g, c.b);

      if (i < profile.length - 1) {
        const v = i * segments + j;
        const w = i * segments + ((j + 1) % segments); // wraps: no seam in the normals
        index.push(v, v + segments, w, w, v + segments, w + segments);
      }
    }
  });

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(color, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}

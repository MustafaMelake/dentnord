/**
 * Builds the home page's demo surgical guide: public/models/demo-guide.bin (teeth, gums and the clear
 * resin guide) and src/components/three/guide-sites.json (where the metal sleeves go). Run it again
 * only after changing the shapes:
 *
 *   node scripts/build-guide-model.mjs
 *
 * Invented anatomy, no patient scan and no licensed model. Shapes are distance fields in millimetres
 * (a lower jaw with natural tooth widths; the guide is an offset of the teeth, like in planning
 * software), turned into meshes with surface nets. src/components/three/demo-guide.tsx reads the file.
 *
 * File (gzipped, little-endian), for each of teeth, gum, guide: Uint32 vertices, Uint32 quads,
 * Float32 min x/y/z, Float32 step; then x, y, z as uint16 and one shade byte per vertex, then the
 * quads' four corners as uint16 (first corner, then offsets from it). Every column is delta-coded, with low and high bytes
 * in separate runs, which is what makes it compress well.
 */
import { writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";

const SCALE = 1 / 13.5; // mm → scene units

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (v, a, b) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const smin = (a, b, k) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - (h * h * k) / 4;
};
const smax = (a, b, k) => -smin(-a, -b, k);
const bell = (v, w) => Math.exp(-((v / w) ** 2));

// ── The arch: centre line of the teeth, front at z = 0, molars towards -z ────

const line = [];
{
  const raw = [];
  for (let i = -2000; i <= 2000; i++) {
    const x = (i / 2000) * 26.5;
    raw.push([x, -46 * Math.abs(x / 25) ** 2.3]);
  }
  const mid = 2000;
  const s = new Array(raw.length).fill(0);
  for (let i = mid + 1; i < raw.length; i++)
    s[i] = s[i - 1] + Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]);
  for (let i = mid - 1; i >= 0; i--)
    s[i] = s[i + 1] - Math.hypot(raw[i][0] - raw[i + 1][0], raw[i][1] - raw[i + 1][1]);
  raw.forEach(([x, z], i) => line.push({ x, z, s: s[i] }));
}
const ARCH_END = 56;
const usable = line.filter((p) => Math.abs(p.s) <= ARCH_END);
const coarse = usable.filter((_, i) => i % 2 === 0);

function at(s) {
  let best = usable[0];
  for (const p of usable) if (Math.abs(p.s - s) < Math.abs(best.s - s)) best = p;
  const i = usable.indexOf(best);
  const a = usable[Math.max(0, i - 3)];
  const b = usable[Math.min(usable.length - 1, i + 3)];
  const l = Math.hypot(b.x - a.x, b.z - a.z);
  const t = [(b.x - a.x) / l, (b.z - a.z) / l]; // along the arch
  return { x: best.x, z: best.z, t, n: [-t[1], t[0]] }; // n: towards the cheek
}

/** Arch coordinates of (x, z): position along it and signed distance from it (+ = cheek side). */
const archCache = new Map();
function arch(x, z) {
  const key = `${x.toFixed(3)},${z.toFixed(3)}`;
  const hit = archCache.get(key);
  if (hit) return hit;
  let best = coarse[0];
  let d2 = Infinity;
  for (const p of coarse) {
    const d = (p.x - x) ** 2 + (p.z - z) ** 2;
    if (d < d2) {
      d2 = d;
      best = p;
    }
  }
  const inside = z < -46 * Math.abs(x / 25) ** 2.3 && Math.abs(x) < 26.5;
  const result = { s: best.s, b: Math.sqrt(d2) * (inside ? -1 : 1) };
  archCache.set(key, result);
  return result;
}

// ── Teeth: [kind, half width, half depth, height] from the midline back ──────

const KINDS = [
  ["incisor", 2.65, 3.0, 8.3],
  ["incisor", 2.85, 3.1, 8.3],
  ["canine", 3.4, 3.7, 9.2],
  ["premolar", 3.5, 3.8, 7.9],
  ["premolar", 3.6, 4.1, 7.4],
  ["molar", 5.5, 5.1, 7.0],
  ["molar", 5.2, 5.0, 6.7],
];
/** Implant sites: missing teeth by side and index in KINDS, with a small implant tilt (radians). */
const MISSING = { "-1:5": [0.05, -0.04], "1:3": [-0.04, 0.05], "1:5": [0.03, 0.06] };

const teeth = [];
const sites = [];
const gaps = []; // s of the contacts between neighbours, where the gum rises to a point
for (const side of [-1, 1]) {
  let s = 0;
  KINDS.forEach(([kind, w, d, h], i) => {
    const centre = side * (s + w);
    s += 2 * w;
    const tilt = MISSING[`${side}:${i}`];
    const item = { kind, w, d, h, s: centre, side, i, ...at(centre) };
    if (tilt) sites.push({ ...item, tilt });
    else teeth.push(item);
    gaps.push({ s: side * s, w });
  });
}
gaps.push({ s: 0, w: 2.6 });
const isGapBySite = (s) => sites.some((t) => Math.abs(Math.abs(t.s - s) - t.w) < 0.5);

/** Height of the biting surface at (m, b), both -1…1 across the tooth. */
function biting(t, m, b) {
  if (t.kind === "incisor") return t.h - 1.6 * Math.abs(b + 0.1) ** 1.6 - 0.35 * m ** 4;
  if (t.kind === "canine") return t.h - 2.2 * Math.abs(m) ** 1.3 - 2.6 * Math.abs(b) ** 1.5;
  const cusps =
    t.kind === "premolar"
      ? [
          [0, 0.5, 0.4],
          [0, -0.55, -0.5],
        ]
      : [
          [-0.5, 0.52, 0.2],
          [0.45, 0.52, 0.05],
          [-0.48, -0.52, 0.35],
          [0.48, -0.52, 0.2],
        ];
  let near = 9;
  let second = 9;
  let top = 0;
  for (const [cm, cb, ch] of cusps) {
    const d = Math.hypot(m - cm, b - cb);
    if (d < near) {
      second = near;
      near = d;
      top = ch;
    } else if (d < second) second = d;
  }
  const edge = second - near;
  const basin = bell(m, 0.6) * bell(b, 0.36);
  return t.h - 1.0 + (top + 1.5) * smooth(edge, 0, 0.75) - 0.45 * bell(edge, 0.1) - 0.9 * basin;
}

function toothDistance(t, x, y, z) {
  const dx = x - t.x;
  const dz = z - t.z;
  if (dx * dx + dz * dz > 170) return Math.sqrt(dx * dx + dz * dz) - 8;
  const m = dx * t.t[0] + dz * t.t[1];
  const b = dx * t.n[0] + dz * t.n[1];
  const u = clamp(y / t.h, -0.4, 1.1);
  // Narrow neck, widest where neighbours touch, then curving in towards the top.
  const bulge = lerp(0.8, 1, smooth(u, 0, 0.6)) - 0.12 * smooth(u, 0.75, 1.1);
  const thin = t.kind === "incisor" ? 0.72 : t.kind === "canine" ? 0.5 : 0.1;
  const w = t.w * bulge * 0.985;
  const lean = (t.kind === "incisor" ? 0.9 : 0.3) * u;
  const d = t.d * (lerp(0.86, 1, smooth(u, -0.1, 0.35)) - thin * smooth(u, 0.15, 1.05));
  const p = t.kind === "molar" ? 2.9 : 2.4;
  const bb = b - lean;
  let side = ((Math.abs(m) / w) ** p + (Math.abs(bb) / d) ** p) ** (1 / p);
  // Shallow grooves down the cheek side of the molars.
  if (t.kind === "molar" && b > 0) side += 0.05 * bell(m, 0.8) * smooth(u, 0.35, 0.9);
  const body = (side - 1) * Math.min(w, d);
  const top = (y - biting(t, m / t.w, bb / t.d)) * 0.8;
  return smax(smax(body, top, t.kind === "incisor" ? 0.9 : 1.5), -3 - y, 1);
}

function allTeeth(x, y, z, k) {
  let f = 99;
  for (const t of teeth) f = smin(f, toothDistance(t, x, y, z), k);
  return f;
}

// ── Gums ─────────────────────────────────────────────────────────────────────

function gum(x, y, z) {
  const { s, b } = arch(x, z);
  const back = smooth(Math.abs(s), 12, 34);
  let top = 0.9;
  let width = lerp(5.4, 7.4, back);
  for (const g of gaps) if (!isGapBySite(g.s)) top += 1.5 * bell(s - g.s, 1.5);
  for (const t of teeth) width += 0.55 * bell(s - t.s, t.w * 0.55) * smooth(y, -7.5, -2);
  for (const t of sites) {
    const q = bell(s - t.s, t.w * 1.05);
    top -= 0.5 * q;
    width -= 0.9 * q; // the ridge shrinks where a tooth is missing
  }
  width += 1.3 * smooth(y, -3, -10);
  const bottom = -10.5;
  const r = 3.6;
  const cy = (top + bottom) / 2;
  const qx = Math.abs(b) - (width - r);
  const qy = Math.abs(y - cy) - ((top - bottom) / 2 - r);
  const rounded = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
  return smax(rounded, -9 - y, 0.5); // flat foot, like a printed model
}

// ── Guide ────────────────────────────────────────────────────────────────────

const SLEEVE = { inner: 2.15, outer: 2.75, flange: 3.6, from: 2.6, to: 9.6 };
const WINDOWS = [
  [-1, 2],
  [-1, 6],
  [1, 2],
  [1, 4],
].map(([side, i]) => teeth.find((t) => t.side === side && t.i === i));

/** Site-local [radius, height] along the tilted implant axis. */
function sleeveSpace(t, x, y, z) {
  const dx = x - t.x - t.tilt[0] * y;
  const dz = z - t.z - t.tilt[1] * y;
  return [Math.hypot(dx, dz), y];
}

function guide(x, y, z) {
  const { s, b } = arch(x, z);
  // The teeth with their undercuts filled in, thickened; a saddle carries it across the gaps.
  let f = allTeeth(x, y, z, 2.6) - 1.75;
  for (const t of sites) {
    const along = Math.abs(s - t.s) - (t.w + 1.5);
    const saddle = Math.hypot(Math.max(Math.abs(b) - 2.2, 0), Math.max(Math.abs(y - 3.4) - 1.2, 0));
    f = smin(f, Math.max(saddle - 2.2, along), 2.4);
  }
  // Scalloped lower border, a little above the gum, closer to it at the implant sites.
  let border = 3.1;
  for (const g of gaps) border += 0.7 * bell(s - g.s, 1.8);
  for (const t of sites) border -= 1.9 * bell(s - t.s, t.w * 1.1);
  f = smax(f, border - y, 0.9);
  f = smax(f, Math.abs(s) - 51.5, 1.2);
  for (const t of sites) {
    const [r, h] = sleeveSpace(t, x, y, z);
    const boss = smax(r - 4.7, Math.abs(h - 5.5) - 4.0, 0.9);
    f = smin(f, boss, 2.2);
  }
  // Inspection windows: the tooth shows through, so the clinician can check the fit.
  for (const t of WINDOWS) {
    const dx = x - t.x;
    const dz = z - t.z;
    const m = dx * t.t[0] + dz * t.t[1];
    const out = dx * t.n[0] + dz * t.n[1] - t.d * 0.85;
    const q = Math.hypot(m / 1.25, (y - t.h * 0.78) / 0.95, out / 1.5) - 2;
    f = smax(f, -q, 0.6);
  }
  for (const t of sites) f = smax(f, SLEEVE.outer - sleeveSpace(t, x, y, z)[0], 0.25);
  return f;
}

// ── Surface nets ─────────────────────────────────────────────────────────────

function mesh(field, cell, [x0, y0, z0], [x1, y1, z1], occluded) {
  const nx = Math.ceil((x1 - x0) / cell);
  const ny = Math.ceil((y1 - y0) / cell);
  const nz = Math.ceil((z1 - z0) / cell);
  const id = (i, j, k) => i + (nx + 1) * (j + (ny + 1) * k);
  const value = new Float32Array((nx + 1) * (ny + 1) * (nz + 1));
  for (let k = 0; k <= nz; k++)
    for (let j = 0; j <= ny; j++)
      for (let i = 0; i <= nx; i++)
        value[id(i, j, k)] = field(x0 + i * cell, y0 + j * cell, z0 + k * cell);

  const vertex = new Int32Array(value.length).fill(-1);
  const position = [];
  const corners = [0, 1, 2, 3, 4, 5, 6, 7].map((c) => [c & 1, (c >> 1) & 1, c >> 2]);
  const edges = [];
  for (let a = 0; a < 8; a++) for (const bit of [1, 2, 4]) if (!(a & bit)) edges.push([a, a | bit]);
  for (let k = 0; k < nz; k++)
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const v = corners.map(([a, b, c]) => value[id(i + a, j + b, k + c)]);
        const p = [0, 0, 0];
        let n = 0;
        for (const [a, b] of edges) {
          if (v[a] < 0 === v[b] < 0) continue;
          const t = v[a] / (v[a] - v[b]);
          for (let d = 0; d < 3; d++) p[d] += lerp(corners[a][d], corners[b][d], t);
          n++;
        }
        if (!n) continue;
        vertex[id(i, j, k)] = position.length / 3;
        position.push(
          x0 + (i + p[0] / n) * cell,
          y0 + (j + p[1] / n) * cell,
          z0 + (k + p[2] / n) * cell,
        );
      }

  const quads = [];
  const step = [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ];
  for (let k = 1; k < nz; k++)
    for (let j = 1; j < ny; j++)
      for (let i = 1; i < nx; i++)
        for (let d = 0; d < 3; d++) {
          const a = value[id(i, j, k)] < 0;
          const b = value[id(i + step[d][0], j + step[d][1], k + step[d][2])] < 0;
          if (a === b) continue;
          const u = step[(d + 1) % 3];
          const w = step[(d + 2) % 3];
          const q = [
            vertex[id(i, j, k)],
            vertex[id(i - u[0], j - u[1], k - u[2])],
            vertex[id(i - u[0] - w[0], j - u[1] - w[1], k - u[2] - w[2])],
            vertex[id(i - w[0], j - w[1], k - w[2])],
          ];
          if (!a) q.reverse();
          quads.push(q);
        }

  // Soft ambient occlusion per vertex, along the exact normal from the field.
  const shade = [];
  const e = 0.15;
  for (let i = 0; i < position.length; i += 3) {
    const [x, y, z] = position.slice(i, i + 3);
    const n = [
      field(x + e, y, z) - field(x - e, y, z),
      field(x, y + e, z) - field(x, y - e, z),
      field(x, y, z + e) - field(x, y, z - e),
    ];
    const l = Math.hypot(...n) || 1;
    shade.push(occluded ? occlusion(x, y, z, n[0] / l, n[1] / l, n[2] / l) : 1);
  }
  return { position, quads, shade };
}

// ── Shading ──────────────────────────────────────────────────────────────────

const jaw = (x, y, z) => Math.min(allTeeth(x, y, z, 0.01), gum(x, y, z));
function occlusion(x, y, z, nx, ny, nz) {
  let o = 0;
  for (const [d, w] of [
    [0.6, 0.5],
    [1.4, 0.3],
    [3, 0.15],
  ])
    o += w * clamp((d - jaw(x + nx * d, y + ny * d, z + nz * d)) / d, 0, 1);
  return 1 - 0.75 * o;
}

// ── Write ────────────────────────────────────────────────────────────────────

/** Delta-coded uint16 column, low bytes then high bytes. */
function column(values) {
  const out = new Uint8Array(values.length * 2);
  let last = 0;
  values.forEach((v, i) => {
    const d = (v - last) & 0xffff;
    out[i] = d & 0xff;
    out[values.length + i] = d >> 8;
    last = v;
  });
  return out;
}

function encode(name, { position, quads, shade }) {
  const count = position.length / 3;
  if (count > 65535) throw new Error(`${name}: ${count} vertices, use a larger cell`);
  const axis = [0, 1, 2].map((d) => Array.from({ length: count }, (_, i) => position[i * 3 + d]));
  const min = axis.map((a) => a.reduce((m, v) => Math.min(m, v), Infinity));
  const step = 0.02; // mm
  const header = new ArrayBuffer(24);
  new Uint32Array(header, 0, 2).set([count, quads.length]);
  // Centred front to back, in scene units.
  new Float32Array(header, 8, 4).set([min[0], min[1], min[2] + 24, step].map((v) => v * SCALE));
  let last = 0;
  const shades = Uint8Array.from(shade, (v) => {
    const q = Math.round(clamp(v, 0, 1) * 63) * 4;
    const d = (q - last) & 0xff;
    last = q;
    return d;
  });
  console.log(`${name}: ${count} vertices, ${quads.length * 2} triangles`);
  return [
    new Uint8Array(header),
    ...axis.map((a, d) => column(a.map((v) => Math.round((v - min[d]) / step)))),
    shades,
    column(quads.map((q) => q[0])),
    ...[1, 2, 3].map((c) => column(quads.map((q) => (q[c] - q[0]) & 0xffff))),
  ];
}

const parts = [
  ["teeth", mesh((x, y, z) => allTeeth(x, y, z, 0.01), 0.46, [-34, -1.5, -56], [34, 11, 6], true)],
  ["gum", mesh(gum, 0.72, [-37, -13, -63], [37, 5, 10], true)],
  ["guide", mesh(guide, 0.46, [-36, 0, -58], [36, 13, 8], false)],
].flatMap(([name, m]) => encode(name, m));
const file = gzipSync(Buffer.concat(parts), { level: 9 });
writeFileSync("public/models/demo-guide.bin", file);
console.log(`demo-guide.bin: ${Math.round(file.length / 1024)} KB`);

const round = (v) => Math.round(v * 1e4) / 1e4;
writeFileSync(
  "src/components/three/guide-sites.json",
  JSON.stringify(
    {
      sleeve: Object.fromEntries(Object.entries(SLEEVE).map(([k, v]) => [k, round(v * SCALE)])),
      sites: sites.map((t) => ({
        position: [round(t.x * SCALE), 0, round((t.z + 24) * SCALE)],
        tilt: t.tilt,
      })),
    },
    null,
    2,
  ) + "\n",
);

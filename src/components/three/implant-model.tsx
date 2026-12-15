"use client";

import { useMemo } from "react";
import * as THREE from "three";

// Procedural dental implant for the home hero: a threaded titanium fixture, an abutment and a
// ceramic molar crown. Built from lathe and tube geometry, so there is no model file to load or
// license. Units: the assembled implant is about 3.4 tall, fixture apex at y = -2.2.

/** Fixture core radius at height y (tapered body, rounded apex). */
function coreRadius(y: number) {
  const t = THREE.MathUtils.clamp((y + 2.2) / 2.0, 0, 1); // 0 at apex, 1 at the platform
  const apex = Math.sqrt(THREE.MathUtils.clamp((y + 2.2) / 0.22, 0, 1)); // rounds the tip
  return (0.26 + 0.12 * t) * apex;
}

function lathe(points: [number, number][], segments = 96) {
  return new THREE.LatheGeometry(
    points.map(([r, y]) => new THREE.Vector2(r, y)),
    segments,
  );
}

/** Smooth lathe profile through control points. */
function smoothLathe(points: [number, number][], divisions: number, segments = 96) {
  const curve = new THREE.SplineCurve(points.map(([r, y]) => new THREE.Vector2(r, y)));
  return new THREE.LatheGeometry(curve.getPoints(divisions), segments);
}

function fixtureGeometries() {
  // Core: apex → tapered body → smooth collar → platform.
  const profile: [number, number][] = [[0, -2.2]];
  for (let y = -2.19; y <= -0.45; y += 0.04) profile.push([coreRadius(y), y]);
  profile.push([0.4, -0.42], [0.42, -0.3], [0.42, -0.2], [0.2, -0.2], [0.2, -0.24], [0, -0.24]);
  const core = lathe(profile);

  // Threads: a tapered helix swept with a small tube, stopping below the collar.
  const turns = 8.5;
  const y0 = -2.05;
  const y1 = -0.52;
  const pts: THREE.Vector3[] = [];
  const steps = 680;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const y = y0 + t * (y1 - y0);
    const a = t * turns * Math.PI * 2;
    // Thread height fades in at the apex and out at the collar.
    const fade = Math.min(1, t / 0.06, (1 - t) / 0.05);
    const r = coreRadius(y) + 0.02 + 0.05 * fade;
    pts.push(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r));
  }
  const thread = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 900, 0.05, 8, false);
  return { core, thread };
}

/** Abutment, base at y = 0: transmucosal collar, shoulder, tapered post. */
function abutmentGeometry() {
  return lathe([
    [0, 0],
    [0.41, 0],
    [0.47, 0.08],
    [0.5, 0.2],
    [0.48, 0.3],
    [0.36, 0.36],
    [0.33, 0.4],
    [0.27, 1.02],
    [0.23, 1.08],
    [0, 1.08],
  ]);
}

/** Molar crown, margin at y = 0, with four cusps and a central fossa on the occlusal surface. */
function crownGeometry() {
  const geo = smoothLathe(
    [
      [0, 0.18],
      [0.3, 0.12],
      [0.36, 0],
      [0.58, 0.18],
      [0.76, 0.52],
      [0.79, 0.78],
      [0.7, 1.02],
      [0.46, 1.14],
      [0.18, 1.16],
      [0, 1.15],
    ],
    60,
    128,
  );
  const cusps = [
    [0.36, 0.3],
    [-0.36, 0.3],
    [0.36, -0.3],
    [-0.36, -0.3],
  ];
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    // A molar is wider mesio-distally than bucco-lingually.
    v.x *= 1.1;
    v.z *= 0.92;
    const top = THREE.MathUtils.smoothstep(v.y, 0.82, 1.12);
    if (top > 0) {
      let lift = 0;
      for (const [cx, cz] of cusps) {
        const d2 = (v.x - cx) ** 2 + (v.z - cz) ** 2;
        lift += 0.085 * Math.exp(-d2 / 0.07);
      }
      const fossa = 0.06 * Math.exp(-(v.x ** 2 + v.z ** 2) / 0.05);
      const groove = 0.025 * Math.exp(-(v.z ** 2) / 0.004) * (1 - Math.min(1, Math.abs(v.x) / 0.7));
      v.y += top * (lift - fossa - groove);
    }
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

export function useImplantParts() {
  return useMemo(() => {
    const { core, thread } = fixtureGeometries();
    return {
      core,
      thread,
      abutment: abutmentGeometry(),
      crown: crownGeometry(),
      titanium: new THREE.MeshStandardMaterial({
        color: "#c4cbd4",
        metalness: 0.9,
        roughness: 0.36,
      }),
      polished: new THREE.MeshStandardMaterial({
        color: "#dde3ea",
        metalness: 0.85,
        roughness: 0.22,
      }),
      ceramic: new THREE.MeshPhysicalMaterial({
        color: "#fbfaf7",
        roughness: 0.34,
        clearcoat: 1,
        clearcoatRoughness: 0.12,
        sheen: 0.4,
        sheenColor: new THREE.Color("#dfe9f5"),
      }),
    };
  }, []);
}

/** Assembled offsets (y) of the abutment and crown above the fixture. */
export const ASSEMBLED = { abutment: -0.2, crown: 0.02 };
/** Extra lift of each part when exploded. */
export const EXPLODED = { abutment: 0.85, crown: 1.95 };

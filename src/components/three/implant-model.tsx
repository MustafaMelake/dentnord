"use client";

import { useMemo } from "react";
import * as THREE from "three";

import {
  abutmentGeometry,
  abutmentKeyGeometry,
  crownGeometry,
  fixtureBodyGeometry,
  fixtureCollarGeometry,
} from "./implant-geometry";

// The home hero's dental implant: a threaded titanium fixture, an abutment and a ceramic molar crown.
// Shapes: implant-geometry.ts. The materials rely on the studio reflections in ImplantHeroCanvas.

/** Fine grain of the blasted, acid-etched titanium that real implant threads have. */
function grainTexture(size = 256) {
  const data = new Uint8Array(size * size * 4);
  // Small deterministic generator (mulberry32): the grain is the same on every load.
  let seed = 7;
  const random = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (let i = 0; i < size * size; i++) {
    const v = 170 + random() * 85;
    data.set([v, v, v, 255], i * 4);
  }
  const texture = new THREE.DataTexture(data, size, size);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

export function useImplantParts() {
  return useMemo(() => {
    const grain = grainTexture();
    return {
      geometries: {
        body: fixtureBodyGeometry(),
        collar: fixtureCollarGeometry(),
        abutment: abutmentGeometry(),
        key: abutmentKeyGeometry(),
        crown: crownGeometry(),
      },
      materials: {
        /** Threads: blasted and etched, so darker and softer than the machined parts. */
        etched: new THREE.MeshPhysicalMaterial({
          color: "#a3a6ab",
          metalness: 1,
          roughness: 0.42,
          roughnessMap: grain,
          bumpMap: grain,
          bumpScale: 0.35,
        }),
        /** Collar and abutment: turned on a lathe, so highlights stretch around the part. */
        machined: new THREE.MeshPhysicalMaterial({
          color: "#c6c5c3",
          metalness: 1,
          roughness: 0.2,
          anisotropy: 0.45,
          clearcoat: 0.15,
          clearcoatRoughness: 0.2,
        }),
        /** Glazed zirconia; the shade comes from the crown's vertex colours. */
        ceramic: new THREE.MeshPhysicalMaterial({
          vertexColors: true,
          roughness: 0.38,
          ior: 1.6,
          clearcoat: 0.9,
          clearcoatRoughness: 0.09,
          // A soft warm edge: light scattering in the ceramic, without a transmission pass.
          sheen: 0.35,
          sheenRoughness: 0.6,
          sheenColor: new THREE.Color("#ffe9cf"),
        }),
      },
      textures: [grain],
    };
  }, []);
}

/** Assembled offsets (y) of the abutment and crown above the fixture. */
export const ASSEMBLED = { abutment: -0.2, crown: 0.12 };
/** Extra lift of each part when exploded. */
export const EXPLODED = { abutment: 0.75, crown: 1.75 };

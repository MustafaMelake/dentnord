"use client";

import { useFrame } from "@react-three/fiber";
import { use, useEffect, useMemo, useRef } from "react";
import * as THREE from "three";

import guideSites from "./guide-sites.json";
import { turned } from "./implant-geometry";

// The demo surgical guide, used until public/models/guide.glb exists: a clear resin guide with metal
// sleeves, seated on a model of a lower jaw. Invented anatomy, built by scripts/build-guide-model.mjs
// into public/models/demo-guide.bin (see there for the file format).

const MODEL_PATH = "/models/demo-guide.bin";

type Part = { geometry: THREE.BufferGeometry; shade: Uint8Array };

function readParts(buffer: ArrayBuffer): Part[] {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  let at = 0;
  const column = (n: number) => {
    const out = new Uint16Array(n);
    let last = 0;
    for (let i = 0; i < n; i++) {
      last = (last + bytes[at + i]! + (bytes[at + n + i]! << 8)) & 0xffff;
      out[i] = last;
    }
    at += n * 2;
    return out;
  };

  return [0, 1, 2].map(() => {
    const vertices = view.getUint32(at, true);
    const quads = view.getUint32(at + 4, true);
    const min = [8, 12, 16].map((o) => view.getFloat32(at + o, true));
    const step = view.getFloat32(at + 20, true);
    at += 24;

    const position = new Float32Array(vertices * 3);
    for (let d = 0; d < 3; d++) {
      const values = column(vertices);
      for (let i = 0; i < vertices; i++) position[i * 3 + d] = min[d]! + values[i]! * step;
    }
    const shade = new Uint8Array(vertices);
    for (let i = 0, last = 0; i < vertices; i++) shade[i] = last = (last + bytes[at + i]!) & 0xff;
    at += vertices;

    const [a, b, c, d] = [column(quads), column(quads), column(quads), column(quads)];
    const index = new Uint16Array(quads * 6);
    for (let i = 0; i < quads; i++) {
      const v = a[i]!;
      index.set([v, v + b[i]!, v + c[i]!, v, v + c[i]!, v + d[i]!], i * 6);
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(position, 3));
    geometry.setIndex(new THREE.BufferAttribute(index, 1));
    geometry.computeVertexNormals();
    return { geometry, shade };
  });
}

/** Colours a part by height (y stops, in scene units), darkened where light doesn't reach. */
function paint({ geometry, shade }: Part, stops: [number, string][]) {
  const colors = stops.map(([y, hex]) => ({ y, color: new THREE.Color(hex) }));
  const position = geometry.attributes.position as THREE.BufferAttribute;
  const out = new Float32Array(position.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < position.count; i++) {
    const y = position.getY(i);
    c.copy(colors[0]!.color);
    for (let k = 1; k < colors.length; k++)
      c.lerp(colors[k]!.color, THREE.MathUtils.smoothstep(y, colors[k - 1]!.y, colors[k]!.y));
    c.multiplyScalar(shade[i]! / 252).toArray(out, i * 3);
  }
  geometry.setAttribute("color", new THREE.BufferAttribute(out, 3));
  return geometry;
}

async function loadModel() {
  const response = await fetch(MODEL_PATH);
  if (!response.ok || !response.body) throw new Error(`${MODEL_PATH}: ${response.status}`);
  const raw = response.body.pipeThrough(new DecompressionStream("gzip"));
  const [teeth, gum, guide] = readParts(await new Response(raw).arrayBuffer());
  return {
    teeth: paint(teeth!, [
      [0.04, "#e6d5b8"],
      [0.3, "#efe5d3"],
      [0.62, "#f0efeb"],
    ]),
    gum: paint(gum!, [
      [-0.45, "#c08482"],
      [0.04, "#dba6a0"],
    ]),
    guide: guide!.geometry,
  };
}

// One download per visit, shared by every mount (the geometry is kept for the page's lifetime).
let model: ReturnType<typeof loadModel> | undefined;

/** Drill sleeve with a flange; its axis is the planned implant axis. */
function sleeveGeometry() {
  const { inner, outer, flange, from, to } = guideSites.sleeve;
  return turned(
    [
      [inner, from, 0],
      [outer, from, 0.01],
      [outer, to, 0.004],
      [flange, to, 0.014],
      [flange, to + 0.075, 0.018],
      [inner, to + 0.075, 0.022],
      [inner, from, 0],
    ],
    64,
  );
}

export function useGuideMaterials() {
  const materials = useMemo(
    () => ({
      /** Clear biocompatible printing resin. */
      resin: new THREE.MeshPhysicalMaterial({
        color: "#f1f7fd",
        envMapIntensity: 0.7,
        transmission: 1,
        thickness: 0.12,
        roughness: 0.09,
        ior: 1.5,
        clearcoat: 1,
        clearcoatRoughness: 0.06,
        attenuationColor: new THREE.Color("#a5cdee"),
        attenuationDistance: 1.1,
      }),
      metal: new THREE.MeshPhysicalMaterial({
        color: "#dcdcdc",
        metalness: 1,
        roughness: 0.3,
        side: THREE.DoubleSide,
      }),
      enamel: new THREE.MeshPhysicalMaterial({
        vertexColors: true,
        roughness: 0.4,
        clearcoat: 0.6,
        clearcoatRoughness: 0.2,
      }),
      gum: new THREE.MeshPhysicalMaterial({
        vertexColors: true,
        roughness: 0.5,
        clearcoat: 0.35,
        clearcoatRoughness: 0.35,
      }),
    }),
    [],
  );
  useEffect(
    () => () => {
      for (const m of Object.values(materials)) m.dispose();
    },
    [materials],
  );
  return materials;
}

/** Points the page's callouts attach to, in the guide's own coordinates. */
export const GUIDE_PARTS = ["sleeve", "resin", "window"] as const;
export type GuidePart = (typeof GUIDE_PARTS)[number];
const PART_POSITIONS: Record<GuidePart, [number, number, number]> = {
  sleeve: [-1.5115, 0.78, -0.358],
  resin: [1.86, 0.74, -0.95],
  window: [-1.02, 0.45, 1.2],
};

/** Reports, every frame, where each part is on the canvas (CSS pixels). */
export type OnParts = (at: Record<GuidePart, { x: number; y: number }>) => void;

function PartTracker({ onParts }: { onParts: OnParts }) {
  const ref = useRef<THREE.Group>(null);
  const point = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ camera, size }) => {
    const group = ref.current;
    if (!group) return;
    const at = {} as Parameters<OnParts>[0];
    for (const part of GUIDE_PARTS) {
      point
        .set(...PART_POSITIONS[part])
        .applyMatrix4(group.matrixWorld)
        .project(camera);
      at[part] = {
        x: ((point.x + 1) / 2) * size.width,
        y: ((1 - point.y) / 2) * size.height,
      };
    }
    onParts(at);
  });
  return <group ref={ref} />;
}

export function DemoGuide({
  materials,
  onParts,
}: {
  materials: ReturnType<typeof useGuideMaterials>;
  onParts?: OnParts;
}) {
  const { teeth, gum, guide } = use((model ??= loadModel()));
  const sleeve = useMemo(() => sleeveGeometry(), []);
  useEffect(() => () => sleeve.dispose(), [sleeve]);

  return (
    <group position={[0, 0.1, 0]}>
      {onParts && <PartTracker onParts={onParts} />}
      <mesh geometry={teeth} material={materials.enamel} />
      <mesh geometry={gum} material={materials.gum} />
      <mesh geometry={guide} material={materials.resin} />
      {guideSites.sites.map(({ position, tilt }, i) => (
        <mesh
          key={i}
          geometry={sleeve}
          material={materials.metal}
          position={position as [number, number, number]}
          rotation={[tilt[1]!, 0, -tilt[0]!]}
        />
      ))}
    </group>
  );
}

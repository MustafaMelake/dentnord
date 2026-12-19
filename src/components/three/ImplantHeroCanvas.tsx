"use client";

import { Environment, Lightformer } from "@react-three/drei";
import { Canvas, useFrame } from "@react-three/fiber";
import { Suspense, useEffect, useRef } from "react";
import * as THREE from "three";

import { ASSEMBLED, EXPLODED, useImplantParts } from "./implant-model";

// The home hero's implant. Client only: load it through <ImplantHero>, never directly.
// - Starts exploded (crown and abutment lifted) and assembles as the visitor scrolls through the
//   hero; the scroll also turns it. A slow idle turn and a slight lean toward the cursor on top.
// - Decorative: no controls, no pointer capture, so the page scrolls normally over it.
// - `active=false` stops the render loop (hero off-screen).

export type ImplantHeroCanvasProps = { active: boolean; onReady?: () => void };

export default function ImplantHeroCanvas({ active, onReady }: ImplantHeroCanvasProps) {
  return (
    <Canvas
      dpr={[1, 1.5]}
      frameloop={active ? "always" : "never"}
      // The parts shade the threads and the crown (one 1024px map).
      shadows="percentage"
      camera={{ position: [0, 0.3, 13], fov: 30 }}
      gl={{
        alpha: true,
        antialias: true,
        powerPreference: "high-performance",
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: 1.05,
      }}
      style={{ pointerEvents: "none" }}
    >
      <Suspense fallback={null}>
        <Lights />
        <Implant />
        <Ready onReady={onReady} />
      </Suspense>
    </Canvas>
  );
}

function Lights() {
  return (
    <>
      <directionalLight
        castShadow
        position={[4, 7, 6]}
        intensity={1.5}
        color="#fff6ea"
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.035}
        shadow-radius={5}
      >
        {/* Frames the implant in every pose. */}
        <orthographicCamera attach="shadow-camera" args={[-3.5, 3.5, 3.5, -3.5, 1, 18]} />
      </directionalLight>
      <directionalLight position={[-5, 1, -4]} intensity={0.7} color="#a9c8ee" />
      {/* Product-photo studio for the reflections: soft boxes with dark gaps between them, which is
          what makes metal read as metal. Built from Lightformers: no HDR download. */}
      <Environment resolution={512} frames={1}>
        <color attach="background" args={["#3a4a5c"]} />
        {/* Key: large soft box, front left. */}
        <Lightformer
          form="rect"
          intensity={3.2}
          color="#fffaf2"
          position={[-5, 2.5, 4]}
          scale={[3, 9, 1]}
          target={[0, 0, 0]}
        />
        {/* Fill: narrower strip, front right. */}
        <Lightformer
          form="rect"
          intensity={1.8}
          position={[5.5, 0.5, 3]}
          scale={[1.4, 8, 1]}
          target={[0, 0, 0]}
        />
        {/* Rim: cool strips behind, for bright metal edges against the dark photo. */}
        <Lightformer
          form="rect"
          intensity={4}
          color="#cfe2fb"
          position={[-4, 1, -5]}
          scale={[1.2, 9, 1]}
          target={[0, 0, 0]}
        />
        <Lightformer
          form="rect"
          intensity={4}
          color="#cfe2fb"
          position={[4.5, 1, -4.5]}
          scale={[1.2, 9, 1]}
          target={[0, 0, 0]}
        />
        {/* Overhead box, and a dim bounce from below. */}
        <Lightformer
          form="rect"
          intensity={2.6}
          position={[0, 7, 1]}
          scale={[7, 5, 1]}
          target={[0, 0, 0]}
        />
        <Lightformer
          form="rect"
          intensity={0.8}
          color="#dfe7f0"
          position={[0, -6, 2]}
          scale={[8, 5, 1]}
          target={[0, 0, 0]}
        />
      </Environment>
    </>
  );
}

const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

function Implant() {
  const parts = useImplantParts();
  const { geometries: geo, materials: mat } = parts;
  const root = useRef<THREE.Group>(null);
  const spin = useRef<THREE.Group>(null);
  const abutment = useRef<THREE.Group>(null);
  const crown = useRef<THREE.Mesh>(null);
  const progress = useRef(0);
  const intro = useRef(1);

  useEffect(
    () => () => {
      for (const g of Object.values(parts.geometries)) g.dispose();
      for (const m of Object.values(parts.materials)) m.dispose();
      for (const t of parts.textures) t.dispose();
    },
    [parts],
  );

  useFrame((state, dt) => {
    const d = Math.min(dt, 0.05);
    // 0 at the top of the page, 1 once the visitor has scrolled about half a screen.
    const scrolled = window.scrollY;
    const target = THREE.MathUtils.clamp(scrolled / (window.innerHeight * 0.45), 0, 1);
    progress.current = THREE.MathUtils.damp(progress.current, target, 6, d);
    intro.current = THREE.MathUtils.damp(intro.current, 0, 1.6, d);
    const p = progress.current;
    const spread = 1 - easeInOut(p) + intro.current * 0.5;

    if (abutment.current)
      abutment.current.position.y = ASSEMBLED.abutment + EXPLODED.abutment * spread;
    if (crown.current) crown.current.position.y = ASSEMBLED.crown + EXPLODED.crown * spread;

    if (spin.current) spin.current.rotation.y += d * 0.22 + (target - p) * 0.08;
    if (root.current) {
      root.current.rotation.y = p * Math.PI * 0.9;
      root.current.rotation.x = THREE.MathUtils.damp(
        root.current.rotation.x,
        0.12 - state.pointer.y * 0.08,
        3,
        d,
      );
      root.current.rotation.z = THREE.MathUtils.damp(
        root.current.rotation.z,
        -0.32 + state.pointer.x * 0.06,
        3,
        d,
      );
      // Keeps the implant centred while it collapses, and lets it lag behind the page as the hero
      // scrolls away (it moves down inside the canvas at 30% of the scroll: parallax).
      const unitsPerPx = state.viewport.height / state.size.height;
      root.current.position.y =
        -0.55 * spread +
        0.25 -
        Math.min(scrolled, window.innerHeight) * unitsPerPx * 0.3 +
        Math.sin(state.clock.elapsedTime * 0.8) * 0.05;
    }
  });

  return (
    <group ref={root} scale={0.92}>
      <group ref={spin}>
        <mesh castShadow receiveShadow geometry={geo.body} material={mat.etched} />
        <mesh castShadow receiveShadow geometry={geo.collar} material={mat.machined} />
        <group ref={abutment}>
          {/* No received shadows: on mirror-like metal they only show as speckle. */}
          <mesh castShadow geometry={geo.abutment} material={mat.machined} />
          <mesh castShadow geometry={geo.key} material={mat.machined} />
        </group>
        <mesh ref={crown} castShadow receiveShadow geometry={geo.crown} material={mat.ceramic} />
      </group>
    </group>
  );
}

/** Mounted inside Suspense after the scene: fires once everything has loaded. */
function Ready({ onReady }: { onReady?: () => void }) {
  useEffect(() => {
    onReady?.();
  }, [onReady]);
  return null;
}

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
      shadows={false}
      camera={{ position: [0, 0.3, 13], fov: 30 }}
      gl={{ alpha: true, antialias: true, powerPreference: "high-performance" }}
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
      <ambientLight intensity={0.3} />
      <directionalLight position={[4, 6, 5]} intensity={1.6} />
      <directionalLight position={[-5, -2, -4]} intensity={0.6} color="#8fb4dd" />
      {/* Studio reflections from Lightformers: no HDR download from a third-party CDN. */}
      <Environment resolution={256} frames={1}>
        {/* A deep-blue studio instead of black, so polished metal never reflects a void. */}
        <color attach="background" args={["#2b4c74"]} />
        <Lightformer form="rect" intensity={3} position={[0, 6, -6]} scale={[12, 3, 1]} />
        <Lightformer form="rect" intensity={1.2} position={[0, 0, 8]} scale={[10, 8, 1]} />
        <Lightformer
          form="rect"
          intensity={2}
          rotation-y={Math.PI / 2}
          position={[-6, 1, 0]}
          scale={[8, 2, 1]}
        />
        <Lightformer
          form="rect"
          intensity={1.5}
          rotation-y={-Math.PI / 2}
          position={[6, 0, 0]}
          scale={[8, 6, 1]}
        />
        <Lightformer form="ring" color="#8fb4dd" intensity={3} position={[0, -2, -6]} scale={8} />
      </Environment>
    </>
  );
}

const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

function Implant() {
  const parts = useImplantParts();
  const root = useRef<THREE.Group>(null);
  const spin = useRef<THREE.Group>(null);
  const abutment = useRef<THREE.Mesh>(null);
  const crown = useRef<THREE.Mesh>(null);
  const progress = useRef(0);
  const intro = useRef(1);

  useEffect(
    () => () => {
      for (const g of [parts.core, parts.thread, parts.abutment, parts.crown]) g.dispose();
      for (const m of [parts.titanium, parts.polished, parts.ceramic]) m.dispose();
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
        <mesh geometry={parts.core} material={parts.titanium} />
        <mesh geometry={parts.thread} material={parts.titanium} />
        <mesh ref={abutment} geometry={parts.abutment} material={parts.polished} />
        <mesh ref={crown} geometry={parts.crown} material={parts.ceramic} />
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

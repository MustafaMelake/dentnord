"use client";

import { Environment, Lightformer } from "@react-three/drei";

/**
 * Product-photo studio for the reflections, shared by the 3D scenes: soft boxes with dark gaps
 * between them, which is what makes metal read as metal. Built from Lightformers: no HDR download.
 */
export function StudioEnvironment({ resolution = 512 }: { resolution?: number }) {
  return (
    <Environment resolution={resolution} frames={1}>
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
  );
}

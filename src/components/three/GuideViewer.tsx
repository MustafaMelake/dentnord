"use client";

import { Bounds, Center, ContactShadows, Float, OrbitControls, useGLTF } from "@react-three/drei";
import { Canvas, useFrame } from "@react-three/fiber";
import { Component, Suspense, useEffect, useMemo, useRef, type ReactNode } from "react";
import * as THREE from "three";

import { DemoGuide, useGuideMaterials } from "./demo-guide";
import { StudioEnvironment } from "./studio-environment";

// The interactive surgical guide. Client only: load it through <GuideViewerLazy>, never directly.
// - Model: `modelUrl` (public/models/guide.glb, Draco decoders self-hosted in public/draco/), or the
//   demo guide on a jaw model when there is no file or it fails to load. If that fails too, nothing
//   reports ready and the poster stays.
// - Studio lighting is built from Lightformers (no HDR download from a third-party CDN).
// - Drag to orbit, zoom/pan off, slow auto-rotate, subtle tilt toward the cursor, gentle float.
// - `active=false` stops the render loop (off-screen).

/** The real file's own materials are replaced by the resin look. Set true to keep them. */
const KEEP_GLB_MATERIALS = false;
const MODEL_SIZE = 4.6;

export type GuideViewerProps = {
  modelUrl: string | null;
  active: boolean;
  onReady?: () => void;
};

export default function GuideViewer({ modelUrl, active, onReady }: GuideViewerProps) {
  return (
    <Canvas
      dpr={[1, 1.5]}
      frameloop={active ? "always" : "never"}
      shadows={false}
      camera={{ position: [0, 4.3, 8.6], fov: 30 }}
      gl={{
        alpha: true,
        antialias: true,
        powerPreference: "high-performance",
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: 1.05,
      }}
      // OrbitControls sets an inline `touch-action: none`; forcing pan-y lets phones scroll the page
      // past the card with vertical swipes while horizontal drags still rotate the model.
      className="touch-pan-y!"
    >
      <ModelBoundary fallback={null}>
        <Suspense fallback={null}>
          <Scene modelUrl={modelUrl} />
          <Ready onReady={onReady} />
        </Suspense>
      </ModelBoundary>
      <OrbitControls
        makeDefault
        enableZoom={false}
        enablePan={false}
        enableDamping
        autoRotate
        autoRotateSpeed={0.7}
        minPolarAngle={Math.PI * 0.18}
        maxPolarAngle={Math.PI * 0.46}
      />
    </Canvas>
  );
}

function Scene({ modelUrl }: { modelUrl: string | null }) {
  const materials = useGuideMaterials();
  const demo = <DemoGuide materials={materials} />;

  return (
    <>
      <directionalLight position={[4, 7, 5]} intensity={1.3} color="#fff6ea" />
      <StudioEnvironment resolution={256} />

      {/* Bounds frames the model for any canvas aspect ratio (square on phones, wide on desktop). */}
      <Bounds fit clip observe margin={1.12} maxDuration={0}>
        <Tilt>
          <Float
            speed={1.4}
            rotationIntensity={0.08}
            floatIntensity={0.25}
            floatingRange={[-0.08, 0.08]}
          >
            {modelUrl ? (
              <ModelBoundary fallback={demo}>
                <GltfGuide url={modelUrl} resin={materials.resin} />
              </ModelBoundary>
            ) : (
              demo
            )}
          </Float>
        </Tilt>
      </Bounds>

      <ContactShadows
        position={[0, -0.85, 0]}
        opacity={0.35}
        scale={9}
        blur={2.6}
        far={3}
        resolution={512}
        color="#061423"
      />
    </>
  );
}

/** Eases the model toward the cursor (in addition to OrbitControls). */
function Tilt({ children }: { children: ReactNode }) {
  const ref = useRef<THREE.Group>(null);
  useFrame((state, dt) => {
    const g = ref.current;
    if (!g) return;
    g.rotation.x = THREE.MathUtils.damp(g.rotation.x, -state.pointer.y * 0.12, 3, dt);
    g.rotation.z = THREE.MathUtils.damp(g.rotation.z, state.pointer.x * 0.08, 3, dt);
  });
  return <group ref={ref}>{children}</group>;
}

function GltfGuide({ url, resin }: { url: string; resin: THREE.Material }) {
  const { scene } = useGLTF(url, "/draco/");
  const object = useMemo(() => {
    const root = scene.clone(true);
    if (!KEEP_GLB_MATERIALS) {
      root.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).material = resin;
      });
    }
    // Normalise size so any export (mm, m, …) fits the frame.
    const size = new THREE.Box3().setFromObject(root).getSize(new THREE.Vector3());
    root.scale.setScalar(MODEL_SIZE / Math.max(size.x, size.y, size.z, 1e-6));
    return root;
  }, [scene, resin]);

  return (
    <Center>
      <primitive object={object} />
    </Center>
  );
}

/** Shows the fallback if a model fails to load or parse. */
class ModelBoundary extends Component<
  { fallback: ReactNode; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

/** Mounted inside Suspense after the scene: fires once everything has loaded. */
function Ready({ onReady }: { onReady?: () => void }) {
  useEffect(() => {
    onReady?.();
  }, [onReady]);
  return null;
}

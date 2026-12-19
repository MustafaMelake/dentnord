"use client";

import { Bounds, Center, ContactShadows, Float, OrbitControls, useGLTF } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Component, Suspense, useMemo, useRef, type ComponentRef, type ReactNode } from "react";
import * as THREE from "three";

import { DemoGuide, useGuideMaterials, type OnParts } from "./demo-guide";
import { StudioEnvironment } from "./studio-environment";

// The interactive surgical guide. Client only: load it through <GuideViewerLazy>, never directly.
// - Model: `modelUrl` (public/models/guide.glb, Draco decoders self-hosted in public/draco/), or the
//   demo guide on a jaw model when there is no file or it fails to load. If that fails too, nothing
//   reports ready and the poster stays.
// - Studio lighting is built from Lightformers (no HDR download from a third-party CDN).
// - Drag to orbit, zoom/pan off, slow sway around the front view, subtle tilt toward the cursor, gentle float.
// - `active=false` stops the render loop (off-screen).

/** The real file's own materials are replaced by the resin look. Set true to keep them. */
const KEEP_GLB_MATERIALS = false;
const MODEL_SIZE = 4.6;

export type GuideViewerProps = {
  modelUrl: string | null;
  active: boolean;
  onReady?: () => void;
  onParts?: OnParts;
};

export default function GuideViewer({ modelUrl, active, onReady, onParts }: GuideViewerProps) {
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
      // The refraction pass at reduced resolution: it is blurred anyway, and costs the most.
      onCreated={({ gl }) => {
        gl.transmissionResolutionScale = 0.6;
      }}
      // OrbitControls sets an inline `touch-action: none`; forcing pan-y lets phones scroll the page
      // past the card with vertical swipes while horizontal drags still rotate the model.
      className="touch-pan-y!"
    >
      <ModelBoundary fallback={null}>
        <Suspense fallback={null}>
          <Scene modelUrl={modelUrl} onParts={onParts} />
          <Ready onReady={onReady} />
        </Suspense>
      </ModelBoundary>
      <OrbitControls
        makeDefault
        enableZoom={false}
        enablePan={false}
        enableDamping
        minPolarAngle={Math.PI * 0.18}
        maxPolarAngle={Math.PI * 0.46}
      />
      <Sway />
    </Canvas>
  );
}

const SWAY = 0.45; // radians to either side of the front view

/**
 * Turns the model slowly back and forth, so the sleeves and windows stay in view. After a drag it
 * drifts back to the front.
 */
function Sway() {
  const direction = useRef(1);
  const speed = useRef(0);
  useFrame((state, dt) => {
    const controls = state.controls as ComponentRef<typeof OrbitControls> | null;
    if (!controls) return;
    const angle = controls.getAzimuthalAngle();
    if (angle > SWAY) direction.current = 1;
    else if (angle < -SWAY) direction.current = -1;
    // A positive autoRotateSpeed lowers the angle.
    speed.current = THREE.MathUtils.damp(speed.current, direction.current * 0.8, 1.5, dt);
    controls.autoRotate = true;
    controls.autoRotateSpeed = speed.current;
  });
  return null;
}

function Scene({ modelUrl, onParts }: { modelUrl: string | null; onParts?: OnParts }) {
  const materials = useGuideMaterials();
  const wide = useThree((s) => s.size.width > s.size.height * 1.3);
  const demo = <DemoGuide materials={materials} onParts={onParts} />;

  return (
    <>
      <directionalLight position={[4, 7, 5]} intensity={1.3} color="#fff6ea" />
      <StudioEnvironment resolution={256} />
      <ResinBackdrop />

      {/* Bounds frames the model for any canvas aspect ratio (square on phones, wide on desktop). */}
      <Bounds fit clip observe margin={wide ? 0.86 : 1.04} maxDuration={0}>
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

/**
 * What clear resin shows where nothing is behind it. The canvas is transparent, and three.js refracts
 * plain white there, which made the resin glow like paper on the light page. This gives the refraction
 * pass the page's own tone, and draws nothing on the canvas itself.
 */
function ResinBackdrop() {
  return (
    <mesh
      renderOrder={-1}
      onBeforeRender={(gl, _scene, _camera, _geometry, material) => {
        material.colorWrite = gl.getRenderTarget() !== null;
      }}
    >
      <sphereGeometry args={[40, 16, 12]} />
      <meshBasicMaterial color="#c3daf0" side={THREE.BackSide} depthWrite={false} />
    </mesh>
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

/**
 * Mounted inside Suspense after the scene, so everything has loaded. Reports once frames are really
 * being drawn: the loop is paused off-screen, and the poster must stay until there is a picture.
 */
function Ready({ onReady }: { onReady?: () => void }) {
  const frames = useRef(0);
  useFrame(() => {
    if (++frames.current === 3) onReady?.();
  });
  return null;
}

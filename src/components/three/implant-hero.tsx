"use client";

import { useInView } from "motion/react";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

import { usePrefersReducedMotion } from "@/components/motion/use-media-query";
import { cn } from "@/lib/utils";

import { ImplantPoster } from "./implant-poster";

// The hero implant, desktop only (the wrapper is hidden below lg, and three.js never loads there).
// three.js loads code-split and client-only, only after the page has loaded and the visitor first
// moves, so the headline and CTAs (LCP) and hydration never wait for it. Without WebGL or under
// reduced motion the static poster stays. Rendering stops while the hero is off-screen.

const ImplantHeroCanvas = dynamic(() => import("./ImplantHeroCanvas"), { ssr: false });

let webglSupport: boolean | undefined;
function detectWebGL() {
  if (webglSupport === undefined) {
    try {
      const canvas = document.createElement("canvas");
      webglSupport = !!(canvas.getContext("webgl2") ?? canvas.getContext("webgl"));
    } catch {
      webglSupport = false;
    }
  }
  return webglSupport;
}

function useMinWidthLg() {
  return useSyncExternalStore(
    (onChange) => {
      const mql = window.matchMedia("(min-width: 64rem)");
      mql.addEventListener("change", onChange);
      return () => mql.removeEventListener("change", onChange);
    },
    () => window.matchMedia("(min-width: 64rem)").matches,
    () => false,
  );
}

/**
 * True on the visitor's first sign of activity (pointer move, scroll, touch, key) after the page has
 * loaded. three.js (≈240 KB), the WebGL check and the shader compile then never compete with the
 * first paint and hydration. Until then (or for a visitor who never moves) the poster shows.
 */
function useAfterLoadActivity() {
  const [go, setGo] = useState(false);
  useEffect(() => {
    const events = ["pointermove", "scroll", "touchstart", "keydown", "wheel"] as const;
    const fire = () => setGo(true);
    const arm = () => {
      for (const e of events) window.addEventListener(e, fire, { once: true, passive: true });
    };
    if (document.readyState === "complete") arm();
    else window.addEventListener("load", arm, { once: true });
    return () => {
      window.removeEventListener("load", arm);
      for (const e of events) window.removeEventListener(e, fire);
    };
  }, []);
  return go;
}

export function ImplantHero({ className }: { className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const onScreen = useInView(ref, { margin: "80px 0px" });
  const reduce = usePrefersReducedMotion();
  const desktop = useMinWidthLg();
  const active = useAfterLoadActivity();
  // Creating a test WebGL context costs a few ms: only once the visitor is active, on desktop.
  const webgl = desktop && active && !reduce && detectWebGL();
  const [ready, setReady] = useState(false);
  const onReady = useCallback(() => setReady(true), []);

  const live = webgl;

  return (
    <div ref={ref} aria-hidden className={cn("pointer-events-none relative", className)}>
      <div className="absolute inset-0 bg-[radial-gradient(closest-side,rgb(143_180_221/0.28),transparent)]" />
      <ImplantPoster
        className={cn(
          "absolute inset-0 transition-opacity duration-700",
          live && ready ? "opacity-0" : "opacity-100",
        )}
      />
      {live && (
        <div
          className={cn(
            "absolute inset-0 transition-opacity duration-1000",
            ready ? "opacity-100" : "opacity-0",
          )}
        >
          <ImplantHeroCanvas active={onScreen} onReady={onReady} />
        </div>
      )}
    </div>
  );
}

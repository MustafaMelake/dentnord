"use client";

import { useInView } from "motion/react";
import dynamic from "next/dynamic";
import { useCallback, useRef, useState, useSyncExternalStore } from "react";

import { usePrefersReducedMotion } from "@/components/motion/use-media-query";
import { cn } from "@/lib/utils";

import type { GuidePart, OnParts } from "./demo-guide";
import { GuidePoster } from "./guide-poster";

// three.js only loads (code-split, client-only) once the card is near the viewport, and only
// with WebGL and without reduced motion. Otherwise, and while loading, the static poster shows.
// Rendering pauses whenever the card is off-screen.

const GuideViewer = dynamic(() => import("./GuideViewer"), { ssr: false });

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
// Phones: in a row under the model. Larger screens: beside the part they name.
const PARTS = ["sleeve", "window", "resin"] as const;
const LABEL_PLACES: Record<GuidePart, string> = {
  sleeve: "bottom-6 left-4 sm:top-[18%] sm:bottom-auto sm:left-[4%]",
  window: "inset-x-0 bottom-6 mx-auto w-fit sm:right-auto sm:bottom-[20%] sm:left-[7%] sm:mx-0",
  resin: "right-4 bottom-6 sm:top-[12%] sm:right-[4%] sm:bottom-auto",
};

const noop = () => () => {};

export function GuideViewerLazy({
  modelUrl,
  label,
  posterLabel,
  callouts,
  className,
}: {
  modelUrl: string | null;
  /** Accessible name while the interactive model is shown. */
  label: string;
  /** Accessible name for the static poster. */
  posterLabel: string;
  /** Names of the demo guide's parts, joined to the model by lines that follow it. */
  callouts?: Record<GuidePart, string>;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const near = useInView(ref, { once: true, margin: "300px 0px" });
  const onScreen = useInView(ref, { margin: "80px 0px" });
  const reduce = usePrefersReducedMotion();
  const webgl = useSyncExternalStore(noop, detectWebGL, () => false);
  const [ready, setReady] = useState(false);
  const onReady = useCallback(() => setReady(true), []);

  const labels = useRef<Partial<Record<GuidePart, HTMLElement | null>>>({});
  const lines = useRef<Partial<Record<GuidePart, SVGGElement | null>>>({});
  const onParts = useCallback<OnParts>((at) => {
    for (const part of PARTS) {
      const label = labels.current[part];
      const group = lines.current[part];
      if (!label || !group) continue;
      const { x, y } = at[part];
      // From the nearest point of the label's box, a little outside it.
      const gap = 8;
      const left = label.offsetLeft - gap;
      const top = label.offsetTop - gap;
      const fromX = Math.min(Math.max(x, left), left + label.offsetWidth + gap * 2);
      const fromY = Math.min(Math.max(y, top), top + label.offsetHeight + gap * 2);
      const [line, dot] = group.children;
      line?.setAttribute("d", `M${fromX} ${fromY}L${x} ${y}`);
      dot?.setAttribute("transform", `translate(${x} ${y})`);
    }
  }, []);

  const interactive = near && webgl && !reduce;

  return (
    <div
      ref={ref}
      role="img"
      aria-label={interactive ? label : posterLabel}
      className={cn("relative size-full", className)}
    >
      <GuidePoster
        className={cn(
          "absolute inset-0 transition-opacity duration-700",
          interactive && ready ? "opacity-0" : "opacity-100",
        )}
      />
      {interactive && (
        <div
          className={cn(
            "absolute inset-0 cursor-grab transition-opacity duration-700 active:cursor-grabbing",
            ready ? "opacity-100" : "opacity-0",
          )}
        >
          <GuideViewer
            modelUrl={modelUrl}
            active={onScreen}
            onReady={onReady}
            onParts={callouts && onParts}
          />
        </div>
      )}
      {callouts && (
        <div aria-hidden className="pointer-events-none absolute inset-0 text-ink">
          <svg
            className={cn(
              "absolute inset-0 size-full transition-opacity delay-500 duration-700",
              interactive && ready ? "opacity-100" : "opacity-0",
            )}
          >
            {PARTS.map((part) => (
              <g
                key={part}
                ref={(el) => {
                  lines.current[part] = el;
                }}
              >
                <path stroke="currentColor" strokeWidth="1" />
                <circle r="4.5" fill="currentColor" stroke="white" strokeWidth="2" />
              </g>
            ))}
          </svg>
          {PARTS.map((part) => (
            <span
              key={part}
              ref={(el) => {
                labels.current[part] = el;
              }}
              className={cn(
                "absolute w-min text-center text-xs leading-tight font-medium min-[23rem]:text-sm sm:w-auto sm:text-lead sm:whitespace-nowrap",
                LABEL_PLACES[part],
              )}
            >
              {callouts[part]}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

"use client";

import { motion, useScroll, useTransform } from "motion/react";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

// Parallax for a full-bleed layer at the very top of the page (the home hero background): it drifts
// down at a fraction of the scroll speed while the hero scrolls away. Scaled up so edges never show.
// Under reduced motion globals.css pins [data-motion] in place.

export function ScrollDrift({
  children,
  className,
  distance = 160,
}: {
  children: ReactNode;
  className?: string;
  /** Pixels the layer moves over the first viewport of scrolling. */
  distance?: number;
}) {
  const { scrollY } = useScroll();
  const y = useTransform(scrollY, [0, 900], [0, distance], { clamp: true });
  return (
    <motion.div
      data-motion=""
      className={cn("absolute inset-0 scale-110", className)}
      style={{ y }}
    >
      {children}
    </motion.div>
  );
}

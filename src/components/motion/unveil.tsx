"use client";

import { motion } from "motion/react";
import type { ReactNode } from "react";

/** Uncovers its content from top to bottom, once, when scrolled into view. */
export function Unveil({ children, className }: { children: ReactNode; className?: string }) {
  return (
    // The observer watches the outer box: a fully clipped element never counts as in view.
    <motion.div
      className={className}
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, amount: 0.35 }}
    >
      <motion.div
        data-motion=""
        className="size-full"
        variants={{
          hidden: { clipPath: "inset(0% 0% 100% 0%)" },
          visible: {
            clipPath: "inset(0% 0% 0% 0%)",
            transition: { duration: 1.6, ease: [0.65, 0, 0.35, 1] },
          },
        }}
      >
        {children}
      </motion.div>
    </motion.div>
  );
}

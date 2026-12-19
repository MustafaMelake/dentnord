import Image from "next/image";

import { cn } from "@/lib/utils";

// A still of the 3D model itself on a transparent background, with the canvas's framing, so the
// live model fades in over it without a jump.
import poster from "./implant-poster.webp";

/**
 * Static picture of the hero implant (fixture, abutment, crown). Shown while the 3D loads, without
 * WebGL and under reduced motion. Meant for the dark hero.
 */
export function ImplantPoster({ className }: { className?: string }) {
  return (
    <div aria-hidden className={cn("overflow-hidden", className)}>
      {/* Fitted by height like the canvas camera. Lazy: never downloaded where the hero hides it. */}
      <Image
        src={poster}
        alt=""
        sizes="42vw"
        className="absolute top-0 left-1/2 h-full w-auto max-w-none -translate-x-1/2"
      />
    </div>
  );
}

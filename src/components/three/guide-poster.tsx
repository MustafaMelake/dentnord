import Image from "next/image";

// A still of the 3D demo guide itself, on a transparent background.
import poster from "./guide-poster.webp";

/**
 * Static poster of the guide: shown while the 3D viewer loads, without WebGL, and under reduced
 * motion. Meant for the brand-deep card.
 */
export function GuidePoster({ className }: { className?: string }) {
  return (
    <div aria-hidden className={className}>
      <Image
        src={poster}
        alt=""
        sizes="(min-width: 1024px) 50vw, 100vw"
        className="absolute inset-0 size-full object-contain"
      />
    </div>
  );
}

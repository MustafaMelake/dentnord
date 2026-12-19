import Image from "next/image";

// A still of the 3D demo guide itself, on a transparent background.
import poster from "./guide-poster.webp";

/**
 * Static poster of the guide: shown while the 3D viewer loads, without WebGL, and under reduced
 * motion. Wider than a phone screen there, to match the size of the live model; the mask fades the
 * shadow out at the picture's lower edge.
 */
export function GuidePoster({ className }: { className?: string }) {
  return (
    <div aria-hidden className={className}>
      <Image
        src={poster}
        alt=""
        sizes="(min-width: 84rem) 84rem, (min-width: 40rem) 100vw, 124vw"
        className="absolute top-1/2 left-1/2 h-auto w-[124%] max-w-none -translate-1/2 mask-[linear-gradient(to_bottom,black_86%,transparent)] sm:w-full"
      />
    </div>
  );
}

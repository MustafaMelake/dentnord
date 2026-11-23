"use client";

import { Play } from "lucide-react";
import { getImageProps } from "next/image";
import { useRef, useState } from "react";
import { flushSync } from "react-dom";

import { SiteImage } from "@/components/shared/site-image";
import type { PublicImage } from "@/server/queries/media";

// A service's video on the services page. Until the visitor presses play, only the poster (an
// optimised next/image) is on the page: no <video> element, so not a single byte of the video is
// requested and the page loads exactly as fast as with a photo. Pressing play swaps in the native
// <video controls playsInline preload="metadata"> and starts it inside the same click (flushSync), so
// iOS Safari treats it as user-initiated playback with sound. It never autoplays.

export function ServiceVideo({
  src,
  type,
  poster,
  locale,
  sizes,
  playLabel,
  videoLabel,
}: {
  src: string;
  type: string;
  poster: PublicImage | null;
  locale: string;
  sizes: string;
  playLabel: string;
  videoLabel: string;
}) {
  const [active, setActive] = useState(false);
  const ref = useRef<HTMLVideoElement>(null);

  if (active) {
    // The same image as the facade, resized by /_next/image (never the full-size original).
    const posterUrl = poster
      ? getImageProps({
          src: poster.url,
          alt: "",
          width: 1280,
          height: Math.round((1280 * poster.height) / Math.max(poster.width, 1)),
        }).props.src
      : undefined;
    return (
      <video
        ref={ref}
        controls
        playsInline
        preload="metadata"
        poster={posterUrl}
        aria-label={videoLabel}
        data-service-video=""
        className="absolute inset-0 size-full bg-ink object-contain"
      >
        <source src={src} type={type} />
      </video>
    );
  }

  return (
    <button
      type="button"
      aria-label={playLabel}
      data-service-video-play=""
      onClick={() => {
        flushSync(() => setActive(true));
        // Blocked or failed playback just leaves the native controls for the visitor to use.
        ref.current?.play().catch(() => {});
      }}
      className="group absolute inset-0 block size-full cursor-pointer outline-none focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-brand"
    >
      <SiteImage
        image={poster}
        locale={locale}
        sizes={sizes}
        imageClassName="transition-transform duration-700 ease-spring motion-safe:group-hover:scale-[1.02]"
      />
      <span
        aria-hidden
        className="absolute inset-0 bg-linear-to-t from-ink/40 via-ink/0 to-ink/0"
      />
      <span
        aria-hidden
        className="absolute bottom-4 left-4 flex size-14 items-center justify-center rounded-full bg-surface/90 text-ink shadow-sm backdrop-blur-md transition-[background-color,color,transform] duration-300 ease-spring group-hover:bg-brand group-hover:text-white motion-safe:group-hover:scale-105 sm:bottom-5 sm:left-5 sm:size-16"
      >
        <Play className="size-5 translate-x-px fill-current sm:size-6" />
      </span>
    </button>
  );
}

import { cn } from "@/lib/utils";

/**
 * Static drawing of the hero implant (fixture, abutment, crown), leaning like the 3D model. Shown
 * while the 3D loads, without WebGL and under reduced motion. Meant for the dark hero.
 */
export function ImplantPoster({ className }: { className?: string }) {
  const threads = Array.from({ length: 9 }, (_, i) => 222 + i * 13);
  return (
    <div aria-hidden className={cn("flex items-center justify-center", className)}>
      <svg
        viewBox="0 0 200 400"
        className="h-[78%] max-h-[34rem] w-auto rotate-[14deg]"
        fill="none"
      >
        <defs>
          <linearGradient id="implant-metal" x1="0" x2="1">
            <stop offset="0" stopColor="#6f7c8c" />
            <stop offset="0.35" stopColor="#e3e8ee" />
            <stop offset="0.6" stopColor="#aab4c0" />
            <stop offset="1" stopColor="#56626f" />
          </linearGradient>
          <linearGradient id="implant-crown" x1="0" x2="1" y1="0" y2="1">
            <stop offset="0" stopColor="#ffffff" />
            <stop offset="0.6" stopColor="#eceae5" />
            <stop offset="1" stopColor="#c9d3de" />
          </linearGradient>
        </defs>
        {/* Crown, lifted */}
        <path
          d="M52 104 C48 74 56 50 70 46 C80 43 86 52 92 50 C98 47 104 42 112 44 C120 46 124 54 132 50 C144 46 152 70 148 104 C145 124 128 134 100 134 C72 134 55 124 52 104 Z"
          fill="url(#implant-crown)"
        />
        {/* Abutment, lifted */}
        <path d="M84 150 L116 150 L112 196 L88 196 Z" fill="url(#implant-metal)" />
        <path d="M74 196 L126 196 L122 210 L78 210 Z" fill="url(#implant-metal)" />
        {/* Fixture */}
        <path
          d="M76 214 L124 214 L120 332 C118 350 108 362 100 362 C92 362 82 350 80 332 Z"
          fill="url(#implant-metal)"
        />
        {threads.map((y, i) => {
          const inset = (i / threads.length) * 6;
          return (
            <path
              key={y}
              d={`M${70 + inset} ${y + 6} L${130 - inset} ${y - 2}`}
              stroke="#c3ccd6"
              strokeWidth="5"
              strokeLinecap="round"
            />
          );
        })}
      </svg>
    </div>
  );
}

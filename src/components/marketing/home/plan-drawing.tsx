// The closing section's line drawing: a planned implant site in section. Two neighbouring teeth, the
// guide seated on them, the sleeve, the implant on the same axis, bone, gum and the nerve canal.
// The long lines fade out at the edges (mask) instead of being cut. Schematic, drawn here; no measurements on purpose (they would be invented).

const TOOTH =
  "M-62 292C-74 250-70 205-52 186C-38 172-20 182 0 194C20 182 38 172 52 186C70 205 74 250 62 292" +
  "C60 340 56 420 40 478C32 502 20 498 17 474C12 430 8 395 0 392C-8 395-12 430-17 474" +
  "C-20 498-32 502-40 478C-56 420-60 340-62 292Z";

const GUIDE =
  "M40 262C36 200 50 152 92 150C150 146 205 158 236 150C250 146 262 128 272 128H368" +
  "C378 128 390 146 404 150C435 158 490 146 548 150C590 152 604 200 600 262H588" +
  "C592 215 586 190 568 178C550 164 532 174 510 186C488 174 470 164 452 178" +
  "C436 192 432 235 438 268H202C208 235 204 192 188 178C170 164 152 174 130 186" +
  "C108 174 90 164 72 178C54 190 48 215 52 262Z";

/** Implant outline: a collar, then a thread that narrows toward a rounded apex. */
function implantPath() {
  const [axis, top, threads, pitch] = [320, 356, 12, 14];
  const right: [number, number][] = [
    [30, top],
    [30, top + 12],
  ];
  for (let i = 0; i < threads; i++) {
    const y = top + 14 + i * pitch;
    const core = 25 - i * 0.95;
    right.push([core, y], [core + 6, y + 6], [core + 6, y + 9]);
  }
  right.push([11, top + 14 + threads * pitch], [6, top + 20 + threads * pitch]);
  const left = right.map(([r, y]) => [-r, y] as const).reverse();
  return `M${[...right, ...left].map(([r, y]) => `${(axis + r).toFixed(1)} ${y}`).join("L")}Z`;
}

const IMPLANT = implantPath();

export function PlanDrawing({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="-60 -10 760 690"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinejoin="round"
      strokeLinecap="round"
      className={className}
    >
      {/* Nerve canal */}
      <g strokeOpacity="0.3">
        <path d="M-60 584C150 622 470 622 700 576" />
        <path d="M-60 614C150 652 470 652 700 606" />
      </g>
      {/* Bone, gum */}
      <path
        strokeOpacity="0.45"
        d="M-60 356C0 336 40 336 68 344M192 344C226 356 270 356 290 356M350 356C370 356 414 356 448 344M572 344C600 336 640 336 700 356"
      />
      <path
        strokeOpacity="0.3"
        d="M-60 308C0 284 44 284 68 296M192 296C226 322 280 326 320 326C360 326 414 322 448 296M572 296C596 284 640 284 700 308"
      />
      {/* Neighbouring teeth */}
      <g strokeOpacity="0.55" fill="currentColor" fillOpacity="0.04">
        <path d={TOOTH} transform="translate(130)" />
        <path d={TOOTH} transform="translate(510)" />
      </g>
      {/* Guide */}
      <path d={GUIDE} fill="currentColor" fillOpacity="0.1" strokeOpacity="0.9" />
      {/* Planned axis */}
      <path d="M320 -10V680" strokeDasharray="22 7 3 7" strokeOpacity="0.8" />
      {/* Sleeve and implant share the axis */}
      <g fill="currentColor">
        <path d="M268 112H296V236H284V122H268ZM372 112H344V236H356V122H372Z" fillOpacity="0.85" />
        <path d={IMPLANT} fillOpacity="0.16" />
      </g>
    </svg>
  );
}

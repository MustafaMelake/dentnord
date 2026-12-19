// The closing section's line drawing: a stretch of lower jaw in section, with a planned implant in the
// gap. Two premolars, two molars, the guide seated across all four, the sleeve and the implant on one
// axis, gum, bone and the nerve canal. The long lines fade out at the edges (mask) instead of being
// cut. Schematic, drawn here; no measurements on purpose (they would be invented).

const PREMOLAR =
  "M-42 300C-52 275-62 250-58 224C-54 196-30 184 0 180C30 184 54 196 58 224C62 250 52 275 42 300" +
  "C40 360 30 420 14 466C8 482-8 482-14 466C-30 420-40 360-42 300Z";

const MOLAR =
  "M-80 300C-92 275-102 250-98 222C-95 196-74 184-50 188C-32 191-16 204 0 206" +
  "C16 204 32 191 50 188C74 184 95 196 98 222C102 250 92 275 80 300" +
  "C82 345 92 400 80 450C73 476 54 476 47 452C38 416 28 372 0 366" +
  "C-28 372-38 416-47 452C-54 476-73 476-80 450C-92 400-82 345-80 300Z";

const TEETH = [
  { d: PREMOLAR, x: 120 },
  { d: PREMOLAR, x: 245 },
  { d: MOLAR, x: 620 },
  { d: MOLAR, x: 835 },
];

const AXIS = 410;

/** Outer surface left to right, then the fitting surface back over the teeth. */
const GUIDE =
  "M44 268C36 212 50 160 100 155C150 150 200 160 248 154C296 148 318 146 340 136" +
  "C352 130 354 122 366 122H454C466 122 468 130 480 136C512 152 562 164 620 162" +
  "C690 160 765 168 835 162C905 157 952 172 954 222C955 242 951 256 946 268H930" +
  "C940 245 944 235 941 220C936 186 910 177 885 180C866 183 850 197 835 199" +
  "C820 197 804 183 785 180C762 177 744 188 734 202C730 207 725 207 721 202" +
  "C711 188 693 177 670 180C651 183 635 197 620 199C605 197 589 183 570 180" +
  "C540 176 518 190 514 220C512 240 516 256 522 272H300C308 252 314 240 311 222" +
  "C306 190 280 176 245 172C222 175 203 182 189 196C185 200 180 200 176 196" +
  "C162 182 143 175 120 172C85 176 59 190 54 224C52 240 55 255 60 268Z";

/** Implant outline: a collar, then a thread that narrows toward a rounded apex. */
function implantPath() {
  const [top, threads, pitch] = [330, 10, 14];
  const right: [number, number][] = [
    [35, top],
    [35, top + 12],
  ];
  for (let i = 0; i < threads; i++) {
    const y = top + 14 + i * pitch;
    const core = 29 - i * 1.1;
    right.push([core, y], [core + 7, y + 6], [core + 7, y + 9]);
  }
  right.push([15, top + 14 + threads * pitch], [8, top + 21 + threads * pitch]);
  const left = right.map(([r, y]) => [-r, y] as const).reverse();
  return `M${[...right, ...left].map(([r, y]) => `${(AXIS + r).toFixed(1)} ${y}`).join("L")}Z`;
}

const IMPLANT = implantPath();

export function PlanDrawing({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="-60 20 1120 600"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinejoin="round"
      strokeLinecap="round"
      className={className}
    >
      {/* Nerve canal */}
      <g strokeOpacity="0.35">
        <path d="M-60 556C200 590 560 566 1060 512" />
        <path d="M-60 586C200 620 560 596 1060 542" />
      </g>
      {/* Gum, bone */}
      <path
        strokeOpacity="0.4"
        d="M-60 306C-10 290 40 284 75 290M165 290C176 278 190 278 201 290M290 290C330 312 370 316 410 316C455 316 505 312 538 290M702 290C716 276 740 276 753 290M917 290C950 284 1000 290 1060 306"
      />
      <path
        strokeOpacity="0.6"
        d="M-60 340C-10 326 40 322 79 328M161 328C176 320 190 320 204 328M286 328C320 332 350 330 375 330M445 330C480 330 510 332 540 328M701 328C716 318 740 318 754 328M916 328C950 322 1000 326 1060 340"
      />
      <g strokeOpacity="0.65" fill="currentColor" fillOpacity="0.05">
        {TEETH.map(({ d, x }) => (
          <path key={x} d={d} transform={`translate(${x})`} />
        ))}
      </g>
      <path d={GUIDE} fill="currentColor" fillOpacity="0.14" />
      {/* Planned axis, shared by the sleeve and the implant */}
      <path d={`M${AXIS} 20V620`} strokeDasharray="22 8 3 8" strokeOpacity="0.8" />
      <g fill="currentColor">
        <path d="M358 106H384V244H374V116H358ZM462 106H436V244H446V116H462Z" fillOpacity="0.85" />
        <path d={IMPLANT} fillOpacity="0.2" />
      </g>
    </svg>
  );
}

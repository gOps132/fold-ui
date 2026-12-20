import { Ribbon, strokes } from "./ribbon";

const clamp = (t: number) => Math.max(0, Math.min(t, 1));
const ease = (t: number) => (1 - Math.cos(Math.PI * clamp(t))) / 2;
const ink = "#141924";
const tone = (v: number) => `rgb(${v},${v + 3},${v + 9})`;

function Hinge({ id, t }: { id: string; t: number }) {
  const angle = (1 - ease(t)) * 1.54;
  const scale = Math.cos(angle);
  const tilt = Math.sin(angle) * 0.19;
  return [-1, 1].map((side) => (
    <g
      key={side}
      transform={`translate(0 50) matrix(1 0 ${tilt * side} ${scale} 0 0) translate(0 -50)`}
    >
      <svg
        y={side < 0 ? 0 : 50}
        width="100"
        height="50"
        viewBox={`0 ${side < 0 ? 0 : 50} 100 50`}
        overflow="hidden"
      >
        <rect
          width="100"
          height="100"
          fill={tone(side < 0 ? 238 : 214 - tilt * 500)}
        />
        <use href={`#${id}`} fill={side < 0 ? ink : "#313849"} />
      </svg>
    </g>
  ));
}

function Accordion({ width, t }: { width: number; t: number }) {
  const count = Math.max(6, Math.round(width / 85) * 2);
  const w = width / count;
  const angle = 1.49 * (1 - ease(t));
  const scale = Math.cos(angle);
  const slope = Math.sin(angle) * 0.42;
  return Array.from({ length: count }, (_, i) => {
    const side = i % 2 ? -1 : 1;
    const x = width / 2 + (i * w - width / 2) * scale;
    return (
      <g
        key={i}
        transform={`matrix(${scale} ${slope * side} 0 1 ${x} ${(-side * w * slope) / 2})`}
      >
        <rect
          width={w + 0.25}
          height="100"
          fill={tone(side > 0 ? 237 : 208 - slope * 205)}
        />
        <svg
          width={w}
          height="100"
          viewBox={`${i * w} 0 ${w} 100`}
          overflow="hidden"
        >
          <use href="#word" fill={side > 0 ? ink : "#343b49"} />
        </svg>
      </g>
    );
  });
}

function Cut({ id, t }: { id: string; t: number }) {
  const angle = Math.PI * (ease(t / 0.35) - ease((t - 0.51) / 0.49));
  const cut = clamp((t - 0.35) / 0.16);
  return (
    <>
      <defs>
        <mask id={`cut-${id}`}>
          <rect width="100" height="100" fill="white" />
          <svg width="100" height={100 * cut} overflow="hidden">
            <use
              href={`#${id}`}
              fill="black"
              style={{ filter: "brightness(0)" }}
            />
          </svg>
        </mask>
      </defs>
      {[0, 1].map((side) => (
        <g
          key={side}
          transform={
            side
              ? `translate(50 0) matrix(${Math.cos(angle)} ${-0.26 * Math.sin(angle)} 0 1 0 0) translate(-50 0)`
              : undefined
          }
        >
          <g mask={`url(#cut-${id})`}>
            <rect
              x={side * 50}
              width="50"
              height="100"
              fill={
                side ? `rgb(38,${68 + Math.sin(angle) * 45},218)` : "#192f99"
              }
            />
          </g>
        </g>
      ))}
      {cut > 0 && cut < 1 && (
        <path d={`M-3 ${100 * cut}h56`} stroke={ink} strokeWidth="2" />
      )}
    </>
  );
}

// A regular triangular mesh clips the font's silhouette. Neighbouring faces
// share displaced vertices so the projected surface stays connected.
function Facets({ id, t }: { id: string; t: number }) {
  const step = 25;
  const point = (x: number, y: number) => {
    const fold = 1 - ease(t * 1.25 - x / 400);
    const a = (x + y) % 50 ? 1 : -1;
    return [
      x + (50 - x + a * 11) * fold,
      y + ((50 - y) * 0.45 + a * 14) * fold,
    ];
  };
  return Array.from({ length: 32 }, (_, i) => {
    const d = i % 2 ? -step : step;
    const x = ((Math.floor(i / 2) % 4) + (i % 2)) * step;
    const y = (Math.floor(i / 8) + (i % 2)) * step;
    const [u, v] = point(x, y);
    const [r, s] = point(x + d, y);
    const [p, q] = point(x, y + d);
    const matrix = [(r - u) / d, (s - v) / d, (p - u) / d, (q - v) / d, u, v];
    const clip = `face-${id}-${i}`;
    return (
      <g key={i} transform={`matrix(${matrix.join(" ")})`}>
        <clipPath id={clip}>
          <path d={`M0 0H${d}L0 ${d}Z`} />
        </clipPath>
        <g clipPath={`url(#${clip})`}>
          <use
            href={`#${id}`}
            x={-x}
            y={-y}
            fill={tone(19 + ((i * 37 + Math.floor(i / 8) * 17) % 111))}
          />
        </g>
      </g>
    );
  });
}

export function Paper({
  letters,
  mode,
  t,
}: {
  letters: string[];
  mode: number;
  t: number;
}) {
  const width = Math.max(100, letters.length * 104 - 4);
  return (
    <svg
      aria-hidden="true"
      viewBox={`-12 -24 ${width + 24} 148`}
      fontFamily="Arial, sans-serif"
      fontSize="88"
      fontWeight="900"
      textAnchor="middle"
    >
      <defs>
        {letters.map((letter, i) => (
          <text
            key={i}
            id={`glyph-${i}`}
            x="50"
            y="81"
            fontSize={/^[ -~]$/.test(letter) ? 88 : 70}
            xmlSpace="preserve"
          >
            {letter}
          </text>
        ))}
        <text
          id="word"
          x={width / 2}
          y="81"
          textLength={width * 0.88}
          lengthAdjust="spacingAndGlyphs"
          xmlSpace="preserve"
        >
          {letters.join("")}
        </text>
      </defs>
      {mode === 1 ? (
        <Accordion width={width} t={t} />
      ) : (
        letters.map((letter, i) => {
          const local = clamp(
            t * 1.55 - (0.55 * i) / Math.max(1, letters.length - 1),
          );
          const id = `glyph-${i}`;
          const key = letter.toUpperCase();
          return (
            <g key={i} transform={`translate(${i * 104} 0)`}>
              {mode === 4 ? (
                <Facets id={id} t={local} />
              ) : mode === 3 ? (
                <Cut id={id} t={local} />
              ) : mode === 2 && strokes[key] ? (
                <Ribbon path={strokes[key]} t={local} />
              ) : (
                <Hinge id={id} t={local} />
              )}
            </g>
          );
        })
      )}
    </svg>
  );
}

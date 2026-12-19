// Pairs of digits are x,y waypoints on a ten-unit drafting grid.
export const strokes: Record<string, string> = {
  A: "29 23 41 61 83 89 85 25",
  B: "25 65 87 69 29 21 61 83 65",
  C: "81 41 23 27 49 89",
  D: "21 61 83 87 69 29 21",
  E: "81 21 25 75 25 29 89",
  F: "81 21 29 25 75",
  G: "81 41 23 27 49 89 85 55",
  H: "21 29 25 85 81 89",
  I: "21 81 51 59 29 89",
  J: "41 81 87 69 49 27",
  K: "21 29 25 45 81 45 89",
  L: "21 29 89",
  M: "19 11 55 91 99",
  N: "19 11 99 91",
  O: "41 61 83 87 69 49 27 23 41",
  P: "29 21 61 83 65 25",
  Q: "41 61 83 86 68 48 26 23 41 23 26 48 68 56 89",
  R: "29 21 61 83 65 25 45 89",
  S: "81 41 23 45 65 87 69 29",
  T: "11 91 51 59",
  U: "21 27 49 69 87 81",
  V: "11 15 59 95 91",
  W: "11 19 55 99 91",
  X: "11 99 55 91 19",
  Y: "11 55 91 55 59",
  Z: "11 91 19 99",
  0: "41 61 83 87 69 49 27 23 41 23 27 83",
  1: "33 51 59 29 89",
  2: "23 41 61 83 29 89",
  3: "21 81 45 65 87 69 29",
  4: "61 25 85 75 71 79",
  5: "81 21 25 65 87 69 29",
  6: "81 41 23 27 49 69 87 65 25",
  7: "11 91 55 59",
  8: "45 23 41 61 83 65 45 27 49 69 87 65",
  9: "85 45 23 41 61 83 87 69 29",
};

export function Ribbon({ path, t }: { path: string; t: number }) {
  const points = path.split(" ").map((pair) => [+pair[0] * 10, +pair[1] * 10]);
  return points.slice(1).map(([x, y], i) => {
    const [a, b] = points[i];
    const length = Math.hypot(x - a, y - b);
    const angle = (Math.atan2(y - b, x - a) * 180) / Math.PI;
    const progress = Math.min(1, Math.max(0, t * (points.length - 1) - i));
    if (!progress) return null;
    const extent = length * Math.sin((progress * Math.PI) / 2);
    const shade = 28 + ((i * 23) % 65);
    return (
      <g key={i} transform={`translate(${a} ${b}) rotate(${angle})`}>
        <path
          d={`M-7 -7 H${extent + 7} V7 H-7Z`}
          fill={`rgb(${shade},${shade + 5},${shade + 17})`}
        />
        {i > 0 && <path d="M-7 -7H7L-7 7Z" fill="#101421" />}
        {progress < 1 && (
          <path d={`M${extent + 7} -7 l-14 14 v-14Z`} fill="#2344d5" />
        )}
      </g>
    );
  });
}

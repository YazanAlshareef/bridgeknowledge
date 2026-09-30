import { cn } from "@/lib/cn";

/** The SVG coordinate space for each shape. Drawn once, scaled to the box. */
const VIEW = {
  tile: { width: 400, height: 300 },
  banner: { width: 840, height: 360 },
  /** The homepage hero: a wide, short band, cropped to fill. */
  hero: { width: 1440, height: 640 },
} as const;

export type ContourVariant = keyof typeof VIEW;

/** FNV-1a: a small, stable string hash. */
function hashSeed(seed: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** mulberry32: a seeded PRNG. Same seed, same sequence, on server and client. */
function random(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const fmt = (n: number) => n.toFixed(1);

/**
 * A smooth closed curve through `points` (Catmull-Rom converted to cubic
 * Béziers), so the contour has no corners.
 */
function closedPath(points: ReadonlyArray<readonly [number, number]>): string {
  const n = points.length;
  let d = `M${fmt(points[0]![0])} ${fmt(points[0]![1])}`;
  for (let i = 0; i < n; i++) {
    const p0 = points[(i - 1 + n) % n]!;
    const p1 = points[i]!;
    const p2 = points[(i + 1) % n]!;
    const p3 = points[(i + 2) % n]!;
    const c1x = p1[0] + (p2[0] - p0[0]) / 6;
    const c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6;
    const c2y = p2[1] - (p3[1] - p1[1]) / 6;
    d += `C${fmt(c1x)} ${fmt(c1y)} ${fmt(c2x)} ${fmt(c2y)} ${fmt(p2[0])} ${fmt(p2[1])}`;
  }
  return `${d}Z`;
}

/**
 * Topographic contours from a seed: several nested, wobbling rings around
 * two "peaks" placed by the seed. Each ring's radius is the same base shape
 * scaled up with a little fresh noise, so the rings nest like a real map
 * without crossing. Pure function of `(seed, variant)`: no Math.random, no
 * clock, so the server and the client render identical markup.
 */
export function contourPaths(
  seed: string,
  variant: ContourVariant,
): Array<{ d: string; strong: boolean }> {
  const { width, height } = VIEW[variant];
  const rand = random(hashSeed(seed));
  const paths: Array<{ d: string; strong: boolean }> = [];

  const peaks = [
    {
      cx: width * (0.6 + rand() * 0.3),
      cy: height * (0.12 + rand() * 0.3),
      rings: 7,
    },
    {
      cx: width * (0.25 + rand() * 0.25),
      cy: height * (0.05 + rand() * 0.25),
      rings: 4,
    },
  ];
  const step = Math.min(width, height) * 0.075;
  const samples = 14;

  for (const peak of peaks) {
    // One base wobble per peak, shared by its rings so they nest.
    const wobble = Array.from({ length: samples }, () => 0.75 + rand() * 0.5);
    const phase = rand() * Math.PI * 2;
    for (let ring = 1; ring <= peak.rings; ring++) {
      const points = wobble.map((w, i) => {
        const angle = phase + (i / samples) * Math.PI * 2;
        const radius = ring * step * w * (1 + (rand() - 0.5) * 0.12);
        return [
          peak.cx + Math.cos(angle) * radius * 1.35,
          peak.cy + Math.sin(angle) * radius,
        ] as const;
      });
      paths.push({ d: closedPath(points), strong: ring % 3 === 0 });
    }
  }
  return paths;
}

/**
 * The topographic contour drawing on its own, for anything that sits on an ink
 * band: a CityCard, the homepage hero. It is decorative (`aria-hidden`), has
 * no raster image and is a pure function of `(seed, variant)`, so the server
 * and the client render the same markup.
 *
 * It fills its positioned parent (`absolute inset-0`) and sits behind the
 * content (`-z-10`), so the parent needs `relative isolate`. It mirrors in
 * RTL so the busy side moves with the reading direction. The strokes use the
 * band tokens, so it is only for a dark surface.
 */
export function ContourPattern({
  seed,
  variant,
  className,
}: {
  seed: string;
  variant: ContourVariant;
  className?: string;
}) {
  const { width, height } = VIEW[variant];
  const paths = contourPaths(seed, variant);

  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="xMidYMid slice"
      className={cn(
        "absolute inset-0 -z-10 size-full rtl:-scale-x-100",
        className,
      )}
      fill="none"
    >
      {paths.map((path, index) => (
        <path
          key={index}
          d={path.d}
          strokeWidth={1.25}
          className={cn(
            "[vector-effect:non-scaling-stroke]",
            path.strong ? "stroke-band-muted/30" : "stroke-band-line",
          )}
        />
      ))}
    </svg>
  );
}

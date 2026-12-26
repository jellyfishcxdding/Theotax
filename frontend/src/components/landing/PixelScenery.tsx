/** Decorative pixel sun + city skyline for the sunset hero. Pure SVG, crisp edges. */

const SUN_RADIUS = 9;
const SUN_ROWS = Array.from({ length: SUN_RADIUS * 2 }, (_, i) => {
  const y = i - SUN_RADIUS + 0.5;
  const half = Math.round(Math.sqrt(SUN_RADIUS * SUN_RADIUS - y * y));
  return { y: i, x: SUN_RADIUS - half, w: half * 2 };
});

export function PixelSun({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox={`0 0 ${SUN_RADIUS * 2} ${SUN_RADIUS * 2}`}
      shapeRendering="crispEdges"
      className={className}
      aria-hidden="true"
    >
      {SUN_ROWS.map((row) => (
        <rect key={row.y} x={row.x} y={row.y} width={row.w} height={1} fill="#FAF7F0" opacity={0.85} />
      ))}
    </svg>
  );
}

// x, width, height on a 160-unit-wide, 40-unit-tall canvas
const BUILDINGS: Array<[number, number, number]> = [
  [0, 10, 14], [10, 7, 22], [17, 12, 17], [29, 6, 27], [35, 14, 12],
  [49, 9, 24], [58, 16, 31], [74, 8, 19], [82, 11, 26], [93, 6, 15],
  [99, 14, 34], [113, 9, 21], [122, 12, 28], [134, 7, 16], [141, 11, 24],
  [152, 8, 18],
];

const SKY_H = 40;

export function PixelSkyline({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox={`0 0 160 ${SKY_H}`}
      preserveAspectRatio="none"
      shapeRendering="crispEdges"
      className={className}
      aria-hidden="true"
    >
      {BUILDINGS.map(([x, w, h]) => (
        <g key={x}>
          <rect x={x} y={SKY_H - h} width={w} height={h} fill="#1C1917" />
          {/* lit windows */}
          {Array.from({ length: Math.floor((h - 4) / 4) }, (_, row) =>
            Array.from({ length: Math.floor((w - 2) / 3) }, (_, col) =>
              (row + col + x) % 3 === 0 ? (
                <rect
                  key={`${row}-${col}`}
                  x={x + 1.5 + col * 3}
                  y={SKY_H - h + 2 + row * 4}
                  width={1}
                  height={1.5}
                  fill="#F6C270"
                />
              ) : null,
            ),
          )}
        </g>
      ))}
    </svg>
  );
}

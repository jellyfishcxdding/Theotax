/** Cozy inline SVG pixel-art portrait for Mahasiswa POV (Harvest Moon style). */
export default function StudentPortrait({
  mood,
  className = '',
}: {
  mood: number;
  className?: string;
}) {
  const isStressed = mood < 40;
  const isHappy = mood >= 70;

  return (
    <div
      className={`flex h-16 w-16 shrink-0 items-center justify-center border-2 border-[#2C221E] bg-[#E8D8B9] shadow-[2px_2px_0px_#2C221E] sm:h-[72px] sm:w-[72px] ${className}`.trim()}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 16 16"
        className="h-full w-full"
        shapeRendering="crispEdges"
      >
        {/* Warm sunlit backdrop */}
        <rect x="0" y="0" width="16" height="16" fill="#F2E4C8" />
        <rect x="0" y="12" width="16" height="4" fill="#E0CAA0" />

        {/* Hair back */}
        <rect x="4" y="2" width="8" height="7" fill="#2C221E" />
        <rect x="3" y="4" width="10" height="5" fill="#2C221E" />
        <rect x="3" y="8" width="2" height="3" fill="#2C221E" />
        <rect x="11" y="8" width="2" height="3" fill="#2C221E" />

        {/* Shirt / almamater jacket */}
        <rect x="3" y="12" width="10" height="4" fill="#D94E34" />
        <rect x="6" y="12" width="4" height="4" fill="#FAF7F0" />
        <rect x="5" y="11" width="6" height="2" fill="#E5B991" />

        {/* Face */}
        <rect x="5" y="5" width="6" height="6" fill="#F3CCA8" />
        <rect x="4" y="6" width="1" height="3" fill="#F3CCA8" />
        <rect x="11" y="6" width="1" height="3" fill="#F3CCA8" />

        {/* Bangs */}
        <rect x="4" y="3" width="8" height="2" fill="#3B2E29" />
        <rect x="5" y="5" width="2" height="1" fill="#3B2E29" />
        <rect x="10" y="5" width="1" height="1" fill="#3B2E29" />

        {/* Eyes */}
        <rect x="6" y="7" width="1" height="2" fill="#2C221E" />
        <rect x="9" y="7" width="1" height="2" fill="#2C221E" />

        {/* Cheeks */}
        <rect x="5" y="9" width="1" height="1" fill="#E89A84" />
        <rect x="10" y="9" width="1" height="1" fill="#E89A84" />

        {/* Mouth reactive to well-being */}
        {isHappy ? (
          <>
            <rect x="7" y="10" width="2" height="1" fill="#8E3B2E" />
            <rect x="6" y="9" width="1" height="1" fill="#8E3B2E" opacity="0.2" />
          </>
        ) : isStressed ? (
          <rect x="7" y="10" width="2" height="1" fill="#2C221E" />
        ) : (
          <rect x="7" y="9.8" width="2" height="0.8" fill="#8E3B2E" />
        )}

        {/* Tiny sweat drop if stressed */}
        {isStressed && <rect x="12" y="5" width="1" height="2" fill="#6EAEC4" />}
      </svg>
    </div>
  );
}

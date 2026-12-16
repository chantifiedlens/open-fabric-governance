/**
 * The Open Fabric Governance mark: a catalogue card with three entries.
 * Decorative — always pair it with the product name in text. The caller sets
 * the size and the colour through `className`.
 */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      <rect
        x="2.75"
        y="2.75"
        width="18.5"
        height="18.5"
        rx="4.25"
        stroke="currentColor"
        strokeWidth="1.5"
      />
      <rect x="6.5" y="7" width="11" height="2" rx="1" fill="currentColor" />
      <rect x="6.5" y="11" width="8" height="2" rx="1" fill="currentColor" />
      <rect x="6.5" y="15" width="5" height="2" rx="1" fill="currentColor" />
      <circle cx="16.25" cy="16" r="1.5" fill="currentColor" />
    </svg>
  );
}

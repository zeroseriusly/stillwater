export function BrandMark({ size = 26 }: { size?: number }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      width={size}
      height={size}
      aria-hidden="true"
      className="brand-logo"
      style={{ width: size, height: size, flexShrink: 0 }}
    >
      <circle cx="32" cy="32" r="26" fill="none" stroke="var(--accent)" strokeWidth="2.5" opacity="0.28" />
      <circle cx="32" cy="32" r="17" fill="none" stroke="var(--accent)" strokeWidth="3" opacity="0.58" />
      <circle cx="32" cy="32" r="8.5" fill="none" stroke="var(--accent)" strokeWidth="3.5" opacity="0.95" />
      <circle cx="32" cy="32" r="2.8" fill="var(--accent-warm)" />
    </svg>
  );
}

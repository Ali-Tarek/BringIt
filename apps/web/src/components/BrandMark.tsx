type BrandMarkProps = {
  className?: string;
};

export function BrandMark({ className }: BrandMarkProps) {
  return (
    <svg
      className={className}
      viewBox="0 0 40 40"
      fill="none"
      aria-hidden="true"
    >
      <rect width="40" height="40" rx="12" className="fill-primary" />
      <path
        d="M8 26c6-1 9-8 12-8s5 6 12 5"
        className="stroke-warm"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeDasharray="3 3.5"
      />
      <circle cx="9" cy="25.5" r="2.4" className="fill-white" />
      <circle cx="31" cy="23.5" r="2.4" className="fill-warm" />
    </svg>
  );
}

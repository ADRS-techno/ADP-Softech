type BrandMarkProps = {
  className?: string;
};

export function BrandMark({
  className = "h-10 w-10 rounded-xl p-1.5 shadow-md",
}: BrandMarkProps) {
  return (
    <div
      className={`relative flex shrink-0 items-center justify-center bg-gradient-to-br from-[#14B8C4] via-[oklch(39.8%_0.07_227.392)] to-[#07394B] ${className}`}
    >
      <svg
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="h-full w-full"
        aria-hidden="true"
      >
        {/* Stylized Modern 'A' Mark */}
        <path
          d="M6 24L16 6L26 24"
          stroke="white"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M10 18H22"
          stroke="#14B8C4"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        <path
          d="M16 6L20 18H12L16 6Z"
          fill="#DCEFF5"
          fillOpacity="0.4"
        />
      </svg>
    </div>
  );
}

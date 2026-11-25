type DiamondLogoProps = {
  className?: string;
};

export function DiamondLogo({ className = "" }: DiamondLogoProps) {
  return (
    <svg
      viewBox="0 0 64 56"
      aria-hidden="true"
      className={className}
      fill="none"
      focusable="false"
    >
      <defs>
        <linearGradient
          id="diamond-brand-gradient"
          gradientUnits="userSpaceOnUse"
          x1="0"
          y1="0"
          x2="64"
          y2="56"
        >
          <stop stopColor="var(--g1)" />
          <stop offset="0.55" stopColor="var(--g2)" />
          <stop offset="1" stopColor="var(--g3)" />
        </linearGradient>
      </defs>
      <path d="M16 4h32l14 16-30 32L2 20z" fill="url(#diamond-brand-gradient)" />
      <path
        d="M2 20h60M22 20l10 32 10-32M16 4l6 16 10-16 10 16 6-16"
        stroke="#07070a"
        strokeOpacity=".5"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

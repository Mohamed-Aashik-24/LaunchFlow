interface LaunchFlowLogoProps {
  size?: number;
  className?: string;
  showGlow?: boolean;
}

export default function LaunchFlowLogo({
  size = 48,
  className = '',
  showGlow = true,
}: LaunchFlowLogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`shrink-0 select-none ${className}`}
      style={
        showGlow
          ? { filter: 'drop-shadow(0 4px 14px var(--accent-glow))' }
          : undefined
      }
      aria-hidden="true"
    >
      <defs>
        {/* Background Gradient */}
        <linearGradient id="lf-bg" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#1E2333" />
          <stop offset="50%" stopColor="#131722" />
          <stop offset="100%" stopColor="#0B0D13" />
        </linearGradient>

        {/* Border Glow Gradient */}
        <linearGradient id="lf-border" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#A78BFA" stopOpacity="0.8" />
          <stop offset="50%" stopColor="#7C5CFC" stopOpacity="0.4" />
          <stop offset="100%" stopColor="#38BDF8" stopOpacity="0.6" />
        </linearGradient>

        {/* Flow Trail Gradient 1 (Purple to Violet) */}
        <linearGradient id="lf-flow1" x1="0%" y1="100%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#7C5CFC" stopOpacity="0" />
          <stop offset="40%" stopColor="#7C5CFC" stopOpacity="0.85" />
          <stop offset="100%" stopColor="#C084FC" />
        </linearGradient>

        {/* Flow Trail Gradient 2 (Cyan to Indigo) */}
        <linearGradient id="lf-flow2" x1="0%" y1="100%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#38BDF8" stopOpacity="0" />
          <stop offset="50%" stopColor="#38BDF8" stopOpacity="0.75" />
          <stop offset="100%" stopColor="#818CF8" />
        </linearGradient>

        {/* Rocket Body Gradient */}
        <linearGradient id="lf-rocket" x1="0%" y1="100%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#DDD6FE" />
          <stop offset="50%" stopColor="#F5F3FF" />
          <stop offset="100%" stopColor="#FFFFFF" />
        </linearGradient>

        {/* Rocket Wing Gradient */}
        <linearGradient id="lf-wing" x1="0%" y1="100%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#5B21B6" />
          <stop offset="100%" stopColor="#7C5CFC" />
        </linearGradient>

        {/* Thruster Flame Gradient */}
        <linearGradient id="lf-flame" x1="100%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#FDE047" />
          <stop offset="40%" stopColor="#F97316" />
          <stop offset="75%" stopColor="#EF4444" />
          <stop offset="100%" stopColor="#7C5CFC" stopOpacity="0" />
        </linearGradient>

        {/* Inner Core Flame */}
        <linearGradient id="lf-coreflame" x1="100%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="50%" stopColor="#FEF08A" />
          <stop offset="100%" stopColor="#F59E0B" stopOpacity="0" />
        </linearGradient>

        {/* Subtle Glow Filter */}
        <filter id="lf-glow" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="2" result="blur" />
          <feComposite in="SourceGraphic" in2="blur" operator="over" />
        </filter>
      </defs>

      {/* Base Squircle Container */}
      <rect x="3" y="3" width="94" height="94" rx="24" fill="url(#lf-bg)" />
      <rect x="3" y="3" width="94" height="94" rx="24" stroke="url(#lf-border)" strokeWidth="1.5" />

      {/* Flow Trails (Visualising "Flow" in LaunchFlow) */}
      <path
        d="M 12 76 C 24 82, 38 78, 48 64 C 56 52, 62 44, 76 34"
        stroke="url(#lf-flow1)"
        strokeWidth="3.2"
        strokeLinecap="round"
        fill="none"
        filter="url(#lf-glow)"
      />
      <path
        d="M 18 84 C 30 86, 44 76, 52 60 C 60 44, 68 36, 82 28"
        stroke="url(#lf-flow2)"
        strokeWidth="2"
        strokeLinecap="round"
        fill="none"
        opacity="0.9"
      />
      <path
        d="M 28 88 C 40 88, 52 78, 60 62"
        stroke="url(#lf-flow1)"
        strokeWidth="1.2"
        strokeLinecap="round"
        fill="none"
        opacity="0.5"
      />

      {/* Thruster Exhaust Flame */}
      <path
        d="M 38 62 C 34 66, 28 73, 24 79 C 29 76, 36 71, 41 65 Z"
        fill="url(#lf-flame)"
        filter="url(#lf-glow)"
      />
      <path
        d="M 37 63 C 33 67, 30 71, 28 74 C 31 72, 35 69, 39 65 Z"
        fill="url(#lf-coreflame)"
      />

      {/* Rocket Ship */}
      <g transform="translate(1, -1)">
        {/* Left Wing */}
        <path
          d="M 43 57 L 35 62 C 33 63, 31 62, 32 60 L 37 49 Z"
          fill="url(#lf-wing)"
        />

        {/* Right Wing */}
        <path
          d="M 57 43 L 62 35 C 63 33, 62 31, 60 32 L 49 37 Z"
          fill="url(#lf-wing)"
        />

        {/* Fuselage / Rocket Body */}
        <path
          d="M 74 26 C 64 26, 48 38, 41 59 C 42 60, 43 60, 44 60 C 51 59, 63 53, 74 26 Z"
          fill="url(#lf-rocket)"
        />

        {/* Specular Highlight Curve */}
        <path
          d="M 74 26 C 67 27, 54 35, 47 52"
          stroke="#FFFFFF"
          strokeWidth="1.2"
          strokeLinecap="round"
          fill="none"
          opacity="0.85"
        />

        {/* Cockpit Visor */}
        <ellipse
          cx="60"
          cy="40"
          rx="3.5"
          ry="3.5"
          fill="#0F172A"
          stroke="#38BDF8"
          strokeWidth="1.5"
        />
        <circle cx="59" cy="39" r="1.2" fill="#FFFFFF" />

        {/* Engine Nozzle Cap */}
        <path d="M 40 58 L 44 62 L 41 64 L 38 60 Z" fill="#475569" />
      </g>

      {/* Sparkles / Starbursts */}
      <path
        d="M 80 18 L 81 22 L 85 23 L 81 24 L 80 28 L 79 24 L 75 23 L 79 22 Z"
        fill="#C084FC"
        filter="url(#lf-glow)"
      />
      <circle cx="86" cy="36" r="1.2" fill="#38BDF8" opacity="0.9" />
      <circle cx="34" cy="42" r="1" fill="#A78BFA" opacity="0.7" />
      <circle cx="68" cy="16" r="1" fill="#FFFFFF" opacity="0.9" />
    </svg>
  );
}

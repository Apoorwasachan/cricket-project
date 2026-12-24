/**
 * Crisp inline SVG country flag badges (zero emojis, sharp at any DPI).
 * Falls back to a clean monogram token for non-national teams.
 */
function CountryFlagSvg({ code }) {
  switch (code) {
    case "IND":
      return (
        <svg viewBox="0 0 36 24" width="100%" height="100%" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          <rect width="36" height="8" y="0" fill="#FF9933" />
          <rect width="36" height="8" y="8" fill="#FFFFFF" />
          <rect width="36" height="8" y="16" fill="#138808" />
          <circle cx="18" cy="12" r="3" fill="none" stroke="#000080" strokeWidth="0.9" />
          <circle cx="18" cy="12" r="0.7" fill="#000080" />
        </svg>
      );
    case "AUS":
      return (
        <svg viewBox="0 0 36 24" width="100%" height="100%" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          <rect width="36" height="24" fill="#012169" />
          {/* Union Jack canton */}
          <rect width="16" height="11" fill="#012169" />
          <path d="M0,0 L16,11 M16,0 L0,11" stroke="#FFFFFF" strokeWidth="2" />
          <path d="M0,0 L16,11 M16,0 L0,11" stroke="#C8102E" strokeWidth="1" />
          <path d="M8,0 V11 M0,5.5 H16" stroke="#FFFFFF" strokeWidth="3.2" />
          <path d="M8,0 V11 M0,5.5 H16" stroke="#C8102E" strokeWidth="1.8" />
          {/* Commonwealth & Southern Cross stars */}
          <circle cx="8" cy="17.5" r="2" fill="#FFFFFF" />
          <circle cx="27" cy="5.5" r="1.2" fill="#FFFFFF" />
          <circle cx="31" cy="10" r="1.2" fill="#FFFFFF" />
          <circle cx="24" cy="11.5" r="1.1" fill="#FFFFFF" />
          <circle cx="27" cy="18.5" r="1.3" fill="#FFFFFF" />
          <circle cx="30" cy="14.5" r="0.9" fill="#FFFFFF" />
        </svg>
      );
    case "ENG":
      return (
        <svg viewBox="0 0 36 24" width="100%" height="100%" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          <rect width="36" height="24" fill="#FFFFFF" />
          <path d="M18,0 V24 M0,12 H36" stroke="#CE1124" strokeWidth="4.5" />
        </svg>
      );
    case "PAK":
      return (
        <svg viewBox="0 0 36 24" width="100%" height="100%" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          <rect width="36" height="24" fill="#01411C" />
          <rect width="9" height="24" fill="#FFFFFF" />
          <circle cx="23.5" cy="12" r="5" fill="#FFFFFF" />
          <circle cx="25" cy="10.8" r="4.2" fill="#01411C" />
        </svg>
      );
    case "NZ":
      return (
        <svg viewBox="0 0 36 24" width="100%" height="100%" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          <rect width="36" height="24" fill="#00247D" />
          <path d="M8,0 V11 M0,5.5 H16" stroke="#FFFFFF" strokeWidth="3" />
          <path d="M8,0 V11 M0,5.5 H16" stroke="#CC142B" strokeWidth="1.6" />
          <circle cx="27" cy="6" r="1.3" fill="#CC142B" stroke="#FFFFFF" strokeWidth="0.5" />
          <circle cx="24" cy="12" r="1.3" fill="#CC142B" stroke="#FFFFFF" strokeWidth="0.5" />
          <circle cx="30" cy="12" r="1.3" fill="#CC142B" stroke="#FFFFFF" strokeWidth="0.5" />
          <circle cx="27" cy="18.5" r="1.4" fill="#CC142B" stroke="#FFFFFF" strokeWidth="0.5" />
        </svg>
      );
    case "SA":
      return (
        <svg viewBox="0 0 36 24" width="100%" height="100%" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          <rect width="36" height="12" y="0" fill="#E03C31" />
          <rect width="36" height="12" y="12" fill="#001489" />
          <polygon points="0,0 16,12 0,24" fill="#000000" stroke="#FFB81C" strokeWidth="2" />
          <path d="M0,0 L16,12 L36,12 M0,24 L16,12" fill="none" stroke="#007749" strokeWidth="4.2" />
        </svg>
      );
    default:
      return null;
  }
}

export default function TeamCrest({ code = "TM", variant = "primary", size = 40 }) {
  const safeCode = String(code || "TM").slice(0, 3).toUpperCase();
  const fontSize = size >= 44 ? "0.92rem" : size >= 36 ? "0.78rem" : "0.68rem";
  const flag = CountryFlagSvg({ code: safeCode });

  if (flag) {
    const height = Math.round(size * 0.72);
    return (
      <span
        className="team-token flag-token"
        style={{ width: size, height }}
        title={safeCode}
        aria-hidden="true"
      >
        {flag}
      </span>
    );
  }

  return (
    <span
      className={`team-token ${variant}`}
      style={{ width: size, height: size, fontSize }}
      aria-hidden="true"
    >
      {safeCode}
    </span>
  );
}

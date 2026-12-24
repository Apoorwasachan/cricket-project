/**
 * Modern rounded-square team monogram token (distinct from shield crests).
 */
export default function TeamCrest({ code = "TM", variant = "primary", size = 40 }) {
  const safeCode = String(code || "TM").slice(0, 3).toUpperCase();
  const fontSize = size >= 44 ? "0.92rem" : size >= 36 ? "0.78rem" : "0.68rem";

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

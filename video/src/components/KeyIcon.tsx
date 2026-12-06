import { color } from "../theme";

/** A plain key, the symbol for "one person can settle this market". */
export function KeyIcon({ size = 220, fill = color.flag }: { size?: number; fill?: string }) {
  return (
    <svg width={size} height={size * 0.5} viewBox="0 0 200 100" aria-hidden="true">
      <circle cx="46" cy="50" r="34" fill="none" stroke={fill} strokeWidth="16" />
      <rect x="76" y="42" width="116" height="16" rx="3" fill={fill} />
      <rect x="150" y="56" width="14" height="26" rx="2" fill={fill} />
      <rect x="174" y="56" width="14" height="20" rx="2" fill={fill} />
    </svg>
  );
}

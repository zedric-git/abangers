import { useId } from "react";
import { cn } from "@/lib/utils";

/**
 * Custom Abangers gable-house SVG mark (matches public/abangers-logo.svg).
 * Uses a scoped linearGradient id so multiple instances on one page never collide.
 */
export default function AbangersLogo({ className }: { className?: string }) {
  const gradientId = useId();

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className={cn("shrink-0", className)}
    >
      <defs>
        <linearGradient
          id={gradientId}
          x1="27"
          y1="20"
          x2="37"
          y2="30"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#FEF08A" />
          <stop offset="100%" stopColor="#F59E0B" />
        </linearGradient>
      </defs>

      <path
        d="M9 28L32 10L55 28"
        stroke="#FFFFFF"
        strokeWidth="5.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M32 17.5L49 30.5L51.5 51.5C51.7 53.3 50.3 55 48.5 55H40.5V41C40.5 36.3 36.7 32.5 32 32.5C27.3 32.5 23.5 36.3 23.5 41V55H15.5C13.7 55 12.3 53.3 12.5 51.5L15 30.5L32 17.5Z"
        fill="#FFFFFF"
      />

      <circle cx="32" cy="24.5" r="3.6" fill={`url(#${gradientId})`} />
    </svg>
  );
}

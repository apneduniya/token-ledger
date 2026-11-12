import { cn } from "@/lib/utils";

/** Ledger mark: four ascending bars in a rounded square. */
export function Mark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn("shrink-0", className)} aria-hidden>
      <rect width="32" height="32" rx="9" fill="var(--ink)" />
      <rect x="8" y="17" width="3" height="7" rx="1.5" fill="var(--paper)" opacity="0.55" />
      <rect x="12.7" y="13" width="3" height="11" rx="1.5" fill="var(--paper)" opacity="0.75" />
      <rect x="17.4" y="10" width="3" height="14" rx="1.5" fill="var(--paper)" />
      <rect x="22.1" y="7" width="3" height="17" rx="1.5" fill="var(--claude)" />
    </svg>
  );
}

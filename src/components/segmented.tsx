"use client";

import { cn } from "@/lib/utils";

export function Segmented<T extends string>({
  value,
  onChange,
  options,
  label,
  size = "md",
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: React.ReactNode }[];
  label: string;
  size?: "sm" | "md";
}) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex items-center rounded-full border border-line bg-card p-0.5 shadow-[0_1px_0_rgba(0,0,0,0.02)]">
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(o.value)}
            className={cn(
              // flex-centre the label so rich labels (dot + text) sit on the same centre line as plain ones
              "press relative inline-flex items-center justify-center whitespace-nowrap rounded-full font-medium leading-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink",
              size === "sm" ? "h-6 px-2.5 text-xs" : "h-8 px-3 text-[13px]",
              active ? "bg-ink text-paper" : "text-ink-2 hover:text-ink",
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

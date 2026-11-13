"use client";

import { useRef } from "react";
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
  const group = useRef<HTMLDivElement>(null);
  // ARIA radiogroup keyboard model: one tab stop (the checked option); arrows, Home and End move and select.
  function onKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    const i = options.findIndex((o) => o.value === value);
    const last = options.length - 1;
    const next =
      e.key === "ArrowRight" || e.key === "ArrowDown" ? (i >= last ? 0 : i + 1)
      : e.key === "ArrowLeft" || e.key === "ArrowUp" ? (i <= 0 ? last : i - 1)
      : e.key === "Home" ? 0
      : e.key === "End" ? last
      : null;
    if (next == null) return;
    e.preventDefault();
    onChange(options[next].value);
    group.current?.querySelectorAll<HTMLButtonElement>('[role="radio"]')[next]?.focus();
  }
  return (
    <div ref={group} role="radiogroup" aria-label={label} onKeyDown={onKeyDown} className="inline-flex items-center rounded-full border border-line bg-card p-0.5">
      {options.map((o, idx) => {
        const active = o.value === value;
        // with nothing checked (a value outside the options, like a custom range) the first option keeps the tab stop
        const tabStop = active || (idx === 0 && !options.some((x) => x.value === value));
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            tabIndex={tabStop ? 0 : -1}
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

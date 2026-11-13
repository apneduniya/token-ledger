"use client";

import { useMemo, useState } from "react";
import { Popover } from "radix-ui";
import { DayPicker, type DateRange } from "react-day-picker";
import { RiArrowLeftSLine, RiArrowRightSLine, RiCalendarLine } from "@remixicon/react";
import type { CustomRange } from "@/lib/usage";
import { addDays, customLabel, fmtHour } from "@/lib/usage";
import { cn } from "@/lib/utils";

// Day keys ("YYYY-MM-DD", the data's local time) <-> the browser-local Dates the calendar works in.
const toDate = (k: string) => new Date(Number(k.slice(0, 4)), Number(k.slice(5, 7)) - 1, Number(k.slice(8, 10)));
const toKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const hh = (h: number) => String(h).padStart(2, "0");

const START_HOURS = Array.from({ length: 24 }, (_, h) => h);
const END_HOURS = Array.from({ length: 24 }, (_, h) => h + 1); // 24 = end of the day

export function RangePicker({
  value,
  active,
  daily,
  firstDay,
  today,
  initial,
  onApply,
}: {
  /** the applied custom range, if any */
  value: CustomRange | null;
  /** whether the page is showing the custom range (vs a preset) */
  active: boolean;
  /** tokens per day, for the activity marks under each date */
  daily: Map<string, number>;
  firstDay: string;
  today: string;
  /** days to start from when opened over a preset: that preset's span */
  initial: { from: string; to: string };
  onApply: (r: CustomRange) => void;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<DateRange | undefined>();
  const [startH, setStartH] = useState(0);
  const [endH, setEndH] = useState(24);
  const [twoMonths, setTwoMonths] = useState(true);

  function onOpenChange(next: boolean) {
    if (next) {
      // open on what's showing: the applied custom range, or the preset's days
      const fromDay = value ? value.from.slice(0, 10) : initial.from;
      const endsAtMidnight = value ? value.to.endsWith("T00") : true;
      const lastDay = value ? (endsAtMidnight ? addDays(value.to.slice(0, 10), -1) : value.to.slice(0, 10)) : initial.to;
      setDraft({ from: toDate(fromDay), to: toDate(lastDay) });
      setStartH(value ? Number(value.from.slice(11, 13)) : 0);
      setEndH(value && !endsAtMidnight ? Number(value.to.slice(11, 13)) : 24);
      setTwoMonths(window.matchMedia("(min-width: 640px)").matches);
    }
    setOpen(next);
  }

  // Activity marks: the same four quartile levels as the Consistency heatmap.
  const levels = useMemo(() => {
    const nz = [...daily.values()].filter((v) => v > 0).sort((a, b) => a - b);
    const q = (p: number) => nz[Math.floor(p * (nz.length - 1))] ?? 0;
    const out: Date[][] = [[], [], [], []];
    for (const [k, v] of daily) {
      if (v <= 0) continue;
      out[v <= q(0.25) ? 0 : v <= q(0.5) ? 1 : v <= q(0.75) ? 2 : 3].push(toDate(k));
    }
    return out;
  }, [daily]);

  const from = draft?.from;
  const to = draft?.to ?? draft?.from;
  const sameDay = !!from && !!to && toKey(from) === toKey(to);
  const result: CustomRange | null =
    from && to ? { from: `${toKey(from)}T${hh(startH)}`, to: endH === 24 ? `${addDays(toKey(to), 1)}T00` : `${toKey(to)}T${hh(endH)}` } : null;

  const label = value ? customLabel(value, today.slice(0, 4)) : "Custom";
  // phones get the days only, so the trigger stays on the presets' row; the heading below names the hours
  const shortLabel = value ? customLabel({ from: value.from.slice(0, 10) + "T00", to: value.to.endsWith("T00") ? value.to : addDays(value.to.slice(0, 10), 1) + "T00" }, today.slice(0, 4)) : "Custom";
  const endMonth = toDate(today);
  const startMonth = toDate(firstDay);
  // two months show the last month on the right, so open on the one before it
  const defaultMonth = to ? (twoMonths && toKey(to).slice(0, 7) !== firstDay.slice(0, 7) ? new Date(to.getFullYear(), to.getMonth() - 1) : to) : endMonth;

  return (
    <Popover.Root open={open} onOpenChange={onOpenChange}>
      <div className="inline-flex items-center rounded-full border border-line bg-card p-0.5">
        <Popover.Trigger
          aria-label={active && value ? `Custom range: ${customLabel(value)}` : "Pick a custom range"}
          className={cn(
            "press inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-[13px] font-medium leading-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink",
            active ? "bg-ink text-paper" : "text-ink-2 hover:text-ink data-[state=open]:text-ink",
          )}
        >
          <RiCalendarLine aria-hidden className="size-3.5" />
          {active ? (
            <>
              <span className="tnum sm:hidden">{shortLabel}</span>
              <span className="tnum hidden sm:inline">{label}</span>
            </>
          ) : (
            <span>Custom</span>
          )}
        </Popover.Trigger>
      </div>
      <Popover.Portal>
        <Popover.Content
          align="start"
          sideOffset={8}
          collisionPadding={16}
          aria-label="Custom range"
          // land on the picked dates, not the month arrow; the calendar's own arrow keys take it from there
          onOpenAutoFocus={(e) => e.preventDefault()}
          className="popover-content z-50 w-[min(calc(100vw-32px),var(--picker-w))] rounded-2xl border border-line bg-card text-ink shadow-[0_12px_40px_rgba(0,0,0,0.12)] outline-none"
          style={{ "--picker-w": twoMonths ? "560px" : "300px" } as React.CSSProperties}
        >
          <div className="px-4 pt-4 pb-3">
            <DayPicker
              autoFocus
              mode="range"
              selected={draft}
              // click the start, then the end; a third click starts over (the default would stretch the range instead)
              onSelect={(_, day) => {
                setDraft((d) => (!d?.from || d.to ? { from: day, to: undefined } : day < d.from ? { from: day, to: d.from } : { from: d.from, to: day }));
              }}
              numberOfMonths={twoMonths ? 2 : 1}
              defaultMonth={defaultMonth}
              startMonth={startMonth}
              endMonth={endMonth}
              disabled={[{ before: startMonth }, { after: endMonth }]}
              weekStartsOn={1}
              showOutsideDays={false}
              modifiers={{ h1: levels[0], h2: levels[1], h3: levels[2], h4: levels[3] }}
              modifiersClassNames={{ h1: "act-1", h2: "act-2", h3: "act-3", h4: "act-4" }}
              classNames={{
                root: "rdp text-[13px]",
                months: "relative flex gap-6",
                month: "flex-1",
                month_caption: "flex h-8 items-center justify-center font-medium",
                caption_label: "text-[13px]",
                nav: "absolute inset-x-0 top-0 flex h-8 items-center justify-between",
                button_previous: "press z-10 inline-flex size-8 items-center justify-center rounded-full text-ink-2 hover:bg-sunken hover:text-ink disabled:opacity-30 disabled:hover:bg-transparent",
                button_next: "press z-10 inline-flex size-8 items-center justify-center rounded-full text-ink-2 hover:bg-sunken hover:text-ink disabled:opacity-30 disabled:hover:bg-transparent",
                month_grid: "mt-2 w-full border-collapse",
                weekday: "h-8 w-9 text-[11px] font-normal text-ink-3",
                week: "",
                day: "rdp-cell relative h-9 w-9 p-0 text-center",
                day_button: "rdp-day_button tnum relative inline-flex size-9 items-center justify-center rounded-full",
                today: "is-today",
                outside: "invisible",
                disabled: "is-disabled",
                selected: "is-selected",
                range_start: "is-start",
                range_middle: "is-middle",
                range_end: "is-end",
              }}
              components={{
                Chevron: ({ orientation }) =>
                  orientation === "left" ? <RiArrowLeftSLine aria-hidden className="size-4" /> : <RiArrowRightSLine aria-hidden className="size-4" />,
              }}
            />
          </div>

          <div className="grid gap-3 border-t border-line px-4 py-3 sm:grid-cols-2">
            <TimeRow
              label="From"
              day={from}
              hour={startH}
              hours={START_HOURS}
              hourLabel={(h) => (h === 0 ? "Start of day" : fmtHour(h))}
              onHour={(h) => {
                setStartH(h);
                if (sameDay && endH <= h) setEndH(h + 1);
              }}
            />
            <TimeRow
              label="To"
              day={to}
              hour={endH}
              // on a single day the end can't come before the start
              hours={sameDay ? END_HOURS.filter((h) => h > startH) : END_HOURS}
              hourLabel={(h) => (h === 24 ? "End of day" : `until ${fmtHour(h)}`)}
              onHour={setEndH}
            />
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-line px-4 py-3 sm:justify-between">
            {/* the From/To rows already say this on phones, where it would only truncate */}
            <p className="tnum hidden min-w-0 truncate text-[12px] text-ink-3 sm:block" aria-live="polite">
              {result ? customLabel(result) : "Pick a start date"}
            </p>
            <div className="flex shrink-0 items-center gap-2">
              <Popover.Close className="press inline-flex h-8 items-center rounded-full px-3 text-[13px] text-ink-2 hover:text-ink">
                Cancel
              </Popover.Close>
              <button
                type="button"
                onClick={() => {
                  if (!result) return;
                  onApply(result);
                  setOpen(false);
                }}
                className="press inline-flex h-8 items-center rounded-full bg-ink px-4 text-[13px] font-medium text-paper"
              >
                Apply
              </button>
            </div>
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

function TimeRow({
  label,
  day,
  hour,
  hours,
  hourLabel,
  onHour,
}: {
  label: string;
  day: Date | undefined;
  hour: number;
  hours: number[];
  hourLabel: (h: number) => string;
  onHour: (h: number) => void;
}) {
  const id = `range-${label.toLowerCase()}-hour`;
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="min-w-0">
        <div className="text-[11px] text-ink-3">{label}</div>
        <div className="tnum truncate text-[13px] font-medium">
          {day ? day.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" }) : "—"}
        </div>
      </div>
      <label htmlFor={id} className="sr-only">{`${label} time`}</label>
      <select
        id={id}
        value={hour}
        onChange={(e) => onHour(Number(e.target.value))}
        className="tnum h-8 shrink-0 cursor-pointer appearance-none rounded-full border border-line bg-paper bg-[length:14px] bg-[right_10px_center] bg-no-repeat pr-8 pl-3 text-[13px] text-ink hover:border-line-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
        style={{ backgroundImage: "var(--select-chevron)" }}
      >
        {hours.map((h) => (
          <option key={h} value={h}>
            {hourLabel(h)}
          </option>
        ))}
      </select>
    </div>
  );
}

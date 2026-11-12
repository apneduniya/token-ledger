"use client";

import NumberFlow, { type Format } from "@number-flow/react";

// Mirrors --ease-out / --dur-number in globals.css (Number Flow takes timings in JS).
const EASE_OUT = "cubic-bezier(0.23, 1, 0.32, 1)";
const ROLL = { duration: 600, easing: EASE_OUT };
const FADE = { duration: 250, easing: EASE_OUT };

/**
 * A number that rolls its digits when `animate` is true for the update that changes it.
 * The dashboard turns that on only when live data replaces the numbers (page open, Reload), never on a
 * range/source switch, where people click through quickly to compare. Reduced motion is respected by Number Flow.
 * Default trend: every digit rolls the same way as the change (up when the number grows), like an odometer.
 */
export function Num({
  value,
  format,
  prefix,
  suffix,
  animate,
  className,
}: {
  value: number;
  format?: Format;
  prefix?: string;
  suffix?: string;
  animate: boolean;
  className?: string;
}) {
  return (
    <NumberFlow
      value={value}
      locales="en-US"
      format={format}
      prefix={prefix}
      suffix={suffix}
      animated={animate}
      transformTiming={ROLL}
      spinTiming={ROLL}
      opacityTiming={FADE}
      className={className}
    />
  );
}

export const fixed = (digits: number): Format => ({ minimumFractionDigits: digits, maximumFractionDigits: digits });
export const usd: Format = { style: "currency", currency: "USD", maximumFractionDigits: 0 };
export const compact: Format = { notation: "compact", maximumFractionDigits: 1 };

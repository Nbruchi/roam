import { ChevronLeft, ChevronRight } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";

import { IconButton, PressableScale, Text } from "@/components/ui";
import { cx } from "@/components/ui/cx";
import type { DateRange } from "@/lib/booking/api";
import { dayNumber, isoDay, MAX_DAYS_AHEAD, MAX_NIGHTS, todayDay } from "@/lib/booking/rules";

const WEEKDAYS = ["S", "M", "T", "W", "T", "F", "S"];
const DAY_MS = 86_400_000;

/** Every taken night (as a UTC day number) from check-out-exclusive ranges. */
export function takenNights(ranges: DateRange[]): Set<number> {
  const nights = new Set<number>();
  for (const r of ranges) {
    const start = dayNumber(r.start);
    const end = dayNumber(r.end);
    if (start === undefined || end === undefined) continue;
    for (let d = start; d < end; d++) nights.add(d);
  }
  return nights;
}

/** True if every night in [from, to) is free. */
export function rangeIsFree(from: number, to: number, taken: Set<number>) {
  for (let d = from; d < to; d++) if (taken.has(d)) return false;
  return true;
}

const monthLabel = (year: number, month: number) =>
  new Date(Date.UTC(year, month, 1)).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });

/**
 * A month grid for picking check-in and check-out. Taken nights are struck through and can't start
 * a stay; a check-out is only offered when every night before it is free and within MAX_NIGHTS.
 */
export function Calendar({
  checkIn,
  checkOut,
  taken,
  onChange,
}: {
  checkIn?: string;
  checkOut?: string;
  taken: Set<number>;
  onChange: (range: { checkIn?: string; checkOut?: string }) => void;
}) {
  const today = todayDay();
  const first = today + 1;
  const last = today + MAX_DAYS_AHEAD;
  const inDay = dayNumber(checkIn);
  const outDay = dayNumber(checkOut);

  const start = new Date((inDay ?? first) * DAY_MS);
  const [cursor, setCursor] = useState({ year: start.getUTCFullYear(), month: start.getUTCMonth() });
  const firstMonth = new Date(first * DAY_MS);
  const lastMonth = new Date(last * DAY_MS);
  const atStart = cursor.year === firstMonth.getUTCFullYear() && cursor.month === firstMonth.getUTCMonth();
  const atEnd = cursor.year === lastMonth.getUTCFullYear() && cursor.month === lastMonth.getUTCMonth();
  const shift = (by: number) => {
    const d = new Date(Date.UTC(cursor.year, cursor.month + by, 1));
    setCursor({ year: d.getUTCFullYear(), month: d.getUTCMonth() });
  };

  const monthStart = Date.UTC(cursor.year, cursor.month, 1) / DAY_MS;
  const daysInMonth = new Date(Date.UTC(cursor.year, cursor.month + 1, 0)).getUTCDate();
  const lead = new Date(monthStart * DAY_MS).getUTCDay();
  const cells: (number | null)[] = [...Array(lead).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => monthStart + i)];
  while (cells.length % 7) cells.push(null);

  const choosingCheckOut = inDay !== undefined && outDay === undefined;
  const canCheckOut = (d: number) =>
    inDay !== undefined && d > inDay && d - inDay <= MAX_NIGHTS && d <= last + 1 && rangeIsFree(inDay, d, taken);
  const canCheckIn = (d: number) => d >= first && d <= last && !taken.has(d);

  const press = (d: number) => {
    if (choosingCheckOut && canCheckOut(d)) return onChange({ checkIn, checkOut: isoDay(d) });
    if (canCheckIn(d)) return onChange({ checkIn: isoDay(d), checkOut: undefined });
  };

  return (
    <View className="gap-3">
      <View className="flex-row items-center justify-between">
        <IconButton icon={ChevronLeft} label="Previous month" size="sm" disabled={atStart} className={atStart ? "opacity-40" : undefined} onPress={() => shift(-1)} />
        <Text variant="label">{monthLabel(cursor.year, cursor.month)}</Text>
        <IconButton icon={ChevronRight} label="Next month" size="sm" disabled={atEnd} className={atEnd ? "opacity-40" : undefined} onPress={() => shift(1)} />
      </View>
      <View className="flex-row">
        {WEEKDAYS.map((w, i) => (
          <Text key={i} variant="caption" className="flex-1 text-center">
            {w}
          </Text>
        ))}
      </View>
      <View className="flex-row flex-wrap">
        {cells.map((d, i) => {
          if (d === null) return <View key={`e${i}`} className="aspect-square w-[14.2857%]" />;
          const isEnd = d === inDay || d === outDay;
          const inRange = inDay !== undefined && outDay !== undefined && d > inDay && d < outDay;
          const isTaken = taken.has(d);
          const enabled = choosingCheckOut ? canCheckOut(d) || canCheckIn(d) : canCheckIn(d);
          const label = new Date(d * DAY_MS).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" });
          return (
            <View key={d} className={cx("aspect-square w-[14.2857%] p-0.5", inRange && "bg-highlight-soft")}>
              <PressableScale
                className="flex-1"
                innerClassName={cx("flex-1 items-center justify-center rounded-full", isEnd && "bg-primary")}
                disabled={!enabled}
                accessibilityLabel={`${label}${isTaken ? ", booked" : ""}`}
                accessibilityState={{ disabled: !enabled, selected: isEnd }}
                onPress={() => press(d)}
              >
                <Text
                  variant={isEnd ? "label" : "body"}
                  className={cx(isEnd ? "text-ink" : enabled ? "text-ink" : "text-ink-muted opacity-50", isTaken && "line-through")}
                >
                  {new Date(d * DAY_MS).getUTCDate()}
                </Text>
              </PressableScale>
            </View>
          );
        })}
      </View>
    </View>
  );
}

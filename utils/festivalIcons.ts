export interface FestivalIconSchedule {
  /** Must match the `name` registered in `app.json` -> `expo-alternate-app-icons`. */
  iconName: 'Xmas' | 'NewYear' | 'Valentines' | 'Halloween';
  label: string;
  /** Inclusive start month-day (1..12, 1..31) in IST. */
  startMonth: number;
  startDay: number;
  /** Inclusive end month-day (1..12, 1..31) in IST. Supports year-wrap (e.g. Dec 28 .. Jan 03). */
  endMonth: number;
  endDay: number;
}

export const FESTIVAL_ICON_SCHEDULES: FestivalIconSchedule[] = [
  {
    iconName: 'Xmas',
    label: 'Christmas',
    startMonth: 12,
    startDay: 11,
    endMonth: 12,
    endDay: 27,
  },
  // Pending canvas approval & asset generation in FF_api_web/docs/design/canvas/festival-icons.html:
  // { iconName: 'NewYear', label: 'New Year', startMonth: 12, startDay: 28, endMonth: 1, endDay: 3 },
  // { iconName: 'Valentines', label: "Valentine's Day", startMonth: 2, startDay: 12, endMonth: 2, endDay: 15 },
  // { iconName: 'Halloween', label: 'Halloween', startMonth: 10, startDay: 28, endMonth: 11, endDay: 1 },
];

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

function toDayOfYear(month: number, day: number): number {
  // Reference non-leap year 2025 for consistent MM-DD day-of-year indexing (1..365)
  const d = new Date(Date.UTC(2025, month - 1, day));
  const jan1 = new Date(Date.UTC(2025, 0, 1));
  return Math.floor((d.getTime() - jan1.getTime()) / (24 * 60 * 60 * 1000)) + 1;
}

function expandScheduleDays(s: FestivalIconSchedule): Set<number> {
  const start = toDayOfYear(s.startMonth, s.startDay);
  const end = toDayOfYear(s.endMonth, s.endDay);
  const days = new Set<number>();
  if (start <= end) {
    for (let d = start; d <= end; d++) days.add(d);
  } else {
    for (let d = start; d <= 365; d++) days.add(d);
    for (let d = 1; d <= end; d++) days.add(d);
  }
  return days;
}

/**
 * Validates that no two festival icon schedules share overlapping calendar days.
 * Returns a list of human-readable conflict descriptions (empty when valid).
 */
export function findFestivalIconConflicts(
  schedules: FestivalIconSchedule[] = FESTIVAL_ICON_SCHEDULES
): string[] {
  const conflicts: string[] = [];
  const daySets = schedules.map((s) => ({ s, days: expandScheduleDays(s) }));

  for (let i = 0; i < daySets.length; i++) {
    for (let j = i + 1; j < daySets.length; j++) {
      const a = daySets[i];
      const b = daySets[j];
      for (const d of a.days) {
        if (b.days.has(d)) {
          conflicts.push(
            `Schedule conflict between "${a.s.iconName}" (${a.s.startMonth}/${a.s.startDay}-${a.s.endMonth}/${a.s.endDay}) and "${b.s.iconName}" (${b.s.startMonth}/${b.s.startDay}-${b.s.endMonth}/${b.s.endDay})`
          );
          break;
        }
      }
    }
  }
  return conflicts;
}

/**
 * Resolves which pre-baked alternate app icon should be active for `now` (IST).
 * Returns `null` outside any festival window (meaning the default FlashFits icon).
 */
export function resolveFestivalIconForDate(
  now: Date = new Date(),
  schedules: FestivalIconSchedule[] = FESTIVAL_ICON_SCHEDULES
): FestivalIconSchedule | null {
  const conflicts = findFestivalIconConflicts(schedules);
  if (conflicts.length > 0) {
    console.warn('[FestivalIcons] Overlapping icon schedules detected:', conflicts.join('; '));
  }

  const ist = new Date(now.getTime() + IST_OFFSET_MS);
  const mmdd = (ist.getUTCMonth() + 1) * 100 + ist.getUTCDate();

  for (const s of schedules) {
    const startMmdd = s.startMonth * 100 + s.startDay;
    const endMmdd = s.endMonth * 100 + s.endDay;
    const matches =
      startMmdd <= endMmdd
        ? mmdd >= startMmdd && mmdd <= endMmdd
        : mmdd >= startMmdd || mmdd <= endMmdd;
    if (matches) return s;
  }

  return null;
}

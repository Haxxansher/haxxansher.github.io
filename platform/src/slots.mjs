// Which consultation times are free. Pure: no database, no clock of its own.
// Office hours are Lahore time, which is UTC+5 all year. Times go out with that offset.
const HOUR = 3_600_000, DAY = 24 * HOUR;
export const LAHORE_OFFSET = 5 * HOUR;

export const lahoreDate = instant => new Date(new Date(instant).getTime() + LAHORE_OFFSET).toISOString().slice(0, 10);
export const minutesOf = hhmm => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3));

// taken: [{ starts_at, minutes }] of bookings that still hold their time.
export function overlaps(start, minutes, taken) {
  const end = start + minutes * 60_000;
  return taken.some(t => {
    const from = new Date(t.starts_at).getTime();
    return start < from + (t.minutes ?? minutes) * 60_000 && from < end;
  });
}

export const isOpen = settings => Object.values(settings.weekly || {}).some(ranges => ranges.length > 0);

export function slots(settings, taken, now) {
  const at = new Date(now).getTime();
  const earliest = at + settings.notice_hours * HOUR;
  const length = settings.slot_minutes;
  const closed = new Set(settings.closed_dates);
  const today = Date.parse(lahoreDate(at)); // midnight UTC of the Lahore calendar date
  const out = [];
  for (let n = 0; n <= settings.days_ahead; n++) {
    const day = new Date(today + n * DAY);
    const date = day.toISOString().slice(0, 10);
    if (closed.has(date)) continue;
    const ranges = settings.weekly[String(day.getUTCDay() || 7)] || [];
    for (const [from, to] of [...ranges].sort()) {
      for (let m = minutesOf(from); m + length <= minutesOf(to); m += length) {
        const start = day.getTime() + m * 60_000 - LAHORE_OFFSET;
        if (start <= at || start < earliest || overlaps(start, length, taken)) continue;
        const clock = `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
        out.push(`${date}T${clock}:00+05:00`);
      }
    }
  }
  return out;
}

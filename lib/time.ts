/**
 * Returns today's calendar date (YYYY-MM-DD) in the configured trip timezone.
 * Defaults to Asia/Kolkata so IST users between 00:00 and 05:30 IST
 * are never recorded under the previous UTC day.
 */
export function todayInTimezone(
  tz: string =
    process.env.TRIP_TIMEZONE ??
    process.env.NEXT_PUBLIC_TRIP_TIMEZONE ??
    "Asia/Kolkata"
): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: tz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
  } catch {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
  }
}

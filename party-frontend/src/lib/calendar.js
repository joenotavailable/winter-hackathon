export function dayKey(date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

export function nextDay(date, delta) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + delta, 12);
}

export function calendarDays(month) {
  const first = new Date(month.getFullYear(), month.getMonth(), 1, 12);
  return Array.from({ length: 42 }, (_, i) => nextDay(first, i - first.getDay()));
}

export function eventInstant(date, time) {
  const local = new Date(date + "T" + time);
  if (
    !Number.isFinite(local.getTime()) ||
    dayKey(local) !== date ||
    local.getHours() !== Number(time.slice(0, 2))
  ) {
    throw new Error("Choose a valid date and time for this time zone.");
  }
  return local.toISOString();
}

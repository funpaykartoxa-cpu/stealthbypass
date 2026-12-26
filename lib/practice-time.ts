export type PracticeKind = "practice" | "theory";

export const PRACTICE_TIME_ZONE = "Europe/Moscow";
export const PRACTICE_UTC_OFFSET = "+03:00";
export const PRACTICE_DAY_START = "16:00";
export const PRACTICE_DAY_END = "23:00";
export const PRACTICE_SLOT_STEP_MINUTES = 30;

function parseDate(date: string): Date {
  return new Date(`${date}T12:00:00Z`);
}

function dateParts(date: string): { year: string; month: string; day: string } {
  return {
    year: date.slice(0, 4),
    month: date.slice(5, 7),
    day: date.slice(8, 10),
  };
}

export function getMoscowDate(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: PRACTICE_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);

  const value = (type: Intl.DateTimeFormatPartTypes): string =>
    parts.find((part) => part.type === type)?.value ?? "";

  return `${value("year")}-${value("month")}-${value("day")}`;
}

export function addDays(date: string, days: number): string {
  const next = parseDate(date);
  next.setUTCDate(next.getUTCDate() + days);
  return next.toISOString().slice(0, 10);
}

export function startOfWeek(date: string): string {
  const day = parseDate(date).getUTCDay();
  return addDays(date, -((day + 6) % 7));
}

export function isDateInWeek(date: string, weekStart: string): boolean {
  return date >= weekStart && date <= addDays(weekStart, 6);
}

export function isDateString(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;

  const parsed = parseDate(value);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export function isTimeString(value: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

export function isPracticeTimeInWindow(value: string): boolean {
  return isTimeString(value) && value >= PRACTICE_DAY_START && value <= PRACTICE_DAY_END;
}

export function getDefaultPracticeTimes(): string[] {
  const [startHour, startMinute] = PRACTICE_DAY_START.split(":").map(Number);
  const [endHour, endMinute] = PRACTICE_DAY_END.split(":").map(Number);
  const start = startHour * 60 + startMinute;
  const end = endHour * 60 + endMinute;
  const times: string[] = [];

  for (let minutes = start; minutes <= end; minutes += PRACTICE_SLOT_STEP_MINUTES) {
    const hour = Math.floor(minutes / 60);
    const minute = minutes % 60;
    times.push(
      `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`,
    );
  }

  return times;
}

export function practiceSlotStart(date: string, time: string): Date {
  return new Date(`${date}T${time}:00${PRACTICE_UTC_OFFSET}`);
}

export function isPracticeSlotPast(date: string, time: string): boolean {
  return practiceSlotStart(date, time).getTime() <= Date.now();
}

export function formatPracticeWeekday(date: string): string {
  return new Intl.DateTimeFormat("ru-RU", {
    weekday: "short",
    timeZone: "UTC",
  })
    .format(parseDate(date))
    .replace(".", "");
}

export function formatPracticeDayNumber(date: string): string {
  return String(Number(dateParts(date).day));
}

export function formatPracticeMonth(date: string): string {
  const parts = new Intl.DateTimeFormat("ru-RU", {
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }).formatToParts(parseDate(date));

  return parts.find((part) => part.type === "month")?.value ?? "";
}

export function formatPracticeDateFull(date: string): string {
  const value = parseDate(date);
  const dayMonth = new Intl.DateTimeFormat("ru-RU", {
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }).format(value);
  const weekday = new Intl.DateTimeFormat("ru-RU", {
    weekday: "long",
    timeZone: "UTC",
  }).format(value);

  return `${dayMonth}, ${weekday}`;
}

export function formatPracticeRange(weekStart: string): string {
  const weekEnd = addDays(weekStart, 6);
  const start = dateParts(weekStart);
  const end = dateParts(weekEnd);

  if (start.year === end.year && start.month === end.month) {
    return `с ${Number(start.day)} по ${Number(end.day)} ${formatPracticeMonth(weekStart)} ${start.year}`;
  }

  if (start.year === end.year) {
    return `с ${Number(start.day)} ${formatPracticeMonth(weekStart)} по ${Number(end.day)} ${formatPracticeMonth(weekEnd)} ${start.year}`;
  }

  return `с ${Number(start.day)} ${formatPracticeMonth(weekStart)} ${start.year} по ${Number(end.day)} ${formatPracticeMonth(weekEnd)} ${end.year}`;
}

export function pluralSlots(count: number): string {
  const mod10 = count % 10;
  const mod100 = count % 100;

  if (mod10 === 1 && mod100 !== 11) return "слот";
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return "слота";
  return "слотов";
}

export function pluralBookings(count: number): string {
  const mod10 = count % 10;
  const mod100 = count % 100;

  if (mod10 === 1 && mod100 !== 11) return "запись";
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return "записи";
  return "записей";
}

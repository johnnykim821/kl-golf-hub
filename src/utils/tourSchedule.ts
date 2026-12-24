const KST_OFFSET_MS = 9 * 60 * 60 * 1000;

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function daysInMonth(year: number, month: number): number {
  switch (month) {
    case 2:
      return isLeapYear(year) ? 29 : 28;
    case 4:
    case 6:
    case 9:
    case 11:
      return 30;
    default:
      return 31;
  }
}

function isValidDate(year: number, month: number, day: number): boolean {
  if (month < 1 || month > 12 || day < 1) {
    return false;
  }
  return day <= daysInMonth(year, month);
}

function toYMD(year: number, month: number, day: number): number {
  return year * 10000 + month * 100 + day;
}

function getSeoulYMD(now: Date): number | null {
  const time = now.getTime();
  if (Number.isNaN(time)) {
    return null;
  }
  const seoul = new Date(time + KST_OFFSET_MS);
  return toYMD(
    seoul.getUTCFullYear(),
    seoul.getUTCMonth() + 1,
    seoul.getUTCDate()
  );
}

function parseEndDateYMD(dates: string): number | null {
  const trimmed = dates.trim();
  if (!trimmed) {
    return null;
  }

  if (trimmed.includes('~')) {
    const rangeMatch =
      /^(\d{4})-(\d{2})-(\d{2})(?:\s*\([^)]*\))?\s*~\s*(?:(\d{4})-)?(\d{2})-(\d{2})(?:\s*\([^)]*\))?$/.exec(
        trimmed
      );
    if (!rangeMatch) {
      return null;
    }

    const startYear = Number(rangeMatch[1]);
    const startMonth = Number(rangeMatch[2]);
    const startDay = Number(rangeMatch[3]);
    const endYear = rangeMatch[4] ? Number(rangeMatch[4]) : startYear;
    const endMonth = Number(rangeMatch[5]);
    const endDay = Number(rangeMatch[6]);

    if (
      !isValidDate(startYear, startMonth, startDay) ||
      !isValidDate(endYear, endMonth, endDay)
    ) {
      return null;
    }

    const startYMD = toYMD(startYear, startMonth, startDay);
    const endYMD = toYMD(endYear, endMonth, endDay);
    if (endYMD < startYMD) {
      return null;
    }

    return endYMD;
  }

  const singleMatch = /^(\d{4})-(\d{2})-(\d{2})(?:\s*\([^)]*\))?$/.exec(
    trimmed
  );
  if (singleMatch) {
    const year = Number(singleMatch[1]);
    const month = Number(singleMatch[2]);
    const day = Number(singleMatch[3]);
    if (!isValidDate(year, month, day)) {
      return null;
    }
    return toYMD(year, month, day);
  }

  const monthMatch = /^(\d{4})-(\d{2})(?:\s*예정)?$/.exec(trimmed);
  if (monthMatch) {
    const year = Number(monthMatch[1]);
    const month = Number(monthMatch[2]);
    if (month < 1 || month > 12) {
      return null;
    }
    return toYMD(year, month, daysInMonth(year, month));
  }

  return null;
}

/**
 * Returns true if the schedule's end date is strictly before the current
 * Seoul (Asia/Seoul, UTC+9) calendar date. Returns false on the end date
 * itself, for future dates, or for missing/invalid/incomplete/reversed dates.
 */
export function scheduleExpired(dates: string, now = new Date()): boolean {
  const seoulYMD = getSeoulYMD(now);
  if (seoulYMD === null) {
    return false;
  }

  const endYMD = parseEndDateYMD(dates);
  if (endYMD === null) {
    return false;
  }

  return seoulYMD > endYMD;
}

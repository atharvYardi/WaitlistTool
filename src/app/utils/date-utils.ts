import {
  DEFAULT_MIDNIGHT_TIME_POLICY,
  MidnightTimePolicy
} from '../models/midnight-time.model';

export function midnightReplacementTime(
  policy: MidnightTimePolicy = DEFAULT_MIDNIGHT_TIME_POLICY
): { hours: number; minutes: number } {
  return policy === '12:00 PM' ? { hours: 12, minutes: 0 } : { hours: 0, minutes: 1 };
}


export function parseDate(value: unknown): Date | null {
  if (value === null || value === undefined || trim(value) === '') return null;

  const text = trim(value);
  const localMatch = text.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  if (localMatch) {
    const d = new Date(
      parseInt(localMatch[1], 10),
      parseInt(localMatch[2], 10) - 1,
      parseInt(localMatch[3], 10),
      parseInt(localMatch[4], 10),
      parseInt(localMatch[5], 10),
      0,
      0
    );
    return isNaN(d.getTime()) ? null : d;
  }

  const fromExcelText = excelDisplayToDatetimeLocal(text);
  if (fromExcelText) {
    return parseDate(fromExcelText);
  }

  const d = value instanceof Date ? value : new Date(text);
  return isNaN(d.getTime()) ? null : d;
}

/** Format for HTML datetime-local inputs (YYYY-MM-DDTHH:mm) */
export function toDatetimeLocal(value: unknown): string {
  if (value === null || value === undefined || trim(value) === '') return '';
  const fromExcel = excelDisplayToDatetimeLocal(value);
  if (fromExcel) return fromExcel;
  if (value instanceof Date) return jsDateFromExcelToDatetimeLocal(value);
  if (typeof value === 'number' && Number.isFinite(value)) {
    return excelSerialToDatetimeLocal(value);
  }
  const d = parseDate(value);
  if (!d || isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/**
 * SheetJS with cellDates stores Excel calendar values as UTC on the Date object.
 * Use UTC getters so the grid matches what Excel shows regardless of browser timezone.
 */
export function jsDateFromExcelToDatetimeLocal(d: Date): string {
  if (isNaN(d.getTime())) return '';
  return partsToDatetimeLocal(
    d.getUTCMonth() + 1,
    d.getUTCDate(),
    d.getUTCFullYear(),
    d.getUTCHours(),
    d.getUTCMinutes()
  );
}

export function excelSerialToDatetimeLocal(serial: number): string {
  // Dynamic import pattern avoided — caller passes parts from XLSX.SSF.parse_date_code when available.
  // Fallback for raw serial without SSF: whole days + fractional time (Excel epoch).
  const wholeDays = Math.floor(serial);
  const timeFraction = serial - wholeDays;
  const epoch = Date.UTC(1899, 11, 30);
  const ms = epoch + wholeDays * 86400000 + Math.round(timeFraction * 86400000);
  return jsDateFromExcelToDatetimeLocal(new Date(ms));
}

/** Parse Excel display text (e.g. 11/4/2014 or 8/5/25 12:01 AM) without timezone drift */
export function excelDisplayToDatetimeLocal(value: unknown): string {
  const text = trim(value);
  if (!text) return '';

  const ampmMatch = text.match(
    /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)$/i
  );
  if (ampmMatch) {
    return partsToDatetimeLocal(
      parseInt(ampmMatch[1], 10),
      parseInt(ampmMatch[2], 10),
      normalizeYear(parseInt(ampmMatch[3], 10)),
      parseAmPmHours(parseInt(ampmMatch[4], 10), ampmMatch[7]),
      parseInt(ampmMatch[5], 10)
    );
  }

  const twentyFourMatch = text.match(
    /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?$/
  );
  if (twentyFourMatch) {
    return partsToDatetimeLocal(
      parseInt(twentyFourMatch[1], 10),
      parseInt(twentyFourMatch[2], 10),
      normalizeYear(parseInt(twentyFourMatch[3], 10)),
      parseInt(twentyFourMatch[4], 10),
      parseInt(twentyFourMatch[5], 10)
    );
  }

  const dateOnlyMatch = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
  if (dateOnlyMatch) {
    return partsToDatetimeLocal(
      parseInt(dateOnlyMatch[1], 10),
      parseInt(dateOnlyMatch[2], 10),
      normalizeYear(parseInt(dateOnlyMatch[3], 10)),
      0,
      0
    );
  }

  const isoDateMatch = text.match(/^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/);
  if (isoDateMatch) {
    const hasTime = isoDateMatch[4] !== undefined;
    return partsToDatetimeLocal(
      parseInt(isoDateMatch[2], 10),
      parseInt(isoDateMatch[3], 10),
      parseInt(isoDateMatch[1], 10),
      hasTime ? parseInt(isoDateMatch[4], 10) : 0,
      hasTime ? parseInt(isoDateMatch[5]!, 10) : 0
    );
  }

  return '';
}

export function serialPartsToDatetimeLocal(parts: {
  y: number;
  m: number;
  d: number;
  H: number;
  M: number;
}): string {
  return partsToDatetimeLocal(parts.m, parts.d, parts.y, parts.H, parts.M);
}

function partsToDatetimeLocal(
  month: number,
  day: number,
  year: number,
  hours: number,
  minutes: number
): string {
  return `${year}-${pad(month)}-${pad(day)}T${pad(hours)}:${pad(minutes)}`;
}

function normalizeYear(year: number): number {
  return year < 100 ? 2000 + year : year;
}

function parseAmPmHours(hours: number, ampm: string): number {
  const period = ampm.toUpperCase();
  if (period === 'PM' && hours !== 12) return hours + 12;
  if (period === 'AM' && hours === 12) return 0;
  return hours;
}

function trim(v: unknown): string {
  return v === null || v === undefined ? '' : String(v).trim();
}

export function formatDateTime(value: unknown): string {
  const d = parseDate(value);
  if (!d) return trim(value);
  const mm = pad(d.getMonth() + 1);
  const dd = pad(d.getDate());
  const yyyy = d.getFullYear();
  const hh = pad(d.getHours());
  const mi = pad(d.getMinutes());
  const ss = pad(d.getSeconds());
  return `${mm}/${dd}/${yyyy} ${hh}:${mi}:${ss}`;
}

export function formatDateTimeAmPm(value: unknown): string {
  const d = parseDate(value);
  if (!d) return '';
  const base = formatDateTime(d);
  const hours = d.getHours();
  const ampm = hours >= 12 ? 'pm' : 'am';
  return `${base} ${ampm}`;
}

export function add12Months(value: unknown): string {
  const d = parseDate(value);
  if (!d) return '';
  const result = new Date(d);
  result.setMonth(result.getMonth() + 12);
  return formatDateTimeAmPm(result);
}

export function isMidnight(value: unknown): boolean {
  const d = parseDate(value);
  if (!d) return false;
  return d.getHours() === 0 && d.getMinutes() === 0 && d.getSeconds() === 0;
}

function datetimeLocalFromDate(d: Date, policy: MidnightTimePolicy): string {
  const { hours, minutes } = midnightReplacementTime(policy);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(hours)}:${pad(minutes)}`;
}

/** Replace an exact-midnight time with the chosen Voyager time; any other time (12:00 PM, 12:01 AM) is real data. */
export function applyVoyagerTimePolicy(
  value: string,
  policy: MidnightTimePolicy = DEFAULT_MIDNIGHT_TIME_POLICY
): string {
  const text = trim(value);
  if (!text || !isMidnight(text)) return text;
  const d = parseDate(text);
  if (!d) return text;
  return datetimeLocalFromDate(d, policy);
}


export function formatVoyagerDateTime(
  value: unknown,
  policy: MidnightTimePolicy = DEFAULT_MIDNIGHT_TIME_POLICY
): string {
  const normalized =
    typeof value === 'string' ? applyVoyagerTimePolicy(value, policy) : value;
  const d = parseDate(normalized);
  if (!d) return trim(value);
  if (d.getHours() === 0 && d.getMinutes() === 0) {
    const { hours, minutes } = midnightReplacementTime(policy);
    d.setHours(hours, minutes, 0, 0);
  }
  return formatDateTime(d);
}

export function adjustCommentDateTime(
  value: unknown,
  policy: MidnightTimePolicy = DEFAULT_MIDNIGHT_TIME_POLICY
): string {
  return formatVoyagerDateTime(value, policy);
}

export function generateUniqueId(): string {
  const now = new Date();
  const yy = String(now.getFullYear()).slice(-2);
  const MM = pad(now.getMonth() + 1);
  const dd = pad(now.getDate());
  const hh = pad(now.getHours());
  const mm = pad(now.getMinutes());
  const ss = pad(now.getSeconds());
  return `AFF${yy}${MM}${dd}${hh}${mm}${ss}`;
}

export function rowUniqueId(uniqueId: string, rowIndex: number): string {
  return `${uniqueId}${String(rowIndex).padStart(4, '0')}`;
}

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

import { ColumnDef, IMPORT_COLUMN_DEFS } from '../models/column-definitions';
import { ImportRow } from '../models/waitlist.models';
import { parseDate, toDatetimeLocal } from './date-utils';
import { getImportFieldValue } from './import-row-field.utils';
import { trimString } from './string-utils';

/** How the rows of one duplicate name compare. */
export type DuplicateMatch = 'identical' | 'same-date' | 'some-dates' | 'different-dates';

export interface CompareField {
  key: string;
  header: string;
  values: string[];
  differs: boolean;
}

export function duplicateGroupKey(propertyIndex: number, firstName: string, lastName: string): string {
  const norm = (v: string) => trimString(v).replace(/\s+/g, ' ').toLowerCase();
  return `${propertyIndex}|${norm(firstName)}|${norm(lastName)}`;
}

/** Trimmed field value for grid sizing and duplicate comparison. */
export function importFieldValue(row: ImportRow, key: string): string {
  return trimString(getImportFieldValue(row, key));
}

/** Value used to decide whether two cells are the same (dates to the minute, text ignoring case and spacing). */
function comparableValue(col: ColumnDef, row: ImportRow): string {
  const raw = importFieldValue(row, col.key);
  if (col.type === 'date') {
    return toDatetimeLocal(raw) || raw;
  }
  return raw.replace(/\s+/g, ' ').toLowerCase();
}

const APPLICATION_DATE = IMPORT_COLUMN_DEFS.find(col => col.key === 'dtApplication')!;

function applicationDate(row: ImportRow): string {
  return comparableValue(APPLICATION_DATE, row);
}

export function duplicateMatch(rows: ImportRow[]): DuplicateMatch {
  const identical = rows.every(row =>
    IMPORT_COLUMN_DEFS.every(col => comparableValue(col, row) === comparableValue(col, rows[0]))
  );
  if (identical) return 'identical';
  const dates = new Set(rows.map(applicationDate));
  if (dates.size === 1) return 'same-date';
  return dates.size < rows.length ? 'some-dates' : 'different-dates';
}

export function formatCompareValue(col: ColumnDef, raw: string): string {
  if (col.type !== 'date' || !raw) return raw;
  const d = parseDate(raw);
  if (!d) return raw;
  const pad = (n: number) => String(n).padStart(2, '0');
  const hours = d.getHours() % 12 || 12;
  const ampm = d.getHours() < 12 ? 'AM' : 'PM';
  return `${pad(d.getMonth() + 1)}/${pad(d.getDate())}/${d.getFullYear()} ${hours}:${pad(d.getMinutes())} ${ampm}`;
}

/** Field-by-field comparison; fields empty on every row are left out unless includeEmpty. */
export function compareFields(rows: ImportRow[], includeEmpty = false): CompareField[] {
  return IMPORT_COLUMN_DEFS.flatMap(col => {
    const values = rows.map(row => importFieldValue(row, col.key));
    if (!includeEmpty && values.every(v => v === '')) return [];
    const comparable = rows.map(row => comparableValue(col, row));
    return [
      {
        key: col.key,
        header: col.header,
        values: values.map(v => formatCompareValue(col, v)),
        differs: comparable.some(v => v !== comparable[0])
      }
    ];
  });
}

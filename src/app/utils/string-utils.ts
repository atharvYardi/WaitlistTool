export function trimString(value: unknown): string {
  if (value === null || value === undefined) return '';
  return String(value).trim();
}

export const WAITLIST_COMMENT_MAX_LENGTH = 200;

export function commentToSingleLine(value: string): string {
  let t = trimString(value);
  t = t.replace(/\r\n/g, ' ').replace(/\r/g, ' ').replace(/\n/g, ' ');
  while (t.includes('  ')) {
    t = t.replace(/  /g, ' ');
  }
  return t.trim();
}

export function commentExceedsMax(value: string, max = WAITLIST_COMMENT_MAX_LENGTH): boolean {
  return commentToSingleLine(value).length > max;
}

/** Match validation: single-line, then keep the first `max` characters. */
export function truncateCommentToMax(value: string, max = WAITLIST_COMMENT_MAX_LENGTH): string {
  const line = commentToSingleLine(value);
  return line.length > max ? line.slice(0, max) : line;
}

export function firstLineOnly(value: string): string {
  let s = trimString(value);
  const lf = s.indexOf('\n');
  if (lf > -1) s = s.substring(0, lf);
  const cr = s.indexOf('\r');
  if (cr > -1) s = s.substring(0, cr);
  return s.trim();
}

export function escapeCsvField(value: unknown): string {
  const str = value === null || value === undefined ? '' : String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildCsv(headers: string[], rows: unknown[][]): string {
  const lines = [headers.map(escapeCsvField).join(',')];
  for (const row of rows) {
    lines.push(row.map(escapeCsvField).join(','));
  }
  return lines.join('\r\n');
}

/** Excel ETL format: row1=sheet name in A1, row2=headers, row3+=data */
export function buildEtlCsv(sheetName: string, headers: string[], rows: unknown[][]): string {
  const lines = [
    escapeCsvField(sheetName),
    headers.map(escapeCsvField).join(',')
  ];
  for (const row of rows) {
    lines.push(row.map(escapeCsvField).join(','));
  }
  return lines.join('\r\n');
}

/** Yardi .pkg files on Windows are conventionally CRLF-delimited. */
export function joinPackageLines(lines: string[]): string {
  return lines.join('\r\n');
}

/** Section banner for waitlist bulk-import `.pkg` files. */
export function pkgSectionComment(tableLabel: string): string {
  return `/* ${tableLabel} */`;
}

export function indentSql(line: string, spaces = 4): string {
  return `${' '.repeat(spaces)}${line}`;
}

export function wrapIfNotExists(existsSql: string, bodySql: string): string[] {
  return ['IF NOT EXISTS (' + existsSql + ')', 'BEGIN', indentSql(bodySql), 'END'];
}

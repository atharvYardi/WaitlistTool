/** Parse Yardi ETL CSV (sheet name row, header row, data rows) — matches Python read_etl_csv. */
export function parseEtlCsvContent(content: string): { headers: string[]; rows: Record<string, string>[] } {
  const lines = content.split(/\r?\n/).filter(line => line.length > 0);
  if (lines.length < 2) {
    return { headers: [], rows: [] };
  }

  const headers = parseCsvLine(lines[1]).map(h => h.trim());
  const rows: Record<string, string>[] = [];

  for (let i = 2; i < lines.length; i++) {
    const cells = parseCsvLine(lines[i]);
    if (cells.every(c => !c.trim())) {
      continue;
    }
    const padded = [...cells, ...Array(Math.max(0, headers.length - cells.length)).fill('')];
    const row: Record<string, string> = {};
    headers.forEach((h, idx) => {
      row[h] = (padded[idx] ?? '').trim();
    });
    rows.push(row);
  }

  return { headers, rows };
}

function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      out.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out;
}

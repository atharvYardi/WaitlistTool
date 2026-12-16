import { IMPORT_COLUMN_DEFS, PREFERENCE_COLUMN_DEFS } from '../models/column-definitions';
import {
  ImportRow,
  PreferenceRow,
  createEmptyImportRow,
  createEmptyPreferenceRow
} from '../models/waitlist.models';
import {
  excelDisplayToDatetimeLocal,
  excelSerialToDatetimeLocal,
  toDatetimeLocal
} from './date-utils';
import {
  buildHeaderLookup,
  suggestTargetKey
} from './column-mapping.utils';
import { trimString } from './string-utils';

export interface PasteImportResult {
  rows: ImportRow[];
  headerRowUsed: boolean;
  mappedColumnCount: number;
  skippedEmptyRows: number;
  propertyColumnMapped: boolean;
  warnings: string[];
}

export type PasteHeaderMode = 'auto' | 'yes' | 'no';

const IMPORT_COLS = IMPORT_COLUMN_DEFS;
const PREFERENCE_COLS = PREFERENCE_COLUMN_DEFS;
const IMPORT_LOOKUP = buildHeaderLookup(IMPORT_COLS);
const DATE_FIELD_KEYS = new Set(
  IMPORT_COLS.filter(col => col.type === 'date').map(col => col.key)
);
function splitClipboardLine(line: string): string[] {
  const delimiter = line.includes('\t') ? '\t' : line.includes(',') ? ',' : '\t';
  return line.split(delimiter).map(cell => cell.replace(/\u00A0/g, ' ').trim());
}

function htmlClipboardToGrid(html: string): string[][] {
  if (!trimString(html)) {
    return [];
  }
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const table = doc.querySelector('table');
  if (!table) {
    return [];
  }
  const grid: string[][] = [];
  table.querySelectorAll('tr').forEach(tr => {
    const cells = [...tr.querySelectorAll('td, th')].map(cell =>
      (cell.textContent ?? '').replace(/\u00A0/g, ' ').trim()
    );
    if (cells.some(c => c !== '')) {
      grid.push(cells);
    }
  });
  return grid;
}

function gridToClipboardText(grid: string[][]): string {
  return grid.map(row => row.join('\t')).join('\n');
}

/** Prefer tab-separated plain text; fall back to Excel HTML table on clipboard. */
export function clipboardDataToPasteText(data: DataTransfer | null | undefined): string {
  if (!data) {
    return '';
  }
  const plain = (data.getData('text/plain') ?? '').replace(/^\uFEFF/, '');
  const plainGrid = parseClipboardGrid(plain);
  const plainMaxCols = plainGrid.length ? Math.max(...plainGrid.map(r => r.length)) : 0;
  if (plainMaxCols > 1 || plainGrid.length > 1) {
    return plain;
  }
  const htmlGrid = htmlClipboardToGrid(data.getData('text/html') ?? '');
  const htmlMaxCols = htmlGrid.length ? Math.max(...htmlGrid.map(r => r.length)) : 0;
  if (htmlMaxCols > 1 || htmlGrid.length > 1) {
    return gridToClipboardText(htmlGrid);
  }
  return plain;
}

export function clipboardTextLooksLikeGrid(text: string): boolean {
  if (!trimString(text)) {
    return false;
  }
  if (text.includes('\t') || text.includes('\n') || text.includes('\r')) {
    return true;
  }
  const grid = parseClipboardGrid(text);
  if (grid.length === 0) {
    return false;
  }
  const maxCols = Math.max(...grid.map(r => r.length));
  return maxCols > 1 || grid.length > 1;
}

/** Parse Excel clipboard text (tab-separated rows; comma if no tabs). */
export function parseClipboardGrid(text: string): string[][] {
  const normalized = text.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  if (!normalized.trim()) {
    return [];
  }
  const lines = normalized
    .split('\n')
    .filter((line, index, all) => index < all.length - 1 || line.length > 0);
  const useTabs = lines.some(line => line.includes('\t'));
  return lines.map(line => {
    if (useTabs) {
      return line.split('\t').map(cell => cell.replace(/\u00A0/g, ' ').trim());
    }
    return splitClipboardLine(line);
  });
}

function countHeaderMatches(cells: string[]): number {
  let matches = 0;
  for (const cell of cells) {
    if (!cell) continue;
    if (suggestTargetKey(cell, IMPORT_COLS, IMPORT_LOOKUP)) {
      matches++;
    }
  }
  return matches;
}

function cellLooksLikeDataValue(cell: string): boolean {
  const t = trimString(cell);
  if (!t) {
    return false;
  }
  if (/^\d{1,2}\/\d{1,2}\/\d{2,4}/.test(t)) {
    return true;
  }
  if (/^\d{4}-\d{2}-\d{2}/.test(t)) {
    return true;
  }
  if (/@/.test(t)) {
    return true;
  }
  if (/^\d{5}(-\d{4})?$/.test(t)) {
    return true;
  }
  if (/^\+?\d[\d\s().-]{7,}$/.test(t)) {
    return true;
  }
  if (/^\d+(\.\d+)?$/.test(t)) {
    return true;
  }
  return false;
}

/** True only when every non-empty cell is a known column title (not resident data). */
export function rowIsLikelyHeaderRow(cells: string[]): boolean {
  const nonEmpty = cells.filter(c => trimString(c));
  if (nonEmpty.length < 2) {
    return false;
  }
  for (const cell of nonEmpty) {
    if (cellLooksLikeDataValue(cell)) {
      return false;
    }
    if (!suggestTargetKey(cell, IMPORT_COLS, IMPORT_LOOKUP)) {
      return false;
    }
  }
  return true;
}

function shouldUseHeaderRow(
  grid: string[][],
  headerMode: PasteHeaderMode
): boolean {
  if (headerMode === 'yes') {
    return grid.length > 0;
  }
  if (headerMode === 'no') {
    return false;
  }
  return rowIsLikelyHeaderRow(grid[0] ?? []);
}

function cloneImportRow(row: ImportRow): ImportRow {
  return {
    ...row,
    preferences: [...row.preferences],
    properties: [...row.properties],
    commentDateTimes: [...row.commentDateTimes],
    comments: [...row.comments],
    invalidFields: row.invalidFields ? new Set(row.invalidFields) : undefined
  };
}

export interface SpreadsheetPasteResult {
  cellsUpdated: number;
  rowsAdded: number;
  headerRowSkipped: boolean;
  pasteRowCount: number;
  pasteColCount: number;
  warnings: string[];
}

/** Excel-style paste: fill right and down from a starting cell. */
export function applyGridToImportRows(
  importRows: ImportRow[],
  grid: string[][],
  startRowIndex: number,
  startColIndex: number,
  defaultPropertyCode: string
): { rows: ImportRow[]; result: SpreadsheetPasteResult } {
  const warnings: string[] = [];
  if (grid.length === 0) {
    return {
      rows: importRows,
      result: {
        cellsUpdated: 0,
        rowsAdded: 0,
        headerRowSkipped: false,
        pasteRowCount: 0,
        pasteColCount: 0,
        warnings: ['Clipboard is empty.']
      }
    };
  }

  let rows = importRows.length > 0 ? importRows.map(cloneImportRow) : [createEmptyImportRow()];
  let rowsAdded = 0;
  let cellsUpdated = 0;
  const neededRows = startRowIndex + grid.length;
  while (rows.length < neededRows) {
    rows.push(createEmptyImportRow());
    rowsAdded++;
  }

  const pasteColCount = Math.max(0, ...grid.map(r => r.length));
  const propertyColIndex = IMPORT_COLS.findIndex(c => c.key === 'property');
  const pasteIncludesProperty =
    propertyColIndex >= 0 &&
    startColIndex <= propertyColIndex &&
    propertyColIndex < startColIndex + pasteColCount;

  for (let pr = 0; pr < grid.length; pr++) {
    const targetRow = rows[startRowIndex + pr];
    const pasteRow = grid[pr];
    for (let pc = 0; pc < pasteColCount; pc++) {
      const colIdx = startColIndex + pc;
      if (colIdx < 0 || colIdx >= IMPORT_COLS.length) {
        continue;
      }
      const fieldKey = IMPORT_COLS[colIdx].key;
      const raw = pasteRow[pc] ?? '';
      const value = trimString(raw) ? pasteCellToValue(fieldKey, raw) : '';
      applyImportFieldValue(targetRow, fieldKey, value);
      if (value) {
        cellsUpdated++;
      }
    }
    if (!trimString(targetRow.property) && defaultPropertyCode && !pasteIncludesProperty) {
      targetRow.property = defaultPropertyCode;
    }
  }

  if (pasteColCount + startColIndex > IMPORT_COLS.length) {
    warnings.push(
      `Some pasted columns extend past the last grid column; extra columns were ignored.`
    );
  }

  return {
    rows,
    result: {
      cellsUpdated,
      rowsAdded,
      headerRowSkipped: false,
      pasteRowCount: grid.length,
      pasteColCount,
      warnings
    }
  };
}

/** Parse clipboard; drop a leading header row when it clearly looks like titles (data stays in column order). */
export function preparePasteGrid(
  text: string,
  headerMode: PasteHeaderMode = 'auto'
): { grid: string[][]; headerRowSkipped: boolean } {
  const parsed = parseClipboardGrid(text);
  if (parsed.length === 0) {
    return { grid: parsed, headerRowSkipped: false };
  }
  if (headerMode === 'no') {
    return { grid: parsed, headerRowSkipped: false };
  }
  if (shouldUseHeaderRow(parsed, headerMode)) {
    return { grid: parsed.slice(1), headerRowSkipped: true };
  }
  return { grid: parsed, headerRowSkipped: false };
}

function buildColumnIndexMap(headers: string[] | null): { map: Map<number, string>; propertyMapped: boolean } {
  const map = new Map<number, string>();
  if (headers) {
    headers.forEach((header, index) => {
      const key = header ? suggestTargetKey(header, IMPORT_COLS, IMPORT_LOOKUP) : '';
      if (key) {
        map.set(index, key);
      }
    });
    return { map, propertyMapped: [...map.values()].includes('property') };
  }
  for (let i = 0; i < IMPORT_COLS.length; i++) {
    map.set(i, IMPORT_COLS[i].key);
  }
  return { map, propertyMapped: true };
}

function applyImportFieldValue(row: ImportRow, field: string, value: string): void {
  if (field.startsWith('preferences.')) {
    row.preferences[Number(field.split('.')[1])] = value;
  } else if (field.startsWith('properties.')) {
    row.properties[Number(field.split('.')[1])] = value;
  } else if (field.startsWith('commentDateTimes.')) {
    row.commentDateTimes[Number(field.split('.')[1])] = value;
  } else if (field.startsWith('comments.')) {
    row.comments[Number(field.split('.')[1])] = value;
  } else {
    (row as unknown as Record<string, string>)[field] = value;
  }
}

/** Dates are kept as entered; Verify Data flags 12:00 AM and offers the Voyager fix. */
function pasteCellToValue(fieldKey: string, raw: string): string {
  if (!raw) {
    return '';
  }
  if (DATE_FIELD_KEYS.has(fieldKey)) {
    const fromDisplay = excelDisplayToDatetimeLocal(raw);
    if (fromDisplay) {
      return fromDisplay;
    }
    const serial = Number(raw);
    if (Number.isFinite(serial) && serial > 20000 && serial < 60000) {
      const fromSerial = excelSerialToDatetimeLocal(serial);
      if (fromSerial) {
        return fromSerial;
      }
    }
    const fallback = toDatetimeLocal(raw);
    return fallback || trimString(raw);
  }
  return trimString(raw);
}

function importRowHasData(row: ImportRow): boolean {
  if (trimString(row.firstName) || trimString(row.lastName)) {
    return true;
  }
  const scalarKeys = [
    'property',
    'bedroomSize1',
    'householdSize',
    'dtApplication',
    'unitCode',
    'prospectCode',
    'email',
    'annualIncome'
  ] as const;
  for (const key of scalarKeys) {
    if (trimString(row[key])) {
      return true;
    }
  }
  return row.preferences.some(p => trimString(p)) || row.properties.some(p => trimString(p));
}

function mapGridRowToImportRow(
  cells: string[],
  colMap: Map<number, string>,
  defaultPropertyCode: string,
  propertyColumnMapped: boolean
): ImportRow {
  const row = createEmptyImportRow();
  colMap.forEach((fieldKey, colIndex) => {
    const raw = cells[colIndex] ?? '';
    const value = pasteCellToValue(fieldKey, raw);
    applyImportFieldValue(row, fieldKey, value);
  });
  if (!trimString(row.property) && defaultPropertyCode && !propertyColumnMapped) {
    row.property = defaultPropertyCode;
  }
  return row;
}

/** Turn clipboard grid into import rows (header row auto-detected). */
export function pastedGridToImportRows(
  grid: string[][],
  defaultPropertyCode = '',
  headerMode: PasteHeaderMode = 'auto'
): PasteImportResult {
  const emptyResult = (warnings: string[]): PasteImportResult => ({
    rows: [],
    headerRowUsed: false,
    mappedColumnCount: 0,
    skippedEmptyRows: 0,
    propertyColumnMapped: false,
    warnings
  });

  const warnings: string[] = [];
  if (grid.length === 0) {
    return emptyResult(['Clipboard is empty.']);
  }

  const headerRowUsed = shouldUseHeaderRow(grid, headerMode);
  const dataStart = headerRowUsed ? 1 : 0;
  const headers = headerRowUsed ? grid[0] : null;
  const { map: colMap, propertyMapped: propertyColumnMapped } = buildColumnIndexMap(headers);
  if (colMap.size === 0) {
    return emptyResult([
      headerRowUsed
        ? 'Could not match pasted header row to waitlist columns. Try “First row is not headers” or paste columns in the same order as the grid below.'
        : 'No columns to import.'
    ]);
  }

  if (!headerRowUsed && grid[0].length > IMPORT_COLS.length) {
    warnings.push(
      `Pasted ${grid[0].length} columns; using the first ${IMPORT_COLS.length} in grid order.`
    );
  }

  const rows: ImportRow[] = [];
  let skippedEmptyRows = 0;
  for (let r = dataStart; r < grid.length; r++) {
    const mapped = mapGridRowToImportRow(
      grid[r],
      colMap,
      defaultPropertyCode,
      propertyColumnMapped
    );
    if (importRowHasData(mapped)) {
      rows.push(mapped);
    } else {
      skippedEmptyRows++;
    }
  }

  if (rows.length === 0) {
    warnings.push(
      'No data rows found after paste. Include a header row, or turn off “First row is headers” if you pasted data only.'
    );
  }

  return {
    rows,
    headerRowUsed,
    mappedColumnCount: colMap.size,
    skippedEmptyRows,
    propertyColumnMapped,
    warnings
  };
}

export function clipboardTextToImportRows(
  text: string,
  defaultPropertyCode = '',
  headerMode: PasteHeaderMode = 'auto'
): PasteImportResult {
  return pastedGridToImportRows(parseClipboardGrid(text), defaultPropertyCode, headerMode);
}

function clonePreferenceRow(row: PreferenceRow): PreferenceRow {
  return { ...row };
}

function normalizePreferenceTypePaste(raw: string): string {
  const t = trimString(raw);
  if (!t) {
    return '';
  }
  const lower = t.toLowerCase();
  if (lower === 'local') {
    return 'Local';
  }
  if (lower === 'targeted funding' || lower === 'targeted') {
    return 'Targeted Funding';
  }
  return t;
}

function pasteCellToPreferenceValue(fieldKey: string, raw: string): string {
  const value = trimString(raw);
  if (!value) {
    return '';
  }
  if (fieldKey === 'preferenceType') {
    return normalizePreferenceTypePaste(value);
  }
  return value;
}

/** Excel-style paste into the preferences grid from a starting cell. */
export function applyGridToPreferenceRows(
  preferenceRows: PreferenceRow[],
  grid: string[][],
  startRowIndex: number,
  startColIndex: number,
  defaultPropertyCode: string
): { rows: PreferenceRow[]; result: SpreadsheetPasteResult } {
  const warnings: string[] = [];
  if (grid.length === 0) {
    return {
      rows: preferenceRows,
      result: {
        cellsUpdated: 0,
        rowsAdded: 0,
        headerRowSkipped: false,
        pasteRowCount: 0,
        pasteColCount: 0,
        warnings: ['Clipboard is empty.']
      }
    };
  }

  let rows =
    preferenceRows.length > 0 ? preferenceRows.map(clonePreferenceRow) : [createEmptyPreferenceRow()];
  let rowsAdded = 0;
  let cellsUpdated = 0;
  const neededRows = startRowIndex + grid.length;
  while (rows.length < neededRows) {
    rows.push(createEmptyPreferenceRow());
    rowsAdded++;
  }

  const pasteColCount = Math.max(0, ...grid.map(r => r.length));
  const propertyColIndex = PREFERENCE_COLS.findIndex(c => c.key === 'property');
  const pasteIncludesProperty =
    propertyColIndex >= 0 &&
    startColIndex <= propertyColIndex &&
    propertyColIndex < startColIndex + pasteColCount;

  for (let pr = 0; pr < grid.length; pr++) {
    const targetRow = rows[startRowIndex + pr];
    const pasteRow = grid[pr];
    for (let pc = 0; pc < pasteColCount; pc++) {
      const colIdx = startColIndex + pc;
      if (colIdx < 0 || colIdx >= PREFERENCE_COLS.length) {
        continue;
      }
      const fieldKey = PREFERENCE_COLS[colIdx].key;
      const raw = pasteRow[pc] ?? '';
      const value = trimString(raw) ? pasteCellToPreferenceValue(fieldKey, raw) : '';
      (targetRow as unknown as Record<string, string>)[fieldKey] = value;
      if (value) {
        cellsUpdated++;
      }
    }
    if (!trimString(targetRow.property) && defaultPropertyCode && !pasteIncludesProperty) {
      targetRow.property = defaultPropertyCode;
    }
  }

  if (pasteColCount + startColIndex > PREFERENCE_COLS.length) {
    warnings.push(
      `Some pasted columns extend past the last grid column; extra columns were ignored.`
    );
  }

  return {
    rows,
    result: {
      cellsUpdated,
      rowsAdded,
      headerRowSkipped: false,
      pasteRowCount: grid.length,
      pasteColCount,
      warnings
    }
  };
}

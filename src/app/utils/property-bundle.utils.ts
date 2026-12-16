import { ExcelImportResult } from '../models/excel-import.model';
import {
  createEmptyImportRow,
  createEmptyPreferenceRow,
  ImportRow,
  ImportSettings,
  PreferenceRow,
  PropertyBundle
} from '../models/waitlist.models';
import { trimString } from './string-utils';

const DEFAULT_SETTINGS: ImportSettings = {
  agent: 'N/A',
  source: 'N/A',
  firstContactType: 'Call'
};

export function nextDefaultPropertyCode(existing: PropertyBundle[]): string {
  const used = new Set(existing.map(b => trimString(b.propertyCode).toLowerCase()));
  let n = 1;
  while (used.has(`property ${n}`)) {
    n++;
  }
  return `Property ${n}`;
}

export function createEmptyPropertyBundle(propertyCode = 'Property 1'): PropertyBundle {
  return {
    propertyCode,
    fileName: '',
    importRows: [createEmptyImportRow()],
    preferences: [createEmptyPreferenceRow()],
    importSettings: { ...DEFAULT_SETTINGS },
    errorCount: 0,
    isValid: null
  };
}

export function isNonEmptyImportRow(row: ImportRow): boolean {
  return !!(row.property.trim() || row.firstName.trim() || row.lastName.trim());
}

export function getNonEmptyImportRows(rows: ImportRow[]): ImportRow[] {
  return rows.filter(isNonEmptyImportRow);
}

/** True when no cell in the row holds a value (the grid's trailing entry row). */
export function isBlankImportRow(row: ImportRow | undefined): boolean {
  if (!row) return true;
  for (const [key, value] of Object.entries(row)) {
    if (key === 'invalidFields' || key === 'warningFields') continue;
    if (Array.isArray(value) ? value.some(v => trimString(v)) : trimString(value)) {
      return false;
    }
  }
  return true;
}

/** Index of the first row in the trailing run of blank rows (or rows.length when none). */
export function entryImportRowIndex(rows: ImportRow[]): number {
  let index = rows.length;
  while (index > 0 && isBlankImportRow(rows[index - 1])) {
    index--;
  }
  return index;
}

/** Rows holding any value, with their index in the full importRows array (for grid edit binding). */
export function indexedFilledImportRows(
  rows: ImportRow[]
): { row: ImportRow; index: number }[] {
  return rows
    .map((row, index) => ({ row, index }))
    .filter(({ row }) => !isBlankImportRow(row));
}

export function isNonEmptyPreferenceRow(row: PreferenceRow): boolean {
  return !!(trimString(row.property) || trimString(row.preferenceCode));
}

export function getNonEmptyPreferences(preferences: PreferenceRow[]): PreferenceRow[] {
  return preferences.filter(isNonEmptyPreferenceRow);
}

export function getPreferencesForProperty(bundle: PropertyBundle): PreferenceRow[] {
  const propertyCode = trimString(bundle.propertyCode).toLowerCase();
  return getNonEmptyPreferences(bundle.preferences).filter(p => {
    const prefProperty = trimString(p.property).toLowerCase();
    return !prefProperty || prefProperty === propertyCode;
  });
}

function propertyCodeFromImportRows(
  rows: ImportRow[],
  fileName: string,
  fallback: string
): string {
  const fromData = trimString(rows[0]?.property);
  if (fromData) return fromData;

  const fromFile = trimString(fileName).replace(/\.(xlsm|xlsx|xls)$/i, '').trim();
  return fromFile || fallback;
}

export function derivePropertyCode(result: ExcelImportResult): string {
  return propertyCodeFromImportRows(
    getNonEmptyImportRows(result.importRows),
    result.fileName,
    'Unknown Property'
  );
}

/** Voyager property code from import data (Property column), used for tabs and ETL folders. */
export function resolvePropertyCodeFromBundle(bundle: PropertyBundle): string {
  return propertyCodeFromImportRows(
    getNonEmptyImportRows(bundle.importRows),
    bundle.fileName,
    trimString(bundle.propertyCode) || 'Unknown Property'
  );
}

export function createPropertyBundleFromResult(result: ExcelImportResult): PropertyBundle {
  const propertyCode = derivePropertyCode(result);
  const settings: ImportSettings = { ...DEFAULT_SETTINGS };

  if (result.importSettings.agent) settings.agent = result.importSettings.agent;
  if (result.importSettings.source) settings.source = result.importSettings.source;
  if (result.importSettings.firstContactType) {
    settings.firstContactType = result.importSettings.firstContactType;
  }

  return {
    propertyCode,
    fileName: result.fileName,
    importRows: result.importRows,
    preferences: result.preferences,
    importSettings: settings,
    errorCount: 0,
    isValid: null
  };
}

export function applyInvalidHighlights(
  allRows: ImportRow[],
  nonEmptyRows: ImportRow[],
  invalidCells: Map<number, Set<string>>,
  warningCells: Map<number, Set<string>> = new Map()
): ImportRow[] {
  const nonEmptyIndex = new Map<ImportRow, number>();
  nonEmptyRows.forEach((row, idx) => nonEmptyIndex.set(row, idx));

  return allRows.map(row => {
    const idx = nonEmptyIndex.get(row);
    return {
      ...row,
      invalidFields: new Set(idx !== undefined ? invalidCells.get(idx) : undefined),
      warningFields: new Set(idx !== undefined ? warningCells.get(idx) : undefined)
    };
  });
}

export function countInvalidCells(invalidCells: Map<number, Set<string>>): number {
  let total = 0;
  invalidCells.forEach(fields => {
    total += fields.size;
  });
  return total;
}

export function isExcelFile(file: File): boolean {
  if (/^~\$/i.test(file.name)) {
    return false;
  }
  return /\.(xlsm|xlsx|xls)$/i.test(file.name);
}

export function sanitizeFolderName(name: string): string {
  return name.replace(/[<>:"/\\|?*]/g, '_').trim() || 'Property';
}

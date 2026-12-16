import { Injectable } from '@angular/core';
import * as XLSX from 'xlsx';
import { IMPORT_COLUMN_DEFS, PREFERENCE_COLUMN_DEFS } from '../models/column-definitions';
import { ExcelImportResult } from '../models/excel-import.model';
import {
  ExcelInspectResult,
  ImportFileOptions
} from '../models/column-mapping.model';
import {
  buildHeaderLookup,
  buildMappingEntries,
  countUnmapped,
  missingRequiredImportKeys,
  normalizeHeaderKey
} from '../utils/column-mapping.utils';
import {
  createEmptyImportRow,
  createEmptyPreferenceRow,
  ImportRow,
  ImportSettings,
  PreferenceRow
} from '../models/waitlist.models';
import {
  excelDisplayToDatetimeLocal,
  excelSerialToDatetimeLocal,
  jsDateFromExcelToDatetimeLocal,
  serialPartsToDatetimeLocal,
  toDatetimeLocal
} from '../utils/date-utils';
import { yieldToMain } from '../utils/async-utils';
import { trimString } from '../utils/string-utils';

@Injectable({ providedIn: 'root' })
export class ExcelImportService {
  private readonly importLookup = buildHeaderLookup(IMPORT_COLUMN_DEFS);
  private readonly preferenceLookup = buildHeaderLookup(PREFERENCE_COLUMN_DEFS);
  private readonly dateFieldKeys = new Set(
    IMPORT_COLUMN_DEFS.filter(col => col.type === 'date').map(col => col.key)
  );

  async inspectFile(file: File, savedMappings?: {
    importMappings?: Record<string, string>;
    preferenceMappings?: Record<string, string>;
    importSheetName?: string;
    preferenceSheetName?: string;
  }): Promise<ExcelInspectResult> {
    const workbook = await this.readWorkbook(file);
    const sheetNames = workbook.SheetNames;
    const importSheetName = savedMappings?.importSheetName
      ?? this.resolveImportSheetName(workbook)
      ?? sheetNames[0]
      ?? '';
    const preferenceSheetName = savedMappings?.preferenceSheetName
      ?? this.resolvePreferenceSheetName(workbook);

    const importHeaders = importSheetName ? this.readHeaderRow(workbook.Sheets[importSheetName]) : [];
    const preferenceHeaders = preferenceSheetName ? this.readHeaderRow(workbook.Sheets[preferenceSheetName]) : [];

    const importEntries = buildMappingEntries(
      importHeaders,
      IMPORT_COLUMN_DEFS,
      this.importLookup,
      savedMappings?.importMappings
    );
    const preferenceEntries = buildMappingEntries(
      preferenceHeaders,
      PREFERENCE_COLUMN_DEFS,
      this.preferenceLookup,
      savedMappings?.preferenceMappings
    );

    const isStandardTemplate = !!this.findSheet(workbook, 'Import_Data', 'IMPORT_DATA');

    return {
      fileName: file.name,
      sheetNames,
      importSheetName,
      preferenceSheetName,
      importHeaders,
      preferenceHeaders,
      importEntries,
      preferenceEntries,
      unmappedImportCount: countUnmapped(importEntries),
      unmappedPreferenceCount: countUnmapped(preferenceEntries),
      missingRequiredImport: missingRequiredImportKeys(importEntries),
      isStandardTemplate
    };
  }

  async importFromFile(file: File, options: ImportFileOptions = {}): Promise<ExcelImportResult> {
    const errors: string[] = [];
    const warnings: string[] = [];

    try {
      const workbook = await this.readWorkbook(file);

      const importSheetName = options.importSheetName ?? this.resolveImportSheetName(workbook);
      const prefSheetName = options.preferenceSheetName === null
        ? null
        : (options.preferenceSheetName ?? this.resolvePreferenceSheetName(workbook));

      if (!importSheetName) {
        errors.push('No worksheet with column headers was found in the uploaded file.');
        return this.failedResult(file.name, errors);
      }

      const importSheet = workbook.Sheets[importSheetName];
      const prefSheet = prefSheetName ? workbook.Sheets[prefSheetName] : null;
      const settingsSheet = this.findSheet(workbook, 'Validation_ETL_Generation', 'VALIDATION_ETL_GENERATION');

      const importRows = await this.parseImportSheet(
        importSheet,
        warnings,
        options.importMappings ?? {},
        importSheetName
      );
      const preferences = prefSheet
        ? this.parsePreferencesSheet(prefSheet, warnings, options.preferenceMappings ?? {}, prefSheetName!)
        : [];
      const importSettings = settingsSheet ? this.parseImportSettings(settingsSheet) : {};

      if (importRows.length === 0) {
        warnings.push(`No data rows found on "${importSheetName}" (rows 2 and below).`);
      }

      if (!prefSheet && options.preferenceSheetName !== null) {
        warnings.push('Preferences sheet not found — preferences were not imported.');
      } else if (prefSheet && preferences.length === 0) {
        warnings.push('No preference rows found on Preferences sheet.');
      }

      return {
        success: true,
        importRows: importRows.length > 0 ? importRows : [createEmptyImportRow()],
        preferences: preferences.length > 0 ? preferences : [createEmptyPreferenceRow()],
        importSettings,
        importRowCount: importRows.length,
        preferenceRowCount: preferences.length,
        fileName: file.name,
        errors,
        warnings,
        usedColumnMapping: this.mappingWasUsed(options)
      };
    } catch (e) {
      errors.push(`Failed to read Excel file: ${(e as Error).message}`);
      return this.failedResult(file.name, errors);
    }
  }

  private mappingWasUsed(options: ImportFileOptions): boolean {
    return !!(
      options.importMappings && Object.keys(options.importMappings).length > 0 ||
      options.preferenceMappings && Object.keys(options.preferenceMappings).length > 0 ||
      options.importSheetName ||
      options.preferenceSheetName
    );
  }

  private async readWorkbook(file: File): Promise<XLSX.WorkBook> {
    const buffer = await file.arrayBuffer();
    return XLSX.read(buffer, { type: 'array', cellDates: true, cellNF: true, cellText: true });
  }

  private readHeaderRow(sheet: XLSX.WorkSheet): string[] {
    const matrix = XLSX.utils.sheet_to_json<(string | number | Date | null)[]>(sheet, {
      header: 1,
      defval: '',
      raw: true
    });
    if (matrix.length === 0) return [];
    return matrix[0].map(h => trimString(h));
  }

  private resolveImportSheetName(workbook: XLSX.WorkBook): string | null {
    const named = this.findSheetName(workbook, 'Import_Data', 'IMPORT_DATA');
    if (named) return named;
    return this.bestDataSheetName(workbook);
  }

  private resolvePreferenceSheetName(workbook: XLSX.WorkBook): string | null {
    return this.findSheetName(workbook, 'Preferences', 'PREFERENCES');
  }

  private bestDataSheetName(workbook: XLSX.WorkBook): string | null {
    let best: { name: string; cols: number } | null = null;
    for (const name of workbook.SheetNames) {
      const headers = this.readHeaderRow(workbook.Sheets[name]).filter(Boolean);
      if (headers.length >= 3 && (!best || headers.length > best.cols)) {
        best = { name, cols: headers.length };
      }
    }
    return best?.name ?? workbook.SheetNames[0] ?? null;
  }

  private failedResult(fileName: string, errors: string[]): ExcelImportResult {
    return {
      success: false,
      importRows: [createEmptyImportRow()],
      preferences: [createEmptyPreferenceRow()],
      importSettings: {},
      importRowCount: 0,
      preferenceRowCount: 0,
      fileName,
      errors,
      warnings: [],
      usedColumnMapping: false
    };
  }

  private findSheetName(workbook: XLSX.WorkBook, ...candidates: string[]): string | null {
    for (const candidate of candidates) {
      const normalized = candidate.replace(/[_\s]/g, '').toLowerCase();
      const sheetName = workbook.SheetNames.find(
        name => name.replace(/[_\s]/g, '').toLowerCase() === normalized
      );
      if (sheetName) return sheetName;
    }
    return null;
  }

  private findSheet(workbook: XLSX.WorkBook, ...candidates: string[]): XLSX.WorkSheet | null {
    const name = this.findSheetName(workbook, ...candidates);
    return name ? workbook.Sheets[name] : null;
  }

  private async parseImportSheet(
    sheet: XLSX.WorkSheet,
    warnings: string[],
    userMappings: Record<string, string>,
    sheetLabel: string
  ): Promise<ImportRow[]> {
    const matrix = XLSX.utils.sheet_to_json<(string | number | Date | null)[]>(sheet, {
      header: 1,
      defval: '',
      raw: true
    });

    if (matrix.length < 2) return [];

    const headerRow = matrix[0].map(h => trimString(h));
    const colFieldMap = this.buildColumnFieldMap(
      headerRow,
      this.importLookup,
      userMappings,
      warnings,
      sheetLabel
    );

    const keyCols = this.getImportKeyColumns(colFieldMap);
    const rows: ImportRow[] = [];
    let parsedSinceYield = 0;

    for (let r = 1; r < matrix.length; r++) {
      const rawRow = matrix[r];
      if (!this.isImportDataRow(rawRow, keyCols)) continue;
      rows.push(this.mapImportRow(sheet, r, rawRow, colFieldMap));
      parsedSinceYield++;
      if (parsedSinceYield >= 250) {
        parsedSinceYield = 0;
        await yieldToMain();
      }
    }

    return rows;
  }

  private getImportKeyColumns(colFieldMap: Map<number, string>): {
    propertyCol?: number;
    firstNameCol?: number;
    lastNameCol?: number;
  } {
    let propertyCol: number | undefined;
    let firstNameCol: number | undefined;
    let lastNameCol: number | undefined;
    colFieldMap.forEach((field, colIndex) => {
      if (field === 'property') propertyCol = colIndex;
      else if (field === 'firstName') firstNameCol = colIndex;
      else if (field === 'lastName') lastNameCol = colIndex;
    });
    return { propertyCol, firstNameCol, lastNameCol };
  }

  private parsePreferencesSheet(
    sheet: XLSX.WorkSheet,
    warnings: string[],
    userMappings: Record<string, string>,
    sheetLabel: string
  ): PreferenceRow[] {
    const matrix = XLSX.utils.sheet_to_json<(string | number | Date | null)[]>(sheet, {
      header: 1,
      defval: '',
      raw: false
    });

    if (matrix.length < 2) return [];

    const headerRow = matrix[0].map(h => trimString(h));
    const colFieldMap = this.buildColumnFieldMap(
      headerRow,
      this.preferenceLookup,
      userMappings,
      warnings,
      sheetLabel
    );

    const rows: PreferenceRow[] = [];
    for (let r = 1; r < matrix.length; r++) {
      const rawRow = matrix[r];
      const row = this.mapPreferenceRow(rawRow, colFieldMap);
      if (row.property || row.preferenceCode || row.weight || row.description) {
        rows.push(row);
      }
    }

    return rows;
  }

  private parseImportSettings(sheet: XLSX.WorkSheet): Partial<ImportSettings> {
    const getCell = (addr: string): string => {
      const cell = sheet[addr];
      if (!cell) return '';
      return trimString(cell.w ?? cell.v);
    };

    const settings: Partial<ImportSettings> = {};
    const agent = getCell('B2');
    const source = getCell('B3');
    const firstContactType = getCell('B4');

    if (agent) settings.agent = agent;
    if (source) settings.source = source;
    if (firstContactType) settings.firstContactType = firstContactType;

    return settings;
  }

  private buildColumnFieldMap(
    headerRow: string[],
    headerLookup: Map<string, string>,
    userMappings: Record<string, string>,
    warnings: string[],
    sheetLabel: string
  ): Map<number, string> {
    const colFieldMap = new Map<number, string>();
    const unmapped: string[] = [];
    const usedFields = new Set<string>();

    headerRow.forEach((header, colIndex) => {
      if (!header) return;
      const normalized = normalizeHeaderKey(header);
      let field = userMappings[normalized] ?? headerLookup.get(normalized) ?? '';

      if (field && usedFields.has(field)) {
        warnings.push(`${sheetLabel}: duplicate mapping for "${header}" → ${field} (skipped).`);
        field = '';
      }

      if (field) {
        colFieldMap.set(colIndex, field);
        usedFields.add(field);
      } else if (!unmapped.includes(header)) {
        unmapped.push(header);
      }
    });

    if (unmapped.length > 0) {
      warnings.push(`${sheetLabel}: unmapped column(s): ${unmapped.join(', ')}`);
    }

    return colFieldMap;
  }

  private isImportDataRow(
    rawRow: (string | number | Date | null)[],
    keyCols: { propertyCol?: number; firstNameCol?: number; lastNameCol?: number }
  ): boolean {
    const property =
      keyCols.propertyCol !== undefined ? trimString(rawRow[keyCols.propertyCol]) : '';
    const firstName =
      keyCols.firstNameCol !== undefined ? trimString(rawRow[keyCols.firstNameCol]) : '';
    const lastName =
      keyCols.lastNameCol !== undefined ? trimString(rawRow[keyCols.lastNameCol]) : '';

    return !!(property || firstName || lastName);
  }

  private mapImportRow(
    sheet: XLSX.WorkSheet,
    rowIndex: number,
    rawRow: (string | number | Date | null)[],
    colFieldMap: Map<number, string>
  ): ImportRow {
    const row = createEmptyImportRow();

    colFieldMap.forEach((field, colIndex) => {
      const raw = rawRow[colIndex];
      const value = this.dateFieldKeys.has(field)
        ? this.getDateCellValue(sheet, rowIndex, colIndex, raw)
        : this.cellToString(raw);
      this.applyFieldValue(row, field, value);
    });

    return row;
  }

  private getDateCellValue(
    sheet: XLSX.WorkSheet,
    rowIndex: number,
    colIndex: number,
    raw: string | number | Date | null | undefined
  ): string {
    const cell = sheet[XLSX.utils.encode_cell({ r: rowIndex, c: colIndex })];

    if (cell?.w) {
      const fromDisplay = excelDisplayToDatetimeLocal(cell.w);
      if (fromDisplay) return fromDisplay;
    }

    if (typeof raw === 'string') {
      const fromDisplay = excelDisplayToDatetimeLocal(raw);
      if (fromDisplay) return fromDisplay;
    }

    if (cell?.v instanceof Date) {
      return jsDateFromExcelToDatetimeLocal(cell.v);
    }

    if (raw instanceof Date) {
      return jsDateFromExcelToDatetimeLocal(raw);
    }

    const serial =
      cell && typeof cell.v === 'number'
        ? cell.v
        : typeof raw === 'number' && Number.isFinite(raw)
          ? raw
          : null;

    if (serial !== null) {
      const parts = XLSX.SSF.parse_date_code(serial);
      if (parts) return serialPartsToDatetimeLocal(parts);
      return excelSerialToDatetimeLocal(serial);
    }

    return toDatetimeLocal(raw);
  }

  private mapPreferenceRow(rawRow: (string | number | Date | null)[], colFieldMap: Map<number, string>): PreferenceRow {
    const row = createEmptyPreferenceRow();

    colFieldMap.forEach((field, colIndex) => {
      const value = this.cellToString(rawRow[colIndex]);
      (row as unknown as Record<string, string>)[field] = value;
    });

    return row;
  }

  private applyFieldValue(row: ImportRow, field: string, value: string): void {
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

  private cellToString(value: string | number | Date | null | undefined): string {
    if (value === null || value === undefined || value === '') {
      return '';
    }
    return trimString(value);
  }
}

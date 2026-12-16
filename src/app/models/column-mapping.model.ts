/** Maps a client Excel column header to an internal field key (empty = skip column). */
export interface ColumnMappingEntry {
  sourceHeader: string;
  sourceIndex: number;
  targetKey: string;
}

export interface SheetColumnMappings {
  sheetName: string;
  entries: ColumnMappingEntry[];
}

export interface ColumnMappingProfile {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  importSheetName?: string;
  preferenceSheetName?: string;
  importMappings: Record<string, string>;
  preferenceMappings: Record<string, string>;
}

export interface ExcelInspectResult {
  fileName: string;
  sheetNames: string[];
  importSheetName: string;
  preferenceSheetName: string | null;
  importHeaders: string[];
  preferenceHeaders: string[];
  importEntries: ColumnMappingEntry[];
  preferenceEntries: ColumnMappingEntry[];
  unmappedImportCount: number;
  unmappedPreferenceCount: number;
  missingRequiredImport: string[];
  isStandardTemplate: boolean;
}

export interface ImportFileOptions {
  importSheetName?: string;
  preferenceSheetName?: string | null;
  importMappings?: Record<string, string>;
  preferenceMappings?: Record<string, string>;
}

export const REQUIRED_IMPORT_KEYS = ['property', 'firstName', 'lastName'] as const;

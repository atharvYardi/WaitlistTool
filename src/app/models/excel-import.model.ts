import { ImportRow, ImportSettings, PreferenceRow } from './waitlist.models';

export interface ExcelImportResult {
  success: boolean;
  importRows: ImportRow[];
  preferences: PreferenceRow[];
  importSettings: Partial<ImportSettings>;
  importRowCount: number;
  preferenceRowCount: number;
  fileName: string;
  errors: string[];
  warnings: string[];
  usedColumnMapping?: boolean;
}

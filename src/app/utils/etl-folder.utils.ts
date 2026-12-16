import { PACKAGE_REQUIRED_ETL_FILES } from '../models/package-generation.model';

/** Known ETL filenames written by this app (case-insensitive match on disk). */
export const KNOWN_ETL_FILENAMES = [
  ...PACKAGE_REQUIRED_ETL_FILES,
  'ETL_Residential_ResTenants.CSV',
  'ETL_Affordable_WaitlistPreference.CSV',
  'ETL_Affordable_WaitlistPropertyPreference.CSV',
  'ETL_Affordable_WaitlistProspectPreference.CSV'
] as const;

export function normalizeEtlFilename(name: string): string | null {
  const lower = name.toLowerCase();
  for (const known of KNOWN_ETL_FILENAMES) {
    if (known.toLowerCase() === lower) return known;
  }
  return null;
}

export function missingRequiredEtlFiles(etlFiles: Record<string, string>): string[] {
  return PACKAGE_REQUIRED_ETL_FILES.filter(name => !etlFiles[name]?.trim());
}

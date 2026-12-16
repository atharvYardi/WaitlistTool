export const PACKAGE_REQUIRED_ETL_FILES = [
  'ETL_Residential_ResProspects.CSV',
  'ETL_Affordable_WaitlistProspect.CSV',
  'ETL_Affordable_WaitlistDate.CSV',
  'ETL_Affordable_WaitlistProspectProperty.CSV'
] as const;

/** Optional preference ETL files when generating a `.pkg`. */
export const PACKAGE_PREFERENCE_ETL_FILES = [
  'ETL_Affordable_WaitlistPreference.CSV',
  'ETL_Affordable_WaitlistPropertyPreference.CSV',
  'ETL_Affordable_WaitlistProspectPreference.CSV'
] as const;

export const PACKAGE_OPTIONAL_ETL_FILES = ['ETL_Residential_ResTenants.CSV'] as const;

export interface PackageGenerationInput {
  caseId: string;
  createdBy: string;
  clientId?: string;
  clientName?: string;
  /** Filename → CSV content from ETL step */
  etlFiles: Record<string, string>;
}

export interface PackageGenerationResult {
  pkgFileName: string;
  pkgContent: string;
  propertyCode: string;
  prospectCount: number;
  wlCount: number;
  dateCount: number;
  propCount: number;
  bedroomChoices: number[];
  /** True when preference ETLs were present but not yet written to SQL */
  preferenceEtlsSkipped: string[];
}

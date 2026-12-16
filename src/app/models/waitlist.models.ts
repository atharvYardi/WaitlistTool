export interface ImportRow {
  property: string;
  firstName: string;
  lastName: string;
  bedroomSize1: string;
  householdSize: string;
  dtApplication: string;
  bedroomSize2: string;
  bedroomSize3: string;
  dtRemoved: string;
  dtMoveIn: string;
  unitCode: string;
  address1: string;
  address2: string;
  city: string;
  state: string;
  zip: string;
  homePhone: string;
  cellPhone: string;
  email: string;
  mobilityImpaired: string;
  hearingImpaired: string;
  visuallyImpaired: string;
  annualIncome: string;
  incomeLimit: string;
  amgi: string;
  eligibility236: string;
  gender: string;
  ethnicity: string;
  white: string;
  black: string;
  nativeAmerican: string;
  asian: string;
  pacificIslander: string;
  other: string;
  declinedToReport: string;
  generalComment: string;
  eventComment: string;
  preferences: string[];
  properties: string[];
  prospectCode: string;
  commentDateTimes: string[];
  comments: string[];
  invalidFields?: Set<string>;
  /** Cells flagged by a non-blocking check (possible duplicate applicant). */
  warningFields?: Set<string>;
}

export interface PreferenceRow {
  property: string;
  preferenceCode: string;
  weight: string;
  description: string;
  preferenceType: string;
  longDescription: string;
}

export interface ImportSettings {
  agent: string;
  source: string;
  firstContactType: string;
}

export interface SummaryLogEntry {
  timestamp: Date;
  message: string;
  status?: 'success' | 'error' | 'warning' | 'info';
}

export interface ValidationResult {
  isValid: boolean;
  invalidCells: Map<number, Set<string>>;
  messages: string[];
  /** Non-blocking findings; they do not affect `isValid`. */
  warningCells: Map<number, Set<string>>;
  warnings: string[];
}

/** Applicants in one property with the same first and last name (ignoring case and spacing). */
export interface DuplicateApplicantGroup {
  /** Stable id: property index plus the normalized name. */
  key: string;
  propertyIndex: number;
  propertyCode: string;
  firstName: string;
  lastName: string;
  /** Indexes into the property's `importRows`. */
  rowIndices: number[];
  /** Row numbers as shown in the Applicants grid "#" column. */
  gridRows: number[];
}

export interface GeneratedCsvFile {
  filename: string;
  content: string;
}

export interface PropertyBundle {
  propertyCode: string;
  fileName: string;
  importRows: ImportRow[];
  preferences: PreferenceRow[];
  importSettings: ImportSettings;
  errorCount: number;
  isValid: boolean | null;
}

export interface FolderImportResult {
  success: boolean;
  propertyCount: number;
  totalImportRows: number;
  totalPreferenceRows: number;
  errors: string[];
  warnings: string[];
}

export function createEmptyImportRow(): ImportRow {
  return {
    property: '',
    firstName: '',
    lastName: '',
    bedroomSize1: '',
    householdSize: '',
    dtApplication: '',
    bedroomSize2: '',
    bedroomSize3: '',
    dtRemoved: '',
    dtMoveIn: '',
    unitCode: '',
    address1: '',
    address2: '',
    city: '',
    state: '',
    zip: '',
    homePhone: '',
    cellPhone: '',
    email: '',
    mobilityImpaired: '',
    hearingImpaired: '',
    visuallyImpaired: '',
    annualIncome: '',
    incomeLimit: '',
    amgi: '',
    eligibility236: '',
    gender: '',
    ethnicity: '',
    white: '',
    black: '',
    nativeAmerican: '',
    asian: '',
    pacificIslander: '',
    other: '',
    declinedToReport: '',
    generalComment: '',
    eventComment: '',
    preferences: Array(20).fill(''),
    properties: Array(10).fill(''),
    prospectCode: '',
    commentDateTimes: Array(10).fill(''),
    comments: Array(10).fill(''),
    invalidFields: new Set<string>()
  };
}

export function createEmptyPreferenceRow(): PreferenceRow {
  return {
    property: '',
    preferenceCode: '',
    weight: '',
    description: '',
    preferenceType: '',
    longDescription: ''
  };
}

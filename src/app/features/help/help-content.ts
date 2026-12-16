export type HelpTopicId = 'getting-started' | 'applicants' | 'preferences' | 'generate-etl' | 'column-rules';

export interface HelpTopic {
  id: HelpTopicId;
  title: string;
}

export interface HelpArticle {
  id: string;
  topicId: HelpTopicId;
  title: string;
  /** Extra words matched by the help search (titles are always searched). */
  keywords: string;
}

export interface ValidationRule {
  column: string;
  validation: string;
}

export const HELP_TITLE = 'Affordable Waitlist ETL Help';

export const HELP_TOPICS: readonly HelpTopic[] = [
  { id: 'getting-started', title: 'Getting Started' },
  { id: 'applicants', title: 'Applicants' },
  { id: 'preferences', title: 'Preferences' },
  { id: 'generate-etl', title: 'Generate ETL' },
  { id: 'column-rules', title: 'Column Validation Rules' }
];

export const HELP_ARTICLES: readonly HelpArticle[] = [
  { id: 'how-to-use', topicId: 'getting-started', title: 'How to Use This Tool', keywords: 'steps workflow overview instructions voyager import folder' },
  { id: 'browser-requirements', topicId: 'getting-started', title: 'Browser Requirements', keywords: 'chrome edge folder export browser' },
  { id: 'mandatory-columns', topicId: 'applicants', title: 'Mandatory Columns', keywords: 'required asterisk blue header' },
  { id: 'adding-rows', topicId: 'applicants', title: 'Adding Rows', keywords: 'blank row new applicant grid type' },
  { id: 'paste-from-excel', topicId: 'applicants', title: 'Paste from Excel', keywords: 'copy paste ctrl v clipboard grid' },
  { id: 'load-from-excel', topicId: 'applicants', title: 'Load from Excel', keywords: 'template file folder import workbook xlsm xlsx' },
  { id: 'preference-codes', topicId: 'preferences', title: 'Preference Codes', keywords: 'preference code property define' },
  { id: 'adding-pasting-preferences', topicId: 'preferences', title: 'Adding and Pasting Preferences', keywords: 'add row paste ctrl v excel' },
  { id: 'verify-export', topicId: 'generate-etl', title: 'Verify, Then Export', keywords: 'verify data create etl files import settings output folder side menu lock' },
  { id: 'voyager-package', topicId: 'generate-etl', title: 'Voyager Package', keywords: 'pkg package case id client include with etl files' },
  { id: 'duplicate-applicants', topicId: 'generate-etl', title: 'Duplicate Applicants', keywords: 'duplicate same first name last name warning confirm review compare remove keep application date' },
  { id: 'midnight-times', topicId: 'generate-etl', title: 'Midnight Times', keywords: '12:00 am midnight fix verify again' },
  { id: 'results-log', topicId: 'generate-etl', title: 'Results Log', keywords: 'log messages errors warnings history' },
  { id: 'column-validation-rules', topicId: 'column-rules', title: 'Column Validation Rules', keywords: 'rules columns validation values allowed' }
];

/** Reference data shown in the rules article (documentation only). */
export const VALIDATION_RULES: readonly ValidationRule[] = [
  { column: 'Property', validation: 'Valid property code in Voyager' },
  { column: '1st, 2nd, 3rd Choice Bdrm Size', validation: 'Value 0–9' },
  { column: 'Household Size', validation: 'Value 1–20' },
  { column: 'Application Date/Time', validation: 'Valid date/time' },
  { column: 'Removed Date/Time', validation: 'Valid date/time' },
  { column: 'Move In Date/Time', validation: 'Valid date/time' },
  { column: 'Unit Code', validation: 'Valid Voyager unit code for the property' },
  { column: 'Mobility, Hearing, Visual Impaired', validation: 'Yes, No, or blank' },
  { column: 'Annual Income', validation: 'Valid whole number' },
  { column: 'Income Limit', validation: 'ELI, VLI, LI, BIMR, or OI' },
  { column: 'Estimated Percent of AMGI', validation: 'Whole number between 0 and 100' },
  { column: '236/RAP Eligibility', validation: 'RAP Eligible, Below Market, or Market' },
  { column: 'Gender', validation: 'Male or Female' },
  { column: 'Ethnicity', validation: '1-Hispanic, 2-Non-Hispanic, or 0-Declined to Report' },
  { column: 'Preference 1 – 20', validation: 'Codes must exist on the Preferences tab' },
  { column: 'Property 2 – 10', validation: 'Valid Voyager property codes' },
  { column: 'Prospect Code', validation: 'Valid Voyager prospect codes' },
  {
    column: 'First Name + Last Name',
    validation: 'Warning when another applicant in the same property has the same name; confirm before creating ETL files'
  },
  {
    column: 'Comment Date/Time 1 – 10',
    validation: 'Must not be prior to Application Date/Time or a prior comment date/time'
  }
];

export function isHelpTopicId(value: string): value is HelpTopicId {
  return HELP_TOPICS.some(t => t.id === value);
}

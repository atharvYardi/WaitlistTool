export interface ColumnDef {
  key: string;
  header: string;
  type?: 'text' | 'number' | 'date' | 'select';
  options?: string[];
  width?: number;
  aliases?: string[];
  required?: boolean;
}

const PREFERENCE_HEADERS = [
  'Preference 1', 'Preference 2', 'Preference 3', 'Preference 4',
  'Preference 6', 'Preference 7', 'Preference 8', 'Preference 9', 'Preference 10',
  'Preference 11', 'Preference 12', 'Preference 13', 'Preference 14', 'Preference 15',
  'Preference 16', 'Preference 17', 'Preference 18', 'Preference 19', 'Preference 20'
];

const PROPERTY_HEADERS = [
  'Property 2', 'Property 3', 'Property 4', 'Property 5', 'Property 6',
  'Property 7', 'Property 8', 'Property 9', 'Property 10'
];

export const IMPORT_COLUMN_DEFS: ColumnDef[] = [
  { key: 'property', header: 'Property', type: 'text', required: true, aliases: ['Property Code', 'Prop Code'] },
  { key: 'firstName', header: 'First Name', type: 'text', required: true },
  { key: 'lastName', header: 'Last Name', type: 'text', required: true },
  { key: 'bedroomSize1', header: 'First Bedroom Choice', type: 'number', required: true },
  { key: 'householdSize', header: 'Household Size', type: 'number', required: true },
  { key: 'dtApplication', header: 'Application Date/Time', type: 'date', required: true },
  { key: 'bedroomSize2', header: 'Second Bedroom Choice', type: 'number' },
  { key: 'bedroomSize3', header: 'Third Bedroom Choice', type: 'number' },
  { key: 'dtRemoved', header: 'Removed Date/Time', type: 'date' },
  { key: 'dtMoveIn', header: 'Move In Date/Time', type: 'date' },
  { key: 'unitCode', header: 'Unit Code', type: 'text' },
  { key: 'address1', header: 'Address 1', type: 'text' },
  { key: 'address2', header: 'Address 2', type: 'text' },
  { key: 'city', header: 'City', type: 'text' },
  { key: 'state', header: 'State', type: 'text' },
  { key: 'zip', header: 'Zip', type: 'text' },
  { key: 'homePhone', header: 'Home Phone', type: 'text' },
  { key: 'cellPhone', header: 'Cell Phone', type: 'text' },
  { key: 'email', header: 'Email', type: 'text' },
  { key: 'mobilityImpaired', header: 'Mobility Impaired', type: 'select', options: ['', 'Yes', 'No'] },
  { key: 'hearingImpaired', header: 'Hearing Impaired', type: 'select', options: ['', 'Yes', 'No'] },
  { key: 'visuallyImpaired', header: 'Visually Impaired', type: 'select', options: ['', 'Yes', 'No'] },
  { key: 'annualIncome', header: 'Annual Income', type: 'number' },
  { key: 'incomeLimit', header: 'Income Limit', type: 'select', options: ['', 'ELI', 'VLI', 'LI', 'BIMR', 'OI'] },
  { key: 'amgi', header: 'Estimated Percent of AMGI', type: 'number' },
  { key: 'eligibility236', header: '236/RAP Eligibility', type: 'select', options: ['', 'RAP Eligible', 'Below Market', 'Market'] },
  { key: 'gender', header: 'Gender', type: 'select', options: ['', 'Male', 'Female', 'Declined to Report'] },
  { key: 'ethnicity', header: 'Ethnicity', type: 'select', options: ['', '0-Declined to Report', '1-Hispanic', '2-Non-Hispanic'] },
  { key: 'white', header: 'White', type: 'select', options: ['', 'Yes', 'No'] },
  { key: 'black', header: 'Black', type: 'select', options: ['', 'Yes', 'No'] },
  { key: 'nativeAmerican', header: 'Native American', type: 'select', options: ['', 'Yes', 'No'] },
  { key: 'asian', header: 'Asian', type: 'select', options: ['', 'Yes', 'No'] },
  { key: 'pacificIslander', header: 'Pacific Islander', type: 'select', options: ['', 'Yes', 'No'] },
  { key: 'other', header: 'Other', type: 'select', options: ['', 'Yes', 'No'] },
  { key: 'declinedToReport', header: 'Declined To Report', type: 'select', options: ['', 'Yes', 'No'] },
  { key: 'generalComment', header: 'General Waiting List Comment', type: 'text' },
  { key: 'eventComment', header: 'Event Comments Leave Blank if N/A', type: 'text' },
  ...PREFERENCE_HEADERS.map((header, idx) => ({
    key: `preferences.${idx}`,
    header,
    type: 'text' as const
  })),
  ...PROPERTY_HEADERS.map((header, idx) => ({
    key: `properties.${idx}`,
    header,
    type: 'text' as const
  })),
  { key: 'prospectCode', header: 'Prospect Code', type: 'text' },
  ...Array.from({ length: 10 }, (_, i) => [
    { key: `commentDateTimes.${i}`, header: `Comment Date/Time ${i + 1}`, type: 'date' as const },
    { key: `comments.${i}`, header: `Comment ${i + 1}`, type: 'text' as const }
  ]).flat()
];

export const PREFERENCE_COLUMN_DEFS: ColumnDef[] = [
  { key: 'property', header: 'Property', type: 'text' },
  { key: 'preferenceCode', header: 'Preference Code', type: 'text' },
  { key: 'weight', header: 'Weight', type: 'text' },
  { key: 'description', header: 'Description', type: 'text' },
  {
    key: 'preferenceType',
    header: 'Preference Type',
    type: 'select',
    options: ['', 'Local', 'Targeted Funding']
  },
  { key: 'longDescription', header: 'Long Description', type: 'text' }
];

export const FIRST_CONTACT_TYPES = ['Call', 'Walk-In', 'Email', 'Other'];

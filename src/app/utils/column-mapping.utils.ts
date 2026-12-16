import { ColumnDef } from '../models/column-definitions';
import { ColumnMappingEntry, REQUIRED_IMPORT_KEYS } from '../models/column-mapping.model';
import { trimString } from './string-utils';

/** Common client header labels → internal field keys */
export const HEADER_ALIASES: Record<string, string> = {
  '1st choice bdrm size': 'bedroomSize1',
  '1st choice bdrm': 'bedroomSize1',
  'first choice bdrm size': 'bedroomSize1',
  'first choice bdrm': 'bedroomSize1',
  'first bedroom choice': 'bedroomSize1',
  '1st bedroom choice': 'bedroomSize1',
  '2nd choice bdrm size': 'bedroomSize2',
  'second choice bdrm size': 'bedroomSize2',
  'second bedroom choice': 'bedroomSize2',
  '2nd bedroom choice': 'bedroomSize2',
  '3rd choice bdrm size': 'bedroomSize3',
  'third choice bdrm size': 'bedroomSize3',
  'third bedroom choice': 'bedroomSize3',
  '3rd bedroom choice': 'bedroomSize3',
  'hh size': 'householdSize',
  'household size': 'householdSize',
  'app date': 'dtApplication',
  'application date': 'dtApplication',
  'application date/time': 'dtApplication',
  'application datetime': 'dtApplication',
  'removed date': 'dtRemoved',
  'removed date/time': 'dtRemoved',
  'move in date': 'dtMoveIn',
  'move in date/time': 'dtMoveIn',
  'move-in date/time': 'dtMoveIn',
  'unit': 'unitCode',
  'unit code': 'unitCode',
  'prop code': 'property',
  'property code': 'property',
  'property': 'property',
  'first name': 'firstName',
  'lastname': 'lastName',
  'last name': 'lastName',
  'pref code': 'preferenceCode',
  'preference code': 'preferenceCode',
  'prospect': 'prospectCode',
  'prospect code': 'prospectCode',
  'annual income': 'annualIncome',
  'income limit': 'incomeLimit',
  'estimated percent of amgi': 'amgi',
  'amgi': 'amgi',
  '236/rap eligibility': 'eligibility236',
  'mobility': 'mobilityImpaired',
  'mobility impaired': 'mobilityImpaired',
  'hearing': 'hearingImpaired',
  'hearing impaired': 'hearingImpaired',
  'visual impaired': 'visuallyImpaired',
  'visually impaired': 'visuallyImpaired',
  'visual': 'visuallyImpaired',
  'home phone': 'homePhone',
  'cell phone': 'cellPhone',
  'cell': 'cellPhone',
  'zip code': 'zip',
  'zip': 'zip',
  'pref type': 'preferenceType',
  'preference type': 'preferenceType',
  'long desc': 'longDescription',
  'long description': 'longDescription'
};

export function normalizeHeaderKey(header: string): string {
  return trimString(header).toLowerCase().replace(/\s+/g, ' ');
}

export function normalizeHeaderLoose(header: string): string {
  return normalizeHeaderKey(header).replace(/[^a-z0-9]/g, '');
}

export function buildHeaderLookup(cols: ColumnDef[]): Map<string, string> {
  const map = new Map<string, string>();
  for (const col of cols) {
    map.set(normalizeHeaderKey(col.header), col.key);
    if (col.aliases) {
      for (const alias of col.aliases) {
        map.set(normalizeHeaderKey(alias), col.key);
      }
    }
  }
  for (const [alias, key] of Object.entries(HEADER_ALIASES)) {
    if (!map.has(alias)) {
      map.set(alias, key);
    }
  }
  return map;
}

export function suggestTargetKey(
  sourceHeader: string,
  cols: ColumnDef[],
  lookup: Map<string, string>,
  savedMappings?: Record<string, string>
): string {
  const normalized = normalizeHeaderKey(sourceHeader);
  if (savedMappings?.[normalized]) {
    return savedMappings[normalized];
  }
  const exact = lookup.get(normalized);
  if (exact) return exact;

  const loose = normalizeHeaderLoose(sourceHeader);
  for (const col of cols) {
    if (normalizeHeaderLoose(col.header) === loose) return col.key;
    if (col.aliases?.some(a => normalizeHeaderLoose(a) === loose)) return col.key;
  }
  for (const [alias, key] of Object.entries(HEADER_ALIASES)) {
    if (normalizeHeaderLoose(alias) === loose) return key;
  }

  for (const col of cols) {
    const colLoose = normalizeHeaderLoose(col.header);
    if (loose.includes(colLoose) || colLoose.includes(loose)) return col.key;
  }

  return '';
}

export function buildMappingEntries(
  headers: string[],
  cols: ColumnDef[],
  lookup: Map<string, string>,
  savedMappings?: Record<string, string>
): ColumnMappingEntry[] {
  return headers
    .map((sourceHeader, sourceIndex) => ({
      sourceHeader,
      sourceIndex,
      targetKey: sourceHeader ? suggestTargetKey(sourceHeader, cols, lookup, savedMappings) : ''
    }))
    .filter(e => e.sourceHeader);
}

export function entriesToMappingRecord(entries: ColumnMappingEntry[]): Record<string, string> {
  const record: Record<string, string> = {};
  for (const entry of entries) {
    if (entry.sourceHeader && entry.targetKey) {
      record[normalizeHeaderKey(entry.sourceHeader)] = entry.targetKey;
    }
  }
  return record;
}

export function countUnmapped(entries: ColumnMappingEntry[]): number {
  return entries.filter(e => e.sourceHeader && !e.targetKey).length;
}

export function missingRequiredImportKeys(entries: ColumnMappingEntry[]): string[] {
  const mapped = new Set(entries.filter(e => e.targetKey).map(e => e.targetKey));
  return REQUIRED_IMPORT_KEYS.filter(key => !mapped.has(key));
}

export function labelForKey(key: string, cols: ColumnDef[]): string {
  return cols.find(c => c.key === key)?.header ?? key;
}

import { ImportRow, PropertyBundle } from '../models/waitlist.models';
import { WAITLIST_COMMENT_FIELD_KEYS } from '../models/waitlist-comment-fields';
import { MidnightTimePolicy } from '../models/midnight-time.model';
import { applyVoyagerTimePolicy, isMidnight } from './date-utils';
import { getImportFieldValue, setImportFieldValue } from './import-row-field.utils';
import { commentExceedsMax, trimString, truncateCommentToMax } from './string-utils';

const MIDNIGHT_CHECKED_FIELDS = ['dtApplication', 'dtRemoved', 'dtMoveIn'] as const;

type RowMutator = (row: ImportRow) => { row: ImportRow; changed: number };

/** Map import rows across all property bundles; resets validation when anything changes. */
export function mutatePropertyImportRows(
  bundles: PropertyBundle[],
  mutateRow: RowMutator
): { bundles: PropertyBundle[]; changed: number } {
  let total = 0;
  const next = bundles.map(bundle => {
    let bundleChanged = 0;
    const importRows = bundle.importRows.map(row => {
      const result = mutateRow(row);
      bundleChanged += result.changed;
      return result.row;
    });
    total += bundleChanged;
    if (bundleChanged === 0) {
      return bundle;
    }
    return { ...bundle, importRows, isValid: null, errorCount: 0 };
  });
  return { bundles: next, changed: total };
}

export function countMidnightIssues(bundles: PropertyBundle[]): number {
  let count = 0;
  for (const bundle of bundles) {
    for (const row of bundle.importRows) {
      if (!row.invalidFields?.size) continue;
      for (const field of MIDNIGHT_CHECKED_FIELDS) {
        if (row.invalidFields.has(field) && isMidnight(row[field])) count++;
      }
    }
  }
  return count;
}

export function fixFlaggedMidnightTimes(
  bundles: PropertyBundle[],
  policy: MidnightTimePolicy
): { bundles: PropertyBundle[]; changed: number } {
  return mutatePropertyImportRows(bundles, row => {
    if (!row.invalidFields?.size) {
      return { row, changed: 0 };
    }
    let next: ImportRow | null = null;
    let changed = 0;
    for (const field of MIDNIGHT_CHECKED_FIELDS) {
      if (!row.invalidFields.has(field) || !isMidnight(row[field])) continue;
      next ??= { ...row, invalidFields: new Set(row.invalidFields) };
      next[field] = applyVoyagerTimePolicy(row[field], policy);
      next.invalidFields!.delete(field);
      changed++;
    }
    return { row: next ?? row, changed };
  });
}

export function countFlaggedMissingField(
  bundles: PropertyBundle[],
  field: string,
  isMissing: (value: string) => boolean
): number {
  let count = 0;
  for (const bundle of bundles) {
    for (const row of bundle.importRows) {
      if (row.invalidFields?.has(field) && isMissing(getImportFieldValue(row, field))) {
        count++;
      }
    }
  }
  return count;
}

export function applyFlaggedFieldFix(
  bundles: PropertyBundle[],
  field: string,
  valueFor: () => string,
  shouldFix: (current: string) => boolean
): { bundles: PropertyBundle[]; changed: number } {
  return mutatePropertyImportRows(bundles, row => {
    if (!row.invalidFields?.has(field) || !shouldFix(getImportFieldValue(row, field))) {
      return { row, changed: 0 };
    }
    const next: ImportRow = {
      ...row,
      invalidFields: new Set(row.invalidFields)
    };
    setImportFieldValue(next, field, valueFor());
    next.invalidFields!.delete(field);
    return { row: next, changed: 1 };
  });
}

export function countLongCommentIssues(bundles: PropertyBundle[]): number {
  let count = 0;
  for (const bundle of bundles) {
    for (const row of bundle.importRows) {
      if (!row.invalidFields?.size) continue;
      for (const field of WAITLIST_COMMENT_FIELD_KEYS) {
        if (row.invalidFields.has(field) && commentExceedsMax(getImportFieldValue(row, field))) {
          count++;
        }
      }
    }
  }
  return count;
}

export function fixFlaggedLongComments(bundles: PropertyBundle[]): { bundles: PropertyBundle[]; changed: number } {
  return mutatePropertyImportRows(bundles, row => {
    if (!row.invalidFields?.size) {
      return { row, changed: 0 };
    }
    let next: ImportRow | null = null;
    let changed = 0;
    for (const field of WAITLIST_COMMENT_FIELD_KEYS) {
      if (!row.invalidFields.has(field)) continue;
      const current = getImportFieldValue(row, field);
      if (!commentExceedsMax(current)) continue;
      next ??= { ...row, invalidFields: new Set(row.invalidFields) };
      setImportFieldValue(next, field, truncateCommentToMax(current));
      next.invalidFields!.delete(field);
      changed++;
    }
    return { row: next ?? row, changed };
  });
}

export function parseBedroomChoice(value: string): string | null {
  const br = trimString(value);
  if (!/^\d+$/.test(br) || Number(br) < 0 || Number(br) > 9) {
    return null;
  }
  return br;
}
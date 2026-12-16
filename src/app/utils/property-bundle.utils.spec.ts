import { createEmptyImportRow, ImportRow } from '../models/waitlist.models';
import {
  entryImportRowIndex,
  indexedFilledImportRows,
  isBlankImportRow
} from './property-bundle.utils';

function rowWith(patch: Partial<ImportRow>): ImportRow {
  return { ...createEmptyImportRow(), ...patch };
}

describe('property-bundle.utils entry row helpers', () => {
  it('treats a new row and whitespace-only values as blank', () => {
    expect(isBlankImportRow(createEmptyImportRow())).toBe(true);
    expect(isBlankImportRow(rowWith({ firstName: '   ' }))).toBe(true);
    expect(isBlankImportRow(undefined)).toBe(true);
  });

  it('treats any scalar or array value as filled', () => {
    expect(isBlankImportRow(rowWith({ householdSize: '2' }))).toBe(false);
    const withPreference = createEmptyImportRow();
    withPreference.preferences[3] = 'VET';
    expect(isBlankImportRow(withPreference)).toBe(false);
  });

  it('ignores invalid-field highlights when checking for blank', () => {
    const row = createEmptyImportRow();
    row.invalidFields = new Set(['property']);
    expect(isBlankImportRow(row)).toBe(true);
  });

  it('places the entry row at the start of the trailing blank run', () => {
    const filled = rowWith({ firstName: 'Jane' });
    expect(entryImportRowIndex([])).toBe(0);
    expect(entryImportRowIndex([createEmptyImportRow()])).toBe(0);
    expect(entryImportRowIndex([filled])).toBe(1);
    expect(entryImportRowIndex([filled, createEmptyImportRow(), createEmptyImportRow()])).toBe(1);
    expect(entryImportRowIndex([createEmptyImportRow(), filled])).toBe(2);
  });

  it('lists only filled rows with their original indexes', () => {
    const rows = [rowWith({ lastName: 'Doe' }), createEmptyImportRow(), rowWith({ email: 'a@b.c' })];
    expect(indexedFilledImportRows(rows).map(r => r.index)).toEqual([0, 2]);
  });
});

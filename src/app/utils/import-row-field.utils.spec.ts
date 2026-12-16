import { createEmptyImportRow } from '../models/waitlist.models';
import { getImportFieldValue, setImportFieldValue } from './import-row-field.utils';

describe('import-row-field.utils', () => {
  it('reads and writes indexed comment fields', () => {
    const row = createEmptyImportRow();
    setImportFieldValue(row, 'comments.2', 'Hello');
    expect(getImportFieldValue(row, 'comments.2')).toBe('Hello');
  });

  it('reads and writes scalar fields', () => {
    const row = createEmptyImportRow();
    setImportFieldValue(row, 'lastName', 'Smith');
    expect(getImportFieldValue(row, 'lastName')).toBe('Smith');
  });
});
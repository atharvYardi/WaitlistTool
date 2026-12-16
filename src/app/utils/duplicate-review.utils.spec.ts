import { createEmptyImportRow, ImportRow } from '../models/waitlist.models';
import { compareFields, duplicateMatch } from './duplicate-review.utils';

function rowWith(patch: Partial<ImportRow>): ImportRow {
  return { ...createEmptyImportRow(), firstName: 'Reba', lastName: 'Houston', ...patch };
}

describe('duplicate-review.utils', () => {
  it('flags rows that are copies of each other', () => {
    const a = rowWith({ dtApplication: '2025-08-05T09:30', city: 'Austin' });
    expect(duplicateMatch([a, { ...a }])).toBe('identical');
  });

  it('treats the same application date in different formats as a match', () => {
    const rows = [
      rowWith({ dtApplication: '8/5/2025 9:30 AM' }),
      rowWith({ dtApplication: '2025-08-05T09:30', city: 'Austin' })
    ];
    expect(duplicateMatch(rows)).toBe('same-date');
  });

  it('tells different and partly matching application dates apart', () => {
    const a = rowWith({ dtApplication: '2025-08-05T09:30' });
    const b = rowWith({ dtApplication: '2025-09-01T10:00' });
    expect(duplicateMatch([a, b])).toBe('different-dates');
    expect(duplicateMatch([a, b, { ...a, city: 'Waco' }])).toBe('some-dates');
  });

  it('compares only filled fields and marks differences', () => {
    const rows = [
      rowWith({ dtApplication: '2025-08-05T09:30', city: 'Austin' }),
      rowWith({ dtApplication: '2025-08-05T09:30', city: 'Dallas' })
    ];
    const fields = compareFields(rows);
    expect(fields.map(f => f.key)).toEqual(['firstName', 'lastName', 'dtApplication', 'city']);
    expect(fields.find(f => f.key === 'city')?.differs).toBe(true);
    expect(fields.find(f => f.key === 'dtApplication')?.values).toEqual(['08/05/2025 9:30 AM', '08/05/2025 9:30 AM']);
    expect(compareFields(rows, true).length).toBeGreaterThan(fields.length);
  });
});

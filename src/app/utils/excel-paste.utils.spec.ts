import { IMPORT_COLUMN_DEFS } from '../models/column-definitions';
import { createEmptyImportRow } from '../models/waitlist.models';
import { createEmptyPreferenceRow } from '../models/waitlist.models';
import {
  applyGridToImportRows,
  applyGridToPreferenceRows,
  parseClipboardGrid,
  preparePasteGrid,
  rowIsLikelyHeaderRow
} from './excel-paste.utils';

describe('excel-paste.utils', () => {
  it('does not treat a typical first data row as a header row', () => {
    const dataRow = ['g23', 'Jane', 'Doe', '2', '3'];
    expect(rowIsLikelyHeaderRow(dataRow)).toBe(false);
  });

  it('does not drop the first row when preparing paste grid (spreadsheet mode)', () => {
    const text = 'g23\tJane\tDoe\ni23\tJohn\tSmith';
    const { grid, headerRowSkipped } = preparePasteGrid(text, 'no');
    expect(headerRowSkipped).toBe(false);
    expect(grid.length).toBe(2);
    expect(grid[0]).toEqual(['g23', 'Jane', 'Doe']);
  });

  it('keeps all rows when pasting a series starting at column 0', () => {
    const grid = parseClipboardGrid('A\tB\tC\n1\t2\t3\n4\t5\t6');
    const { rows, result } = applyGridToImportRows(
      [createEmptyImportRow()],
      grid,
      0,
      0,
      'prop1'
    );
    expect(result.pasteRowCount).toBe(3);
    expect(rows[0].property).toBe('A');
    expect(rows[0].firstName).toBe('B');
    expect(rows[0].lastName).toBe('C');
    expect(rows[1].property).toBe('1');
    expect(rows[2].property).toBe('4');
  });

  it('pastes preference columns across rows from property anchor', () => {
    const grid = parseClipboardGrid('453\t1st\t0\tFirst Floor\tLocal');
    const { rows, result } = applyGridToPreferenceRows(
      [createEmptyPreferenceRow()],
      grid,
      0,
      0,
      'Property 1'
    );
    expect(result.cellsUpdated).toBeGreaterThan(0);
    expect(rows[0].property).toBe('453');
    expect(rows[0].preferenceCode).toBe('1st');
    expect(rows[0].weight).toBe('0');
    expect(rows[0].description).toBe('First Floor');
    expect(rows[0].preferenceType).toBe('Local');
  });

  it('pastes multiple columns in series from a middle anchor column', () => {
    const grid = parseClipboardGrid('X\tY\nP\tQ');
    const { rows } = applyGridToImportRows(
      [createEmptyImportRow()],
      grid,
      0,
      IMPORT_COLUMN_DEFS.findIndex(c => c.key === 'bedroomSize1'),
      'prop1'
    );
    expect(rows[0].bedroomSize1).toBe('X');
    expect(rows[0].householdSize).toBe('Y');
    expect(rows[1].bedroomSize1).toBe('P');
    expect(rows[1].householdSize).toBe('Q');
  });
});

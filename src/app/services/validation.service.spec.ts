import { createEmptyImportRow, ImportRow } from '../models/waitlist.models';
import { ValidationService } from './validation.service';

function applicant(firstName: string, lastName: string): ImportRow {
  return {
    ...createEmptyImportRow(),
    property: 'P1',
    firstName,
    lastName,
    bedroomSize1: '1',
    householdSize: '2',
    dtApplication: '01/15/2024 10:30 AM'
  };
}

describe('ValidationService duplicate applicants', () => {
  const service = new ValidationService();

  it('groups rows with the same first and last name, ignoring case and spacing', () => {
    const rows = [applicant('John', 'Smith'), applicant('Mary', 'Jones'), applicant(' john ', 'SMITH')];
    const groups = service.findDuplicateApplicants(rows);
    expect(groups.length).toBe(1);
    expect(groups[0].firstName).toBe('John');
    expect(groups[0].indices).toEqual([0, 2]);
  });

  it('does not match when only one name is the same or a name is blank', () => {
    const rows = [applicant('John', 'Smith'), applicant('John', 'Smyth'), applicant('', 'Smith'), applicant('', 'Smith')];
    expect(service.findDuplicateApplicants(rows).length).toBe(0);
  });

  it('reports duplicates as warnings without failing validation', () => {
    const result = service.validate([applicant('John', 'Smith'), applicant('John', 'Smith')], []);
    expect(result.isValid).toBeTrue();
    expect(result.warnings.length).toBe(1);
    expect(result.warnings[0]).toContain('POSSIBLE DUPLICATE');
    expect(result.warningCells.get(1)).toEqual(new Set(['firstName', 'lastName']));
  });
});

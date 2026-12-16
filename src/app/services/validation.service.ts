import { Injectable } from '@angular/core';
import { ImportRow, PreferenceRow, ValidationResult } from '../models/waitlist.models';
import {
  WAITLIST_COMMENT_MAX_LENGTH,
  commentExceedsMax,
  commentToSingleLine,
  trimString
} from '../utils/string-utils';
import { isMidnight, parseDate } from '../utils/date-utils';

@Injectable({ providedIn: 'root' })
export class ValidationService {
  /** `isReviewedDuplicate` skips names the user already compared and kept as different applicants. */
  validate(
    importRows: ImportRow[],
    preferences: PreferenceRow[],
    isReviewedDuplicate: (firstName: string, lastName: string, rowCount: number) => boolean = () => false
  ): ValidationResult {
    const invalidCells = new Map<number, Set<string>>();
    const messages: string[] = [];
    let isValid = true;

    const mark = (rowIndex: number, field: string, message: string) => {
      isValid = false;
      if (!invalidCells.has(rowIndex)) invalidCells.set(rowIndex, new Set());
      invalidCells.get(rowIndex)!.add(field);
      messages.push(message);
    };

    const prefCodes = new Set(
      preferences.map(p => trimString(p.preferenceCode)).filter(Boolean)
    );

    const warningCells = new Map<number, Set<string>>();
    const warnings: string[] = [];

    if (importRows.length < 1) {
      messages.push('No applicants to verify. Add them on Waitlist Data, then run again.');
      return { isValid: false, invalidCells, messages, warningCells, warnings };
    }

    for (const group of this.findDuplicateApplicants(importRows)) {
      if (isReviewedDuplicate(group.firstName, group.lastName, group.indices.length)) continue;
      const rowNums = group.indices.map(i => i + 1);
      group.indices.forEach(i => warningCells.set(i, new Set(['firstName', 'lastName'])));
      warnings.push(
        `POSSIBLE DUPLICATE: '${group.firstName} ${group.lastName}' has the same First Name and Last Name on rows ` +
          `${rowNums.join(', ')}. Confirm these are different applicants.`
      );
    }

    importRows.forEach((row, idx) => {
      const rowNum = idx + 1;

      if (!trimString(row.property)) {
        mark(idx, 'property', `MISSING MANDATORY DATA: Property Code is required. (Row: ${rowNum})`);
      }
      if (trimString(row.property).length > 8) {
        mark(idx, 'property', `INVALID DATA: Property Code cannot be greater than 8 characters. (Row: ${rowNum})`);
      }
      if (!trimString(row.firstName)) {
        mark(idx, 'firstName', `MISSING MANDATORY DATA: First Name is required. (Row: ${rowNum})`);
      }
      if (!trimString(row.lastName)) {
        mark(idx, 'lastName', `MISSING MANDATORY DATA: Last Name is required. (Row: ${rowNum})`);
      }

      const bs1 = trimString(row.bedroomSize1);
      if (!bs1) {
        mark(idx, 'bedroomSize1', `MISSING MANDATORY DATA: First Bedroom Size is required. (Row: ${rowNum})`);
      } else if (!this.isNumeric(bs1) || Number(bs1) > 9 || Number(bs1) < 0) {
        mark(idx, 'bedroomSize1', `INVALID DATA: Bedroom Size needs to be between 0 and 9. (Row: ${rowNum})`);
      }

      const hs = trimString(row.householdSize);
      if (!this.isNumeric(hs) || Number(hs) > 20 || Number(hs) < 1 || !hs) {
        mark(idx, 'householdSize', `INVALID/MISSING DATA: Household Size needs to be between 1 and 20. (Row: ${rowNum})`);
      }

      if (trimString(row.dtMoveIn) && !trimString(row.unitCode)) {
        mark(idx, 'unitCode', `MISSING DATA: 'Unit Code' is required if 'Move In' date is populated.  (Row: ${rowNum})`);
      }

      this.validateYesNo(row.mobilityImpaired, idx, 'mobilityImpaired', 'Mobility Impaired', rowNum, mark);
      this.validateYesNo(row.hearingImpaired, idx, 'hearingImpaired', 'Hearing Impaired', rowNum, mark);
      this.validateYesNo(row.visuallyImpaired, idx, 'visuallyImpaired', 'Visually Impaired', rowNum, mark);

      const il = trimString(row.incomeLimit).toUpperCase();
      if (trimString(row.incomeLimit) && !['ELI', 'VLI', 'LI', 'BIMR', 'OI'].includes(il)) {
        mark(idx, 'incomeLimit', `INVALID DATA: Income Limit... (Row: ${rowNum})`);
      }

      const amgi = trimString(row.amgi);
      if (amgi && (!this.isNumeric(amgi) || Number(amgi) < 0)) {
        mark(idx, 'amgi', `INVALID DATA: AMGI... (Row: ${rowNum})`);
      }

      const e236 = trimString(row.eligibility236).toUpperCase();
      if (trimString(row.eligibility236) && !['RAP ELIGIBLE', 'BELOW MARKET', 'MARKET'].includes(e236)) {
        mark(idx, 'eligibility236', `INVALID DATA: 236 Eligibility... (Row: ${rowNum})`);
      }

      const gender = trimString(row.gender).toUpperCase();
      if (trimString(row.gender) && !['MALE', 'FEMALE', 'DECLINED TO REPORT'].includes(gender)) {
        mark(idx, 'gender', `INVALID DATA: Gender... (Row: ${rowNum})`);
      }

      const eth = trimString(row.ethnicity).toUpperCase();
      if (trimString(row.ethnicity) && !['1-HISPANIC', '2-NON-HISPANIC', '0-DECLINED TO REPORT'].includes(eth)) {
        mark(idx, 'ethnicity', `INVALID DATA: Ethnicity... (Row: ${rowNum})`);
      }

      if (trimString(row.address1) && trimString(row.address1).length > 50) {
        mark(idx, 'address1', `INVALID DATA: Address 1 length... (Row: ${rowNum})`);
      }
      if (trimString(row.homePhone) && trimString(row.homePhone).length > 14) {
        mark(idx, 'homePhone', `INVALID DATA: Home Phone length... (Row: ${rowNum})`);
      }
      if (trimString(row.cellPhone) && trimString(row.cellPhone).length > 14) {
        mark(idx, 'cellPhone', `INVALID DATA: Cell Phone length... (Row: ${rowNum})`);
      }
      if (trimString(row.firstName) && trimString(row.firstName).length > 50) {
        mark(idx, 'firstName', `INVALID DATA: First Name length... (Row: ${rowNum})`);
      }
      if (trimString(row.lastName) && trimString(row.lastName).length > 200) {
        mark(idx, 'lastName', `INVALID DATA: Last Name length... (Row: ${rowNum})`);
      }

      const appDate = trimString(row.dtApplication);
      if (!appDate) {
        mark(idx, 'dtApplication', `MISSING MANDATORY DATA: Application Date/Time must be populated. (Row: ${rowNum})`);
      } else if (!parseDate(appDate)) {
        mark(idx, 'dtApplication', `INVALID DATA: Invalid date format. (Row: ${rowNum})`);
      } else if (parseDate(appDate)! > new Date()) {
        mark(idx, 'dtApplication', `INVALID DATA: Future date not allowed. (Row: ${rowNum})`);
      }

      if (trimString(row.dtMoveIn) && !parseDate(row.dtMoveIn)) {
        mark(idx, 'dtMoveIn', `INVALID DATA: Move In date format. (Row: ${rowNum})`);
      }

      if (trimString(row.generalComment).includes('\n')) {
        mark(idx, 'generalComment', `INVALID DATA: Remove returns in comments. (Row: ${rowNum})`);
      }
      if (trimString(row.eventComment).includes('\n')) {
        mark(idx, 'eventComment', `INVALID DATA: Remove returns in comments. (Row: ${rowNum})`);
      }

      for (const field of ['dtApplication', 'dtRemoved', 'dtMoveIn'] as const) {
        if (trimString(row[field]) && isMidnight(row[field])) {
          mark(idx, field, `INVALID DATA: Please change midnight times. (Row: ${rowNum})`);
        }
      }

      const raceFields: Array<[keyof ImportRow, string]> = [
        ['white', 'White'], ['black', 'Black'], ['nativeAmerican', 'Native American'],
        ['asian', 'Asian'], ['pacificIslander', 'Pacific Islander'], ['other', 'Other'],
        ['declinedToReport', 'Declined To Report']
      ];
      for (const [field, label] of raceFields) {
        this.validateYesNo(row[field] as string, idx, field as string, label, rowNum, mark);
      }

      const bs2 = trimString(row.bedroomSize2);
      const bs3 = trimString(row.bedroomSize3);
      if (bs2 && bs2 === bs1) {
        mark(idx, 'bedroomSize2', `INVALID DATA: Bedroom Size 2 cannot equal Bedroom Size 1. (Row: ${rowNum})`);
      }
      if (bs3 && (bs3 === bs2 || bs3 === bs1)) {
        mark(idx, 'bedroomSize3', `INVALID DATA: Bedroom Size 3 duplicate. (Row: ${rowNum})`);
      }

      const prefValues = row.preferences.map(p => trimString(p)).filter(Boolean);
      const dupPref = this.findDuplicate(prefValues);
      if (dupPref) {
        row.preferences.forEach((p, pi) => {
          if (trimString(p).toLowerCase() === dupPref.toLowerCase()) {
            mark(idx, `preferences.${pi}`, `INVALID DATA: Duplicate preference value '${dupPref}'. No two Preference columns may have the same value. (Row: ${rowNum})`);
          }
        });
      }

      const allProps = [trimString(row.property), ...row.properties.map(p => trimString(p))].filter(Boolean);
      const dupProp = this.findDuplicate(allProps);
      if (dupProp) {
        if (trimString(row.property).toLowerCase() === dupProp.toLowerCase()) {
          mark(idx, 'property', `INVALID DATA: Duplicate property value '${dupProp}'. No two Property columns may have the same value. (Row: ${rowNum})`);
        }
        row.properties.forEach((p, pi) => {
          if (trimString(p).toLowerCase() === dupProp.toLowerCase()) {
            mark(idx, `properties.${pi}`, `INVALID DATA: Duplicate property value '${dupProp}'. No two Property columns may have the same value. (Row: ${rowNum})`);
          }
        });
      }

      if (commentExceedsMax(row.generalComment)) {
        mark(
          idx,
          'generalComment',
          `INVALID DATA: General Waiting List Comment cannot be greater than ${WAITLIST_COMMENT_MAX_LENGTH} characters. (Row: ${rowNum})`
        );
      }
      if (commentExceedsMax(row.eventComment)) {
        mark(
          idx,
          'eventComment',
          `INVALID DATA: Event Comments cannot be greater than ${WAITLIST_COMMENT_MAX_LENGTH} characters. (Row: ${rowNum})`
        );
      }
      row.comments.forEach((c, ci) => {
        if (commentExceedsMax(c)) {
          mark(
            idx,
            `comments.${ci}`,
            `INVALID DATA: Comment ${ci + 1} cannot be greater than ${WAITLIST_COMMENT_MAX_LENGTH} characters. (Row: ${rowNum})`
          );
        }
      });

      row.comments.forEach((c, ci) => {
        const ct = commentToSingleLine(c);
        if (ct) {
          const dt = trimString(row.commentDateTimes[ci]);
          if (!dt || !parseDate(dt)) {
            mark(idx, `comments.${ci}`, `MISSING MANDATORY DATA: Comment Date/Time ${ci + 1} is required when Comment ${ci + 1} is populated. (Row: ${rowNum})`);
            mark(idx, `commentDateTimes.${ci}`, `MISSING MANDATORY DATA: Comment Date/Time ${ci + 1} is required when Comment ${ci + 1} is populated. (Row: ${rowNum})`);
          }
        }
      });

      let lastDate: Date | null = parseDate(row.dtApplication);
      let lastLabel = 'Application Date/Time';
      row.commentDateTimes.forEach((dt, ci) => {
        const d = parseDate(dt);
        if (!d) return;
        if (lastDate && d < lastDate) {
          mark(idx, `commentDateTimes.${ci}`, `INVALID DATA: Comment Date/Time ${ci + 1} cannot be prior to ${lastLabel}. (Row: ${rowNum})`);
        }
        lastDate = d;
        lastLabel = `Comment Date/Time ${ci + 1}`;
      });

      row.preferences.forEach((p, pi) => {
        const code = trimString(p);
        if (code && !prefCodes.has(code)) {
          mark(idx, `preferences.${pi}`, `INVALID DATA: '${code}' in Preference ${pi + 1 > 4 ? pi + 2 : pi + 1} not in PREFERENCES. (Row: ${rowNum})`);
        }
      });
    });

    importRows.forEach((row, idx) => {
      row.invalidFields = invalidCells.get(idx) ?? new Set();
      row.warningFields = warningCells.get(idx) ?? new Set();
    });

    return { isValid, invalidCells, messages, warningCells, warnings };
  }

  /**
   * Rows whose First Name and Last Name both match another row (trimmed, case-insensitive). Returned groups keep
   * the first row's spelling and list row indices in order. Rows missing either name are skipped (that is a
   * mandatory-data error, not a duplicate).
   */
  findDuplicateApplicants(rows: ImportRow[]): { firstName: string; lastName: string; indices: number[] }[] {
    const groups = new Map<string, { firstName: string; lastName: string; indices: number[] }>();
    rows.forEach((row, idx) => {
      const firstName = trimString(row.firstName).replace(/\s+/g, ' ');
      const lastName = trimString(row.lastName).replace(/\s+/g, ' ');
      if (!firstName || !lastName) return;
      const key = `${firstName.toLowerCase()}\u0000${lastName.toLowerCase()}`;
      const group = groups.get(key);
      if (group) {
        group.indices.push(idx);
      } else {
        groups.set(key, { firstName, lastName, indices: [idx] });
      }
    });
    return [...groups.values()].filter(g => g.indices.length > 1);
  }

  private validateYesNo(
    value: string,
    rowIndex: number,
    field: string,
    label: string,
    rowNum: number,
    mark: (rowIndex: number, field: string, message: string) => void
  ): void {
    const v = trimString(value).toUpperCase();
    if (v && v !== 'YES' && v !== 'NO') {
      mark(rowIndex, field, `INVALID DATA: ${label} needs to be [BLANK], 'YES', or 'NO'.  (Row: ${rowNum})`);
    }
  }

  private isNumeric(value: string): boolean {
    return value !== '' && !isNaN(Number(value));
  }

  private findDuplicate(values: string[]): string | null {
    const seen = new Set<string>();
    for (const v of values) {
      const key = v.toLowerCase();
      if (seen.has(key)) return v;
      seen.add(key);
    }
    return null;
  }
}

import { createEmptyImportRow } from '../models/waitlist.models';
import { createEmptyPropertyBundle } from './property-bundle.utils';
import {
  applyFlaggedFieldFix,
  fixFlaggedLongComments,
  parseBedroomChoice
} from './waitlist-verification-fixes';
import { WAITLIST_COMMENT_MAX_LENGTH } from './string-utils';

describe('waitlist-verification-fixes', () => {
  it('parseBedroomChoice accepts 0–9 only', () => {
    expect(parseBedroomChoice('3')).toBe('3');
    expect(parseBedroomChoice('10')).toBeNull();
    expect(parseBedroomChoice('x')).toBeNull();
  });

  it('applyFlaggedFieldFix updates only flagged empty household sizes', () => {
    const row = createEmptyImportRow();
    row.invalidFields = new Set(['householdSize']);
    const bundle = { ...createEmptyPropertyBundle(), importRows: [row] };
    const result = applyFlaggedFieldFix([bundle], 'householdSize', () => '1', v => !v.trim());
    expect(result.changed).toBe(1);
    expect(result.bundles[0].importRows[0].householdSize).toBe('1');
    expect(result.bundles[0].importRows[0].invalidFields?.has('householdSize')).toBe(false);
  });

  it('fixFlaggedLongComments truncates over-limit general comments', () => {
    const row = createEmptyImportRow();
    const long = 'x'.repeat(WAITLIST_COMMENT_MAX_LENGTH + 5);
    row.generalComment = long;
    row.invalidFields = new Set(['generalComment']);
    const bundle = { ...createEmptyPropertyBundle(), importRows: [row] };
    const result = fixFlaggedLongComments([bundle]);
    expect(result.changed).toBe(1);
    expect(result.bundles[0].importRows[0].generalComment.length).toBe(WAITLIST_COMMENT_MAX_LENGTH);
  });
});
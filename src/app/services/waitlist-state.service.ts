import { Injectable, signal, computed } from '@angular/core';
import {
  createEmptyImportRow,
  createEmptyPreferenceRow,
  DuplicateApplicantGroup,
  FolderImportResult,
  ImportRow,
  ImportSettings,
  PreferenceRow,
  PropertyBundle,
  SummaryLogEntry
} from '../models/waitlist.models';
import { ValidationService } from './validation.service';
import { EtlService } from './etl.service';
import { ExcelImportService } from './excel-import.service';
import { EtlExportService, PropertyEtlOutput } from './etl-export.service';
import { PackageGenerationService } from './package-generation.service';
import { missingRequiredEtlFiles } from '../utils/etl-folder.utils';
import { ExcelImportResult } from '../models/excel-import.model';
import { ExcelInspectResult, ImportFileOptions } from '../models/column-mapping.model';
import { ColumnMappingService } from './column-mapping.service';
import { yieldToMain } from '../utils/async-utils';
import { getImportFieldValue, setImportFieldValue } from '../utils/import-row-field.utils';
import { trimString } from '../utils/string-utils';
import {
  applyFlaggedFieldFix,
  countFlaggedMissingField,
  countLongCommentIssues,
  countMidnightIssues,
  fixFlaggedLongComments as applyLongCommentFix,
  fixFlaggedMidnightTimes as applyMidnightTimeFix,
  parseBedroomChoice
} from '../utils/waitlist-verification-fixes';
import { MidnightTimePolicy } from '../models/midnight-time.model';
import { MidnightTimePolicyService } from './midnight-time-policy.service';
import {
  applyInvalidHighlights,
  countInvalidCells,
  createEmptyPropertyBundle,
  createPropertyBundleFromResult,
  nextDefaultPropertyCode,
  getNonEmptyImportRows,
  getNonEmptyPreferences,
  isNonEmptyPreferenceRow,
  getPreferencesForProperty,
  isExcelFile,
  resolvePropertyCodeFromBundle
} from '../utils/property-bundle.utils';
import {
  applyGridToImportRows,
  applyGridToPreferenceRows,
  preparePasteGrid,
  SpreadsheetPasteResult
} from '../utils/excel-paste.utils';
import { duplicateGroupKey } from '../utils/duplicate-review.utils';

/** Sub-tabs of the Waitlist data page. */
export type WaitlistDataTab = 'applicants' | 'preferences';

@Injectable({ providedIn: 'root' })
export class WaitlistStateService {
  readonly propertyBundles = signal<PropertyBundle[]>([createEmptyPropertyBundle()]);
  readonly activePropertyIndex = signal(0);
  /** Remembered so returning to Waitlist data reopens the sub-tab the user was on. */
  readonly dataTab = signal<WaitlistDataTab>('applicants');
  readonly summaryLogs = signal<SummaryLogEntry[]>([]);
  readonly version = signal('07-Oct-2026');
  readonly lastFolderImport = signal<{ folderLabel: string; fileCount: number } | null>(null);
  readonly isImporting = signal(false);
  readonly isVerifying = signal(false);

  /** Voyager `.pkg` metadata (optional with ETL export). */
  readonly packageCaseId = signal('');
  readonly packageCreatedBy = signal('');
  readonly packageClientId = signal('');
  readonly packageClientName = signal('');
  readonly writePackageWithEtl = signal(false);

  readonly activeBundle = computed(() => {
    const bundles = this.propertyBundles();
    const index = this.activePropertyIndex();
    return bundles[index] ?? bundles[0] ?? createEmptyPropertyBundle();
  });

  readonly importRows = computed(() => this.activeBundle().importRows);
  readonly preferences = computed(() => this.activeBundle().preferences);
  readonly importSettings = computed(() => this.activeBundle().importSettings);

  readonly hasImportData = computed(() =>
    this.propertyBundles().some(bundle =>
      getNonEmptyImportRows(bundle.importRows).length > 0
    )
  );

  readonly hasPreferenceData = computed(() =>
    this.propertyBundles().some(bundle => getNonEmptyPreferences(bundle.preferences).length > 0)
  );

  readonly isMultiProperty = computed(() => this.propertyBundles().length > 1);

  /**
   * Cells that verification flagged and that are exactly midnight, across all properties.
   * Drives the contextual "fix midnight times" prompt; drops to 0 as soon as they are fixed or edited.
   */
  readonly midnightIssueCount = computed(() => countMidnightIssues(this.propertyBundles()));

  readonly missingHouseholdSizeIssueCount = computed(() =>
    countFlaggedMissingField(this.propertyBundles(), 'householdSize', value => !trimString(value))
  );

  readonly missingBedroomSize1IssueCount = computed(() =>
    countFlaggedMissingField(this.propertyBundles(), 'bedroomSize1', value => !trimString(value))
  );

  readonly longCommentIssueCount = computed(() => countLongCommentIssues(this.propertyBundles()));

  /**
   * Possible duplicate applicants (same first and last name within a property), from the current grid data.
   * Non-blocking: shown as warnings and confirmed before ETL files are created.
   */
  readonly duplicateApplicants = computed<DuplicateApplicantGroup[]>(() =>
    this.propertyBundles().flatMap((bundle, propertyIndex) => {
      const rows = getNonEmptyImportRows(bundle.importRows);
      const gridIndex = new Map(bundle.importRows.map((row, i) => [row, i] as const));
      const propertyCode = resolvePropertyCodeFromBundle(bundle);
      return this.validationService.findDuplicateApplicants(rows).map(group => {
        const rowIndices = group.indices.map(i => gridIndex.get(rows[i]) ?? i);
        return {
          key: duplicateGroupKey(propertyIndex, group.firstName, group.lastName),
          propertyIndex,
          propertyCode,
          firstName: group.firstName,
          lastName: group.lastName,
          rowIndices,
          gridRows: group.indices.map(i => i + 1)
        };
      });
    })
  );

  /**
   * Names the user compared and kept as different applicants, with the row count at that time. A new row with the
   * same name makes the name pending again.
   */
  private readonly reviewedDuplicates = signal<ReadonlyMap<string, number>>(new Map());

  readonly pendingDuplicates = computed(() =>
    this.duplicateApplicants().filter(group => !this.isDuplicateReviewed(group))
  );
  readonly workflowStats = computed(() => {
    const bundles = this.propertyBundles();
    const propertyCount = bundles.length;
    const importRowCount = bundles.reduce(
      (sum, bundle) => sum + getNonEmptyImportRows(bundle.importRows).length,
      0
    );
    const preferenceRowCount = bundles.reduce(
      (sum, bundle) => sum + getNonEmptyPreferences(bundle.preferences).length,
      0
    );
    const errorCount = bundles.reduce((sum, bundle) => sum + bundle.errorCount, 0);
    const validatedCount = bundles.filter(bundle => bundle.isValid === true).length;
    const allValid = bundles.length > 0 && bundles.every(bundle => bundle.isValid === true);
    const hasValidated = bundles.some(bundle => bundle.isValid !== null && bundle.isValid !== undefined);

    return {
      propertyCount,
      importRowCount,
      preferenceRowCount,
      errorCount,
      validatedCount,
      allValid,
      hasValidated
    };
  });

  /** ETL files can be created only after every property passed Verify Data (edits clear the result). */
  readonly canCreateEtl = computed(() => this.hasImportData() && this.workflowStats().allValid);

  constructor(
    private validationService: ValidationService,
    private etlService: EtlService,
    private excelImportService: ExcelImportService,
    private etlExportService: EtlExportService,
    private packageGenerationService: PackageGenerationService,
    private columnMappingService: ColumnMappingService,
    public readonly midnightPolicy: MidnightTimePolicyService
  ) {}

  updatePackageField(
    field: 'caseId' | 'createdBy' | 'clientId' | 'clientName' | 'writeWithEtl',
    value: string | boolean
  ): void {
    switch (field) {
      case 'caseId':
        this.packageCaseId.set(String(value));
        break;
      case 'createdBy':
        this.packageCreatedBy.set(String(value));
        break;
      case 'clientId':
        this.packageClientId.set(String(value));
        break;
      case 'clientName':
        this.packageClientName.set(String(value));
        break;
      case 'writeWithEtl':
        this.writePackageWithEtl.set(Boolean(value));
        break;
    }
  }

  setMidnightTimePolicy(policy: MidnightTimePolicy): void {
    this.midnightPolicy.setPolicy(policy);
  }

  async inspectExcel(file: File, profileId?: string): Promise<ExcelInspectResult> {
    const profile = profileId ? this.columnMappingService.getProfile(profileId) : undefined;
    return this.excelImportService.inspectFile(file, profile ? {
      importMappings: profile.importMappings,
      preferenceMappings: profile.preferenceMappings,
      importSheetName: profile.importSheetName,
      preferenceSheetName: profile.preferenceSheetName
    } : undefined);
  }

  setActivePropertyIndex(index: number): void {
    const bundles = this.propertyBundles();
    if (index >= 0 && index < bundles.length) {
      this.activePropertyIndex.set(index);
    }
  }

  /** Add an empty property tab (e.g. before pasting another property from Excel). */
  addProperty(): void {
    const bundles = this.propertyBundles();
    const propertyCode = nextDefaultPropertyCode(bundles);
    this.propertyBundles.update(list => [...list, createEmptyPropertyBundle(propertyCode)]);
    this.activePropertyIndex.set(bundles.length);
  }

  /** Remove a property tab. At least one property always remains. */
  removeProperty(index: number): boolean {
    const bundles = this.propertyBundles();
    if (bundles.length <= 1 || index < 0 || index >= bundles.length) {
      return false;
    }

    let active = this.activePropertyIndex();
    this.propertyBundles.update(list => list.filter((_, i) => i !== index));
    this.reviewedDuplicates.set(new Map());
    const newLen = bundles.length - 1;
    if (active === index) {
      active = Math.min(index, newLen - 1);
    } else if (active > index) {
      active--;
    }
    this.activePropertyIndex.set(active);
    return true;
  }

  async importFromExcel(file: File, options: ImportFileOptions = {}): Promise<ExcelImportResult> {
    this.isImporting.set(true);
    this.clearSummary();

    try {
      const result = await this.excelImportService.importFromFile(file, options);
      if (!result.success) {
        result.errors.forEach(msg => this.log(msg, 'error'));
        return result;
      }

      const bundle = createPropertyBundleFromResult(result);
      this.propertyBundles.set([bundle]);
      this.reviewedDuplicates.set(new Map());
      this.activePropertyIndex.set(0);
      this.lastFolderImport.set(null);

      const mappingNote = result.usedColumnMapping ? ' (column mapping applied)' : '';
      this.log(
        `[${bundle.propertyCode}] Imported from "${result.fileName}": ${result.importRowCount} Import Data row(s), ${result.preferenceRowCount} Preference row(s).${mappingNote}`,
        'success'
      );
      result.warnings.forEach(msg => this.log(`[${bundle.propertyCode}] ${msg}`, 'warning'));

      return result;
    } finally {
      this.isImporting.set(false);
    }
  }

  async importFromFolder(
    files: File[],
    folderLabel: string,
    options: ImportFileOptions = {}
  ): Promise<FolderImportResult> {
    this.isImporting.set(true);
    this.clearSummary();

    const excelFiles = files.filter(isExcelFile).sort((a, b) => a.name.localeCompare(b.name));
    const errors: string[] = [];
    const warnings: string[] = [];
    const bundles: PropertyBundle[] = [];

    try {
      if (excelFiles.length === 0) {
        return {
          success: false,
          propertyCount: 0,
          totalImportRows: 0,
          totalPreferenceRows: 0,
          errors: ['No Excel files (.xlsm, .xlsx, .xls) found in the selected folder.'],
          warnings: []
        };
      }

      const usedMapping = !!(
        options.importMappings && Object.keys(options.importMappings).length > 0 ||
        options.preferenceMappings && Object.keys(options.preferenceMappings).length > 0 ||
        options.importSheetName ||
        options.preferenceSheetName
      );

      for (const file of excelFiles) {
        const result = await this.excelImportService.importFromFile(file, options);
        if (!result.success) {
          errors.push(`${file.name}: ${result.errors.join(' ')}`);
          continue;
        }

        const bundle = createPropertyBundleFromResult(result);
        const duplicate = bundles.find(b => b.propertyCode === bundle.propertyCode);
        if (duplicate) {
          warnings.push(
            `Property "${bundle.propertyCode}" appears in multiple files (${duplicate.fileName} and ${file.name}). Using latest file.`
          );
          const idx = bundles.indexOf(duplicate);
          bundles[idx] = bundle;
        } else {
          bundles.push(bundle);
        }

        result.warnings.forEach(msg => warnings.push(`[${bundle.propertyCode}] ${msg}`));
        await yieldToMain();
      }

      if (bundles.length === 0) {
        errors.forEach(msg => this.log(msg, 'error'));
        return {
          success: false,
          propertyCount: 0,
          totalImportRows: 0,
          totalPreferenceRows: 0,
          errors,
          warnings
        };
      }

      this.propertyBundles.set(bundles);
      this.reviewedDuplicates.set(new Map());
      this.activePropertyIndex.set(0);
      this.lastFolderImport.set({ folderLabel, fileCount: excelFiles.length });

      const totalImportRows = bundles.reduce(
        (sum, b) => sum + getNonEmptyImportRows(b.importRows).length,
        0
      );
      const totalPreferenceRows = bundles.reduce(
        (sum, b) => sum + getNonEmptyPreferences(b.preferences).length,
        0
      );

      const mappingNote = usedMapping ? ' Column mapping applied to all files.' : '';
      this.log(
        `Loaded ${bundles.length} propert${bundles.length === 1 ? 'y' : 'ies'} from "${folderLabel}" (${excelFiles.length} file(s), ${totalImportRows} import row(s), ${totalPreferenceRows} preference row(s)).${mappingNote}`,
        'success'
      );
      warnings.forEach(msg => this.log(msg, 'warning'));
      errors.forEach(msg => this.log(msg, 'error'));

      return {
        success: true,
        propertyCount: bundles.length,
        totalImportRows,
        totalPreferenceRows,
        errors,
        warnings
      };
    } finally {
      this.isImporting.set(false);
    }
  }

  /** Excel-style paste into the active property grid from a starting cell. */
  applySpreadsheetPaste(
    text: string,
    startRowIndex: number,
    startColIndex: number
  ): SpreadsheetPasteResult {
    const active = this.activeBundle();
    // Never drop the first pasted row — user copies data only (Excel-style).
    const { grid, headerRowSkipped } = preparePasteGrid(text, 'no');
    const { rows, result } = applyGridToImportRows(
      active.importRows,
      grid,
      startRowIndex,
      startColIndex,
      active.propertyCode
    );

    const merged: SpreadsheetPasteResult = {
      ...result,
      headerRowSkipped
    };

    if (merged.cellsUpdated === 0 && grid.length > 0) {
      merged.warnings = [
        ...merged.warnings,
        'No values were written. Click the cell that matches your first Excel column, then paste again.'
      ];
    }

    this.updateActiveBundle(bundle => ({
      ...bundle,
      fileName: bundle.fileName || 'Pasted from Excel',
      importRows: rows,
      isValid: null,
      errorCount: 0
    }));

    if (merged.cellsUpdated > 0) {
      const skipNote = headerRowSkipped ? ' (skipped header row)' : '';
      this.log(
        `[${active.propertyCode}] Pasted ${merged.pasteRowCount} row(s) × ${merged.pasteColCount} column(s) at row ${startRowIndex + 1}, column ${startColIndex + 1}${skipNote}.`,
        'success'
      );
      merged.warnings.forEach(msg => this.log(msg, 'warning'));
    }

    return merged;
  }

  /** Excel-style paste into the active property preferences grid from a starting cell. */
  applyPreferenceSpreadsheetPaste(
    text: string,
    startRowIndex: number,
    startColIndex: number
  ): SpreadsheetPasteResult {
    const active = this.activeBundle();
    const { grid, headerRowSkipped } = preparePasteGrid(text, 'no');
    const { rows, result } = applyGridToPreferenceRows(
      active.preferences,
      grid,
      startRowIndex,
      startColIndex,
      active.propertyCode
    );

    const merged: SpreadsheetPasteResult = {
      ...result,
      headerRowSkipped
    };

    if (merged.cellsUpdated === 0 && grid.length > 0) {
      merged.warnings = [
        ...merged.warnings,
        'No values were written. Click the cell that matches your first Excel column, then paste again.'
      ];
    }

    this.updateActiveBundle(bundle => ({
      ...bundle,
      fileName: bundle.fileName || 'Pasted from Excel',
      preferences: rows
    }));

    if (merged.cellsUpdated > 0) {
      const skipNote = headerRowSkipped ? ' (skipped header row)' : '';
      this.log(
        `[${active.propertyCode}] Pasted ${merged.pasteRowCount} preference row(s) × ${merged.pasteColCount} column(s) at row ${startRowIndex + 1}, column ${startColIndex + 1}${skipNote}.`,
        'success'
      );
      merged.warnings.forEach(msg => this.log(msg, 'warning'));
    }

    return merged;
  }

  preferencePasteAppendStartRowIndex(): number {
    const rows = this.activeBundle().preferences;
    let last = -1;
    rows.forEach((row, index) => {
      if (isNonEmptyPreferenceRow(row)) {
        last = index;
      }
    });
    return last + 1;
  }

  removeImportRow(index: number): void {
    this.updateActiveBundle(bundle => ({
      ...bundle,
      importRows: bundle.importRows.filter((_, i) => i !== index),
      isValid: null,
      errorCount: 0
    }));
  }

  isDuplicateReviewed(group: DuplicateApplicantGroup): boolean {
    return this.reviewedDuplicates().get(group.key) === group.rowIndices.length;
  }

  /** Mark a name as reviewed: every row is a different applicant and stays in the ETL files. */
  keepDuplicateGroup(group: DuplicateApplicantGroup): void {
    this.reviewedDuplicates.update(map => new Map(map).set(group.key, group.rowIndices.length));
    this.log(
      `[${group.propertyCode}] '${group.firstName} ${group.lastName}' on rows ${group.gridRows.join(', ')} reviewed: kept as different applicants.`,
      'info'
    );
  }

  /** Send a reviewed name back to the list of names to review. */
  reopenDuplicateGroup(group: DuplicateApplicantGroup): void {
    this.reviewedDuplicates.update(map => {
      const next = new Map(map);
      next.delete(group.key);
      return next;
    });
  }

  /**
   * Apply review decisions: remove the chosen rows from Waitlist Data. Names left with two or more rows are marked
   * reviewed. Verification runs again when it had been run, so the status stays current. Returns rows removed.
   */
  async resolveDuplicates(decisions: { group: DuplicateApplicantGroup; removeRowIndices: number[] }[]): Promise<number> {
    const wasVerified = this.workflowStats().hasValidated;
    const removeByProperty = new Map<number, Set<number>>();
    const logs: { message: string; status: SummaryLogEntry['status'] }[] = [];
    let removed = 0;

    for (const { group, removeRowIndices } of decisions) {
      const remove = removeRowIndices.filter(i => group.rowIndices.includes(i));
      const kept = group.rowIndices.length - remove.length;
      if (kept < 1) continue;
      if (kept > 1) {
        this.reviewedDuplicates.update(map => new Map(map).set(group.key, kept));
      }
      const set = removeByProperty.get(group.propertyIndex) ?? new Set<number>();
      remove.forEach(i => set.add(i));
      removeByProperty.set(group.propertyIndex, set);
      removed += remove.length;
      logs.push({
        message: remove.length
          ? `[${group.propertyCode}] '${group.firstName} ${group.lastName}': removed row ${remove.map(i => group.gridRows[group.rowIndices.indexOf(i)]).join(', ')} (duplicate).`
          : `[${group.propertyCode}] '${group.firstName} ${group.lastName}' on rows ${group.gridRows.join(', ')} reviewed: kept as different applicants.`,
        status: 'info'
      });
    }

    if (removed > 0) {
      this.propertyBundles.update(bundles =>
        bundles.map((bundle, index) => {
          const remove = removeByProperty.get(index);
          if (!remove?.size) return bundle;
          return {
            ...bundle,
            importRows: bundle.importRows.filter((_, i) => !remove.has(i)),
            isValid: null,
            errorCount: 0
          };
        })
      );
    }

    if (removed > 0 && wasVerified) {
      await this.verifyData(logs);
    } else {
      logs.forEach(entry => this.log(entry.message, entry.status));
    }
    return removed;
  }

  /** Updates a cell; writing past the end (the grid's entry row) appends the row. */
  updateImportRow(index: number, field: string, value: string): void {
    this.updateImportRowAt(this.activePropertyIndex(), index, field, value);
  }

  /** Same as `updateImportRow`, for any property (Review Duplicates edits rows outside the active tab). */
  updateImportRowAt(propertyIndex: number, index: number, field: string, value: string): void {
    this.updateBundleAt(propertyIndex, bundle => {
      const rows = [...bundle.importRows];
      while (rows.length <= index) {
        rows.push(createEmptyImportRow());
      }
      const updated = { ...rows[index], invalidFields: new Set<string>(), warningFields: new Set<string>() };
      setImportFieldValue(updated, field, value);
      rows[index] = updated;
      return { ...bundle, isValid: null, errorCount: 0, importRows: rows };
    });
  }

  addPreferenceRow(): void {
    this.updateActiveBundle(bundle => ({
      ...bundle,
      preferences: [...bundle.preferences, createEmptyPreferenceRow()],
      isValid: null,
      errorCount: 0
    }));
  }

  removePreferenceRow(index: number): void {
    this.updateActiveBundle(bundle => ({
      ...bundle,
      preferences: bundle.preferences.filter((_, i) => i !== index),
      isValid: null,
      errorCount: 0
    }));
  }

  updatePreferenceRow(index: number, field: keyof PreferenceRow, value: string): void {
    this.updateActiveBundle(bundle => ({
      ...bundle,
      isValid: null,
      errorCount: 0,
      preferences: bundle.preferences.map((row, i) =>
        i === index ? { ...row, [field]: value } : row
      )
    }));
  }

  updateImportSetting(field: keyof ImportSettings, value: string): void {
    this.updateActiveBundle(bundle => ({
      ...bundle,
      importSettings: { ...bundle.importSettings, [field]: value },
      isValid: null,
      errorCount: 0
    }));
  }

  clearSummary(): void {
    this.summaryLogs.set([]);
  }

  /**
   * Replace exactly-midnight values in the cells verification flagged (all properties) with the
   * configured Voyager time. The date is kept; only the time changes. Returns cells updated.
   */
  fixFlaggedMidnightTimes(): number {
    const policy = this.midnightPolicy.current();
    let changed = 0;
    this.propertyBundles.update(bundles => {
      const result = applyMidnightTimeFix(bundles, policy);
      changed = result.changed;
      return result.bundles;
    });
    return changed;
  }

  /** Fix flagged midnight times, then verify again so the user sees the real remaining issues. */
  async fixMidnightTimesAndReverify(): Promise<boolean> {
    const policy = this.midnightPolicy.current();
    const fixed = this.fixFlaggedMidnightTimes();
    if (fixed === 0) return false;
    return this.verifyData([
      {
        message: `Updated ${fixed} midnight time(s) to ${policy} (date unchanged) and verified again.`,
        status: 'success'
      }
    ]);
  }

  fixFlaggedMissingHouseholdSizes(): number {
    return this.runFieldFix('householdSize', () => '1', value => !trimString(value));
  }

  fixFlaggedMissingBedroomSize1(bedroom: string): number {
    const br = parseBedroomChoice(bedroom);
    if (!br) return 0;
    return this.runFieldFix('bedroomSize1', () => br, value => !trimString(value));
  }

  async fixMissingHouseholdSizesAndReverify(): Promise<boolean> {
    const fixed = this.fixFlaggedMissingHouseholdSizes();
    if (fixed === 0) return false;
    return this.verifyData([
      {
        message: `Set Household Size to 1 for ${fixed} missing row(s) and verified again.`,
        status: 'success'
      }
    ]);
  }

  async fixMissingBedroomSize1AndReverify(bedroom: string): Promise<boolean> {
    const br = trimString(bedroom);
    const fixed = this.fixFlaggedMissingBedroomSize1(br);
    if (fixed === 0) return false;
    return this.verifyData([
      {
        message: `Set First Bedroom Choice to ${br} for ${fixed} missing row(s) and verified again.`,
        status: 'success'
      }
    ]);
  }

  fixFlaggedLongComments(): number {
    let changed = 0;
    this.propertyBundles.update(bundles => {
      const result = applyLongCommentFix(bundles);
      changed = result.changed;
      return result.bundles;
    });
    return changed;
  }

  async fixLongCommentsAndReverify(): Promise<boolean> {
    const fixed = this.fixFlaggedLongComments();
    if (fixed === 0) return false;
    return this.verifyData([
      {
        message: `Truncated ${fixed} comment field(s) to 200 characters and verified again.`,
        status: 'success'
      }
    ]);
  }

  async verifyData(
    leadingLogs: { message: string; status: SummaryLogEntry['status'] }[] = []
  ): Promise<boolean> {
    if (this.isVerifying()) return false;

    this.isVerifying.set(true);
    this.clearSummary();
    leadingLogs.forEach(entry => this.log(entry.message, entry.status));

    try {
      const bundles = this.propertyBundles();
      if (!this.hasImportData()) {
        this.log('No applicants to verify. Add them on Waitlist Data, then run again.', 'warning');
        return false;
      }

      const LOG_CAP = 150;
      let allValid = true;
      let warningCount = 0;
      const updatedBundles: PropertyBundle[] = [];

      for (const [propertyIndex, bundle] of bundles.entries()) {
        const rows = getNonEmptyImportRows(bundle.importRows);
        if (rows.length === 0) {
          updatedBundles.push({
            ...bundle,
            errorCount: 0,
            isValid: true,
            importRows: this.clearRowHighlights(bundle.importRows)
          });
          continue;
        }

        const propertyCode = resolvePropertyCodeFromBundle(bundle);
        const bundleWithCode = { ...bundle, propertyCode };
        const prefs = getPreferencesForProperty(bundleWithCode);
        const reviewed = this.reviewedDuplicates();
        const result = this.validationService.validate(
          rows,
          prefs,
          (firstName, lastName, rowCount) =>
            reviewed.get(duplicateGroupKey(propertyIndex, firstName, lastName)) === rowCount
        );

        let logged = 0;
        for (const msg of result.messages) {
          if (logged < LOG_CAP) {
            this.log(`[${propertyCode}] ${msg}`, 'error');
            logged++;
          }
        }
        if (result.messages.length > LOG_CAP) {
          this.log(
            `[${propertyCode}] … and ${result.messages.length - LOG_CAP} more issue(s). See highlighted cells in the grid.`,
            'error'
          );
        }

        result.warnings.forEach(msg => this.log(`[${propertyCode}] ${msg}`, 'warning'));
        warningCount += result.warnings.length;

        if (!result.isValid) allValid = false;

        updatedBundles.push({
          ...bundleWithCode,
          importRows: applyInvalidHighlights(bundle.importRows, rows, result.invalidCells, result.warningCells),
          errorCount: countInvalidCells(result.invalidCells),
          isValid: result.isValid
        });

        await yieldToMain();
      }

      this.propertyBundles.set(updatedBundles);

      if (allValid) {
        const count = updatedBundles.filter(b => getNonEmptyImportRows(b.importRows).length > 0).length;
        this.log(
          count === 1
            ? 'Waitlist import data has been validated successfully.'
            : `All ${count} properties have been validated successfully.`,
          'success'
        );
        const reviewedCount = this.duplicateApplicants().length - this.pendingDuplicates().length;
        if (reviewedCount > 0) {
          this.log(
            `${reviewedCount} duplicate ${reviewedCount === 1 ? 'name was' : 'names were'} reviewed and kept as different applicants.`,
            'info'
          );
        }
        if (warningCount > 0) {
          this.log(
            `Found ${warningCount} applicant ${warningCount === 1 ? 'name' : 'names'} on more than one row. Compare them on Review Duplicates before creating the ETL files.`,
            'warning'
          );
        }
      } else {
        this.log('Waitlist import data has issues. Review the highlighted cells on Waitlist Data.', 'error');
      }

      return allValid;
    } finally {
      this.isVerifying.set(false);
    }
  }

  async createCsvFiles(): Promise<boolean> {
    this.clearSummary();

    const bundles = this.propertyBundles().filter(b => getNonEmptyImportRows(b.importRows).length > 0);
    if (bundles.length === 0) {
      this.log('No applicants to export. Add them on Waitlist Data, then run again.', 'warning');
      return false;
    }

    const notValidated = bundles.filter(b => b.isValid !== true);
    if (notValidated.length > 0) {
      this.log(
        `Cannot generate ETL files. Run Verify Data first. Unvalidated properties: ${notValidated.map(b => b.propertyCode).join(', ')}.`,
        'error'
      );
      return false;
    }

    const outputs: PropertyEtlOutput[] = bundles.map(bundle => {
      const propertyCode = resolvePropertyCodeFromBundle(bundle);
      const bundleWithCode = { ...bundle, propertyCode };
      return {
        propertyCode,
        files: this.etlService.generateCsvFiles(
          getNonEmptyImportRows(bundle.importRows),
          getPreferencesForProperty(bundleWithCode),
          bundle.importSettings
        )
      };
    });

    outputs.forEach(output => {
      this.log(`[${output.propertyCode}] Starting ETL file generation...`, 'info');
    });

    const packages = this.buildPackagesForOutputs(outputs);
    if (packages === null) {
      return false;
    }

    if (!this.etlExportService.isFileSystemAccessSupported()) {
      const hint = this.etlExportService.folderExportBlockedMessage();
      this.log(hint, 'warning');
      const zipName = await this.etlExportService.downloadOutputsAsZip(outputs, packages);
      this.log(
        `Downloaded "${zipName}" with one subfolder per property. Unzip before Voyager ETL import or .pkg load.`,
        'success'
      );
      if (packages.length) {
        this.log(
          `Voyager package(s) included: ${packages.map(p => p.fileName).join(', ')}`,
          'success'
        );
      }
      this.log('Waitlist ETL files have been created successfully.', 'success');
      return true;
    }

    const outputDir = await this.etlExportService.pickOutputDirectory();
    if (!outputDir) {
      this.log('ETL generation cancelled — no output folder was selected.', 'warning');
      return false;
    }

    await this.etlExportService.writePropertyOutputs(outputDir, outputs, packages);
    this.log(
      `ETL files saved to "${outputDir.name}" in separate folders per property.`,
      'success'
    );
    if (packages.length) {
      this.log(
        `Voyager package(s) written: ${packages.map(p => p.fileName).join(', ')}`,
        'success'
      );
    }
    this.log('Waitlist ETL files have been created successfully.', 'success');

    return true;
  }

  /** Generate `.pkg` from an on-disk ETL folder (property subfolders or CSVs at root). */
  async createPackagesFromEtlFolder(): Promise<boolean> {
    this.clearSummary();

    const metaError = this.validatePackageMetadata();
    if (metaError) {
      this.log(metaError, 'error');
      return false;
    }

    if (!this.etlExportService.isFileSystemAccessSupported()) {
      this.log(this.etlExportService.folderExportBlockedMessage(), 'error');
      return false;
    }

    const rootDir = await this.etlExportService.pickEtlSourceDirectory();
    if (!rootDir) {
      this.log('Package generation cancelled — no folder was selected.', 'warning');
      return false;
    }

    const folders = await this.etlExportService.readEtlFolders(rootDir);
    if (!folders.length) {
      this.log(
        'No ETL CSV files found. Select a folder that contains property subfolders (or CSVs at the root) from Step 2.',
        'error'
      );
      return false;
    }

    let wrote = 0;
    for (const folder of folders) {
      const missing = missingRequiredEtlFiles(folder.etlFiles);
      if (missing.length) {
        this.log(
          `[${folder.propertyCode}] Skipped — missing required ETL file(s): ${missing.join(', ')}`,
          'error'
        );
        continue;
      }

      try {
        const result = this.packageGenerationService.generatePackage({
          caseId: this.packageCaseId().trim(),
          createdBy: this.packageCreatedBy().trim(),
          clientId: this.packageClientId().trim(),
          clientName: this.packageClientName().trim(),
          etlFiles: folder.etlFiles
        });
        await this.etlExportService.writePackageFile(
          folder.directoryHandle,
          result.pkgFileName,
          result.pkgContent
        );
        wrote++;
        this.log(
          `[${folder.propertyCode}] Package ${result.pkgFileName} (${result.prospectCount} prospects, ${result.wlCount} WL rows).`,
          'success'
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        this.log(`[${folder.propertyCode}] Package failed: ${msg}`, 'error');
      }
    }

    if (wrote === 0) {
      this.log('No packages were created.', 'error');
      return false;
    }

    this.log(`Created ${wrote} package file(s) in "${rootDir.name}".`, 'success');
    return true;
  }

  private validatePackageMetadata(): string | null {
    if (!this.packageCaseId().trim()) {
      return 'Case ID is required for package generation.';
    }
    if (!this.packageCreatedBy().trim()) {
      return 'Created By is required for package generation.';
    }
    return null;
  }

  private buildPackagesForOutputs(
    outputs: PropertyEtlOutput[]
  ): { propertyCode: string; fileName: string; content: string }[] | null {
    if (!this.writePackageWithEtl()) {
      return [];
    }

    const metaError = this.validatePackageMetadata();
    if (metaError) {
      this.log(metaError, 'error');
      return null;
    }

    const packages: { propertyCode: string; fileName: string; content: string }[] = [];
    for (const output of outputs) {
      try {
        const etlFiles = this.packageGenerationService.etlRecordFromGeneratedFiles(output.files);
        const result = this.packageGenerationService.generatePackage({
          caseId: this.packageCaseId().trim(),
          createdBy: this.packageCreatedBy().trim(),
          clientId: this.packageClientId().trim(),
          clientName: this.packageClientName().trim(),
          etlFiles
        });
        packages.push({
          propertyCode: output.propertyCode,
          fileName: result.pkgFileName,
          content: result.pkgContent
        });
        this.log(
          `[${output.propertyCode}] Prepared ${result.pkgFileName} (${result.prospectCount} prospects).`,
          'info'
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        this.log(`[${output.propertyCode}] Package not created: ${msg}`, 'error');
        return null;
      }
    }
    return packages;
  }

  private updateActiveBundle(updater: (bundle: PropertyBundle) => PropertyBundle): void {
    this.updateBundleAt(this.activePropertyIndex(), updater);
  }

  private updateBundleAt(index: number, updater: (bundle: PropertyBundle) => PropertyBundle): void {
    this.propertyBundles.update(bundles =>
      bundles.map((bundle, i) => (i === index ? updater(bundle) : bundle))
    );
  }

  private clearRowHighlights(rows: ImportRow[]): ImportRow[] {
    return rows.map(r => ({ ...r, invalidFields: new Set<string>(), warningFields: new Set<string>() }));
  }

  private log(message: string, status: SummaryLogEntry['status'] = 'info'): void {
    this.summaryLogs.update(logs => [...logs, { timestamp: new Date(), message, status }]);
  }

  getFieldValue(row: ImportRow, field: string): string {
    return getImportFieldValue(row, field);
  }

  private runFieldFix(
    field: string,
    valueFor: () => string,
    shouldFix: (current: string) => boolean
  ): number {
    let changed = 0;
    this.propertyBundles.update(bundles => {
      const result = applyFlaggedFieldFix(bundles, field, valueFor, shouldFix);
      changed = result.changed;
      return result.bundles;
    });
    return changed;
  }
}

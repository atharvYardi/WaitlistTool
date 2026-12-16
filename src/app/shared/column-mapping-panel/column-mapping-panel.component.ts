import { NgTemplateOutlet } from '@angular/common';
import { Component, EventEmitter, Input, OnChanges, Output, SimpleChanges, inject } from '@angular/core';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { NgbAlert, NgbNav, NgbNavContent, NgbNavItem, NgbNavLink, NgbNavOutlet } from '@ng-bootstrap/ng-bootstrap';
import { PageSlideModule, SimpleDialogService } from 'yardi-angular-framework-bootstrap';
import { firstValueFrom } from 'rxjs';
import { PageslideSizeService } from '../../services/pageslide-size.service';
import { FormsModule } from '@angular/forms';
import {
  IMPORT_COLUMN_DEFS,
  PREFERENCE_COLUMN_DEFS
} from '../../models/column-definitions';
import {
  ColumnMappingEntry,
  ColumnMappingProfile,
  ExcelInspectResult,
  ImportFileOptions
} from '../../models/column-mapping.model';
import { ColumnMappingService } from '../../services/column-mapping.service';
import { ExcelImportService } from '../../services/excel-import.service';
import {
  buildMappingEntries,
  buildHeaderLookup,
  countUnmapped,
  entriesToMappingRecord,
  labelForKey,
  missingRequiredImportKeys,
  suggestTargetKey
} from '../../utils/column-mapping.utils';

@Component({
  selector: 'app-column-mapping-panel',
  standalone: true,
  imports: [
    FormsModule,
    NgTemplateOutlet,
    FaIconComponent,
    NgbAlert,
    NgbNav,
    NgbNavItem,
    NgbNavLink,
    NgbNavContent,
    NgbNavOutlet,
    PageSlideModule
  ],
  templateUrl: './column-mapping-panel.component.html'
})
export class ColumnMappingPanelComponent implements OnChanges {
  readonly importColumns = IMPORT_COLUMN_DEFS;
  readonly preferenceColumns = PREFERENCE_COLUMN_DEFS;

  @Input({ required: true }) inspect!: ExcelInspectResult;
  @Input() file!: File;
  @Input() batchFileCount = 1;
  @Input() folderLabel = '';
  @Output() confirmed = new EventEmitter<ImportFileOptions>();
  @Output() cancelled = new EventEmitter<void>();

  importSheetName = '';
  preferenceSheetName = '';
  importEntries: ColumnMappingEntry[] = [];
  preferenceEntries: ColumnMappingEntry[] = [];
  profileName = '';
  selectedProfileId = '';
  activeTab: 'import' | 'preferences' = 'import';
  /** Quick = one-click when required fields are mapped; advanced = full grid */
  mappingPhase: 'quick' | 'advanced' = 'quick';
  listFilter: 'attention' | 'unmapped' | 'all' = 'attention';

  private readonly importLookup = buildHeaderLookup(IMPORT_COLUMN_DEFS);
  private readonly preferenceLookup = buildHeaderLookup(PREFERENCE_COLUMN_DEFS);

  private readonly simpleDialog = inject(SimpleDialogService);
  private readonly pageslideSize = inject(PageslideSizeService);

  constructor(
    public mappingService: ColumnMappingService,
    private excelImportService: ExcelImportService
  ) {}

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['inspect'] && this.inspect) {
      this.importSheetName = this.inspect.importSheetName;
      this.preferenceSheetName = this.inspect.preferenceSheetName ?? '';
      this.importEntries = this.inspect.importEntries.map(e => ({ ...e }));
      this.preferenceEntries = this.inspect.preferenceEntries.map(e => ({ ...e }));
      this.profileName =
        this.batchFileCount > 1 && this.folderLabel
          ? `${this.folderLabel} mapping`
          : this.inspect.fileName.replace(/\.[^.]+$/, '') + ' mapping';
      this.runAutoMatch();
      this.listFilter = 'attention';
    }
  }

  get profiles(): ColumnMappingProfile[] {
    return this.mappingService.listProfiles();
  }

  get unmappedImportCount(): number {
    return countUnmapped(this.importEntries);
  }

  get unmappedPreferenceCount(): number {
    return countUnmapped(this.preferenceEntries);
  }

  get missingRequired(): string[] {
    return missingRequiredImportKeys(this.importEntries);
  }

  get canImport(): boolean {
    return this.missingRequired.length === 0;
  }

  get mappedImportCount(): number {
    return this.importEntries.filter(e => e.targetKey).length;
  }

  get importProgressPercent(): number {
    if (this.importEntries.length === 0) return 100;
    return Math.round((this.mappedImportCount / this.importEntries.length) * 100);
  }

  get skippedImportEntries(): ColumnMappingEntry[] {
    return this.importEntries.filter(e => !e.targetKey);
  }

  get mappedImportSummary(): ColumnMappingEntry[] {
    return this.importEntries.filter(e => e.targetKey);
  }

  get visibleImportEntries(): ColumnMappingEntry[] {
    return this.filterEntries(this.importEntries);
  }

  get visiblePreferenceEntries(): ColumnMappingEntry[] {
    return this.filterEntries(this.preferenceEntries);
  }

  openAdvancedMapping(): void {
    this.mappingPhase = 'advanced';
  }

  runAutoMatch(): void {
    this.importEntries = this.importEntries.map(entry => {
      if (entry.targetKey) return entry;
      const suggested = suggestTargetKey(entry.sourceHeader, IMPORT_COLUMN_DEFS, this.importLookup);
      return suggested ? { ...entry, targetKey: suggested } : entry;
    });
    this.preferenceEntries = this.preferenceEntries.map(entry => {
      if (entry.targetKey) return entry;
      const suggested = suggestTargetKey(
        entry.sourceHeader,
        PREFERENCE_COLUMN_DEFS,
        this.preferenceLookup
      );
      return suggested ? { ...entry, targetKey: suggested } : entry;
    });
    if (this.missingRequired.length === 0) {
      this.mappingPhase = 'quick';
    }
  }

  private filterEntries(entries: ColumnMappingEntry[]): ColumnMappingEntry[] {
    if (this.listFilter === 'all') return entries;
    return entries.filter(e => !e.targetKey);
  }


  targetLabel(key: string, cols: typeof IMPORT_COLUMN_DEFS): string {
    return key ? labelForKey(key, cols) : '— Skip this column —';
  }

  onProfileSelected(profileId: string): void {
    this.selectedProfileId = profileId;
    if (!profileId) return;
    const profile = this.mappingService.getProfile(profileId);
    if (!profile) return;

    if (profile.importSheetName) this.importSheetName = profile.importSheetName;
    if (profile.preferenceSheetName) this.preferenceSheetName = profile.preferenceSheetName;

    this.importEntries = buildMappingEntries(
      this.inspect.importHeaders,
      IMPORT_COLUMN_DEFS,
      this.importLookup,
      profile.importMappings
    );
    this.preferenceEntries = buildMappingEntries(
      this.inspect.preferenceHeaders,
      PREFERENCE_COLUMN_DEFS,
      this.preferenceLookup,
      profile.preferenceMappings
    );
    this.profileName = profile.name;
  }

  saveProfile(): void {
    const profile = this.mappingService.saveProfile(
      this.profileName,
      entriesToMappingRecord(this.importEntries),
      entriesToMappingRecord(this.preferenceEntries),
      this.importSheetName,
      this.preferenceSheetName || null,
      this.selectedProfileId || undefined
    );
    this.selectedProfileId = profile.id;
  }

  async deleteSelectedProfile(): Promise<void> {
    if (!this.selectedProfileId) return;
    const confirmed = await firstValueFrom(
      this.simpleDialog.open({
        title: 'Delete Mapping Profile',
        text: 'Delete this saved mapping profile?',
        okText: 'Delete',
        cancelText: 'Cancel'
      })
    );
    if (!confirmed) return;
    this.mappingService.deleteProfile(this.selectedProfileId);
    this.selectedProfileId = '';
  }

  get slideSize(): number {
    return this.pageslideSize.getPageslideScreenSizeByPercent(60);
  }

  onOpenChange(open: boolean): void {
    if (!open) {
      this.cancel();
    }
  }

  confirmImport(): void {
    if (!this.canImport) return;
    this.confirmed.emit({
      importSheetName: this.importSheetName,
      preferenceSheetName: this.preferenceSheetName || null,
      importMappings: entriesToMappingRecord(this.importEntries),
      preferenceMappings: entriesToMappingRecord(this.preferenceEntries)
    });
  }

  cancel(): void {
    this.cancelled.emit();
  }

  async onSheetsChanged(): Promise<void> {
    if (!this.file) return;
    const inspect = await this.excelImportService.inspectFile(this.file, {
      importSheetName: this.importSheetName,
      preferenceSheetName: this.preferenceSheetName || undefined,
      importMappings: entriesToMappingRecord(this.importEntries),
      preferenceMappings: entriesToMappingRecord(this.preferenceEntries)
    });
    this.importEntries = inspect.importEntries.map(e => ({ ...e }));
    this.preferenceEntries = inspect.preferenceEntries.map(e => ({ ...e }));
  }
}

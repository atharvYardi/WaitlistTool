import { RouterLink } from '@angular/router';
import {
  afterNextRender,
  Component,
  computed,
  effect,
  ElementRef,
  HostListener,
  inject,
  model,
  signal,
  TemplateRef,
  untracked,
  ViewChild
} from '@angular/core';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { NgbModal, NgbModalRef, NgbPagination, NgbTooltip } from '@ng-bootstrap/ng-bootstrap';
import { SimpleDialogService } from 'yardi-angular-framework-bootstrap';
import { firstValueFrom } from 'rxjs';
import { BannerComponent } from '../../common/components/banner/banner.component';
import { FormsModule } from '@angular/forms';

import { ColumnDef, IMPORT_COLUMN_DEFS } from '../../models/column-definitions';
import {
  excelDisplayToDatetimeLocal,
  toDatetimeLocal
} from '../../utils/date-utils';

import { ExcelInspectResult, ImportFileOptions } from '../../models/column-mapping.model';

import { WaitlistStateService } from '../../services/waitlist-state.service';

import {
  clipboardDataToPasteText,
  clipboardTextLooksLikeGrid
} from '../../utils/excel-paste.utils';
import {
  entryImportRowIndex,
  indexedFilledImportRows,
  isExcelFile
} from '../../utils/property-bundle.utils';
import { trimString } from '../../utils/string-utils';

import { ColumnMappingPanelComponent } from '../../shared/column-mapping-panel/column-mapping-panel.component';
import { scrollWrapperToShowCell } from '../../utils/scroll-utils';
import { DisableNumberInputWheelDirective } from '../../shared/disable-number-input-wheel.directive';
import { FitViewportHeightDirective } from '../../shared/fit-viewport-height.directive';
import { GridColumnSizer } from '../../shared/grid-column-sizer';
import { importFieldValue } from '../../utils/duplicate-review.utils';
import { ImportRow } from '../../models/waitlist.models';

@Component({

  selector: 'app-import-data',

  standalone: true,

  imports: [RouterLink, ColumnMappingPanelComponent, FormsModule, FaIconComponent, BannerComponent, NgbPagination, NgbTooltip, FitViewportHeightDirective],

  templateUrl: './import-data.component.html',
  styleUrl: './import-data.component.scss'

})

export class ImportDataComponent {

  readonly columns = IMPORT_COLUMN_DEFS;

  readonly pageSizeOptions = [50, 100, 150, 200];

  readonly pageIndex = signal(0);

  readonly pageSize = signal(100);

  /** Bumped after paste so the grid re-renders bound inputs. */
  readonly gridRenderKey = signal(0);

  /** Active cell for Excel-style paste (right/down from here). */
  readonly pasteAnchor = signal<{ rowIndex: number; colIndex: number }>({
    rowIndex: 0,
    colIndex: 0
  });

  /** Last pasted block (for highlighting consecutive columns). */
  readonly lastPasteSpan = signal<{
    rowStart: number;
    rowEnd: number;
    colStart: number;
    colEnd: number;
  } | null>(null);

  /** Whether the "Load from Excel" options are expanded; toggled from the page header. */
  readonly importSourcesOpen = model(false);

  private readonly highlightNavigateIndex = signal(0);

  /** Flat list of highlighted cells (after Verify), in property/row order. */
  readonly highlightedIssues = computed(() => {
    const issues: { propertyIndex: number; rowIndex: number; field: string }[] = [];
    this.state.propertyBundles().forEach((bundle, propertyIndex) => {
      bundle.importRows.forEach((row, rowIndex) => {
        if (!row.invalidFields?.size) {
          return;
        }
        for (const field of row.invalidFields) {
          issues.push({ propertyIndex, rowIndex, field });
        }
      });
    });
    return issues;
  });

  readonly totalHighlightedCount = computed(() => this.highlightedIssues().length);

  readonly activePropertyHighlightedCount = computed(() => {
    const active = this.state.activePropertyIndex();
    return this.highlightedIssues().filter(i => i.propertyIndex === active).length;
  });

  readonly nextHighlightButtonLabel = computed(() => {
    const total = this.totalHighlightedCount();
    if (total === 0) {
      return '';
    }
    if (total === 1) {
      return 'Show highlighted cell';
    }
    const position = (this.highlightNavigateIndex() % total) + 1;
    return `Next issue (${position} of ${total})`;
  });

  /** Filled rows for the current page, plus the blank entry row on the last page. */
  readonly pagedImport = computed(() => {
    const allRows = this.state.importRows();
    const indexed = indexedFilledImportRows(allRows);
    const size = this.pageSize();
    const total = indexed.length;
    const pageCount = Math.max(1, Math.ceil(total / size));
    const page = Math.min(this.pageIndex(), pageCount - 1);
    const start = page * size;
    const rows = indexed
      .slice(start, start + size)
      .map(({ index }) => ({ index, isEntry: false }));
    if (page === pageCount - 1) {
      rows.push({ index: entryImportRowIndex(allRows), isEntry: true });
    }
    return {
      start,
      end: Math.min(start + size, total),
      total,
      rows,
      page,
      pageCount
    };
  });



  @ViewChild('fileInput') fileInput!: ElementRef<HTMLInputElement>;

  @ViewChild('clientFileInput') clientFileInput!: ElementRef<HTMLInputElement>;

  @ViewChild('folderInput') folderInput!: ElementRef<HTMLInputElement>;

  @ViewChild('clientFolderInput') clientFolderInput!: ElementRef<HTMLInputElement>;

  @ViewChild('tableWrapper') tableWrapper?: ElementRef<HTMLElement>;



  importMessage = '';

  importMessageType: 'success' | 'error' | 'warning' | '' = '';

  isDragOver = false;

  pendingFile: File | null = null;

  pendingFiles: File[] | null = null;

  pendingFolderLabel: string | null = null;

  pendingInspect: ExcelInspectResult | null = null;

  showMappingPanel = false;



  private readonly modal = inject(NgbModal);
  private readonly simpleDialog = inject(SimpleDialogService);
  private loadModalRef?: NgbModalRef;

  @ViewChild('loadFromExcelModal') loadFromExcelModal?: TemplateRef<unknown>;

  readonly sizer: GridColumnSizer<ImportRow>;

  constructor(public state: WaitlistStateService) {
    this.sizer = new GridColumnSizer('waitlist.columnWidths.applicants', this.columns, this.state.importRows, importFieldValue, 84);
    afterNextRender(() => {
      const table = this.tableWrapper?.nativeElement.querySelector('table');
      if (table) this.sizer.useFontOf(table);
    });
    /* The page header toggles importSourcesOpen; the options are shown as a modal (CM modal pattern). */
    effect(() => {
      const open = this.importSourcesOpen();
      untracked(() => (open ? this.openLoadModal() : this.closeLoadModal()));
    });
  }

  private openLoadModal(): void {
    if (this.loadModalRef || !this.loadFromExcelModal) {
      return;
    }
    this.loadModalRef = this.modal.open(this.loadFromExcelModal, { size: 'lg', scrollable: true });
    this.loadModalRef.hidden.subscribe(() => {
      this.loadModalRef = undefined;
      this.importSourcesOpen.set(false);
    });
  }

  closeLoadModal(): void {
    this.loadModalRef?.close();
  }



  dismissMessage(): void {

    this.importMessage = '';

    this.importMessageType = '';

  }



  onUploadPanelClick(event: MouseEvent): void {

    const target = event.target as HTMLElement;

    if (target.closest('.link-btn, .banner-dismiss, .import-banner, .mapping-backdrop, .mapping-dialog')) return;

    this.triggerFolderUpload();

  }



  onUploadPanelSpace(event: Event): void {

    event.preventDefault();

    this.triggerFolderUpload();

  }



  onDragOver(event: DragEvent): void {

    event.preventDefault();

    event.stopPropagation();

    this.isDragOver = true;

  }



  onDragLeave(event: DragEvent): void {

    event.preventDefault();

    event.stopPropagation();

    this.isDragOver = false;

  }



  async onDrop(event: DragEvent): Promise<void> {

    event.preventDefault();

    event.stopPropagation();

    this.isDragOver = false;



    const items = event.dataTransfer?.items;

    const files = event.dataTransfer?.files;

    if (!files?.length) return;



    this.importMessage = '';

    this.importMessageType = '';

    this.closeMappingPanel();



    const collected: File[] = [];

    if (items && items.length > 0) {

      for (const item of Array.from(items)) {

        if (item.kind !== 'file') continue;

        const entry = item.webkitGetAsEntry?.();

        if (entry?.isDirectory) {

          await this.importDroppedFolder(entry as FileSystemDirectoryEntry);

          return;

        }

        const file = item.getAsFile();

        if (file && isExcelFile(file)) collected.push(file);

      }

    }



    if (collected.length === 0) {

      for (const file of Array.from(files)) {

        if (isExcelFile(file)) collected.push(file);

      }

    }



    if (collected.length === 0) {

      this.importMessage = 'No Excel files (.xlsm, .xlsx, .xls) found in the drop.';

      this.importMessageType = 'error';

      return;

    }



    if (collected.length === 1) {

      await this.beginFileImport(collected[0], false);

      return;

    }



    await this.beginFolderImport(collected, 'Dropped files', false);

  }



  private async importDroppedFolder(entry: FileSystemDirectoryEntry): Promise<void> {

    const files = await this.readDirectoryFiles(entry);

    const excelFiles = files.filter(f => isExcelFile(f));

    if (excelFiles.length === 0) {

      this.importMessage = 'No Excel files found in the dropped folder.';

      this.importMessageType = 'error';

      return;

    }

    await this.beginFolderImport(excelFiles, entry.name, false);

  }



  private readDirectoryFiles(dir: FileSystemDirectoryEntry): Promise<File[]> {

    return new Promise((resolve, reject) => {

      const reader = dir.createReader();

      const allFiles: File[] = [];



      const readBatch = (): void => {

        reader.readEntries(async entries => {

          if (entries.length === 0) {

            resolve(allFiles);

            return;

          }



          for (const entry of entries) {

            if (entry.isFile) {

              const file = await this.entryToFile(entry as FileSystemFileEntry);

              if (file) allFiles.push(file);

            } else if (entry.isDirectory) {

              const nested = await this.readDirectoryFiles(entry as FileSystemDirectoryEntry);

              allFiles.push(...nested);

            }

          }

          readBatch();

        }, reject);

      };



      readBatch();

    });

  }



  private entryToFile(entry: FileSystemFileEntry): Promise<File | null> {

    return new Promise(resolve => {

      entry.file(resolve, () => resolve(null));

    });

  }



  private canAutoImport(inspect: ExcelInspectResult): boolean {

    return (

      inspect.missingRequiredImport.length === 0 &&

      inspect.unmappedImportCount === 0 &&

      inspect.isStandardTemplate

    );

  }



  private async confirmReplaceIfNeeded(): Promise<boolean> {

    if (!this.state.hasImportData()) return true;

    return firstValueFrom(
      this.simpleDialog.open({
        title: 'Replace Data',
        text: 'Existing property data will be replaced with data from the uploaded file. Continue?',
        okText: 'Replace',
        cancelText: 'Cancel'
      })
    );

  }



  private async beginFileImport(file: File, forceMapping: boolean): Promise<void> {
    this.closeLoadModal();

    if (!(await this.confirmReplaceIfNeeded())) return;



    this.state.isImporting.set(true);

    try {

      const inspect = await this.state.inspectExcel(file);

      if (!forceMapping && this.canAutoImport(inspect)) {

        await this.runImport(file, {});

        return;

      }



      this.pendingFile = file;

      this.pendingFiles = null;

      this.pendingFolderLabel = null;

      this.pendingInspect = inspect;

      this.showMappingPanel = true;

      this.importMessage = forceMapping

        ? 'Map client columns below, then click Import with Mapping.'

        : 'Some columns need mapping. Review the suggestions below, then import.';

      this.importMessageType = 'warning';

    } catch (e) {

      this.importMessage = `Could not read file: ${(e as Error).message}`;

      this.importMessageType = 'error';

    } finally {

      this.state.isImporting.set(false);

    }

  }



  private async runImport(file: File, options: ImportFileOptions): Promise<void> {

    const result = await this.state.importFromExcel(file, options);

    this.applyImportResult(result);

    this.closeMappingPanel();

  }



  async onMappingConfirmed(options: ImportFileOptions): Promise<void> {

    if (this.pendingFiles && this.pendingFiles.length > 1 && this.pendingFolderLabel) {

      await this.runFolderImport(this.pendingFiles, this.pendingFolderLabel, options);

    } else if (this.pendingFile) {

      await this.runImport(this.pendingFile, options);

    }

  }



  onMappingCancelled(): void {

    this.closeMappingPanel();

    this.importMessage = 'Import cancelled.';

    this.importMessageType = '';

  }



  closeMappingPanel(): void {

    this.showMappingPanel = false;

    this.pendingFile = null;

    this.pendingFiles = null;

    this.pendingFolderLabel = null;

    this.pendingInspect = null;

  }



  private async beginFolderImport(
    files: File[],
    folderLabel: string,
    forceMapping: boolean
  ): Promise<void> {
    this.closeLoadModal();

    const excelFiles = files.filter(isExcelFile).sort((a, b) => a.name.localeCompare(b.name));

    if (excelFiles.length === 0) {

      this.importMessage = 'No Excel files (.xlsm, .xlsx, .xls) found.';

      this.importMessageType = 'error';

      return;

    }



    if (excelFiles.length === 1) {

      await this.beginFileImport(excelFiles[0], forceMapping);

      return;

    }



    if (!(await this.confirmReplaceIfNeeded())) return;



    this.state.isImporting.set(true);

    try {

      const inspect = await this.state.inspectExcel(excelFiles[0]);

      if (!forceMapping && this.canAutoImport(inspect)) {

        await this.runFolderImport(excelFiles, folderLabel, {});

        return;

      }



      this.pendingFile = excelFiles[0];

      this.pendingFiles = excelFiles;

      this.pendingFolderLabel = folderLabel;

      this.pendingInspect = inspect;

      this.showMappingPanel = true;

      this.importMessage = forceMapping

        ? `Map columns once — the same mapping applies to all ${excelFiles.length} files in "${folderLabel}".`

        : `Some columns need mapping. Map once — the same mapping applies to all ${excelFiles.length} files in "${folderLabel}".`;

      this.importMessageType = 'warning';

    } catch (e) {

      this.importMessage = `Could not read file: ${(e as Error).message}`;

      this.importMessageType = 'error';

    } finally {

      this.state.isImporting.set(false);

    }

  }



  private async runFolderImport(
    files: File[],
    folderLabel: string,
    options: ImportFileOptions
  ): Promise<void> {

    const result = await this.state.importFromFolder(files, folderLabel, options);

    if (result.success) {

      const usedMapping = !!(
        options.importMappings && Object.keys(options.importMappings).length > 0

      );

      const mappingNote = usedMapping ? ' Column mapping applied to all files.' : '';

      this.importMessage = `Loaded ${result.propertyCount} propert${result.propertyCount === 1 ? 'y' : 'ies'} (${result.totalImportRows} import row(s), ${result.totalPreferenceRows} preference row(s)).${mappingNote}`;

      this.importMessageType = result.warnings.length > 0 || result.errors.length > 0 ? 'warning' : 'success';

    } else {

      this.importMessage = result.errors.join(' ') || 'Import failed.';

      this.importMessageType = 'error';

    }

    this.closeMappingPanel();

  }



  private applyImportResult(result: Awaited<ReturnType<WaitlistStateService['importFromExcel']>>): void {

    if (result.success) {

      const mappingNote = result.usedColumnMapping ? ' Column mapping was applied.' : '';

      this.importMessage = `Loaded ${result.importRowCount} row(s) from Import_Data and ${result.preferenceRowCount} row(s) from Preferences.${mappingNote}`;

      this.importMessageType = result.warnings.length > 0 ? 'warning' : 'success';

    } else {

      this.importMessage = result.errors.join(' ');

      this.importMessageType = 'error';

    }

  }



  onCellChange(rowIndex: number, field: string, event: Event): void {

    const value = (event.target as HTMLInputElement | HTMLSelectElement).value;

    this.state.updateImportRow(rowIndex, field, value);

  }

  getDisplayValue(rowIndex: number, col: ColumnDef): string {
    return this.getValue(rowIndex, col.key);
  }

  /** Value for datetime-local inputs (YYYY-MM-DDTHH:mm). */
  getDateInputValue(rowIndex: number, col: ColumnDef): string {
    const raw = this.getValue(rowIndex, col.key);
    if (!raw) {
      return '';
    }
    return toDatetimeLocal(raw);
  }

  onCellModelChange(rowIndex: number, col: ColumnDef, value: string): void {
    let stored = value;
    if (col.type === 'date') {
      if (!value.trim()) {
        stored = '';
      } else if (!/^\d{4}-\d{2}-\d{2}T/.test(value)) {
        // Kept as entered (12:00 AM included); Verify Data flags midnight and offers the Voyager fix.
        stored = excelDisplayToDatetimeLocal(value) || toDatetimeLocal(value) || value;
      }
    }

    const isEntryRow = rowIndex >= entryImportRowIndex(this.state.importRows());
    if (isEntryRow && !trimString(stored)) {
      return;
    }
    this.state.updateImportRow(rowIndex, col.key, stored);

    if (isEntryRow) {
      // Same default as Excel paste: Property Code is mandatory for validation and export.
      if (col.key !== 'property' && !trimString(this.state.importRows()[rowIndex]?.property)) {
        this.state.updateImportRow(rowIndex, 'property', this.state.activeBundle().propertyCode);
      }
      this.showPageForRow(rowIndex);
    }
  }



  hasWarning(rowIndex: number, field: string): boolean {
    return this.state.importRows()[rowIndex]?.warningFields?.has(field) ?? false;
  }

  isInvalid(rowIndex: number, field: string): boolean {

    const row = this.state.importRows()[rowIndex];

    return row?.invalidFields?.has(field) ?? false;

  }



  getValue(rowIndex: number, field: string): string {

    const row = this.state.importRows()[rowIndex];

    return row ? this.state.getFieldValue(row, field) : '';

  }

  /** Switch to the page that contains a filled row (no-op if the row is blank). */
  private showPageForRow(rowIndex: number): void {
    const pos = indexedFilledImportRows(this.state.importRows()).findIndex(item => item.index === rowIndex);
    if (pos >= 0) {
      this.pageIndex.set(Math.floor(pos / this.pageSize()));
    }
  }



  triggerFileUpload(): void {

    this.fileInput.nativeElement.click();

  }



  triggerClientFileUpload(): void {

    this.clientFileInput.nativeElement.click();

  }



  triggerFolderUpload(): void {

    this.folderInput.nativeElement.click();

  }



  triggerClientFolderUpload(): void {

    this.clientFolderInput.nativeElement.click();

  }



  onPageSizeChange(event: Event): void {
    const value = Number((event.target as HTMLSelectElement).value);
    if (value > 0) {
      this.pageSize.set(value);
      this.pageIndex.set(0);
    }
  }

  goToFirstPage(): void {
    this.pageIndex.set(0);
  }

  goToPrevPage(): void {
    this.pageIndex.update(p => Math.max(0, p - 1));
  }

  goToNextPage(): void {
    const { pageCount } = this.pagedImport();
    this.pageIndex.update(p => Math.min(pageCount - 1, p + 1));
  }

  goToLastPage(): void {
    const { pageCount } = this.pagedImport();
    this.pageIndex.set(Math.max(0, pageCount - 1));
  }

  toggleImportSources(): void {
    this.importSourcesOpen.update(v => !v);
  }

  scrollToGrid(): void {
    document.getElementById('waitlist-grid-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    this.tableWrapper?.nativeElement.focus({ preventScroll: true });
  }

  jumpToNextHighlightedCell(): void {
    const issues = this.highlightedIssues();
    if (issues.length === 0) {
      this.scrollToGrid();
      return;
    }
    let index = this.highlightNavigateIndex();
    if (index >= issues.length) {
      index = 0;
    }
    const issue = issues[index];
    this.highlightNavigateIndex.set((index + 1) % issues.length);

    if (issue.propertyIndex !== this.state.activePropertyIndex()) {
      this.state.setActivePropertyIndex(issue.propertyIndex);
      this.pageIndex.set(0);
    }
    this.focusInvalidCell(issue.rowIndex, issue.field);
  }

  private focusInvalidCell(rowIndex: number, field: string): void {
    const colIndex = this.columns.findIndex(c => c.key === field);
    if (colIndex < 0) {
      this.scrollToGrid();
      return;
    }
    this.showPageForRow(rowIndex);
    this.onCellFocus(rowIndex, field);
    setTimeout(() => {
      const wrapper = this.tableWrapper?.nativeElement;
      if (wrapper) {
        scrollWrapperToShowCell(wrapper, rowIndex, colIndex);
        const row = wrapper.querySelector(`tbody tr[data-row-index="${rowIndex}"]`);
        const cell = row?.children.item(colIndex + 1);
        const input = cell?.querySelector('input, select') as HTMLElement | null;
        input?.focus({ preventScroll: true });
      }
    }, 0);
  }

  /** Called by the page when the active property changes: start at the top of the new grid. */
  resetGridView(): void {
    this.pageIndex.set(0);
    this.pasteAnchor.set({ rowIndex: 0, colIndex: 0 });
  }

  columnIndexForKey(colKey: string): number {
    return this.columns.findIndex(c => c.key === colKey);
  }

  onCellFocus(rowIndex: number, colKey: string): void {
    const colIndex = this.columnIndexForKey(colKey);
    if (colIndex >= 0) {
      this.pasteAnchor.set({ rowIndex, colIndex });
    }
  }

  /** Keep paste anchor column in view without jumping back to Property. */
  private ensureColumnVisible(colIndex: number, wrapper: HTMLElement): void {
    if (colIndex < 0) {
      return;
    }
    const headerCell = wrapper.querySelector(
      `thead th:nth-child(${colIndex + 2})`
    ) as HTMLElement | null;
    headerCell?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  isPasteAnchor(rowIndex: number, colKey: string): boolean {
    const anchor = this.pasteAnchor();
    return anchor.rowIndex === rowIndex && anchor.colIndex === this.columnIndexForKey(colKey);
  }

  isInPasteSeries(rowIndex: number, colKey: string): boolean {
    const span = this.lastPasteSpan();
    if (!span) {
      return false;
    }
    const colIndex = this.columnIndexForKey(colKey);
    return (
      rowIndex >= span.rowStart &&
      rowIndex <= span.rowEnd &&
      colIndex >= span.colStart &&
      colIndex <= span.colEnd
    );
  }

  onTablePasteCapture(event: Event): void {
    const clip = event as ClipboardEvent;
    const text = clipboardDataToPasteText(clip.clipboardData);
    if (!clipboardTextLooksLikeGrid(text)) {
      return;
    }
    event.preventDefault();
    event.stopImmediatePropagation();
    this.syncPasteAnchorFromGridTarget(event.target);
    void this.applyClipboardText(text);
  }

  onPasteAreaPaste(event: ClipboardEvent): void {
    const text = clipboardDataToPasteText(event.clipboardData);
    if (!clipboardTextLooksLikeGrid(text)) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    void this.applyClipboardText(text);
  }

  private syncPasteAnchorFromGridTarget(target: EventTarget | null): void {
    const el = target as HTMLElement | null;
    const td = el?.closest('td');
    if (!td || td.classList.contains('row-num') || td.classList.contains('actions-col')) {
      return;
    }
    const tr = td.closest('tbody tr');
    if (!tr) {
      return;
    }
    const rowIndex = Number(tr.getAttribute('data-row-index'));
    const colIndex = Array.from(tr.children).indexOf(td) - 1;
    if (Number.isFinite(rowIndex) && rowIndex >= 0 && colIndex >= 0) {
      this.pasteAnchor.set({ rowIndex, colIndex });
    }
  }

  importRowTrack(item: { index: number }): string {
    return `${this.gridRenderKey()}-${item.index}`;
  }

  private async applyClipboardText(text: string): Promise<void> {
    if (!text.trim()) {
      this.importMessage = 'Clipboard is empty.';
      this.importMessageType = 'warning';
      return;
    }

    this.importMessage = '';
    this.importMessageType = '';

    const { rowIndex: startRow, colIndex: startCol } = this.pasteAnchor();

    const scrollEl = this.tableWrapper?.nativeElement;
    const savedScrollLeft = scrollEl?.scrollLeft ?? 0;
    const savedScrollTop = scrollEl?.scrollTop ?? 0;

    const result = this.state.applySpreadsheetPaste(text, startRow, startCol);

    if (result.pasteColCount > 0 && result.pasteRowCount > 0) {
      this.lastPasteSpan.set({
        rowStart: startRow,
        rowEnd: startRow + result.pasteRowCount - 1,
        colStart: startCol,
        colEnd: Math.min(
          startCol + result.pasteColCount - 1,
          this.columns.length - 1
        )
      });
    }

    if (result.cellsUpdated === 0) {
      this.importMessage = result.warnings.join(' ') || 'Nothing was pasted.';
      this.importMessageType = 'error';
      return;
    }

    this.gridRenderKey.update(k => k + 1);
    this.showPageForRow(startRow);

    queueMicrotask(() => {
      requestAnimationFrame(() => {
        const el = this.tableWrapper?.nativeElement;
        if (!el) {
          return;
        }
        el.scrollLeft = savedScrollLeft;
        el.scrollTop = savedScrollTop;
        if (startCol > 0 && savedScrollLeft === 0) {
          this.ensureColumnVisible(startCol, el);
        }
      });
    });

    const colHeader = this.columns[startCol]?.header ?? `column ${startCol + 1}`;
    const endHeader =
      this.columns[Math.min(startCol + result.pasteColCount - 1, this.columns.length - 1)]?.header ??
      colHeader;
    const seriesNote =
      result.pasteColCount > 1
        ? ` ${result.pasteColCount} columns in series (${colHeader} → ${endHeader}).`
        : '';
    const skipNote = result.headerRowSkipped ? ' Header row was detected and skipped.' : '';
    const warn = result.warnings.length ? ` ${result.warnings.join(' ')}` : '';
    this.importMessage =
      `Pasted ${result.pasteRowCount} row(s) at row ${startRow + 1}.${seriesNote}${skipNote}${warn}`;
    this.importMessageType = result.warnings.length ? 'warning' : 'success';
  }

  async onFileSelected(event: Event): Promise<void> {

    const input = event.target as HTMLInputElement;

    const file = input.files?.[0];

    if (!file) return;



    this.importMessage = '';

    this.importMessageType = '';

    await this.beginFileImport(file, false);

    input.value = '';

  }



  async onClientFileSelected(event: Event): Promise<void> {

    const input = event.target as HTMLInputElement;

    const file = input.files?.[0];

    if (!file) return;



    this.importMessage = '';

    this.importMessageType = '';

    await this.beginFileImport(file, true);

    input.value = '';

  }



  async onFolderSelected(event: Event): Promise<void> {

    const input = event.target as HTMLInputElement;

    const files = Array.from(input.files ?? []);

    if (files.length === 0) return;



    this.importMessage = '';

    this.importMessageType = '';

    this.closeMappingPanel();



    const folderLabel = files[0]?.webkitRelativePath?.split('/')[0] ?? 'Selected folder';

    await this.beginFolderImport(files, folderLabel, false);

    input.value = '';

  }



  async onClientFolderSelected(event: Event): Promise<void> {

    const input = event.target as HTMLInputElement;

    const files = Array.from(input.files ?? []);

    if (files.length === 0) return;



    this.importMessage = '';

    this.importMessageType = '';

    this.closeMappingPanel();



    const folderLabel = files[0]?.webkitRelativePath?.split('/')[0] ?? 'Selected folder';

    await this.beginFolderImport(files, folderLabel, true);

    input.value = '';

  }

}



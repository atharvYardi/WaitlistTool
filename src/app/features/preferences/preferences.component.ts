import { afterNextRender, Component, ElementRef, signal, ViewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { ColumnDef, PREFERENCE_COLUMN_DEFS } from '../../models/column-definitions';
import { PreferenceRow } from '../../models/waitlist.models';
import { WaitlistStateService } from '../../services/waitlist-state.service';
import {
  clipboardDataToPasteText,
  clipboardTextLooksLikeGrid
} from '../../utils/excel-paste.utils';
import { isNonEmptyPreferenceRow } from '../../utils/property-bundle.utils';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { BannerComponent } from '../../common/components/banner/banner.component';
import { FitViewportHeightDirective } from '../../shared/fit-viewport-height.directive';
import { GridColumnSizer } from '../../shared/grid-column-sizer';

@Component({
  selector: 'app-preferences',
  standalone: true,
  imports: [FormsModule, FaIconComponent, BannerComponent, FitViewportHeightDirective],
  templateUrl: './preferences.component.html',
  styleUrl: './preferences.component.scss'
})
export class PreferencesComponent {
  readonly columns = PREFERENCE_COLUMN_DEFS;

  /** Bumped after paste so the grid re-renders bound inputs. */
  readonly gridRenderKey = signal(0);

  readonly pasteAnchor = signal<{ rowIndex: number; colIndex: number }>({
    rowIndex: 0,
    colIndex: 0
  });

  readonly lastPasteSpan = signal<{
    rowStart: number;
    rowEnd: number;
    colStart: number;
    colEnd: number;
  } | null>(null);

  @ViewChild('tableWrapper') tableWrapper?: ElementRef<HTMLElement>;

  importMessage = '';
  importMessageType: 'success' | 'error' | 'warning' | '' = '';

  readonly sizer: GridColumnSizer<PreferenceRow>;

  constructor(public state: WaitlistStateService) {
    this.sizer = new GridColumnSizer(
      'waitlist.columnWidths.preferences',
      this.columns,
      this.state.preferences,
      (row, key) => String(row[key as keyof PreferenceRow] ?? '').trim(),
      84
    );
    afterNextRender(() => {
      const table = this.tableWrapper?.nativeElement.querySelector('table');
      if (table) this.sizer.useFontOf(table);
    });
  }

  activePreferenceRowCount(): number {
    return this.state.preferences().filter(isNonEmptyPreferenceRow).length;
  }

  dismissMessage(): void {
    this.importMessage = '';
    this.importMessageType = '';
  }

  /** Called by the page when the active property changes: start at the top of the new grid. */
  resetGridView(): void {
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

  private syncPasteAnchorFromTarget(target: EventTarget | null): void {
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

  /** Capture on table — runs before focused inputs merge tab-separated Excel into one cell. */
  onTablePasteCapture(event: Event): void {
    const clip = event as ClipboardEvent;
    const text = clipboardDataToPasteText(clip.clipboardData);
    if (!clipboardTextLooksLikeGrid(text)) {
      return;
    }
    event.preventDefault();
    event.stopImmediatePropagation();
    this.syncPasteAnchorFromTarget(event.target);
    void this.applyClipboardText(text, 'merge');
  }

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

  onPasteAreaPaste(event: ClipboardEvent): void {
    const text = clipboardDataToPasteText(event.clipboardData);
    if (!clipboardTextLooksLikeGrid(text)) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    void this.applyClipboardText(text, 'merge');
  }

  preferenceRowTrack(index: number): string {
    return `${this.gridRenderKey()}-${index}`;
  }

  getDisplayValue(rowIndex: number, col: ColumnDef): string {
    const row = this.state.preferences()[rowIndex];
    if (!row) {
      return '';
    }
    return String((row as unknown as Record<string, string>)[col.key] ?? '');
  }

  onCellModelChange(rowIndex: number, col: ColumnDef, value: string): void {
    this.state.updatePreferenceRow(rowIndex, col.key as keyof PreferenceRow, value);
  }

  private async applyClipboardText(text: string, mode: 'merge' | 'append'): Promise<void> {
    if (!text.trim()) {
      this.importMessage = 'Clipboard is empty.';
      this.importMessageType = 'warning';
      return;
    }

    this.importMessage = '';
    this.importMessageType = '';

    const anchor = this.pasteAnchor();
    const startRow =
      mode === 'append' ? this.state.preferencePasteAppendStartRowIndex() : anchor.rowIndex;
    const startCol = mode === 'append' ? 0 : anchor.colIndex;

    const scrollEl = this.tableWrapper?.nativeElement;
    const savedScrollLeft = scrollEl?.scrollLeft ?? 0;
    const savedScrollTop = scrollEl?.scrollTop ?? 0;

    const result = this.state.applyPreferenceSpreadsheetPaste(text, startRow, startCol);

    if (result.pasteColCount > 0 && result.pasteRowCount > 0) {
      this.lastPasteSpan.set({
        rowStart: startRow,
        rowEnd: startRow + result.pasteRowCount - 1,
        colStart: startCol,
        colEnd: Math.min(startCol + result.pasteColCount - 1, this.columns.length - 1)
      });
    }

    if (result.cellsUpdated === 0) {
      this.importMessage = result.warnings.join(' ') || 'Nothing was pasted.';
      this.importMessageType = 'error';
      return;
    }

    this.gridRenderKey.update(k => k + 1);

    queueMicrotask(() => {
      requestAnimationFrame(() => {
        const el = this.tableWrapper?.nativeElement;
        if (!el) {
          return;
        }
        el.scrollLeft = savedScrollLeft;
        el.scrollTop = mode === 'append' ? Math.max(0, startRow * 40 - 80) : savedScrollTop;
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
}

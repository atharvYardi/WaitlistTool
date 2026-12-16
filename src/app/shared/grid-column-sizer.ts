import { computed, signal, Signal, WritableSignal } from '@angular/core';
import { ColumnDef } from '../models/column-definitions';

const CELL_PADDING = 22;
const HEADER_EXTRA = 18;
const SELECT_ARROW = 28;
const DATE_PICKER = 34;
const MIN_WIDTH = 72;
const MAX_AUTO_WIDTH = 340;
const MAX_MANUAL_WIDTH = 900;
/** Only the longest values are measured; character count is a close enough filter. */
const MEASURE_CANDIDATES = 4;

let canvasContext: CanvasRenderingContext2D | null = null;

function textWidth(text: string, font: string): number {
  canvasContext ??= document.createElement('canvas').getContext('2d');
  if (!canvasContext) return text.length * 8;
  canvasContext.font = font;
  return canvasContext.measureText(text).width;
}

function widestText(values: Iterable<string>, font: string): number {
  const longest: string[] = [];
  for (const value of values) {
    if (!value) continue;
    if (longest.length < MEASURE_CANDIDATES) {
      longest.push(value);
      longest.sort((a, b) => b.length - a.length);
    } else if (value.length > longest[MEASURE_CANDIDATES - 1].length) {
      longest[MEASURE_CANDIDATES - 1] = value;
      longest.sort((a, b) => b.length - a.length);
    }
  }
  return Math.max(0, ...longest.map(v => textWidth(v, font)));
}

function loadWidths(storageKey: string): Record<string, number> {
  try {
    const parsed = JSON.parse(localStorage.getItem(storageKey) ?? '{}');
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

/**
 * Excel-style column widths for the editable grids: each column fits its header and its longest value
 * (capped, so long comments end in an ellipsis), and the user can drag a header edge to resize or
 * double-click it to fit again. Manual widths are kept in localStorage.
 */
export class GridColumnSizer<Row> {
  private readonly manual: WritableSignal<Record<string, number>>;
  private readonly font = signal('14px sans-serif');
  private readonly boldFont = signal('bold 14px sans-serif');

  readonly widths: Signal<Record<string, number>>;
  readonly totalWidth: Signal<number>;

  constructor(
    private readonly storageKey: string,
    private readonly columns: ColumnDef[],
    rows: Signal<Row[]>,
    getValue: (row: Row, key: string) => string,
    fixedWidth: number
  ) {
    this.manual = signal(loadWidths(storageKey));

    const autoWidths = computed(() => {
      const list = rows();
      const font = this.font();
      const boldFont = this.boldFont();
      const result: Record<string, number> = {};
      for (const col of this.columns) {
        const header = textWidth(col.header, boldFont) + CELL_PADDING + HEADER_EXTRA + (col.required ? 10 : 0);
        let content: number;
        if (col.type === 'select') {
          content = widestText((col.options ?? []).map(o => o || '(blank)'), font) + CELL_PADDING + SELECT_ARROW;
        } else if (col.type === 'date') {
          content = textWidth('00/00/0000 00:00 AM', font) + CELL_PADDING + DATE_PICKER;
        } else {
          content = widestText(list.map(row => getValue(row, col.key)), font) + CELL_PADDING;
          content = Math.min(content, MAX_AUTO_WIDTH);
        }
        result[col.key] = Math.ceil(Math.max(MIN_WIDTH, header, content));
      }
      return result;
    });

    this.widths = computed(() => ({ ...autoWidths(), ...this.manual() }));
    this.totalWidth = computed(() =>
      Object.values(this.widths()).reduce((sum, w) => sum + w, fixedWidth)
    );
  }

  /** Measure with the grid's real font once it is rendered. */
  useFontOf(el: HTMLElement): void {
    const style = getComputedStyle(el);
    this.font.set(`${style.fontWeight} ${style.fontSize} ${style.fontFamily}`);
    this.boldFont.set(`700 ${style.fontSize} ${style.fontFamily}`);
  }

  startResize(event: MouseEvent, key: string): void {
    event.preventDefault();
    event.stopPropagation();
    const startX = event.clientX;
    const startWidth = this.widths()[key];
    const move = (e: MouseEvent) => {
      const width = Math.round(Math.min(MAX_MANUAL_WIDTH, Math.max(MIN_WIDTH, startWidth + e.clientX - startX)));
      this.manual.update(map => ({ ...map, [key]: width }));
    };
    const up = () => {
      document.removeEventListener('mousemove', move);
      document.removeEventListener('mouseup', up);
      document.body.classList.remove('col-resizing');
      this.save();
    };
    document.body.classList.add('col-resizing');
    document.addEventListener('mousemove', move);
    document.addEventListener('mouseup', up);
  }

  /** Double-click on a header edge: back to the automatic width. */
  autoFit(event: MouseEvent, key: string): void {
    event.preventDefault();
    event.stopPropagation();
    this.manual.update(map => {
      const next = { ...map };
      delete next[key];
      return next;
    });
    this.save();
  }

  private save(): void {
    try {
      localStorage.setItem(this.storageKey, JSON.stringify(this.manual()));
    } catch {
      // Storage full or disabled: widths still apply for this session.
    }
  }
}

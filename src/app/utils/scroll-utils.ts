/** Scroll grid wrapper so a body cell is in view. colIndex is 0-based data column (not row #). */
export function scrollWrapperToShowCell(
  wrapper: HTMLElement,
  rowIndex: number,
  colIndex: number
): void {
  const row = wrapper.querySelector(`tbody tr[data-row-index="${rowIndex}"]`);
  const cell = row?.children.item(colIndex + 1) as HTMLElement | undefined;
  if (!cell) {
    return;
  }
  cell.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
}
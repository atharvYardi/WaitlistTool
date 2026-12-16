import { ImportRow } from '../models/waitlist.models';

/** Read a scalar or indexed array field from an import row (grid / validation / bulk fixes). */
export function getImportFieldValue(row: ImportRow, field: string): string {
  if (field.startsWith('preferences.')) {
    return row.preferences[Number(field.split('.')[1])] ?? '';
  }
  if (field.startsWith('properties.')) {
    return row.properties[Number(field.split('.')[1])] ?? '';
  }
  if (field.startsWith('commentDateTimes.')) {
    return row.commentDateTimes[Number(field.split('.')[1])] ?? '';
  }
  if (field.startsWith('comments.')) {
    return row.comments[Number(field.split('.')[1])] ?? '';
  }
  return String((row as unknown as Record<string, unknown>)[field] ?? '');
}

export function setImportFieldValue(row: ImportRow, field: string, value: string): void {
  if (field.startsWith('preferences.')) {
    const idx = Number(field.split('.')[1]);
    row.preferences = [...row.preferences];
    row.preferences[idx] = value;
    return;
  }
  if (field.startsWith('properties.')) {
    const idx = Number(field.split('.')[1]);
    row.properties = [...row.properties];
    row.properties[idx] = value;
    return;
  }
  if (field.startsWith('commentDateTimes.')) {
    const idx = Number(field.split('.')[1]);
    row.commentDateTimes = [...row.commentDateTimes];
    row.commentDateTimes[idx] = value;
    return;
  }
  if (field.startsWith('comments.')) {
    const idx = Number(field.split('.')[1]);
    row.comments = [...row.comments];
    row.comments[idx] = value;
    return;
  }
  (row as unknown as Record<string, unknown>)[field] = value;
}
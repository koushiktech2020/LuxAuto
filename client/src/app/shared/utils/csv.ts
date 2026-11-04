import { TableColumn } from '@app/shared/ui/data-table/data-table';
import { formatShort } from '@app/shared/utils/date';

export type CsvCell = string | number;
export type CsvRows = readonly (readonly CsvCell[])[];

/** Quotes a cell only when it has to be (comma, quote or line break). */
function csvCell(cell: CsvCell): string {
  const text = String(cell);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function toCsv(rows: CsvRows): string {
  return rows.map((row) => row.map(csvCell).join(',')).join('\r\n');
}

/** "inventory" -> "inventory-2026-10-26.csv" */
export function csvFileName(base: string): string {
  return `${base}-${new Date().toISOString().slice(0, 10)}.csv`;
}

/** Turns table rows into CSV rows using the table's own columns (plus each `subKey`). */
export function tableToCsvRows<T extends object>(
  rows: readonly T[],
  columns: readonly TableColumn<T>[],
): CsvRows {
  const keys = columns.flatMap((col) => (col.subKey ? [col.key, col.subKey] : [col.key]));
  const headers = columns.flatMap((col) =>
    col.subKey ? [col.label, titleCase(col.subKey)] : [col.label],
  );
  const dateKeys = new Set<string>(
    columns.filter((col) => col.type === 'date' || col.type === 'relative').map((col) => col.key),
  );
  const cell = (row: T, key: string): CsvCell => {
    const value = (row as Record<string, unknown>)[key];
    if (dateKeys.has(key) && typeof value === 'string' && value) {
      return formatShort(new Date(value)); // "26 Oct 2026", like the table
    }
    return typeof value === 'number' ? value : String(value ?? '');
  };
  return [headers, ...rows.map((row) => keys.map((key) => cell(row, key)))];
}

/** "lastActive" -> "Last active" */
function titleCase(key: string): string {
  const spaced = key.replace(/([A-Z])/g, ' $1').toLowerCase();
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

/** Saves the rows as a .csv file through a temporary download link. */
export function downloadCsv(filename: string, rows: CsvRows): void {
  // The BOM makes Excel read accented names (Huracán) as UTF-8.
  saveBlob(filename, new Blob(['﻿', toCsv(rows)], { type: 'text/csv;charset=utf-8' }));
}

/** Saves a file the browser already holds through a temporary download link. */
export function saveBlob(filename: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

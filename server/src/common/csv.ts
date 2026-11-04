/** Cell text for one value: dates as ISO, objects as JSON, nothing as an empty cell. */
function cellText(value: unknown): string {
  if (value === null || value === undefined) {
    return '';
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (typeof value === 'object') {
    return JSON.stringify(value);
  }
  return String(value);
}

/**
 * Escapes one CSV cell. Text that a spreadsheet would run as a formula ("=...", "+...") gets
 * a leading apostrophe so exported data cannot execute anything when opened in Excel.
 */
export function csvCell(value: unknown): string {
  let text = cellText(value);
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text)) {
    text = `'${text}`;
  }
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export const csvLine = (values: readonly unknown[]): string => values.map(csvCell).join(',');

/** A whole CSV document (CRLF line endings, as RFC 4180 asks) for `rows` with the given columns. */
export function toCsv(
  rows: readonly object[],
  columns: readonly { key: string; label: string }[],
): string {
  const lines = [
    csvLine(columns.map((column) => column.label)),
    ...rows.map((row) =>
      csvLine(columns.map((column) => (row as Record<string, unknown>)[column.key])),
    ),
  ];
  return `${lines.join('\r\n')}\r\n`;
}

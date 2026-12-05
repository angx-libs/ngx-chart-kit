import type {
  ChartKitData,
  ChartKitHidden,
  ChartKitTableCell,
  ChartKitTableModel,
  ChartKitTableRow,
  ChartKitValueFormat,
} from './chart-kit.types';

/** Nothing hidden: the state every chart starts in. */
export const CHART_KIT_NOTHING_HIDDEN: ChartKitHidden = {
  series: new Set<number>(),
  categories: new Set<number>(),
};

/** Label synthesised for a data point that has no label of its own. */
function fallbackLabel(index: number): string {
  return `Item ${index + 1}`;
}

/**
 * Coerces whatever a template binding holds into a value a chart can draw.
 *
 * `undefined` is what a binding holds while its data loads, and `NaN` is what
 * arithmetic on it produces. Both become `null`, which chart.js renders as a
 * gap and the table renders as words.
 */
export function toChartValue(value: number | null | undefined): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/**
 * The number of rows the chart and its table both have.
 *
 * `labels` normally governs, but a series longer than `labels` would otherwise
 * have values that are drawn and never described — chart.js would plot them
 * against an unlabelled category. Taking the longest of the two keeps the
 * canvas and the table showing the same number of points, always.
 */
export function chartKitRowCount(data: ChartKitData): number {
  return data.series.reduce(
    (longest, series) => Math.max(longest, series.data.length),
    data.labels.length,
  );
}

/**
 * The category labels, padded to {@link chartKitRowCount} so every drawn point
 * has a name. This same array is handed to chart.js, so the axis ticks and the
 * table's row headers cannot drift apart.
 */
export function chartKitLabels(data: ChartKitData): string[] {
  const count = chartKitRowCount(data);
  const labels: string[] = [];
  for (let index = 0; index < count; index += 1) {
    const label = data.labels[index];
    labels.push(label !== undefined && label !== '' ? label : fallbackLabel(index));
  }
  return labels;
}

/**
 * Sum of a series' values, ignoring gaps. Used for shares, which is why it
 * sums absolute values: a share of a total that mixes signs is meaningless,
 * and a negative share would render as a negative percentage.
 */
export function chartKitSeriesTotal(data: ChartKitData, seriesIndex: number): number {
  const series = data.series[seriesIndex];
  if (!series) {
    return 0;
  }
  return series.data.reduce<number>((total, raw) => {
    const value = toChartValue(raw);
    return value === null ? total : total + Math.abs(value);
  }, 0);
}

/** A formatter that renders numbers in the reader's locale. */
export function createDefaultValueFormat(
  locale?: string,
  emptyText = 'No data',
): ChartKitValueFormat {
  return (value) => (value === null ? emptyText : value.toLocaleString(locale));
}

/** Renders a share as a whole-number percentage, in the reader's locale. */
export function formatShare(share: number, locale?: string): string {
  return share.toLocaleString(locale, {
    style: 'percent',
    maximumFractionDigits: share < 0.01 && share > 0 ? 1 : 0,
  });
}

/** Everything {@link buildChartKitTable} needs. */
export interface ChartKitTableInput {
  readonly data: ChartKitData;
  readonly caption: string;
  readonly categoryHeader: string;
  readonly format: ChartKitValueFormat;
  /**
   * Append each value's share of its series' total, as `1,200 (24%)`.
   *
   * Appended to the existing cell rather than given a column of its own: a
   * share column would double the width of a table that is usually read
   * aloud, and "1,200, 24%" is a worse thing to hear than "1,200 (24%)".
   */
  readonly showShare?: boolean;
  /** Locale for the share percentage. */
  readonly locale?: string;
  /**
   * Series and categories the reader has hidden from the legend. Their
   * columns and rows are left out, so the table shows what the chart shows.
   */
  readonly hidden?: ChartKitHidden;
}

/**
 * Builds the table equivalent of a chart from the chart's own data.
 *
 * This is the function the library exists for. A `<canvas>` exposes nothing to
 * assistive technology — it is a bitmap — so every chart here also renders a
 * real `<table>` with a caption, a header row and a header column, built here
 * from the same {@link ChartKitData} the canvas draws. Because it is derived
 * rather than authored, it cannot fall out of date when the data changes.
 */
export function buildChartKitTable(input: ChartKitTableInput): ChartKitTableModel {
  const { data, caption, categoryHeader, format, showShare, locale } = input;
  const hidden = input.hidden ?? CHART_KIT_NOTHING_HIDDEN;
  const labels = chartKitLabels(data);
  const totals = showShare ? data.series.map((_, index) => chartKitSeriesTotal(data, index)) : [];

  // Indices are carried through rather than recomputed from position: once a
  // hidden series drops a column, a cell's position stops being its series'
  // index, and a click handler that assumed otherwise would report the wrong
  // series entirely.
  const visibleSeries = data.series
    .map((series, seriesIndex) => ({ series, seriesIndex }))
    .filter(({ seriesIndex }) => !hidden.series.has(seriesIndex));

  const rows: ChartKitTableRow[] = labels
    .map((label, pointIndex) => ({ label, pointIndex }))
    .filter(({ pointIndex }) => !hidden.categories.has(pointIndex))
    .map(({ label, pointIndex }) => ({
      label,
      index: pointIndex,
      cells: visibleSeries.map(({ series, seriesIndex }): ChartKitTableCell => {
        const value = toChartValue(series.data[pointIndex]);
        const text = format(value, {
          seriesIndex,
          pointIndex,
          seriesLabel: series.label,
          seriesKey: series.key,
          label,
        });

        const total = totals[seriesIndex] ?? 0;
        if (!showShare || value === null || total === 0) {
          return { value, text, seriesIndex };
        }

        const share = Math.abs(value) / total;
        return { value, text: `${text} (${formatShare(share, locale)})`, share, seriesIndex };
      }),
    }));

  return {
    caption,
    categoryHeader,
    seriesHeaders: visibleSeries.map(({ series }) => series.label),
    seriesIndices: visibleSeries.map(({ seriesIndex }) => seriesIndex),
    rows,
  };
}

/**
 * Renders a table model as CSV — the same numbers, in the form a spreadsheet
 * will take. Values are written raw rather than formatted, because a CSV is
 * read by software and `$1,234` is not a number.
 */
export function chartKitTableToCsv(table: ChartKitTableModel): string {
  const escape = (field: string) =>
    /[",\r\n]/.test(field) ? `"${field.replaceAll('"', '""')}"` : field;

  const lines = [
    [table.categoryHeader, ...table.seriesHeaders].map(escape).join(','),
    ...table.rows.map((row) =>
      [row.label, ...row.cells.map((cell) => (cell.value === null ? '' : String(cell.value)))]
        .map(escape)
        .join(','),
    ),
  ];

  return lines.join('\r\n');
}

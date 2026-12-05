import type {
  ChartKitData,
  ChartKitTableModel,
  ChartKitTableRow,
  ChartKitValueFormat,
} from './chart-kit.types';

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
  return data.series.reduce((longest, series) => Math.max(longest, series.data.length), data.labels.length);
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

/** A formatter that renders numbers in the reader's locale. */
export function createDefaultValueFormat(
  locale?: string,
  emptyText = 'No data',
): ChartKitValueFormat {
  return (value) => (value === null ? emptyText : value.toLocaleString(locale));
}

/** Everything {@link buildChartKitTable} needs. */
export interface ChartKitTableInput {
  readonly data: ChartKitData;
  readonly caption: string;
  readonly categoryHeader: string;
  readonly format: ChartKitValueFormat;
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
  const { data, caption, categoryHeader, format } = input;
  const labels = chartKitLabels(data);

  const rows: ChartKitTableRow[] = labels.map((label, pointIndex) => ({
    label,
    cells: data.series.map((series, seriesIndex) => {
      const value = toChartValue(series.data[pointIndex]);
      return {
        value,
        text: format(value, {
          seriesIndex,
          pointIndex,
          seriesLabel: series.label,
          label,
        }),
      };
    }),
  }));

  return {
    caption,
    categoryHeader,
    seriesHeaders: data.series.map((series) => series.label),
    rows,
  };
}

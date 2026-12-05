/**
 * Public data and configuration types for `@angx/ngx-chart-kit`.
 *
 * These are deliberately small. The library's contract is "labels down the
 * side, named series across the top" — the same shape a data table has, which
 * is what makes the accessible table equivalent a mechanical transformation of
 * the chart's own data rather than something a consumer has to maintain twice.
 */

/**
 * Chart forms the library exposes.
 *
 * `hbar` is a bar chart with the category axis on the left, and `area` is a
 * line chart with the region under the line filled. Both are separate entries
 * here rather than flags because that is how a consumer thinks about them, and
 * because it keeps the chart.js `indexAxis` / `fill` plumbing inside the
 * library.
 */
export type ChartKitType = 'bar' | 'hbar' | 'line' | 'area' | 'pie' | 'doughnut' | 'radar';

/** One named run of values, aligned with {@link ChartKitData.labels}. */
export interface ChartKitSeries {
  /**
   * Name of the series. Used in the legend, in tooltips and as the column
   * header of the accessible table, so it must be meaningful to a reader.
   */
  readonly label: string;

  /**
   * The values, one per entry in {@link ChartKitData.labels}. `null` and
   * `undefined` mean "no value here": the chart leaves a gap and the table
   * says so in words.
   */
  readonly data: readonly (number | null | undefined)[];

  /**
   * Overrides this series' colour, bypassing the palette. Any CSS colour the
   * browser can parse. Prefer the `--chart-kit-*` custom properties — a colour
   * set here cannot follow a theme change.
   */
  readonly color?: string;
}

/** The data a chart draws, and the data its table equivalent is built from. */
export interface ChartKitData {
  /** Category names: the x axis of a bar or line chart, the slices of a pie. */
  readonly labels: readonly string[];

  /** One or more series. A pie or doughnut draws a ring per series. */
  readonly series: readonly ChartKitSeries[];
}

/** What a value formatter is told about the value it is formatting. */
export interface ChartKitValueContext {
  /** Index into {@link ChartKitData.series}. */
  readonly seriesIndex: number;
  /** Index into {@link ChartKitData.labels}. */
  readonly pointIndex: number;
  /** The series' name. */
  readonly seriesLabel: string;
  /** The category's name. */
  readonly label: string;
}

/**
 * Turns a value into display text, for table cells and tooltips alike, so the
 * two can never disagree. Return text for a `null` value too — a screen reader
 * reads an empty cell as "blank", which does not distinguish "no data" from a
 * rendering bug.
 */
export type ChartKitValueFormat = (
  value: number | null,
  context: ChartKitValueContext,
) => string;

/** Where the table equivalent of the chart is rendered. */
export type ChartKitTableMode = 'hidden' | 'visible';

/** A single cell of the accessible table. */
export interface ChartKitTableCell {
  /** The raw value, or `null` where the series has no value. */
  readonly value: number | null;
  /** The formatted text actually rendered in the cell. */
  readonly text: string;
}

/** A single row of the accessible table: one category, one cell per series. */
export interface ChartKitTableRow {
  /** The category name, rendered as the row header. */
  readonly label: string;
  /** One cell per series, in series order. */
  readonly cells: readonly ChartKitTableCell[];
}

/**
 * The accessible table, derived from the same {@link ChartKitData} the chart
 * draws. Exported because it is the part of the library most worth testing in
 * a consumer's own suite.
 */
export interface ChartKitTableModel {
  /** The table's `<caption>`: the chart's accessible name. */
  readonly caption: string;
  /** Header of the first column, naming what the row headers are. */
  readonly categoryHeader: string;
  /** Column headers, one per series, in series order. */
  readonly seriesHeaders: readonly string[];
  /** One row per category. */
  readonly rows: readonly ChartKitTableRow[];
}

/** Colours and fonts a chart draws with, resolved from CSS. */
export interface ChartKitTheme {
  /** Categorical colours, in the order series or slices consume them. */
  readonly palette: readonly string[];
  /** Primary text: legend labels, tooltip titles. */
  readonly text: string;
  /** Secondary text: axis ticks. */
  readonly muted: string;
  /** Grid and axis border lines. */
  readonly grid: string;
  /** The surface the chart sits on, used for the gaps between pie slices. */
  readonly surface: string;
  /** Tooltip background. */
  readonly tooltipBackground: string;
  /** Tooltip text. */
  readonly tooltipText: string;
  /** Font stack for every label the chart draws. */
  readonly font: string;
}

/** A point a reader clicked or activated, reported by `pointSelect`. */
export interface ChartKitPoint extends ChartKitValueContext {
  /** The value at that point, or `null` where the series has no value. */
  readonly value: number | null;
}

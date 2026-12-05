/**
 * Public data and configuration types for `@angx/ngx-chart-kit`.
 *
 * The contract is "labels down the side, named series across the top" — the
 * same shape a data table has, which is what makes the accessible table
 * equivalent a mechanical transformation of the chart's own data rather than
 * something a consumer has to maintain twice. Everything else is an option on
 * a series, so adding a second axis or a stack group never changes that shape.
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

/**
 * Forms a single series can be drawn as, overriding the chart's own type.
 *
 * This is what makes a mixed chart possible — a line drawn over bars is one
 * chart with one category axis, one legend and one table, not two charts
 * stacked on top of each other.
 */
export type ChartKitSeriesType = 'bar' | 'line' | 'area';

/**
 * Which value axis a series is measured against.
 *
 * `'right'` adds a second value axis, for the common case of a money series
 * and a count series sharing one category axis. On a horizontal bar chart the
 * two run along the bottom and the top instead.
 */
export type ChartKitAxis = 'left' | 'right';

/** Per-series drawing options for lines and areas. */
export interface ChartKitSeriesStyle {
  /**
   * Curve tension, `0` for straight segments between points. Default `0.32`.
   * Set `0` for data where a curve would imply values that were never
   * measured.
   */
  readonly tension?: number;

  /**
   * Opacity of an area fill, in `[0, 1]`. Default `0.12` — a wash under the
   * line, not a block of colour. Raise it for a single series on a busy page;
   * lower it again as soon as two areas overlap.
   */
  readonly fillOpacity?: number;

  /** Radius of each point marker. Default `2.5`; `0` hides them. */
  readonly pointRadius?: number;

  /** Line thickness. Default `2`. */
  readonly lineWidth?: number;

  /**
   * Corner radius on a bar, in pixels. Default `2` — enough to take the
   * hardness off the corner without the bar reading as a lozenge. `0` gives
   * square corners, which is what most data-dense dashboards use.
   */
  readonly barRadius?: number;

  /**
   * Share of its category slot a bar group fills, in `(0, 1]`. Default
   * `0.62`, which leaves a clear gap between months. chart.js's own default
   * is near `0.72` and reads heavy at twelve categories.
   */
  readonly barWidth?: number;

  /**
   * Ceiling on a bar's thickness in pixels, so a chart with three categories
   * in a wide card does not draw three slabs. Default `48`.
   */
  readonly barThickness?: number;

  /**
   * Which ends of a bar take {@link ChartKitSeriesStyle.barRadius}.
   *
   * `'end'`, the default, rounds only the end a bar grows toward — the top of
   * a column, the right of a horizontal bar — and leaves the baseline square,
   * because a bar rounded where it meets its axis reads as floating above it.
   *
   * `'both'` rounds the baseline too, which is what a single summary bar
   * wants: with no axis drawn there is no baseline to sit on, and the bar
   * should read as a pill.
   */
  readonly barEnds?: 'end' | 'both';
}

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
   * Stable identity for this series, independent of its label.
   *
   * Two things use it. It is reported on {@link ChartKitPoint}, so a click
   * handler can switch on something that does not change when the label is
   * translated. And it is looked up as the custom property
   * `--chart-kit-series-<key>`, which is how one service keeps one identity
   * colour across several charts *and* still follows a theme change —
   * something {@link ChartKitSeries.color} cannot do.
   */
  readonly key?: string;

  /**
   * Draws this series as something other than the chart's own type, for a
   * mixed chart. Only meaningful on `bar`, `hbar`, `line` and `area` charts.
   */
  readonly type?: ChartKitSeriesType;

  /** Which value axis this series is measured against. Default `'left'`. */
  readonly axis?: ChartKitAxis;

  /**
   * Names the stack this series belongs to. Series sharing a name stack
   * together; a series with no name, or with one of its own, stands apart.
   * Any series naming a stack turns stacking on for the chart.
   */
  readonly stack?: string;

  /** Line and area drawing options, overriding the chart's defaults. */
  readonly style?: ChartKitSeriesStyle;

  /**
   * The name of a CSS custom property to read this series' colour from, such
   * as `'--brand-checkout'`. Read from the host at draw time, so it follows a
   * theme change. Takes precedence over {@link ChartKitSeries.key}.
   */
  readonly colorVar?: string;

  /**
   * A fixed colour for this series, bypassing the palette entirely. Any CSS
   * colour the browser can parse.
   *
   * This is the one colour route that **cannot** follow a theme change,
   * because nothing re-reads it. Prefer `colorVar` or `key` unless the colour
   * genuinely comes from data rather than from design.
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
  /** The series' {@link ChartKitSeries.key}, if it has one. */
  readonly seriesKey?: string;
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

/**
 * Formats a number for an axis tick.
 *
 * Separate from {@link ChartKitValueFormat} on purpose: an axis has room for
 * `$1.2M` and none at all for `$1,234,567`, so the two nearly always want
 * different notation. `axis` says which value axis is being labelled, so a
 * chart with money on the left and a count on the right can format each.
 */
export type ChartKitAxisFormat = (value: number, axis: ChartKitAxis) => string;

/**
 * Formats a category label for an axis tick — shortening a date, say. The
 * accessible table keeps the unformatted label, since it has room for it.
 */
export type ChartKitCategoryFormat = (label: string, index: number) => string;

/** Where the table equivalent of the chart is rendered. */
export type ChartKitTableMode = 'hidden' | 'visible';

/** Where the legend sits relative to the plot. */
/**
 * Which axes a cartesian chart draws.
 *
 * `'none'` leaves the plot area and nothing else, which is what a dashboard
 * wants for a single summary bar or an inline trend: the figures are already
 * in the text beside it, and a second copy as tick labels is noise. The
 * accessible table is unaffected either way — hiding an axis hides ink, never
 * data.
 */
export type ChartKitAxes = 'both' | 'category' | 'value' | 'none';

export type ChartKitLegendPosition = 'top' | 'bottom' | 'left' | 'right';

/** A single cell of the accessible table. */
export interface ChartKitTableCell {
  /** The raw value, or `null` where the series has no value. */
  readonly value: number | null;
  /** The formatted text actually rendered in the cell. */
  readonly text: string;
  /**
   * Index into {@link ChartKitData.series}. Carried because the table can be
   * narrower than the data — hiding a series from the legend drops its
   * column — so a cell's position is not its series' position.
   */
  readonly seriesIndex: number;
  /** This value's share of its series' total, in `[0, 1]`, when shares are on. */
  readonly share?: number;
}

/** A single row of the accessible table: one category, one cell per series. */
export interface ChartKitTableRow {
  /** The category name, rendered as the row header. */
  readonly label: string;
  /** Index into the chart's labels, for the same reason cells carry theirs. */
  readonly index: number;
  /** One cell per visible series, in series order. */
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
  /** Column headers, one per visible series, in series order. */
  readonly seriesHeaders: readonly string[];
  /** The index in {@link ChartKitData.series} each column came from. */
  readonly seriesIndices: readonly number[];
  /** One row per visible category. */
  readonly rows: readonly ChartKitTableRow[];
}

/**
 * Series and categories a reader has hidden from the legend.
 *
 * The table is the chart's text equivalent, so hiding a series on the canvas
 * hides its column, and hiding a pie slice hides its row. A text equivalent
 * that showed more than the picture would not be equivalent.
 */
export interface ChartKitHidden {
  /** Indices into {@link ChartKitData.series} whose columns are hidden. */
  readonly series: ReadonlySet<number>;
  /** Indices into the labels whose rows are hidden. */
  readonly categories: ReadonlySet<number>;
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
  /**
   * Tick and legend text size in pixels, from `--chart-kit-font-size`.
   * Defaults to `11` — chart chrome should sit below the page's body text,
   * not compete with it.
   */
  readonly fontSize: number;
  /**
   * Resolves any custom property against the same style the rest of this
   * theme was read from. This is what lets a series name its own colour
   * property and still have it re-read on every draw.
   */
  readonly property: (name: string) => string | undefined;
}

/** A point a reader clicked or activated, reported by `pointSelect`. */
export interface ChartKitPoint extends ChartKitValueContext {
  /** The value at that point, or `null` where the series has no value. */
  readonly value: number | null;
}

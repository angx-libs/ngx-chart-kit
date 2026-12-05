import type { ChartConfiguration, TooltipItem } from 'chart.js';
import { seriesColor } from './chart-kit-theme';
import {
  chartKitLabels,
  chartKitSeriesTotal,
  formatShare,
  toChartValue,
} from './chart-kit-table';
import { withAlpha } from './chart-kit-color';
import type {
  ChartKitAxes,
  ChartKitAxis,
  ChartKitHidden,
  ChartKitAxisFormat,
  ChartKitCategoryFormat,
  ChartKitData,
  ChartKitLegendPosition,
  ChartKitPoint,
  ChartKitSeries,
  ChartKitSeriesStyle,
  ChartKitTheme,
  ChartKitType,
  ChartKitValueFormat,
} from './chart-kit.types';

/** The chart.js controller each exposed form is drawn by. */
const CHART_JS_TYPE: Record<ChartKitType, 'bar' | 'line' | 'pie' | 'doughnut' | 'radar'> = {
  bar: 'bar',
  hbar: 'bar',
  line: 'line',
  area: 'line',
  pie: 'pie',
  doughnut: 'doughnut',
  radar: 'radar',
};

/** Scale ids. Named rather than `x`/`y` so `hbar` can swap them silently. */
const CATEGORY_SCALE = 'category';
const LEFT_SCALE = 'left';
const RIGHT_SCALE = 'right';

/** Defaults for line and area drawing, overridable per chart and per series. */
const DEFAULT_STYLE: Required<ChartKitSeriesStyle> = {
  tension: 0.32,
  // Restrained on purpose. A chart is chrome around a number, and defaults
  // that shout have to be undone by every consumer who cares how the page
  // looks. A wash under the line, a slim bar, a corner that is softened
  // rather than rounded off.
  fillOpacity: 0.12,
  pointRadius: 3,
  lineWidth: 2,
  barRadius: 2,
  barWidth: 0.62,
  barThickness: 48,
  barEnds: 'end',
};

/** Forms that draw arcs around a centre and so have no cartesian scales. */
export function isRadial(type: ChartKitType): boolean {
  return type === 'pie' || type === 'doughnut';
}

/** Forms drawn against an index axis and one or two value axes. */
export function isCartesian(type: ChartKitType): boolean {
  return type === 'bar' || type === 'hbar' || type === 'line' || type === 'area';
}

/** True when the category axis runs down the side rather than along the bottom. */
function isHorizontal(type: ChartKitType): boolean {
  return type === 'hbar';
}

/**
 * The form a given series is actually drawn as: its own `type` if it has one
 * and the chart is cartesian, otherwise the chart's.
 */
export function effectiveSeriesType(chartType: ChartKitType, series: ChartKitSeries): ChartKitType {
  if (!isCartesian(chartType) || !series.type) {
    return chartType;
  }
  // A per-series `bar` on a horizontal chart is still horizontal: the chart's
  // index axis governs orientation, not the series.
  if (series.type === 'bar') {
    return isHorizontal(chartType) ? 'hbar' : 'bar';
  }
  return series.type;
}

/**
 * Every form a chart will draw with, so the loader knows which chart.js
 * controllers to register. A mixed chart needs both.
 */
export function chartKitFormsUsed(type: ChartKitType, data: ChartKitData): ChartKitType[] {
  const forms = new Set<ChartKitType>([type]);
  for (const series of data.series) {
    forms.add(effectiveSeriesType(type, series));
  }
  return [...forms];
}

/** Merges per-chart and per-series style over the library defaults. */
function resolveStyle(
  chartStyle: ChartKitSeriesStyle | undefined,
  seriesStyle: ChartKitSeriesStyle | undefined,
): Required<ChartKitSeriesStyle> {
  return {
    tension: seriesStyle?.tension ?? chartStyle?.tension ?? DEFAULT_STYLE.tension,
    fillOpacity: seriesStyle?.fillOpacity ?? chartStyle?.fillOpacity ?? DEFAULT_STYLE.fillOpacity,
    pointRadius: seriesStyle?.pointRadius ?? chartStyle?.pointRadius ?? DEFAULT_STYLE.pointRadius,
    lineWidth: seriesStyle?.lineWidth ?? chartStyle?.lineWidth ?? DEFAULT_STYLE.lineWidth,
    barRadius: seriesStyle?.barRadius ?? chartStyle?.barRadius ?? DEFAULT_STYLE.barRadius,
    barWidth: seriesStyle?.barWidth ?? chartStyle?.barWidth ?? DEFAULT_STYLE.barWidth,
    barThickness:
      seriesStyle?.barThickness ?? chartStyle?.barThickness ?? DEFAULT_STYLE.barThickness,
    barEnds: seriesStyle?.barEnds ?? chartStyle?.barEnds ?? DEFAULT_STYLE.barEnds,
  };
}

/**
 * A dataset as this library builds it.
 *
 * chart.js types a dataset per chart type, and the properties below span
 * several of those types, so there is no single chart.js dataset type to
 * declare this as. It is modelled here and cast once, in
 * {@link toChartConfiguration}, which keeps every other function in this file
 * fully typed against a shape we own.
 */
export interface ChartKitDataset {
  label: string;
  data: (number | null)[];
  backgroundColor: string | string[];
  borderColor: string | string[];
  borderWidth: number;
  type?: string;
  order?: number;
  stack?: string;
  xAxisID?: string;
  yAxisID?: string;
  borderRadius?: number | ChartKitCorners | ((context: { dataIndex: number }) => ChartKitCorners);
  borderSkipped?: boolean;
  maxBarThickness?: number;
  categoryPercentage?: number;
  barPercentage?: number;
  fill?: boolean;
  tension?: number;
  pointRadius?: number;
  pointHoverRadius?: number;
  pointBackgroundColor?: string;
  pointBorderColor?: string;
  pointBorderWidth?: number;
  spanGaps?: boolean;
  hoverOffset?: number;
  hidden?: boolean;
}

/** Everything needed to draw a chart. */
export interface ChartKitRenderInput {
  readonly type: ChartKitType;
  readonly data: ChartKitData;
  readonly theme: ChartKitTheme;
  readonly format: ChartKitValueFormat;
  /** The chart's accessible name, reused as the tooltip's aria context. */
  readonly caption: string;
  readonly stacked: boolean;
  readonly legend: boolean;
  readonly legendPosition: ChartKitLegendPosition;
  readonly tooltips: boolean;
  readonly animate: boolean;
  readonly beginAtZero: boolean;
  readonly axes?: ChartKitAxes;
  readonly axisMin?: number;
  readonly axisMax?: number;
  readonly axisStep?: number;
  readonly locale?: string;
  readonly axisFormat?: ChartKitAxisFormat;
  readonly categoryFormat?: ChartKitCategoryFormat;
  readonly seriesStyle?: ChartKitSeriesStyle;
  /** Hole size of a doughnut, as a percentage string or a pixel number. */
  readonly cutout?: string | number;
  /** Append each value's share of its series' total to tooltips. */
  readonly showShare?: boolean;
  /** Called when a reader clicks a point; omitted when nobody is listening. */
  readonly onPointSelect?: (point: ChartKitPoint) => void;
  /**
   * Called when a reader hides or shows something from the legend, with the
   * kind and the index. The component uses it to keep the accessible table
   * showing exactly what the canvas shows.
   */
  readonly onLegendToggle?: (kind: 'series' | 'category', index: number) => void;
  /** What is currently hidden, so a rebuilt chart comes back in that state. */
  readonly hidden?: ChartKitHidden;
}

/** True when any series is measured against the second value axis. */
export function usesRightAxis(data: ChartKitData): boolean {
  return data.series.some((series) => series.axis === 'right');
}

/** True when the chart stacks, whether by the flag or by a named stack group. */
export function isStacking(input: ChartKitRenderInput): boolean {
  return input.stacked || input.data.series.some((series) => series.stack !== undefined);
}

/** Per-corner radii, as chart.js accepts them on a bar. */
export interface ChartKitCorners {
  topLeft: number;
  topRight: number;
  bottomLeft: number;
  bottomRight: number;
}

/**
 * Which segments sit at each end of their stack, per category.
 *
 * chart.js rounds a stacked bar's corners per segment, and with its default
 * `borderSkipped` only the last dataset in the stack gets a rounded outer
 * edge. When that last dataset happens to be a sliver — a service with two
 * cases out of a thousand — the whole bar reads as square. Worse, a segment
 * in the middle of the stack would round against its neighbour and show a
 * seam. So the ends are worked out per category here, and the radius is
 * applied as a scriptable option: leading corners on the first segment that
 * contributes anything, trailing corners on the last, nothing in between.
 */
function stackEdges(
  input: ChartKitRenderInput,
  rows: number,
): { leading: boolean[][]; trailing: boolean[][] } {
  const series = input.data.series;
  const leading = series.map(() => new Array<boolean>(rows).fill(false));
  const trailing = series.map(() => new Array<boolean>(rows).fill(false));

  // Only bars stack, and only within their own stack name and value axis.
  const groups = new Map<string, number[]>();
  series.forEach((entry, index) => {
    const drawn = effectiveSeriesType(input.type, entry);
    if (drawn !== 'bar' && drawn !== 'hbar') {
      return;
    }
    if (input.hidden?.series.has(index)) {
      return;
    }
    const key = `${entry.stack ?? ''}|${entry.axis ?? 'left'}`;
    const list = groups.get(key);
    if (list) {
      list.push(index);
    } else {
      groups.set(key, [index]);
    }
  });

  for (const list of groups.values()) {
    for (let row = 0; row < rows; row += 1) {
      // A zero contributes no pixels, so rounding its corners would put the
      // radius on a segment nobody can see.
      const drawn = list.filter((index) => {
        const value = toChartValue(series[index].data[row]);
        return value !== null && value !== 0;
      });
      if (drawn.length === 0) {
        continue;
      }
      leading[drawn[0]][row] = true;
      trailing[drawn[drawn.length - 1]][row] = true;
    }
  }

  return { leading, trailing };
}

/** The corners to round, given which end of its stack a segment is at. */
function stackCorners(
  leading: boolean,
  trailing: boolean,
  horizontal: boolean,
  radius: number,
  barEnds: 'end' | 'both',
): ChartKitCorners {
  // A horizontal stack grows left to right, a vertical one bottom to top.
  // The leading end is the baseline, which stays square unless asked
  // otherwise: a column rounded where it meets its axis reads as floating.
  const start = leading && barEnds === 'both' ? radius : 0;
  const end = trailing ? radius : 0;
  return horizontal
    ? { topLeft: start, bottomLeft: start, topRight: end, bottomRight: end }
    : { bottomLeft: start, bottomRight: start, topLeft: end, topRight: end };
}

/** The scale id a series' values are measured against. */
function valueScaleFor(series: ChartKitSeries): string {
  return series.axis === 'right' ? RIGHT_SCALE : LEFT_SCALE;
}

/**
 * Builds the datasets for a chart.
 *
 * A pie or doughnut colours *per slice*, because its categories are what a
 * reader compares; every other form colours *per series*. That is the only
 * place the palette is consumed differently, and it is why colour assignment
 * lives here rather than in the component.
 */
export function buildChartKitDatasets(input: ChartKitRenderInput): ChartKitDataset[] {
  const { type, data, theme } = input;
  const rows = chartKitLabels(data).length;
  const radial = isRadial(type);
  const horizontal = isHorizontal(type);
  const cartesian = isCartesian(type);
  // Draw order only has to be stated when there is more than one form on the
  // chart — and then it has to be stated on *every* dataset, not just the
  // ones overriding the chart's type. Left to chart.js's default of 0 they
  // all tie, and the tie is broken by position, so declaring the line first
  // would put the bars on top of it.
  const mixed = chartKitFormsUsed(type, data).length > 1;
  const stacking = isStacking(input);
  const edges = stacking ? stackEdges(input, rows) : undefined;

  return data.series.map((series, seriesIndex) => {
    const values: (number | null)[] = [];
    for (let index = 0; index < rows; index += 1) {
      values.push(toChartValue(series.data[index]));
    }

    const color = seriesColor(theme, series, seriesIndex);
    const sliceColors = radial
      ? Array.from({ length: rows }, (_, index) =>
          series.color ?? seriesColor(theme, { ...series, color: undefined }, index),
        )
      : undefined;

    const drawnAs = effectiveSeriesType(type, series);
    const style = resolveStyle(input.seriesStyle, series.style);

    const base: ChartKitDataset = {
      label: series.label,
      data: values,
      backgroundColor: sliceColors ?? color,
      borderColor: sliceColors ?? color,
      borderWidth: 0,
      // Carried on the dataset so a rebuild — switching chart type, adding a
      // second axis — comes back with the same things hidden.
      hidden: input.hidden?.series.has(seriesIndex) ?? false,
    };

    if (cartesian) {
      // Named scales rather than chart.js's default `x`/`y`, so a horizontal
      // chart can put the value axis along the bottom without any of this
      // code knowing which letter that is.
      base.xAxisID = horizontal ? valueScaleFor(series) : CATEGORY_SCALE;
      base.yAxisID = horizontal ? CATEGORY_SCALE : valueScaleFor(series);
      if (series.stack !== undefined) {
        base.stack = series.stack;
      }
      // Only set when it differs, so an unmixed chart's configuration stays
      // exactly what it was before mixed charts existed.
      if (drawnAs !== type) {
        base.type = CHART_JS_TYPE[drawnAs];
      }
      if (mixed) {
        // chart.js draws higher `order` first, so the lower value ends up on
        // top. A line over bars is what a reader expects of a mixed chart.
        base.order = drawnAs === 'bar' || drawnAs === 'hbar' ? 1 : 0;
      }
    }

    switch (drawnAs) {
      case 'bar':
      case 'hbar':
        return {
          ...base,
          ...(edges
            ? {
                // `false` rather than the default `'start'`, which zeroes the
                // radii on the edge a bar grows from and so would square off
                // the very end this is rounding.
                borderSkipped: false,
                borderRadius: (context: { dataIndex: number }) =>
                  stackCorners(
                    edges.leading[seriesIndex][context.dataIndex] ?? false,
                    edges.trailing[seriesIndex][context.dataIndex] ?? false,
                    horizontal,
                    style.barRadius,
                    style.barEnds,
                  ),
              }
            : {
                borderRadius: style.barRadius,
                // chart.js's default `borderSkipped: 'start'` already leaves
                // the baseline square, so only `'both'` has to say anything.
                ...(style.barEnds === 'both' ? { borderSkipped: false } : {}),
              }),
          maxBarThickness: style.barThickness,
          // `categoryPercentage` is the share of the slot the whole group
          // takes; `barPercentage` divides that between grouped series. Only
          // the first is exposed, because the second is about the gap between
          // bars that belong together and has one sensible answer.
          categoryPercentage: style.barWidth,
          barPercentage: 0.92,
        };

      case 'line':
      case 'area':
        return {
          ...base,
          backgroundColor: drawnAs === 'area' ? withAlpha(color, style.fillOpacity) : color,
          borderColor: color,
          borderWidth: style.lineWidth,
          fill: drawnAs === 'area',
          tension: style.tension,
          pointRadius: style.pointRadius,
          pointHoverRadius: style.pointRadius + 2,
          pointBackgroundColor: color,
          pointBorderColor: color,
          // Solid, not ringed. chart.js rings a point in 1px by default, and
          // a ring in the surface colour eats most of a small marker and
          // leaves a core too faint to find on its own line. A reader should
          // be able to see where the measurements actually are.
          pointBorderWidth: 0,
          // Left off on purpose: a `null` is missing data, and joining across
          // it would draw a line through a gap the table reports as absent.
          spanGaps: false,
        };

      case 'radar':
        return {
          ...base,
          backgroundColor: withAlpha(color, 0.2),
          borderColor: color,
          borderWidth: style.lineWidth,
          fill: true,
          tension: 0,
          pointRadius: style.pointRadius,
          pointHoverRadius: style.pointRadius + 2,
          pointBackgroundColor: color,
          pointBorderColor: color,
          pointBorderWidth: 0,
        };

      case 'pie':
      case 'doughnut':
        return {
          ...base,
          // The gap between slices is the page's own surface colour, so the
          // separation survives a dark-mode switch.
          borderColor: theme.surface,
          borderWidth: 2,
          hoverOffset: 6,
        };
    }
  });
}

/** Whether a given axis draws at all. Default is both. */
function showsAxis(axes: ChartKitAxes | undefined, which: 'category' | 'value'): boolean {
  const setting = axes ?? 'both';
  return setting === 'both' || setting === which;
}

/** Styling shared by every scale. */
function scaleChrome(theme: ChartKitTheme) {
  return {
    // No spine. The grid line at zero already reads as a baseline, and a
    // second line along the axis is ink that carries nothing.
    border: { display: false },
    ticks: {
      color: theme.muted,
      font: { family: theme.font, size: theme.fontSize },
      padding: 8,
    },
  };
}

/** The category scale: names, no values, no grid lines. */
function categoryScale(input: ChartKitRenderInput) {
  const { theme, type, categoryFormat } = input;
  const labels = chartKitLabels(input.data);
  const chrome = scaleChrome(theme);

  return {
    ...chrome,
    display: showsAxis(input.axes, 'category'),
    type: 'category',
    axis: isHorizontal(type) ? 'y' : 'x',
    position: isHorizontal(type) ? 'left' : 'bottom',
    stacked: isStacking(input),
    // Grid lines along the category axis add ink without helping anyone read
    // a value off the chart.
    grid: { display: false },
    ticks: {
      ...chrome.ticks,
      autoSkipPadding: 12,
      ...(categoryFormat
        ? {
            // chart.js hands the tick's index for a category scale, so the
            // formatter is given the label it actually belongs to.
            callback: (value: unknown, index: number) =>
              categoryFormat(labels[index] ?? '', index),
          }
        : {}),
    },
  };
}

/** A value scale. The right-hand one draws no grid, to avoid a double grid. */
function valueScale(input: ChartKitRenderInput, axis: ChartKitAxis) {
  const { theme, type, beginAtZero, axisFormat } = input;
  const horizontal = isHorizontal(type);
  const chrome = scaleChrome(theme);

  const position = horizontal
    ? axis === 'right'
      ? 'top'
      : 'bottom'
    : axis === 'right'
      ? 'right'
      : 'left';

  return {
    ...chrome,
    display: showsAxis(input.axes, 'value'),
    type: 'linear',
    axis: horizontal ? 'x' : 'y',
    position,
    stacked: isStacking(input),
    beginAtZero,
    // Bounds apply to the primary axis only. A second axis exists because its
    // series are measured in something else, so one pair of bounds could not
    // honestly mean the same thing on both.
    ...(axis === 'left' && input.axisMin !== undefined ? { min: input.axisMin } : {}),
    ...(axis === 'left' && input.axisMax !== undefined ? { max: input.axisMax } : {}),
    grid: {
      color: theme.grid,
      drawTicks: false,
      // Two sets of grid lines at different intervals read as noise, so the
      // second axis contributes ticks and a border but no lines.
      drawOnChartArea: axis === 'left',
    },
    ticks: {
      ...chrome.ticks,
      // A count has no half. Without a step, a scale topping out at 2 offers
      // 0, 0.5, 1, 1.5, 2 — four of which cannot happen.
      ...(axis === 'left' && input.axisStep !== undefined
        ? { stepSize: input.axisStep }
        : {}),
      ...(axisFormat
        ? { callback: (value: unknown) => axisFormat(Number(value), axis) }
        : {}),
    },
  };
}

/**
 * Options for a chart.
 *
 * As with {@link ChartKitDataset}, the shape spans several of chart.js's
 * per-type option types and is modelled here rather than fought with.
 */
export interface ChartKitOptions {
  responsive: boolean;
  maintainAspectRatio: boolean;
  locale?: string;
  indexAxis?: 'x' | 'y';
  cutout?: string | number;
  animation: false | { duration: number };
  interaction: { mode: 'index' | 'nearest'; intersect: boolean };
  onClick?: (event: unknown, elements: { datasetIndex: number; index: number }[]) => void;
  scales?: Record<string, unknown>;
  plugins: Record<string, unknown>;
}

/** The legend plugin instance chart.js calls `onClick` on. */
interface LegendApi {
  readonly constructor: { defaults?: { onClick?: unknown } };
}

/**
 * chart.js's stock legend click handler, reached through the legend plugin
 * instance it is called on.
 *
 * Reimplementing the toggle would mean reimplementing its per-type behaviour
 * — datasets for a bar chart, data indices for a pie — so the original is
 * called and only observed.
 */
function defaultLegendClick(event: unknown, item: unknown, legendApi: LegendApi): void {
  const stock = legendApi.constructor.defaults?.onClick;
  if (typeof stock === 'function') {
    (stock as (e: unknown, i: unknown, l: unknown) => void).call(legendApi, event, item, legendApi);
  }
}

/** The tooltip's value line, formatted by the same function the table uses. */
function tooltipLabel(input: ChartKitRenderInput, item: TooltipItem<'bar'>): string {
  const { data, format, showShare, locale } = input;
  const labels = chartKitLabels(data);
  const seriesIndex = item.datasetIndex;
  const pointIndex = item.dataIndex;
  const series = data.series[seriesIndex];
  const value = toChartValue(item.raw as number | null | undefined);

  let text = format(value, {
    seriesIndex,
    pointIndex,
    seriesLabel: series?.label ?? '',
    seriesKey: series?.key,
    label: labels[pointIndex] ?? '',
  });

  if (showShare && value !== null) {
    const total = chartKitSeriesTotal(data, seriesIndex);
    if (total > 0) {
      text += ` (${formatShare(Math.abs(value) / total, locale)})`;
    }
  }

  // With one series its name is already the chart's subject, so repeating it on
  // every tooltip line is noise.
  return data.series.length > 1 && series ? `${series.label}: ${text}` : text;
}

/** Builds the options object for a chart, colours and all. */
export function buildChartKitOptions(input: ChartKitRenderInput): ChartKitOptions {
  const { type, theme, data, legend, legendPosition, tooltips, animate, locale, onPointSelect } =
    input;
  const labels = chartKitLabels(data);

  const options: ChartKitOptions = {
    responsive: true,
    maintainAspectRatio: false,
    ...(locale ? { locale } : {}),
    animation: animate ? { duration: 420 } : false,
    interaction: isCartesian(type)
      ? { mode: 'index', intersect: false }
      : { mode: 'nearest', intersect: true },
    plugins: {
      legend: {
        // One unnamed series has nothing to disambiguate, so the legend is
        // suppressed unless it would actually tell a reader something.
        display: legend && (data.series.length > 1 || isRadial(type)),
        position: legendPosition,
        ...(input.onLegendToggle
          ? {
              // chart.js's own handler toggles visibility and stops there.
              // This one lets it do that and then reports what happened, so
              // the table can drop the same column or row. A radial legend
              // names slices, every other legend names series.
              onClick: (
                event: unknown,
                item: { datasetIndex?: number; index?: number },
                legendApi: LegendApi,
              ) => {
                defaultLegendClick(event, item, legendApi);
                if (isRadial(type)) {
                  if (item.index !== undefined) {
                    input.onLegendToggle!('category', item.index);
                  }
                } else if (item.datasetIndex !== undefined) {
                  input.onLegendToggle!('series', item.datasetIndex);
                }
              },
            }
          : {}),
        labels: {
          color: theme.muted,
          font: { family: theme.font, size: theme.fontSize },
          usePointStyle: true,
          pointStyle: 'circle',
          boxWidth: 7,
          boxHeight: 7,
          padding: 14,
        },
      },
      tooltip: {
        enabled: tooltips,
        backgroundColor: theme.tooltipBackground,
        titleColor: theme.tooltipText,
        bodyColor: theme.tooltipText,
        borderColor: theme.grid,
        borderWidth: 1,
        padding: 10,
        cornerRadius: 6,
        displayColors: data.series.length > 1,
        titleFont: { family: theme.font, size: 12, weight: 'bold' as const },
        bodyFont: { family: theme.font, size: 12 },
        callbacks: {
          label: (item: TooltipItem<'bar'>) => tooltipLabel(input, item),
        },
      },
    },
  };

  if (isHorizontal(type)) {
    options.indexAxis = 'y';
  }

  if (type === 'doughnut') {
    options.cutout = input.cutout ?? '62%';
  } else if (type === 'pie' && input.cutout !== undefined) {
    // A pie with a cutout is a doughnut, but a consumer asking for one here
    // means it rather than having picked the wrong type.
    options.cutout = input.cutout;
  }

  if (isCartesian(type)) {
    options.scales = {
      [CATEGORY_SCALE]: categoryScale(input),
      [LEFT_SCALE]: valueScale(input, 'left'),
      // Built only when something is measured against it: an empty second
      // axis would still reserve its gutter and draw its border.
      ...(usesRightAxis(data) ? { [RIGHT_SCALE]: valueScale(input, 'right') } : {}),
    };
  }

  if (type === 'radar') {
    options.scales = {
      r: {
        beginAtZero: input.beginAtZero,
        grid: { color: theme.grid },
        angleLines: { color: theme.grid },
        pointLabels: { color: theme.muted, font: { family: theme.font, size: theme.fontSize } },
        ticks: {
          color: theme.muted,
          backdropColor: 'transparent',
          font: { family: theme.font, size: theme.fontSize },
          ...(input.axisFormat
            ? { callback: (value: unknown) => input.axisFormat!(Number(value), 'left') }
            : {}),
        },
      },
    };
  }

  if (onPointSelect) {
    options.onClick = (_event, elements) => {
      const first = elements[0];
      if (!first) {
        return;
      }
      const series = data.series[first.datasetIndex];
      if (!series) {
        return;
      }
      onPointSelect({
        seriesIndex: first.datasetIndex,
        pointIndex: first.index,
        seriesLabel: series.label,
        seriesKey: series.key,
        label: labels[first.index] ?? '',
        value: toChartValue(series.data[first.index]),
      });
    };
  }

  return options;
}

/**
 * The full chart.js configuration for a chart.
 *
 * The single cast in this function is where the shapes this library models
 * meet chart.js's per-type generics. Keeping it here, rather than spreading
 * `any` through the builders, means everything upstream of it type-checks.
 */
export function toChartConfiguration(input: ChartKitRenderInput): ChartConfiguration {
  const configuration = {
    type: CHART_JS_TYPE[input.type],
    data: {
      labels: chartKitLabels(input.data),
      datasets: buildChartKitDatasets(input),
    },
    options: buildChartKitOptions(input),
  };

  return configuration as unknown as ChartConfiguration;
}

/**
 * The part of `Chart` the update path touches.
 *
 * Declared structurally so the update-in-place behaviour can be tested against
 * a plain object — a real `Chart` needs a canvas with a 2d context, which is
 * exactly the thing a unit test has no business constructing.
 */
export interface ChartKitUpdatable {
  data: { labels?: unknown; datasets: unknown[] };
  options: unknown;
  update(mode?: 'none' | 'resize' | 'active' | 'hide' | 'show' | 'reset'): void;
}

/**
 * Pushes new data, colours and options into a chart that already exists.
 *
 * This is the reactive path: an input change recomputes the configuration and
 * hands it to chart.js's own `update()`, which keeps the canvas, the chart
 * instance, its event handlers and its animation state. Destroying and
 * rebuilding would be simpler to write and worse to use — it drops the
 * animation, flashes the canvas and loses any hover state the reader had.
 *
 * `labels` and `datasets` are reassigned rather than mutated element by
 * element, which is what lets a series be added or removed without the stale
 * one lingering.
 */
export function applyChartKitData(chart: ChartKitUpdatable, input: ChartKitRenderInput): void {
  chart.data.labels = chartKitLabels(input.data);
  chart.data.datasets = buildChartKitDatasets(input);
  chart.options = buildChartKitOptions(input);
  // `'none'` would skip the transition between values, which is the one piece
  // of animation that helps a reader follow a live-updating chart.
  chart.update(input.animate ? undefined : 'none');
}

/** The chart.js type a given form is drawn with; used when rebuilding. */
export function chartJsTypeFor(type: ChartKitType): string {
  return CHART_JS_TYPE[type];
}

/**
 * A key identifying everything about a configuration that chart.js cannot
 * change on an existing instance.
 *
 * The base controller is one such thing; so is the set of scale ids, because
 * removing a scale from `options` leaves the old one on the instance. When
 * this key is unchanged the chart updates in place, and when it changes the
 * chart is rebuilt.
 */
export function chartKitInstanceKey(input: ChartKitRenderInput): string {
  const scales = isCartesian(input.type)
    ? usesRightAxis(input.data)
      ? 'two-axes'
      : 'one-axis'
    : 'no-axes';
  return `${CHART_JS_TYPE[input.type]}:${input.type === 'hbar' ? 'y' : 'x'}:${scales}`;
}

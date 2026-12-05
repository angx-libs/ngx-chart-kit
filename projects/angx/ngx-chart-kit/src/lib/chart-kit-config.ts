import type { ChartConfiguration, TooltipItem } from 'chart.js';
import { paletteColor } from './chart-kit-theme';
import { chartKitLabels, toChartValue } from './chart-kit-table';
import { withAlpha } from './chart-kit-color';
import type {
  ChartKitData,
  ChartKitPoint,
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

/** Forms that draw arcs around a centre and so have no cartesian scales. */
function isRadial(type: ChartKitType): boolean {
  return type === 'pie' || type === 'doughnut';
}

/** Forms drawn against an x and a y axis. */
function isCartesian(type: ChartKitType): boolean {
  return type === 'bar' || type === 'hbar' || type === 'line' || type === 'area';
}

/**
 * The axis carrying values rather than categories. A horizontal bar chart
 * swaps them, which is the only thing `hbar` changes.
 */
function valueAxis(type: ChartKitType): 'x' | 'y' {
  return type === 'hbar' ? 'x' : 'y';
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
  borderRadius?: number;
  maxBarThickness?: number;
  fill?: boolean;
  tension?: number;
  pointRadius?: number;
  pointHoverRadius?: number;
  pointBackgroundColor?: string;
  pointBorderColor?: string;
  spanGaps?: boolean;
  hoverOffset?: number;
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
  readonly tooltips: boolean;
  readonly animate: boolean;
  readonly beginAtZero: boolean;
  readonly locale?: string;
  /** Called when a reader clicks a point; omitted when nobody is listening. */
  readonly onPointSelect?: (point: ChartKitPoint) => void;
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

  return data.series.map((series, seriesIndex) => {
    const values: (number | null)[] = [];
    for (let index = 0; index < rows; index += 1) {
      values.push(toChartValue(series.data[index]));
    }

    // An explicit series colour wins, but it cannot follow a theme change —
    // the README says so, and the palette is the recommended route.
    const color = series.color ?? paletteColor(theme, seriesIndex);
    const sliceColors = radial
      ? Array.from({ length: rows }, (_, index) => series.color ?? paletteColor(theme, index))
      : undefined;

    const base: ChartKitDataset = {
      label: series.label,
      data: values,
      backgroundColor: sliceColors ?? color,
      borderColor: sliceColors ?? color,
      borderWidth: 0,
    };

    switch (type) {
      case 'bar':
      case 'hbar':
        return { ...base, borderRadius: 4, maxBarThickness: 64 };

      case 'line':
      case 'area':
        return {
          ...base,
          backgroundColor: type === 'area' ? withAlpha(color, 0.22) : color,
          borderColor: color,
          borderWidth: 2,
          fill: type === 'area',
          tension: 0.32,
          pointRadius: 3,
          pointHoverRadius: 5,
          pointBackgroundColor: color,
          pointBorderColor: theme.surface,
          // Left off on purpose: a `null` is missing data, and joining across
          // it would draw a line through a gap the table reports as absent.
          spanGaps: false,
        };

      case 'radar':
        return {
          ...base,
          backgroundColor: withAlpha(color, 0.2),
          borderColor: color,
          borderWidth: 2,
          fill: true,
          pointRadius: 3,
          pointHoverRadius: 5,
          pointBackgroundColor: color,
          pointBorderColor: theme.surface,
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

/** Tick, grid and label styling shared by both cartesian axes. */
function cartesianAxis(input: ChartKitRenderInput, axis: 'x' | 'y') {
  const { theme, type, stacked, beginAtZero } = input;
  const carriesValues = valueAxis(type) === axis;

  return {
    stacked,
    // Grid lines only across the value axis: lines along the category axis add
    // ink without helping anyone read a value off the chart.
    grid: { display: carriesValues, color: theme.grid, drawTicks: false },
    border: { color: theme.grid, display: true },
    ticks: {
      color: theme.muted,
      font: { family: theme.font, size: 12 },
      padding: 8,
      ...(carriesValues ? {} : { autoSkipPadding: 12 }),
    },
    ...(carriesValues && beginAtZero ? { beginAtZero: true } : {}),
  };
}

/** The tooltip's value line, formatted by the same function the table uses. */
function tooltipLabel(input: ChartKitRenderInput, item: TooltipItem<'bar'>): string {
  const { data, format } = input;
  const labels = chartKitLabels(data);
  const seriesIndex = item.datasetIndex;
  const pointIndex = item.dataIndex;
  const series = data.series[seriesIndex];
  const value = toChartValue(item.raw as number | null | undefined);
  const text = format(value, {
    seriesIndex,
    pointIndex,
    seriesLabel: series?.label ?? '',
    label: labels[pointIndex] ?? '',
  });

  // With one series its name is already the chart's subject, so repeating it on
  // every tooltip line is noise.
  return data.series.length > 1 && series ? `${series.label}: ${text}` : text;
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
  cutout?: string;
  animation: false | { duration: number };
  interaction: { mode: 'index' | 'nearest'; intersect: boolean };
  onClick?: (event: unknown, elements: { datasetIndex: number; index: number }[]) => void;
  scales?: Record<string, unknown>;
  plugins: Record<string, unknown>;
}

/** Builds the options object for a chart, colours and all. */
export function buildChartKitOptions(input: ChartKitRenderInput): ChartKitOptions {
  const { type, theme, data, legend, tooltips, animate, locale, onPointSelect } = input;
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
        position: 'bottom',
        labels: {
          color: theme.text,
          font: { family: theme.font, size: 12 },
          usePointStyle: true,
          pointStyle: 'circle',
          boxWidth: 8,
          boxHeight: 8,
          padding: 16,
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

  if (type === 'hbar') {
    options.indexAxis = 'y';
  }

  if (type === 'doughnut') {
    options.cutout = '62%';
  }

  if (isCartesian(type)) {
    options.scales = {
      x: cartesianAxis(input, 'x'),
      y: cartesianAxis(input, 'y'),
    };
  }

  if (type === 'radar') {
    options.scales = {
      r: {
        beginAtZero: input.beginAtZero,
        grid: { color: theme.grid },
        angleLines: { color: theme.grid },
        pointLabels: { color: theme.muted, font: { family: theme.font, size: 12 } },
        ticks: {
          color: theme.muted,
          backdropColor: 'transparent',
          font: { family: theme.font, size: 11 },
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
      const value = toChartValue(series.data[first.index]);
      onPointSelect({
        seriesIndex: first.datasetIndex,
        pointIndex: first.index,
        seriesLabel: series.label,
        label: labels[first.index] ?? '',
        value,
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


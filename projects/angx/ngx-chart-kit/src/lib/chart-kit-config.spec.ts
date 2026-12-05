import { describe, expect, it, vi } from 'vitest';
import {
  applyChartKitData,
  buildChartKitDatasets,
  buildChartKitOptions,
  chartJsTypeFor,
  toChartConfiguration,
  type ChartKitRenderInput,
  type ChartKitUpdatable,
} from './chart-kit-config';
import { createDefaultValueFormat } from './chart-kit-table';
import { readChartKitTheme } from './chart-kit-theme';
import { CHART_KIT_PALETTE } from './chart-kit-palette';
import type { ChartKitData, ChartKitType } from './chart-kit.types';

const theme = readChartKitTheme({ getPropertyValue: () => '' });

const twoSeries: ChartKitData = {
  labels: ['Q1', 'Q2', 'Q3'],
  series: [
    { label: 'Revenue', data: [100, 200, 300] },
    { label: 'Costs', data: [40, 90, 120] },
  ],
};

function input(type: ChartKitType, overrides: Partial<ChartKitRenderInput> = {}): ChartKitRenderInput {
  return {
    type,
    data: twoSeries,
    theme,
    format: createDefaultValueFormat('en-US'),
    caption: 'Revenue and costs',
    stacked: false,
    legend: true,
    tooltips: true,
    animate: true,
    beginAtZero: true,
    ...overrides,
  };
}

describe('chartJsTypeFor', () => {
  it('maps the two ergonomic forms onto the controller they share', () => {
    // This is what lets `line` and `area`, and `bar` and `hbar`, be switched
    // without destroying the chart instance.
    expect(chartJsTypeFor('hbar')).toBe('bar');
    expect(chartJsTypeFor('area')).toBe('line');
    expect(chartJsTypeFor('pie')).toBe('pie');
    expect(chartJsTypeFor('doughnut')).toBe('doughnut');
  });
});

describe('buildChartKitDatasets', () => {
  it('pads a short series so every row has a cell and a point', () => {
    const datasets = buildChartKitDatasets(
      input('bar', {
        data: { labels: ['A', 'B', 'C'], series: [{ label: 'One', data: [1] }] },
      }),
    );
    expect(datasets[0].data).toEqual([1, null, null]);
  });

  it('turns an unloaded binding into a gap rather than a NaN', () => {
    const datasets = buildChartKitDatasets(
      input('line', {
        data: {
          labels: ['A', 'B'],
          series: [{ label: 'One', data: [Number.NaN, undefined] }],
        },
      }),
    );
    expect(datasets[0].data).toEqual([null, null]);
  });

  it('colours per series for a bar chart', () => {
    const datasets = buildChartKitDatasets(input('bar'));
    expect(datasets[0].backgroundColor).toBe(CHART_KIT_PALETTE[0]);
    expect(datasets[1].backgroundColor).toBe(CHART_KIT_PALETTE[1]);
  });

  it('colours per slice for a pie chart, because slices are what a reader compares', () => {
    const datasets = buildChartKitDatasets(input('pie'));
    expect(datasets[0].backgroundColor).toEqual([
      CHART_KIT_PALETTE[0],
      CHART_KIT_PALETTE[1],
      CHART_KIT_PALETTE[2],
    ]);
  });

  it('separates pie slices with the surface colour, not with a fixed white', () => {
    const dark = readChartKitTheme({
      getPropertyValue: (property) => (property === 'color' ? 'rgb(232, 234, 238)' : ''),
    });
    const datasets = buildChartKitDatasets(input('doughnut', { theme: dark }));
    expect(datasets[0].borderColor).toBe('#16181d');
  });

  it('honours an explicit series colour over the palette', () => {
    const datasets = buildChartKitDatasets(
      input('bar', {
        data: { labels: ['A'], series: [{ label: 'One', data: [1], color: '#ff00ff' }] },
      }),
    );
    expect(datasets[0].backgroundColor).toBe('#ff00ff');
  });

  it('fills an area chart with a translucent wash of its line colour', () => {
    const [area] = buildChartKitDatasets(input('area'));
    expect(area.fill).toBe(true);
    expect(area.borderColor).toBe(CHART_KIT_PALETTE[0]);
    expect(area.backgroundColor).toBe('rgba(0, 114, 178, 0.22)');
  });

  it('does not join a line across missing data', () => {
    const [line] = buildChartKitDatasets(input('line'));
    expect(line.fill).toBe(false);
    expect(line.spanGaps).toBe(false);
  });
});

describe('buildChartKitOptions', () => {
  it('puts the category axis on the left for a horizontal bar chart', () => {
    expect(buildChartKitOptions(input('hbar')).indexAxis).toBe('y');
    expect(buildChartKitOptions(input('bar')).indexAxis).toBeUndefined();
  });

  it('draws grid lines across the value axis only', () => {
    const vertical = buildChartKitOptions(input('bar')).scales!;
    expect((vertical['y'] as { grid: { display: boolean } }).grid.display).toBe(true);
    expect((vertical['x'] as { grid: { display: boolean } }).grid.display).toBe(false);

    const horizontal = buildChartKitOptions(input('hbar')).scales!;
    expect((horizontal['x'] as { grid: { display: boolean } }).grid.display).toBe(true);
    expect((horizontal['y'] as { grid: { display: boolean } }).grid.display).toBe(false);
  });

  it('gives a radial chart no cartesian scales', () => {
    expect(buildChartKitOptions(input('pie')).scales).toBeUndefined();
    expect(buildChartKitOptions(input('radar')).scales).toHaveProperty('r');
  });

  it('hides a legend that would have a single entry', () => {
    const single: ChartKitData = { labels: ['A'], series: [{ label: 'One', data: [1] }] };
    const bar = buildChartKitOptions(input('bar', { data: single }));
    expect((bar.plugins['legend'] as { display: boolean }).display).toBe(false);

    // A pie's legend names the slices, so one series still needs it.
    const pie = buildChartKitOptions(input('pie', { data: single }));
    expect((pie.plugins['legend'] as { display: boolean }).display).toBe(true);
  });

  it('turns animation off rather than shortening it', () => {
    expect(buildChartKitOptions(input('bar', { animate: false })).animation).toBe(false);
    expect(buildChartKitOptions(input('bar')).animation).toEqual({ duration: 420 });
  });

  it('takes its colours from the theme it was handed', () => {
    const custom = readChartKitTheme({
      getPropertyValue: (property) =>
        property === '--chart-kit-text' ? '#abcdef' : property === '--chart-kit-grid' ? '#fedcba' : '',
    });
    const options = buildChartKitOptions(input('bar', { theme: custom }));
    const legend = options.plugins['legend'] as { labels: { color: string } };
    const yAxis = options.scales!['y'] as { grid: { color: string } };
    expect(legend.labels.color).toBe('#abcdef');
    expect(yAxis.grid.color).toBe('#fedcba');
  });

  it('formats a tooltip with the same function the table uses', () => {
    const options = buildChartKitOptions(input('bar'));
    const tooltip = options.plugins['tooltip'] as {
      callbacks: { label: (item: unknown) => string };
    };
    expect(tooltip.callbacks.label({ datasetIndex: 1, dataIndex: 2, raw: 120 })).toBe(
      'Costs: 120',
    );
  });

  it('leaves the series name off a single-series tooltip', () => {
    const options = buildChartKitOptions(
      input('bar', { data: { labels: ['A'], series: [{ label: 'One', data: [5] }] } }),
    );
    const tooltip = options.plugins['tooltip'] as {
      callbacks: { label: (item: unknown) => string };
    };
    expect(tooltip.callbacks.label({ datasetIndex: 0, dataIndex: 0, raw: 5 })).toBe('5');
  });

  it('reports a clicked point by label and series, not by index alone', () => {
    const selected = vi.fn();
    const options = buildChartKitOptions(input('bar', { onPointSelect: selected }));
    options.onClick!(null, [{ datasetIndex: 1, index: 2 }]);
    expect(selected).toHaveBeenCalledWith({
      seriesIndex: 1,
      pointIndex: 2,
      seriesLabel: 'Costs',
      label: 'Q3',
      value: 120,
    });
  });

  it('ignores a click that hit nothing', () => {
    const selected = vi.fn();
    const options = buildChartKitOptions(input('bar', { onPointSelect: selected }));
    options.onClick!(null, []);
    expect(selected).not.toHaveBeenCalled();
  });
});

describe('toChartConfiguration', () => {
  it('builds labels, datasets and options together', () => {
    const configuration = toChartConfiguration(input('bar')) as unknown as {
      type: string;
      data: { labels: string[]; datasets: { label: string }[] };
    };
    expect(configuration.type).toBe('bar');
    expect(configuration.data.labels).toEqual(['Q1', 'Q2', 'Q3']);
    expect(configuration.data.datasets.map((dataset) => dataset.label)).toEqual([
      'Revenue',
      'Costs',
    ]);
  });
});

describe('applyChartKitData', () => {
  /** A stand-in for a live `Chart`: a real one needs a canvas 2d context. */
  function chartStub() {
    const updates: (string | undefined)[] = [];
    const chart: ChartKitUpdatable = {
      data: { labels: ['old'], datasets: [{ label: 'stale' }] },
      options: { marker: 'old' },
      update(mode) {
        updates.push(mode);
      },
    };
    return { chart, updates };
  }

  it('updates the same instance in place rather than replacing it', () => {
    const { chart, updates } = chartStub();
    const before = chart;

    applyChartKitData(chart, input('bar'));

    expect(chart).toBe(before);
    expect(updates).toHaveLength(1);
    expect(chart.data.labels).toEqual(['Q1', 'Q2', 'Q3']);
    expect(chart.data.datasets).toHaveLength(2);
  });

  it('replaces the dataset array, so a removed series does not linger', () => {
    const { chart } = chartStub();
    applyChartKitData(chart, input('bar'));
    expect(chart.data.datasets).toHaveLength(2);

    applyChartKitData(
      chart,
      input('bar', { data: { labels: ['Q1'], series: [{ label: 'Revenue', data: [1] }] } }),
    );
    expect(chart.data.datasets).toHaveLength(1);
    expect((chart.data.datasets[0] as { label: string }).label).toBe('Revenue');
  });

  it('replaces the options too, so a theme change reaches the axes', () => {
    const { chart } = chartStub();
    const dark = readChartKitTheme({
      getPropertyValue: (property) => (property === '--chart-kit-grid' ? '#223344' : ''),
    });

    applyChartKitData(chart, input('bar', { theme: dark }));

    const scales = (chart.options as { scales: Record<string, { grid: { color: string } }> }).scales;
    expect(scales['y'].grid.color).toBe('#223344');
  });

  it('animates the transition between values, and skips it when told to', () => {
    const { chart, updates } = chartStub();
    applyChartKitData(chart, input('bar'));
    // `undefined` is chart.js's animated update; 'none' is the instant one.
    expect(updates[0]).toBeUndefined();

    applyChartKitData(chart, input('bar', { animate: false }));
    expect(updates[1]).toBe('none');
  });
});

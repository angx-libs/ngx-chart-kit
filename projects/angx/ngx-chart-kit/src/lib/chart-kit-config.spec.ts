import { describe, expect, it, vi } from 'vitest';
import {
  applyChartKitData,
  buildChartKitDatasets,
  buildChartKitOptions,
  chartJsTypeFor,
  chartKitFormsUsed,
  chartKitInstanceKey,
  effectiveSeriesType,
  isStacking,
  toChartConfiguration,
  usesRightAxis,
  type ChartKitRenderInput,
  type ChartKitUpdatable,
  type ChartKitCorners,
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
    legendPosition: 'bottom',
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
    expect(area.backgroundColor).toBe('rgba(0, 114, 178, 0.12)');
  });

  it('gives bars a restrained default geometry', () => {
    const [bar] = buildChartKitDatasets(input('bar'));
    expect(bar.borderRadius).toBe(2);
    expect(bar.categoryPercentage).toBe(0.62);
    expect(bar.maxBarThickness).toBe(48);
  });

  it('lets a chart square off its bars and set their width', () => {
    const [bar] = buildChartKitDatasets(
      input('bar', { seriesStyle: { barRadius: 0, barWidth: 0.4, barThickness: 18 } }),
    );
    expect(bar.borderRadius).toBe(0);
    expect(bar.categoryPercentage).toBe(0.4);
    expect(bar.maxBarThickness).toBe(18);
  });

  it("lets one series override the chart's bar geometry", () => {
    const datasets = buildChartKitDatasets(
      input('bar', {
        seriesStyle: { barRadius: 0 },
        data: {
          labels: ['A'],
          series: [
            { label: 'Plain', data: [1] },
            { label: 'Rounded', data: [2], style: { barRadius: 8 } },
          ],
        },
      }),
    );
    expect(datasets[0].borderRadius).toBe(0);
    expect(datasets[1].borderRadius).toBe(8);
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
    expect((vertical['left'] as { grid: { color: string } }).grid.color).toBeTruthy();
    expect((vertical['category'] as { grid: { display: boolean } }).grid.display).toBe(false);
  });

  it('puts the value axis along the bottom for a horizontal bar chart', () => {
    const horizontal = buildChartKitOptions(input('hbar')).scales!;
    expect(horizontal['left']).toMatchObject({ axis: 'x', position: 'bottom' });
    expect(horizontal['category']).toMatchObject({ axis: 'y', position: 'left' });

    const vertical = buildChartKitOptions(input('bar')).scales!;
    expect(vertical['left']).toMatchObject({ axis: 'y', position: 'left' });
    expect(vertical['category']).toMatchObject({ axis: 'x', position: 'bottom' });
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

  it('rounds only the outer ends of a stack, per category', () => {
    const datasets = buildChartKitDatasets(
      input('hbar', {
        stacked: true,
        seriesStyle: { barRadius: 6, barEnds: 'both' },
        data: {
          labels: ['Mix'],
          series: [
            { label: 'Big', data: [900] },
            { label: 'Middle', data: [80] },
            { label: 'Sliver', data: [2] },
          ],
        },
      }),
    );

    const corners = (index: number) =>
      (datasets[index].borderRadius as (c: { dataIndex: number }) => ChartKitCorners)({
        dataIndex: 0,
      });

    // With barEnds 'both' the first segment takes the left end, the last
    // takes the right, and the middle rounds nothing.
    expect(corners(0)).toEqual({ topLeft: 6, bottomLeft: 6, topRight: 0, bottomRight: 0 });
    expect(corners(1)).toEqual({ topLeft: 0, bottomLeft: 0, topRight: 0, bottomRight: 0 });
    expect(corners(2)).toEqual({ topLeft: 0, bottomLeft: 0, topRight: 6, bottomRight: 6 });
    expect(datasets[0].borderSkipped).toBe(false);
  });

  it('skips a zero when deciding where a stack ends', () => {
    const datasets = buildChartKitDatasets(
      input('bar', {
        stacked: true,
        seriesStyle: { barRadius: 4, barEnds: 'both' },
        data: {
          labels: ['Jan'],
          series: [
            { label: 'Real', data: [10] },
            { label: 'Absent', data: [0] },
          ],
        },
      }),
    );
    const corners = (index: number) =>
      (datasets[index].borderRadius as (c: { dataIndex: number }) => ChartKitCorners)({
        dataIndex: 0,
      });

    // The only visible segment is both ends of its stack: a vertical bar
    // rounds bottom and top, and the invisible zero rounds nothing.
    expect(corners(0)).toEqual({ bottomLeft: 4, bottomRight: 4, topLeft: 4, topRight: 4 });
    expect(corners(1)).toEqual({ bottomLeft: 0, bottomRight: 0, topLeft: 0, topRight: 0 });
  });

  it('leaves a stack baseline square by default', () => {
    const datasets = buildChartKitDatasets(
      input('bar', {
        stacked: true,
        seriesStyle: { barRadius: 5 },
        data: {
          labels: ['Dec'],
          series: [
            { label: 'Lower', data: [3] },
            { label: 'Upper', data: [2] },
          ],
        },
      }),
    );
    const corners = (index: number) =>
      (datasets[index].borderRadius as (c: { dataIndex: number }) => ChartKitCorners)({
        dataIndex: 0,
      });

    // A column rounded where it meets its axis reads as floating above it,
    // so only the top of the stack is rounded.
    expect(corners(0)).toEqual({ bottomLeft: 0, bottomRight: 0, topLeft: 0, topRight: 0 });
    expect(corners(1)).toEqual({ bottomLeft: 0, bottomRight: 0, topLeft: 5, topRight: 5 });
  });

  it('leaves an unstacked bar a plain radius', () => {
    const [bar] = buildChartKitDatasets(input('bar', { seriesStyle: { barRadius: 3 } }));
    expect(bar.borderRadius).toBe(3);
    // chart.js's own default already leaves the baseline square.
    expect(bar.borderSkipped).toBeUndefined();

    const [pill] = buildChartKitDatasets(
      input('bar', { seriesStyle: { barRadius: 3, barEnds: 'both' } }),
    );
    expect(pill.borderSkipped).toBe(false);
  });

  it('draws solid point markers, not ringed ones', () => {
    const [area] = buildChartKitDatasets(input('area'));
    // A 1px ring in the surface colour eats most of a small marker, so the
    // dot is solid and the reader can see where the measurements are.
    expect(area.pointBorderWidth).toBe(0);
    expect(area.pointBorderColor).toBe(area.borderColor);
    expect(area.pointRadius).toBe(3);
  });

  it('bounds the primary value axis, and only that one', () => {
    const options = buildChartKitOptions(
      input('bar', {
        axisMin: 0,
        axisMax: 1026,
        data: {
          labels: ['A'],
          series: [
            { label: 'Left', data: [1] },
            { label: 'Right', data: [2], axis: 'right' },
          ],
        },
      }),
    );
    expect(options.scales!['left']).toMatchObject({ min: 0, max: 1026 });
    expect(options.scales!['right']).not.toHaveProperty('max');
  });

  it('draws both axes by default and neither when asked for none', () => {
    const both = buildChartKitOptions(input('bar'));
    expect((both.scales!['category'] as { display: boolean }).display).toBe(true);
    expect((both.scales!['left'] as { display: boolean }).display).toBe(true);

    const bare = buildChartKitOptions(input('bar', { axes: 'none' }));
    expect((bare.scales!['category'] as { display: boolean }).display).toBe(false);
    expect((bare.scales!['left'] as { display: boolean }).display).toBe(false);
  });

  it('keeps the category axis while dropping the value axis', () => {
    const options = buildChartKitOptions(input('bar', { axes: 'category' }));
    expect((options.scales!['category'] as { display: boolean }).display).toBe(true);
    expect((options.scales!['left'] as { display: boolean }).display).toBe(false);
  });

  it('takes its colours from the theme it was handed', () => {
    const custom = readChartKitTheme({
      getPropertyValue: (property) =>
        property === '--chart-kit-text'
          ? '#abcdef'
          : property === '--chart-kit-grid'
            ? '#fedcba'
            : property === '--chart-kit-muted'
              ? '#123456'
              : '',
    });
    const options = buildChartKitOptions(input('bar', { theme: custom }));
    const legend = options.plugins['legend'] as { labels: { color: string } };
    const yAxis = options.scales!['left'] as { grid: { color: string } };
    // Legend labels are chrome, so they take the muted colour, not the text one.
    expect(legend.labels.color).toBe('#123456');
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
      seriesKey: undefined,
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
    expect(scales['left'].grid.color).toBe('#223344');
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

describe('mixed charts', () => {
  const mixed: ChartKitData = {
    labels: ['Q1', 'Q2'],
    series: [
      { label: 'Revenue', data: [100, 200] },
      { label: 'Margin %', type: 'line', data: [12, 14] },
    ],
  };

  it('sets a chart.js type only on the series that overrides it', () => {
    const datasets = buildChartKitDatasets(input('bar', { data: mixed }));
    expect(datasets[0].type).toBeUndefined();
    expect(datasets[1].type).toBe('line');
  });

  it('draws the line after the bars', () => {
    // chart.js draws higher `order` first, so the bars need the larger value
    // or the line disappears behind them.
    const datasets = buildChartKitDatasets(input('bar', { data: mixed }));
    expect(datasets[0].order).toBe(1);
    expect(datasets[1].order).toBe(0);
  });

  it('gives the line line-styling, not bar-styling', () => {
    const [, line] = buildChartKitDatasets(input('bar', { data: mixed }));
    expect(line.tension).toBe(0.32);
    expect(line.borderRadius).toBeUndefined();
  });

  it('reports every controller the chart needs registered', () => {
    expect(chartKitFormsUsed('bar', mixed).sort()).toEqual(['bar', 'line']);
    expect(chartKitFormsUsed('bar', twoSeries)).toEqual(['bar']);
  });

  it('keeps a per-series bar horizontal on a horizontal chart', () => {
    // The chart's index axis governs orientation, not the series.
    const data: ChartKitData = {
      labels: ['A'],
      series: [
        { label: 'Line', type: 'line', data: [1] },
        { label: 'Bar', type: 'bar', data: [2] },
      ],
    };
    expect(effectiveSeriesType('hbar', data.series[1])).toBe('hbar');
    expect(effectiveSeriesType('hbar', data.series[0])).toBe('line');
  });

  it('ignores a series type on a chart that has no index axis', () => {
    expect(effectiveSeriesType('pie', { label: 'x', type: 'line', data: [] })).toBe('pie');
  });
});

describe('a second value axis', () => {
  const twoAxes: ChartKitData = {
    labels: ['Q1', 'Q2'],
    series: [
      { label: 'Revenue', data: [100, 200] },
      { label: 'Orders', axis: 'right', data: [8, 9] },
    ],
  };

  it('is built only when a series asks for it', () => {
    expect(usesRightAxis(twoSeries)).toBe(false);
    expect(buildChartKitOptions(input('bar')).scales!['right']).toBeUndefined();
    expect(buildChartKitOptions(input('bar', { data: twoAxes })).scales!['right']).toBeDefined();
  });

  it('points each dataset at the axis its series named', () => {
    const datasets = buildChartKitDatasets(input('bar', { data: twoAxes }));
    expect(datasets[0].yAxisID).toBe('left');
    expect(datasets[1].yAxisID).toBe('right');
    expect(datasets[0].xAxisID).toBe('category');
  });

  it('swaps the axes for a horizontal chart without the datasets knowing', () => {
    const datasets = buildChartKitDatasets(input('hbar', { data: twoAxes }));
    expect(datasets[1].xAxisID).toBe('right');
    expect(datasets[1].yAxisID).toBe('category');

    const scales = buildChartKitOptions(input('hbar', { data: twoAxes })).scales!;
    expect(scales['right']).toMatchObject({ axis: 'x', position: 'top' });
  });

  it('draws grid lines for the left axis only, so the two do not overlay', () => {
    const scales = buildChartKitOptions(input('bar', { data: twoAxes })).scales!;
    expect((scales['left'] as { grid: { drawOnChartArea: boolean } }).grid.drawOnChartArea).toBe(
      true,
    );
    expect((scales['right'] as { grid: { drawOnChartArea: boolean } }).grid.drawOnChartArea).toBe(
      false,
    );
  });

  it('forces a rebuild when the second axis appears or goes', () => {
    // Removing a scale from `options` leaves the old one on the instance, so
    // this cannot be an update in place.
    expect(chartKitInstanceKey(input('bar'))).not.toBe(
      chartKitInstanceKey(input('bar', { data: twoAxes })),
    );
  });
});

describe('axis and category formatting', () => {
  it('formats value-axis ticks with axisFormat, told which axis it is', () => {
    const seen: string[] = [];
    const options = buildChartKitOptions(
      input('bar', {
        data: {
          labels: ['Q1'],
          series: [
            { label: 'Revenue', data: [1] },
            { label: 'Orders', axis: 'right', data: [2] },
          ],
        },
        axisFormat: (value, axis) => {
          seen.push(axis);
          return `${axis}:${value}`;
        },
      }),
    );

    const left = options.scales!['left'] as { ticks: { callback: (v: unknown) => string } };
    const right = options.scales!['right'] as { ticks: { callback: (v: unknown) => string } };
    expect(left.ticks.callback(1000)).toBe('left:1000');
    expect(right.ticks.callback(8)).toBe('right:8');
    expect(seen).toEqual(['left', 'right']);
  });

  it('leaves ticks alone when no axisFormat is given', () => {
    const left = buildChartKitOptions(input('bar')).scales!['left'] as {
      ticks: { callback?: unknown };
    };
    expect(left.ticks.callback).toBeUndefined();
  });

  it('formats category ticks from the label, not from the tick index', () => {
    const options = buildChartKitOptions(
      input('bar', { categoryFormat: (label, index) => `${index}:${label.toUpperCase()}` }),
    );
    const category = options.scales!['category'] as {
      ticks: { callback: (v: unknown, i: number) => string };
    };
    expect(category.ticks.callback(0, 2)).toBe('2:Q3');
  });
});

describe('stacking', () => {
  it('stacks when the flag is set', () => {
    const scales = buildChartKitOptions(input('bar', { stacked: true })).scales!;
    expect((scales['left'] as { stacked: boolean }).stacked).toBe(true);
    expect((scales['category'] as { stacked: boolean }).stacked).toBe(true);
  });

  it('stacks when any series names a stack group, without the flag', () => {
    const grouped: ChartKitData = {
      labels: ['Q1'],
      series: [
        { label: 'A', stack: 'cost', data: [1] },
        { label: 'B', stack: 'cost', data: [2] },
        { label: 'Total', data: [3] },
      ],
    };
    expect(isStacking(input('bar', { data: grouped }))).toBe(true);

    const datasets = buildChartKitDatasets(input('bar', { data: grouped }));
    expect(datasets.map((dataset) => dataset.stack)).toEqual(['cost', 'cost', undefined]);
  });

  it('does not stack by default', () => {
    expect(isStacking(input('bar'))).toBe(false);
  });
});

describe('series styling', () => {
  it('applies chart-level style to every series', () => {
    const [line] = buildChartKitDatasets(
      input('line', { seriesStyle: { tension: 0, pointRadius: 0, lineWidth: 4 } }),
    );
    expect(line).toMatchObject({ tension: 0, pointRadius: 0, borderWidth: 4 });
  });

  it('lets a series override the chart-level style', () => {
    const data: ChartKitData = {
      labels: ['A'],
      series: [
        { label: 'Plain', data: [1] },
        { label: 'Thick', style: { lineWidth: 6 }, data: [2] },
      ],
    };
    const datasets = buildChartKitDatasets(
      input('line', { data, seriesStyle: { lineWidth: 1 } }),
    );
    expect(datasets[0].borderWidth).toBe(1);
    expect(datasets[1].borderWidth).toBe(6);
  });

  it('uses fillOpacity for an area fill', () => {
    const [area] = buildChartKitDatasets(input('area', { seriesStyle: { fillOpacity: 0.5 } }));
    expect(area.backgroundColor).toBe('rgba(0, 114, 178, 0.5)');
  });
});

describe('series colour resolution', () => {
  const themeWith = (properties: Record<string, string>) =>
    readChartKitTheme({ getPropertyValue: (name) => properties[name] ?? '' });

  it('reads a colour from the property a series names, so it follows the theme', () => {
    const custom = themeWith({ '--brand-checkout': '#ff0000' });
    const [dataset] = buildChartKitDatasets(
      input('bar', {
        theme: custom,
        data: { labels: ['A'], series: [{ label: 'S', colorVar: '--brand-checkout', data: [1] }] },
      }),
    );
    expect(dataset.backgroundColor).toBe('#ff0000');
  });

  it('reads --chart-kit-series-<key> for a keyed series', () => {
    const custom = themeWith({ '--chart-kit-series-checkout': '#00ff00' });
    const [dataset] = buildChartKitDatasets(
      input('bar', {
        theme: custom,
        data: { labels: ['A'], series: [{ label: 'S', key: 'checkout', data: [1] }] },
      }),
    );
    expect(dataset.backgroundColor).toBe('#00ff00');
  });

  it('falls back to the palette when the named property is not set', () => {
    const [dataset] = buildChartKitDatasets(
      input('bar', {
        data: { labels: ['A'], series: [{ label: 'S', key: 'missing', data: [1] }] },
      }),
    );
    expect(dataset.backgroundColor).toBe(CHART_KIT_PALETTE[0]);
  });

  it('puts a fixed colour ahead of both', () => {
    const custom = themeWith({ '--chart-kit-series-k': '#00ff00' });
    const [dataset] = buildChartKitDatasets(
      input('bar', {
        theme: custom,
        data: { labels: ['A'], series: [{ label: 'S', key: 'k', color: '#0000ff', data: [1] }] },
      }),
    );
    expect(dataset.backgroundColor).toBe('#0000ff');
  });
});

describe('doughnut and share options', () => {
  it('uses the default cutout, and the one it is given', () => {
    expect(buildChartKitOptions(input('doughnut')).cutout).toBe('62%');
    expect(buildChartKitOptions(input('doughnut', { cutout: '80%' })).cutout).toBe('80%');
  });

  it('leaves a pie solid unless a cutout is asked for', () => {
    expect(buildChartKitOptions(input('pie')).cutout).toBeUndefined();
    expect(buildChartKitOptions(input('pie', { cutout: 40 })).cutout).toBe(40);
  });

  it('appends the share to a tooltip when shares are on', () => {
    const options = buildChartKitOptions(
      input('pie', {
        showShare: true,
        locale: 'en-US',
        data: { labels: ['A', 'B'], series: [{ label: 'S', data: [75, 25] }] },
      }),
    );
    const tooltip = options.plugins['tooltip'] as {
      callbacks: { label: (item: unknown) => string };
    };
    expect(tooltip.callbacks.label({ datasetIndex: 0, dataIndex: 0, raw: 75 })).toBe('75 (75%)');
  });
});

describe('legend', () => {
  it('sits where it is told to', () => {
    const options = buildChartKitOptions(input('bar', { legendPosition: 'right' }));
    expect((options.plugins['legend'] as { position: string }).position).toBe('right');
  });

  it('reports a series toggle so the table can drop the same column', () => {
    const toggles: [string, number][] = [];
    const options = buildChartKitOptions(
      input('bar', { onLegendToggle: (kind, index) => toggles.push([kind, index]) }),
    );
    const legend = options.plugins['legend'] as {
      onClick: (e: unknown, item: unknown, api: unknown) => void;
    };

    legend.onClick(null, { datasetIndex: 1 }, { constructor: {} });
    expect(toggles).toEqual([['series', 1]]);
  });

  it('reports a radial toggle as a category, because its legend names slices', () => {
    const toggles: [string, number][] = [];
    const options = buildChartKitOptions(
      input('pie', { onLegendToggle: (kind, index) => toggles.push([kind, index]) }),
    );
    const legend = options.plugins['legend'] as {
      onClick: (e: unknown, item: unknown, api: unknown) => void;
    };

    legend.onClick(null, { index: 2 }, { constructor: {} });
    expect(toggles).toEqual([['category', 2]]);
  });

  it('still runs chart.js own toggle before reporting', () => {
    const calls: string[] = [];
    const options = buildChartKitOptions(
      input('bar', { onLegendToggle: () => calls.push('reported') }),
    );
    const legend = options.plugins['legend'] as {
      onClick: (e: unknown, item: unknown, api: unknown) => void;
    };

    legend.onClick(null, { datasetIndex: 0 }, {
      constructor: { defaults: { onClick: () => calls.push('chartjs') } },
    });
    expect(calls).toEqual(['chartjs', 'reported']);
  });

  it('carries hidden state onto the dataset, so a rebuild restores it', () => {
    const datasets = buildChartKitDatasets(
      input('bar', { hidden: { series: new Set([1]), categories: new Set<number>() } }),
    );
    expect(datasets[0].hidden).toBe(false);
    expect(datasets[1].hidden).toBe(true);
  });
});

describe('mixed chart draw order', () => {
  it('orders every dataset, whichever way round the series are declared', () => {
    // With the line declared first and no explicit order, both datasets tie
    // on chart.js's default and the tie is broken by position — which would
    // draw the bars over the line.
    const lineFirst: ChartKitData = {
      labels: ['Q1'],
      series: [
        { label: 'Margin %', type: 'line', data: [12] },
        { label: 'Revenue', data: [100] },
      ],
    };
    const datasets = buildChartKitDatasets(input('bar', { data: lineFirst }));
    expect(datasets[0].order).toBe(0);
    expect(datasets[1].order).toBe(1);
  });

  it('leaves order unset on a chart that is not mixed', () => {
    const datasets = buildChartKitDatasets(input('bar'));
    expect(datasets.every((dataset) => dataset.order === undefined)).toBe(true);
  });
});

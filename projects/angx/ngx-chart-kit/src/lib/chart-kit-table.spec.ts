import { describe, expect, it } from 'vitest';
import {
  buildChartKitTable,
  chartKitLabels,
  chartKitRowCount,
  chartKitSeriesTotal,
  chartKitTableToCsv,
  createDefaultValueFormat,
  toChartValue,
} from './chart-kit-table';
import type { ChartKitData } from './chart-kit.types';

const format = createDefaultValueFormat('en-US');

function table(data: ChartKitData, caption = 'Chart', categoryHeader = 'Category') {
  return buildChartKitTable({ data, caption, categoryHeader, format });
}

describe('toChartValue', () => {
  it('passes finite numbers through, zero and negatives included', () => {
    expect(toChartValue(0)).toBe(0);
    expect(toChartValue(-12.5)).toBe(-12.5);
  });

  it('treats everything that is not a finite number as absent', () => {
    // `undefined` is what a template binding holds while its data loads, and
    // NaN is what arithmetic on it produces. Both have to become a gap rather
    // than reaching chart.js, which draws NaN as nothing and says nothing.
    expect(toChartValue(undefined)).toBeNull();
    expect(toChartValue(null)).toBeNull();
    expect(toChartValue(Number.NaN)).toBeNull();
    expect(toChartValue(Number.POSITIVE_INFINITY)).toBeNull();
  });
});

describe('chartKitRowCount and chartKitLabels', () => {
  it('uses the label count when every series is aligned with it', () => {
    const data: ChartKitData = {
      labels: ['A', 'B', 'C'],
      series: [{ label: 'One', data: [1, 2, 3] }],
    };
    expect(chartKitRowCount(data)).toBe(3);
    expect(chartKitLabels(data)).toEqual(['A', 'B', 'C']);
  });

  it('synthesises labels for values that have none, so nothing is drawn unnamed', () => {
    const data: ChartKitData = {
      labels: ['A', 'B'],
      series: [{ label: 'One', data: [1, 2, 3, 4] }],
    };
    expect(chartKitRowCount(data)).toBe(4);
    expect(chartKitLabels(data)).toEqual(['A', 'B', 'Item 3', 'Item 4']);
  });

  it('replaces an empty label rather than rendering a blank row header', () => {
    const data: ChartKitData = {
      labels: ['A', '', 'C'],
      series: [{ label: 'One', data: [1, 2, 3] }],
    };
    expect(chartKitLabels(data)).toEqual(['A', 'Item 2', 'C']);
  });

  it('keeps the label count when labels outrun the data', () => {
    const data: ChartKitData = {
      labels: ['A', 'B', 'C'],
      series: [{ label: 'One', data: [1] }],
    };
    expect(chartKitRowCount(data)).toBe(3);
  });
});

describe('buildChartKitTable', () => {
  it('turns labels into rows and series into columns', () => {
    const result = table(
      {
        labels: ['Q1', 'Q2'],
        series: [
          { label: 'Revenue', data: [1000, 2000] },
          { label: 'Costs', data: [400, 900] },
        ],
      },
      'Revenue and costs',
      'Quarter',
    );

    expect(result.caption).toBe('Revenue and costs');
    expect(result.categoryHeader).toBe('Quarter');
    expect(result.seriesHeaders).toEqual(['Revenue', 'Costs']);
    expect(result.rows.map((row) => row.label)).toEqual(['Q1', 'Q2']);
    expect(result.rows[0].cells.map((cell) => cell.value)).toEqual([1000, 400]);
    expect(result.rows[1].cells.map((cell) => cell.value)).toEqual([2000, 900]);
  });

  it('formats every cell, so the table and the tooltip cannot disagree', () => {
    const result = table({
      labels: ['Q1'],
      series: [{ label: 'Revenue', data: [1234567] }],
    });
    expect(result.rows[0].cells[0].text).toBe('1,234,567');
  });

  it('says a missing value is missing, in words', () => {
    // A screen reader reads an empty cell as "blank", which does not
    // distinguish absent data from a broken table.
    const result = table({
      labels: ['Q1', 'Q2'],
      series: [{ label: 'Revenue', data: [100, null] }],
    });
    expect(result.rows[1].cells[0]).toEqual({ value: null, text: 'No data', seriesIndex: 0 });
  });

  it('fills cells a short series does not reach', () => {
    const result = table({
      labels: ['Q1', 'Q2', 'Q3'],
      series: [
        { label: 'Revenue', data: [100, 200, 300] },
        { label: 'Forecast', data: [110] },
      ],
    });
    expect(result.rows.map((row) => row.cells[1].value)).toEqual([110, null, null]);
    expect(result.rows[2].cells[1].text).toBe('No data');
  });

  it('describes a value that has no label of its own', () => {
    const result = table({
      labels: ['Q1'],
      series: [{ label: 'Revenue', data: [100, 200] }],
    });
    expect(result.rows).toHaveLength(2);
    expect(result.rows[1].label).toBe('Item 2');
    expect(result.rows[1].cells[0].value).toBe(200);
  });

  it('gives a formatter the position of the value, and its series key', () => {
    const seen: string[] = [];
    const result = buildChartKitTable({
      data: {
        labels: ['Q1', 'Q2'],
        series: [
          { label: 'Revenue', key: 'rev', data: [1, 2] },
          { label: 'Costs', data: [3, 4] },
        ],
      },
      caption: 'Chart',
      categoryHeader: 'Quarter',
      format: (value, context) => {
        seen.push(
          `${context.seriesKey ?? '-'}/${context.seriesLabel}/${context.label}/` +
            `${context.seriesIndex}:${context.pointIndex}`,
        );
        return `v${value}`;
      },
    });

    expect(seen).toEqual([
      'rev/Revenue/Q1/0:0',
      '-/Costs/Q1/1:0',
      'rev/Revenue/Q2/0:1',
      '-/Costs/Q2/1:1',
    ]);
    expect(result.rows[0].cells[1].text).toBe('v3');
  });

  it('produces a well-formed table for no series at all', () => {
    const result = table({ labels: ['Q1', 'Q2'], series: [] });
    expect(result.seriesHeaders).toEqual([]);
    expect(result.rows).toHaveLength(2);
    expect(result.rows[0].cells).toEqual([]);
  });

  it('produces an empty body for no data at all', () => {
    const result = table({ labels: [], series: [] });
    expect(result.rows).toEqual([]);
  });
});

describe('createDefaultValueFormat', () => {
  it('formats in the locale it was given', () => {
    const german = createDefaultValueFormat('de-DE');
    expect(german(1234.5, { seriesIndex: 0, pointIndex: 0, seriesLabel: 'x', label: 'y' })).toBe(
      '1.234,5',
    );
  });

  it('uses the empty text it was given for an absent value', () => {
    const custom = createDefaultValueFormat('en-US', 'not reported');
    expect(custom(null, { seriesIndex: 0, pointIndex: 0, seriesLabel: 'x', label: 'y' })).toBe(
      'not reported',
    );
  });
});

describe('buildChartKitTable with hidden series and categories', () => {
  const data: ChartKitData = {
    labels: ['Q1', 'Q2'],
    series: [
      { label: 'Revenue', data: [100, 200] },
      { label: 'Costs', data: [40, 90] },
      { label: 'Margin', data: [60, 110] },
    ],
  };

  function hiddenTable(series: number[] = [], categories: number[] = []) {
    return buildChartKitTable({
      data,
      caption: 'Chart',
      categoryHeader: 'Quarter',
      format,
      hidden: { series: new Set(series), categories: new Set(categories) },
    });
  }

  it('drops the column of a series hidden from the legend', () => {
    // A text equivalent that showed more than the picture would not be one.
    const result = hiddenTable([1]);
    expect(result.seriesHeaders).toEqual(['Revenue', 'Margin']);
    expect(result.rows[0].cells.map((cell) => cell.value)).toEqual([100, 60]);
  });

  it('keeps each column pointing at the series it came from', () => {
    // Without this, a click on the second visible column would report series
    // 1 — the hidden one — rather than series 2.
    const result = hiddenTable([1]);
    expect(result.seriesIndices).toEqual([0, 2]);
    expect(result.rows[0].cells.map((cell) => cell.seriesIndex)).toEqual([0, 2]);
  });

  it('drops the row of a category hidden from a pie legend, keeping its index', () => {
    const result = hiddenTable([], [0]);
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0].label).toBe('Q2');
    expect(result.rows[0].index).toBe(1);
  });

  it('shows everything when nothing is hidden', () => {
    expect(hiddenTable().seriesHeaders).toEqual(['Revenue', 'Costs', 'Margin']);
    expect(hiddenTable().rows).toHaveLength(2);
  });
});

describe('shares', () => {
  const traffic: ChartKitData = {
    labels: ['Organic', 'Direct', 'Paid'],
    series: [{ label: 'Sessions', data: [50, 30, 20] }],
  };

  it('appends each value share of its series total', () => {
    const result = buildChartKitTable({
      data: traffic,
      caption: 'Traffic',
      categoryHeader: 'Source',
      format,
      showShare: true,
      locale: 'en-US',
    });
    expect(result.rows.map((row) => row.cells[0].text)).toEqual([
      '50 (50%)',
      '30 (30%)',
      '20 (20%)',
    ]);
    expect(result.rows[0].cells[0].share).toBeCloseTo(0.5, 5);
  });

  it('leaves a missing value alone rather than calling it 0%', () => {
    const result = buildChartKitTable({
      data: { labels: ['A', 'B'], series: [{ label: 'S', data: [10, null] }] },
      caption: 'Chart',
      categoryHeader: 'Category',
      format,
      showShare: true,
    });
    expect(result.rows[1].cells[0].text).toBe('No data');
  });

  it('sums absolute values, so a mixed-sign series has no negative shares', () => {
    expect(
      chartKitSeriesTotal({ labels: ['A', 'B'], series: [{ label: 'S', data: [10, -10] }] }, 0),
    ).toBe(20);
  });

  it('does not divide by a zero total', () => {
    const result = buildChartKitTable({
      data: { labels: ['A'], series: [{ label: 'S', data: [0] }] },
      caption: 'Chart',
      categoryHeader: 'Category',
      format,
      showShare: true,
    });
    expect(result.rows[0].cells[0].text).toBe('0');
  });
});

describe('chartKitTableToCsv', () => {
  it('writes raw numbers, not formatted text', () => {
    // "$1,234,567" is not a number to a spreadsheet.
    const csv = chartKitTableToCsv(
      buildChartKitTable({
        data: { labels: ['Q1'], series: [{ label: 'Revenue', data: [1234567] }] },
        caption: 'Chart',
        categoryHeader: 'Quarter',
        format: () => '$1,234,567',
      }),
    );
    expect(csv).toBe('Quarter,Revenue\r\nQ1,1234567');
  });

  it('writes an empty field for a missing value', () => {
    const csv = chartKitTableToCsv(
      buildChartKitTable({
        data: { labels: ['Q1'], series: [{ label: 'Revenue', data: [null] }] },
        caption: 'Chart',
        categoryHeader: 'Quarter',
        format,
      }),
    );
    expect(csv).toBe('Quarter,Revenue\r\nQ1,');
  });

  it('quotes and escapes fields that would otherwise break the row', () => {
    const csv = chartKitTableToCsv(
      buildChartKitTable({
        data: { labels: ['A, "B"'], series: [{ label: 'Rev\nenue', data: [1] }] },
        caption: 'Chart',
        categoryHeader: 'Quarter',
        format,
      }),
    );
    expect(csv).toContain('"A, ""B"""');
    expect(csv).toContain('"Rev\nenue"');
  });
});

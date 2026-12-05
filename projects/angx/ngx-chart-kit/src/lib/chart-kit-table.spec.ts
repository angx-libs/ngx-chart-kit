import { describe, expect, it } from 'vitest';
import {
  buildChartKitTable,
  chartKitLabels,
  chartKitRowCount,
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
    expect(result.rows[1].cells[0]).toEqual({ value: null, text: 'No data' });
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

  it('gives a formatter the position of the value, not just the value', () => {
    const seen: string[] = [];
    const result = buildChartKitTable({
      data: {
        labels: ['Q1', 'Q2'],
        series: [
          { label: 'Revenue', data: [1, 2] },
          { label: 'Costs', data: [3, 4] },
        ],
      },
      caption: 'Chart',
      categoryHeader: 'Quarter',
      format: (value, context) => {
        seen.push(`${context.seriesLabel}/${context.label}/${context.seriesIndex}:${context.pointIndex}`);
        return `v${value}`;
      },
    });

    expect(seen).toEqual([
      'Revenue/Q1/0:0',
      'Costs/Q1/1:0',
      'Revenue/Q2/0:1',
      'Costs/Q2/1:1',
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

import { beforeEach, describe, expect, it } from 'vitest';
import { PLATFORM_ID, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { NgxChartKitComponent } from './ngx-chart-kit.component';
import type { ChartKitData } from './chart-kit.types';

const data: ChartKitData = {
  labels: ['Q1', 'Q2', 'Q3'],
  series: [
    { label: 'Revenue', data: [100, 200, null] },
    { label: 'Costs', data: [40, 90, 120] },
  ],
};

/**
 * Creates the component on a given platform. `'server'` is the interesting
 * case: the component has to render its whole text equivalent without touching
 * `document`, `window` or a canvas, which is what makes it safe to import in a
 * server-rendered route.
 */
function render(platform: 'server' | 'browser') {
  TestBed.configureTestingModule({
    providers: [provideZonelessChangeDetection(), { provide: PLATFORM_ID, useValue: platform }],
  });

  const fixture = TestBed.createComponent(NgxChartKitComponent);
  fixture.componentRef.setInput('data', data);
  fixture.componentRef.setInput('caption', 'Revenue and costs');
  fixture.componentRef.setInput('categoryHeader', 'Quarter');
  fixture.detectChanges();
  return fixture;
}

function textOf(element: Element | null): string {
  return (element?.textContent ?? '').replace(/\s+/g, ' ').trim();
}

/** A row read cell by cell: `textContent` on a `<tr>` runs the cells together. */
function rowText(row: Element): string[] {
  return [...row.querySelectorAll('th, td')].map((cell) => textOf(cell));
}

describe('NgxChartKitComponent on the server', () => {
  beforeEach(() => TestBed.resetTestingModule());

  it('renders no canvas', () => {
    const host = render('server').nativeElement as HTMLElement;
    expect(host.querySelector('canvas')).toBeNull();
  });

  it('renders the full data table anyway', () => {
    const host = render('server').nativeElement as HTMLElement;

    expect(textOf(host.querySelector('caption'))).toBe('Revenue and costs');
    expect([...host.querySelectorAll('thead th')].map((cell) => textOf(cell))).toEqual([
      'Quarter',
      'Revenue',
      'Costs',
    ]);

    const rows = [...host.querySelectorAll('tbody tr')];
    expect(rows).toHaveLength(3);
    expect(rowText(rows[0])).toEqual(['Q1', '100', '40']);
    // The missing value is described rather than left blank.
    expect(rowText(rows[2])).toEqual(['Q3', 'No data', '120']);
  });

  it('marks up the table so a screen reader can navigate it', () => {
    const host = render('server').nativeElement as HTMLElement;
    const columnHeaders = [...host.querySelectorAll('thead th')];
    const rowHeader = host.querySelector('tbody th');

    expect(columnHeaders.every((cell) => cell.getAttribute('scope') === 'col')).toBe(true);
    expect(rowHeader?.getAttribute('scope')).toBe('row');
    expect(host.querySelector('caption')).not.toBeNull();
  });
});

describe('NgxChartKitComponent in a browser', () => {
  beforeEach(() => TestBed.resetTestingModule());

  it('renders the canvas as a named image', () => {
    const host = render('browser').nativeElement as HTMLElement;
    const canvas = host.querySelector('canvas');

    expect(canvas).not.toBeNull();
    expect(canvas?.getAttribute('role')).toBe('img');
    // The name says what the chart is and that a table follows it, because
    // "Revenue and costs" alone does not tell a reader there is more to read.
    expect(canvas?.getAttribute('aria-label')).toContain('Revenue and costs');
    expect(canvas?.getAttribute('aria-label')).toContain('bar chart');
  });

  it('keeps the table in the accessibility tree while hiding it from sight', () => {
    const host = render('browser').nativeElement as HTMLElement;
    const wrapper = host.querySelector('.chart-kit__data');

    // Clipped, not display:none — the latter would remove it from the
    // accessibility tree too, which is the mistake this class exists to avoid.
    expect(wrapper?.classList.contains('chart-kit__data--hidden')).toBe(true);
    expect(host.querySelectorAll('tbody tr')).toHaveLength(3);
  });

  it('shows the table on screen when asked', () => {
    const fixture = render('browser');
    fixture.componentRef.setInput('dataTable', 'visible');
    fixture.detectChanges();

    const wrapper = (fixture.nativeElement as HTMLElement).querySelector('.chart-kit__data');
    expect(wrapper?.classList.contains('chart-kit__data--hidden')).toBe(false);
  });

  it('rebuilds the table when the data changes', () => {
    const fixture = render('browser');
    fixture.componentRef.setInput('data', {
      labels: ['Jan', 'Feb'],
      series: [{ label: 'Signups', data: [12, 15] }],
    } satisfies ChartKitData);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect([...host.querySelectorAll('thead th')].map((cell) => textOf(cell))).toEqual([
      'Quarter',
      'Signups',
    ]);
    expect([...host.querySelectorAll('tbody tr')].map(rowText)).toEqual([
      ['Jan', '12'],
      ['Feb', '15'],
    ]);
  });

  it('links a description to the canvas', () => {
    const fixture = render('browser');
    fixture.componentRef.setInput('description', 'Quarterly figures, in thousands.');
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const describedBy = host.querySelector('canvas')?.getAttribute('aria-describedby');
    expect(describedBy).toBeTruthy();
    expect(textOf(host.querySelector(`#${describedBy}`))).toBe('Quarterly figures, in thousands.');
  });

  it('does not reference a description that was not given', () => {
    const host = render('browser').nativeElement as HTMLElement;
    expect(host.querySelector('canvas')?.getAttribute('aria-describedby')).toBeNull();
  });

  it('formats values with a custom formatter', () => {
    const fixture = render('browser');
    fixture.componentRef.setInput('valueFormat', (value: number | null) =>
      value === null ? '—' : `$${value}k`,
    );
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(rowText(host.querySelectorAll('tbody tr')[0])).toEqual(['Q1', '$100k', '$40k']);
  });

  it('falls back to the default height for a binding that has not loaded', () => {
    const fixture = render('browser');
    fixture.componentRef.setInput('height', undefined);
    fixture.detectChanges();

    const wrapper = (fixture.nativeElement as HTMLElement).querySelector(
      '.chart-kit__canvas',
    ) as HTMLElement;
    expect(wrapper.style.height).toBe('320px');
  });
});

describe('NgxChartKitComponent states and extras', () => {
  beforeEach(() => TestBed.resetTestingModule());

  it('shows the empty state when every value is missing', () => {
    const fixture = render('browser');
    fixture.componentRef.setInput('data', {
      labels: ['A', 'B'],
      series: [{ label: 'S', data: [null, undefined] }],
    } satisfies ChartKitData);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(textOf(host.querySelector('.chart-kit__state'))).toBe('No data to display');
    // The table is still there: a reader should see the empty row headers.
    expect(host.querySelectorAll('tbody tr')).toHaveLength(2);
  });

  it('shows the empty state for no series at all', () => {
    const fixture = render('browser');
    fixture.componentRef.setInput('data', { labels: [], series: [] } satisfies ChartKitData);
    fixture.detectChanges();
    expect(
      textOf((fixture.nativeElement as HTMLElement).querySelector('.chart-kit__state')),
    ).toBe('No data to display');
  });

  it('shows the loading state, announced politely', () => {
    const fixture = render('browser');
    fixture.componentRef.setInput('loading', true);
    fixture.detectChanges();

    const state = (fixture.nativeElement as HTMLElement).querySelector('.chart-kit__state');
    expect(state?.getAttribute('role')).toBe('status');
    expect(textOf(state)).toBe('Loading chart…');
  });

  it('renders table values as buttons when selectable', () => {
    const fixture = render('browser');
    fixture.componentRef.setInput('selectable', true);
    fixture.componentRef.setInput('dataTable', 'visible');
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const buttons = host.querySelectorAll('tbody button');
    // A real button, so Enter and Space work without reimplementing them.
    expect(buttons).toHaveLength(6);
    expect(buttons[0].getAttribute('type')).toBe('button');
  });

  it('reports the right point when a table value is activated', () => {
    const fixture = render('browser');
    const selected: unknown[] = [];
    fixture.componentInstance.pointSelect.subscribe((point) => selected.push(point));
    fixture.componentRef.setInput('selectable', true);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    // Row 2 ("Q2"), second column ("Costs") — value 90.
    const buttons = [...host.querySelectorAll('tbody button')] as HTMLButtonElement[];
    buttons[3].click();

    expect(selected).toEqual([
      {
        seriesIndex: 1,
        pointIndex: 1,
        seriesLabel: 'Costs',
        seriesKey: undefined,
        label: 'Q2',
        value: 90,
      },
    ]);
  });

  it('accepts a CSS length for the height', () => {
    const fixture = render('browser');
    fixture.componentRef.setInput('height', '60vh');
    fixture.detectChanges();

    const wrapper = (fixture.nativeElement as HTMLElement).querySelector(
      '.chart-kit__canvas',
    ) as HTMLElement;
    expect(wrapper.style.height).toBe('60vh');
  });

  it('drops the fixed height when an aspect ratio governs', () => {
    const fixture = render('browser');
    fixture.componentRef.setInput('aspectRatio', '16 / 9');
    fixture.detectChanges();

    const wrapper = (fixture.nativeElement as HTMLElement).querySelector(
      '.chart-kit__canvas',
    ) as HTMLElement;
    expect(wrapper.style.height).toBe('');
    expect(wrapper.style.aspectRatio).toBe('16 / 9');
  });

  it('exports CSV with raw numbers, on the server too', () => {
    // Built from the table model rather than the canvas, so it does not need
    // a chart to have been drawn.
    const fixture = render('server');
    expect(fixture.componentInstance.toCsv()).toBe(
      'Quarter,Revenue,Costs\r\nQ1,100,40\r\nQ2,200,90\r\nQ3,,120',
    );
  });

  it('returns no image before a chart has been drawn', () => {
    expect(render('server').componentInstance.toImage()).toBeNull();
  });

  it('appends shares to the table when asked', () => {
    const fixture = render('browser');
    fixture.componentRef.setInput('data', {
      labels: ['A', 'B'],
      series: [{ label: 'S', data: [75, 25] }],
    } satisfies ChartKitData);
    fixture.componentRef.setInput('showShare', true);
    fixture.componentRef.setInput('locale', 'en-US');
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(rowText(host.querySelectorAll('tbody tr')[0])).toEqual(['A', '75 (75%)']);
  });

  it('reformats when the locale signal changes mid-visit', () => {
    const fixture = render('browser');
    fixture.componentRef.setInput('locale', 'de-DE');
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(rowText(host.querySelectorAll('tbody tr')[1])).toEqual(['Q2', '200', '90']);

    fixture.componentRef.setInput('data', {
      labels: ['Q1'],
      series: [{ label: 'Revenue', data: [1234.5] }],
    } satisfies ChartKitData);
    fixture.detectChanges();
    expect(rowText(host.querySelectorAll('tbody tr')[0])).toEqual(['Q1', '1.234,5']);
  });
});

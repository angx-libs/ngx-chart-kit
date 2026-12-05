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

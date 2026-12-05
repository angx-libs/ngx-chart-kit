import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import {
  CHART_KIT_PALETTE,
  NgxChartKitComponent,
  type ChartKitAxisFormat,
  type ChartKitData,
  type ChartKitPoint,
  type ChartKitTableMode,
  type ChartKitType,
  type ChartKitValueFormat,
} from '@angx/ngx-chart-kit';
import { DashboardPanelsComponent } from './dashboard-panels.component';

/** Every form the library exposes, with the caption each card shows. */
const GALLERY: readonly { type: ChartKitType; caption: string; description: string }[] = [
  {
    type: 'bar',
    caption: 'Weekly active users by plan',
    description: 'Active users in each plan tier over the last six weeks.',
  },
  {
    type: 'hbar',
    caption: 'Support tickets by category',
    description: 'Tickets opened last month, grouped by the area they were raised against.',
  },
  {
    type: 'line',
    caption: 'API response time',
    description: 'Median and 95th-percentile API response time, in milliseconds.',
  },
  {
    type: 'area',
    caption: 'Storage used by region',
    description: 'Stacked storage consumption per region, in terabytes.',
  },
  {
    type: 'pie',
    caption: 'Traffic by source',
    description: 'Share of sessions by acquisition channel.',
  },
  {
    type: 'doughnut',
    caption: 'Spend by environment',
    description: 'Monthly infrastructure spend split across environments.',
  },
  {
    type: 'radar',
    caption: 'Service scorecard',
    description: 'Two services scored against the same six operational criteria.',
  },
];

const WEEKS = ['Wk 1', 'Wk 2', 'Wk 3', 'Wk 4', 'Wk 5', 'Wk 6'];

/** Data per form. Each one is a plausible shape, not just three numbers. */
const DATA: Record<ChartKitType, ChartKitData> = {
  bar: {
    labels: WEEKS,
    series: [
      { label: 'Free', key: 'free', data: [820, 905, 960, 1040, 1115, 1180] },
      { label: 'Pro', key: 'pro', data: [310, 348, 372, 401, 437, 468] },
      { label: 'Enterprise', key: 'enterprise', data: [62, 66, 71, 74, 80, 86] },
    ],
  },
  hbar: {
    labels: ['Billing', 'Onboarding', 'API', 'Exports', 'Permissions', 'Other'],
    series: [{ label: 'Tickets', data: [142, 98, 76, 54, 31, 22] }],
  },
  line: {
    labels: WEEKS,
    series: [
      { label: 'p50', data: [112, 108, 121, 99, 94, 91] },
      // A deliberate gap: the table says "No data", and the line breaks
      // rather than drawing straight through it.
      { label: 'p95', data: [410, 388, 455, null, 362, 341] },
    ],
  },
  area: {
    labels: WEEKS,
    series: [
      { label: 'eu-west', data: [12.4, 13.1, 14.0, 15.2, 16.1, 17.4] },
      { label: 'us-east', data: [18.9, 19.4, 20.8, 21.1, 22.6, 24.0] },
      { label: 'ap-south', data: [4.2, 4.8, 5.3, 6.0, 6.9, 7.6] },
    ],
  },
  pie: {
    labels: ['Organic', 'Direct', 'Referral', 'Email', 'Paid'],
    series: [{ label: 'Sessions', data: [41200, 28600, 12400, 9100, 6300] }],
  },
  doughnut: {
    labels: ['Production', 'Staging', 'Preview', 'CI'],
    series: [{ label: 'Spend', data: [18400, 4200, 1800, 2600] }],
  },
  radar: {
    labels: ['Latency', 'Uptime', 'Coverage', 'Docs', 'Alerting', 'Cost'],
    series: [
      { label: 'checkout-api', key: 'checkout', data: [82, 97, 74, 61, 88, 70] },
      { label: 'search-api', key: 'search', data: [69, 92, 86, 78, 64, 85] },
    ],
  },
};

/** The first column's header for each form's table. */
const CATEGORY_HEADER: Record<ChartKitType, string> = {
  bar: 'Week',
  hbar: 'Category',
  line: 'Week',
  area: 'Week',
  pie: 'Source',
  doughnut: 'Environment',
  radar: 'Criterion',
};

/** A mixed chart with two value axes — money left, a rate right. */
const MIXED: ChartKitData = {
  labels: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun'],
  series: [
    { label: 'New revenue', key: 'new', stack: 'revenue', data: [82000, 91000, 88000, 104000, 112000, 126000] },
    { label: 'Expansion', key: 'expansion', stack: 'revenue', data: [21000, 24000, 29000, 31000, 36000, 42000] },
    {
      label: 'Gross margin',
      key: 'margin',
      type: 'line',
      axis: 'right',
      style: { tension: 0, pointRadius: 4 },
      data: [71, 72, 70, 74, 76, 78],
    },
  ],
};

@Component({
  selector: 'app-root',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgxChartKitComponent, DashboardPanelsComponent],
  templateUrl: './app.component.html',
  styleUrl: './app.component.css',
})
export class AppComponent {
  readonly gallery = GALLERY;
  readonly palette = CHART_KIT_PALETTE;
  readonly mixed = MIXED;

  private readonly mixedChart = viewChild<NgxChartKitComponent>('mixedChart');

  /** `'light'` or `'dark'`, mirrored onto `<html data-bs-theme>`. */
  readonly theme = signal<'light' | 'dark'>('light');

  /** Whether the gallery shows each chart's data table on screen. */
  readonly tableMode = signal<ChartKitTableMode>('hidden');

  /** The most recent point a reader clicked, shown under the gallery. */
  readonly selected = signal<ChartKitPoint | null>(null);

  /** Whether the live chart is currently ticking. */
  readonly streaming = signal(true);

  /** Shown after an export, so the demo proves it produced something. */
  readonly exported = signal('');

  /** The live chart's data, replaced on every tick. */
  readonly liveData = signal<ChartKitData>({
    labels: Array.from({ length: 12 }, (_, index) => `t-${11 - index}`),
    series: [{ label: 'Requests / s', data: Array.from({ length: 12 }, () => 420) }],
  });

  readonly selectedText = computed(() => {
    const point = this.selected();
    if (!point) {
      return 'Click any point — or tab to a value in a data table — to read it here.';
    }
    const value = point.value === null ? 'no data' : point.value.toLocaleString();
    const key = point.seriesKey ? ` [${point.seriesKey}]` : '';
    return `${point.seriesLabel}${key} — ${point.label}: ${value}`;
  });

  /** Formats the doughnut's values as money, in both table and tooltip. */
  readonly spendFormat: ChartKitValueFormat = (value) =>
    value === null ? 'No data' : `$${value.toLocaleString()}`;

  /** Money in full in the table; compact on the axis, where there is no room. */
  readonly revenueFormat: ChartKitValueFormat = (value, context) =>
    value === null
      ? 'No data'
      : context.seriesKey === 'margin'
        ? `${value}%`
        : `$${value.toLocaleString()}`;

  readonly revenueAxisFormat: ChartKitAxisFormat = (value, axis) =>
    axis === 'right'
      ? `${value}%`
      : `$${value.toLocaleString(undefined, { notation: 'compact', maximumFractionDigits: 1 })}`;

  constructor() {
    const timer = setInterval(() => {
      if (!this.streaming()) {
        return;
      }
      this.liveData.update((current) => {
        const series = current.series[0];
        const previous = series.data[series.data.length - 1];
        const base = typeof previous === 'number' ? previous : 420;
        const next = Math.max(80, Math.round(base + (Math.random() - 0.48) * 90));
        return {
          labels: current.labels,
          series: [{ label: series.label, data: [...series.data.slice(1), next] }],
        };
      });
    }, 1200);

    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  dataFor(type: ChartKitType): ChartKitData {
    return DATA[type];
  }

  categoryHeaderFor(type: ChartKitType): string {
    return CATEGORY_HEADER[type];
  }

  isStacked(type: ChartKitType): boolean {
    return type === 'area';
  }

  isSpend(type: ChartKitType): boolean {
    return type === 'doughnut';
  }

  isShare(type: ChartKitType): boolean {
    return type === 'pie';
  }

  toggleTheme(): void {
    const next = this.theme() === 'light' ? 'dark' : 'light';
    this.theme.set(next);
    // The only thing the toggle does — and it uses Bootstrap's attribute
    // rather than the library's own, to show that the default watch list
    // covers the conventions people actually use. Every chart on the page
    // notices, re-reads the custom properties and redraws.
    document.documentElement.setAttribute('data-bs-theme', next);
  }

  toggleTables(): void {
    this.tableMode.update((mode) => (mode === 'hidden' ? 'visible' : 'hidden'));
  }

  toggleStreaming(): void {
    this.streaming.update((streaming) => !streaming);
  }

  onPointSelect(point: ChartKitPoint): void {
    this.selected.set(point);
  }

  exportCsv(): void {
    const csv = this.mixedChart()?.toCsv() ?? '';
    this.exported.set(csv.split('\r\n').slice(0, 3).join('  ·  '));
  }

  exportImage(): void {
    const image = this.mixedChart()?.toImage() ?? '';
    this.exported.set(image ? `PNG data URL, ${image.length.toLocaleString()} characters` : 'none');
  }
}

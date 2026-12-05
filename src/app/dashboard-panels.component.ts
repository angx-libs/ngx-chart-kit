import { ChangeDetectionStrategy, Component, computed } from '@angular/core';
import {
  NgxChartKitComponent,
  chartKitSeriesTotal,
  formatShare,
  type ChartKitAxisFormat,
  type ChartKitData,
  type ChartKitValueFormat,
} from '@angx/ngx-chart-kit';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Invented figures for a service desk. Nobody's data, and shaped so every
 * panel has something to draw. */
const CASES: ChartKitData = {
  labels: MONTHS,
  series: [
    { label: 'Support', key: 'support', data: [7, 8, 6, 9, 10, 8, 7, 9, 11, 10, 12, 13] },
    { label: 'Onboarding', key: 'onboarding', data: [2, 3, 2, 3, 4, 3, 2, 3, 4, 4, 5, 5] },
    { label: 'Maintenance', key: 'maintenance', data: [2, 2, 1, 2, 3, 2, 2, 3, 3, 3, 4, 4] },
    { label: 'Consulting', key: 'consulting', data: [1, 1, 2, 1, 2, 1, 1, 2, 2, 2, 3, 2] },
    { label: 'Training', key: 'training', data: [0, 1, 0, 1, 1, 1, 0, 1, 2, 1, 2, 1] },
  ],
};

const PAYMENTS: ChartKitData = {
  labels: MONTHS,
  series: [
    {
      label: 'Payments',
      key: 'payments',
      data: [4800, 5200, 4400, 6100, 7300, 6200, 5100, 6800, 8600, 7400, 9200, 9800],
    },
  ],
};

@Component({
  selector: 'app-dashboard-panels',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgxChartKitComponent],
  template: `
    <section class="card">
      <div class="tiles">
        <div>
          <span class="tile__label">LAST 12 MONTHS</span>
          <strong class="tile__value">{{ total }}</strong>
          <span class="tile__foot">avg/month {{ average }}</span>
        </div>
        <div>
          <span class="tile__label">PAYMENTS, 12 MONTHS</span>
          <strong class="tile__value">{{ paymentsTotal }}</strong>
        </div>
        <div>
          <span class="tile__label">BUSIEST MONTH</span>
          <strong class="tile__value tile__value--serif">{{ busiest.month }}</strong>
          <span class="tile__foot">{{ busiest.count }}</span>
        </div>
      </div>
    </section>

    <div class="pair">
      <section class="card">
        <h3>CASES OPENED PER MONTH</h3>
        <chart-kit
          type="bar"
          [data]="cases"
          caption="Cases opened per month"
          categoryHeader="Month"
          [stacked]="true"
          [seriesStyle]="{ barRadius: 3, barWidth: 0.55 }"
          [axisStep]="4"
          [height]="260"
        />
      </section>

      <section class="card">
        <h3>PAYMENTS PER MONTH</h3>
        <chart-kit
          type="area"
          [data]="payments"
          caption="Payments per month"
          categoryHeader="Month"
          [legend]="false"
          [seriesStyle]="{ fillOpacity: 0.1 }"
          [axisMax]="10000"
          [axisStep]="2000"
          [valueFormat]="money"
          [axisFormat]="moneyAxis"
          [height]="260"
        />
      </section>
    </div>

    <section class="card">
      <h3>SERVICE MIX</h3>
      <!--
        A pill, not a chart with an axis: the figures live in the legend
        underneath, so a second copy as tick labels would be noise. The axis
        maximum is the stack total, which is what makes the bar fill the card
        instead of stopping at whatever round number the scale would choose.
      -->
      <chart-kit
        type="hbar"
        [data]="mix"
        caption="Service mix over the last twelve months"
        categoryHeader="Period"
        [stacked]="true"
        axes="none"
        [legend]="false"
        [axisMin]="0"
        [axisMax]="mixTotal()"
        [showShare]="true"
        [seriesStyle]="{ barRadius: 6, barWidth: 1, barThickness: 12, barEnds: 'both' }"
        [height]="28"
      />
      <!--
        The legend is ours rather than chart.js's, because chart.js draws
        series labels and nothing else, and this one carries each share. The
        shares come from the library's own helpers, so they cannot drift from
        what the chart and its table report.
      -->
      <ul class="legend">
        @for (entry of mixLegend(); track entry.label) {
          <li>
            <span class="dot" [style.background]="entry.color"></span>
            {{ entry.label }} <strong>{{ entry.share }}</strong>
          </li>
        }
      </ul>
    </section>
  `,
  styles: `
    :host {
      display: block;
      font: 14px/1.5 system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
      color: #1b2a3d;

      --chart-kit-series-support: #0f9b8e;
      --chart-kit-series-onboarding: #a435f0;
      --chart-kit-series-maintenance: #b4690e;
      --chart-kit-series-consulting: #3b82d6;
      --chart-kit-series-training: #0b6e63;
      --chart-kit-series-payments: #0f9b8e;
      --chart-kit-grid: rgb(27 42 61 / 0.07);
      --chart-kit-muted: #7a8696;
    }

    .card {
      margin-bottom: 1rem;
      padding: 1.25rem 1.4rem;
      border: 1px solid #e8ecf1;
      border-radius: 12px;
      background: #fff;
    }

    .pair {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 1rem;
    }

    h3 {
      margin: 0 0 1rem;
      font-size: 0.72rem;
      font-weight: 700;
      letter-spacing: 0.07em;
      color: #7a8696;
    }

    .tiles {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 2rem;
    }

    .tile__label {
      display: block;
      margin-bottom: 0.35rem;
      font-size: 0.7rem;
      font-weight: 600;
      letter-spacing: 0.07em;
      color: #7a8696;
    }

    .tile__value {
      display: block;
      font-size: 1.9rem;
      font-weight: 400;
      line-height: 1.1;
    }

    .tile__value--serif {
      font-family: Georgia, 'Times New Roman', serif;
    }

    .tile__foot {
      display: block;
      margin-top: 0.15rem;
      font-size: 0.78rem;
      color: #7a8696;
    }

    .legend {
      display: flex;
      flex-wrap: wrap;
      gap: 0.4rem 1.5rem;
      margin: 0.9rem 0 0;
      padding: 0;
      list-style: none;
      font-size: 0.85rem;
    }

    .legend li {
      display: flex;
      align-items: center;
      gap: 0.45rem;
    }

    .legend strong {
      font-weight: 700;
    }

    .dot {
      width: 0.6rem;
      height: 0.6rem;
      border-radius: 50%;
    }

    @media (max-width: 760px) {
      .pair {
        grid-template-columns: 1fr;
      }
    }
  `,
})
export class DashboardPanelsComponent {
  readonly cases = CASES;
  readonly payments = PAYMENTS;

  /** The mix bar is the same data, summed over the year into one row. */
  readonly mix: ChartKitData = {
    labels: ['Last 12 months'],
    series: CASES.series.map((series) => ({
      label: series.label,
      key: series.key,
      data: [series.data.reduce<number>((sum, value) => sum + (value ?? 0), 0)],
    })),
  };

  readonly mixTotal = computed(() =>
    this.mix.series.reduce((sum, _series, index) => sum + chartKitSeriesTotal(this.mix, index), 0),
  );

  private readonly colors: Record<string, string> = {
    support: '#0f9b8e',
    onboarding: '#a435f0',
    maintenance: '#b4690e',
    consulting: '#3b82d6',
    training: '#0b6e63',
  };

  readonly mixLegend = computed(() => {
    const total = this.mixTotal();
    return this.mix.series.map((series, index) => ({
      label: series.label,
      color: this.colors[series.key ?? ''] ?? '#7a8696',
      share: formatShare(total === 0 ? 0 : chartKitSeriesTotal(this.mix, index) / total),
    }));
  });

  readonly total = CASES.series.reduce(
    (sum, series) => sum + series.data.reduce<number>((inner, value) => inner + (value ?? 0), 0),
    0,
  );

  readonly average = Math.round(this.total / 12);

  readonly paymentsTotal = `$${PAYMENTS.series[0].data
    .reduce<number>((sum, value) => sum + (value ?? 0), 0)
    .toLocaleString()}`;

  readonly busiest = MONTHS.map((month, index) => ({
    month,
    count: CASES.series.reduce((sum, series) => sum + (series.data[index] ?? 0), 0),
  })).reduce((best, entry) => (entry.count > best.count ? entry : best));

  readonly money: ChartKitValueFormat = (value) =>
    value === null ? 'No data' : `$${value.toLocaleString()}`;

  readonly moneyAxis: ChartKitAxisFormat = (value) => `$${value.toLocaleString()}`;
}

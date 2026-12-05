import { isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  PLATFORM_ID,
  booleanAttribute,
  computed,
  effect,
  inject,
  input,
  numberAttribute,
  output,
  signal,
  viewChild,
} from '@angular/core';
import type { Chart } from 'chart.js';
import { loadChartJs } from './chart-js-loader';
import {
  applyChartKitData,
  chartKitFormsUsed,
  chartKitInstanceKey,
  toChartConfiguration,
  type ChartKitRenderInput,
  type ChartKitUpdatable,
} from './chart-kit-config';
import {
  buildChartKitTable,
  chartKitTableToCsv,
  createDefaultValueFormat,
  toChartValue,
} from './chart-kit-table';
import type { ChartKitHidden } from './chart-kit.types';
import { readChartKitTheme, type ChartKitStyleSource } from './chart-kit-theme';
import { CHART_KIT_THEME_ATTRIBUTES, CHART_KIT_WATCH_STYLESHEETS } from './chart-kit-tokens';
import type {
  ChartKitAxes,
  ChartKitAxisFormat,
  ChartKitCategoryFormat,
  ChartKitData,
  ChartKitLegendPosition,
  ChartKitPoint,
  ChartKitSeriesStyle,
  ChartKitTableMode,
  ChartKitType,
  ChartKitValueFormat,
} from './chart-kit.types';

/** How each form is named in the chart's accessible name. */
const TYPE_NAMES: Record<ChartKitType, string> = {
  bar: 'bar chart',
  hbar: 'horizontal bar chart',
  line: 'line chart',
  area: 'area chart',
  pie: 'pie chart',
  doughnut: 'doughnut chart',
  radar: 'radar chart',
};

/** Default height of the drawing area, in CSS pixels. */
const DEFAULT_HEIGHT = 320;

/** Suffixes the generated element ids, so two charts never share one. */
let instanceCounter = 0;

/**
 * An accessible, lazily-loaded, CSS-themed chart.
 *
 * Four things distinguish it from a thin chart.js wrapper, and they are worth
 * stating because they are the reason to use it:
 *
 * 1. Every chart renders a real `<table>` of the same data, visually hidden by
 *    default. A `<canvas>` is a bitmap: assistive technology can see nothing
 *    in it, so a chart without a text equivalent is a chart some readers
 *    cannot read at all. Because the table is derived from the same input the
 *    canvas draws, it cannot go stale.
 * 2. Inputs are signals. Changing one recomputes the configuration and hands
 *    it to chart.js's `update()`, keeping the same chart instance.
 * 3. chart.js is imported dynamically on first draw, so it never lands in the
 *    initial bundle, and every `document` / `window` / canvas touch is behind
 *    `isPlatformBrowser`, so the component server-renders its table and
 *    attaches the canvas only in a browser.
 * 4. Colours come from CSS custom properties on the host, read at draw time. A
 *    consumer's dark-mode switch recolours the chart with no input rebound.
 */
@Component({
  selector: 'chart-kit',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (isBrowser) {
      <div
        class="chart-kit__canvas"
        [style.height]="canvasHeight()"
        [style.aspect-ratio]="aspectRatio() || null"
      >
        <canvas
          #canvas
          role="img"
          [attr.aria-label]="accessibleName()"
          [attr.aria-describedby]="description() ? descriptionId : null"
          [class.chart-kit__canvas--idle]="loading() || isEmpty()"
        ></canvas>

        @if (centreSlotVisible()) {
          <div class="chart-kit__centre" aria-hidden="true">
            <ng-content select="[chartKitCentre]" />
          </div>
        }

        @if (loading()) {
          <div class="chart-kit__state" role="status">
            <ng-content select="[chartKitLoading]">
              <span class="chart-kit__state-text">{{ loadingText() }}</span>
            </ng-content>
          </div>
        } @else if (isEmpty()) {
          <div class="chart-kit__state">
            <ng-content select="[chartKitEmpty]">
              <span class="chart-kit__state-text">{{ emptyText() }}</span>
            </ng-content>
          </div>
        } @else if (failed()) {
          <div class="chart-kit__state" role="alert">
            <ng-content select="[chartKitError]">
              <span class="chart-kit__state-text">{{ errorText() }}</span>
            </ng-content>
          </div>
        }
      </div>
    }

    <div class="chart-kit__data" [class.chart-kit__data--hidden]="dataTable() === 'hidden'">
      @if (description()) {
        <p class="chart-kit__description" [id]="descriptionId">{{ description() }}</p>
      }

      <table class="chart-kit__table">
        <caption class="chart-kit__caption">
          {{ caption() }}
        </caption>
        <thead>
          <tr>
            <th scope="col">{{ table().categoryHeader }}</th>
            @for (header of table().seriesHeaders; track $index) {
              <th scope="col">{{ header }}</th>
            }
          </tr>
        </thead>
        <tbody>
          @for (row of table().rows; track $index; let rowIndex = $index) {
            <tr>
              <th scope="row">{{ row.label }}</th>
              @for (cell of row.cells; track $index; let cellIndex = $index) {
                <td>
                  @if (selectable()) {
                    <!--
                      A real button, not a clickable cell: it is reachable by
                      keyboard, announced as a control, and activates with
                      Enter and Space without any of that being reimplemented.
                    -->
                    <button
                      type="button"
                      class="chart-kit__cell-button"
                      (click)="selectFromTable(rowIndex, cellIndex)"
                    >
                      {{ cell.text }}
                    </button>
                  } @else {
                    {{ cell.text }}
                  }
                </td>
              }
            </tr>
          }
        </tbody>
      </table>
    </div>
  `,
  styles: `
    :host {
      display: block;
      position: relative;
    }

    .chart-kit__canvas {
      position: relative;
      width: 100%;
      /*
       * Without this a chart in a flex or grid parent can only grow: the
       * canvas reports its rendered width as its minimum, the track sizes to
       * it, and the next resize never shrinks. A zero min-width lets the
       * track size from the container instead.
       */
      min-width: 0;
    }

    .chart-kit__canvas canvas {
      display: block;
    }

    .chart-kit__canvas--idle {
      visibility: hidden;
    }

    .chart-kit__centre {
      position: absolute;
      inset: 0;
      display: grid;
      place-items: center;
      pointer-events: none;
      text-align: center;
    }

    .chart-kit__state {
      position: absolute;
      inset: 0;
      display: grid;
      place-items: center;
      text-align: center;
    }

    .chart-kit__state-text {
      color: var(--chart-kit-muted, inherit);
      font-size: 0.9em;
    }

    /*
     * The clip-path technique rather than display:none or visibility:hidden:
     * both of those take the table out of the accessibility tree as well as
     * out of the layout, which would defeat the entire point of rendering it.
     */
    .chart-kit__data--hidden {
      position: absolute;
      width: 1px;
      height: 1px;
      margin: -1px;
      padding: 0;
      overflow: hidden;
      white-space: nowrap;
      border: 0;
      clip-path: inset(50%);
    }

    .chart-kit__description {
      margin: 0 0 0.5rem;
    }

    .chart-kit__table {
      width: 100%;
      border-collapse: collapse;
      font: inherit;
      text-align: left;
    }

    .chart-kit__caption {
      padding-block: 0.5rem;
      font-weight: 600;
      text-align: left;
    }

    .chart-kit__table th,
    .chart-kit__table td {
      padding: 0.375rem 0.5rem;
      border-bottom: 1px solid var(--chart-kit-grid, currentColor);
    }

    .chart-kit__table td {
      text-align: right;
      font-variant-numeric: tabular-nums;
    }

    .chart-kit__cell-button {
      padding: 0;
      border: 0;
      background: none;
      color: inherit;
      font: inherit;
      cursor: pointer;
    }

    /*
     * A canvas prints as a bitmap at screen resolution, and a hidden table
     * prints as nothing at all — so a printed page would carry a blurry chart
     * and none of its numbers. Printing reveals the table instead.
     */
    @media print {
      .chart-kit__data--hidden {
        position: static;
        width: auto;
        height: auto;
        margin: 0;
        overflow: visible;
        white-space: normal;
        clip-path: none;
      }
    }
  `,
})
export class NgxChartKitComponent {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly canvasRef = viewChild<ElementRef<HTMLCanvasElement>>('canvas');
  private readonly themeAttributes = inject(CHART_KIT_THEME_ATTRIBUTES);
  private readonly watchStylesheets = inject(CHART_KIT_WATCH_STYLESHEETS);

  /**
   * Whether this is running in a browser. Read by the template, which renders
   * the table on both platforms but the canvas only here.
   */
  protected readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  /** Id of the description paragraph, referenced by the canvas. */
  protected readonly descriptionId = `chart-kit-description-${(instanceCounter += 1)}`;

  /** The data to draw, and the data the accessible table is built from. */
  readonly data = input.required<ChartKitData>();

  /**
   * The chart's accessible name and the table's `<caption>`. Required: a chart
   * nobody can name is a chart some readers cannot use, and making it optional
   * would mean most charts shipped without one.
   */
  readonly caption = input.required<string>();

  /** Which form to draw. A series may override it for a mixed chart. */
  readonly type = input<ChartKitType>('bar');

  /**
   * A longer explanation — what the chart shows, where the numbers come from.
   * Rendered above the table and referenced by the canvas's
   * `aria-describedby`.
   */
  readonly description = input('');

  /** Header of the table's first column, naming what the row headers are. */
  readonly categoryHeader = input('Category');

  /**
   * Where the data table goes: `'hidden'` (the default) keeps it in the
   * accessibility tree but out of sight, `'visible'` renders it under the
   * chart. There is deliberately no third value that removes it.
   */
  readonly dataTable = input<ChartKitTableMode>('hidden');

  /**
   * Height of the drawing area: a number of CSS pixels, or any CSS length
   * (`'60vh'`, `'100%'`, `'clamp(14rem, 30vw, 24rem)'`). Ignored when
   * {@link aspectRatio} is set. Width always follows the host.
   */
  readonly height = input<number | string>(DEFAULT_HEIGHT);

  /**
   * Width-to-height ratio of the drawing area, as a CSS `aspect-ratio` value.
   * Set it instead of {@link height} for a chart that should keep its shape
   * as its column resizes.
   */
  readonly aspectRatio = input<string | number | undefined>(undefined);

  /**
   * Stack series on top of one another. A per-series `stack` name turns
   * stacking on by itself, so this is the "stack everything together" switch.
   */
  readonly stacked = input(false, { transform: booleanAttribute });

  /**
   * Show the legend. Ignored for a single-series cartesian chart, where a
   * legend of one entry tells a reader nothing the caption has not.
   */
  readonly legend = input(true, { transform: booleanAttribute });

  /** Where the legend sits relative to the plot. */
  readonly legendPosition = input<ChartKitLegendPosition>('bottom');

  /** Show tooltips on hover. */
  readonly tooltips = input(true, { transform: booleanAttribute });

  /**
   * Animate transitions. Forced off when the reader has asked for reduced
   * motion, whatever this is set to.
   */
  readonly animate = input(true, { transform: booleanAttribute });

  /** Start the value axis at zero, so bar lengths stay proportional. */
  readonly beginAtZero = input(true, { transform: booleanAttribute });

  /**
   * Which axes to draw. `'none'` gives a bare plot area, for a summary bar or
   * an inline trend whose figures are already in the text beside it. The
   * accessible table is unaffected: this hides ink, never data.
   */
  readonly axes = input<ChartKitAxes>('both');

  /**
   * Fixed bounds for the value axis, on the primary axis only. Set `axisMax`
   * to a stack's total to make a single summary bar fill its card rather than
   * stopping short at whatever round number the scale chose.
   */
  readonly axisMin = input<number | undefined>(undefined);
  readonly axisMax = input<number | undefined>(undefined);

  /**
   * Interval between value-axis ticks. Set `1` for a count, which has no half.
   *
   * chart.js treats this as a request, not a rule: when the step would put
   * more ticks on the axis than fit, it picks its own and yours is silently
   * dropped. A step of `1` against a maximum of 2 is honoured; the same `1`
   * against a maximum of 26 is not, and the axis comes back reading 11, 22,
   * 33. Scale the step with the data rather than pinning it to `1` and
   * assuming it held.
   */
  readonly axisStep = input<number | undefined>(undefined);

  /**
   * Overrides the palette from TypeScript. The CSS custom properties are the
   * better route — a palette passed here cannot follow a theme change — but
   * this exists for a palette that comes from data rather than from design.
   */
  readonly palette = input<readonly string[] | undefined>(undefined);

  /**
   * Locale for the default number formatting. Bind a signal to it and the
   * charts reformat when the site language changes mid-visit.
   */
  readonly locale = input<string | undefined>(undefined);

  /**
   * Formats a value for both the table and the tooltip, so the two can never
   * disagree. Takes the value and its position; see `ChartKitValueFormat`.
   */
  readonly valueFormat = input<ChartKitValueFormat | undefined>(undefined);

  /**
   * Formats a number for a value-axis tick. Separate from
   * {@link valueFormat} because an axis has room for `$1.2M` and none for
   * `$1,234,567`. Told which axis it is labelling, so a chart with money on
   * the left and a count on the right can format each.
   */
  readonly axisFormat = input<ChartKitAxisFormat | undefined>(undefined);

  /**
   * Shortens a category label for its axis tick — a date, typically. The
   * table keeps the full label, since it has room for it.
   */
  readonly categoryFormat = input<ChartKitCategoryFormat | undefined>(undefined);

  /** Line and area drawing defaults, overridable per series. */
  readonly seriesStyle = input<ChartKitSeriesStyle | undefined>(undefined);

  /** Hole size of a doughnut: a percentage string or a number of pixels. */
  readonly cutout = input<string | number | undefined>(undefined);

  /**
   * Append each value's share of its series' total — `1,200 (24%)` — to both
   * the table and the tooltip.
   */
  readonly showShare = input(false, { transform: booleanAttribute });

  /**
   * Render each table value as a button that emits `pointSelect`, so the
   * chart's data is selectable by keyboard and not only by pointer.
   */
  readonly selectable = input(false, { transform: booleanAttribute });

  /** Show the loading state instead of drawing. */
  readonly loading = input(false, { transform: booleanAttribute });

  /** Text for the built-in loading state, when nothing is projected. */
  readonly loadingText = input('Loading chart…');

  /** Text for the built-in empty state, when nothing is projected. */
  readonly emptyText = input('No data to display');

  /** Text for the built-in error state, when nothing is projected. */
  readonly errorText = input('This chart could not be displayed');

  /** Table text for a missing value. Read aloud, so not an empty string. */
  readonly emptyValueText = input('No data');

  /**
   * A point the reader clicked, on the canvas or — with {@link selectable} —
   * on the table.
   */
  readonly pointSelect = output<ChartKitPoint>();

  /**
   * The chart.js instance, once created, and again after a rebuild. The
   * deliberate escape hatch: reach for it to register a plugin or read a
   * scale, rather than expecting this component to re-export chart.js's
   * options object.
   */
  readonly chartCreate = output<Chart>();

  /**
   * Something went wrong drawing the chart: the chart.js chunk failed to load,
   * or the canvas refused a 2d context. Emitted rather than thrown so a
   * consumer can show a fallback — and because an input-driven draw happens
   * outside any call a consumer could wrap in a `try`. The table equivalent is
   * already on the page either way, which is the point of rendering it from
   * the data rather than from the chart.
   */
  readonly renderError = output<unknown>();

  /** Bumped whenever something that could have changed the CSS has changed. */
  private readonly themeRevision = signal(0);

  /** Whether the reader has asked for reduced motion. */
  private readonly reducedMotion = signal(false);

  /** Set when a draw failed, so the error state can replace the canvas. */
  protected readonly failed = signal(false);

  /**
   * What the reader has hidden from the legend. Kept here rather than read
   * back off the chart instance, because the table has to render it on the
   * server too, where there is no chart instance to read.
   */
  private readonly hidden = signal<ChartKitHidden>({
    series: new Set<number>(),
    categories: new Set<number>(),
  });

  /** True when there is nothing to draw: no series, or no value in any. */
  protected readonly isEmpty = computed(() => {
    const { series } = this.data();
    return (
      series.length === 0 ||
      series.every((one) => one.data.every((value) => toChartValue(value) === null))
    );
  });

  /** The canvas wrapper's height, or `null` when an aspect ratio governs. */
  protected readonly canvasHeight = computed(() => {
    if (this.aspectRatio()) {
      return null;
    }
    const height = this.height();
    if (typeof height === 'string') {
      return height.trim() || `${DEFAULT_HEIGHT}px`;
    }
    const pixels = numberAttribute(height);
    return Number.isFinite(pixels) && pixels > 0 ? `${pixels}px` : `${DEFAULT_HEIGHT}px`;
  });

  /** A centre slot only makes sense in the hole of a doughnut. */
  protected readonly centreSlotVisible = computed(
    () => this.type() === 'doughnut' && !this.loading() && !this.isEmpty(),
  );

  /**
   * Colours and fonts, re-read from the host's resolved CSS every time
   * {@link themeRevision} changes. On the server there is no computed style to
   * read, so the reader falls back to its documented defaults.
   */
  private readonly theme = computed(() => {
    this.themeRevision();
    const style: ChartKitStyleSource = this.isBrowser
      ? getComputedStyle(this.host.nativeElement)
      : { getPropertyValue: () => '' };
    return readChartKitTheme(style, this.palette());
  });

  /** The formatter the table and the tooltips share. */
  private readonly format = computed<ChartKitValueFormat>(
    () => this.valueFormat() ?? createDefaultValueFormat(this.locale(), this.emptyValueText()),
  );

  /** The chart's accessible name: the caption, plus what kind of chart it is. */
  protected readonly accessibleName = computed(
    () => `${this.caption()}. ${TYPE_NAMES[this.type()]}. Described by the table that follows.`,
  );

  /** The table equivalent of the chart. */
  protected readonly table = computed(() =>
    buildChartKitTable({
      data: this.data(),
      caption: this.caption(),
      categoryHeader: this.categoryHeader(),
      format: this.format(),
      showShare: this.showShare(),
      locale: this.locale(),
      hidden: this.hidden(),
    }),
  );

  /** Everything the chart.js configuration is built from. */
  private readonly renderInput = computed<ChartKitRenderInput>(() => ({
    type: this.type(),
    data: this.data(),
    theme: this.theme(),
    format: this.format(),
    caption: this.caption(),
    stacked: this.stacked(),
    legend: this.legend(),
    legendPosition: this.legendPosition(),
    tooltips: this.tooltips(),
    animate: this.animate() && !this.reducedMotion(),
    beginAtZero: this.beginAtZero(),
    axes: this.axes(),
    axisMin: this.axisMin(),
    axisMax: this.axisMax(),
    axisStep: this.axisStep(),
    locale: this.locale(),
    axisFormat: this.axisFormat(),
    categoryFormat: this.categoryFormat(),
    seriesStyle: this.seriesStyle(),
    cutout: this.cutout(),
    showShare: this.showShare(),
    hidden: this.hidden(),
    onPointSelect: (point) => this.pointSelect.emit(point),
    onLegendToggle: (kind, index) => this.toggleHidden(kind, index),
  }));

  private chart?: Chart;

  /** Identifies what about the live instance cannot be changed in place. */
  private instanceKey?: string;

  /** Guards against an out-of-order draw resolving after a newer one. */
  private drawToken = 0;

  private destroyed = false;

  /** Coalesces a burst of theme notifications into one re-read. */
  private themeRefreshScheduled = false;

  /**
   * Identity of the current series set. Hidden state is stored by index, so
   * it has to be dropped when the indices stop meaning what they meant — a
   * series removed would otherwise leave the wrong column hidden.
   */
  private readonly seriesIdentity = computed(() =>
    this.data()
      .series.map((series) => series.key ?? series.label)
      .join(' '),
  );

  constructor() {
    const destroyRef = inject(DestroyRef);

    effect(() => {
      this.seriesIdentity();
      // Untracked write: this effect exists to clear state when the identity
      // changes, and reading `hidden` here would make it depend on itself.
      this.hidden.set({ series: new Set<number>(), categories: new Set<number>() });
    });

    if (this.isBrowser) {
      this.watchColorScheme(destroyRef);
    }

    effect(() => {
      const input = this.renderInput();
      const idle = this.loading() || this.isEmpty();
      // Reading the view child here is what drives the first draw: the signal
      // is unset until the canvas is in the DOM, and setting it re-runs this
      // effect. On the server it never resolves, so nothing is ever drawn.
      const canvas = this.canvasRef()?.nativeElement;
      if (!canvas || idle) {
        return;
      }

      void this.draw(input, canvas).catch((error: unknown) => {
        if (!this.destroyed) {
          this.failed.set(true);
          this.renderError.emit(error);
        }
      });
    });

    destroyRef.onDestroy(() => {
      this.destroyed = true;
      this.chart?.destroy();
      this.chart = undefined;
    });
  }

  /**
   * Re-reads the host's CSS and redraws.
   *
   * The component already watches `prefers-color-scheme`, the documented theme
   * attributes and (by default) `<head>` for stylesheet changes, which covers
   * every switcher I know of. Call this for anything else — a custom property
   * set from script on an ancestor, say.
   */
  refreshTheme(): void {
    this.themeRevision.update((revision) => revision + 1);
  }

  /**
   * The chart as a data URL, or `null` before it has been drawn, on the
   * server, or while a loading or empty state is showing.
   */
  toImage(type = 'image/png', quality?: number): string | null {
    const canvas = this.canvasRef()?.nativeElement;
    if (!canvas || !this.chart) {
      return null;
    }
    return canvas.toDataURL(type, quality);
  }

  /**
   * The chart's data as CSV, with raw numbers rather than formatted text — a
   * spreadsheet cannot add up `$1,234`. Available on the server too, since it
   * is built from the table model rather than from the canvas.
   */
  toCsv(): string {
    return chartKitTableToCsv(this.table());
  }

  /**
   * Emits `pointSelect` for a table cell activated by click or keyboard.
   *
   * The arguments are positions in the rendered table, which is why the model
   * carries the original indices: with a series hidden, the third column is
   * not the third series.
   */
  protected selectFromTable(rowPosition: number, cellPosition: number): void {
    const row = this.table().rows[rowPosition];
    const cell = row?.cells[cellPosition];
    if (!row || !cell) {
      return;
    }

    const series = this.data().series[cell.seriesIndex];
    if (!series) {
      return;
    }

    this.pointSelect.emit({
      seriesIndex: cell.seriesIndex,
      pointIndex: row.index,
      seriesLabel: series.label,
      seriesKey: series.key,
      label: row.label,
      value: cell.value,
    });
  }

  /**
   * Records that the reader hid or showed something from the legend, so the
   * table drops the same column or row. chart.js has already done the hiding
   * on the canvas by the time this runs.
   */
  private toggleHidden(kind: 'series' | 'category', index: number): void {
    this.hidden.update((current) => {
      const series = new Set(current.series);
      const categories = new Set(current.categories);
      const target = kind === 'series' ? series : categories;

      if (target.has(index)) {
        target.delete(index);
      } else {
        target.add(index);
      }

      return { series, categories };
    });
  }

  /** Draws or updates the chart. */
  private async draw(input: ChartKitRenderInput, canvas: HTMLCanvasElement): Promise<void> {
    const token = (this.drawToken += 1);
    // A mixed chart needs every controller it draws with registered before
    // the instance is constructed, not just the base type's.
    const ChartConstructor = await loadChartJs(chartKitFormsUsed(input.type, input.data));

    // Between the await and here, the component may have been destroyed or a
    // newer input may have started its own draw. Either way this one is void.
    if (this.destroyed || token !== this.drawToken) {
      return;
    }

    const instanceKey = chartKitInstanceKey(input);

    if (this.chart && this.instanceKey === instanceKey) {
      // The reactive path: same canvas, same instance, same hover state.
      // `line` and `area` share a controller, as do `bar` and `hbar`, so
      // switching between those pairs comes through here too.
      applyChartKitData(this.chart as unknown as ChartKitUpdatable, input);
      this.failed.set(false);
      return;
    }

    this.chart?.destroy();
    this.chart = new ChartConstructor(canvas, toChartConfiguration(input));
    this.instanceKey = instanceKey;
    this.failed.set(false);
    this.chartCreate.emit(this.chart);
  }

  /**
   * Watches for the things that change a chart's colours: the OS colour
   * scheme, the document attributes a theme toggle sets, and — because a
   * switcher that swaps a stylesheet changes every custom property on the
   * page without touching a single attribute — `<head>` itself.
   */
  private watchColorScheme(destroyRef: DestroyRef): void {
    const onSchemeChange = () => this.scheduleThemeRefresh();

    // `isPlatformBrowser` is true in plenty of places that are not a full
    // browser — a jsdom test of a consumer's own application, an embedded
    // webview — so each of these is feature-detected rather than assumed. A
    // chart still draws without them; it just stops noticing theme changes on
    // its own, which `refreshTheme()` covers.
    if (typeof window.matchMedia === 'function') {
      const dark = window.matchMedia('(prefers-color-scheme: dark)');
      const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
      const onMotionChange = () => this.reducedMotion.set(motion.matches);

      this.reducedMotion.set(motion.matches);
      dark.addEventListener('change', onSchemeChange);
      motion.addEventListener('change', onMotionChange);

      destroyRef.onDestroy(() => {
        dark.removeEventListener('change', onSchemeChange);
        motion.removeEventListener('change', onMotionChange);
      });
    }

    if (typeof MutationObserver === 'function') {
      const observer = new MutationObserver(onSchemeChange);
      const attributeFilter = [...this.themeAttributes];

      for (const element of [document.documentElement, document.body, this.host.nativeElement]) {
        if (element) {
          observer.observe(element, { attributes: true, attributeFilter });
        }
      }

      if (this.watchStylesheets && document.head) {
        observer.observe(document.head, {
          childList: true,
          subtree: true,
          attributes: true,
          // A switcher commonly flips which sheet applies rather than
          // removing one, and `media="not all"` is how it does that.
          attributeFilter: ['media', 'href', 'disabled'],
        });
      }

      destroyRef.onDestroy(() => observer.disconnect());
    }
  }

  /**
   * Defers the re-read to the next frame. A theme toggle often sets several
   * attributes at once, and the new custom property values are not resolved
   * until the browser has restyled, so reading synchronously from the
   * observer would read the old palette.
   */
  private scheduleThemeRefresh(): void {
    if (this.themeRefreshScheduled) {
      return;
    }
    this.themeRefreshScheduled = true;
    const run = () => {
      this.themeRefreshScheduled = false;
      if (!this.destroyed) {
        this.refreshTheme();
      }
    };

    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(run);
    } else {
      setTimeout(run);
    }
  }
}

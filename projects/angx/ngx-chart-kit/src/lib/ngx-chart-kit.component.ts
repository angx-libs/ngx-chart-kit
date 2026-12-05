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
  chartJsTypeFor,
  toChartConfiguration,
  type ChartKitRenderInput,
  type ChartKitUpdatable,
} from './chart-kit-config';
import { buildChartKitTable, createDefaultValueFormat } from './chart-kit-table';
import { readChartKitTheme, type ChartKitStyleSource } from './chart-kit-theme';
import type {
  ChartKitData,
  ChartKitPoint,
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

/** Document attributes a theme switch typically changes. */
const THEME_ATTRIBUTES = ['class', 'style', 'data-theme', 'data-mode', 'data-color-scheme'];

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
      <div class="chart-kit__canvas" [style.height.px]="safeHeight()">
        <canvas
          #canvas
          role="img"
          [attr.aria-label]="accessibleName()"
          [attr.aria-describedby]="description() ? descriptionId : null"
        ></canvas>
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
          @for (row of table().rows; track $index) {
            <tr>
              <th scope="row">{{ row.label }}</th>
              @for (cell of row.cells; track $index) {
                <td>{{ cell.text }}</td>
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
    }

    .chart-kit__canvas canvas {
      display: block;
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
  `,
})
export class NgxChartKitComponent {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly canvasRef = viewChild<ElementRef<HTMLCanvasElement>>('canvas');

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

  /** Which form to draw. */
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

  /** Height of the drawing area, in CSS pixels. Width follows the host. */
  readonly height = input(DEFAULT_HEIGHT, { transform: numberAttribute });

  /** Stack series on top of one another. Applies to bar and area charts. */
  readonly stacked = input(false, { transform: booleanAttribute });

  /**
   * Show the legend. Ignored for a single-series cartesian chart, where a
   * legend of one entry tells a reader nothing the caption has not.
   */
  readonly legend = input(true, { transform: booleanAttribute });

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
   * Overrides the palette from TypeScript. The CSS custom properties are the
   * better route — a palette passed here cannot follow a theme change — but
   * this exists for a palette that comes from data rather than from design.
   */
  readonly palette = input<readonly string[] | undefined>(undefined);

  /** Locale for the default number formatting. Defaults to the runtime's. */
  readonly locale = input<string | undefined>(undefined);

  /**
   * Formats a value for both the table and the tooltip, so the two can never
   * disagree. Takes the value and its position; see `ChartKitValueFormat`.
   */
  readonly valueFormat = input<ChartKitValueFormat | undefined>(undefined);

  /** Table text for a missing value. Read aloud, so not an empty string. */
  readonly emptyValueText = input('No data');

  /**
   * A point the reader clicked. Supplementary to the table, not a replacement
   * for it: this is a pointer affordance, and the table is the path that works
   * without one.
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

  /** Height, with a non-finite binding falling back to the default. */
  protected readonly safeHeight = computed(() => {
    const height = this.height();
    return Number.isFinite(height) && height > 0 ? height : DEFAULT_HEIGHT;
  });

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
    tooltips: this.tooltips(),
    animate: this.animate() && !this.reducedMotion(),
    beginAtZero: this.beginAtZero(),
    locale: this.locale(),
    onPointSelect: (point) => this.pointSelect.emit(point),
  }));

  private chart?: Chart;

  /** The chart.js type the live instance was built with. */
  private chartJsType?: string;

  /** Guards against an out-of-order draw resolving after a newer one. */
  private drawToken = 0;

  private destroyed = false;

  /** Coalesces a burst of theme notifications into one re-read. */
  private themeRefreshScheduled = false;

  constructor() {
    const destroyRef = inject(DestroyRef);

    if (this.isBrowser) {
      this.watchColorScheme(destroyRef);
    }

    effect(() => {
      const input = this.renderInput();
      // Reading the view child here is what drives the first draw: the signal
      // is unset until the canvas is in the DOM, and setting it re-runs this
      // effect. On the server it never resolves, so nothing is ever drawn.
      const canvas = this.canvasRef()?.nativeElement;
      if (!canvas) {
        return;
      }
      void this.draw(input, canvas).catch((error: unknown) => {
        if (!this.destroyed) {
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
   * The component already watches `prefers-color-scheme` and the attributes a
   * theme switch usually changes, which covers the common cases. Call this
   * when a theme is switched some other way — a stylesheet swapped at runtime,
   * a custom property set from script on an ancestor.
   */
  refreshTheme(): void {
    this.themeRevision.update((revision) => revision + 1);
  }

  /** Draws or updates the chart. */
  private async draw(input: ChartKitRenderInput, canvas: HTMLCanvasElement): Promise<void> {
    const token = (this.drawToken += 1);
    const ChartConstructor = await loadChartJs(input.type);

    // Between the await and here, the component may have been destroyed or a
    // newer input may have started its own draw. Either way this one is void.
    if (this.destroyed || token !== this.drawToken) {
      return;
    }

    const chartJsType = chartJsTypeFor(input.type);

    if (this.chart && this.chartJsType === chartJsType) {
      // The reactive path: same canvas, same instance, same hover state.
      // `line` and `area` share a controller, as do `bar` and `hbar`, so
      // switching between those pairs comes through here too.
      applyChartKitData(this.chart as unknown as ChartKitUpdatable, input);
      return;
    }

    this.chart?.destroy();
    this.chart = new ChartConstructor(canvas, toChartConfiguration(input));
    this.chartJsType = chartJsType;
    this.chartCreate.emit(this.chart);
  }

  /**
   * Watches for the things that change a chart's colours: the OS colour
   * scheme, and the document attributes an in-app theme toggle sets. The
   * second matters more in practice — most applications switch themes with a
   * class on `<html>`, not by asking the OS.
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
      for (const element of [document.documentElement, document.body, this.host.nativeElement]) {
        if (element) {
          observer.observe(element, { attributes: true, attributeFilter: THEME_ATTRIBUTES });
        }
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

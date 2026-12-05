# @angx/ngx-chart-kit

Accessible, signal-based [chart.js](https://www.npmjs.com/package/chart.js) charts for Angular.

[npm](https://www.npmjs.com/package/@angx/ngx-chart-kit) · [Docs](https://coderabhi.in/ngx-chart-kit.html) · [GitHub](https://github.com/angx-libs/ngx-chart-kit)

`ng2-charts` already wraps chart.js for Angular, and a second thin wrapper
would be pointless. This one is not thin, and it is not general: it makes four
specific choices that a wrapper around chart.js's options object cannot make
for you.

![Every chart type the library draws: bar, horizontal bar, line, area, pie and doughnut](https://raw.githubusercontent.com/angx-libs/ngx-chart-kit/master/docs/every-chart-type.png)

The same page with the theme switched. Not one input was rebound — the colours
are read from CSS custom properties at draw time.

![The same charts on a dark surface](https://raw.githubusercontent.com/angx-libs/ngx-chart-kit/master/docs/dark-mode.png)

## Why this exists

**1. Every chart has a text equivalent, and it cannot go stale.**

A `<canvas>` is a bitmap. Assistive technology can see precisely nothing in it,
which means a chart without a text equivalent is a chart some of your readers
cannot read at all. This is the most common real defect in charting wrappers,
and it is not fixed by an `aria-label` that says "sales chart".

So every chart here also renders a real `<table>` — caption, column headers,
row headers — built from the same data the canvas draws. It is visually hidden
by default and fully present in the accessibility tree. Because it is derived
rather than authored, it updates when your data does, it reveals itself when
the page is printed, and hiding a series from the legend drops its column too.
There is no input that turns it off.

**2. Signals throughout, and updates in place.**

Inputs are signals. No `ngOnChanges`, no string-matching on `SimpleChanges`,
`OnPush`, zoneless-friendly. Changing an input recomputes the configuration and
hands it to chart.js's own `update()`, so the chart instance, the canvas and
any hover state survive. The chart is only rebuilt when something changes that
chart.js cannot alter in place — the controller, or whether a second axis
exists.

**3. chart.js is never in your initial bundle.**

chart.js is around 200 kB. It is imported dynamically on first draw, so an
application that renders no chart on its landing route pays nothing, and only
the controllers your chart forms actually require are registered — never
`chart.js/auto`, which registers everything. The demo app in this repo builds
to a 168 kB initial bundle with chart.js in a 209 kB lazy chunk.

Every `document`, `window` and canvas touch is behind `isPlatformBrowser`. On
the server the component renders its table and nothing else, so it is safe to
import in a server-rendered route.

**4. Colours come from CSS, read at draw time.**

Set a few custom properties and your dark-mode switch recolours every chart on
the page. No palette threaded through inputs, no theme service, no inputs
rebound. The component watches `prefers-color-scheme`, the document attributes
a theme toggle sets (Bootstrap's `data-bs-theme` included, out of the box) and
`<head>` itself, for a switcher that swaps a stylesheet instead.

## Requirements

| | |
|---|---|
| Angular | 21 or 22 |
| chart.js | ^4.4.0 |

## Install

```bash
npm i @angx/ngx-chart-kit chart.js
```

`chart.js` is a peer dependency, so install it alongside. There is nothing else
— no `@angular/cdk`, no wrapper library, no plugin packages, no date adapter.

## Usage

```ts
import { Component, signal } from '@angular/core';
import { NgxChartKitComponent, type ChartKitData } from '@angx/ngx-chart-kit';

@Component({
  selector: 'app-revenue',
  imports: [NgxChartKitComponent],
  template: `
    <chart-kit
      type="bar"
      [data]="data()"
      caption="Revenue by quarter"
      description="Net revenue in thousands of dollars, excluding refunds."
      categoryHeader="Quarter"
    />
  `,
})
export class RevenueComponent {
  readonly data = signal<ChartKitData>({
    labels: ['Q1', 'Q2', 'Q3', 'Q4'],
    series: [
      { label: 'Revenue', data: [820, 905, 960, 1040] },
      { label: 'Costs', data: [310, 348, 372, 401] },
    ],
  });
}
```

Call `data.set(...)` and the chart animates to the new values. The hidden table
changes with it.

## The data shape

Labels down the side, named series across the top — the same shape a table has,
which is what makes the accessible table a mechanical transformation rather
than something you maintain twice. Everything else is an option on a series, so
adding a second axis or a stack group never changes that shape.

```ts
interface ChartKitData {
  labels: readonly string[];
  series: readonly ChartKitSeries[];
}

interface ChartKitSeries {
  label: string;
  data: readonly (number | null | undefined)[];

  key?: string;                       // stable identity, and a colour token
  type?: 'bar' | 'line' | 'area';     // mixed charts
  axis?: 'left' | 'right';            // second value axis
  stack?: string;                     // stack group
  style?: ChartKitSeriesStyle;        // tension, fillOpacity, pointRadius, lineWidth,
                                      // barRadius, barWidth, barThickness, barEnds
  colorVar?: string;                  // '--brand-checkout'
  color?: string;                     // fixed; cannot follow a theme change
}
```

`null` and `undefined` mean "no value here". The chart leaves a gap — a line
breaks rather than drawing straight through it — and the table says so in
words, because a screen reader reads an empty cell as "blank", which does not
distinguish missing data from a broken table.

A series longer than `labels` is not silently dropped: the extra rows get
generated labels (`Item 7`), so nothing is ever drawn without being described.

## Chart types

| `type` | Draws |
|---|---|
| `bar` | Vertical bars |
| `hbar` | Horizontal bars |
| `line` | Lines |
| `area` | Lines with the area beneath them filled |
| `pie` | Pie |
| `doughnut` | Pie with a hole |
| `radar` | Radar / spider |

`hbar` and `area` are separate entries rather than flags because that is how
you think about them. They share a chart.js controller with `bar` and `line`
respectively, so switching between those pairs at runtime updates in place
rather than rebuilding.

### Mixed charts

Give a series its own `type` and it is drawn that way on the same axes:

```ts
series: [
  { label: 'New revenue', stack: 'revenue', data: [...] },
  { label: 'Expansion',   stack: 'revenue', data: [...] },
  { label: 'Gross margin', type: 'line', axis: 'right', data: [...] },
]
```

One chart, one category axis, one legend and one table. The library registers
both controllers and orders the datasets so lines draw over bars, whichever
order you declare them in.

![A stacked bar chart with a margin line drawn over it on a second value axis](https://raw.githubusercontent.com/angx-libs/ngx-chart-kit/master/docs/mixed-chart.png)

### Two value axes

`axis: 'right'` puts a series on a second value axis — money on the left, a
rate on the right. The right-hand axis contributes ticks and a border but no
grid lines, because two sets of grid lines at different intervals read as
noise. On a horizontal bar chart the two axes run along the bottom and the top
instead, and your series options do not change.

### Stacking

`stacked` stacks everything. A per-series `stack` name stacks only the series
sharing that name, so two cost series can stack while a total stands apart —
and naming any stack turns stacking on without the flag.

## Inputs

| Input | Type | Default | Description |
|---|---|---|---|
| `data` | `ChartKitData` | *required* | The data to draw, and the data the table is built from. |
| `caption` | `string` | *required* | The chart's accessible name and the table's `<caption>`. |
| `type` | `ChartKitType` | `'bar'` | Which form to draw. A series may override it. |
| `description` | `string` | `''` | Longer explanation, referenced by the canvas's `aria-describedby`. |
| `categoryHeader` | `string` | `'Category'` | Header of the table's first column. |
| `dataTable` | `'hidden' \| 'visible'` | `'hidden'` | Where the table goes. There is no third value. |
| `height` | `number \| string` | `320` | Pixels, or any CSS length (`'60vh'`, `'clamp(14rem, 30vw, 24rem)'`). |
| `aspectRatio` | `string \| number` | — | Set instead of `height` to keep a shape as the column resizes. |
| `stacked` | `boolean` | `false` | Stack every series together. |
| `legend` | `boolean` | `true` | Ignored for a single-series cartesian chart. |
| `legendPosition` | `'top' \| 'bottom' \| 'left' \| 'right'` | `'bottom'` | Where the legend sits. |
| `tooltips` | `boolean` | `true` | Tooltips on hover. |
| `animate` | `boolean` | `true` | Forced off when the reader prefers reduced motion. |
| `beginAtZero` | `boolean` | `true` | Keeps bar lengths proportional to their values. |
| `palette` | `readonly string[]` | — | Overrides the palette from TypeScript. Prefer the CSS properties. |
| `locale` | `string` | runtime's | Bind a signal and charts reformat when the site language changes. |
| `valueFormat` | `ChartKitValueFormat` | locale numbers | Formats a value for the table *and* the tooltip, so the two cannot disagree. |
| `axisFormat` | `ChartKitAxisFormat` | — | Formats a value-axis tick. Told which axis, so each can differ. |
| `categoryFormat` | `ChartKitCategoryFormat` | — | Shortens a category label for its tick. The table keeps the full one. |
| `seriesStyle` | `ChartKitSeriesStyle` | — | Line, area and bar defaults, overridable per series. |
| `axes` | `'both' \| 'category' \| 'value' \| 'none'` | `'both'` | Which axes to draw. `'none'` leaves a bare plot area. Hides ink, never data. |
| `axisMin` / `axisMax` | `number` | — | Bounds for the primary value axis. Set `axisMax` to a stack's total to make a summary bar fill its card. |
| `axisStep` | `number` | — | Interval between value-axis ticks. `1` for a count, which has no half. A request, not a rule: chart.js drops it when it would crowd the axis, so scale it with the data. |
| `cutout` | `string \| number` | `'62%'` | Hole size of a doughnut. |
| `showShare` | `boolean` | `false` | Append each value's share of its series total — `1,200 (24%)`. |
| `selectable` | `boolean` | `false` | Render table values as buttons that emit `pointSelect`. |
| `loading` | `boolean` | `false` | Show the loading state instead of drawing. |
| `loadingText` / `emptyText` / `errorText` | `string` | see below | Text for the built-in states. |
| `emptyValueText` | `string` | `'No data'` | Table text for a missing value. Read aloud, so not an empty string. |

`caption` is required on purpose. A chart nobody can name is a chart some
readers cannot use, and an optional caption is a caption most charts ship
without.

### Why `axisFormat` is separate from `valueFormat`

An axis has room for `$1.2M` and none at all for `$1,234,567`, so the two
nearly always want different notation:

```ts
axisFormat = (value: number, axis: 'left' | 'right') =>
  axis === 'right'
    ? `${value}%`
    : `$${value.toLocaleString(undefined, { notation: 'compact' })}`;
```

## Outputs

| Output | Type | Fires when |
|---|---|---|
| `pointSelect` | `ChartKitPoint` | A reader clicks a point, or activates a table value when `selectable`. |
| `chartCreate` | `Chart` | The chart.js instance is created, and again after a rebuild. |
| `renderError` | `unknown` | The chart.js chunk failed to load, or the canvas refused a context. |

`ChartKitPoint` carries `seriesIndex`, `pointIndex`, `seriesLabel`, `seriesKey`,
`label` and `value`. Use `seriesKey` to switch on something that does not change
when the label is translated.

`chartCreate` is the deliberate escape hatch. Reach for it to register a plugin,
read a scale or drive anything this component does not cover. What this library
will not do is re-export chart.js's whole options object as its primary API — at
that point it adds nothing you could not get from chart.js directly.

## Methods

| Method | Returns |
|---|---|
| `refreshTheme()` | Re-reads the host's CSS and redraws. |
| `toImage(type?, quality?)` | The chart as a data URL, or `null` before it has been drawn. |
| `toCsv()` | The chart's data as CSV, with raw numbers. Works on the server too. |

`toCsv()` writes raw values rather than formatted text, because a spreadsheet
cannot add up `$1,234`.

## Content slots

| Selector | Shown |
|---|---|
| `[chartKitCentre]` | In the hole of a doughnut. Ordinary markup, so it stays selectable and scales with the page font. |
| `[chartKitLoading]` | While `loading` is set. |
| `[chartKitEmpty]` | When no series has a single value. |
| `[chartKitError]` | After a draw failed. |

```html
<chart-kit type="doughnut" [data]="spend()" caption="Spend by environment">
  <div chartKitCentre>
    <strong>$27,000</strong>
    <span>total monthly</span>
  </div>
</chart-kit>
```

Each state has a sensible default, so no page has to write its own.

## What it looks like out of the box

Defaults are restrained on purpose: a chart is chrome around a number, and a
library whose defaults shout has to be undone by everyone who cares how their
page looks. Bars are slim with a softened corner rather than a rounded end and
a square baseline, an area is a wash under its line rather than a block of
colour, grid lines sit at 9% of the text colour, and chart text is 11px in the
muted colour so it stays below the page's own body text.

These panels are a service-desk dashboard drawn with nothing but this library
and CSS custom properties — stat tiles aside, which are markup and should stay
that way. The figures are invented.

![Stat tiles, a stacked count bar, a payments area chart and a service-mix pill](https://raw.githubusercontent.com/angx-libs/ngx-chart-kit/master/docs/dashboard-panels.png)

The mix bar is a stacked `hbar` with `axes="none"`, `barEnds: 'both'` and its
axis maximum set to the stack total, which is what makes it fill its card and
round at both ends. The count axis steps via `axisStep`. Its
legend is ordinary markup, because a share belongs beside its label and
chart.js's legend draws labels only.

## Theming

Set these on the chart's host, or anywhere it inherits from:

| Property | Default |
|---|---|
| `--chart-kit-palette` | The palette below, as a comma-separated list |
| `--chart-kit-series-N` | Overrides palette slot *N*, 1-based. Past the end, extends it |
| `--chart-kit-series-<key>` | The colour for the series with that `key` |
| `--chart-kit-text` | The host's inherited `color` |
| `--chart-kit-muted` | Text at 74% opacity |
| `--chart-kit-grid` | Text at 9% opacity |
| `--chart-kit-surface` | The host's background, or derived from the text's luminance |
| `--chart-kit-tooltip-bg` | Derived from the text's luminance |
| `--chart-kit-tooltip-text` | Derived from the text's luminance |
| `--chart-kit-font` | The host's inherited `font-family` |
| `--chart-kit-font-size` | `11px` — tick and legend text. Chart chrome sits below body text |

Only the palette, text colour and font have to come from anywhere — everything
else is derived from the text colour's luminance. Light text means a dark
surface, so a consumer who sets nothing at all still gets grid lines and
tooltips that suit whichever surface the chart landed on. That derivation is
the reason colours are read at draw time rather than at construction:

```css
:root {
  --chart-kit-text: #15181d;
  --chart-kit-grid: rgb(21 24 29 / 0.12);
}

:root[data-bs-theme='dark'] {
  --chart-kit-text: #e8eaee;
  --chart-kit-grid: rgb(232 234 238 / 0.14);
}
```

That is the whole of a dark-mode switch.

### One identity colour per service

A series with a `key` reads `--chart-kit-series-<key>`, so the same service
keeps the same colour across every chart it appears in — and still follows a
theme change, which a colour passed through TypeScript cannot:

```css
:root            { --chart-kit-series-checkout: #0072b2; }
:root[data-bs-theme='dark'] { --chart-kit-series-checkout: #56b4e9; }
```

```ts
{ label: 'checkout-api', key: 'checkout', data: [...] }
```

Precedence is `color` → `colorVar` → `--chart-kit-series-<key>` → palette slot.
All but the first are re-read on every draw. Use `color` only when the colour
genuinely comes from data rather than from design.

### Which theme switches are detected

`prefers-color-scheme`, plus these attributes on `<html>`, `<body>` or the
chart's host: `class`, `style`, `data-theme`, `data-mode`, `data-color-scheme`,
`data-bs-theme`, `data-color-mode`, `color-scheme`. Changes to `<head>` are
watched too, which catches a switcher that swaps a stylesheet or rewrites a
`<link media>` rather than setting an attribute.

If yours is something else, add it rather than calling `refreshTheme()` from
every page:

```ts
providers: [provideChartKitThemeAttributes('data-house-theme')]
```

`CHART_KIT_WATCH_STYLESHEETS` turns the `<head>` observer off, for a page that
rewrites `<head>` constantly for some other reason.

### The default palette

```
#0072b2  #e69f00  #009e73  #cc79a7  #56b4e9  #d55e00  #785ef0  #7f7f7f
blue     orange   green    pink     sky      vermil.  violet   grey
```

Six hues from the [Okabe–Ito](https://jfly.uni-koeln.de/color/)
colour-blind-safe set, with two deliberate departures:

- **Okabe–Ito's black is dropped.** It is invisible against a dark surface, and
  this library does not assume a white page.
- **Okabe–Ito's `#F0E442` yellow is dropped.** Its relative luminance is about
  0.79, so a 2px line or a small legend swatch in it falls below 3:1 against
  white.

That leaves six, extended with a violet from IBM's colour-blind-safe palette
and a neutral grey in the last slot, which reads naturally as "other" when a
chart needs more than seven series. Every entry sits in the mid-luminance band,
roughly 0.15–0.5, which is what lets one palette hold its contrast on a
near-white and a near-black surface instead of being swapped out per theme.

The order separates the pairs most easily confused under protanopia and
deuteranopia: blue and orange first, with sky blue held back to slot five so it
is never adjacent to the darker blue.

## Accessibility notes

- The canvas is `role="img"` with a name that says what kind of chart it is and
  that a table follows.
- The table is hidden with `clip-path`, never `display: none` or
  `visibility: hidden` — both of those remove it from the accessibility tree as
  well as from the layout, which would defeat the point of rendering it.
- `selectable` renders each table value as a real `<button>`, so the chart's
  data is reachable and activatable by keyboard. Clicking the canvas is a
  pointer affordance; this is the one that works without a pointer.
- Hiding a series from the legend drops its column from the table, and hiding a
  pie slice drops its row. A text equivalent that showed more than the picture
  would not be equivalent.
- Printing reveals the table. A canvas prints as a screen-resolution bitmap and
  a hidden table prints as nothing, so a printed page would otherwise carry a
  blurry chart and none of its numbers.
- Animation is forced off when the reader has asked for reduced motion,
  whatever `animate` is set to.

## Server-side rendering

Nothing needs configuring. On the server the component renders its table and no
canvas; in the browser it attaches the canvas and loads chart.js. A
server-rendered page therefore ships the chart's data as readable HTML before
any JavaScript arrives, which is a reasonable thing to happen even when
everything works. `toCsv()` works there too.

## Interoperating with other chart.js code

This library never writes to `Chart.defaults`. Everything it styles, it styles
per instance. If your application also uses another chart.js wrapper, the two
share one `Chart` and one registry, and nothing here will restyle its charts.
A test in `chart-js-loader.spec.ts` holds the library to that.

## Deliberately out of scope

- **Time axes.** A real time scale needs a date adapter
  (`chartjs-adapter-date-fns` or similar) as a second peer dependency, and
  "small, standalone, no peer-dependency sprawl" is the point of this family.
  Format your dates into `labels` and use `categoryFormat` to shorten the
  ticks. If you need irregular time spacing, take the instance from
  `chartCreate` and configure a time scale yourself.
- **Decimation.** chart.js's decimation plugin needs a linear or time x scale;
  these charts use a category scale, where every series must keep the same
  retained indices. Any thinning that respects that either drops spikes
  uniformly or picks indices from one series and misaligns the rest — both are
  wrong in ways that are hard to see. Aggregate server-side, or reach for the
  instance and configure chart.js's own decimation against a linear scale.
- **Re-exporting chart.js's options object.** See `chartCreate`.

## Development

```bash
npm install
npm run build:lib   # build the package into dist/angx/ngx-chart-kit
npm start           # build the lib, then serve the demo app
npm test            # run the library unit tests
```

The demo app shows every chart type, a mixed chart with two value axes and
stack groups, a live-updating chart, a doughnut with a centre label, an empty
state, a light/dark toggle driven by `data-bs-theme`, CSV and PNG export, and a
switch that reveals the hidden data tables.

## Support

If you like my work and feel like buying me a coffee, please feel free to do so:

[Buy Me A Coffee](https://buymeacoffee.com/er.abhishek)

## Author

Built and maintained by **Abhishek Singh**, a backend and AI engineer.

I also build **[AITranslate](https://aitranslate.in)** — it translates text, images and PDFs
across 132 languages and re-renders the result in place, so the fonts, colours and layout of the
original survive the translation. It has a REST API with credit metering if you need it inside your
own product.

- Website and projects — [coderabhi.in](https://coderabhi.in)
- Writing on backend, distributed systems and AI — [coderabhi.in/articles](https://coderabhi.in/articles/)
- [GitHub](https://github.com/asingh0601) · [npm](https://www.npmjs.com/~onlyabhishek) · [X](https://x.com/only_abhishek)

## License

MIT © [Abhishek Singh](https://coderabhi.in)

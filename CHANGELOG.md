# Changelog

All notable changes to `@angx/ngx-chart-kit`.

This project follows [semantic versioning](https://semver.org). From 1.0.0 on,
a breaking change to the public API means a major version.

## 1.0.1

Documentation only. The compiled bundle is byte-identical to 1.0.0 — there is
no reason to upgrade for behaviour, and none not to.

- `axisStep` was documented as the interval between value-axis ticks, full
  stop. chart.js treats it as a request: where the step would put more ticks
  on an axis than fit, it substitutes its own and yours is dropped without a
  warning. A step of `1` holds against a maximum of 2 and does not against a
  maximum of 26, where the axis comes back reading 11, 22, 33. The input's
  own documentation and the README now say so.
- The README described the demo panels as a production dashboard rebuilt.
  They are a service-desk dashboard with invented figures, and say so.

## 1.0.0

First released version. 0.1.0 was built and tagged but never published, so
everything below is simply what 1.0.0 is — there is nothing to migrate from.

### The four things the library is for

- **An accessible table for every chart.** A real `<table>` with a caption,
  column headers and row headers, derived from the same data the canvas draws
  so it cannot go stale. Visually hidden by default, never removable.
- **Signals throughout.** Signal inputs, `OnPush`, zoneless-friendly. An input
  change goes through chart.js's `update()` rather than rebuilding the chart.
- **chart.js loaded on first draw.** Dynamic import, with only the controllers
  the requested forms need registered — never `chart.js/auto`.
- **Colours from CSS custom properties**, read at draw time, so a dark-mode
  switch recolours every chart with no input rebound.

### Chart forms

`bar`, `hbar`, `line`, `area`, `pie`, `doughnut`, `radar`.

- **Mixed charts.** A per-series `type` draws one series as a line over bars,
  on the same axes, with one legend and one table. Datasets are ordered so
  lines draw over bars whichever order they are declared in.
- **Two value axes.** A per-series `axis: 'right'` adds a second value axis.
  The right-hand axis draws ticks and a border but no grid lines. On a
  horizontal bar chart the two run along the bottom and the top.
- **Stack groups.** A per-series `stack` name stacks only the series sharing
  it, so some series stack while another stands apart.

### How it looks out of the box

Defaults are deliberately restrained, because a chart is chrome around a
number and a library whose defaults shout has to be undone by everyone who
cares how their page looks. Bars are slim (62% of their slot) with a 2px
corner rather than a rounded end; an area is a 12% wash under its line, not a
block of colour; grid lines sit at 9% of the text colour; ticks and legend
labels are 11px in the muted colour; and no axis draws a spine, since the grid
line at zero already reads as a baseline.

All of it is adjustable:

- `seriesStyle` (and `style` on one series) carries `barRadius`, `barWidth`,
  `barThickness`, `fillOpacity`, `tension`, `pointRadius` and `lineWidth`.
- `--chart-kit-font-size` sets tick and legend text.
- `axes` takes `'both' | 'category' | 'value' | 'none'`. `'none'` leaves a bare
  plot area — what a dashboard wants for a single summary bar whose figures
  are already in the text beside it. It hides ink, never data: the accessible
  table is unchanged.
- `axisMin`, `axisMax` and `axisStep` bound and step the primary value axis.
  `axisMax` set to a stack's total makes a summary bar fill its card rather
  than stopping short at a round number; `axisStep: 1` keeps a count axis on
  whole numbers.
- Point markers are solid rather than ringed. chart.js rings a point in 1px
  by default, and a ring in the surface colour eats most of a small marker,
  leaving a core too faint to pick out against its own line — so a reader
  could not see where the measurements actually were. Default radius is `3`.
- `barEnds` picks which ends of a bar take the radius: `'end'` (the default)
  rounds the end a bar grows toward and leaves the baseline square, because a
  column rounded where it meets its axis reads as floating above it.
  `'both'` makes a pill, which is what a single summary bar wants.
- A stacked bar rounds only the outer ends of each stack, worked out per
  category. chart.js applies `borderRadius` per segment and, with its default
  `borderSkipped`, only the last dataset gets a rounded outer edge — so a
  stack ending in a sliver draws square, and a middle segment would round
  against its neighbour. Corners are now decided per bar, skipping zeroes.

### Formatting

- `valueFormat` formats the table and the tooltip from one function.
- `axisFormat` formats value-axis ticks, and is told which axis, so money on
  the left and a rate on the right can differ.
- `categoryFormat` shortens a category label for its tick while the table keeps
  the full one.
- `locale` is a signal input, so charts reformat when the site language changes
  mid-visit.
- `showShare` appends each value's share of its series total to both the table
  and the tooltip.

### Theming

- `--chart-kit-series-<key>` gives a keyed series one identity colour across
  every chart, and unlike a colour passed through TypeScript it follows a theme
  change. `colorVar` names a property explicitly.
- Theme switches are detected from `prefers-color-scheme`, from `class`,
  `style`, `data-theme`, `data-mode`, `data-color-scheme`, `data-bs-theme`,
  `data-color-mode` and `color-scheme`, and from changes to `<head>` — which
  catches a switcher that swaps a stylesheet rather than setting an attribute.
  `provideChartKitThemeAttributes()` adds your own.
- Default palette: six Okabe–Ito hues plus a violet and a neutral grey, all in
  the mid-luminance band so one palette holds its contrast on both a near-white
  and a near-black surface. Okabe–Ito's black and `#F0E442` are dropped — the
  first invisible in dark mode, the second below 3:1 on white.

### Accessibility

- `caption` is a required input.
- `selectable` renders each table value as a real `<button>`, so the data is
  reachable and activatable by keyboard, not only by pointer.
- Hiding a series from the legend drops its column from the table; hiding a pie
  slice drops its row.
- Printing reveals the table, since a canvas prints as a screen-resolution
  bitmap and a hidden table prints as nothing.
- Animation is forced off under `prefers-reduced-motion`.

### States, layout and export

- Built-in loading, empty and error states, each with a projected slot
  (`[chartKitLoading]`, `[chartKitEmpty]`, `[chartKitError]`).
- `[chartKitCentre]` projects markup into the hole of a doughnut; `cutout` sets
  the hole size.
- `height` accepts a number of pixels or any CSS length; `aspectRatio` keeps a
  shape as the column resizes. The canvas wrapper sets `min-width: 0` so a
  chart in a flex or grid parent can shrink as well as grow.
- `legendPosition` places the legend.
- `toImage()` returns a data URL; `toCsv()` returns the data as CSV with raw
  numbers, and works during server-side rendering.
- `renderError` reports a failed chunk load or a refused canvas context rather
  than leaving an unhandled rejection.

### Guarantees

- Never writes to `Chart.defaults`, so mixing this with another chart.js
  wrapper cannot restyle its charts. Held by a test.
- `isPlatformBrowser` guards every `document`, `window` and canvas touch, and
  `matchMedia`, `MutationObserver` and `requestAnimationFrame` are each
  feature-detected — `isPlatformBrowser` is true in jsdom and in embedded
  webviews that lack them.

### Out of scope, on purpose

Time axes (they need a date adapter as a second peer dependency) and decimation
(chart.js's needs a linear or time scale; on a category scale every series must
keep the same retained indices, and no correct thinning does). Both are
explained in the README, with what to do instead.

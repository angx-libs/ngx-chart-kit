/**
 * The default categorical palette.
 *
 * Chosen from the Okabe–Ito colour-blind-safe set, with two deliberate
 * departures:
 *
 * - Okabe–Ito's black is dropped. It is invisible against a dark surface, and
 *   this library is meant to be themed from CSS rather than assume a white
 *   page.
 * - Okabe–Ito's `#F0E442` yellow is dropped. Its relative luminance is around
 *   0.79, so a 2px line or a small legend swatch in that colour falls below
 *   3:1 against white.
 *
 * That leaves six Okabe–Ito hues, extended with a violet from IBM's
 * colour-blind-safe palette and a neutral grey in the last slot, which reads
 * naturally as "other" when a chart needs more than seven series. Every entry
 * sits in the mid-luminance band (roughly 0.15–0.5), which is what lets the
 * same palette hold its contrast on a near-white and a near-black surface
 * without being swapped out.
 *
 * The order separates the pairs most easily confused under protanopia and
 * deuteranopia: blue and orange first, with sky blue held back to slot five so
 * it is never adjacent to the darker blue.
 */
export const CHART_KIT_PALETTE: readonly string[] = [
  '#0072b2', // blue
  '#e69f00', // orange
  '#009e73', // bluish green
  '#cc79a7', // reddish purple
  '#56b4e9', // sky blue
  '#d55e00', // vermillion
  '#785ef0', // violet
  '#7f7f7f', // neutral grey
];

/** CSS custom properties the library reads from its host element. */
export const CHART_KIT_CSS_PROPERTIES = {
  /** Whole palette as a comma-separated list, replacing the default. */
  palette: '--chart-kit-palette',
  /** Prefix for a single palette slot, 1-based: `--chart-kit-series-3`. */
  seriesPrefix: '--chart-kit-series-',
  /** Legend labels and tooltip titles. */
  text: '--chart-kit-text',
  /** Axis ticks. */
  muted: '--chart-kit-muted',
  /** Grid and axis lines. */
  grid: '--chart-kit-grid',
  /** Surface the chart sits on; fills the gaps between pie slices. */
  surface: '--chart-kit-surface',
  /** Tooltip background. */
  tooltipBackground: '--chart-kit-tooltip-bg',
  /** Tooltip text. */
  tooltipText: '--chart-kit-tooltip-text',
  /** Font stack for every label the chart draws. */
  font: '--chart-kit-font',
  /** Tick and legend text size, in pixels. */
  fontSize: '--chart-kit-font-size',
} as const;

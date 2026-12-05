import { CHART_KIT_CSS_PROPERTIES, CHART_KIT_PALETTE } from './chart-kit-palette';
import { relativeLuminance, splitCssList, withAlpha } from './chart-kit-color';
import type { ChartKitSeries, ChartKitTheme } from './chart-kit.types';

/**
 * The slice of `CSSStyleDeclaration` the theme reader uses. Narrowing it to
 * this keeps the reader a pure function of resolved CSS, which is what makes
 * it testable without a browser.
 */
export interface ChartKitStyleSource {
  getPropertyValue(property: string): string;
}

/** Highest numbered `--chart-kit-series-N` the reader looks for. */
const MAX_SERIES_SLOTS = 24;

/** Used when the host has no colour of its own to inherit — a bare `<body>`. */
const FALLBACK_TEXT = '#1f2328';
/** Chart chrome sits below body text; 11px is the smallest size that stays legible. */
const FALLBACK_FONT_SIZE = 11;
const FALLBACK_FONT =
  'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';

/** Reads a property and returns `undefined` rather than the empty string. */
function read(style: ChartKitStyleSource, property: string): string | undefined {
  const value = style.getPropertyValue(property)?.trim();
  return value ? value : undefined;
}

/**
 * Reads a length as a number of pixels. A bare number or a `px` value is
 * taken as given; anything else (`em`, `rem`, a calc) cannot be resolved
 * without a layout pass, so it falls back rather than guessing wrong.
 */
function readSize(style: ChartKitStyleSource, property: string): number | undefined {
  const raw = read(style, property);
  if (!raw) {
    return undefined;
  }
  const match = /^(-?\d*\.?\d+)(px)?$/.exec(raw);
  if (!match) {
    return undefined;
  }
  const size = Number(match[1]);
  return Number.isFinite(size) && size > 0 ? size : undefined;
}

/**
 * True when a colour is absent or fully transparent. `getComputedStyle`
 * reports an unset background as `rgba(0, 0, 0, 0)`, which is not a surface
 * colour a chart can draw against.
 */
function isTransparent(color: string | undefined): boolean {
  if (!color) {
    return true;
  }
  const value = color.trim().toLowerCase();
  return value === 'transparent' || /^rgba?\([^)]*[\s,/]0(?:\.0+)?\)$/.test(value);
}

/**
 * Resolves the palette: an explicit array wins, then
 * `--chart-kit-palette`, then the library default — and in every case
 * individual `--chart-kit-series-N` properties override single slots, so a
 * consumer can recolour one series without restating the rest.
 */
function readPalette(
  style: ChartKitStyleSource,
  override: readonly string[] | undefined,
): readonly string[] {
  const listed = read(style, CHART_KIT_CSS_PROPERTIES.palette);
  const base =
    override && override.length > 0
      ? [...override]
      : listed
        ? splitCssList(listed)
        : [...CHART_KIT_PALETTE];

  const palette = base.length > 0 ? base : [...CHART_KIT_PALETTE];

  for (let slot = 1; slot <= MAX_SERIES_SLOTS; slot += 1) {
    const value = read(style, `${CHART_KIT_CSS_PROPERTIES.seriesPrefix}${slot}`);
    if (!value) {
      continue;
    }
    // A slot past the end of the palette extends it, so a consumer can supply
    // a ninth colour without having to restate the first eight.
    palette[slot - 1] = value;
  }

  // A sparse array would hand chart.js `undefined` colours, so fill any gap
  // left by a consumer who set slot 10 but not slot 9.
  for (let index = 0; index < palette.length; index += 1) {
    palette[index] ??= CHART_KIT_PALETTE[index % CHART_KIT_PALETTE.length];
  }

  return palette;
}

/**
 * Builds a {@link ChartKitTheme} from resolved CSS on the chart's host.
 *
 * Only the palette, text colour and font have to come from anywhere: every
 * other value is derived from the text colour's luminance, so a consumer who
 * sets nothing at all still gets grid lines and tooltips that suit whichever
 * surface the chart has landed on. The derivation is the whole point of
 * reading at draw time — a dark-mode switch changes the inherited `color`, and
 * the chart follows without any input being rebound.
 */
export function readChartKitTheme(
  style: ChartKitStyleSource,
  paletteOverride?: readonly string[],
): ChartKitTheme {
  const text = read(style, CHART_KIT_CSS_PROPERTIES.text) ?? read(style, 'color') ?? FALLBACK_TEXT;

  // Luminance of the *text* tells us about the surface behind it: light text
  // means a dark surface. `null` (an unparseable colour such as `oklch()`)
  // is treated as a light theme, the commoner default.
  const textLuminance = relativeLuminance(text);
  const onDarkSurface = textLuminance !== null && textLuminance > 0.5;

  const backgroundColor = read(style, 'background-color');
  const surface =
    read(style, CHART_KIT_CSS_PROPERTIES.surface) ??
    (isTransparent(backgroundColor) ? (onDarkSurface ? '#16181d' : '#ffffff') : backgroundColor!);

  const tooltipBackground =
    read(style, CHART_KIT_CSS_PROPERTIES.tooltipBackground) ??
    (onDarkSurface ? 'rgba(244, 246, 250, 0.94)' : 'rgba(24, 26, 31, 0.92)');

  const tooltipText =
    read(style, CHART_KIT_CSS_PROPERTIES.tooltipText) ?? (onDarkSurface ? '#16181d' : '#f7f8fa');

  return {
    palette: readPalette(style, paletteOverride),
    text,
    muted: read(style, CHART_KIT_CSS_PROPERTIES.muted) ?? withAlpha(text, 0.74),
    grid: read(style, CHART_KIT_CSS_PROPERTIES.grid) ?? withAlpha(text, 0.09),
    surface,
    tooltipBackground,
    tooltipText,
    font: read(style, CHART_KIT_CSS_PROPERTIES.font) ?? read(style, 'font-family') ?? FALLBACK_FONT,
    fontSize: readSize(style, CHART_KIT_CSS_PROPERTIES.fontSize) ?? FALLBACK_FONT_SIZE,
    property: (name) => read(style, name),
  };
}

/** Colour for the series or slice at `index`, cycling through the palette. */
export function paletteColor(theme: ChartKitTheme, index: number): string {
  const { palette } = theme;
  if (palette.length === 0) {
    return CHART_KIT_PALETTE[index % CHART_KIT_PALETTE.length];
  }
  return palette[index % palette.length];
}

/**
 * The colour a series is drawn in, in precedence order:
 *
 * 1. `color` — a fixed colour, which cannot follow a theme change.
 * 2. `colorVar` — a custom property named by the series.
 * 3. `--chart-kit-series-<key>` — the convention that lets one service keep
 *    one identity colour across several charts.
 * 4. The palette slot for its position.
 *
 * Two through four are re-read on every draw, so all three follow a theme
 * change. Only the first does not, which is why the first is documented as
 * the route of last resort.
 */
export function seriesColor(
  theme: ChartKitTheme,
  series: Pick<ChartKitSeries, 'color' | 'colorVar' | 'key'>,
  index: number,
): string {
  if (series.color) {
    return series.color;
  }

  if (series.colorVar) {
    const named = theme.property(series.colorVar);
    if (named) {
      return named;
    }
  }

  if (series.key) {
    const keyed = theme.property(`${CHART_KIT_CSS_PROPERTIES.seriesPrefix}${series.key}`);
    if (keyed) {
      return keyed;
    }
  }

  return paletteColor(theme, index);
}

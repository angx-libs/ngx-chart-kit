import { describe, expect, it } from 'vitest';
import { paletteColor, readChartKitTheme, type ChartKitStyleSource } from './chart-kit-theme';
import { CHART_KIT_PALETTE } from './chart-kit-palette';
import { relativeLuminance, splitCssList, withAlpha } from './chart-kit-color';

/**
 * Stands in for `getComputedStyle(host)`. The real thing resolves inherited
 * properties such as `color` to an `rgb()` string and hands custom properties
 * back as the author wrote them, so the stub does the same.
 */
function styleWith(properties: Record<string, string>): ChartKitStyleSource {
  return { getPropertyValue: (property) => properties[property] ?? '' };
}

describe('splitCssList', () => {
  it('splits on top-level commas only, so rgb() survives', () => {
    expect(splitCssList('rgb(0, 118, 255), #e69f00 , hsl(140 60% 40%)')).toEqual([
      'rgb(0, 118, 255)',
      '#e69f00',
      'hsl(140 60% 40%)',
    ]);
  });

  it('drops empty entries from a trailing comma', () => {
    expect(splitCssList('#111, #222,')).toEqual(['#111', '#222']);
  });
});

describe('withAlpha', () => {
  it('flattens a hex colour to rgba', () => {
    expect(withAlpha('#0072b2', 0.5)).toBe('rgba(0, 114, 178, 0.5)');
  });

  it('expands three- and four-digit hex', () => {
    expect(withAlpha('#0af', 1)).toBe('rgba(0, 170, 255, 1)');
    expect(withAlpha('#0af8', 1)).toBe('rgba(0, 170, 255, 0.533)');
  });

  it('reads the legacy and the modern rgb() forms', () => {
    expect(withAlpha('rgb(10, 20, 30)', 0.5)).toBe('rgba(10, 20, 30, 0.5)');
    expect(withAlpha('rgb(10 20 30 / 50%)', 0.5)).toBe('rgba(10, 20, 30, 0.25)');
  });

  it('multiplies with an alpha the colour already had', () => {
    expect(withAlpha('rgba(0, 0, 0, 0.5)', 0.5)).toBe('rgba(0, 0, 0, 0.25)');
  });

  it('returns a colour it cannot parse unchanged', () => {
    // chart.js parses colours with its own parser, so handing it an
    // expression we mangled would be worse than handing it the original.
    expect(withAlpha('oklch(0.7 0.1 240)', 0.5)).toBe('oklch(0.7 0.1 240)');
    expect(withAlpha('tomato', 0.5)).toBe('tomato');
  });
});

describe('relativeLuminance', () => {
  it('bounds black and white', () => {
    expect(relativeLuminance('#000000')).toBeCloseTo(0, 5);
    expect(relativeLuminance('#ffffff')).toBeCloseTo(1, 5);
  });

  it('is null for a colour it cannot parse', () => {
    expect(relativeLuminance('color(display-p3 1 0 0)')).toBeNull();
  });
});

describe('readChartKitTheme', () => {
  it('falls back to the library palette when no custom property is set', () => {
    const theme = readChartKitTheme(styleWith({ color: 'rgb(21, 24, 29)' }));
    expect(theme.palette).toEqual(CHART_KIT_PALETTE);
  });

  it('reads the whole palette from --chart-kit-palette', () => {
    const theme = readChartKitTheme(
      styleWith({ '--chart-kit-palette': '#111111, rgb(2, 2, 2), #333333' }),
    );
    expect(theme.palette).toEqual(['#111111', 'rgb(2, 2, 2)', '#333333']);
  });

  it('lets a single --chart-kit-series-N override one slot of the default', () => {
    const theme = readChartKitTheme(styleWith({ '--chart-kit-series-2': '#ff0000' }));
    expect(theme.palette[0]).toBe(CHART_KIT_PALETTE[0]);
    expect(theme.palette[1]).toBe('#ff0000');
    expect(theme.palette[2]).toBe(CHART_KIT_PALETTE[2]);
  });

  it('extends the palette when a slot past the end is set, with no holes', () => {
    const theme = readChartKitTheme(styleWith({ '--chart-kit-series-10': '#abcdef' }));
    expect(theme.palette).toHaveLength(10);
    expect(theme.palette[9]).toBe('#abcdef');
    // Slot 9 was never set; it must still be a colour, not undefined.
    expect(theme.palette[8]).toBe(CHART_KIT_PALETTE[8 % CHART_KIT_PALETTE.length]);
  });

  it('prefers an explicit palette argument over the custom property', () => {
    const theme = readChartKitTheme(styleWith({ '--chart-kit-palette': '#111111' }), [
      '#222222',
      '#333333',
    ]);
    expect(theme.palette).toEqual(['#222222', '#333333']);
  });

  it('inherits the host text colour when --chart-kit-text is unset', () => {
    const theme = readChartKitTheme(styleWith({ color: 'rgb(21, 24, 29)' }));
    expect(theme.text).toBe('rgb(21, 24, 29)');
  });

  it('derives muted text and grid lines from the text colour', () => {
    const theme = readChartKitTheme(styleWith({ color: 'rgb(0, 0, 0)' }));
    expect(theme.muted).toBe('rgba(0, 0, 0, 0.74)');
    expect(theme.grid).toBe('rgba(0, 0, 0, 0.09)');
  });

  it('picks dark-surface defaults when the inherited text is light', () => {
    // This is the whole dark-mode story: nothing told the chart it was in dark
    // mode. Light text means a dark surface, and the derived colours follow.
    const light = readChartKitTheme(styleWith({ color: 'rgb(232, 234, 238)' }));
    expect(light.surface).toBe('#16181d');
    expect(light.tooltipBackground).toBe('rgba(244, 246, 250, 0.94)');
    expect(light.tooltipText).toBe('#16181d');

    const dark = readChartKitTheme(styleWith({ color: 'rgb(21, 24, 29)' }));
    expect(dark.surface).toBe('#ffffff');
    expect(dark.tooltipBackground).toBe('rgba(24, 26, 31, 0.92)');
    expect(dark.tooltipText).toBe('#f7f8fa');
  });

  it('uses the host background as the surface when it has one', () => {
    const theme = readChartKitTheme(
      styleWith({ color: 'rgb(21, 24, 29)', 'background-color': 'rgb(246, 247, 249)' }),
    );
    expect(theme.surface).toBe('rgb(246, 247, 249)');
  });

  it('ignores a fully transparent host background', () => {
    // An unset background computes to rgba(0, 0, 0, 0), which is not a colour
    // a pie slice border can be drawn in.
    const theme = readChartKitTheme(
      styleWith({ color: 'rgb(21, 24, 29)', 'background-color': 'rgba(0, 0, 0, 0)' }),
    );
    expect(theme.surface).toBe('#ffffff');
  });

  it('lets every derived value be overridden explicitly', () => {
    const theme = readChartKitTheme(
      styleWith({
        '--chart-kit-text': '#010203',
        '--chart-kit-muted': '#040506',
        '--chart-kit-grid': '#070809',
        '--chart-kit-surface': '#0a0b0c',
        '--chart-kit-tooltip-bg': '#0d0e0f',
        '--chart-kit-tooltip-text': '#101112',
        '--chart-kit-font': 'Inter, sans-serif',
      }),
    );
    expect(theme).toMatchObject({
      text: '#010203',
      muted: '#040506',
      grid: '#070809',
      surface: '#0a0b0c',
      tooltipBackground: '#0d0e0f',
      tooltipText: '#101112',
      font: 'Inter, sans-serif',
    });
  });

  it('inherits the host font stack when no font property is set', () => {
    const theme = readChartKitTheme(styleWith({ 'font-family': 'Inter, sans-serif' }));
    expect(theme.font).toBe('Inter, sans-serif');
  });

  it('still produces a usable theme from nothing at all', () => {
    // The server-rendered case: there is no computed style to read.
    const theme = readChartKitTheme(styleWith({}));
    expect(theme.palette).toEqual(CHART_KIT_PALETTE);
    expect(theme.text).toBe('#1f2328');
    expect(theme.font).toContain('system-ui');
  });
});

describe('paletteColor', () => {
  it('cycles once the palette runs out', () => {
    const theme = readChartKitTheme(styleWith({ '--chart-kit-palette': '#111, #222' }));
    expect(paletteColor(theme, 0)).toBe('#111');
    expect(paletteColor(theme, 1)).toBe('#222');
    expect(paletteColor(theme, 2)).toBe('#111');
  });

  it('falls back to the default palette if the theme has none', () => {
    expect(paletteColor({ ...readChartKitTheme(styleWith({})), palette: [] }, 1)).toBe(
      CHART_KIT_PALETTE[1],
    );
  });
});

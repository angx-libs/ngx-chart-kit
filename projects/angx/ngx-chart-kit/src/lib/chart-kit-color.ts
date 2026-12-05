/**
 * Colour helpers used by the theme reader.
 *
 * Everything here is pure string work, because the colours a chart draws with
 * arrive as CSS text — either resolved by `getComputedStyle` (always an
 * `rgb()` / `rgba()` form) or straight from a custom property, which
 * `getComputedStyle` hands back as the author's raw token (`#0af`, `tomato`,
 * `oklch(...)`). Anything this module cannot parse is passed through
 * unchanged rather than guessed at.
 */

const HEX = /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const RGB_FUNCTION = /^rgba?\(([^)]*)\)$/i;

/**
 * Splits a comma-separated list of CSS values, ignoring commas inside
 * parentheses so `rgb(0, 118, 255), #e69f00` yields two entries rather than
 * four. Used for the `--chart-kit-palette` custom property.
 */
export function splitCssList(value: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let current = '';

  for (const character of value) {
    if (character === '(') {
      depth += 1;
    } else if (character === ')') {
      depth = Math.max(depth - 1, 0);
    }

    if (character === ',' && depth === 0) {
      parts.push(current);
      current = '';
      continue;
    }

    current += character;
  }

  parts.push(current);
  return parts.map((part) => part.trim()).filter((part) => part.length > 0);
}

/** Parses a colour to `[r, g, b, a]`, or `null` if the form is unrecognised. */
function parseColor(color: string): [number, number, number, number] | null {
  const value = color.trim();

  if (HEX.test(value)) {
    const digits = value.slice(1);
    const expand = (text: string) =>
      text.length === 1 ? parseInt(text + text, 16) : parseInt(text, 16);
    const step = digits.length <= 4 ? 1 : 2;
    const channels: number[] = [];
    for (let index = 0; index < digits.length; index += step) {
      channels.push(expand(digits.slice(index, index + step)));
    }
    const [r = 0, g = 0, b = 0, a] = channels;
    return [r, g, b, a === undefined ? 1 : a / 255];
  }

  const functional = RGB_FUNCTION.exec(value);
  if (functional) {
    // Handles both the legacy `rgb(0, 0, 0)` and modern `rgb(0 0 0 / 50%)`
    // forms, which is what a computed style may contain.
    const [channels, alphaText] = functional[1].split('/');
    const numbers = channels
      .split(/[\s,]+/)
      .map((part) => part.trim())
      .filter((part) => part.length > 0);
    if (numbers.length < 3) {
      return null;
    }
    const toChannel = (part: string) =>
      part.endsWith('%') ? (Number.parseFloat(part) / 100) * 255 : Number.parseFloat(part);
    const toAlpha = (part: string | undefined) => {
      if (part === undefined) {
        return 1;
      }
      const trimmed = part.trim();
      return trimmed.endsWith('%') ? Number.parseFloat(trimmed) / 100 : Number.parseFloat(trimmed);
    };
    const rgb = numbers.slice(0, 3).map(toChannel);
    const alpha = toAlpha(alphaText ?? numbers[3]);
    if (rgb.some((channel) => !Number.isFinite(channel)) || !Number.isFinite(alpha)) {
      return null;
    }
    return [rgb[0], rgb[1], rgb[2], alpha];
  }

  return null;
}

/**
 * Returns `color` at the given opacity.
 *
 * chart.js parses every colour it is handed with its own parser, so a
 * `color-mix()` expression — the obvious CSS answer — would reach it and be
 * dropped. Flattening the alpha here keeps what chart.js receives to plain
 * `rgba()`. A colour this module cannot parse is returned unchanged, so a chart
 * styled with `oklch()` draws in solid colour rather than not at all.
 */
export function withAlpha(color: string, alpha: number): string {
  const parsed = parseColor(color);
  if (!parsed) {
    return color;
  }
  const [r, g, b, existing] = parsed;
  const round = (channel: number) => Math.round(Math.min(Math.max(channel, 0), 255));
  const combined = Math.min(Math.max(existing * alpha, 0), 1);
  return `rgba(${round(r)}, ${round(g)}, ${round(b)}, ${Number(combined.toFixed(3))})`;
}

/**
 * Relative luminance per WCAG 2.1, or `null` for an unparseable colour.
 * The component uses it to decide whether it is drawing on a light or a dark
 * surface, which is the only thing it needs to know to pick sensible defaults
 * for a consumer who has set no custom properties at all.
 */
export function relativeLuminance(color: string): number | null {
  const parsed = parseColor(color);
  if (!parsed) {
    return null;
  }
  const [r, g, b] = parsed;
  const channel = (value: number) => {
    const sRgb = value / 255;
    return sRgb <= 0.03928 ? sRgb / 12.92 : Math.pow((sRgb + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

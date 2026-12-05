import { beforeEach, describe, expect, it } from 'vitest';
import { Chart } from 'chart.js';
import { loadChartJs, resetChartJsLoaderForTesting } from './chart-js-loader';

/**
 * These run against the real chart.js, because what is being checked is what
 * chart.js's registry ends up holding — the point of registering per form is
 * that a bar-chart-only application does not carry the radar controller, and
 * only the registry can confirm that.
 *
 * chart.js's registry is module state, so the assertions are ordered: nothing
 * can un-register a controller once it is in.
 */
function isRegistered(controller: string): boolean {
  try {
    Chart.registry.getController(controller);
    return true;
  } catch {
    return false;
  }
}

describe('loadChartJs', () => {
  beforeEach(() => {
    resetChartJsLoaderForTesting();
  });

  it('registers only what the requested form needs', async () => {
    expect(isRegistered('bar')).toBe(false);
    expect(isRegistered('radar')).toBe(false);

    await loadChartJs(['bar']);

    expect(isRegistered('bar')).toBe(true);
    // The whole reason not to import `chart.js/auto`.
    expect(isRegistered('radar')).toBe(false);
    expect(isRegistered('doughnut')).toBe(false);
  });

  it('registers a second form on demand without disturbing the first', async () => {
    await loadChartJs(['bar']);
    await loadChartJs(['radar']);

    expect(isRegistered('bar')).toBe(true);
    expect(isRegistered('radar')).toBe(true);
  });

  it('resolves to the same Chart constructor every time', async () => {
    const first = await loadChartJs(['bar']);
    const second = await loadChartJs(['line']);
    expect(first).toBe(second);
    expect(first).toBe(Chart);
  });

  it('registers the scales a cartesian chart needs', async () => {
    await loadChartJs(['line']);
    expect(Chart.registry.getScale('category')).toBeDefined();
    expect(Chart.registry.getScale('linear')).toBeDefined();
  });
});

describe('Chart.defaults', () => {
  /**
   * An application can mix this library with another chart.js wrapper, and
   * the two share one `Chart` and one registry. Writing to `Chart.defaults`
   * would silently restyle that other wrapper's charts, so this library
   * styles everything per instance instead. This test holds it to that.
   *
   * Registering a controller *adds* its own entry under `datasets`, `scales`
   * and `plugins` — that is what registration is, and any wrapper does it.
   * What would be rude is changing a value that was already there, so that
   * is what is asserted.
   */
  function defaultsSnapshot() {
    return JSON.parse(
      JSON.stringify({
        color: Chart.defaults.color,
        backgroundColor: Chart.defaults.backgroundColor,
        borderColor: Chart.defaults.borderColor,
        font: Chart.defaults.font,
        responsive: Chart.defaults.responsive,
        maintainAspectRatio: Chart.defaults.maintainAspectRatio,
        plugins: Chart.defaults.plugins,
        datasets: Chart.defaults.datasets,
        scales: Chart.defaults.scales,
      }),
    ) as Record<string, unknown>;
  }

  /** Every key present in `before` whose value differs in `after`. */
  function changedKeys(before: unknown, after: unknown, path = ''): string[] {
    if (JSON.stringify(before) === JSON.stringify(after)) {
      return [];
    }
    if (
      typeof before !== 'object' ||
      before === null ||
      typeof after !== 'object' ||
      after === null ||
      Array.isArray(before)
    ) {
      return [path || '(root)'];
    }

    const left = before as Record<string, unknown>;
    const right = after as Record<string, unknown>;
    return Object.keys(left).flatMap((key) =>
      changedKeys(left[key], right[key], path ? `${path}.${key}` : key),
    );
  }

  it('changes no default that was already there', async () => {
    const before = defaultsSnapshot();

    await loadChartJs(['bar']);
    await loadChartJs(['line', 'doughnut', 'radar']);

    expect(changedKeys(before, defaultsSnapshot())).toEqual([]);
  });

  it('leaves the global styling defaults exactly as chart.js shipped them', async () => {
    const color = Chart.defaults.color;
    const font = JSON.stringify(Chart.defaults.font);

    await loadChartJs(['bar', 'line', 'pie']);

    expect(Chart.defaults.color).toBe(color);
    expect(JSON.stringify(Chart.defaults.font)).toBe(font);
  });
});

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

    await loadChartJs('bar');

    expect(isRegistered('bar')).toBe(true);
    // The whole reason not to import `chart.js/auto`.
    expect(isRegistered('radar')).toBe(false);
    expect(isRegistered('doughnut')).toBe(false);
  });

  it('registers a second form on demand without disturbing the first', async () => {
    await loadChartJs('bar');
    await loadChartJs('radar');

    expect(isRegistered('bar')).toBe(true);
    expect(isRegistered('radar')).toBe(true);
  });

  it('resolves to the same Chart constructor every time', async () => {
    const first = await loadChartJs('bar');
    const second = await loadChartJs('line');
    expect(first).toBe(second);
    expect(first).toBe(Chart);
  });

  it('registers the scales a cartesian chart needs', async () => {
    await loadChartJs('line');
    expect(Chart.registry.getScale('category')).toBeDefined();
    expect(Chart.registry.getScale('linear')).toBeDefined();
  });
});

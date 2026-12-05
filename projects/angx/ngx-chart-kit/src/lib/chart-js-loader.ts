import type { ChartKitType } from './chart-kit.types';

/**
 * Loads chart.js on first use, and registers only the pieces the requested
 * chart forms need.
 *
 * Two problems are solved here. The first is bundle size: chart.js is around
 * 200 kB, and a static import would put all of it in whichever chunk the
 * consuming component lands in — typically the initial one. A dynamic
 * `import()` leaves it in a chunk of its own that is fetched the first time a
 * chart is actually drawn, so an application that renders no chart on its
 * landing route pays nothing for having the library installed.
 *
 * The second is tree shaking. `chart.js/auto` registers every controller,
 * scale, element and plugin, which is the single biggest reason chart.js
 * wrappers are large. Registering per form keeps a bar-chart-only application
 * from carrying the radar controller.
 *
 * Nothing here touches `Chart.defaults`. An application mixing this library
 * with another chart.js wrapper shares one registry with it, and silently
 * restyling that other wrapper's charts would be a genuinely nasty surprise.
 * `chart-js-loader.spec.ts` holds it to that.
 *
 * The module promise and the set of registered forms are module-level, so the
 * cost is paid once per application rather than once per component instance.
 */
type ChartJsModule = typeof import('chart.js');

let modulePromise: Promise<ChartJsModule> | null = null;
const registeredForms = new Set<ChartKitType>();

/** The chart.js exports each form needs registered. */
function registrablesFor(module: ChartJsModule, type: ChartKitType): unknown[] {
  const shared = [module.Legend, module.Tooltip];

  switch (type) {
    case 'bar':
    case 'hbar':
      return [
        ...shared,
        module.BarController,
        module.BarElement,
        module.CategoryScale,
        module.LinearScale,
      ];

    case 'line':
    case 'area':
      return [
        ...shared,
        module.LineController,
        module.LineElement,
        module.PointElement,
        module.CategoryScale,
        module.LinearScale,
        // Only `area` fills, but line and area share a chart instance that can
        // be switched between them without a rebuild, so the filler plugin has
        // to be present for both.
        module.Filler,
      ];

    case 'pie':
      return [...shared, module.PieController, module.ArcElement];

    case 'doughnut':
      return [...shared, module.DoughnutController, module.ArcElement];

    case 'radar':
      return [
        ...shared,
        module.RadarController,
        module.LineElement,
        module.PointElement,
        module.RadialLinearScale,
        module.Filler,
      ];
  }
}

/**
 * Resolves to chart.js's `Chart` constructor with everything `forms` needs
 * registered. Safe to call on every draw: the import is cached and
 * registration is skipped for a form already seen.
 *
 * It takes a list rather than one form because a mixed chart — a line over
 * bars — needs two controllers registered before it can be constructed.
 */
export async function loadChartJs(
  forms: readonly ChartKitType[],
): Promise<ChartJsModule['Chart']> {
  modulePromise ??= import('chart.js');
  const module = await modulePromise;

  const missing = forms.filter((form) => !registeredForms.has(form));
  if (missing.length > 0) {
    const registrables = missing.flatMap((form) => registrablesFor(module, form));
    // `Chart.register` de-duplicates internally, so the overlap between forms
    // (the category scale, the legend) costs nothing.
    module.Chart.register(
      ...(registrables as Parameters<typeof module.Chart.register>),
    );
    for (const form of missing) {
      registeredForms.add(form);
    }
  }

  return module.Chart;
}

/**
 * Forgets the cached module and registrations. Exists for tests, which need
 * each case to start from "chart.js has not been loaded yet"; an application
 * has no reason to call it.
 */
export function resetChartJsLoaderForTesting(): void {
  modulePromise = null;
  registeredForms.clear();
}

import { InjectionToken, type Provider } from '@angular/core';

/**
 * Document attributes that, when they change, mean the theme changed.
 *
 * The defaults cover the conventions in common use — including Bootstrap's
 * `data-bs-theme`, since "a class on `<html>`" is not the only way anyone
 * switches themes. If your switcher sets something else, provide your own
 * list rather than calling `refreshTheme()` from every page.
 */
export const CHART_KIT_THEME_ATTRIBUTES = new InjectionToken<readonly string[]>(
  'CHART_KIT_THEME_ATTRIBUTES',
  {
    providedIn: 'root',
    factory: () => DEFAULT_CHART_KIT_THEME_ATTRIBUTES,
  },
);

/** The attributes watched when nothing else is provided. */
export const DEFAULT_CHART_KIT_THEME_ATTRIBUTES: readonly string[] = [
  'class',
  'style',
  'data-theme',
  'data-mode',
  'data-color-scheme',
  // Bootstrap 5.3+.
  'data-bs-theme',
  // Common in Tailwind and Material setups.
  'data-color-mode',
  'color-scheme',
];

/**
 * Watches these attributes, in addition to the defaults, for a theme change.
 *
 * ```ts
 * provideChartKitThemeAttributes('data-bs-theme', 'data-house-theme')
 * ```
 */
export function provideChartKitThemeAttributes(...attributes: string[]): Provider {
  return {
    provide: CHART_KIT_THEME_ATTRIBUTES,
    useValue: [...new Set([...DEFAULT_CHART_KIT_THEME_ATTRIBUTES, ...attributes])],
  };
}

/**
 * Whether to watch `<head>` for stylesheet changes as well as attributes.
 *
 * A theme switcher that swaps a stylesheet, or rewrites a `<link>`'s `media`
 * attribute, changes every custom property on the page without touching a
 * single attribute on `<html>`. Watching `<head>` catches that; it is on by
 * default because the mutations it observes are rare, and off is available
 * for a page that rewrites `<head>` constantly for some other reason.
 */
export const CHART_KIT_WATCH_STYLESHEETS = new InjectionToken<boolean>(
  'CHART_KIT_WATCH_STYLESHEETS',
  { providedIn: 'root', factory: () => true },
);

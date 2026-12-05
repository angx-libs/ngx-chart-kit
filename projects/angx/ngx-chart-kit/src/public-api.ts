/*
 * Public API Surface of @angx/ngx-chart-kit
 *
 * Deliberately narrow. The component and its data types are the API; the
 * helpers below are exported because a consumer with a custom renderer or a
 * test of their own has a real use for them, and because the accessible table
 * is the library's point and worth being able to build directly.
 */

export { NgxChartKitComponent } from './lib/ngx-chart-kit.component';

export type {
  ChartKitAxes,
  ChartKitAxis,
  ChartKitAxisFormat,
  ChartKitCategoryFormat,
  ChartKitData,
  ChartKitHidden,
  ChartKitLegendPosition,
  ChartKitPoint,
  ChartKitSeries,
  ChartKitSeriesStyle,
  ChartKitSeriesType,
  ChartKitTableCell,
  ChartKitTableMode,
  ChartKitTableModel,
  ChartKitTableRow,
  ChartKitTheme,
  ChartKitType,
  ChartKitValueContext,
  ChartKitValueFormat,
} from './lib/chart-kit.types';

export { CHART_KIT_PALETTE, CHART_KIT_CSS_PROPERTIES } from './lib/chart-kit-palette';

export {
  CHART_KIT_THEME_ATTRIBUTES,
  CHART_KIT_WATCH_STYLESHEETS,
  DEFAULT_CHART_KIT_THEME_ATTRIBUTES,
  provideChartKitThemeAttributes,
} from './lib/chart-kit-tokens';

export {
  CHART_KIT_NOTHING_HIDDEN,
  buildChartKitTable,
  chartKitLabels,
  chartKitRowCount,
  chartKitSeriesTotal,
  chartKitTableToCsv,
  createDefaultValueFormat,
  formatShare,
  toChartValue,
  type ChartKitTableInput,
} from './lib/chart-kit-table';

export {
  paletteColor,
  readChartKitTheme,
  seriesColor,
  type ChartKitStyleSource,
} from './lib/chart-kit-theme';

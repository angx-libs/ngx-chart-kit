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
  ChartKitData,
  ChartKitSeries,
  ChartKitType,
  ChartKitTableMode,
  ChartKitTableCell,
  ChartKitTableModel,
  ChartKitTableRow,
  ChartKitTheme,
  ChartKitPoint,
  ChartKitValueContext,
  ChartKitValueFormat,
} from './lib/chart-kit.types';

export { CHART_KIT_PALETTE, CHART_KIT_CSS_PROPERTIES } from './lib/chart-kit-palette';

export {
  buildChartKitTable,
  chartKitLabels,
  chartKitRowCount,
  createDefaultValueFormat,
  toChartValue,
  type ChartKitTableInput,
} from './lib/chart-kit-table';

export { readChartKitTheme, paletteColor, type ChartKitStyleSource } from './lib/chart-kit-theme';

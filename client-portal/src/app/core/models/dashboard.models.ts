import { ModuleKey } from '@app/core/auth/auth.models';
import { IconName } from '@app/shared/icons/icons';

export interface StatCardData {
  id: string;
  title: string;
  value: number;
  format: 'number' | 'currency' | 'percent';
  /** Shown instead of the formatted value, e.g. "1h 12m". */
  display?: string;
  /** Change in percent; the text after it defaults to "this month". */
  change: number;
  caption?: string;
  icon: IconName;
  trend: number[];
  highlighted?: boolean;
}

export interface MonthlySalesPoint {
  month: string;
  sales: number;
  /** Money taken in that month, in dollars. */
  revenue: number;
}

export interface MonthlySales {
  year: number;
  points: MonthlySalesPoint[];
}

export type GrowthPeriod = 'weekly' | 'monthly' | 'yearly';

export interface UserGrowthPoint {
  /** Short axis label. */
  label: string;
  /** Long label shown in the tooltip. */
  name: string;
  /** Total users at this point (line + area). */
  total: number;
  /** New signups in this bucket (bars). */
  signups: number;
  /** Total users one period earlier (grey line). */
  lastYear: number;
}

export interface BrandShare {
  name: string;
  /** Orders placed for this brand. */
  orders: number;
  /** Percent of total sales. */
  share: number;
  color: string;
  textColor: string;
}

/** The growth chart's points for one period. */
export interface UserGrowth {
  period: GrowthPeriod;
  points: UserGrowthPoint[];
}

/** Everything the dashboard page draws, as `GET /dashboard` returns it. */
export interface DashboardOverview {
  stats: StatCardData[];
  monthlySales: MonthlySales;
  userGrowth: UserGrowth;
  topBrands: BrandShare[];
}

/** A notification as the API returns it; `read` is true once the signed-in member has read it. */
export interface AppNotification {
  id: string;
  icon: IconName;
  title: string;
  text: string;
  createdAt: string;
  read: boolean;
}

export interface NavItem {
  label: string;
  path: string;
  icon: IconName;
  /** The permission-matrix area that guards the page; left out for pages everyone may open. */
  module?: ModuleKey;
}

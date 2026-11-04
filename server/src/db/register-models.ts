import { Admin } from '../modules/admins/admin.model';
import { RefreshToken } from '../modules/auth/refresh-token.model';
import { Car } from '../modules/cars/car.model';
import { ContentItem } from '../modules/content/content.model';
import { Lead } from '../modules/crm/lead.model';
import { Stage } from '../modules/crm/stage.model';
import { Notification } from '../modules/notifications/notification.model';
import { Order } from '../modules/orders/order.model';
import { Report, ReportRun } from '../modules/reports/report.model';
import { ScheduledReport } from '../modules/reports/schedule.model';
import { Role } from '../modules/roles/role.model';
import { BusinessSetting } from '../modules/settings/setting.model';
import { SupportChannel } from '../modules/support/channel.model';
import { Ticket } from '../modules/support/ticket.model';
import { Transaction } from '../modules/transactions/transaction.model';
import { User } from '../modules/users/user.model';

/** Importing this file registers every model; scripts use it to reach all collections. */
export const MODELS = [
  Admin,
  Role,
  RefreshToken,
  Car,
  User,
  Order,
  Transaction,
  ContentItem,
  Stage,
  Lead,
  Report,
  ReportRun,
  ScheduledReport,
  Ticket,
  SupportChannel,
  Notification,
  BusinessSetting,
] as const;

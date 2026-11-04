import type { Model } from 'mongoose';
import { ensureSequenceAtLeast } from '../db/sequence';
import { Car } from '../modules/cars/car.model';
import { ContentItem } from '../modules/content/content.model';
import { Lead } from '../modules/crm/lead.model';
import { Stage } from '../modules/crm/stage.model';
import { Notification } from '../modules/notifications/notification.model';
import { Order } from '../modules/orders/order.model';
import { Report, ReportRun } from '../modules/reports/report.model';
import { ScheduledReport } from '../modules/reports/schedule.model';
import { BusinessSetting, DEFAULT_BUSINESS } from '../modules/settings/setting.model';
import { SupportChannel } from '../modules/support/channel.model';
import { Ticket } from '../modules/support/ticket.model';
import { Transaction } from '../modules/transactions/transaction.model';
import { User } from '../modules/users/user.model';
import { Counter } from '../db/sequence';
import * as data from './sample-data';
import { generateBulkData } from './generator';
import { daysBefore, fromMock, hoursBefore, stamp } from './mock-dates';

/** Collections owned by the sample data. Team accounts and roles are never touched here. */
const SAMPLE_MODELS: Model<any>[] = [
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
  Counter,
];

export interface SampleOptions {
  /** Delete the existing sample data first (otherwise filled collections are left alone). */
  fresh?: boolean;
  /** Extra generated customers/orders/payments; see generator.ts. 0 = none. */
  volume?: number;
  now?: Date;
}

export type SampleReport = Record<string, number | 'skipped'>;

/** Runs `insert` only when the collection is empty, so seeding twice never duplicates data. */
async function seedOnce(
  report: SampleReport,
  name: string,
  isEmpty: () => Promise<boolean>,
  insert: () => Promise<number>,
): Promise<void> {
  report[name] = (await isEmpty()) ? await insert() : 'skipped';
}

export async function seedSampleData(options: SampleOptions = {}): Promise<SampleReport> {
  const { fresh = false, volume = 0, now = new Date() } = options;
  const report: SampleReport = {};

  if (fresh) {
    await Promise.all(SAMPLE_MODELS.map((model) => model.deleteMany({})));
  }
  const empty = (model: { estimatedDocumentCount(): Promise<number> }) => async () =>
    (await model.estimatedDocumentCount()) === 0;

  await seedOnce(report, 'cars', empty(Car), async () => {
    const cars = await Car.insertMany(
      data.CARS.map(({ listed, ...car }) => {
        const listedAt = fromMock(listed, now);
        return { ...car, listedAt, ...stamp(listedAt) };
      }),
      { timestamps: false },
    );
    return cars.length;
  });

  await seedOnce(report, 'users', empty(User), async () => {
    const users = await User.insertMany(
      data.USERS.map(({ joined, lastActive, ...user }) => {
        const createdAt = fromMock(joined, now);
        return { ...user, lastActiveAt: fromMock(lastActive, now), ...stamp(createdAt) };
      }),
      { timestamps: false },
    );
    return users.length;
  });

  await seedOnce(report, 'orders', empty(Order), async () => {
    const [users, cars] = await Promise.all([User.find(), Car.find()]);
    const docs = data.ORDERS.flatMap((order) => {
      const customer = users.find((user) => user.name === order.customer);
      const car = cars.find((candidate) =>
        `${candidate.brand} ${candidate.name}`.startsWith(order.car),
      );
      if (!customer || !car) {
        return []; // the matching customer or car was removed; skip rather than fail
      }
      const orderedAt = fromMock(order.date, now);
      return [
        {
          number: order.number,
          customerId: customer._id,
          customerName: customer.name,
          carId: car._id,
          carLabel: `${car.brand} ${car.name}`,
          carBrand: car.brand,
          amount: order.amount,
          payment: order.payment,
          status: order.status,
          channel: order.channel,
          orderedAt,
          ...stamp(orderedAt),
        },
      ];
    });
    await Order.insertMany(docs, { timestamps: false });
    await ensureSequenceAtLeast('order', 2041);
    return docs.length;
  });

  await seedOnce(report, 'transactions', empty(Transaction), async () => {
    const docs = data.TRANSACTIONS.map(({ date, ...txn }) => {
      const occurredAt = fromMock(date, now);
      return { ...txn, occurredAt, ...stamp(occurredAt) };
    });
    await Transaction.insertMany(docs, { timestamps: false });
    await ensureSequenceAtLeast('transaction', 90821);
    return docs.length;
  });

  await seedOnce(report, 'content', empty(ContentItem), async () => {
    const items = await ContentItem.insertMany(
      data.CONTENT.map(({ updated, ...item }, index) => {
        const updatedAt = fromMock(updated, now);
        return { ...item, ...stamp(daysBefore(updatedAt, 5 + index), updatedAt) };
      }),
      { timestamps: false },
    );
    return items.length;
  });

  await seedOnce(report, 'pipeline', empty(Stage), async () => {
    const stages = await Stage.insertMany(data.STAGES.map((stage, order) => ({ ...stage, order })));
    const leads = stages.flatMap((stage) =>
      (data.LEADS[stage.name] ?? []).map(({ followUp, ...lead }, position) => ({
        ...lead,
        stageId: stage._id,
        position,
        won: stage.kind === 'won',
        followUpAt: followUp ? fromMock(followUp, now) : undefined,
        ...stamp(daysBefore(now, 3 + position * 4 + stage.order * 5)),
      })),
    );
    await Lead.insertMany(leads, { timestamps: false });
    return leads.length;
  });

  await seedOnce(report, 'tickets', empty(Ticket), async () => {
    const tickets = data.TICKETS.map(({ updated, ...ticket }, index) => {
      const updatedAt = fromMock(updated, now);
      const closed = ticket.status === 'Resolved' || ticket.status === 'Closed';
      return {
        ...ticket,
        resolvedAt: closed ? updatedAt : undefined,
        ...stamp(hoursBefore(updatedAt, 4 + index * 3), updatedAt),
      };
    });
    await Ticket.insertMany(tickets, { timestamps: false });
    await ensureSequenceAtLeast('ticket', 1042);
    return tickets.length;
  });

  await seedOnce(report, 'supportChannels', empty(SupportChannel), async () => {
    const channels = await SupportChannel.insertMany(
      data.CHANNELS.map((channel, order) => ({ ...channel, order })),
    );
    return channels.length;
  });

  await seedOnce(report, 'reports', empty(Report), async () => {
    const reports = await Report.insertMany(
      data.REPORTS.map(({ lastGenerated, ...report }) => ({
        ...report,
        lastGeneratedAt: fromMock(lastGenerated, now),
      })),
    );
    return reports.length;
  });

  await seedOnce(report, 'reportRuns', empty(ReportRun), async () => {
    // One recorded run per report that has been generated, so the statistics start non-empty.
    const reports = await Report.find();
    const runs = reports.map((entry, index) => ({
      reportId: entry._id,
      format: 'CSV' as const,
      rowCount: 40 + index * 25,
      ...stamp(entry.lastGeneratedAt ?? now),
    }));
    await ReportRun.insertMany(runs, { timestamps: false });
    return runs.length;
  });

  await seedOnce(report, 'schedules', empty(ScheduledReport), async () => {
    const schedules = await ScheduledReport.insertMany(
      data.SCHEDULES.map(({ nextRun, ...schedule }) => ({
        ...schedule,
        nextRunAt: fromMock(nextRun, now),
      })),
    );
    return schedules.length;
  });

  await seedOnce(report, 'notifications', empty(Notification), async () => {
    const notifications = await Notification.insertMany(
      data.NOTIFICATIONS.map(({ time, ...notification }) => ({
        ...notification,
        ...stamp(fromMock(time, now)),
      })),
      { timestamps: false },
    );
    return notifications.length;
  });

  await seedOnce(report, 'settings', empty(BusinessSetting), async () => {
    await BusinessSetting.create({ key: 'business', ...DEFAULT_BUSINESS });
    return 1;
  });

  if (volume > 0) {
    const generated = await generateBulkData(volume, await Car.find(), now);
    report['bulkUsers'] = generated.users;
    report['bulkOrders'] = generated.orders;
    report['bulkTransactions'] = generated.transactions;
  }
  return report;
}

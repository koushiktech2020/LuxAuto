import type { Model } from 'mongoose';
import { searchFilter } from '../../common/pagination';
import { Car } from '../cars/car.model';
import { Lead } from '../crm/lead.model';
import { Order } from '../orders/order.model';
import { allows, type AccessMap, type ModuleKey } from '../roles/permissions';
import { Transaction } from '../transactions/transaction.model';
import { User } from '../users/user.model';

/** Most results per kind, so one broad term cannot crowd the others out. */
const PER_KIND = 3;

export interface SearchResult {
  kind: 'Car' | 'Order' | 'User' | 'Transaction' | 'Lead';
  id: string;
  title: string;
  subtitle: string;
  /** What to type into the destination page's own search box to find this record there. */
  query: string;
}

interface Source {
  kind: SearchResult['kind'];
  module: ModuleKey;
  // Each source searches its own model, so the document type differs per entry.
  model: Model<any>;
  fields: string[];
  describe(doc: any): Pick<SearchResult, 'title' | 'subtitle' | 'query'>;
}

const SOURCES: Source[] = [
  {
    kind: 'Car',
    module: 'cars',
    model: Car,
    fields: ['name', 'brand'],
    describe: (car) => ({
      title: `${car.brand} ${car.name}`,
      subtitle: `${car.year} · ${car.status}`,
      query: car.name,
    }),
  },
  {
    kind: 'Order',
    module: 'orders',
    model: Order,
    fields: ['number', 'customerName', 'carLabel'],
    describe: (order) => ({
      title: `${order.number} · ${order.customerName}`,
      subtitle: `${order.carLabel} · ${order.status}`,
      query: order.number,
    }),
  },
  {
    kind: 'User',
    module: 'users',
    model: User,
    fields: ['name', 'email'],
    describe: (user) => ({
      title: user.name,
      subtitle: `${user.email} · ${user.role}`,
      query: user.name,
    }),
  },
  {
    kind: 'Transaction',
    module: 'transactions',
    model: Transaction,
    fields: ['reference', 'party'],
    describe: (txn) => ({
      title: `${txn.reference} · ${txn.party}`,
      subtitle: `${txn.type} · ${txn.status}`,
      query: txn.reference,
    }),
  },
  {
    kind: 'Lead',
    module: 'crm',
    model: Lead,
    fields: ['name', 'car'],
    describe: (lead) => ({ title: lead.name, subtitle: lead.car, query: lead.name }),
  },
];

/** Searches every area the caller is allowed to see; areas they cannot see are skipped. */
export async function searchEverything(term: string, access: AccessMap): Promise<SearchResult[]> {
  const visible = SOURCES.filter((source) => allows(access[source.module], 'view'));

  const found = await Promise.all(
    visible.map(async (source) => {
      const docs = await source.model.find(searchFilter(term, source.fields)).limit(PER_KIND);
      return docs.map((doc): SearchResult => ({
        kind: source.kind,
        id: doc.id,
        ...source.describe(doc),
      }));
    }),
  );
  return found.flat();
}

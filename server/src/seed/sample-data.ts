/*
 * Sample records for development and demos: the same business the Angular mock showed, now
 * stored in the database. Dates are written as the mock wrote them ("12 Sep 2025",
 * "5 min ago") and converted by mock-dates.ts when seeding.
 */

import type { BadgeTone } from '../modules/roles/permissions';
import type { CarStatus } from '../modules/cars/car.model';
import type { ContentStatus, ContentType } from '../modules/content/content.model';
import type { OrderChannel, OrderPayment, OrderStatus } from '../modules/orders/order.model';
import type { ReportFormat, ReportKey } from '../modules/reports/report.model';
import type { ScheduleFrequency, ScheduleStatus } from '../modules/reports/schedule.model';
import type { TicketPriority, TicketStatus } from '../modules/support/ticket.model';
import type {
  TransactionMethod,
  TransactionStatus,
  TransactionType,
} from '../modules/transactions/transaction.model';
import type { UserRole, UserStatus } from '../modules/users/user.model';
import type { NotificationKind } from '../modules/notifications/notification.model';
import type { StageKind } from '../modules/crm/stage.model';

export const CARS: {
  name: string;
  brand: string;
  year: number;
  price: number;
  mileage: number;
  status: CarStatus;
  listed: string;
}[] = [
  {
    name: 'Ghost Series II',
    brand: 'Rolls-Royce',
    year: 2024,
    price: 389000,
    mileage: 1200,
    status: 'Available',
    listed: '12 Sep 2025',
  },
  {
    name: 'Cullinan Black Badge',
    brand: 'Rolls-Royce',
    year: 2023,
    price: 412000,
    mileage: 5400,
    status: 'Reserved',
    listed: '08 Sep 2025',
  },
  {
    name: '296 GTB',
    brand: 'Ferrari',
    year: 2024,
    price: 322000,
    mileage: 800,
    status: 'Available',
    listed: '05 Sep 2025',
  },
  {
    name: 'Roma Spider',
    brand: 'Ferrari',
    year: 2023,
    price: 258000,
    mileage: 7200,
    status: 'Sold',
    listed: '29 Aug 2025',
  },
  {
    name: 'Continental GT Speed',
    brand: 'Bentley',
    year: 2024,
    price: 279000,
    mileage: 2100,
    status: 'Available',
    listed: '27 Aug 2025',
  },
  {
    name: 'Bentayga EWB',
    brand: 'Bentley',
    year: 2023,
    price: 246000,
    mileage: 9800,
    status: 'In Service',
    listed: '21 Aug 2025',
  },
  {
    name: '911 Turbo S',
    brand: 'Porsche',
    year: 2024,
    price: 236000,
    mileage: 3100,
    status: 'Available',
    listed: '18 Aug 2025',
  },
  {
    name: 'Taycan Turbo GT',
    brand: 'Porsche',
    year: 2024,
    price: 231000,
    mileage: 1500,
    status: 'Reserved',
    listed: '14 Aug 2025',
  },
  {
    name: 'Urus Performante',
    brand: 'Lamborghini',
    year: 2023,
    price: 268000,
    mileage: 6400,
    status: 'Available',
    listed: '10 Aug 2025',
  },
  {
    name: 'Huracán Tecnica',
    brand: 'Lamborghini',
    year: 2022,
    price: 241000,
    mileage: 11200,
    status: 'Sold',
    listed: '02 Aug 2025',
  },
  {
    name: 'Phantom Extended',
    brand: 'Rolls-Royce',
    year: 2022,
    price: 455000,
    mileage: 14800,
    status: 'Available',
    listed: '26 Jul 2025',
  },
  {
    name: 'Flying Spur Azure',
    brand: 'Bentley',
    year: 2022,
    price: 214000,
    mileage: 16300,
    status: 'Sold',
    listed: '19 Jul 2025',
  },
];

export const USERS: {
  name: string;
  email: string;
  role: UserRole;
  status: UserStatus;
  joined: string;
  lastActive: string;
}[] = [
  {
    name: 'Arjun Mehta',
    email: 'arjun.mehta@mail.example',
    role: 'Buyer',
    status: 'Active',
    joined: '14 Jan 2025',
    lastActive: '5 min ago',
  },
  {
    name: 'Sara Khan',
    email: 'sara.khan@mail.example',
    role: 'Buyer',
    status: 'Active',
    joined: '02 Feb 2025',
    lastActive: '32 min ago',
  },
  {
    name: 'Rahul Das',
    email: 'rahul.das@mail.example',
    role: 'Buyer',
    status: 'Pending',
    joined: '28 Sep 2025',
    lastActive: '1 hour ago',
  },
  {
    name: 'Meera Iyer',
    email: 'meera.iyer@mail.example',
    role: 'Seller',
    status: 'Active',
    joined: '19 Mar 2025',
    lastActive: '3 hours ago',
  },
  {
    name: 'Vikram Sen',
    email: 'vikram.sen@mail.example',
    role: 'Dealer',
    status: 'Active',
    joined: '07 Apr 2025',
    lastActive: 'Yesterday',
  },
  {
    name: 'Anita Roy',
    email: 'anita.roy@mail.example',
    role: 'Buyer',
    status: 'Inactive',
    joined: '23 Apr 2025',
    lastActive: '12 days ago',
  },
  {
    name: 'Karan Malhotra',
    email: 'karan.m@mail.example',
    role: 'Dealer',
    status: 'Active',
    joined: '11 May 2025',
    lastActive: 'Today',
  },
  {
    name: 'Nisha Paul',
    email: 'nisha.paul@mail.example',
    role: 'Seller',
    status: 'Suspended',
    joined: '30 May 2025',
    lastActive: '3 weeks ago',
  },
  {
    name: 'Sameer Khan',
    email: 'sameer.khan@mail.example',
    role: 'Buyer',
    status: 'Active',
    joined: '16 Jun 2025',
    lastActive: '2 days ago',
  },
  {
    name: 'Priya Nair',
    email: 'priya.nair@mail.example',
    role: 'Buyer',
    status: 'Active',
    joined: '01 Jul 2025',
    lastActive: 'Today',
  },
  {
    name: 'Dev Patel',
    email: 'dev.patel@mail.example',
    role: 'Dealer',
    status: 'Inactive',
    joined: '18 Jul 2025',
    lastActive: '9 days ago',
  },
  {
    name: 'Ishita Bose',
    email: 'ishita.bose@mail.example',
    role: 'Buyer',
    status: 'Pending',
    joined: '25 Sep 2025',
    lastActive: '2 hours ago',
  },
];

/** `car` is a label that starts the full "Brand Name" of a car above. */
export const ORDERS: {
  number: string;
  customer: string;
  car: string;
  amount: number;
  payment: OrderPayment;
  status: OrderStatus;
  channel: OrderChannel;
  date: string;
}[] = [
  {
    number: '#ORD-2041',
    customer: 'Arjun Mehta',
    car: 'Rolls-Royce Ghost',
    amount: 389000,
    payment: 'Full payment',
    status: 'Processing',
    channel: 'Showroom',
    date: '28 Sep 2025',
  },
  {
    number: '#ORD-2040',
    customer: 'Sara Khan',
    car: 'Ferrari 296 GTB',
    amount: 322000,
    payment: 'Finance',
    status: 'Pending',
    channel: 'Website',
    date: '27 Sep 2025',
  },
  {
    number: '#ORD-2039',
    customer: 'Rahul Das',
    car: 'Porsche 911 Turbo S',
    amount: 236000,
    payment: 'Lease',
    status: 'Delivered',
    channel: 'Website',
    date: '25 Sep 2025',
  },
  {
    number: '#ORD-2038',
    customer: 'Meera Iyer',
    car: 'Bentley Bentayga',
    amount: 246000,
    payment: 'Full payment',
    status: 'Delivered',
    channel: 'Showroom',
    date: '24 Sep 2025',
  },
  {
    number: '#ORD-2037',
    customer: 'Vikram Sen',
    car: 'Lamborghini Urus',
    amount: 268000,
    payment: 'Finance',
    status: 'Cancelled',
    channel: 'Referrals',
    date: '22 Sep 2025',
  },
  {
    number: '#ORD-2036',
    customer: 'Anita Roy',
    car: 'Bentley Continental GT',
    amount: 279000,
    payment: 'Full payment',
    status: 'Delivered',
    channel: 'Showroom',
    date: '20 Sep 2025',
  },
  {
    number: '#ORD-2035',
    customer: 'Karan Malhotra',
    car: 'Rolls-Royce Cullinan',
    amount: 412000,
    payment: 'Finance',
    status: 'Processing',
    channel: 'Auctions',
    date: '19 Sep 2025',
  },
  {
    number: '#ORD-2034',
    customer: 'Nisha Paul',
    car: 'Porsche Taycan',
    amount: 231000,
    payment: 'Lease',
    status: 'Pending',
    channel: 'Website',
    date: '17 Sep 2025',
  },
  {
    number: '#ORD-2033',
    customer: 'Sameer Khan',
    car: 'Ferrari Roma',
    amount: 258000,
    payment: 'Full payment',
    status: 'Delivered',
    channel: 'Showroom',
    date: '15 Sep 2025',
  },
  {
    number: '#ORD-2032',
    customer: 'Priya Nair',
    car: 'Lamborghini Huracán',
    amount: 241000,
    payment: 'Finance',
    status: 'Delivered',
    channel: 'Referrals',
    date: '12 Sep 2025',
  },
];

export const TRANSACTIONS: {
  reference: string;
  type: TransactionType;
  party: string;
  method: TransactionMethod;
  amount: number;
  status: TransactionStatus;
  date: string;
}[] = [
  {
    reference: 'TXN-90821',
    type: 'Deposit',
    party: 'Sara Khan',
    method: 'Card',
    amount: 84500,
    status: 'Completed',
    date: '28 Sep 2025',
  },
  {
    reference: 'TXN-90820',
    type: 'Purchase',
    party: 'Arjun Mehta',
    method: 'Wire',
    amount: 389000,
    status: 'Pending',
    date: '28 Sep 2025',
  },
  {
    reference: 'TXN-90819',
    type: 'Commission',
    party: 'Vikram Sen',
    method: 'Bank transfer',
    amount: -12400,
    status: 'Completed',
    date: '27 Sep 2025',
  },
  {
    reference: 'TXN-90818',
    type: 'Purchase',
    party: 'Rahul Das',
    method: 'Bank transfer',
    amount: 236000,
    status: 'Completed',
    date: '25 Sep 2025',
  },
  {
    reference: 'TXN-90817',
    type: 'Refund',
    party: 'Nisha Paul',
    method: 'Card',
    amount: -5000,
    status: 'Completed',
    date: '24 Sep 2025',
  },
  {
    reference: 'TXN-90816',
    type: 'Deposit',
    party: 'Meera Iyer',
    method: 'Card',
    amount: 24600,
    status: 'Failed',
    date: '24 Sep 2025',
  },
  {
    reference: 'TXN-90815',
    type: 'Purchase',
    party: 'Anita Roy',
    method: 'Wire',
    amount: 279000,
    status: 'Completed',
    date: '20 Sep 2025',
  },
  {
    reference: 'TXN-90814',
    type: 'Commission',
    party: 'Karan Malhotra',
    method: 'Bank transfer',
    amount: -19800,
    status: 'Pending',
    date: '19 Sep 2025',
  },
  {
    reference: 'TXN-90813',
    type: 'Deposit',
    party: 'Priya Nair',
    method: 'Card',
    amount: 24100,
    status: 'Completed',
    date: '18 Sep 2025',
  },
  {
    reference: 'TXN-90812',
    type: 'Refund',
    party: 'Dev Patel',
    method: 'Bank transfer',
    amount: -2300,
    status: 'Pending',
    date: '16 Sep 2025',
  },
  {
    reference: 'TXN-90811',
    type: 'Purchase',
    party: 'Sameer Khan',
    method: 'Wire',
    amount: 258000,
    status: 'Completed',
    date: '15 Sep 2025',
  },
  {
    reference: 'TXN-90810',
    type: 'Deposit',
    party: 'Ishita Bose',
    method: 'Card',
    amount: 31000,
    status: 'Failed',
    date: '14 Sep 2025',
  },
];

export const CONTENT: {
  title: string;
  type: ContentType;
  author: string;
  status: ContentStatus;
  updated: string;
  views: number;
}[] = [
  {
    title: 'Autumn Supercar Showcase',
    type: 'Banner',
    author: 'Priya Nair',
    status: 'Published',
    updated: '2 days ago',
    views: 12480,
  },
  {
    title: 'Ferrari 296 GTB: First Drive Review',
    type: 'Blog post',
    author: 'Dev Patel',
    status: 'Published',
    updated: '4 days ago',
    views: 8920,
  },
  {
    title: 'How Car Financing Works',
    type: 'FAQ',
    author: 'Ishita Bose',
    status: 'Published',
    updated: '7 days ago',
    views: 5310,
  },
  {
    title: 'Winter Service Offer',
    type: 'Newsletter',
    author: 'Priya Nair',
    status: 'Scheduled',
    updated: 'Today',
    views: 0,
  },
  {
    title: 'Bentley Continental Landing Page',
    type: 'Landing page',
    author: 'Dev Patel',
    status: 'Draft',
    updated: 'Yesterday',
    views: 0,
  },
  {
    title: 'Trade-in Value Guide',
    type: 'Blog post',
    author: 'Ishita Bose',
    status: 'Draft',
    updated: '3 days ago',
    views: 0,
  },
  {
    title: 'Rolls-Royce Bespoke Programme',
    type: 'Landing page',
    author: 'Priya Nair',
    status: 'Published',
    updated: '2 weeks ago',
    views: 7640,
  },
  {
    title: 'Test Drive Booking FAQ',
    type: 'FAQ',
    author: 'Dev Patel',
    status: 'Published',
    updated: '3 weeks ago',
    views: 3120,
  },
  {
    title: 'Year-end Sale Announcement',
    type: 'Banner',
    author: 'Ishita Bose',
    status: 'Scheduled',
    updated: 'Today',
    views: 0,
  },
];

export const STAGES: { name: string; tone: BadgeTone; kind: StageKind }[] = [
  { name: 'New lead', tone: 'info', kind: 'open' },
  { name: 'Contacted', tone: 'accent', kind: 'open' },
  { name: 'Test drive', tone: 'warning', kind: 'open' },
  { name: 'Negotiation', tone: 'accent', kind: 'open' },
  { name: 'Closed won', tone: 'success', kind: 'won' },
];

/** `followUp` is when someone should get back to the lead, if it is already arranged. */
export const LEADS: Record<
  string,
  { name: string; car: string; value: number; note: string; followUp?: string }[]
> = {
  'New lead': [
    { name: 'Aarav Shah', car: 'Porsche 911 Carrera', value: 132000, note: 'Enquired via website' },
    { name: 'Meera Iyer', car: 'Bentley Bentayga', value: 245000, note: 'Called the showroom' },
    { name: 'Ishita Bose', car: 'Ferrari Roma', value: 258000, note: 'Referred by Sara Khan' },
  ],
  Contacted: [
    {
      name: 'Rohan Das',
      car: 'Ferrari 296 GTB',
      value: 322000,
      note: 'Follow up today',
      followUp: 'Today',
    },
    { name: 'Nisha Paul', car: 'Lamborghini Urus', value: 268000, note: 'Waiting for reply' },
  ],
  'Test drive': [
    {
      name: 'Vikram Sen',
      car: 'Rolls-Royce Cullinan',
      value: 412000,
      note: 'Booked for Friday 11:30',
    },
  ],
  Negotiation: [
    {
      name: 'Anita Roy',
      car: 'Bentley Continental GT',
      value: 279000,
      note: 'Discussing trade-in',
      followUp: 'Yesterday',
    },
    {
      name: 'Karan Malhotra',
      car: 'Rolls-Royce Ghost',
      value: 389000,
      note: 'Finance approval pending',
    },
  ],
  'Closed won': [
    { name: 'Sameer Khan', car: 'Porsche Taycan', value: 231000, note: 'Delivered 25 Sep' },
    { name: 'Priya Nair', car: 'Lamborghini Huracán', value: 241000, note: 'Delivered 12 Sep' },
  ],
};

export const TICKETS: {
  number: string;
  subject: string;
  requester: string;
  priority: TicketPriority;
  status: TicketStatus;
  updated: string;
}[] = [
  {
    number: '#T-1042',
    subject: 'Payment stuck on "processing"',
    requester: 'Sara Khan',
    priority: 'High',
    status: 'Open',
    updated: '10 min ago',
  },
  {
    number: '#T-1041',
    subject: 'Cannot upload car photos',
    requester: 'Vikram Sen',
    priority: 'Medium',
    status: 'In progress',
    updated: '45 min ago',
  },
  {
    number: '#T-1040',
    subject: 'Change delivery address',
    requester: 'Arjun Mehta',
    priority: 'Low',
    status: 'Open',
    updated: '2 hours ago',
  },
  {
    number: '#T-1039',
    subject: 'Invoice shows wrong VAT',
    requester: 'Karan Malhotra',
    priority: 'High',
    status: 'In progress',
    updated: '3 hours ago',
  },
  {
    number: '#T-1038',
    subject: 'Test drive rescheduling',
    requester: 'Meera Iyer',
    priority: 'Low',
    status: 'Resolved',
    updated: 'Yesterday',
  },
  {
    number: '#T-1037',
    subject: 'Account locked after 2FA',
    requester: 'Rahul Das',
    priority: 'Medium',
    status: 'Resolved',
    updated: 'Yesterday',
  },
  {
    number: '#T-1036',
    subject: 'Refund not received',
    requester: 'Nisha Paul',
    priority: 'High',
    status: 'Open',
    updated: '2 days ago',
  },
  {
    number: '#T-1035',
    subject: 'Question about warranty',
    requester: 'Priya Nair',
    priority: 'Low',
    status: 'Closed',
    updated: '3 days ago',
  },
  {
    number: '#T-1034',
    subject: 'Listing rejected without reason',
    requester: 'Dev Patel',
    priority: 'Medium',
    status: 'Closed',
    updated: '4 days ago',
  },
];

export const CHANNELS = [
  { icon: 'message', label: 'Live chat', value: 'Avg. reply in 2 min', online: true },
  { icon: 'mail', label: 'Email', value: 'support@luxauto.example', online: true },
  { icon: 'phone', label: 'Phone', value: '+1 555 010 7000', online: false },
];

export const REPORTS: {
  key: ReportKey;
  title: string;
  description: string;
  icon: string;
  formats: ReportFormat[];
  lastGenerated: string;
}[] = [
  {
    key: 'sales',
    title: 'Monthly sales report',
    description: 'Units sold, revenue and average deal size by brand.',
    icon: 'reports',
    formats: ['PDF', 'XLSX', 'CSV'],
    lastGenerated: 'Today, 09:00',
  },
  {
    key: 'inventory',
    title: 'Inventory snapshot',
    description: 'Every listed car with status, age and asking price.',
    icon: 'car',
    formats: ['CSV', 'XLSX'],
    lastGenerated: 'Yesterday',
  },
  {
    key: 'customers',
    title: 'Customer growth',
    description: 'New sign-ups, activity and retention by month.',
    icon: 'users',
    formats: ['PDF', 'CSV'],
    lastGenerated: '3 days ago',
  },
  {
    key: 'revenue',
    title: 'Revenue breakdown',
    description: 'Income by channel, payment method and region.',
    icon: 'dollar',
    formats: ['PDF', 'CSV'],
    lastGenerated: '7 days ago',
  },
  {
    key: 'leads',
    title: 'Lead conversion',
    description: 'Pipeline stages, win rate and time to close.',
    icon: 'crm',
    formats: ['PDF', 'CSV'],
    lastGenerated: '7 days ago',
  },
  {
    key: 'support',
    title: 'Support performance',
    description: 'Ticket volume, response time and satisfaction.',
    icon: 'support',
    formats: ['PDF', 'CSV'],
    lastGenerated: '2 weeks ago',
  },
];

export const SCHEDULES: {
  name: string;
  frequency: ScheduleFrequency;
  nextRun: string;
  recipients: string;
  status: ScheduleStatus;
}[] = [
  {
    name: 'Monthly sales report',
    frequency: 'Monthly',
    nextRun: '01 Oct 2025, 09:00',
    recipients: 'Management team',
    status: 'Active',
  },
  {
    name: 'Inventory snapshot',
    frequency: 'Weekly',
    nextRun: '06 Oct 2025, 08:00',
    recipients: 'Sales team',
    status: 'Active',
  },
  {
    name: 'Revenue breakdown',
    frequency: 'Monthly',
    nextRun: '01 Oct 2025, 09:30',
    recipients: 'Finance',
    status: 'Active',
  },
  {
    name: 'Support performance',
    frequency: 'Weekly',
    nextRun: '06 Oct 2025, 10:00',
    recipients: 'Support leads',
    status: 'Paused',
  },
  {
    name: 'Daily order digest',
    frequency: 'Daily',
    nextRun: 'Tomorrow, 07:00',
    recipients: 'Operations',
    status: 'Active',
  },
];

export const NOTIFICATIONS: {
  kind: NotificationKind;
  icon: string;
  title: string;
  text: string;
  time: string;
}[] = [
  {
    kind: 'order',
    icon: 'orders',
    title: 'New order #ORD-2041',
    text: 'Arjun Mehta booked a Rolls-Royce Ghost.',
    time: '5 min ago',
  },
  {
    kind: 'payment',
    icon: 'dollar',
    title: 'Payment received',
    text: '$84,500 deposit from Sara Khan was confirmed.',
    time: '32 min ago',
  },
  {
    kind: 'signup',
    icon: 'users',
    title: 'New user registered',
    text: 'Rahul Das joined as a buyer.',
    time: '1 hour ago',
  },
  {
    kind: 'inventory',
    icon: 'car',
    title: 'Test drive requested',
    text: 'Ferrari 296 GTB, tomorrow at 11:30 AM.',
    time: '3 hours ago',
  },
  {
    kind: 'inventory',
    icon: 'alert',
    title: 'Low inventory alert',
    text: 'Only 2 Bentley models are still available.',
    time: 'Yesterday',
  },
  {
    kind: 'ticket',
    icon: 'support',
    title: 'Ticket escalated',
    text: '#T-1042 was marked high priority.',
    time: 'Yesterday',
  },
];

/** Extra team members so every role can be tried out; created by `seed:data` only. */
export const DEMO_STAFF = [
  { fullName: 'Maya Fernandes', email: 'manager@luxauto.example', role: 'Manager' },
  { fullName: 'Rohit Verma', email: 'sales@luxauto.example', role: 'Sales Executive' },
  { fullName: 'Tara Singh', email: 'support@luxauto.example', role: 'Support Agent' },
  { fullName: 'Neil D’Souza', email: 'editor@luxauto.example', role: 'Content Editor' },
];

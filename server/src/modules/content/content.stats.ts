import { measure, statCard, type StatCard } from '../../common/stats';
import { CONTENT_TYPES, ContentItem } from './content.model';

export async function getContentStats(): Promise<StatCard[]> {
  const count = (status?: string) =>
    measure({ model: ContentItem, dateField: 'createdAt', match: status ? { status } : {} });
  const [total, published, drafts, scheduled] = await Promise.all([
    count(),
    count('Published'),
    count('Draft'),
    count('Scheduled'),
  ]);

  return [
    statCard(
      { id: 'total', title: 'Total Content', format: 'number', icon: 'content', highlighted: true },
      total,
      'total',
    ),
    statCard(
      { id: 'published', title: 'Published', format: 'number', icon: 'check' },
      published,
      'total',
    ),
    statCard(
      { id: 'drafts', title: 'Drafts', format: 'number', icon: 'edit', caption: 'vs last month' },
      drafts,
      'total',
    ),
    statCard(
      { id: 'scheduled', title: 'Scheduled', format: 'number', icon: 'calendar' },
      scheduled,
      'total',
    ),
  ];
}

const PLURAL: Record<(typeof CONTENT_TYPES)[number], string> = {
  Banner: 'Banners',
  'Blog post': 'Blog posts',
  FAQ: 'FAQs',
  'Landing page': 'Landing pages',
  Newsletter: 'Newsletters',
};

/** Each content type's share of everything, with its item count as the caption. */
export async function getContentByType() {
  const groups = await ContentItem.aggregate<{ _id: keyof typeof PLURAL; count: number }>([
    { $group: { _id: '$type', count: { $sum: 1 } } },
    { $sort: { count: -1, _id: 1 } },
  ]);
  const total = groups.reduce((sum, group) => sum + group.count, 0);
  return groups.map((group) => ({
    label: PLURAL[group._id] ?? group._id,
    value: total === 0 ? 0 : Math.round((group.count / total) * 100),
    caption: `${group.count} ${group.count === 1 ? 'item' : 'items'}`,
  }));
}

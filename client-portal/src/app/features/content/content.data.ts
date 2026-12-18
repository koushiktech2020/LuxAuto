import { BadgeTone } from '@app/shared/ui/badge/badge';
import { ProgressItem } from '@app/shared/ui/progress-list/progress-list';
import { SegmentedOption } from '@app/shared/ui/segmented/segmented';

export const CONTENT_TYPES = ['Banner', 'Blog post', 'FAQ', 'Landing page', 'Newsletter'] as const;
export const CONTENT_STATUSES = ['Draft', 'Published', 'Scheduled'] as const;
export type ContentType = (typeof CONTENT_TYPES)[number];
export type ContentStatus = (typeof CONTENT_STATUSES)[number];

/** A piece of content as the API returns it. `updatedAt` is when it last changed. */
export interface ContentItem {
  id: string;
  title: string;
  type: ContentType;
  author: string;
  status: ContentStatus;
  views: number;
  createdAt: string;
  updatedAt: string;
}

/** What the form collects, and what is sent to create or change a piece. */
export type ContentDraft = Pick<ContentItem, 'title' | 'type' | 'author' | 'status'>;

/** The "Content by type" panel. */
export interface ContentInsights {
  byType: ProgressItem[];
}

export const CONTENT_FILTERS: readonly SegmentedOption<'All' | ContentStatus>[] = [
  { value: 'All', label: 'All' },
  { value: 'Published', label: 'Published' },
  { value: 'Draft', label: 'Draft' },
  { value: 'Scheduled', label: 'Scheduled' },
];

export const CONTENT_TONES: Record<ContentStatus, BadgeTone> = {
  Published: 'success',
  Draft: 'neutral',
  Scheduled: 'info',
};

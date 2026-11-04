import { model } from 'mongoose';
import { createSchema, type Timestamps } from '../../db/schema';

export const CONTENT_TYPES = ['Banner', 'Blog post', 'FAQ', 'Landing page', 'Newsletter'] as const;
export const CONTENT_STATUSES = ['Published', 'Draft', 'Scheduled'] as const;
export type ContentType = (typeof CONTENT_TYPES)[number];
export type ContentStatus = (typeof CONTENT_STATUSES)[number];

/** `updatedAt` (from timestamps) is the "last updated" column of the content table. */
export interface IContentItem extends Timestamps {
  title: string;
  type: ContentType;
  author: string;
  status: ContentStatus;
  views: number;
}

const contentSchema = createSchema<IContentItem>({
  title: { type: String, required: true, trim: true, maxlength: 140 },
  type: { type: String, enum: CONTENT_TYPES, required: true },
  author: { type: String, required: true, trim: true, maxlength: 80 },
  status: { type: String, enum: CONTENT_STATUSES, default: 'Draft' },
  views: { type: Number, default: 0, min: 0 },
});

contentSchema.index({ status: 1, updatedAt: -1 });

export const ContentItem = model<IContentItem>('ContentItem', contentSchema);

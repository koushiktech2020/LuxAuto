import type { HydratedDocument, Types } from 'mongoose';
import { notFound, validationError } from '../../common/errors';
import { Lead } from './lead.model';
import { Stage, type IStage } from './stage.model';
import type { CreateLeadBody, MoveLeadBody, ReorderStagesBody, UpdateLeadBody } from './crm.schema';

const byPosition = { position: 1, _id: 1 } as const;

export const listStages = () => Stage.find().sort({ order: 1 });

/** Every column with its leads in order and its running total: what the board draws. */
export async function getBoard() {
  const [stages, leads] = await Promise.all([listStages(), Lead.find().sort(byPosition)]);

  return stages.map((stage) => {
    const inStage = leads.filter((lead) => lead.stageId.equals(stage._id));
    return {
      ...stage.toJSON(),
      total: inStage.reduce((sum, lead) => sum + lead.value, 0),
      leads: inStage.map((lead) => lead.toJSON()),
    };
  });
}

async function requireStage(stageId: string): Promise<HydratedDocument<IStage>> {
  const stage = await Stage.findById(stageId);
  if (!stage) {
    throw validationError('Request validation failed', [
      { path: 'body.stageId', message: 'Stage not found' },
    ]);
  }
  return stage;
}

/** One step above the current top lead, so a new arrival shows first in its column. */
async function topPosition(stageId: Types.ObjectId): Promise<number> {
  const top = await Lead.findOne({ stageId }).sort({ position: 1 }).select('position');
  return top ? top.position - 1 : 0;
}

export async function createLead(input: CreateLeadBody) {
  const stage = input.stageId
    ? await requireStage(input.stageId)
    : await Stage.findOne().sort({ order: 1 });
  if (!stage) {
    throw validationError('The pipeline has no stages yet');
  }

  const { stageId: _ignored, ...fields } = input;
  return Lead.create({
    ...fields,
    followUpAt: fields.followUpAt ?? undefined,
    stageId: stage._id,
    won: stage.kind === 'won',
    position: await topPosition(stage._id),
  });
}

async function requireLead(id: string) {
  const lead = await Lead.findById(id);
  if (!lead) {
    throw notFound('Lead');
  }
  return lead;
}

export async function updateLead(id: string, patch: UpdateLeadBody) {
  const lead = await requireLead(id);
  const { stageId, followUpAt, ...fields } = patch;

  lead.set(fields);
  if (followUpAt !== undefined) {
    lead.followUpAt = followUpAt ?? undefined;
  }
  // Moving to another stage through the edit form puts the lead on top of that column.
  if (stageId && !lead.stageId.equals(stageId)) {
    const stage = await requireStage(stageId);
    lead.stageId = stage._id;
    lead.won = stage.kind === 'won';
    lead.position = await topPosition(stage._id);
  }
  await lead.save();
  return lead;
}

/**
 * Drag and drop: puts the lead into `stageId` at `index` among that column's other leads and
 * renumbers the column, so the order the user sees is the order that is stored.
 */
export async function moveLead(id: string, { stageId, index }: MoveLeadBody) {
  const lead = await requireLead(id);
  const stage = await requireStage(stageId);

  const others = await Lead.find({ stageId: stage._id, _id: { $ne: lead._id } })
    .sort(byPosition)
    .select('_id');
  const ids = others.map((other) => other._id);
  ids.splice(Math.min(index, ids.length), 0, lead._id);

  await Lead.bulkWrite(
    ids.map((leadId, position) => ({
      updateOne: {
        filter: { _id: leadId },
        update: {
          $set: {
            position,
            ...(leadId.equals(lead._id) && { stageId: stage._id, won: stage.kind === 'won' }),
          },
        },
      },
    })),
  );
  return requireLead(id);
}

export async function removeLead(id: string): Promise<void> {
  const lead = await Lead.findByIdAndDelete(id);
  if (!lead) {
    throw notFound('Lead');
  }
}

/** Saves a new left-to-right order for the columns; the list must name every stage once. */
export async function reorderStages({ stageIds }: ReorderStagesBody) {
  const existing = await Stage.find().select('_id');
  const known = new Set(existing.map((stage) => stage.id));
  if (stageIds.length !== known.size || !stageIds.every((stageId) => known.has(stageId))) {
    throw validationError('Request validation failed', [
      { path: 'body.stageIds', message: 'Must list every pipeline stage exactly once' },
    ]);
  }

  await Stage.bulkWrite(
    stageIds.map((stageId, order) => ({
      updateOne: { filter: { _id: stageId }, update: { $set: { order } } },
    })),
  );
  return listStages();
}

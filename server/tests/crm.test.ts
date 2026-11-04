import { beforeAll, describe, expect, it } from 'vitest';
import { seedSampleData } from '../src/seed/sample';
import { ADMIN_EMAIL, V1, api, as, login, seedTeam, useDatabase } from './helpers';

useDatabase();

let token: string;
const auth = () => as(token);

interface Stage {
  id: string;
  name: string;
  total: number;
  leads: { id: string; name: string; won: boolean }[];
}

const board = async (): Promise<Stage[]> =>
  (await api().get(`${V1}/crm/board`).set(auth()).expect(200)).body.data;

beforeAll(async () => {
  await seedTeam();
  await seedSampleData();
  token = await login(ADMIN_EMAIL);
});

describe('pipeline board', () => {
  it('returns every stage in order with its leads and running total', async () => {
    const stages = await board();

    expect(stages.map((stage) => stage.name)).toEqual([
      'New lead',
      'Contacted',
      'Test drive',
      'Negotiation',
      'Closed won',
    ]);
    expect(stages[0]?.leads.map((lead) => lead.name)).toEqual([
      'Aarav Shah',
      'Meera Iyer',
      'Ishita Bose',
    ]);
    expect(stages[0]?.total).toBe(132000 + 245000 + 258000);
    expect(JSON.stringify(stages)).not.toMatch(/"_id"/);
  });

  it('saves the new column order after a drag', async () => {
    const before = await board();
    const reversed = [...before].reverse().map((stage) => stage.id);

    const response = await api()
      .put(`${V1}/crm/stages/order`)
      .set(auth())
      .send({ stageIds: reversed })
      .expect(200);
    expect(response.body.data.map((stage: { id: string }) => stage.id)).toEqual(reversed);
    expect((await board()).map((stage) => stage.id)).toEqual(reversed);

    // Restore for the other tests.
    await api()
      .put(`${V1}/crm/stages/order`)
      .set(auth())
      .send({ stageIds: before.map((s) => s.id) })
      .expect(200);
  });

  it('refuses an order that misses, repeats or invents a stage', async () => {
    const ids = (await board()).map((stage) => stage.id);

    await api()
      .put(`${V1}/crm/stages/order`)
      .set(auth())
      .send({ stageIds: ids.slice(1) })
      .expect(422);
    await api()
      .put(`${V1}/crm/stages/order`)
      .set(auth())
      .send({ stageIds: [...ids, ids[0]] })
      .expect(422);
    await api()
      .put(`${V1}/crm/stages/order`)
      .set(auth())
      .send({ stageIds: [...ids.slice(1), 'ffffffffffffffffffffffff'] })
      .expect(422);
  });
});

describe('leads', () => {
  it('moves a lead to another column at an exact position, and renumbers the column', async () => {
    const stages = await board();
    const [fresh, contacted] = stages;
    const lead = fresh?.leads[2]; // Ishita Bose, last in "New lead"

    const moved = await api()
      .patch(`${V1}/crm/leads/${lead?.id}/move`)
      .set(auth())
      .send({ stageId: contacted?.id, index: 1 })
      .expect(200);
    expect(moved.body.data.stageId).toBe(contacted?.id);

    const after = await board();
    expect(after[0]?.leads.map((l) => l.name)).toEqual(['Aarav Shah', 'Meera Iyer']);
    expect(after[1]?.leads.map((l) => l.name)).toEqual(['Rohan Das', 'Ishita Bose', 'Nisha Paul']);
  });

  it('reorders within one column', async () => {
    const [fresh] = await board();
    const last = fresh?.leads.at(-1);

    await api()
      .patch(`${V1}/crm/leads/${last?.id}/move`)
      .set(auth())
      .send({ stageId: fresh?.id, index: 0 })
      .expect(200);
    const [after] = await board();
    expect(after?.leads[0]?.id).toBe(last?.id);
  });

  it('a lead dropped into the won stage counts as won, and leaves it again', async () => {
    const stages = await board();
    const won = stages.find((stage) => stage.name === 'Closed won');
    const lead = stages[0]?.leads[0];

    const moved = await api()
      .patch(`${V1}/crm/leads/${lead?.id}/move`)
      .set(auth())
      .send({ stageId: won?.id, index: 0 })
      .expect(200);
    expect(moved.body.data.won).toBe(true);

    const back = await api()
      .patch(`${V1}/crm/leads/${lead?.id}/move`)
      .set(auth())
      .send({ stageId: stages[0]?.id, index: 0 })
      .expect(200);
    expect(back.body.data.won).toBe(false);
  });

  it('adds a lead on top of the first column by default', async () => {
    const created = await api()
      .post(`${V1}/crm/leads`)
      .set(auth())
      .send({ name: 'New Prospect', car: 'Ferrari Roma', value: 258000 })
      .expect(201);
    expect(created.body.data.note).toBe('Added manually');

    const [first] = await board();
    expect(first?.leads[0]?.name).toBe('New Prospect');
  });

  it('edits a lead, and moves it to the top of a new column when the stage changes', async () => {
    const stages = await board();
    const lead = stages[0]?.leads[0];
    const negotiation = stages.find((stage) => stage.name === 'Negotiation');

    await api()
      .patch(`${V1}/crm/leads/${lead?.id}`)
      .set(auth())
      .send({ value: 1234, stageId: negotiation?.id, followUpAt: null })
      .expect(200);

    const after = await board();
    const target = after.find((stage) => stage.name === 'Negotiation');
    expect(target?.leads[0]?.id).toBe(lead?.id);
  });

  it('validates stage ids and deletes leads', async () => {
    const [first] = await board();
    const lead = first?.leads[0];

    await api()
      .patch(`${V1}/crm/leads/${lead?.id}/move`)
      .set(auth())
      .send({ stageId: 'ffffffffffffffffffffffff', index: 0 })
      .expect(422);
    await api()
      .patch(`${V1}/crm/leads/${lead?.id}/move`)
      .set(auth())
      .send({ stageId: first?.id, index: -1 })
      .expect(422);
    await api()
      .post(`${V1}/crm/leads`)
      .set(auth())
      .send({ name: 'x', car: 'y', value: 1, stageId: 'ffffffffffffffffffffffff' })
      .expect(422);

    await api().delete(`${V1}/crm/leads/${lead?.id}`).set(auth()).expect(200);
    await api().delete(`${V1}/crm/leads/${lead?.id}`).set(auth()).expect(404);
  });

  it('computes pipeline statistics from the leads', async () => {
    const response = await api().get(`${V1}/crm/stats`).set(auth()).expect(200);
    const byId = Object.fromEntries(
      response.body.data.map((card: { id: string; value: number }) => [card.id, card]),
    );

    const stages = await board();
    const open = stages.filter((stage) => stage.name !== 'Closed won');
    expect(byId.leads.value).toBe(open.reduce((sum, stage) => sum + stage.leads.length, 0));
    expect(byId.pipeline.value).toBe(open.reduce((sum, stage) => sum + stage.total, 0));
    expect(byId.conversion.format).toBe('percent');
    expect(byId.conversion.value).toBeGreaterThan(0);
  });
});

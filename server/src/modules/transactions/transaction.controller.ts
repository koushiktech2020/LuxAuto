import type { Request, Response } from 'express';
import { bodyOf, paramOf, queryOf } from '../../common/http';
import { created, done, ok, paged } from '../../common/response';
import type {
  CreateTransactionBody,
  ListTransactionsQuery,
  UpdateTransactionBody,
} from './transaction.schema';
import { getTransactionStats } from './transaction.stats';
import * as service from './transaction.service';

export async function list(req: Request, res: Response) {
  const { items, meta } = await service.list(queryOf<ListTransactionsQuery>(req));
  paged(res, items, meta, 'Transactions fetched successfully');
}

export async function stats(_req: Request, res: Response) {
  ok(res, await getTransactionStats(), 'Transaction statistics fetched successfully');
}

export async function get(req: Request, res: Response) {
  ok(res, await service.getById(paramOf(req)), 'Transaction fetched successfully');
}

export async function create(req: Request, res: Response) {
  created(
    res,
    await service.create(bodyOf<CreateTransactionBody>(req)),
    'Transaction created successfully',
  );
}

export async function update(req: Request, res: Response) {
  ok(
    res,
    await service.update(paramOf(req), bodyOf<UpdateTransactionBody>(req)),
    'Transaction updated successfully',
  );
}

export async function remove(req: Request, res: Response) {
  await service.remove(paramOf(req));
  done(res, 'Transaction deleted successfully');
}

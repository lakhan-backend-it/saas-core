import type { Request } from 'express';
import {
  paginationMeta,
  paginationQuerySchema,
  type PaginationQuery,
} from '../schemas/pagination.schema';

export function readPage(req: Request): PaginationQuery {
  return paginationQuerySchema.parse(req.query);
}

export function paginationMetaFor(total: number, page: PaginationQuery) {
  return paginationMeta(total, page.page, page.limit);
}

export async function paginate<T>(
  page: PaginationQuery,
  count: () => Promise<number>,
  find: (window: { skip: number; take: number }) => Promise<T>
) {
  const skip = (page.page - 1) * page.limit;
  const take = page.limit;
  const [total, items] = await Promise.all([count(), find({ skip, take })]);
  return { items, meta: paginationMetaFor(total, page) };
}

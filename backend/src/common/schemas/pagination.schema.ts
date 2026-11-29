import { z } from 'zod';

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export type PaginationQuery = z.infer<typeof paginationQuerySchema>;

export function paginationMeta(total: number, page: number, limit: number) {
  const totalPages = total === 0 ? 0 : Math.ceil(total / limit);
  const hasNext = page < totalPages;
  return {
    total,
    page,
    limit,
    totalPages,
    hasNext,
    nextPage: hasNext ? page + 1 : null,
  };
}

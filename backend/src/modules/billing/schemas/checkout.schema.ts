import { z } from 'zod';

/** Client may choose a plan. Price always comes from `Plan.priceCents`. */
export const checkoutSchema = z
  .object({
    planId: z.string().cuid(),
  })
  .strict();

import { z } from 'zod';

export const newsletterSubscribeSchema = z
  .object({
    email: z.string().trim().toLowerCase().email(),
  })
  .strict();

export type NewsletterSubscribeInput = z.output<typeof newsletterSubscribeSchema>;

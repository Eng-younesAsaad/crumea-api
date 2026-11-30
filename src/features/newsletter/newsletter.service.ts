import { isUniqueConstraintError } from '../../lib/prisma-errors.js';
import { prisma } from '../../lib/prisma.js';
import type { NewsletterSubscribeDTO } from './newsletter.types.js';

export const newsletterService = {
  async subscribe(email: string): Promise<NewsletterSubscribeDTO> {
    const existing = await prisma.newsletterSubscriber.findUnique({
      where: { email },
      select: { id: true, email: true },
    });

    if (existing !== null) {
      return {
        email: existing.email,
        subscribed: true,
        alreadySubscribed: true,
      };
    }

    try {
      const created = await prisma.newsletterSubscriber.create({
        data: { email },
        select: { email: true },
      });

      return {
        email: created.email,
        subscribed: true,
        alreadySubscribed: false,
      };
    } catch (error: unknown) {
      if (isUniqueConstraintError(error)) {
        return {
          email,
          subscribed: true,
          alreadySubscribed: true,
        };
      }
      throw error;
    }
  },
};

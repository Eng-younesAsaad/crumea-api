import { z } from 'zod';

export const phoneRegex = /^(\+?[0-9\s-]{7,20})$/;

export const orderStatusSchema = z.enum([
  'PENDING',
  'CONFIRMED',
  'PREPARING',
  'SHIPPED',
  'DELIVERED',
  'CANCELLED',
]);

export const orderItemInputSchema = z
  .object({
    productId: z.number().int().positive(),
    qty: z.number().int().min(1).max(50),
  })
  .strict();

export type OrderItemInput = z.output<typeof orderItemInputSchema>;

export const orderCustomerSchema = z
  .object({
    fullName: z.string().trim().min(2).max(80),
    email: z.string().trim().toLowerCase().email(),
    phone: z
      .string()
      .trim()
      .min(7)
      .regex(phoneRegex, 'Phone number must be 7 to 20 digits, spaces, or dashes'),
    address: z.string().trim().min(5).max(120),
    city: z.string().trim().min(2).max(50),
    postalCode: z.string().trim().min(3).max(15),
    deliveryMethod: z.enum(['standard', 'express']),
    paymentMethod: z.enum(['card', 'cod']),
    notes: z.string().trim().max(250).optional(),
  })
  .strict();

export type OrderCustomerInput = z.output<typeof orderCustomerSchema>;

export const createOrderSchema = z
  .object({
    items: z.array(orderItemInputSchema).min(1).max(50),
    customer: orderCustomerSchema,
  })
  .strict();

export type CreateOrderInput = z.output<typeof createOrderSchema>;

export const orderIdParamSchema = z.object({
  id: z.string().uuid(),
});

export type OrderIdParam = z.output<typeof orderIdParamSchema>;

export const orderListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  status: orderStatusSchema.optional(),
});

export type OrderListQueryInput = z.output<typeof orderListQuerySchema>;

export const updateOrderStatusSchema = z
  .object({
    status: orderStatusSchema,
  })
  .strict();

export type UpdateOrderStatusInput = z.output<typeof updateOrderStatusSchema>;

import crypto from 'node:crypto';
import {
  DeliveryMethod,
  OrderStatus,
  PaymentMethod,
  type Prisma,
} from '../../generated/prisma/client.js';
import { ApiError } from '../../lib/api-error.js';
import { isUniqueConstraintError } from '../../lib/prisma-errors.js';
import { prisma } from '../../lib/prisma.js';
import { assertResourceOwner } from '../../middlewares/authorize.middleware.js';
import type { AuthContext } from '../auth/auth.types.js';
import { calculateOrderTotals, centsToDollars } from './orders.pricing.js';
import type { CreateOrderInput, OrderItemInput, OrderListQueryInput } from './orders.schema.js';
import type {
  FrontendDeliveryMethod,
  FrontendPaymentMethod,
  OrderCustomerDTO,
  OrderDTO,
  OrderItemDTO,
  PaginatedOrdersResult,
} from './orders.types.js';

const MAX_QTY_PER_PRODUCT = 50;
const MAX_ORDER_NUMBER_ATTEMPTS = 5;

const ORDER_WITH_ITEMS_INCLUDE = {
  items: {
    orderBy: {
      id: 'asc',
    },
  },
} satisfies Prisma.OrderInclude;

type OrderWithItemsRow = Prisma.OrderGetPayload<{
  include: typeof ORDER_WITH_ITEMS_INCLUDE;
}>;

export function toPrismaDeliveryMethod(method: FrontendDeliveryMethod): DeliveryMethod {
  switch (method) {
    case 'standard':
      return DeliveryMethod.STANDARD;
    case 'express':
      return DeliveryMethod.EXPRESS;
  }
}

export function toFrontendDeliveryMethod(method: DeliveryMethod): FrontendDeliveryMethod {
  switch (method) {
    case 'STANDARD':
      return 'standard';
    case 'EXPRESS':
      return 'express';
  }
}

export function toPrismaPaymentMethod(method: FrontendPaymentMethod): PaymentMethod {
  switch (method) {
    case 'card':
      return PaymentMethod.CARD;
    case 'cod':
      return PaymentMethod.COD;
  }
}

export function toFrontendPaymentMethod(method: PaymentMethod): FrontendPaymentMethod {
  switch (method) {
    case 'CARD':
      return 'card';
    case 'COD':
      return 'cod';
  }
}

export function generateOrderNumber(): string {
  const year = new Date().getUTCFullYear();
  const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `CRM-${year}-${suffix}`;
}

function toOrderDTO(row: OrderWithItemsRow): OrderDTO {
  const customerBase = {
    fullName: row.fullName,
    email: row.email,
    phone: row.phone,
    address: row.address,
    city: row.city,
    postalCode: row.postalCode,
    deliveryMethod: toFrontendDeliveryMethod(row.deliveryMethod),
    paymentMethod: toFrontendPaymentMethod(row.paymentMethod),
  };

  const customer: OrderCustomerDTO =
    row.notes === null || row.notes.length === 0
      ? customerBase
      : { ...customerBase, notes: row.notes };

  const items: OrderItemDTO[] = row.items.map((item) => ({
    id: item.productId,
    productId: item.productId,
    name: item.productName,
    price: centsToDollars(item.unitPriceCents),
    priceCents: item.unitPriceCents,
    qty: item.qty,
    lineTotal: centsToDollars(item.lineTotalCents),
    lineTotalCents: item.lineTotalCents,
    image: item.productImage,
  }));

  const createdAtIso = row.createdAt.toISOString();

  return {
    id: row.id,
    orderNumber: row.orderNumber,
    orderDate: createdAtIso,
    status: row.status,
    userId: row.userId,
    customer,
    items,
    subtotal: centsToDollars(row.subtotalCents),
    shipping: centsToDollars(row.shippingCents),
    tax: centsToDollars(row.taxCents),
    total: centsToDollars(row.totalCents),
    subtotalCents: row.subtotalCents,
    shippingCents: row.shippingCents,
    taxCents: row.taxCents,
    totalCents: row.totalCents,
    createdAt: createdAtIso,
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mergeOrderItems(items: readonly OrderItemInput[]): OrderItemInput[] {
  const qtyByProductId = new Map<number, number>();

  for (const item of items) {
    const nextQty = (qtyByProductId.get(item.productId) ?? 0) + item.qty;
    if (nextQty > MAX_QTY_PER_PRODUCT) {
      throw ApiError.badRequest(
        `Total quantity for product ${item.productId} cannot exceed ${MAX_QTY_PER_PRODUCT}`,
      );
    }
    qtyByProductId.set(item.productId, nextQty);
  }

  return Array.from(qtyByProductId.entries(), ([productId, qty]) => ({
    productId,
    qty,
  }));
}

async function paginateOrders(
  where: Prisma.OrderWhereInput,
  query: OrderListQueryInput,
): Promise<PaginatedOrdersResult> {
  const skip = (query.page - 1) * query.limit;
  const take = query.limit;

  const [rows, total] = await Promise.all([
    prisma.order.findMany({
      where,
      include: ORDER_WITH_ITEMS_INCLUDE,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip,
      take,
    }),
    prisma.order.count({ where }),
  ]);

  const totalPages = total === 0 ? 0 : Math.ceil(total / query.limit);

  return {
    items: rows.map(toOrderDTO),
    meta: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages,
    },
  };
}

export const ordersService = {
  async createOrder(input: CreateOrderInput, userId: string | null): Promise<OrderDTO> {
    const mergedItems = mergeOrderItems(input.items);
    const uniqueProductIds = mergedItems.map((item) => item.productId);
    const normalizedNotes =
      input.customer.notes === undefined || input.customer.notes.length === 0
        ? null
        : input.customer.notes;

    const createdRow = await prisma.$transaction(async (tx) => {
      const products = await tx.product.findMany({
        where: {
          id: {
            in: uniqueProductIds,
          },
        },
      });

      const productsById = new Map(products.map((p) => [p.id, p]));

      const itemCreates: Prisma.OrderItemCreateWithoutOrderInput[] = [];
      let subtotalCents = 0;

      for (const requested of mergedItems) {
        const product = productsById.get(requested.productId);
        if (product === undefined) {
          throw ApiError.notFound(`Product with ID ${requested.productId} not found`);
        }

        if (!product.inStock) {
          throw ApiError.conflict(`Product ${product.name} is currently out of stock`);
        }

        const lineTotalCents = product.priceCents * requested.qty;
        subtotalCents += lineTotalCents;

        itemCreates.push({
          product: {
            connect: {
              id: product.id,
            },
          },
          productName: product.name,
          productImage: product.image,
          unitPriceCents: product.priceCents,
          qty: requested.qty,
          lineTotalCents,
        });
      }

      const totals = calculateOrderTotals(subtotalCents, input.customer.deliveryMethod);

      for (let attempt = 1; attempt <= MAX_ORDER_NUMBER_ATTEMPTS; attempt += 1) {
        const orderNumber = generateOrderNumber();
        try {
          return await tx.order.create({
            data: {
              orderNumber,
              userId,
              status: OrderStatus.PENDING,
              fullName: input.customer.fullName,
              email: input.customer.email,
              phone: input.customer.phone,
              address: input.customer.address,
              city: input.customer.city,
              postalCode: input.customer.postalCode,
              deliveryMethod: toPrismaDeliveryMethod(input.customer.deliveryMethod),
              paymentMethod: toPrismaPaymentMethod(input.customer.paymentMethod),
              notes: normalizedNotes,
              subtotalCents: totals.subtotalCents,
              shippingCents: totals.shippingCents,
              taxCents: totals.taxCents,
              totalCents: totals.totalCents,
              items: {
                create: itemCreates,
              },
            },
            include: ORDER_WITH_ITEMS_INCLUDE,
          });
        } catch (error: unknown) {
          if (isUniqueConstraintError(error) && attempt < MAX_ORDER_NUMBER_ATTEMPTS) {
            continue;
          }
          throw error;
        }
      }

      throw ApiError.internal('Failed to allocate a unique order number');
    });

    return toOrderDTO(createdRow);
  },

  async listMyOrders(userId: string, query: OrderListQueryInput): Promise<PaginatedOrdersResult> {
    const where: Prisma.OrderWhereInput = { userId };
    if (query.status !== undefined) {
      where.status = query.status;
    }

    return paginateOrders(where, query);
  },

  async listAllOrders(query: OrderListQueryInput): Promise<PaginatedOrdersResult> {
    const where: Prisma.OrderWhereInput = {};
    if (query.status !== undefined) {
      where.status = query.status;
    }

    return paginateOrders(where, query);
  },

  async getOrderById(id: string, auth: AuthContext): Promise<OrderDTO> {
    const row = await prisma.order.findUnique({
      where: { id },
      include: ORDER_WITH_ITEMS_INCLUDE,
    });

    if (row === null) {
      throw ApiError.notFound('Order not found');
    }

    assertResourceOwner(auth, row.userId);

    return toOrderDTO(row);
  },

  async updateOrderStatus(id: string, nextStatus: OrderStatus): Promise<OrderDTO> {
    const existing = await prisma.order.findUnique({
      where: { id },
      select: { id: true, status: true },
    });

    if (existing === null) {
      throw ApiError.notFound('Order not found');
    }

    if (existing.status === OrderStatus.DELIVERED || existing.status === OrderStatus.CANCELLED) {
      throw ApiError.conflict('Cannot change status of a finalized order');
    }

    const updated = await prisma.order.update({
      where: { id },
      data: { status: nextStatus },
      include: ORDER_WITH_ITEMS_INCLUDE,
    });

    return toOrderDTO(updated);
  },
};

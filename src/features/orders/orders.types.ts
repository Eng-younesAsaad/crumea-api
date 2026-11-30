import type { OrderStatus } from '../../generated/prisma/client.js';
import type { PaginationMeta } from '../products/products.types.js';

export type FrontendDeliveryMethod = 'standard' | 'express';
export type FrontendPaymentMethod = 'card' | 'cod';

export interface OrderItemDTO {
  id: number | null;
  productId: number | null;
  name: string;
  price: number;
  priceCents: number;
  qty: number;
  lineTotal: number;
  lineTotalCents: number;
  image: string;
}

export interface OrderCustomerDTO {
  fullName: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  postalCode: string;
  deliveryMethod: FrontendDeliveryMethod;
  paymentMethod: FrontendPaymentMethod;
  notes?: string;
}

export interface OrderDTO {
  id: string;
  orderNumber: string;
  orderDate: string;
  status: OrderStatus;
  userId: string | null;
  customer: OrderCustomerDTO;
  items: OrderItemDTO[];
  subtotal: number;
  shipping: number;
  tax: number;
  total: number;
  subtotalCents: number;
  shippingCents: number;
  taxCents: number;
  totalCents: number;
  createdAt: string;
  updatedAt: string;
}

export interface PaginatedOrdersResult {
  items: OrderDTO[];
  meta: PaginationMeta;
}

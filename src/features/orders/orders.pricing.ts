import type { FrontendDeliveryMethod } from './orders.types.js';

export const FREE_SHIPPING_THRESHOLD_CENTS = 5_000;
export const STANDARD_SHIPPING_FEE_CENTS = 500;
export const EXPRESS_SHIPPING_FEE_CENTS = 1_500;
export const TAX_RATE = 0.08;

export interface OrderTotalsCents {
  subtotalCents: number;
  shippingCents: number;
  taxCents: number;
  totalCents: number;
}

export function centsToDollars(cents: number): number {
  return Number((cents / 100).toFixed(2));
}

export function calculateOrderTotals(
  subtotalCents: number,
  deliveryMethod: FrontendDeliveryMethod,
): OrderTotalsCents {
  const shippingCents =
    deliveryMethod === 'express'
      ? EXPRESS_SHIPPING_FEE_CENTS
      : subtotalCents >= FREE_SHIPPING_THRESHOLD_CENTS
        ? 0
        : STANDARD_SHIPPING_FEE_CENTS;

  const taxCents = Math.round(subtotalCents * TAX_RATE);
  const totalCents = subtotalCents + shippingCents + taxCents;

  return {
    subtotalCents,
    shippingCents,
    taxCents,
    totalCents,
  };
}

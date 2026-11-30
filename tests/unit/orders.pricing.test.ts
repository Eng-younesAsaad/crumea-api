import { describe, expect, it } from 'vitest';
import {
  EXPRESS_SHIPPING_FEE_CENTS,
  FREE_SHIPPING_THRESHOLD_CENTS,
  STANDARD_SHIPPING_FEE_CENTS,
  TAX_RATE,
  calculateOrderTotals,
  centsToDollars,
} from '../../src/features/orders/orders.pricing.js';

describe('orders.pricing', () => {
  it('exposes exact crumea_shop pricing constants', () => {
    expect(FREE_SHIPPING_THRESHOLD_CENTS).toBe(5_000);
    expect(STANDARD_SHIPPING_FEE_CENTS).toBe(500);
    expect(EXPRESS_SHIPPING_FEE_CENTS).toBe(1_500);
    expect(TAX_RATE).toBe(0.08);
  });

  it('converts integer cents to two-decimal major dollar units', () => {
    expect(centsToDollars(0)).toBe(0);
    expect(centsToDollars(450)).toBe(4.5);
    expect(centsToDollars(3_800)).toBe(38);
    expect(centsToDollars(1_472)).toBe(14.72);
  });

  it('charges $5.00 standard shipping when subtotal is below $50.00', () => {
    const totals = calculateOrderTotals(900, 'standard');
    expect(totals).toEqual({
      subtotalCents: 900,
      shippingCents: 500,
      taxCents: 72,
      totalCents: 1_472,
    });
  });

  it('grants free standard shipping when subtotal is exactly $50.00 or higher', () => {
    const atThreshold = calculateOrderTotals(5_000, 'standard');
    expect(atThreshold).toEqual({
      subtotalCents: 5_000,
      shippingCents: 0,
      taxCents: 400,
      totalCents: 5_400,
    });

    const aboveThreshold = calculateOrderTotals(7_600, 'standard');
    expect(aboveThreshold).toEqual({
      subtotalCents: 7_600,
      shippingCents: 0,
      taxCents: 608,
      totalCents: 8_208,
    });
  });

  it('always charges $15.00 for express shipping regardless of subtotal', () => {
    const underThreshold = calculateOrderTotals(450, 'express');
    expect(underThreshold).toEqual({
      subtotalCents: 450,
      shippingCents: 1_500,
      taxCents: 36,
      totalCents: 1_986,
    });

    const overThreshold = calculateOrderTotals(8_000, 'express');
    expect(overThreshold).toEqual({
      subtotalCents: 8_000,
      shippingCents: 1_500,
      taxCents: 640,
      totalCents: 10_140,
    });
  });

  it('rounds 8% tax to the nearest integer cent', () => {
    const totals = calculateOrderTotals(390, 'standard');
    // 390 * 0.08 = 31.2 -> 31 cents
    expect(totals.taxCents).toBe(31);
    expect(totals.totalCents).toBe(390 + 500 + 31);
  });
});

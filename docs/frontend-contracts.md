# Frontend Contracts (`crumea_shop`)

Reference copy of the data shapes the `crumea_shop` frontend consumes/produces. The API's DTOs must map to these
exactly. Backend storage uses integer cents and enums; conversion happens at the API boundary.

> [!IMPORTANT]
> Field names, types and validation bounds below are the source of truth for request validation (Zod) and
> response DTOs. Do not rename fields without updating the frontend.

## `Product` (frontend domain model)

```ts
interface Product {
  id: number;
  name: string;
  category: string; // category display name
  price: number; // major units (e.g. 12.5) — backend: priceCents / 100
  image: string; // e.g. "/images/products/croissant-au-beurre.jpg"
  description: string;
  inStock: boolean;
}
```

## `ApiProduct` (legacy/raw API shape mapped by the frontend into `Product`)

```ts
interface ApiProduct {
  id: number;
  title: string; // -> Product.name
  category_name: string; // -> Product.category
  price_cents: number; // -> Product.price (÷ 100)
  in_stock: boolean; // -> Product.inStock
}
```

## `CheckoutFormData` (checkout request body)

```ts
interface CheckoutFormData {
  fullName: string; // 2..80 chars
  email: string; // valid email
  phone: string; // /^(\+?[0-9\s-]{7,20})$/
  address: string; // 5..120 chars
  city: string; // 2..50 chars
  postalCode: string; // 3..15 chars
  deliveryMethod: 'standard' | 'express'; // backend enum: STANDARD | EXPRESS
  paymentMethod: 'card' | 'cod'; // backend enum: CARD | COD
  notes?: string; // optional, max 250 chars
}
```

Equivalent Zod reference:

```ts
const checkoutFormSchema = z.object({
  fullName: z.string().trim().min(2).max(80),
  email: z.string().trim().email(),
  phone: z
    .string()
    .trim()
    .regex(/^(\+?[0-9\s-]{7,20})$/),
  address: z.string().trim().min(5).max(120),
  city: z.string().trim().min(2).max(50),
  postalCode: z.string().trim().min(3).max(15),
  deliveryMethod: z.enum(['standard', 'express']),
  paymentMethod: z.enum(['card', 'cod']),
  notes: z.string().trim().max(250).optional(),
});
```

## `ConfirmedOrder` (checkout response)

```ts
interface ConfirmedOrder {
  orderNumber: string;
  orderDate: string; // ISO timestamp
  customer: CheckoutFormData; // customer/delivery details as submitted
  items: Array<{
    id: number; // product id
    name: string;
    price: number; // unit price, major units
    qty: number;
    lineTotal: number; // price * qty, major units
    image: string;
  }>;
  subtotal: number;
  shipping: number;
  tax: number;
  total: number;
}
```

## Backend mapping notes

| Frontend                                     | Backend (Prisma)                                        |
| -------------------------------------------- | ------------------------------------------------------- |
| `Product.price` / `ApiProduct.price_cents`   | `Product.priceCents` (Int)                              |
| `Product.category`                           | `Product.category.name`                                 |
| `deliveryMethod: 'standard'`                 | `DeliveryMethod.STANDARD`                               |
| `paymentMethod: 'cod'`                       | `PaymentMethod.COD`                                     |
| `ConfirmedOrder.items[].price`               | `OrderItem.unitPriceCents` (snapshot at order time)     |
| `ConfirmedOrder.subtotal/shipping/tax/total` | `Order.subtotalCents/shippingCents/taxCents/totalCents` |

## Pricing & Shipping Constants (`crumea_shop/features/cart/cart.logic.ts`)

| Constant                  | Major Units (USD) | Backend Integer Cents / Rate |
| ------------------------- | ----------------- | ---------------------------- |
| `FREE_SHIPPING_THRESHOLD` | `$50.00`          | `5000` cents                 |
| `STANDARD_SHIPPING_FEE`   | `$5.00`           | `500` cents                  |
| `EXPRESS_SHIPPING_FEE`    | `$15.00`          | `1500` cents                 |
| `TAX_RATE`                | `8%`              | `0.08`                       |

/**
 * Idempotent development seed for CRUMÉA • Luxury Artisan Bakery.
 * Every write is an `upsert` keyed on a unique column (slug / email), so running it repeatedly converges to
 * the same state without duplicating rows. Run with `npm run db:seed`.
 */
import argon2 from 'argon2';
import { z } from 'zod';
import { env } from '../src/config/env.config.js';
import { disconnectPrisma, prisma } from '../src/lib/prisma.js';
import { Role } from '../src/generated/prisma/client.js';

const seedEnvSchema = z.object({
  SEED_ADMIN_PASSWORD: z.string().min(12).default('CrumeaAdmin!2026'),
});

interface CategorySeed {
  name: string;
  slug: string;
}

interface ProductSeed {
  name: string;
  slug: string;
  description: string;
  priceCents: number;
  image: string;
  inStock: boolean;
  categorySlug: string;
}

const CATEGORIES: readonly CategorySeed[] = [
  { name: 'Viennoiserie', slug: 'viennoiserie' },
  { name: 'Tarts & Cakes', slug: 'tarts-and-cakes' },
  { name: 'Artisan Breads', slug: 'artisan-breads' },
  { name: 'Gift Boxes', slug: 'gift-boxes' },
];

const PRODUCTS: readonly ProductSeed[] = [
  {
    name: 'Croissant au Beurre AOP',
    slug: 'croissant-au-beurre-aop',
    description:
      'Laminated over three days with Charentes-Poitou AOP butter for a shattering, honeycombed crumb and a deep caramelised crust.',
    priceCents: 450,
    image: '/images/products/croissant-au-beurre-aop.jpg',
    inStock: true,
    categorySlug: 'viennoiserie',
  },
  {
    name: 'Pain au Chocolat Grand Cru',
    slug: 'pain-au-chocolat-grand-cru',
    description:
      'Twin batons of 70% Valrhona Guanaja folded into our signature feuilletage, baked until glossy and crisp.',
    priceCents: 520,
    image: '/images/products/pain-au-chocolat-grand-cru.jpg',
    inStock: true,
    categorySlug: 'viennoiserie',
  },
  {
    name: 'Kouign-Amann Fleur de Sel',
    slug: 'kouign-amann-fleur-de-sel',
    description:
      'A Breton classic — buttery layers caramelised in the mould and finished with hand-harvested Guérande fleur de sel.',
    priceCents: 580,
    image: '/images/products/kouign-amann-fleur-de-sel.jpg',
    inStock: true,
    categorySlug: 'viennoiserie',
  },
  {
    name: 'Tarte au Citron Meringuée',
    slug: 'tarte-au-citron-meringuee',
    description:
      'Sablé breton shell, Menton lemon crémeux and torched Italian meringue — bright, silky and perfectly balanced.',
    priceCents: 3800,
    image: '/images/products/tarte-au-citron-meringuee.jpg',
    inStock: true,
    categorySlug: 'tarts-and-cakes',
  },
  {
    name: 'Paris-Brest Praliné Noisette',
    slug: 'paris-brest-praline-noisette',
    description:
      'Crisp choux crown filled with Piedmont hazelnut praline mousseline and a molten praliné heart.',
    priceCents: 4200,
    image: '/images/products/paris-brest-praline-noisette.jpg',
    inStock: true,
    categorySlug: 'tarts-and-cakes',
  },
  {
    name: 'Baguette Tradition au Levain',
    slug: 'baguette-tradition-au-levain',
    description:
      'Slow-fermented for 36 hours with our wild levain and Label Rouge flour for a blistered crust and creamy, open crumb.',
    priceCents: 390,
    image: '/images/products/baguette-tradition-au-levain.jpg',
    inStock: true,
    categorySlug: 'artisan-breads',
  },
  {
    name: 'Miche de Campagne Seigle & Noix',
    slug: 'miche-de-campagne-seigle-noix',
    description:
      'A rustic 1 kg country loaf of stone-ground rye and Périgord walnuts, baked dark on the hearth.',
    priceCents: 1150,
    image: '/images/products/miche-de-campagne-seigle-noix.jpg',
    inStock: false,
    categorySlug: 'artisan-breads',
  },
  {
    name: 'Coffret Macarons Signature',
    slug: 'coffret-macarons-signature',
    description:
      'Twelve hand-piped macarons — pistachio de Sicile, framboise-rose, vanille Tahitienne and more — in our gilded keepsake box.',
    priceCents: 3600,
    image: '/images/products/coffret-macarons-signature.jpg',
    inStock: true,
    categorySlug: 'gift-boxes',
  },
];

const ADMIN = {
  email: 'admin@crumea.atelier',
  fullName: 'CRUMÉA Atelier Admin',
};

async function seedCategories(): Promise<Map<string, number>> {
  const idsBySlug = new Map<string, number>();
  for (const category of CATEGORIES) {
    const row = await prisma.category.upsert({
      where: { slug: category.slug },
      create: { name: category.name, slug: category.slug },
      update: { name: category.name },
    });
    idsBySlug.set(category.slug, row.id);
  }
  return idsBySlug;
}

async function seedProducts(categoryIds: ReadonlyMap<string, number>): Promise<void> {
  for (const product of PRODUCTS) {
    const categoryId = categoryIds.get(product.categorySlug);
    if (categoryId === undefined) {
      throw new Error(
        `Unknown category slug "${product.categorySlug}" for product "${product.slug}"`,
      );
    }

    const data = {
      name: product.name,
      description: product.description,
      priceCents: product.priceCents,
      image: product.image,
      inStock: product.inStock,
      categoryId,
    };

    await prisma.product.upsert({
      where: { slug: product.slug },
      create: { ...data, slug: product.slug },
      update: data,
    });
  }
}

async function seedAdmin(password: string): Promise<void> {
  const existing = await prisma.user.findUnique({
    where: { email: ADMIN.email },
    select: { passwordHash: true },
  });

  // Only re-hash when the configured password changed — keeps reruns fast and the hash stable.
  const passwordMatches =
    existing !== null && (await argon2.verify(existing.passwordHash, password).catch(() => false));
  const passwordHash = passwordMatches
    ? existing.passwordHash
    : await argon2.hash(password, { type: argon2.argon2id });

  await prisma.user.upsert({
    where: { email: ADMIN.email },
    create: { email: ADMIN.email, fullName: ADMIN.fullName, passwordHash, role: Role.ADMIN },
    update: { fullName: ADMIN.fullName, passwordHash, role: Role.ADMIN },
  });
}

async function main(): Promise<void> {
  if (env.NODE_ENV === 'production') {
    throw new Error('Refusing to run the development seed with NODE_ENV=production.');
  }

  const seedEnv = seedEnvSchema.safeParse(process.env);
  if (!seedEnv.success) {
    throw new Error(`Invalid seed environment: ${z.prettifyError(seedEnv.error)}`);
  }

  console.log('🌱 Seeding CRUMÉA database...');
  const categoryIds = await seedCategories();
  await seedProducts(categoryIds);
  await seedAdmin(seedEnv.data.SEED_ADMIN_PASSWORD);

  const [categories, products, users] = await Promise.all([
    prisma.category.count(),
    prisma.product.count(),
    prisma.user.count(),
  ]);
  console.log(
    `✅ Seed complete — categories: ${categories}, products: ${products}, users: ${users}`,
  );
}

main()
  .catch((error: unknown) => {
    console.error('❌ Seed failed:', error);
    process.exitCode = 1;
  })
  .finally(() => disconnectPrisma());

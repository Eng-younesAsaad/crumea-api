export interface ProductDTO {
  id: number;
  name: string;
  slug: string;
  description: string;
  priceCents: number;
  price: number;
  image: string;
  inStock: boolean;
  categoryId: number;
  category: string;
  categorySlug: string;
  createdAt: string;
  updatedAt: string;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface PaginatedProductsResult {
  items: ProductDTO[];
  meta: PaginationMeta;
}

export interface DeletedProductDTO {
  deletedId: number;
}

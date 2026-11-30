export interface CategoryDTO {
  id: number;
  name: string;
  slug: string;
  productCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface DeletedCategoryDTO {
  deletedId: number;
}

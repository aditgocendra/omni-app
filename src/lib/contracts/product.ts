export const CATEGORY_CODE_LENGTH = 3;
export const CATEGORY_NAME_MAX_LENGTH = 32;

/**
 * Compatible with `CategoryNode` in `#lib/types/master.ts`
 * (which extends `Category` and requires `parentId` and `children`).
 */
export interface CategoryNode {
	id: string;
	parentId: string | null;
	name: string;
	children: CategoryNode[];
}

export interface ProductCategoryRecord {
	id: string;
	code: string; // 3 uppercase letters, e.g. "ELC"
	name: string;
	category: string;
	parentId?: string | null;
	parent?: { id: string; code: string; name: string } | null;
	products: number;
	createdAt: string;
	description?: string;
}

export interface CreateCategoryPayload {
	code: string;
	name: string;
	parentId: string | null;
}

export interface UpdateCategoryPayload {
	name: string;
	parentId: string | null;
}

export interface BulkDeleteCategoryResult {
	deletedCount: number;
	errors: string[];
}

// ==========================================
// Product Manage
// ==========================================

export type ProductStatus = "active" | "disable";

export interface ProductVariant {
	id: string;
	name: string;
	sku: string;
	skuSuffix?: string;
	image?: string;
	stock: number;
	price?: number;
	cost?: number;
	status?: ProductStatus;
	attributes?: Record<string, string>;
	weight?: number;
	length?: number;
	width?: number;
	height?: number;
}

export interface ProductRecord {
	id: string;
	name: string;
	sku: string;
	image: string;
	category: string;
	merk: string;
	warehouse: string;
	stock: number;
	status: ProductStatus;
	createdAt: string;
	variants?: ProductVariant[];
	price?: number;
	description?: string;
	weight?: number;
	length?: number;
	width?: number;
	height?: number;
}

export type RawProductVariant = {
	id: string;
	name: string;
	sku: string;
	image?: string | null;
	stockOnHand?: number | null;
	sellingPrice?: number | null;
	price?: number | null;
	costPrice?: number | null;
	isActive: boolean;
};

export type RawProduct = {
	id: string;
	name: string;
	slug: string;
	thumb?: string | null;
	category?: { name: string } | null;
	brand?: { name: string } | null;
	totalStock?: number | null;
	isActive: boolean;
	createdAt: string;
	variants?: RawProductVariant[];
};

export type ProductListQuery = {
	categoryId?: string;
	brandId?: string;
	warehouseId?: string;
	search?: string;
	limit?: number;
};

export type StockBatchStatus = "ACTIVE" | "INBOUND" | "DEPLETED";

export type VariantStockBatch = {
	id: string;
	status: StockBatchStatus;
	initialQty: number;
	remainingQty: number;
	costPrice: number;
	receivedAt?: string | null;
	createdAt: string;
	isCurrentFifo?: boolean;
};

export type VariantBatchDetailResponse = {
	inventoryId: string | null;
	warehouseId: string;
	variantId: string;
	warehouse?: { id: string; code: string; name: string } | null;
	stockOnHand: number;
	stockReserved: number;
	sellingPrice?: number | null;
	batches: VariantStockBatch[];
};

export type AddStockBatchPayload = {
	warehouseId: string;
	variantId: string;
	qty: number;
	costPrice: number;
	sellingPrice?: number;
	status: "ACTIVE";
};

export type ActivateInboundPayload = {
	inventoryId: string;
};

export type BulkDeleteProductResult = {
	deletedCount: number;
	firstError: string | null;
};

export type ProductVariantTarget = {
	product: ProductRecord;
	variant: ProductVariant;
};

// ==========================================
// Product Detail & Write
// ==========================================

export type { UploadedImageResult, UploadImageScope } from '#lib/utils/image-upload.ts';

export interface UploadedImage {
	id: string;
	imageId?: string;
	name: string;
	size: number;
	url: string;
	key?: string;
	file?: File;
	isPrimary: boolean;
}

export interface BackendProductDetailCategory {
	id: string;
	code: string;
	name: string;
}

export interface BackendProductDetailBrand {
	id: string;
	name: string;
	slug: string;
}

export interface BackendProductDetailImage {
	id: string;
	url: string;
	altText: string | null;
	sortOrder: number;
}

export interface BackendProductDetailVariant {
	id: string;
	productId: string;
	sku: string;
	name: string;
	costPrice: number;
	sellingPrice: number;
	weightGram: number;
	isDefault: boolean;
	isActive: boolean;
	image: string | null;
	stockOnHand: number;
}

export interface BackendProductDetail {
	id: string;
	categoryId: string;
	brandId: string | null;
	name: string;
	slug: string;
	thumb: string | null;
	description: string | null;
	isActive: boolean;
	category?: BackendProductDetailCategory | null;
	brand?: BackendProductDetailBrand | null;
	images?: BackendProductDetailImage[];
	variants?: BackendProductDetailVariant[];
	totalStock?: number;
}

export type ProductImageInput = {
	id?: string;
	url: string;
	altText: string;
	sortOrder: number;
};

export type ProductVariantInput = {
	id?: string;
	name: string;
	sku: string;
	price: number;
	costPrice: number;
	stock: number;
	weightGram: number;
	isDefault: boolean;
	image: string | null;
};

export type CreateProductPayload = {
	id: string;
	categoryId: string;
	brandId: string | null;
	warehouseId: string | null;
	name: string;
	description?: string;
	thumb?: string;
	isActive: boolean;
	images?: ProductImageInput[];
	variants: ProductVariantInput[];
};

export type UpdateProductPayload = {
	categoryId: string;
	brandId: string | null;
	warehouseId: string | null;
	name: string;
	description?: string;
	thumb?: string;
	isActive: boolean;
	images: ProductImageInput[];
	variants: ProductVariantInput[];
};

// ==========================================
// Brand / Merk
// ==========================================

export const BRAND_NAME_MIN_LENGTH = 2;
export const BRAND_NAME_MAX_LENGTH = 100;

export interface ProductMerkRecord {
	id: string;
	name: string;
	slug: string;
	merk: string;
	products: number;
	createdAt: string;
	origin?: string;
}

export type BrandWritePayload = {
	name: string;
	slug?: string;
};

export type BulkDeleteBrandResult = {
	deletedCount: number;
	errors: string[];
};

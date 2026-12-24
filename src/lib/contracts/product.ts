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

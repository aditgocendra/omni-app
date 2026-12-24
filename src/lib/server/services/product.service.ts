import type { RequestEvent } from '@sveltejs/kit';
import { BAppError, bAppRequest } from '#lib/server/hono-client.ts';
import type {
	ActivateInboundPayload,
	AddStockBatchPayload,
	BulkDeleteCategoryResult,
	BulkDeleteProductResult,
	CreateCategoryPayload,
	ProductListQuery,
	RawProduct,
	UpdateCategoryPayload,
	VariantBatchDetailResponse
} from '#lib/contracts/product.ts';

const CATEGORY_ENDPOINT = '/api/v1/products/taxonomy/categories';
const PRODUCT_ENDPOINT = '/api/v1/products';
const STOCK_BATCHES_ENDPOINT = '/api/v1/inventory/stock/batches';
const STOCK_BATCH_ENDPOINT = '/api/v1/inventory/stock/batch';
const STOCK_ACTIVATE_INBOUND_ENDPOINT = '/api/v1/inventory/stock/activate-inbound';

export async function createCategory(
	event: RequestEvent,
	payload: CreateCategoryPayload
): Promise<void> {
	await bAppRequest<unknown>(event, CATEGORY_ENDPOINT, {
		method: 'POST',
		body: JSON.stringify(payload)
	});
}

export async function updateCategory(
	event: RequestEvent,
	id: string,
	payload: UpdateCategoryPayload
): Promise<void> {
	await bAppRequest<unknown>(event, `${CATEGORY_ENDPOINT}/${encodeURIComponent(id)}`, {
		method: 'PUT',
		body: JSON.stringify(payload)
	});
}

export async function deleteCategory(event: RequestEvent, id: string): Promise<void> {
	await bAppRequest<unknown>(event, `${CATEGORY_ENDPOINT}/${encodeURIComponent(id)}`, {
		method: 'DELETE'
	});
}

export async function deleteCategories(
	event: RequestEvent,
	ids: string[]
): Promise<BulkDeleteCategoryResult> {
	let deletedCount = 0;
	const errors: string[] = [];

	for (const id of ids) {
		try {
			await deleteCategory(event, id);
			deletedCount += 1;
		} catch (err: unknown) {
			if (err instanceof BAppError) {
				errors.push(err.message || `ID ${id} failed`);
			} else {
				errors.push(err instanceof Error && err.message ? err.message : `ID ${id} error`);
			}
		}
	}

	return { deletedCount, errors };
}

export async function listProducts(
	event: RequestEvent,
	query: ProductListQuery = {}
): Promise<RawProduct[]> {
	const params = new URLSearchParams();
	params.set('limit', String(query.limit ?? 100));

	if (query.categoryId && query.categoryId !== '' && query.categoryId !== 'all') {
		params.set('categoryId', query.categoryId);
	}

	if (query.brandId && query.brandId !== '' && query.brandId !== 'all') {
		params.set('brandId', query.brandId);
	}

	if (query.warehouseId && query.warehouseId !== '') {
		params.set('warehouseId', query.warehouseId);
	}

	const search = query.search?.trim();
	if (search) {
		params.set('search', search);
	}

	const data = await bAppRequest<{ products?: RawProduct[] } | null>(
		event,
		`${PRODUCT_ENDPOINT}?${params.toString()}`,
		{ method: 'GET' }
	);

	return Array.isArray(data?.products) ? data.products : [];
}

export async function getVariantStockBatches(
	event: RequestEvent,
	params: { warehouseId: string; variantId: string }
): Promise<VariantBatchDetailResponse> {
	const searchParams = new URLSearchParams();
	searchParams.set('warehouseId', params.warehouseId);
	searchParams.set('variantId', params.variantId);

	const data = await bAppRequest<VariantBatchDetailResponse | null>(
		event,
		`${STOCK_BATCHES_ENDPOINT}?${searchParams.toString()}`,
		{ method: 'GET' }
	);

	if (!data) {
		throw new BAppError(502, 'Invalid stock batch response.');
	}

	return data;
}

export async function deleteProduct(event: RequestEvent, id: string): Promise<void> {
	await bAppRequest<unknown>(event, `${PRODUCT_ENDPOINT}/${encodeURIComponent(id)}`, {
		method: 'DELETE'
	});
}

export async function deleteProducts(
	event: RequestEvent,
	ids: string[]
): Promise<BulkDeleteProductResult> {
	let deletedCount = 0;
	let firstError: string | null = null;

	for (const id of ids) {
		try {
			await deleteProduct(event, id);
			deletedCount += 1;
		} catch (err: unknown) {
			if (firstError === null) {
				if (err instanceof BAppError) {
					firstError = err.message || 'Failed to delete product';
				} else if (err instanceof Error) {
					firstError = err.message || 'Failed to delete product';
				} else {
					firstError = 'Failed to delete product';
				}
			}
		}
	}

	return { deletedCount, firstError };
}

export async function addStockBatch(
	event: RequestEvent,
	payload: AddStockBatchPayload
): Promise<void> {
	await bAppRequest<unknown>(event, STOCK_BATCH_ENDPOINT, {
		method: 'POST',
		body: JSON.stringify(payload)
	});
}

export async function activateInboundBatch(
	event: RequestEvent,
	payload: ActivateInboundPayload
): Promise<void> {
	await bAppRequest<unknown>(event, STOCK_ACTIVATE_INBOUND_ENDPOINT, {
		method: 'POST',
		body: JSON.stringify(payload)
	});
}

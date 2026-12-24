import type { RequestEvent } from '@sveltejs/kit';
import { BAppError, bAppRequest } from '#lib/server/hono-client.ts';
import type {
	BulkDeleteCategoryResult,
	CreateCategoryPayload,
	UpdateCategoryPayload
} from '#lib/contracts/product.ts';

const CATEGORY_ENDPOINT = '/api/v1/products/taxonomy/categories';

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

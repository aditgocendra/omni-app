import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { BAppError } from '#lib/server/hono-client.ts';
import type { AddStockBatchPayload } from '#lib/contracts/product.ts';
import {
	activateInboundBatch,
	addStockBatch,
	deleteProduct,
	deleteProducts,
	listProducts
} from '#lib/server/services/product.service.ts';

const ID_FIELDS = ['ids', 'id', 'ids[]', 'productIds', 'selectedIds'] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseJson(value: unknown): unknown {
	if (typeof value !== 'string') return null;
	const trimmed = value.trim();
	if (!trimmed) return null;
	try {
		return JSON.parse(trimmed) as unknown;
	} catch {
		return null;
	}
}

function toTrimmedString(value: unknown): string {
	if (typeof value === 'string') return value.trim();
	if (typeof value === 'number' && Number.isFinite(value)) return String(value);
	return '';
}

function toFiniteNumber(value: unknown): number | null {
	if (typeof value === 'number') {
		return Number.isFinite(value) ? value : null;
	}
	if (typeof value === 'string') {
		const trimmed = value.trim();
		if (!trimmed) return null;
		const parsed = Number(trimmed);
		return Number.isFinite(parsed) ? parsed : null;
	}
	return null;
}

function extractIds(formData: FormData): string[] {
	const ids = new Set<string>();

	const addValue = (value: unknown): void => {
		if (Array.isArray(value)) {
			const items: unknown[] = value;
			for (const item of items) {
				addValue(item);
			}
			return;
		}

		const text = toTrimmedString(value);
		if (!text) return;

		if (text.startsWith('[')) {
			const parsed = parseJson(text);
			if (Array.isArray(parsed)) {
				const items: unknown[] = parsed;
				for (const item of items) {
					addValue(item);
				}
				return;
			}
		}

		ids.add(text);
	};

	for (const field of ID_FIELDS) {
		for (const value of formData.getAll(field)) {
			addValue(value);
		}
	}

	return Array.from(ids);
}

export const load: PageServerLoad = async (event) => {
	const { url } = event;

	const categoryParam = url.searchParams.get('categoryId')?.trim() ?? '';
	const brandParam = url.searchParams.get('brandId')?.trim() ?? '';
	const warehouseParam = url.searchParams.get('warehouseId')?.trim() ?? '';
	const searchParam = url.searchParams.get('search')?.trim() ?? '';

	const filters = {
		categoryId: categoryParam === 'all' ? '' : categoryParam,
		brandId: brandParam === 'all' ? '' : brandParam,
		warehouseId: warehouseParam,
		search: searchParam
	};

	try {
		const products = await listProducts(event, {
			limit: 100,
			categoryId: filters.categoryId || undefined,
			brandId: filters.brandId || undefined,
			warehouseId: filters.warehouseId || undefined,
			search: filters.search || undefined
		});

		return { products, filters, loadError: null };
	} catch (err: unknown) {
		if (err instanceof BAppError) {
			return { products: [], filters, loadError: err.message };
		}
		throw err;
	}
};

export const actions: Actions = {
	delete: async (event) => {
		const formData = await event.request.formData();
		const id = toTrimmedString(formData.get('id'));

		if (!id) {
			return fail(400, { action: 'delete' as const, message: 'Product ID is required.' });
		}

		try {
			await deleteProduct(event, id);
			return { action: 'delete' as const, id };
		} catch (err: unknown) {
			if (err instanceof BAppError) {
				return fail(err.status, { action: 'delete' as const, message: err.message });
			}
			throw err;
		}
	},

	deleteMany: async (event) => {
		const formData = await event.request.formData();
		const ids = extractIds(formData);

		if (ids.length === 0) {
			return fail(400, {
				action: 'deleteMany' as const,
				deletedCount: 0,
				firstError: 'No products selected.',
				message: 'No products selected.'
			});
		}

		const result = await deleteProducts(event, ids);

		if (result.deletedCount === 0 && result.firstError) {
			return fail(400, {
				action: 'deleteMany' as const,
				deletedCount: 0,
				firstError: result.firstError,
				message: result.firstError
			});
		}

		return { action: 'deleteMany' as const, ...result };
	},

	addBatch: async (event) => {
		const formData = await event.request.formData();
		const parsedPayload = parseJson(formData.get('payload'));
		const payloadRecord = isRecord(parsedPayload) ? parsedPayload : null;

		const readField = (key: string): unknown => {
			if (payloadRecord !== null && key in payloadRecord) {
				return payloadRecord[key];
			}
			return formData.get(key);
		};

		const warehouseId = toTrimmedString(readField('warehouseId'));
		const variantId = toTrimmedString(readField('variantId'));
		const qty = toFiniteNumber(readField('qty'));
		const costPrice = toFiniteNumber(readField('costPrice'));
		const sellingPrice = toFiniteNumber(readField('sellingPrice'));

		if (!warehouseId) {
			return fail(400, { action: 'addBatch' as const, message: 'Warehouse is required.' });
		}

		if (!variantId) {
			return fail(400, { action: 'addBatch' as const, message: 'Variant is required.' });
		}

		if (qty === null || !Number.isInteger(qty) || qty <= 0) {
			return fail(400, {
				action: 'addBatch' as const,
				message: 'Quantity must be a positive integer.'
			});
		}

		if (costPrice === null || !Number.isFinite(costPrice) || costPrice <= 0) {
			return fail(400, {
				action: 'addBatch' as const,
				message: 'Cost price must be a positive number.'
			});
		}

		const payload: AddStockBatchPayload = {
			warehouseId,
			variantId,
			qty,
			costPrice,
			status: 'ACTIVE'
		};

		if (sellingPrice !== null && Number.isFinite(sellingPrice) && sellingPrice > 0) {
			payload.sellingPrice = sellingPrice;
		}

		try {
			await addStockBatch(event, payload);
			return { action: 'addBatch' as const };
		} catch (err: unknown) {
			if (err instanceof BAppError) {
				return fail(err.status, { action: 'addBatch' as const, message: err.message });
			}
			throw err;
		}
	},

	activateInbound: async (event) => {
		const formData = await event.request.formData();
		const inventoryId = toTrimmedString(formData.get('inventoryId'));

		if (!inventoryId) {
			return fail(400, {
				action: 'activateInbound' as const,
				message: 'Inventory ID is required.'
			});
		}

		try {
			await activateInboundBatch(event, { inventoryId });
			return { action: 'activateInbound' as const, inventoryId };
		} catch (err: unknown) {
			if (err instanceof BAppError) {
				return fail(err.status, { action: 'activateInbound' as const, message: err.message });
			}
			throw err;
		}
	}
};


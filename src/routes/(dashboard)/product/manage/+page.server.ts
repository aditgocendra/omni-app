import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { BAppError } from '#lib/server/hono-client.ts';
import {
	activateInboundBatch,
	addStockBatch,
	deleteProduct,
	deleteProducts,
	listProducts
} from '#lib/server/services/product.service.ts';
import {
	ProductFormValidationError,
	parseActivateInboundFormData,
	parseAddStockBatchFormData,
	parseDeleteManyProductsFormData,
	parseDeleteProductFormData
} from '#lib/server/validation/product-form.ts';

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

		try {
			const id = parseDeleteProductFormData(formData);
			await deleteProduct(event, id);
			return { action: 'delete' as const, id };
		} catch (err: unknown) {
			if (err instanceof ProductFormValidationError) {
				return fail(400, { action: 'delete' as const, message: err.message });
			}
			if (err instanceof BAppError) {
				return fail(err.status, { action: 'delete' as const, message: err.message });
			}
			throw err;
		}
	},

	deleteMany: async (event) => {
		const formData = await event.request.formData();

		let ids: string[];
		try {
			ids = parseDeleteManyProductsFormData(formData);
		} catch (err: unknown) {
			if (err instanceof ProductFormValidationError) {
				return fail(400, {
					action: 'deleteMany' as const,
					deletedCount: 0,
					firstError: err.message,
					message: err.message
				});
			}
			throw err;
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

		try {
			const payload = parseAddStockBatchFormData(formData);
			await addStockBatch(event, payload);
			return { action: 'addBatch' as const };
		} catch (err: unknown) {
			if (err instanceof ProductFormValidationError) {
				return fail(400, { action: 'addBatch' as const, message: err.message });
			}
			if (err instanceof BAppError) {
				return fail(err.status, { action: 'addBatch' as const, message: err.message });
			}
			throw err;
		}
	},

	activateInbound: async (event) => {
		const formData = await event.request.formData();

		try {
			const inventoryId = parseActivateInboundFormData(formData);
			await activateInboundBatch(event, { inventoryId });
			return { action: 'activateInbound' as const, inventoryId };
		} catch (err: unknown) {
			if (err instanceof ProductFormValidationError) {
				return fail(400, {
					action: 'activateInbound' as const,
					message: err.message
				});
			}
			if (err instanceof BAppError) {
				return fail(err.status, { action: 'activateInbound' as const, message: err.message });
			}
			throw err;
		}
	}
};


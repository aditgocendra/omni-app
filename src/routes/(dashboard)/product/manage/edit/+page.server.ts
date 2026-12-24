import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { BAppError } from '#lib/server/hono-client.ts';
import { getProductById, updateProduct } from '#lib/server/services/product.service.ts';
import {
	parseUpdateProductPayload,
	ProductFormValidationError
} from '#lib/server/validation/product-form.ts';

export const load: PageServerLoad = async (event) => {
	const { url } = event;
	const productId = url.searchParams.get('id')?.trim() ?? '';

	if (productId === '') {
		return { productId: null, product: null, loadError: 'NOT_FOUND' as const };
	}

	try {
		const product = await getProductById(event, productId);
		return { productId, product, loadError: null };
	} catch (err: unknown) {
		if (err instanceof BAppError) {
			return {
				productId,
				product: null,
				loadError: err.status === 404 ? ('NOT_FOUND' as const) : err.message
			};
		}
		throw err;
	}
};

export const actions: Actions = {
	save: async (event) => {
		const { url } = event;
		const formData = await event.request.formData();
		const rawId = formData.get('id');
		const id =
			(typeof rawId === 'string' ? rawId.trim() : '') ||
			(url.searchParams.get('id')?.trim() ?? '');

		try {
			if (id === '') {
				return fail(400, {
					action: 'save' as const,
					message: 'ID produk wajib diisi.',
					errors: null
				});
			}

			const payload = parseUpdateProductPayload(formData.get('payload'));
			await updateProduct(event, id, payload);
			return { action: 'save' as const, id };
		} catch (err: unknown) {
			if (err instanceof ProductFormValidationError) {
				return fail(400, {
					action: 'save' as const,
					message: err.message,
					errors: null
				});
			}
			if (err instanceof BAppError) {
				return fail(err.status, {
					action: 'save' as const,
					message: err.message,
					errors: err.errors ?? null
				});
			}
			throw err;
		}
	}
};

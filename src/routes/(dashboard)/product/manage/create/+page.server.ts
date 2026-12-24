import { fail } from '@sveltejs/kit';
import type { Actions } from './$types';
import { BAppError } from '#lib/server/hono-client.ts';
import { createProduct } from '#lib/server/services/product.service.ts';
import {
	parseCreateProductPayload,
	ProductFormValidationError
} from '#lib/server/validation/product-form.ts';

export const actions: Actions = {
	save: async (event) => {
		try {
			const formData = await event.request.formData();
			const payload = parseCreateProductPayload(formData.get('payload'));
			await createProduct(event, payload);
			return { action: 'save' as const };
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

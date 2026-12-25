import { fail } from '@sveltejs/kit';
import type { Actions } from './$types';
import { BAppError } from '#lib/server/hono-client.ts';
import {
	createCategory,
	deleteCategory,
	deleteCategories,
	updateCategory
} from '#lib/server/services/product.service.ts';
import {
	CategoryFormValidationError,
	parseCreateCategoryFormData,
	parseDeleteCategoryFormData,
	parseDeleteManyCategoriesFormData,
	parseUpdateCategoryFormData
} from '#lib/server/validation/category-form.ts';

export const actions: Actions = {
	create: async (event) => {
		const formData = await event.request.formData();

		try {
			const payload = parseCreateCategoryFormData(formData);
			await createCategory(event, payload);
			return { action: 'create' as const };
		} catch (err: unknown) {
			if (err instanceof CategoryFormValidationError) {
				return fail(400, { action: 'create' as const, message: err.message });
			}
			if (err instanceof BAppError) {
				return fail(err.status, { action: 'create' as const, message: err.message });
			}
			throw err;
		}
	},

	update: async (event) => {
		const formData = await event.request.formData();

		try {
			const { id, payload } = parseUpdateCategoryFormData(formData);
			await updateCategory(event, id, payload);
			return { action: 'update' as const, id };
		} catch (err: unknown) {
			if (err instanceof CategoryFormValidationError) {
				return fail(400, { action: 'update' as const, message: err.message });
			}
			if (err instanceof BAppError) {
				return fail(err.status, { action: 'update' as const, message: err.message });
			}
			throw err;
		}
	},

	delete: async (event) => {
		const formData = await event.request.formData();

		try {
			const id = parseDeleteCategoryFormData(formData);
			await deleteCategory(event, id);
			return { action: 'delete' as const, id };
		} catch (err: unknown) {
			if (err instanceof CategoryFormValidationError) {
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
			ids = parseDeleteManyCategoriesFormData(formData);
		} catch (err: unknown) {
			if (err instanceof CategoryFormValidationError) {
				return fail(400, {
					action: 'deleteMany' as const,
					deletedCount: 0,
					errors: [err.message],
					message: err.message
				});
			}
			throw err;
		}

		const result = await deleteCategories(event, ids);

		if (result.deletedCount === 0 && result.errors.length > 0) {
			return fail(400, {
				action: 'deleteMany' as const,
				...result,
				message: result.errors[0]
			});
		}

		return { action: 'deleteMany' as const, ...result };
	}
};

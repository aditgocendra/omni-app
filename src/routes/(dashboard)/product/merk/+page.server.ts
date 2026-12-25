import { fail } from '@sveltejs/kit';
import type { Actions } from './$types';
import { BAppError } from '#lib/server/hono-client.ts';
import {
	createBrand,
	deleteBrand,
	deleteBrands,
	updateBrand
} from '#lib/server/services/product.service.ts';
import {
	BRAND_ID_ERROR,
	BRAND_NAME_ERROR,
	BRANDS_NO_SELECTION_MESSAGE,
	extractIds,
	parseBrandPayload,
	readId,
	resolveSource
} from '#lib/server/validation/brand-form.ts';

export const actions: Actions = {
	create: async (event) => {
		const source = await resolveSource(event.request);
		const { payload, error } = parseBrandPayload(source);

		if (!payload) {
			return fail(400, { action: 'create' as const, message: error ?? BRAND_NAME_ERROR });
		}

		try {
			await createBrand(event, payload);
		} catch (err: unknown) {
			if (err instanceof BAppError) {
				return fail(err.status, { action: 'create' as const, message: err.message });
			}
			throw err;
		}

		return { action: 'create' as const };
	},

	update: async (event) => {
		const source = await resolveSource(event.request);
		const id = readId(source);
		const { payload, error } = parseBrandPayload(source);

		if (!id) {
			return fail(400, { action: 'update' as const, message: BRAND_ID_ERROR });
		}

		if (!payload) {
			return fail(400, { action: 'update' as const, message: error ?? BRAND_NAME_ERROR });
		}

		try {
			await updateBrand(event, id, payload);
		} catch (err: unknown) {
			if (err instanceof BAppError) {
				return fail(err.status, { action: 'update' as const, message: err.message });
			}
			throw err;
		}

		return { action: 'update' as const, id };
	},

	delete: async (event) => {
		const source = await resolveSource(event.request);
		const id = readId(source);

		if (!id) {
			return fail(400, { action: 'delete' as const, message: BRAND_ID_ERROR });
		}

		try {
			await deleteBrand(event, id);
		} catch (err: unknown) {
			if (err instanceof BAppError) {
				return fail(err.status, { action: 'delete' as const, message: err.message });
			}
			throw err;
		}

		return { action: 'delete' as const, id };
	},

	deleteMany: async (event) => {
		const source = await resolveSource(event.request);
		const ids = extractIds(source);

		if (ids.length === 0) {
			return fail(400, {
				action: 'deleteMany' as const,
				deletedCount: 0,
				errors: [BRANDS_NO_SELECTION_MESSAGE],
				message: BRANDS_NO_SELECTION_MESSAGE
			});
		}

		const result = await deleteBrands(event, ids);

		if (result.deletedCount === 0 && result.errors.length > 0) {
			return fail(400, {
				action: 'deleteMany' as const,
				deletedCount: result.deletedCount,
				errors: result.errors,
				message: result.errors[0] ?? 'No brands were deleted.'
			});
		}

		return {
			action: 'deleteMany' as const,
			deletedCount: result.deletedCount,
			errors: result.errors
		};
	}
};

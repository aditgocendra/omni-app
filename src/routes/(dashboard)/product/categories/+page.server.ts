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
	CATEGORY_CODE_LENGTH,
	CATEGORY_NAME_MAX_LENGTH,
	type CreateCategoryPayload,
	type UpdateCategoryPayload
} from '#lib/contracts/product.ts';

const CODE_VALIDATION_MESSAGE = 'Category code must be exactly 3 uppercase letters (e.g. ELC)';
const NAME_VALIDATION_MESSAGE = 'Category name must be between 1 and 32 characters';
const ID_VALIDATION_MESSAGE = 'Category ID is required.';
const NO_SELECTION_MESSAGE = 'No categories selected.';

const ID_FIELDS = ['ids', 'ids[]', 'id', 'categoryIds', 'categoryIds[]'] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseJson(value: unknown): unknown {
	if (typeof value !== 'string') return null;
	const trimmed = value.trim();
	if (!trimmed) return null;
	try {
		const parsed: unknown = JSON.parse(trimmed);
		return parsed;
	} catch {
		return null;
	}
}

function readField(
	formData: FormData,
	payload: Record<string, unknown> | null,
	key: string
): string | null {
	if (payload) {
		const value = payload[key];
		if (value === null) return null;
		if (typeof value === 'string') return value;
		if (typeof value === 'number' && Number.isFinite(value)) return String(value);
	}
	const formValue = formData.get(key);
	return typeof formValue === 'string' ? formValue : null;
}

function extractIds(formData: FormData): string[] {
	const ids = new Set<string>();

	const addValue = (value: unknown): void => {
		if (typeof value === 'string') {
			const trimmed = value.trim();
			if (trimmed) ids.add(trimmed);
			return;
		}
		if (typeof value === 'number' && Number.isFinite(value)) {
			ids.add(String(value));
		}
	};

	const addFieldValue = (value: unknown): void => {
		if (typeof value !== 'string') return;
		const trimmed = value.trim();
		if (!trimmed) return;

		const parsed = parseJson(trimmed);
		if (Array.isArray(parsed)) {
			const items: unknown[] = parsed;
			for (const item of items) {
				addValue(item);
			}
			return;
		}

		addValue(trimmed);
	};

	for (const field of ID_FIELDS) {
		for (const value of formData.getAll(field)) {
			addFieldValue(value);
		}
	}

	return [...ids];
}

function normalizeParentId(value: string | null): string | null {
	if (value === null) return null;
	const trimmed = value.trim();
	return trimmed.length > 0 ? trimmed : null;
}

function normalizeCode(value: string | null): string | null {
	if (value === null) return null;
	const code = value.trim().toUpperCase();
	return code.length === CATEGORY_CODE_LENGTH ? code : null;
}

function normalizeName(value: string | null): string | null {
	if (value === null) return null;
	const name = value.trim();
	return name.length > 0 && name.length <= CATEGORY_NAME_MAX_LENGTH ? name : null;
}

export const actions: Actions = {
	create: async (event) => {
		const formData = await event.request.formData();
		const parsedPayload = parseJson(formData.get('payload'));
		const payload = isRecord(parsedPayload) ? parsedPayload : null;

		const code = normalizeCode(readField(formData, payload, 'code'));
		if (!code) {
			return fail(400, { action: 'create' as const, message: CODE_VALIDATION_MESSAGE });
		}

		const name = normalizeName(readField(formData, payload, 'name'));
		if (!name) {
			return fail(400, { action: 'create' as const, message: NAME_VALIDATION_MESSAGE });
		}

		const parentId = normalizeParentId(readField(formData, payload, 'parentId'));
		const createPayload: CreateCategoryPayload = { code, name, parentId };

		try {
			await createCategory(event, createPayload);
			return { action: 'create' as const };
		} catch (err: unknown) {
			if (err instanceof BAppError) {
				return fail(err.status, { action: 'create' as const, message: err.message });
			}
			throw err;
		}
	},

	update: async (event) => {
		const formData = await event.request.formData();
		const parsedPayload = parseJson(formData.get('payload'));
		const payload = isRecord(parsedPayload) ? parsedPayload : null;

		const rawId = readField(formData, payload, 'id');
		const id = rawId ? rawId.trim() : '';
		if (!id) {
			return fail(400, { action: 'update' as const, message: ID_VALIDATION_MESSAGE });
		}

		const name = normalizeName(readField(formData, payload, 'name'));
		if (!name) {
			return fail(400, { action: 'update' as const, message: NAME_VALIDATION_MESSAGE });
		}

		const parentId = normalizeParentId(readField(formData, payload, 'parentId'));
		const updatePayload: UpdateCategoryPayload = { name, parentId };

		try {
			await updateCategory(event, id, updatePayload);
			return { action: 'update' as const, id };
		} catch (err: unknown) {
			if (err instanceof BAppError) {
				return fail(err.status, { action: 'update' as const, message: err.message });
			}
			throw err;
		}
	},

	delete: async (event) => {
		const formData = await event.request.formData();
		const parsedPayload = parseJson(formData.get('payload'));
		const payload = isRecord(parsedPayload) ? parsedPayload : null;

		const rawId = readField(formData, payload, 'id');
		const id = rawId ? rawId.trim() : '';
		if (!id) {
			return fail(400, { action: 'delete' as const, message: ID_VALIDATION_MESSAGE });
		}

		try {
			await deleteCategory(event, id);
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
				errors: [NO_SELECTION_MESSAGE],
				message: NO_SELECTION_MESSAGE
			});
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

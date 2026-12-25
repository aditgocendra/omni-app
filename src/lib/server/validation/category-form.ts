import {
	CATEGORY_CODE_LENGTH,
	CATEGORY_NAME_MAX_LENGTH,
	type CreateCategoryPayload,
	type UpdateCategoryPayload
} from '#lib/contracts/product.ts';
import { isRecord, parseJson } from './helpers.ts';

const CODE_VALIDATION_MESSAGE = 'Category code must be exactly 3 uppercase letters (e.g. ELC)';
const NAME_VALIDATION_MESSAGE = 'Category name must be between 1 and 32 characters';
const ID_VALIDATION_MESSAGE = 'Category ID is required.';
const NO_SELECTION_MESSAGE = 'No categories selected.';

const CATEGORY_ID_FIELDS = ['ids', 'ids[]', 'id', 'categoryIds', 'categoryIds[]'] as const;

export class CategoryFormValidationError extends Error {
	constructor(message: string) {
		super(message);
		this.name = 'CategoryFormValidationError';
	}
}

function readPayload(formData: FormData): Record<string, unknown> | null {
	const rawPayload = formData.get('payload');
	const parsedPayload = typeof rawPayload === 'string' ? parseJson(rawPayload) : null;
	return isRecord(parsedPayload) ? parsedPayload : null;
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

	for (const field of CATEGORY_ID_FIELDS) {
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

export function parseCreateCategoryFormData(formData: FormData): CreateCategoryPayload {
	const payloadRecord = readPayload(formData);

	const code = normalizeCode(readField(formData, payloadRecord, 'code'));
	if (!code) {
		throw new CategoryFormValidationError(CODE_VALIDATION_MESSAGE);
	}

	const name = normalizeName(readField(formData, payloadRecord, 'name'));
	if (!name) {
		throw new CategoryFormValidationError(NAME_VALIDATION_MESSAGE);
	}

	const parentId = normalizeParentId(readField(formData, payloadRecord, 'parentId'));
	return { code, name, parentId };
}

export function parseUpdateCategoryFormData(
	formData: FormData
): { id: string; payload: UpdateCategoryPayload } {
	const payloadRecord = readPayload(formData);

	const rawId = readField(formData, payloadRecord, 'id');
	const id = rawId ? rawId.trim() : '';
	if (!id) {
		throw new CategoryFormValidationError(ID_VALIDATION_MESSAGE);
	}

	const name = normalizeName(readField(formData, payloadRecord, 'name'));
	if (!name) {
		throw new CategoryFormValidationError(NAME_VALIDATION_MESSAGE);
	}

	const parentId = normalizeParentId(readField(formData, payloadRecord, 'parentId'));
	return { id, payload: { name, parentId } };
}

export function parseDeleteCategoryFormData(formData: FormData): string {
	const payloadRecord = readPayload(formData);

	const rawId = readField(formData, payloadRecord, 'id');
	const id = rawId ? rawId.trim() : '';
	if (!id) {
		throw new CategoryFormValidationError(ID_VALIDATION_MESSAGE);
	}

	return id;
}

export function parseDeleteManyCategoriesFormData(formData: FormData): string[] {
	const ids = extractIds(formData);
	if (ids.length === 0) {
		throw new CategoryFormValidationError(NO_SELECTION_MESSAGE);
	}
	return ids;
}
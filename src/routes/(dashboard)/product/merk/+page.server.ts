import { fail } from '@sveltejs/kit';
import type { Actions } from './$types';
import {
	BRAND_NAME_MAX_LENGTH,
	BRAND_NAME_MIN_LENGTH,
	type BrandWritePayload
} from '#lib/contracts/product.ts';
import { BAppError } from '#lib/server/hono-client.ts';
import {
	createBrand,
	deleteBrand,
	deleteBrands,
	updateBrand
} from '#lib/server/services/product.service.ts';

const BRAND_NAME_ERROR = 'Brand name must be between 2 and 100 characters';

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseJson(value: unknown): unknown {
	if (typeof value !== 'string') return null;
	const trimmed = value.trim();
	if (trimmed === '') return null;

	try {
		const parsed: unknown = JSON.parse(trimmed);
		return parsed;
	} catch {
		return null;
	}
}

function readField(source: Record<string, unknown> | null, key: string): unknown {
	if (!source) return undefined;
	return source[key];
}

function readId(source: Record<string, unknown> | null): string {
	const raw = readField(source, 'id');
	if (typeof raw === 'string') return raw.trim();
	if (typeof raw === 'number' && Number.isFinite(raw)) return String(raw);
	return '';
}

function collectIds(value: unknown, target: Set<string>): void {
	if (typeof value === 'string') {
		const trimmed = value.trim();
		if (trimmed === '') return;

		const parsed = parseJson(trimmed);
		if (Array.isArray(parsed)) {
			for (const entry of parsed) collectIds(entry, target);
			return;
		}

		target.add(trimmed);
		return;
	}

	if (Array.isArray(value)) {
		for (const entry of value) collectIds(entry, target);
		return;
	}

	if (typeof value === 'number' && Number.isFinite(value)) {
		target.add(String(value));
	}
}

function extractIds(source: Record<string, unknown> | null): string[] {
	const ids = new Set<string>();
	if (!source) return [];

	for (const key of ['ids', 'ids[]', 'id', 'brandIds[]']) {
		collectIds(source[key], ids);
	}

	return [...ids];
}

type BrandPayloadResult = {
	payload: BrandWritePayload | null;
	error: string | null;
};

function parseBrandPayload(source: Record<string, unknown> | null): BrandPayloadResult {
	const rawName = readField(source, 'name');
	const name = typeof rawName === 'string' ? rawName.trim() : '';

	if (name.length < BRAND_NAME_MIN_LENGTH || name.length > BRAND_NAME_MAX_LENGTH) {
		return { payload: null, error: BRAND_NAME_ERROR };
	}

	const rawSlug = readField(source, 'slug');
	const cleanSlug = typeof rawSlug === 'string' ? rawSlug.trim() : '';

	return {
		payload: {
			name,
			...(cleanSlug ? { slug: cleanSlug } : {})
		},
		error: null
	};
}

async function resolveSource(request: Request): Promise<Record<string, unknown> | null> {
	const contentType = request.headers.get('content-type') ?? '';

	if (
		contentType.includes('multipart/form-data') ||
		contentType.includes('application/x-www-form-urlencoded')
	) {
		const formData = await request.formData();
		const parsedPayload = parseJson(formData.get('payload'));
		const base = isRecord(parsedPayload) ? parsedPayload : null;
		const entries: Record<string, unknown> = base ? { ...base } : {};

		formData.forEach((value, key) => {
			if (key === 'payload') return;
			entries[key] = value;
		});

		return entries;
	}

	try {
		const body: unknown = await request.json();
		return isRecord(body) ? body : null;
	} catch {
		return null;
	}
}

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
			return fail(400, { action: 'update' as const, message: 'Brand ID is required.' });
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
			return fail(400, { action: 'delete' as const, message: 'Brand ID is required.' });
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
				errors: ['No brands selected.'],
				message: 'No brands selected.'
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

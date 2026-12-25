import {
	BRAND_NAME_MAX_LENGTH,
	BRAND_NAME_MIN_LENGTH,
	type BrandWritePayload
} from '#lib/contracts/product.ts';
import { isRecord, parseJson } from './helpers.ts';

export const BRAND_NAME_ERROR = 'Brand name must be between 2 and 100 characters';
export const BRAND_ID_ERROR = 'Brand ID is required.';
export const BRANDS_NO_SELECTION_MESSAGE = 'No brands selected.';

export function readField(source: Record<string, unknown> | null, key: string): unknown {
	if (!source) return undefined;
	return source[key];
}

export function readId(source: Record<string, unknown> | null): string {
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
			const items: unknown[] = parsed;
			for (const item of items) {
				collectIds(item, target);
			}
			return;
		}

		target.add(trimmed);
		return;
	}

	if (Array.isArray(value)) {
		const items: unknown[] = value;
		for (const item of items) {
			collectIds(item, target);
		}
		return;
	}

	if (typeof value === 'number' && Number.isFinite(value)) {
		target.add(String(value));
	}
}

export function extractIds(source: Record<string, unknown> | null): string[] {
	const ids = new Set<string>();
	if (!source) return [];

	for (const key of ['ids', 'ids[]', 'id', 'brandIds[]']) {
		collectIds(source[key], ids);
	}

	return [...ids];
}

export type BrandPayloadResult = {
	payload: BrandWritePayload | null;
	error: string | null;
};

export function parseBrandPayload(source: Record<string, unknown> | null): BrandPayloadResult {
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

export async function resolveSource(request: Request): Promise<Record<string, unknown> | null> {
	const contentType = request.headers.get('content-type') ?? '';

	if (
		contentType.includes('multipart/form-data') ||
		contentType.includes('application/x-www-form-urlencoded')
	) {
		const formData = await request.formData();
		const rawPayload = formData.get('payload');
		const parsedPayload = typeof rawPayload === 'string' ? parseJson(rawPayload) : null;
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
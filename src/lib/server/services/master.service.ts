import type { RequestEvent } from '@sveltejs/kit';
import { BAppError, bAppRequest } from '#lib/server/hono-client.ts';
import type { Brand, Category, Warehouse } from '#lib/types/master.ts';

function isUnknownArray(value: unknown): value is unknown[] {
	return Array.isArray(value);
}

function ensureArray<T>(data: unknown, label: string): T[] {
	const list = isUnknownArray(data) ? data : null;
	if (list === null) {
		throw new BAppError(502, `Invalid ${label} response format from server.`);
	}

	return list as T[];
}

export async function getMasterCategories(event: RequestEvent): Promise<Category[]> {
	const data = await bAppRequest<unknown>(event, '/api/v1/products/taxonomy/categories');
	return ensureArray<Category>(data, 'categories');
}

export async function getMasterWarehouses(event: RequestEvent): Promise<Warehouse[]> {
	const data = await bAppRequest<unknown>(event, '/api/v1/inventory/warehouses');
	return ensureArray<Warehouse>(data, 'warehouses');
}

export async function getMasterBrands(event: RequestEvent): Promise<Brand[]> {
	const data = await bAppRequest<unknown>(event, '/api/v1/products/taxonomy/brands');
	return ensureArray<Brand>(data, 'brands');
}

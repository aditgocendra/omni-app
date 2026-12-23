import type { RequestHandler } from './$types';
import { NO_ORIGIN_VALUE } from '#lib/contracts/inventory.ts';
import { BAppError } from '#lib/server/hono-client.ts';
import { searchTransferProducts } from '#lib/server/services/stock-transfer.service.ts';

const DEFAULT_LIMIT = 30;
const MIN_LIMIT = 1;
const MAX_LIMIT = 100;

function resolveLimit(raw: string | null): number {
	if (raw === null || raw.trim().length === 0) {
		return DEFAULT_LIMIT;
	}

	const parsed = Number(raw);
	if (!Number.isFinite(parsed)) {
		return DEFAULT_LIMIT;
	}

	const truncated = Math.trunc(parsed);
	return Math.min(MAX_LIMIT, Math.max(MIN_LIMIT, truncated));
}

export const GET: RequestHandler = async (event) => {
	const search = (event.url.searchParams.get('search') ?? '').trim();
	if (search.length === 0) {
		return Response.json(
			{ success: false, message: 'Search query is required' },
			{ status: 400 }
		);
	}

	const rawWarehouseId = (event.url.searchParams.get('warehouseId') ?? '').trim();
	const warehouseId =
		rawWarehouseId.length > 0 && rawWarehouseId !== NO_ORIGIN_VALUE ? rawWarehouseId : undefined;
	const limit = resolveLimit(event.url.searchParams.get('limit'));

	try {
		const query: { search: string; warehouseId?: string; limit: number } = {
			search,
			limit
		};
		if (warehouseId !== undefined) {
			query.warehouseId = warehouseId;
		}

		const products = await searchTransferProducts(event, query);

		return Response.json({ success: true, message: 'OK', data: { products } });
	} catch (err) {
		if (err instanceof BAppError) {
			return Response.json(
				{ success: false, message: err.message, errors: err.errors },
				{ status: err.status }
			);
		}

		throw err;
	}
};

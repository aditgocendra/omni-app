import type { RequestHandler } from './$types';
import { BAppError } from '#lib/server/hono-client.ts';
import { getPosTransactions } from '#lib/server/services/pos.service.ts';

const INTERNAL_ERROR_MESSAGE = 'Terjadi kesalahan pada server.';

function parsePositiveInteger(raw: string | null): number | undefined {
	if (raw === null) return undefined;
	const trimmed = raw.trim();
	if (!/^\d+$/.test(trimmed)) return undefined;
	const value = Number(trimmed);
	if (!Number.isFinite(value) || !Number.isInteger(value) || value <= 0) return undefined;
	return value;
}

function parseSortOrder(raw: string | null): 'asc' | 'desc' | undefined {
	const normalized = raw?.trim().toLowerCase();
	if (normalized === 'asc' || normalized === 'desc') return normalized;
	return undefined;
}

export const GET: RequestHandler = async (event) => {
	const searchParams = event.url.searchParams;
	const page = parsePositiveInteger(searchParams.get('page'));
	const limit = parsePositiveInteger(searchParams.get('limit'));
	const search = searchParams.get('search')?.trim() || undefined;
	const warehouseId = searchParams.get('warehouseId')?.trim() || undefined;
	const sortOrder = parseSortOrder(searchParams.get('sortOrder'));

	try {
		const data = await getPosTransactions(event, {
			page,
			limit,
			search,
			warehouseId,
			sortOrder
		});
		return Response.json({ success: true, message: 'OK', data });
	} catch (err) {
		if (err instanceof BAppError) {
			return Response.json(
				{ success: false, message: err.message, errors: err.errors },
				{ status: err.status }
			);
		}
		return Response.json(
			{ success: false, message: INTERNAL_ERROR_MESSAGE },
			{ status: 500 }
		);
	}
};

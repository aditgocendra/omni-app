import type { RequestHandler } from './$types';
import { BAppError } from '#lib/server/hono-client.ts';
import { getCashierCatalog } from '#lib/server/services/pos.service.ts';

const INTERNAL_ERROR_MESSAGE = 'Terjadi kesalahan pada server.';

export const GET: RequestHandler = async (event) => {
	const warehouseId = event.url.searchParams.get('warehouseId')?.trim() || undefined;
	const search = event.url.searchParams.get('search')?.trim() || undefined;
	const categoryId = event.url.searchParams.get('categoryId')?.trim() || undefined;

	try {
		const data = await getCashierCatalog(event, { warehouseId, search, categoryId });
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

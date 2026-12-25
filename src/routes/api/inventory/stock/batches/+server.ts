import type { RequestHandler } from './$types';
import { BAppError } from '#lib/server/hono-client.ts';
import { getVariantStockBatches } from '#lib/server/services/product.service.ts';

export const GET: RequestHandler = async (event) => {
	const warehouseId = (event.url.searchParams.get('warehouseId') ?? '').trim();
	const variantId = (event.url.searchParams.get('variantId') ?? '').trim();

	if (!warehouseId || !variantId) {
		return Response.json(
			{ success: false, message: 'warehouseId and variantId are required.' },
			{ status: 400 }
		);
	}

	try {
		const detail = await getVariantStockBatches(event, { warehouseId, variantId });
		return Response.json({ success: true, message: 'OK', data: detail });
	} catch (err: unknown) {
		if (err instanceof BAppError) {
			return Response.json(
				{ success: false, message: err.message, errors: err.errors },
				{ status: err.status }
			);
		}
		throw err;
	}
};

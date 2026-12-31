import type { RequestHandler } from './$types';
import { BAppError } from '#lib/server/hono-client.ts';
import { searchShopeeAttributeValues } from '#lib/server/services/product-copy.service.ts';
import { parseShopeeAttributeValuesQuery } from '#lib/server/validation/product-copy-form.ts';

const INTERNAL_ERROR_MESSAGE = 'Terjadi kesalahan pada server.';

function toErrorResponse(err: unknown): Response {
	if (err instanceof BAppError) {
		return Response.json(
			{ success: false, message: err.message, errors: err.errors },
			{ status: err.status }
		);
	}
	return Response.json({ success: false, message: INTERNAL_ERROR_MESSAGE }, { status: 500 });
}

export const GET: RequestHandler = async (event) => {
	const parsed = parseShopeeAttributeValuesQuery(event.url.searchParams);
	if (!parsed.ok) {
		return Response.json({ success: false, message: parsed.message }, { status: 400 });
	}

	try {
		const data = await searchShopeeAttributeValues(event, parsed.data);
		return Response.json({ success: true, message: 'OK', data });
	} catch (err) {
		return toErrorResponse(err);
	}
};

import type { RequestHandler } from './$types';
import { BAppError } from '#lib/server/hono-client.ts';
import { getSourceProductDetail } from '#lib/server/services/product-copy.service.ts';
import {
	parseCopySourceProductExternalId,
	parseGetSourceProductDetailQuery
} from '#lib/server/validation/product-copy-form.ts';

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
	const externalId = parseCopySourceProductExternalId(event.params.externalId);
	if (!externalId.ok) {
		return Response.json({ success: false, message: externalId.message }, { status: 400 });
	}

	const query = parseGetSourceProductDetailQuery(event.url.searchParams);
	if (!query.ok) {
		return Response.json({ success: false, message: query.message }, { status: 400 });
	}

	try {
		const data = await getSourceProductDetail(event, externalId.data, query.data);
		return Response.json({ success: true, message: 'OK', data });
	} catch (err) {
		return toErrorResponse(err);
	}
};

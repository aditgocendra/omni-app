import type { RequestHandler } from './$types';
import { BAppError } from '#lib/server/hono-client.ts';
import { getDraftById, updateDraft } from '#lib/server/services/product-copy.service.ts';
import { parseCopyDraftId, parseUpdateDraftBody } from '#lib/server/validation/product-copy-form.ts';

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
	const id = parseCopyDraftId(event.params.id);
	if (!id.ok) {
		return Response.json({ success: false, message: id.message }, { status: 400 });
	}

	try {
		const data = await getDraftById(event, id.data);
		return Response.json({ success: true, message: 'OK', data });
	} catch (err) {
		return toErrorResponse(err);
	}
};

export const PATCH: RequestHandler = async (event) => {
	const id = parseCopyDraftId(event.params.id);
	if (!id.ok) {
		return Response.json({ success: false, message: id.message }, { status: 400 });
	}

	try {
		const rawBody = await event.request.text();
		const parsed = parseUpdateDraftBody(rawBody);
		if (!parsed.ok) {
			return Response.json({ success: false, message: parsed.message }, { status: 400 });
		}

		const data = await updateDraft(event, id.data, parsed.data);
		return Response.json({ success: true, message: 'OK', data });
	} catch (err) {
		return toErrorResponse(err);
	}
};

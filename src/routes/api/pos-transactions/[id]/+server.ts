import type { RequestHandler } from './$types';
import { BAppError } from '#lib/server/hono-client.ts';
import { getPosTransactionById } from '#lib/server/services/pos.service.ts';

const INTERNAL_ERROR_MESSAGE = 'Terjadi kesalahan pada server.';

export const GET: RequestHandler = async (event) => {
	const id = event.params.id.trim();
	if (id.length === 0) {
		return Response.json(
			{ success: false, message: 'Transaction ID is required.' },
			{ status: 400 }
		);
	}

	try {
		const data = await getPosTransactionById(event, id);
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

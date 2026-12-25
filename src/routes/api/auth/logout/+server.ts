import type { RequestHandler } from './$types';
import { logoutAndClearCookies } from '#lib/server/services/auth.service.ts';

export const POST: RequestHandler = async (event) => {
	await logoutAndClearCookies(event);
	return Response.json({ success: true, message: 'OK', data: null });
};

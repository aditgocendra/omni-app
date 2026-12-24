import type { RequestHandler } from './$types';
import type { GetUsersParams } from '#lib/contracts/user.ts';
import { BAppError } from '#lib/server/hono-client.ts';
import { getUsers } from '#lib/server/services/user.service.ts';

function parsePositiveInt(value: string | null): number | undefined {
	if (value === null) {
		return undefined;
	}

	const trimmed = value.trim();
	if (trimmed.length === 0) {
		return undefined;
	}

	const parsed = Number(trimmed);
	if (!Number.isFinite(parsed) || !Number.isInteger(parsed) || parsed <= 0) {
		return undefined;
	}

	return parsed;
}

function parseSortBy(value: string | null): GetUsersParams['sortBy'] | undefined {
	const normalized = value?.trim();
	if (normalized === 'fullName' || normalized === 'createdAt') {
		return normalized;
	}

	return undefined;
}

function parseSortOrder(value: string | null): GetUsersParams['sortOrder'] | undefined {
	const normalized = value?.trim();
	if (normalized === 'asc' || normalized === 'desc') {
		return normalized;
	}

	return undefined;
}

export const GET: RequestHandler = async (event) => {
	const searchParams = event.url.searchParams;
	const params: GetUsersParams = {};

	const page = parsePositiveInt(searchParams.get('page'));
	if (page !== undefined) {
		params.page = page;
	}

	const limit = parsePositiveInt(searchParams.get('limit'));
	if (limit !== undefined) {
		params.limit = limit;
	}

	const search = searchParams.get('search')?.trim();
	if (search) {
		params.search = search;
	}

	const role = searchParams.get('role')?.trim();
	if (role && role !== 'all') {
		params.role = role;
	}

	const sortBy = parseSortBy(searchParams.get('sortBy'));
	if (sortBy !== undefined) {
		params.sortBy = sortBy;
	}

	const sortOrder = parseSortOrder(searchParams.get('sortOrder'));
	if (sortOrder !== undefined) {
		params.sortOrder = sortOrder;
	}

	try {
		const data = await getUsers(event, params);
		return Response.json({ success: true, message: 'OK', data });
	} catch (err) {
		if (err instanceof BAppError) {
			return Response.json(
				{ success: false, message: err.message, errors: err.errors },
				{ status: err.status }
			);
		}

		return Response.json(
			{ success: false, message: 'Terjadi kesalahan pada server.' },
			{ status: 500 }
		);
	}
};

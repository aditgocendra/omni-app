import type { RequestEvent } from '@sveltejs/kit';
import { BAppError, bAppRequest } from '#lib/server/hono-client.ts';
import type {
	AdminResetPasswordPayload,
	BulkDeleteUsersPayload,
	BulkDeleteUsersResult,
	CreateUserRequestPayload,
	GetUsersParams,
	UpdateUserRequestPayload,
	UpdateUserStatusPayload,
	UserListResponseData
} from '#lib/contracts/user.ts';

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function buildUsersQuery(params: GetUsersParams): string {
	const query = new URLSearchParams();
	const { page, limit, search, role, sortBy, sortOrder } = params;

	if (typeof page === 'number' && Number.isFinite(page) && Number.isInteger(page) && page > 0) {
		query.set('page', String(page));
	}

	if (typeof limit === 'number' && Number.isFinite(limit) && Number.isInteger(limit) && limit > 0) {
		query.set('limit', String(limit));
	}

	const normalizedSearch = search?.trim();
	if (normalizedSearch) {
		query.set('search', normalizedSearch);
	}

	const normalizedRole = role?.trim();
	if (normalizedRole && normalizedRole !== 'all') {
		query.set('role', normalizedRole);
	}

	if (sortBy === 'fullName' || sortBy === 'createdAt') {
		query.set('sortBy', sortBy);
	}

	if (sortOrder === 'asc' || sortOrder === 'desc') {
		query.set('sortOrder', sortOrder);
	}

	return query.toString();
}

export async function getUsers(
	event: RequestEvent,
	params: GetUsersParams = {}
): Promise<UserListResponseData> {
	const query = buildUsersQuery(params);
	const path = query ? `/api/v1/users?${query}` : '/api/v1/users';
	const data = await bAppRequest<UserListResponseData>(event, path);
	const record = isRecord(data) ? data : null;

	if (!record || !Array.isArray(record.items)) {
		throw new BAppError(502, 'Respons daftar pengguna tidak valid.');
	}

	return data;
}

export async function createUser(
	event: RequestEvent,
	payload: CreateUserRequestPayload
): Promise<void> {
	await bAppRequest<void>(event, '/api/v1/users', {
		method: 'POST',
		body: JSON.stringify(payload)
	});
}

export async function updateUser(
	event: RequestEvent,
	id: string,
	payload: UpdateUserRequestPayload
): Promise<void> {
	await bAppRequest<void>(event, `/api/v1/users/${encodeURIComponent(id)}`, {
		method: 'PUT',
		body: JSON.stringify(payload)
	});
}

export async function updateUserStatus(
	event: RequestEvent,
	id: string,
	payload: UpdateUserStatusPayload
): Promise<void> {
	await bAppRequest<void>(event, `/api/v1/users/${encodeURIComponent(id)}/status`, {
		method: 'PATCH',
		body: JSON.stringify(payload)
	});
}

export async function resetUserPassword(
	event: RequestEvent,
	id: string,
	payload: AdminResetPasswordPayload
): Promise<void> {
	await bAppRequest<void>(event, `/api/v1/users/${encodeURIComponent(id)}/reset-password`, {
		method: 'POST',
		body: JSON.stringify(payload)
	});
}

export async function deleteUser(event: RequestEvent, id: string): Promise<void> {
	await bAppRequest<void>(event, `/api/v1/users/${encodeURIComponent(id)}`, {
		method: 'DELETE'
	});
}

export async function bulkDeleteUsers(
	event: RequestEvent,
	payload: BulkDeleteUsersPayload
): Promise<BulkDeleteUsersResult> {
	const data = await bAppRequest<unknown>(event, '/api/v1/users/bulk-delete', {
		method: 'POST',
		body: JSON.stringify(payload)
	});
	const record = isRecord(data) ? data : null;

	if (record && typeof record.deletedCount === 'number') {
		return { deletedCount: record.deletedCount };
	}

	return { deletedCount: payload.ids.length };
}

import type { RequestEvent } from '@sveltejs/kit';
import { BAppError, bAppRequest } from '#lib/server/hono-client.ts';
import type {
	AccessMatrixData,
	CreateRolePayload,
	RoleAccessDetailData,
	RoleDetailData,
	UpdateRolePermissionsPayload,
	UpdateRoleStatusPayload
} from '#lib/contracts/rbac.ts';

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export async function getRoles(event: RequestEvent): Promise<RoleDetailData[]> {
	const data = await bAppRequest<RoleDetailData[]>(event, '/api/v1/roles');
	const roles = Array.isArray(data) ? data : null;

	if (!roles) {
		throw new BAppError(502, 'Respons daftar role tidak valid.');
	}

	return roles;
}

export async function createRole(
	event: RequestEvent,
	payload: CreateRolePayload
): Promise<RoleDetailData | null> {
	const data = await bAppRequest<RoleDetailData | null>(event, '/api/v1/roles', {
		method: 'POST',
		body: JSON.stringify(payload)
	});

	return data ?? null;
}

export async function updateRoleStatus(
	event: RequestEvent,
	id: string,
	payload: UpdateRoleStatusPayload
): Promise<RoleDetailData | null> {
	const data = await bAppRequest<RoleDetailData | null>(
		event,
		`/api/v1/roles/${encodeURIComponent(id)}`,
		{
			method: 'PUT',
			body: JSON.stringify(payload)
		}
	);

	return data ?? null;
}

export async function deleteRole(event: RequestEvent, id: string): Promise<void> {
	await bAppRequest<void>(event, `/api/v1/roles/${encodeURIComponent(id)}`, {
		method: 'DELETE'
	});
}

export async function getAccessMatrix(event: RequestEvent): Promise<AccessMatrixData> {
	const data = await bAppRequest<AccessMatrixData>(event, '/api/v1/access/matrix');
	const record = isRecord(data) ? data : null;

	if (!record) {
		throw new BAppError(502, 'Respons matrix akses tidak valid.');
	}

	return data;
}

export async function resetRolePermissions(
	event: RequestEvent,
	roleId: string
): Promise<RoleAccessDetailData> {
	const data = await bAppRequest<RoleAccessDetailData>(
		event,
		`/api/v1/access/roles/${encodeURIComponent(roleId)}/reset`,
		{
			method: 'POST'
		}
	);
	const record = isRecord(data) ? data : null;

	if (!record || !Array.isArray(record.permissionCodes)) {
		throw new BAppError(502, 'Respons reset akses tidak valid.');
	}

	return data;
}

export async function updateRolePermissions(
	event: RequestEvent,
	roleId: string,
	payload: UpdateRolePermissionsPayload
): Promise<RoleAccessDetailData> {
	const data = await bAppRequest<RoleAccessDetailData>(
		event,
		`/api/v1/access/roles/${encodeURIComponent(roleId)}/permissions`,
		{
			method: 'PUT',
			body: JSON.stringify(payload)
		}
	);
	const record = isRecord(data) ? data : null;

	if (!record || !Array.isArray(record.permissionCodes)) {
		throw new BAppError(502, 'Respons update akses tidak valid.');
	}

	return data;
}

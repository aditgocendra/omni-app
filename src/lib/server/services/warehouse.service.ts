import type { RequestEvent } from '@sveltejs/kit';
import type {
	BulkDeleteWarehouseResult,
	WarehouseAdminOption,
	WarehouseWritePayload
} from '#lib/contracts/inventory.ts';
import { BAppError, bAppRequest } from '#lib/server/hono-client.ts';

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isUnknownArray(value: unknown): value is unknown[] {
	return Array.isArray(value);
}

function normalizeWarehouseAdmin(value: unknown): WarehouseAdminOption | null {
	const record = isRecord(value) ? value : null;
	if (!record) {
		return null;
	}

	const id = record.id;
	const username = record.username;
	const email = record.email;
	if (typeof id !== 'string' || typeof username !== 'string' || typeof email !== 'string') {
		return null;
	}

	const fullNameValue = record.fullName;
	const fullName = typeof fullNameValue === 'string' ? fullNameValue : null;

	const roleValue = record.role;
	const roleRecord = isRecord(roleValue) ? roleValue : null;
	const roleId = roleRecord?.id;
	const roleKey = roleRecord?.key;
	const roleName = roleRecord?.name;
	const role =
		typeof roleId === 'string' && typeof roleKey === 'string' && typeof roleName === 'string'
			? { id: roleId, key: roleKey, name: roleName }
			: undefined;

	return role
		? { id, username, fullName, email, role }
		: { id, username, fullName, email };
}

function toErrorMessage(reason: unknown): string {
	if (reason instanceof BAppError || reason instanceof Error) {
		return reason.message;
	}
	return typeof reason === 'string' ? reason : 'Unknown error';
}

export async function listWarehouseAdmins(
	event: RequestEvent,
	limit = 100
): Promise<WarehouseAdminOption[]> {
	const payload = await bAppRequest<unknown>(
		event,
		`/api/v1/users?role=warehouse_admin&limit=${limit}`
	);
	const record = isRecord(payload) ? payload : null;
	const itemsField = record?.items;
	const usersField = record?.users;

	const rawAdmins: unknown = isUnknownArray(payload)
		? payload
		: isUnknownArray(itemsField)
			? itemsField
			: isUnknownArray(usersField)
				? usersField
				: [];

	if (!isUnknownArray(rawAdmins)) {
		return [];
	}

	const admins: WarehouseAdminOption[] = [];
	for (const item of rawAdmins) {
		const admin = normalizeWarehouseAdmin(item);
		if (admin) {
			admins.push(admin);
		}
	}
	return admins;
}

export async function createWarehouse(
	event: RequestEvent,
	payload: WarehouseWritePayload
): Promise<void> {
	await bAppRequest<unknown>(event, '/api/v1/inventory/warehouses', {
		method: 'POST',
		body: JSON.stringify(payload)
	});
}

export async function updateWarehouse(
	event: RequestEvent,
	id: string,
	payload: WarehouseWritePayload
): Promise<void> {
	await bAppRequest<unknown>(event, `/api/v1/inventory/warehouses/${encodeURIComponent(id)}`, {
		method: 'PUT',
		body: JSON.stringify(payload)
	});
}

export async function deleteWarehouse(event: RequestEvent, id: string): Promise<void> {
	await bAppRequest<unknown>(event, `/api/v1/inventory/warehouses/${encodeURIComponent(id)}`, {
		method: 'DELETE'
	});
}

export async function deleteWarehouses(
	event: RequestEvent,
	ids: string[]
): Promise<BulkDeleteWarehouseResult> {
	const results = await Promise.allSettled(ids.map((id) => deleteWarehouse(event, id)));

	let deletedCount = 0;
	let firstError: string | null = null;

	for (const result of results) {
		if (result.status === 'fulfilled') {
			deletedCount += 1;
			continue;
		}
		if (firstError === null) {
			firstError = toErrorMessage(result.reason);
		}
	}

	return { deletedCount, firstError };
}
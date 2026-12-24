import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import type {
	BackendRoleStatus,
	CreateRolePayload,
	RoleDetailData,
	UpdateRoleStatusPayload
} from '#lib/contracts/rbac.ts';
import { BAppError } from '#lib/server/hono-client.ts';
import {
	createRole,
	deleteRole,
	getRoles,
	updateRoleStatus
} from '#lib/server/services/rbac.service.ts';

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseActionPayload(formData: FormData): Record<string, unknown> | null {
	const raw = formData.get('payload');

	if (typeof raw !== 'string') {
		return null;
	}

	try {
		const parsed: unknown = JSON.parse(raw);
		return isRecord(parsed) ? parsed : null;
	} catch {
		return null;
	}
}

function parseBackendRoleStatus(value: unknown): BackendRoleStatus | null {
	return value === 'ACTIVE' || value === 'INACTIVE' ? value : null;
}

export const load: PageServerLoad = async (event) => {
	try {
		const roles = await getRoles(event);
		return { roles, loadError: null };
	} catch (err: unknown) {
		if (err instanceof BAppError) {
			return { roles: [] as RoleDetailData[], loadError: err.message };
		}

		throw err;
	}
};

export const actions: Actions = {
	create: async (event) => {
		const parsed = parseActionPayload(await event.request.formData());

		if (!parsed) {
			return fail(400, {
				action: 'create' as const,
				message: 'Payload role tidak valid.'
			});
		}

		const rawName: unknown = parsed.name;
		const rawKey: unknown = parsed.key;
		const rawDescription: unknown = parsed.description;
		const name = typeof rawName === 'string' ? rawName.trim() : '';
		const key = typeof rawKey === 'string' ? rawKey.trim() : '';

		if (!name || !key) {
			return fail(400, {
				action: 'create' as const,
				message: 'Nama dan kode role wajib diisi.'
			});
		}

		if (typeof rawDescription !== 'string') {
			return fail(400, {
				action: 'create' as const,
				message: 'Deskripsi role tidak valid.'
			});
		}

		const status = parseBackendRoleStatus(parsed.status);

		if (!status) {
			return fail(400, {
				action: 'create' as const,
				message: 'Status role tidak valid.'
			});
		}

		const payload: CreateRolePayload = {
			name,
			key,
			description: rawDescription.trim(),
			status
		};

		try {
			await createRole(event, payload);
			return { action: 'create' as const };
		} catch (err: unknown) {
			if (err instanceof BAppError) {
				return fail(err.status, {
					action: 'create' as const,
					message: err.message
				});
			}

			throw err;
		}
	},

	updateStatus: async (event) => {
		const parsed = parseActionPayload(await event.request.formData());

		if (!parsed) {
			return fail(400, {
				action: 'updateStatus' as const,
				message: 'Payload status role tidak valid.'
			});
		}

		const rawId: unknown = parsed.id;
		const id = typeof rawId === 'string' ? rawId.trim() : '';

		if (!id) {
			return fail(400, {
				action: 'updateStatus' as const,
				message: 'ID role wajib diisi.'
			});
		}

		const status = parseBackendRoleStatus(parsed.status);

		if (!status) {
			return fail(400, {
				action: 'updateStatus' as const,
				message: 'Status role tidak valid.'
			});
		}

		const payload: UpdateRoleStatusPayload = { status };

		try {
			await updateRoleStatus(event, id, payload);
			return { action: 'updateStatus' as const, id, status };
		} catch (err: unknown) {
			if (err instanceof BAppError) {
				return fail(err.status, {
					action: 'updateStatus' as const,
					message: err.message
				});
			}

			throw err;
		}
	},

	delete: async (event) => {
		const parsed = parseActionPayload(await event.request.formData());

		if (!parsed) {
			return fail(400, {
				action: 'delete' as const,
				message: 'Payload hapus role tidak valid.'
			});
		}

		const rawId: unknown = parsed.id;
		const id = typeof rawId === 'string' ? rawId.trim() : '';

		if (!id) {
			return fail(400, {
				action: 'delete' as const,
				message: 'ID role wajib diisi.'
			});
		}

		try {
			await deleteRole(event, id);
			return { action: 'delete' as const, id };
		} catch (err: unknown) {
			if (err instanceof BAppError) {
				return fail(err.status, {
					action: 'delete' as const,
					message: err.message
				});
			}

			throw err;
		}
	}
};

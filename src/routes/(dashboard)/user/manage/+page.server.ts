import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import type { RoleOption } from '#lib/contracts/rbac.ts';
import type { CreateUserRequestPayload, UpdateUserRequestPayload } from '#lib/contracts/user.ts';
import { BAppError } from '#lib/server/hono-client.ts';
import { getRoles } from '#lib/server/services/rbac.service.ts';
import {
	bulkDeleteUsers,
	createUser,
	deleteUser,
	resetUserPassword,
	updateUser,
	updateUserStatus
} from '#lib/server/services/user.service.ts';

type AllowedUserStatus = 'ACTIVE' | 'INACTIVE';

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseJson(value: unknown): unknown {
	if (typeof value !== 'string') {
		return null;
	}

	const trimmed = value.trim();
	if (trimmed.length === 0) {
		return null;
	}

	try {
		return JSON.parse(trimmed) as unknown;
	} catch {
		return null;
	}
}

function toTrimmedString(value: unknown): string {
	return typeof value === 'string' ? value.trim() : '';
}

function parseUserStatus(value: unknown): AllowedUserStatus | null {
	const normalized = toTrimmedString(value).toUpperCase();
	if (normalized === 'ACTIVE' || normalized === 'INACTIVE') {
		return normalized;
	}

	return null;
}

function parseIdList(value: unknown): string[] {
	if (!Array.isArray(value)) {
		return [];
	}

	const ids = new Set<string>();
	const items: unknown[] = value;
	for (const item of items) {
		const id = toTrimmedString(item);
		if (id.length > 0) {
			ids.add(id);
		}
	}

	return [...ids];
}

export const load: PageServerLoad = async (event) => {
	try {
		const roles = await getRoles(event);
		const roleOptions: RoleOption[] = roles.map((role) => ({
			id: role.id,
			name: role.name,
			key: role.key
		}));

		return { roles: roleOptions, rolesLoadError: null };
	} catch (err) {
		if (err instanceof BAppError) {
			return { roles: [] as RoleOption[], rolesLoadError: err.message };
		}

		throw err;
	}
};

export const actions: Actions = {
	create: async (event) => {
		const formData = await event.request.formData();
		const parsed = parseJson(formData.get('payload'));
		const record = isRecord(parsed) ? parsed : null;

		if (!record) {
			return fail(400, { action: 'create' as const, message: 'Data pengguna tidak valid.' });
		}

		const fullName = toTrimmedString(record.fullName);
		const email = toTrimmedString(record.email).toLowerCase();
		const role = toTrimmedString(record.role);
		const status = parseUserStatus(record.status);
		const phoneNumber = toTrimmedString(record.phoneNumber);
		const password = typeof record.password === 'string' ? record.password : '';

		if (!fullName) {
			return fail(400, { action: 'create' as const, message: 'Nama lengkap wajib diisi.' });
		}
		if (!email) {
			return fail(400, { action: 'create' as const, message: 'Email wajib diisi.' });
		}
		if (!role) {
			return fail(400, { action: 'create' as const, message: 'Role wajib dipilih.' });
		}
		if (!status) {
			return fail(400, { action: 'create' as const, message: 'Status pengguna tidak valid.' });
		}
		if (password.length === 0) {
			return fail(400, { action: 'create' as const, message: 'Password wajib diisi.' });
		}

		const payload: CreateUserRequestPayload = {
			fullName,
			email,
			role,
			status,
			password
		};
		if (phoneNumber) {
			payload.phoneNumber = phoneNumber;
		}

		try {
			await createUser(event, payload);
			return { action: 'create' as const };
		} catch (err) {
			if (err instanceof BAppError) {
				return fail(err.status, { action: 'create' as const, message: err.message });
			}

			throw err;
		}
	},

	update: async (event) => {
		const formData = await event.request.formData();
		const parsed = parseJson(formData.get('payload'));
		const record = isRecord(parsed) ? parsed : null;

		if (!record) {
			return fail(400, { action: 'update' as const, message: 'Data pengguna tidak valid.' });
		}

		const id = toTrimmedString(record.id) || toTrimmedString(formData.get('id'));
		const fullName = toTrimmedString(record.fullName);
		const email = toTrimmedString(record.email).toLowerCase();
		const role = toTrimmedString(record.role);
		const status = parseUserStatus(record.status);
		const phoneNumber = toTrimmedString(record.phoneNumber);

		if (!id) {
			return fail(400, { action: 'update' as const, message: 'ID pengguna wajib diisi.' });
		}
		if (!fullName) {
			return fail(400, { action: 'update' as const, message: 'Nama lengkap wajib diisi.' });
		}
		if (!email) {
			return fail(400, { action: 'update' as const, message: 'Email wajib diisi.' });
		}
		if (!role) {
			return fail(400, { action: 'update' as const, message: 'Role wajib dipilih.' });
		}
		if (!status) {
			return fail(400, { action: 'update' as const, message: 'Status pengguna tidak valid.' });
		}

		const payload: UpdateUserRequestPayload = {
			fullName,
			email,
			role,
			status
		};
		if (phoneNumber) {
			payload.phoneNumber = phoneNumber;
		}

		try {
			await updateUser(event, id, payload);
			return { action: 'update' as const, id };
		} catch (err) {
			if (err instanceof BAppError) {
				return fail(err.status, { action: 'update' as const, message: err.message });
			}

			throw err;
		}
	},

	updateStatus: async (event) => {
		const formData = await event.request.formData();
		const parsed = parseJson(formData.get('payload'));
		const record = isRecord(parsed) ? parsed : null;
		const id = toTrimmedString(record?.id) || toTrimmedString(formData.get('id'));
		const status = parseUserStatus(record?.status) ?? parseUserStatus(formData.get('status'));

		if (!id) {
			return fail(400, {
				action: 'updateStatus' as const,
				message: 'ID pengguna wajib diisi.'
			});
		}
		if (!status) {
			return fail(400, {
				action: 'updateStatus' as const,
				message: 'Status pengguna tidak valid.'
			});
		}

		try {
			await updateUserStatus(event, id, { status });
			return { action: 'updateStatus' as const, id, status };
		} catch (err) {
			if (err instanceof BAppError) {
				return fail(err.status, { action: 'updateStatus' as const, message: err.message });
			}

			throw err;
		}
	},

	resetPassword: async (event) => {
		const formData = await event.request.formData();
		const parsed = parseJson(formData.get('payload'));
		const record = isRecord(parsed) ? parsed : null;
		const id = toTrimmedString(record?.id) || toTrimmedString(formData.get('id'));
		const payloadPassword = record?.password;
		const formPassword = formData.get('password');
		let password = '';

		if (typeof payloadPassword === 'string' && payloadPassword.length > 0) {
			password = payloadPassword;
		} else if (typeof formPassword === 'string') {
			password = formPassword;
		}

		if (!id) {
			return fail(400, {
				action: 'resetPassword' as const,
				message: 'ID pengguna wajib diisi.'
			});
		}
		if (password.length < 6) {
			return fail(400, {
				action: 'resetPassword' as const,
				message: 'Password minimal 6 karakter.'
			});
		}

		try {
			await resetUserPassword(event, id, { password });
			return { action: 'resetPassword' as const, id };
		} catch (err) {
			if (err instanceof BAppError) {
				return fail(err.status, { action: 'resetPassword' as const, message: err.message });
			}

			throw err;
		}
	},

	delete: async (event) => {
		const formData = await event.request.formData();
		const parsed = parseJson(formData.get('payload'));
		const record = isRecord(parsed) ? parsed : null;
		const id = toTrimmedString(record?.id) || toTrimmedString(formData.get('id'));

		if (!id) {
			return fail(400, { action: 'delete' as const, message: 'ID pengguna wajib diisi.' });
		}

		try {
			await deleteUser(event, id);
			return { action: 'delete' as const, id };
		} catch (err) {
			if (err instanceof BAppError) {
				return fail(err.status, { action: 'delete' as const, message: err.message });
			}

			throw err;
		}
	},

	bulkDelete: async (event) => {
		const formData = await event.request.formData();
		const parsed = parseJson(formData.get('payload'));
		const collected = new Set<string>();

		if (Array.isArray(parsed)) {
			for (const id of parseIdList(parsed)) {
				collected.add(id);
			}
		} else if (isRecord(parsed)) {
			for (const id of parseIdList(parsed.ids)) {
				collected.add(id);
			}
		}

		for (const entry of formData.getAll('ids')) {
			const trimmed = toTrimmedString(entry);
			if (!trimmed) {
				continue;
			}

			const parsedEntry = parseJson(trimmed);
			const entryIds = Array.isArray(parsedEntry)
				? parseIdList(parsedEntry)
				: parseIdList([trimmed]);

			for (const id of entryIds) {
				collected.add(id);
			}
		}

		if (collected.size === 0) {
			return fail(400, {
				action: 'bulkDelete' as const,
				message: 'Tidak ada pengguna yang dipilih.'
			});
		}

		const ids = [...collected];

		try {
			const result = await bulkDeleteUsers(event, { ids });
			return { action: 'bulkDelete' as const, deletedCount: result.deletedCount };
		} catch (err) {
			if (err instanceof BAppError) {
				return fail(err.status, { action: 'bulkDelete' as const, message: err.message });
			}

			throw err;
		}
	}
};

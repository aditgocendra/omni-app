import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import type { RoleOption } from '#lib/contracts/rbac.ts';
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
import {
	parseBulkDeleteUserIds,
	parseCreateUserPayload,
	parseDeleteUserPayload,
	parseResetUserPasswordPayload,
	parseUpdateUserPayload,
	parseUpdateUserStatusPayload
} from '#lib/server/validation/user-manage-form.ts';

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
		const result = parseCreateUserPayload(formData);

		if (!result.ok) {
			return fail(400, { action: 'create' as const, message: result.message });
		}

		try {
			await createUser(event, result.value);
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
		const result = parseUpdateUserPayload(formData);

		if (!result.ok) {
			return fail(400, { action: 'update' as const, message: result.message });
		}

		try {
			await updateUser(event, result.value.id, result.value.payload);
			return { action: 'update' as const, id: result.value.id };
		} catch (err) {
			if (err instanceof BAppError) {
				return fail(err.status, { action: 'update' as const, message: err.message });
			}

			throw err;
		}
	},

	updateStatus: async (event) => {
		const formData = await event.request.formData();
		const result = parseUpdateUserStatusPayload(formData);

		if (!result.ok) {
			return fail(400, {
				action: 'updateStatus' as const,
				message: result.message
			});
		}

		try {
			await updateUserStatus(event, result.value.id, { status: result.value.status });
			return {
				action: 'updateStatus' as const,
				id: result.value.id,
				status: result.value.status
			};
		} catch (err) {
			if (err instanceof BAppError) {
				return fail(err.status, { action: 'updateStatus' as const, message: err.message });
			}

			throw err;
		}
	},

	resetPassword: async (event) => {
		const formData = await event.request.formData();
		const result = parseResetUserPasswordPayload(formData);

		if (!result.ok) {
			return fail(400, {
				action: 'resetPassword' as const,
				message: result.message
			});
		}

		try {
			await resetUserPassword(event, result.value.id, { password: result.value.password });
			return { action: 'resetPassword' as const, id: result.value.id };
		} catch (err) {
			if (err instanceof BAppError) {
				return fail(err.status, { action: 'resetPassword' as const, message: err.message });
			}

			throw err;
		}
	},

	delete: async (event) => {
		const formData = await event.request.formData();
		const result = parseDeleteUserPayload(formData);

		if (!result.ok) {
			return fail(400, { action: 'delete' as const, message: result.message });
		}

		try {
			await deleteUser(event, result.value);
			return { action: 'delete' as const, id: result.value };
		} catch (err) {
			if (err instanceof BAppError) {
				return fail(err.status, { action: 'delete' as const, message: err.message });
			}

			throw err;
		}
	},

	bulkDelete: async (event) => {
		const formData = await event.request.formData();
		const ids = parseBulkDeleteUserIds(formData);

		if (ids.length === 0) {
			return fail(400, {
				action: 'bulkDelete' as const,
				message: 'Tidak ada pengguna yang dipilih.'
			});
		}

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

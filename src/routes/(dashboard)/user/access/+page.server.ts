import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { BAppError } from '#lib/server/hono-client.ts';
import {
	getAccessMatrix,
	resetRolePermissions,
	updateRolePermissions
} from '#lib/server/services/rbac.service.ts';
import { parsePermissionCodes, parseRoleId } from '#lib/server/validation/user-access-form.ts';

export const load: PageServerLoad = async (event) => {
	try {
		const matrix = await getAccessMatrix(event);
		return { matrix, loadError: null };
	} catch (err: unknown) {
		if (err instanceof BAppError) {
			return { matrix: null, loadError: err.message };
		}

		throw err;
	}
};

export const actions: Actions = {
	resetPermissions: async (event) => {
		const formData = await event.request.formData();
		const roleId = parseRoleId(formData);

		if (!roleId) {
			return fail(400, {
				action: 'resetPermissions' as const,
				message: 'Role ID wajib diisi.'
			});
		}

		try {
			const detail = await resetRolePermissions(event, roleId);
			return { action: 'resetPermissions' as const, detail };
		} catch (err: unknown) {
			if (err instanceof BAppError) {
				return fail(err.status, {
					action: 'resetPermissions' as const,
					message: err.message
				});
			}

			throw err;
		}
	},

	savePermissions: async (event) => {
		const formData = await event.request.formData();
		const roleId = parseRoleId(formData);

		if (!roleId) {
			return fail(400, {
				action: 'savePermissions' as const,
				message: 'Role ID wajib diisi.'
			});
		}

		const permissions = parsePermissionCodes(formData);

		if (!permissions.ok) {
			return fail(400, {
				action: 'savePermissions' as const,
				message: permissions.message
			});
		}

		try {
			const detail = await updateRolePermissions(event, roleId, {
				permissionCodes: permissions.value
			});
			return { action: 'savePermissions' as const, detail };
		} catch (err: unknown) {
			if (err instanceof BAppError) {
				return fail(err.status, {
					action: 'savePermissions' as const,
					message: err.message
				});
			}

			throw err;
		}
	}
};

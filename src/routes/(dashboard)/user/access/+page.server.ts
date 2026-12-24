import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { BAppError } from '#lib/server/hono-client.ts';
import {
	getAccessMatrix,
	resetRolePermissions,
	updateRolePermissions
} from '#lib/server/services/rbac.service.ts';

function isStringArray(value: unknown): value is string[] {
	return (
		Array.isArray(value) &&
		value.every((item) => typeof item === 'string')
	);
}

function readNonEmptyString(formData: FormData, key: string): string | null {
	const value = formData.get(key);
	if (typeof value !== 'string') {
		return null;
	}

	const trimmed = value.trim();
	return trimmed.length > 0 ? trimmed : null;
}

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
		const roleId = readNonEmptyString(formData, 'roleId');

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
		const roleId = readNonEmptyString(formData, 'roleId');

		if (!roleId) {
			return fail(400, {
				action: 'savePermissions' as const,
				message: 'Role ID wajib diisi.'
			});
		}

		const rawPermissionCodes = formData.get('permissionCodes');
		if (typeof rawPermissionCodes !== 'string') {
			return fail(400, {
				action: 'savePermissions' as const,
				message: 'Daftar permission tidak valid.'
			});
		}

		let parsed: unknown = null;
		try {
			parsed = JSON.parse(rawPermissionCodes);
		} catch {
			parsed = null;
		}

		const permissionCodes = isStringArray(parsed) ? parsed : null;
		if (!permissionCodes) {
			return fail(400, {
				action: 'savePermissions' as const,
				message: 'Daftar permission tidak valid.'
			});
		}

		try {
			const detail = await updateRolePermissions(event, roleId, {
				permissionCodes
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

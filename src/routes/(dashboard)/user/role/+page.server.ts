import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import type { RoleDetailData } from '#lib/contracts/rbac.ts';
import { BAppError } from '#lib/server/hono-client.ts';
import {
	createRole,
	deleteRole,
	getRoles,
	updateRoleStatus
} from '#lib/server/services/rbac.service.ts';
import {
	parseCreateRolePayload,
	parseDeleteRolePayload,
	parseUpdateRoleStatusPayload
} from '#lib/server/validation/user-role-form.ts';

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
		const result = parseCreateRolePayload(await event.request.formData());

		if (!result.ok) {
			return fail(400, {
				action: 'create' as const,
				message: result.message
			});
		}

		try {
			await createRole(event, result.value);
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
		const result = parseUpdateRoleStatusPayload(await event.request.formData());

		if (!result.ok) {
			return fail(400, {
				action: 'updateStatus' as const,
				message: result.message
			});
		}

		try {
			await updateRoleStatus(event, result.value.id, result.value.payload);
			return {
				action: 'updateStatus' as const,
				id: result.value.id,
				status: result.value.payload.status
			};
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
		const result = parseDeleteRolePayload(await event.request.formData());

		if (!result.ok) {
			return fail(400, {
				action: 'delete' as const,
				message: result.message
			});
		}

		try {
			await deleteRole(event, result.value);
			return { action: 'delete' as const, id: result.value };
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

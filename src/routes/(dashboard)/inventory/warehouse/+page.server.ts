import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import {
	createWarehouse,
	deleteWarehouse,
	deleteWarehouses,
	listWarehouseAdmins,
	updateWarehouse
} from '#lib/server/services/warehouse.service.ts';
import { BAppError } from '#lib/server/hono-client.ts';
import {
	parseWarehouseId,
	parseWarehouseIds,
	parseWarehousePayload
} from '#lib/server/validation/warehouse-form.ts';

export const load: PageServerLoad = async (event) => {
	try {
		const admins = await listWarehouseAdmins(event, 100);
		return { admins, adminsLoadError: null };
	} catch (err: unknown) {
		if (err instanceof BAppError) {
			return { admins: [], adminsLoadError: err.message };
		}
		throw err;
	}
};

export const actions: Actions = {
	create: async (event) => {
		const formData = await event.request.formData();
		const payload = parseWarehousePayload(formData.get('payload'));
		if (!payload) {
			return fail(400, {
				action: 'create' as const,
				message: 'Invalid warehouse payload'
			});
		}

		try {
			await createWarehouse(event, payload);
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

	update: async (event) => {
		const formData = await event.request.formData();
		const id = parseWarehouseId(formData.get('id'));
		if (!id) {
			return fail(400, {
				action: 'update' as const,
				message: 'Warehouse id is required'
			});
		}

		const payload = parseWarehousePayload(formData.get('payload'));
		if (!payload) {
			return fail(400, {
				action: 'update' as const,
				message: 'Invalid warehouse payload'
			});
		}

		try {
			await updateWarehouse(event, id, payload);
			return { action: 'update' as const, id };
		} catch (err: unknown) {
			if (err instanceof BAppError) {
				return fail(err.status, {
					action: 'update' as const,
					message: err.message
				});
			}
			throw err;
		}
	},

	delete: async (event) => {
		const formData = await event.request.formData();
		const id = parseWarehouseId(formData.get('id'));
		if (!id) {
			return fail(400, {
				action: 'delete' as const,
				message: 'Warehouse id is required'
			});
		}

		try {
			await deleteWarehouse(event, id);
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
	},

	deleteMany: async (event) => {
		const formData = await event.request.formData();
		const ids = parseWarehouseIds(formData.getAll('ids'));
		if (!ids) {
			return fail(400, {
				action: 'deleteMany' as const,
				message: 'Warehouse ids are required'
			});
		}

		const result = await deleteWarehouses(event, ids);
		const firstError = result.firstError;
		if (result.deletedCount === 0 && firstError) {
			return fail(400, {
				action: 'deleteMany' as const,
				deletedCount: 0,
				firstError
			});
		}

		return { action: 'deleteMany' as const, ...result };
	}
};

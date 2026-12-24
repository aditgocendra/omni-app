import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import type { WarehouseWritePayload } from '#lib/contracts/inventory.ts';
import {
	createWarehouse,
	deleteWarehouse,
	deleteWarehouses,
	listWarehouseAdmins,
	updateWarehouse
} from '#lib/server/services/warehouse.service.ts';
import { BAppError } from '#lib/server/hono-client.ts';

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isUnknownArray(value: unknown): value is unknown[] {
	return Array.isArray(value);
}

function parseWarehousePayload(raw: FormDataEntryValue | null): WarehouseWritePayload | null {
	if (typeof raw !== 'string') {
		return null;
	}

	let parsed: unknown;
	try {
		parsed = JSON.parse(raw);
	} catch {
		return null;
	}

	const record = isRecord(parsed) ? parsed : null;
	if (!record) {
		return null;
	}

	const nameValue = record.name;
	if (typeof nameValue !== 'string') {
		return null;
	}
	const name = nameValue.trim();
	if (name.length === 0) {
		return null;
	}

	const userIdValue = record.userId;
	let userId: string | null;
	if (userIdValue === null) {
		userId = null;
	} else if (typeof userIdValue === 'string') {
		const trimmedUserId = userIdValue.trim();
		userId = trimmedUserId.length > 0 ? trimmedUserId : null;
	} else {
		return null;
	}

	const addressValue = record.address;
	let address: string | null;
	if (addressValue === null) {
		address = null;
	} else if (typeof addressValue === 'string') {
		const trimmedAddress = addressValue.trim();
		address = trimmedAddress.length > 0 ? trimmedAddress : null;
	} else {
		return null;
	}

	const isActiveValue = record.isActive;
	if (typeof isActiveValue !== 'boolean') {
		return null;
	}

	const codeValue = record.code;
	let code: string | undefined;
	if (codeValue !== undefined) {
		if (typeof codeValue !== 'string') {
			return null;
		}
		const trimmedCode = codeValue.trim();
		if (trimmedCode.length === 0) {
			return null;
		}
		code = trimmedCode;
	}

	return code !== undefined
		? { code, name, userId, address, isActive: isActiveValue }
		: { name, userId, address, isActive: isActiveValue };
}

function parseWarehouseId(raw: FormDataEntryValue | null): string | null {
	if (typeof raw !== 'string') {
		return null;
	}
	const id = raw.trim();
	return id.length > 0 ? id : null;
}

function parseWarehouseIds(entries: FormDataEntryValue[]): string[] | null {
	const ids = new Set<string>();

	for (const entry of entries) {
		if (typeof entry !== 'string') {
			return null;
		}
		const trimmedEntry = entry.trim();
		if (trimmedEntry.length === 0) {
			continue;
		}
		if (trimmedEntry.startsWith('[')) {
			let parsed: unknown;
			try {
				parsed = JSON.parse(trimmedEntry);
			} catch {
				return null;
			}
			const parsedItems = isUnknownArray(parsed) ? parsed : null;
			if (!parsedItems) {
				return null;
			}
			for (const item of parsedItems) {
				if (typeof item !== 'string') {
					return null;
				}
				const id = item.trim();
				if (id.length > 0) {
					ids.add(id);
				}
			}
		} else {
			ids.add(trimmedEntry);
		}
	}

	return ids.size > 0 ? Array.from(ids) : null;
}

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

import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import type { RawTransferRecord } from '#lib/contracts/inventory.ts';
import { BAppError } from '#lib/server/hono-client.ts';
import { toTrimmedString } from '#lib/server/validation/helpers.ts';
import {
	extractTransferIds,
	parseWritePayload
} from '#lib/server/validation/stock-transfer-form.ts';
import {
	approveTransfer,
	createTransfer,
	deleteTransfer,
	deleteTransfers,
	listTransfers,
	receiveTransfer,
	rejectTransfer,
	shipTransfer,
	updateTransfer
} from '#lib/server/services/stock-transfer.service.ts';

const MISSING_ID_MESSAGE = 'Missing stock transfer id';
const MISSING_ORIGIN_MESSAGE = 'Missing origin warehouse';
const MISSING_IDS_MESSAGE = 'No stock transfers selected';
const INVALID_PAYLOAD_MESSAGE = 'Invalid stock transfer payload';

export const load: PageServerLoad = async (event) => {
	try {
		const transfers = await listTransfers(event, 50);
		return { transfers, loadError: null };
	} catch (error) {
		const appError = error instanceof BAppError ? error : null;
		if (!appError) {
			throw error;
		}

		const transfers: RawTransferRecord[] = [];
		return { transfers, loadError: appError.message };
	}
};

export const actions: Actions = {
	create: async (event) => {
		const formData = await event.request.formData();
		const payload = parseWritePayload(formData.get('payload'));

		if (!payload) {
			return fail(400, { action: 'create' as const, message: INVALID_PAYLOAD_MESSAGE });
		}

		try {
			const created = await createTransfer(event, payload);
			return { action: 'create' as const, code: created.code ?? null };
		} catch (error) {
			const appError = error instanceof BAppError ? error : null;
			if (!appError) {
				throw error;
			}

			return fail(appError.status, { action: 'create' as const, message: appError.message });
		}
	},
	update: async (event) => {
		const formData = await event.request.formData();
		const id = toTrimmedString(formData.get('id'));
		const payload = parseWritePayload(formData.get('payload'));

		if (!id) {
			return fail(400, { action: 'update' as const, message: MISSING_ID_MESSAGE });
		}

		if (!payload) {
			return fail(400, { action: 'update' as const, message: INVALID_PAYLOAD_MESSAGE });
		}

		try {
			const updated = await updateTransfer(event, id, payload);
			return { action: 'update' as const, id, code: updated.code ?? null };
		} catch (error) {
			const appError = error instanceof BAppError ? error : null;
			if (!appError) {
				throw error;
			}

			return fail(appError.status, { action: 'update' as const, message: appError.message });
		}
	},
	approveAndShip: async (event) => {
		const formData = await event.request.formData();
		const id = toTrimmedString(formData.get('id'));
		const fromWarehouseId = toTrimmedString(formData.get('fromWarehouseId'));

		if (!id) {
			return fail(400, {
				action: 'approveAndShip' as const,
				approved: false,
				message: MISSING_ID_MESSAGE
			});
		}

		if (!fromWarehouseId) {
			return fail(400, {
				action: 'approveAndShip' as const,
				approved: false,
				message: MISSING_ORIGIN_MESSAGE
			});
		}

		try {
			await approveTransfer(event, id, fromWarehouseId);
		} catch (error) {
			const appError = error instanceof BAppError ? error : null;
			if (!appError) {
				throw error;
			}

			return fail(appError.status, {
				action: 'approveAndShip' as const,
				approved: false,
				message: appError.message
			});
		}

		try {
			await shipTransfer(event, id);
		} catch (error) {
			const appError = error instanceof BAppError ? error : null;
			if (!appError) {
				throw error;
			}

			return fail(appError.status, {
				action: 'approveAndShip' as const,
				approved: true,
				message: appError.message
			});
		}

		return { action: 'approveAndShip' as const, id, approved: true };
	},
	ship: async (event) => {
		const formData = await event.request.formData();
		const id = toTrimmedString(formData.get('id'));

		if (!id) {
			return fail(400, { action: 'ship' as const, message: MISSING_ID_MESSAGE });
		}

		try {
			await shipTransfer(event, id);
			return { action: 'ship' as const, id };
		} catch (error) {
			const appError = error instanceof BAppError ? error : null;
			if (!appError) {
				throw error;
			}

			return fail(appError.status, { action: 'ship' as const, message: appError.message });
		}
	},
	receive: async (event) => {
		const formData = await event.request.formData();
		const id = toTrimmedString(formData.get('id'));

		if (!id) {
			return fail(400, { action: 'receive' as const, message: MISSING_ID_MESSAGE });
		}

		try {
			await receiveTransfer(event, id);
			return { action: 'receive' as const, id };
		} catch (error) {
			const appError = error instanceof BAppError ? error : null;
			if (!appError) {
				throw error;
			}

			return fail(appError.status, { action: 'receive' as const, message: appError.message });
		}
	},
	reject: async (event) => {
		const formData = await event.request.formData();
		const id = toTrimmedString(formData.get('id'));

		if (!id) {
			return fail(400, { action: 'reject' as const, message: MISSING_ID_MESSAGE });
		}

		try {
			await rejectTransfer(event, id);
			return { action: 'reject' as const, id };
		} catch (error) {
			const appError = error instanceof BAppError ? error : null;
			if (!appError) {
				throw error;
			}

			return fail(appError.status, { action: 'reject' as const, message: appError.message });
		}
	},
	delete: async (event) => {
		const formData = await event.request.formData();
		const id = toTrimmedString(formData.get('id'));

		if (!id) {
			return fail(400, { action: 'delete' as const, message: MISSING_ID_MESSAGE });
		}

		try {
			await deleteTransfer(event, id);
			return { action: 'delete' as const, id };
		} catch (error) {
			const appError = error instanceof BAppError ? error : null;
			if (!appError) {
				throw error;
			}

			return fail(appError.status, { action: 'delete' as const, message: appError.message });
		}
	},
	deleteMany: async (event) => {
		const formData = await event.request.formData();
		const ids = extractTransferIds(formData.getAll('ids'));

		if (ids.length === 0) {
			return fail(400, {
				action: 'deleteMany' as const,
				deletedCount: 0,
				firstError: MISSING_IDS_MESSAGE
			});
		}

		const result = await deleteTransfers(event, ids);

		if (result.deletedCount === 0 && result.firstError) {
			return fail(400, {
				action: 'deleteMany' as const,
				deletedCount: 0,
				firstError: result.firstError
			});
		}

		return { action: 'deleteMany' as const, ...result };
	}
};

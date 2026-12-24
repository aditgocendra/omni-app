import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import type { UpdateStoreSettingsBody } from '#lib/contracts/integration.ts';
import { BAppError } from '#lib/server/hono-client.ts';
import {
	disconnectStore,
	getIntegrationOverview,
	getShopeeAuthUrl,
	resyncStore,
	updateStoreSettings
} from '#lib/server/services/integration.service.ts';

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseJson(value: unknown): unknown {
	if (typeof value !== 'string') {
		return undefined;
	}

	const trimmed = value.trim();
	if (trimmed.length === 0) {
		return undefined;
	}

	try {
		return JSON.parse(trimmed) as unknown;
	} catch {
		return undefined;
	}
}

function toTrimmedString(value: unknown): string | null {
	if (typeof value !== 'string') {
		return null;
	}

	const trimmed = value.trim();
	return trimmed.length > 0 ? trimmed : null;
}

function parseBoolean(value: unknown): boolean | null {
	if (typeof value === 'boolean') {
		return value;
	}

	if (typeof value === 'string') {
		const normalized = value.trim().toLowerCase();
		if (normalized === 'true') {
			return true;
		}
		if (normalized === 'false') {
			return false;
		}
	}

	return null;
}

export const load: PageServerLoad = async (event) => {
	try {
		const overview = await getIntegrationOverview(event);
		return { overview, loadError: null };
	} catch (err) {
		if (err instanceof BAppError) {
			return { overview: null, loadError: err.message };
		}
		throw err;
	}
};

export const actions: Actions = {
	connectShopee: async (event) => {
		const formData = await event.request.formData();

		const channelInput = formData.get('channel');
		if (channelInput !== null) {
			const channel = toTrimmedString(channelInput);
			if (channel === null || channel.toLowerCase() !== 'shopee') {
				return fail(400, {
					action: 'connectShopee' as const,
					message: 'Saat ini hanya integrasi Shopee yang tersedia.'
				});
			}
		}

		const warehouseId = toTrimmedString(formData.get('warehouseId'));
		if (!warehouseId) {
			return fail(400, {
				action: 'connectShopee' as const,
				message: 'ID gudang wajib diisi.'
			});
		}

		const userId = toTrimmedString(formData.get('userId'));

		try {
			const res = await getShopeeAuthUrl(event, {
				warehouseId,
				...(userId !== null ? { userId } : {})
			});
			return { action: 'connectShopee' as const, authUrl: res.authUrl };
		} catch (err) {
			if (err instanceof BAppError) {
				return fail(err.status, {
					action: 'connectShopee' as const,
					message: err.message
				});
			}
			throw err;
		}
	},

	resync: async (event) => {
		const formData = await event.request.formData();

		const id = toTrimmedString(formData.get('id'));
		if (!id) {
			return fail(400, {
				action: 'resync' as const,
				message: 'ID toko wajib diisi.'
			});
		}

		try {
			const store = await resyncStore(event, id);
			return { action: 'resync' as const, store };
		} catch (err) {
			if (err instanceof BAppError) {
				return fail(err.status, {
					action: 'resync' as const,
					message: err.message
				});
			}
			throw err;
		}
	},

	updateSettings: async (event) => {
		const formData = await event.request.formData();

		const id = toTrimmedString(formData.get('id'));
		if (!id) {
			return fail(400, {
				action: 'updateSettings' as const,
				message: 'ID toko wajib diisi.'
			});
		}

		const payloadValue = parseJson(formData.get('payload'));
		const payloadRecord = isRecord(payloadValue) ? payloadValue : null;

		const syncStock = parseBoolean(
			payloadRecord !== null ? payloadRecord.syncStock : formData.get('syncStock')
		);
		const syncOrders = parseBoolean(
			payloadRecord !== null ? payloadRecord.syncOrders : formData.get('syncOrders')
		);
		if (syncStock === null || syncOrders === null) {
			return fail(400, {
				action: 'updateSettings' as const,
				message: 'Pengaturan sinkronisasi tidak valid.'
			});
		}

		const accountLabelSource =
			payloadRecord !== null
				? payloadRecord.accountLabel
				: formData.get('accountLabel');
		const accountLabel = toTrimmedString(accountLabelSource);
		if (accountLabel !== null && accountLabel.length > 100) {
			return fail(400, {
				action: 'updateSettings' as const,
				message: 'Label akun maksimal 100 karakter.'
			});
		}

		const userIdSource =
			payloadRecord !== null ? payloadRecord.userId : formData.get('userId');
		const userId = toTrimmedString(userIdSource);

		const body: UpdateStoreSettingsBody = {
			syncStock,
			syncOrders,
			accountLabel
		};
		if (userId !== null) {
			body.userId = userId;
		}

		try {
			const store = await updateStoreSettings(event, id, body);
			return { action: 'updateSettings' as const, store };
		} catch (err) {
			if (err instanceof BAppError) {
				return fail(err.status, {
					action: 'updateSettings' as const,
					message: err.message
				});
			}
			throw err;
		}
	},

	disconnect: async (event) => {
		const formData = await event.request.formData();

		const id = toTrimmedString(formData.get('id'));
		if (!id) {
			return fail(400, {
				action: 'disconnect' as const,
				message: 'ID toko wajib diisi.'
			});
		}

		try {
			const store = await disconnectStore(event, id);
			return { action: 'disconnect' as const, store };
		} catch (err) {
			if (err instanceof BAppError) {
				return fail(err.status, {
					action: 'disconnect' as const,
					message: err.message
				});
			}
			throw err;
		}
	}
};

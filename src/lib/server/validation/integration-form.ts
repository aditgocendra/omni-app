import type { UpdateStoreSettingsBody } from '#lib/contracts/integration.ts';
import { isRecord, parseBoolean, parseJson, toTrimmedString } from './helpers.ts';

export type ConnectShopeeParseResult =
	| { ok: true; warehouseId: string; userId: string | null }
	| { ok: false; message: string };

export type StoreIdParseResult =
	| { ok: true; id: string }
	| { ok: false; message: string };

export type UpdateSettingsParseResult =
	| { ok: true; id: string; body: UpdateStoreSettingsBody }
	| { ok: false; message: string };

export function parseConnectShopeeForm(formData: FormData): ConnectShopeeParseResult {
	const channelInput = formData.get('channel');
	if (channelInput !== null) {
		const channel = toTrimmedString(channelInput);
		if (channel === null || channel.toLowerCase() !== 'shopee') {
			return {
				ok: false,
				message: 'Saat ini hanya integrasi Shopee yang tersedia.'
			};
		}
	}

	const warehouseId = toTrimmedString(formData.get('warehouseId'));
	if (!warehouseId) {
		return { ok: false, message: 'ID gudang wajib diisi.' };
	}

	const userId = toTrimmedString(formData.get('userId'));

	return { ok: true, warehouseId, userId };
}

export function parseStoreIdForm(formData: FormData): StoreIdParseResult {
	const id = toTrimmedString(formData.get('id'));
	if (!id) {
		return { ok: false, message: 'ID toko wajib diisi.' };
	}

	return { ok: true, id };
}

export function parseUpdateSettingsForm(formData: FormData): UpdateSettingsParseResult {
	const id = toTrimmedString(formData.get('id'));
	if (!id) {
		return { ok: false, message: 'ID toko wajib diisi.' };
	}

	const rawPayload = formData.get('payload');
	const payloadValue = typeof rawPayload === 'string' ? parseJson(rawPayload) : null;
	const payloadRecord = isRecord(payloadValue) ? payloadValue : null;

	const syncStock = parseBoolean(
		payloadRecord !== null ? payloadRecord.syncStock : formData.get('syncStock')
	);
	const syncOrders = parseBoolean(
		payloadRecord !== null ? payloadRecord.syncOrders : formData.get('syncOrders')
	);
	if (syncStock === null || syncOrders === null) {
		return { ok: false, message: 'Pengaturan sinkronisasi tidak valid.' };
	}

	const accountLabelSource =
		payloadRecord !== null ? payloadRecord.accountLabel : formData.get('accountLabel');
	const accountLabel = toTrimmedString(accountLabelSource);
	if (accountLabel !== null && accountLabel.length > 100) {
		return { ok: false, message: 'Label akun maksimal 100 karakter.' };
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

	return { ok: true, id, body };
}

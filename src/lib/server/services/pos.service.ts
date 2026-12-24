import type { RequestEvent } from '@sveltejs/kit';
import type {
	CheckoutPayload,
	GetCashierCatalogParams,
	GetPosTransactionsParams,
	PosCatalogResponse,
	PosReceipt,
	PosSettingDto,
	PosTransactionDetail,
	PosTransactionsResponse,
	UpdatePosSettingPayload
} from '#lib/contracts/pos.ts';
import { BAppError, bAppRequest } from '#lib/server/hono-client.ts';

const POS_SETTINGS_ENDPOINT = '/api/v1/pos-settings';
const POS_TRANSACTIONS_ENDPOINT = '/api/v1/pos-transactions';

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export async function getPosSettings(event: RequestEvent): Promise<PosSettingDto> {
	const data = await bAppRequest<unknown>(event, POS_SETTINGS_ENDPOINT);
	const record = isRecord(data) ? data : null;
	if (record === null) {
		throw new BAppError(502, 'Respons server pengaturan POS tidak valid.');
	}
	return record as unknown as PosSettingDto;
}

export async function updatePosSettings(
	event: RequestEvent,
	payload: UpdatePosSettingPayload
): Promise<PosSettingDto> {
	const data = await bAppRequest<unknown>(event, POS_SETTINGS_ENDPOINT, {
		method: 'PUT',
		body: JSON.stringify(payload)
	});
	const record = isRecord(data) ? data : null;
	if (record === null) {
		throw new BAppError(502, 'Respons server pengaturan POS tidak valid.');
	}
	return record as unknown as PosSettingDto;
}

export async function resetPosSettings(event: RequestEvent): Promise<PosSettingDto> {
	const data = await bAppRequest<unknown>(event, `${POS_SETTINGS_ENDPOINT}/reset`, {
		method: 'POST',
		body: JSON.stringify({})
	});
	const record = isRecord(data) ? data : null;
	if (record === null) {
		throw new BAppError(502, 'Respons server pengaturan POS tidak valid.');
	}
	return record as unknown as PosSettingDto;
}

export async function getCashierCatalog(
	event: RequestEvent,
	params: GetCashierCatalogParams = {}
): Promise<PosCatalogResponse> {
	const searchParams = new URLSearchParams();
	const warehouseId = params.warehouseId?.trim();
	if (warehouseId) searchParams.set('warehouseId', warehouseId);
	const search = params.search?.trim();
	if (search) searchParams.set('search', search);
	const categoryId = params.categoryId?.trim();
	if (categoryId) searchParams.set('categoryId', categoryId);

	const query = searchParams.toString();
	const data = await bAppRequest<unknown>(
		event,
		`${POS_TRANSACTIONS_ENDPOINT}/catalog${query ? `?${query}` : ''}`
	);
	const record = isRecord(data) ? data : null;
	if (record === null) {
		throw new BAppError(502, 'Respons server transaksi POS tidak valid.');
	}
	return record as unknown as PosCatalogResponse;
}

export async function checkoutPosTransaction(
	event: RequestEvent,
	payload: CheckoutPayload
): Promise<PosReceipt> {
	const data = await bAppRequest<unknown>(event, `${POS_TRANSACTIONS_ENDPOINT}/checkout`, {
		method: 'POST',
		body: JSON.stringify(payload)
	});
	const record = isRecord(data) ? data : null;
	if (record === null) {
		throw new BAppError(502, 'Respons server transaksi POS tidak valid.');
	}
	return record as unknown as PosReceipt;
}

export async function getPosTransactions(
	event: RequestEvent,
	params: GetPosTransactionsParams = {}
): Promise<PosTransactionsResponse> {
	const searchParams = new URLSearchParams();
	if (typeof params.page === 'number' && Number.isFinite(params.page)) {
		searchParams.set('page', String(params.page));
	}
	if (typeof params.limit === 'number' && Number.isFinite(params.limit)) {
		searchParams.set('limit', String(params.limit));
	}
	const search = params.search?.trim();
	if (search) searchParams.set('search', search);
	const warehouseId = params.warehouseId?.trim();
	if (warehouseId) searchParams.set('warehouseId', warehouseId);
	const sortOrder = params.sortOrder?.trim();
	if (sortOrder) searchParams.set('sortOrder', sortOrder);

	const query = searchParams.toString();
	const data = await bAppRequest<unknown>(
		event,
		`${POS_TRANSACTIONS_ENDPOINT}${query ? `?${query}` : ''}`
	);
	const record = isRecord(data) ? data : null;
	if (record === null) {
		throw new BAppError(502, 'Respons server transaksi POS tidak valid.');
	}
	return record as unknown as PosTransactionsResponse;
}

export async function getPosTransactionById(
	event: RequestEvent,
	id: string
): Promise<PosTransactionDetail> {
	const data = await bAppRequest<unknown>(
		event,
		`${POS_TRANSACTIONS_ENDPOINT}/${encodeURIComponent(id)}`
	);
	const record = isRecord(data) ? data : null;
	if (record === null) {
		throw new BAppError(502, 'Respons server transaksi POS tidak valid.');
	}
	return record as unknown as PosTransactionDetail;
}

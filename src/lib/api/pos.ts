import { requestJson } from '#lib/api/http.ts';
import type { ApiSuccess } from '#lib/contracts/api.ts';
import type {
	GetCashierCatalogParams,
	GetPosTransactionsParams,
	PosCatalogResponse,
	PosTransactionDetail,
	PosTransactionsResponse
} from '#lib/contracts/pos.ts';

function buildQueryString(params: Record<string, string | number | undefined>): string {
	const searchParams = new URLSearchParams();
	for (const [key, value] of Object.entries(params)) {
		if (value === undefined) continue;
		const normalized =
			typeof value === 'number' ? (Number.isFinite(value) ? String(value) : '') : value.trim();
		if (normalized.length === 0) continue;
		searchParams.set(key, normalized);
	}
	const query = searchParams.toString();
	return query.length > 0 ? `?${query}` : '';
}

export async function fetchCashierCatalog(
	params: GetCashierCatalogParams = {},
	signal?: AbortSignal
): Promise<PosCatalogResponse> {
	const query = buildQueryString({
		warehouseId: params.warehouseId,
		search: params.search,
		categoryId: params.categoryId
	});
	const res = await requestJson<ApiSuccess<PosCatalogResponse>>(
		`/api/pos-transactions/catalog${query}`,
		{ signal }
	);
	if (!res.data) {
		throw new Error('Respons server transaksi POS tidak valid.');
	}
	return res.data;
}

export async function fetchPosTransactions(
	params: GetPosTransactionsParams = {},
	signal?: AbortSignal
): Promise<PosTransactionsResponse> {
	const query = buildQueryString({
		page: params.page,
		limit: params.limit,
		search: params.search,
		warehouseId: params.warehouseId,
		sortOrder: params.sortOrder
	});
	const res = await requestJson<ApiSuccess<PosTransactionsResponse>>(
		`/api/pos-transactions${query}`,
		{ signal }
	);
	if (!res.data) {
		throw new Error('Respons server transaksi POS tidak valid.');
	}
	return res.data;
}

export async function fetchPosTransactionById(
	id: string,
	signal?: AbortSignal
): Promise<PosTransactionDetail> {
	const res = await requestJson<ApiSuccess<PosTransactionDetail>>(
		`/api/pos-transactions/${encodeURIComponent(id.trim())}`,
		{ signal }
	);
	if (!res.data) {
		throw new Error('Respons server transaksi POS tidak valid.');
	}
	return res.data;
}

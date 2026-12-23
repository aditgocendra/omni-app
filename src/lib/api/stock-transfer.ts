import { requestJson } from '#lib/api/http.ts';
import type { ApiSuccess } from '#lib/contracts/api.ts';
import { NO_ORIGIN_VALUE, type TransferProductRaw } from '#lib/contracts/inventory.ts';

export async function fetchTransferProducts(
	params: { search: string; warehouseId?: string; limit?: number },
	signal?: AbortSignal
): Promise<TransferProductRaw[]> {
	const search = params.search.trim();

	const query = new URLSearchParams();
	query.set('search', search);

	if (params.limit !== undefined) {
		query.set('limit', String(params.limit));
	}

	const warehouseId = params.warehouseId?.trim() ?? '';
	if (warehouseId.length > 0 && warehouseId !== NO_ORIGIN_VALUE) {
		query.set('warehouseId', warehouseId);
	}

	const res = await requestJson<ApiSuccess<{ products?: TransferProductRaw[] }>>(
		`/api/inventory/transfers/products?${query.toString()}`,
		{ signal }
	);

	return Array.isArray(res.data?.products) ? res.data.products : [];
}

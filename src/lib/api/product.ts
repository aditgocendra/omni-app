import { requestJson } from '#lib/api/http.ts';
import type { ApiSuccess } from '#lib/contracts/api.ts';
import type { VariantBatchDetailResponse } from '#lib/contracts/product.ts';

export async function fetchVariantStockBatches(
	params: { warehouseId: string; variantId: string },
	signal?: AbortSignal
): Promise<VariantBatchDetailResponse> {
	const searchParams = new URLSearchParams();
	searchParams.set('warehouseId', params.warehouseId.trim());
	searchParams.set('variantId', params.variantId.trim());

	const res = await requestJson<ApiSuccess<VariantBatchDetailResponse>>(
		`/api/inventory/stock/batches?${searchParams.toString()}`,
		{ signal }
	);

	if (!res.data) {
		throw new Error('Failed to load variant stock batches.');
	}

	return res.data;
}

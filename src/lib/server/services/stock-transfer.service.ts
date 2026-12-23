import type { RequestEvent } from '@sveltejs/kit';
import {
	NO_ORIGIN_VALUE,
	type BulkDeleteTransferResult,
	type RawTransferRecord,
	type TransferProductRaw,
	type TransferWritePayload
} from '#lib/contracts/inventory.ts';
import { BAppError, bAppRequest } from '#lib/server/hono-client.ts';

function resolveDeleteError(reason: unknown): string {
	const appError = reason instanceof BAppError ? reason : null;
	if (appError && appError.message.length > 0) {
		return appError.message;
	}

	const error = reason instanceof Error ? reason : null;
	if (error && error.message.length > 0) {
		return error.message;
	}

	return 'Failed to delete stock transfer';
}

export async function listTransfers(
	event: RequestEvent,
	limit = 50
): Promise<RawTransferRecord[]> {
	const data = await bAppRequest<{ transfers?: RawTransferRecord[] }>(
		event,
		`/api/v1/inventory/transfers?limit=${limit}`
	);

	return Array.isArray(data?.transfers) ? data.transfers : [];
}

export async function searchTransferProducts(
	event: RequestEvent,
	query: { search: string; warehouseId?: string; limit?: number }
): Promise<TransferProductRaw[]> {
	const search = query.search.trim();
	if (!search) {
		return [];
	}

	const params = new URLSearchParams();
	params.set('limit', String(query.limit ?? 30));
	params.set('search', search);

	const warehouseId = query.warehouseId?.trim() ?? '';
	if (warehouseId && warehouseId !== NO_ORIGIN_VALUE) {
		params.set('warehouseId', warehouseId);
	}

	const data = await bAppRequest<{ products?: TransferProductRaw[] }>(
		event,
		`/api/v1/products?${params.toString()}`
	);

	return Array.isArray(data?.products) ? data.products : [];
}

export async function createTransfer(
	event: RequestEvent,
	payload: TransferWritePayload
): Promise<{ id?: string; code?: string }> {
	const data = await bAppRequest<{ id?: string; code?: string } | undefined>(
		event,
		'/api/v1/inventory/transfers',
		{
			method: 'POST',
			body: JSON.stringify(payload)
		}
	);

	return data ?? {};
}

export async function updateTransfer(
	event: RequestEvent,
	id: string,
	payload: TransferWritePayload
): Promise<{ id?: string; code?: string }> {
	const data = await bAppRequest<{ id?: string; code?: string } | undefined>(
		event,
		`/api/v1/inventory/transfers/${encodeURIComponent(id)}`,
		{
			method: 'PUT',
			body: JSON.stringify(payload)
		}
	);

	return data ?? {};
}

export async function approveTransfer(
	event: RequestEvent,
	id: string,
	fromWarehouseId: string
): Promise<void> {
	await bAppRequest<unknown>(
		event,
		`/api/v1/inventory/transfers/${encodeURIComponent(id)}/approve`,
		{
			method: 'POST',
			body: JSON.stringify({ fromWarehouseId })
		}
	);
}

export async function shipTransfer(event: RequestEvent, id: string): Promise<void> {
	await bAppRequest<unknown>(
		event,
		`/api/v1/inventory/transfers/${encodeURIComponent(id)}/ship`,
		{
			method: 'POST'
		}
	);
}

export async function receiveTransfer(event: RequestEvent, id: string): Promise<void> {
	await bAppRequest<unknown>(
		event,
		`/api/v1/inventory/transfers/${encodeURIComponent(id)}/receive`,
		{
			method: 'POST'
		}
	);
}

export async function rejectTransfer(event: RequestEvent, id: string): Promise<void> {
	await bAppRequest<unknown>(
		event,
		`/api/v1/inventory/transfers/${encodeURIComponent(id)}/reject`,
		{
			method: 'POST',
			body: JSON.stringify({})
		}
	);
}

export async function deleteTransfer(event: RequestEvent, id: string): Promise<void> {
	await bAppRequest<unknown>(
		event,
		`/api/v1/inventory/transfers/${encodeURIComponent(id)}`,
		{
			method: 'DELETE'
		}
	);
}

export async function deleteTransfers(
	event: RequestEvent,
	ids: string[]
): Promise<BulkDeleteTransferResult> {
	const results = await Promise.allSettled(ids.map((id) => deleteTransfer(event, id)));
	let deletedCount = 0;
	let firstError: string | null = null;

	for (const result of results) {
		if (result.status === 'fulfilled') {
			deletedCount += 1;
			continue;
		}

		if (firstError === null) {
			firstError = resolveDeleteError(result.reason);
		}
	}

	return { deletedCount, firstError };
}

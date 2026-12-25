import {
	TRANSFER_WRITE_STATUSES,
	type TransferWriteItem,
	type TransferWritePayload,
	type TransferWriteStatus
} from '#lib/contracts/inventory.ts';
import { isRecord, parseJson, toPositiveInteger, toTrimmedString } from './helpers.ts';

function isTransferWriteStatus(value: unknown): value is TransferWriteStatus {
	if (typeof value !== 'string') {
		return false;
	}

	return TRANSFER_WRITE_STATUSES.some((status) => status === value);
}

export function parseWritePayload(raw: FormDataEntryValue | null): TransferWritePayload | null {
	if (typeof raw !== 'string') {
		return null;
	}

	const parsed = parseJson(raw);
	const record = isRecord(parsed) ? parsed : null;
	if (!record) {
		return null;
	}

	const toWarehouseId = toTrimmedString(record.toWarehouseId);
	if (!toWarehouseId) {
		return null;
	}

	const rawStatus = record.status;
	const status = isTransferWriteStatus(rawStatus) ? rawStatus : null;
	if (!status) {
		return null;
	}

	const rawFrom = record.fromWarehouseId;
	const fromWarehouseId =
		rawFrom === null || rawFrom === undefined ? null : toTrimmedString(rawFrom);

	if (status !== 'REQUESTED' && !fromWarehouseId) {
		return null;
	}

	if (fromWarehouseId !== null && fromWarehouseId === toWarehouseId) {
		return null;
	}

	const rawNotes = record.notes;
	const notes = rawNotes === null || rawNotes === undefined ? null : toTrimmedString(rawNotes);

	const rawItems = record.items;
	if (!Array.isArray(rawItems) || rawItems.length === 0) {
		return null;
	}

	const itemList: unknown[] = rawItems;
	const items: TransferWriteItem[] = [];
	const seenVariantIds = new Set<string>();

	for (const rawItem of itemList) {
		const itemRecord = isRecord(rawItem) ? rawItem : null;
		if (!itemRecord) {
			return null;
		}

		const variantId = toTrimmedString(itemRecord.variantId);
		if (!variantId || seenVariantIds.has(variantId)) {
			return null;
		}
		seenVariantIds.add(variantId);

		if (status === 'REQUESTED') {
			const requestedQty = toPositiveInteger(itemRecord.requestedQty);
			if (requestedQty === null) {
				return null;
			}

			items.push({ variantId, requestedQty });
			continue;
		}

		const shippedQty = toPositiveInteger(itemRecord.shippedQty);
		if (shippedQty === null) {
			return null;
		}

		items.push({ variantId, shippedQty });
	}

	return { fromWarehouseId, toWarehouseId, status, notes, items };
}

export function extractTransferIds(values: FormDataEntryValue[]): string[] {
	const uniqueIds = new Set<string>();

	for (const value of values) {
		if (typeof value !== 'string') {
			continue;
		}

		const trimmed = value.trim();
		if (trimmed.length === 0) {
			continue;
		}

		const parsed = parseJson(trimmed);
		if (Array.isArray(parsed)) {
			const entries: unknown[] = parsed;
			for (const entry of entries) {
				const id = toTrimmedString(entry);
				if (id) {
					uniqueIds.add(id);
				}
			}

			continue;
		}

		uniqueIds.add(trimmed);
	}

	return Array.from(uniqueIds);
}

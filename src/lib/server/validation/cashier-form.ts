import type { CheckoutItemInput, CheckoutPayload } from '#lib/contracts/pos.ts';
import { isRecord, toFiniteNumber, toTrimmedString } from './helpers.ts';

export function parseCheckoutPayload(raw: unknown): CheckoutPayload | null {
	const record = isRecord(raw) ? raw : null;
	if (!record) return null;

	const paymentMethod = toTrimmedString(record.paymentMethod);
	if (paymentMethod !== 'CASH' && paymentMethod !== 'QRIS') return null;

	const rawItems: unknown = record.items;
	if (!Array.isArray(rawItems) || rawItems.length === 0) return null;

	const items: CheckoutItemInput[] = [];
	for (const entry of rawItems) {
		const rawItem: unknown = entry;
		const item = isRecord(rawItem) ? rawItem : null;
		if (!item) return null;

		const variantId = toTrimmedString(item.variantId);
		if (!variantId) return null;

		const qty = toFiniteNumber(item.qty);
		if (qty === null || !Number.isInteger(qty) || qty <= 0) return null;

		const parsedItem: CheckoutItemInput = { variantId, qty };

		const rawDiscountAmount = item.discountAmount;
		if (rawDiscountAmount !== undefined && rawDiscountAmount !== null) {
			const discountAmount = toFiniteNumber(rawDiscountAmount);
			if (discountAmount === null || discountAmount < 0) return null;
			parsedItem.discountAmount = discountAmount;
		}

		items.push(parsedItem);
	}

	const payload: CheckoutPayload = { paymentMethod, items };

	const rawWarehouseId = record.warehouseId;
	if (rawWarehouseId !== undefined && rawWarehouseId !== null) {
		if (typeof rawWarehouseId !== 'string') return null;
		const warehouseId = toTrimmedString(rawWarehouseId);
		if (warehouseId !== null) payload.warehouseId = warehouseId;
	}

	const rawCashReceived = record.cashReceived;
	if (rawCashReceived !== undefined && rawCashReceived !== null) {
		const cashReceived = toFiniteNumber(rawCashReceived);
		if (cashReceived === null || cashReceived < 0) return null;
		payload.cashReceived = cashReceived;
	}

	const rawNotes = record.notes;
	if (rawNotes !== undefined && rawNotes !== null) {
		if (typeof rawNotes !== 'string') return null;
		const notes = toTrimmedString(rawNotes);
		if (notes !== null) payload.notes = notes;
	}

	return payload;
}

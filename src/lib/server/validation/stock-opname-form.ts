import type { StockOpnamePayload, StockOpnameStatus } from '#lib/contracts/inventory.ts';
import { isRecord, parseJson } from './helpers.ts';

const OPNAME_STATUSES: readonly StockOpnameStatus[] = ['DRAFT', 'COMPLETED', 'CANCELLED'];

export function parsePositiveInt(value: string | null, fallback: number): number {
	if (!value || !/^\d+$/.test(value)) return fallback;
	const parsed = Number(value);
	return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : fallback;
}

export function parseStatus(value: string | null): StockOpnameStatus | null {
	if (!value) return null;
	return OPNAME_STATUSES.find((status) => status === value) ?? null;
}

export function parseJsonStringArray(value: string): string[] {
	const parsed = parseJson(value);
	if (!Array.isArray(parsed)) return [];
	const items: unknown[] = parsed;
	return items.filter((item): item is string => typeof item === 'string');
}

export function extractStockOpnameIds(entries: FormDataEntryValue[]): string[] {
	const rawValues = entries.filter((entry): entry is string => typeof entry === 'string');

	const singleValue = rawValues.length === 1 ? rawValues[0] : undefined;
	const values =
		singleValue && singleValue.trim().startsWith('[')
			? parseJsonStringArray(singleValue)
			: rawValues;

	return Array.from(
		new Set(values.map((value) => value.trim()).filter((value) => value.length > 0))
	);
}

export function parseStockOpnamePayload(
	raw: FormDataEntryValue | null
): StockOpnamePayload | null {
	if (typeof raw !== 'string') {
		return null;
	}

	const parsed: unknown = parseJson(raw);
	const record = isRecord(parsed) ? parsed : null;
	if (!record) {
		return null;
	}

	const items = record.items;
	const warehouseId = record.warehouseId;
	if (!Array.isArray(items) || typeof warehouseId !== 'string') {
		return null;
	}

	return parsed as StockOpnamePayload;
}

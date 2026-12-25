import type { WarehouseWritePayload } from '#lib/contracts/inventory.ts';
import { isRecord, parseJson, toTrimmedString } from './helpers.ts';

function toNullableTrimmedString(value: unknown): string | null | undefined {
	if (value === null) {
		return null;
	}
	if (typeof value !== 'string') {
		return undefined;
	}
	return toTrimmedString(value);
}

export function parseWarehousePayload(
	raw: FormDataEntryValue | null
): WarehouseWritePayload | null {
	if (typeof raw !== 'string') {
		return null;
	}

	const parsed = parseJson(raw);
	const record = isRecord(parsed) ? parsed : null;
	if (!record) {
		return null;
	}

	const name = toTrimmedString(record.name);
	if (!name) {
		return null;
	}

	const userId = toNullableTrimmedString(record.userId);
	if (userId === undefined) {
		return null;
	}

	const address = toNullableTrimmedString(record.address);
	if (address === undefined) {
		return null;
	}

	const isActiveValue = record.isActive;
	if (typeof isActiveValue !== 'boolean') {
		return null;
	}

	const codeValue = record.code;
	let code: string | undefined;
	if (codeValue !== undefined) {
		if (typeof codeValue !== 'string') {
			return null;
		}
		const trimmedCode = codeValue.trim();
		if (trimmedCode.length === 0) {
			return null;
		}
		code = trimmedCode;
	}

	return code !== undefined
		? { code, name, userId, address, isActive: isActiveValue }
		: { name, userId, address, isActive: isActiveValue };
}

export function parseWarehouseId(raw: FormDataEntryValue | null): string | null {
	return toTrimmedString(raw);
}

export function parseWarehouseIds(entries: FormDataEntryValue[]): string[] | null {
	const ids = new Set<string>();

	for (const entry of entries) {
		if (typeof entry !== 'string') {
			return null;
		}
		const trimmedEntry = entry.trim();
		if (trimmedEntry.length === 0) {
			continue;
		}
		if (trimmedEntry.startsWith('[')) {
			const parsed = parseJson(trimmedEntry);
			if (!Array.isArray(parsed)) {
				return null;
			}
			const parsedItems: unknown[] = parsed;
			for (const item of parsedItems) {
				if (typeof item !== 'string') {
					return null;
				}
				const id = item.trim();
				if (id.length > 0) {
					ids.add(id);
				}
			}
		} else {
			ids.add(trimmedEntry);
		}
	}

	return ids.size > 0 ? Array.from(ids) : null;
}

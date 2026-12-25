import {
	POS_DATE_TOKENS,
	POS_RESET_SCHEDULES,
	isValidTaxPercentage,
	type PosDateToken,
	type PosResetSchedule,
	type UpdatePosSettingPayload
} from '#lib/contracts/pos.ts';
import { isRecord, toTrimmedString } from './helpers.ts';

/** The UI exposes 4, 5, or 6 digits, so validation mirrors the available options. */
const POS_SEQUENCE_DIGITS = [4, 5, 6] as const;

const UPDATE_PAYLOAD_KEYS = [
	'txPrefix',
	'txSequenceDigit',
	'txSeparator',
	'txDateToken',
	'txResetSchedule',
	'defaultWarehouseId',
	'defaultTaxPercentage',
	'autoPrintReceipt',
	'allowManualItemDiscount'
] as const;

type UpdatePayloadKey = (typeof UPDATE_PAYLOAD_KEYS)[number];

function isUpdatePayloadKey(value: string): value is UpdatePayloadKey {
	return UPDATE_PAYLOAD_KEYS.some((key) => key === value);
}

function isPosDateToken(value: unknown): value is PosDateToken {
	if (typeof value !== 'string') return false;
	return POS_DATE_TOKENS.some((token) => token === value);
}

function isPosResetSchedule(value: unknown): value is PosResetSchedule {
	if (typeof value !== 'string') return false;
	return POS_RESET_SCHEDULES.some((schedule) => schedule === value);
}

export function parseUpdatePayload(raw: unknown): UpdatePosSettingPayload | null {
	const record = isRecord(raw) ? raw : null;
	if (record === null) return null;

	for (const key of Object.keys(record)) {
		if (!isUpdatePayloadKey(key)) return null;
	}

	const payload: UpdatePosSettingPayload = {};

	if ('txPrefix' in record) {
		if (typeof record.txPrefix !== 'string') return null;
		const rawPrefix = toTrimmedString(record.txPrefix);
		const normalized =
			rawPrefix === null
				? ''
				: rawPrefix.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10);
		payload.txPrefix = normalized.length > 0 ? normalized : 'ID';
	}

	if ('txDateToken' in record) {
		if (!isPosDateToken(record.txDateToken)) return null;
		payload.txDateToken = record.txDateToken;
	}

	if ('txSequenceDigit' in record) {
		const value = record.txSequenceDigit;
		if (
			typeof value !== 'number' ||
			!Number.isInteger(value) ||
			!POS_SEQUENCE_DIGITS.some((digit) => digit === value)
		) {
			return null;
		}
		payload.txSequenceDigit = value;
	}

	if ('txSeparator' in record) {
		if (typeof record.txSeparator !== 'string') return null;
		payload.txSeparator = record.txSeparator;
	}

	if ('txResetSchedule' in record) {
		if (!isPosResetSchedule(record.txResetSchedule)) return null;
		payload.txResetSchedule = record.txResetSchedule;
	}

	if ('defaultWarehouseId' in record) {
		const value = record.defaultWarehouseId;
		if (value === null) {
			payload.defaultWarehouseId = null;
		} else if (typeof value === 'string') {
			payload.defaultWarehouseId = toTrimmedString(value);
		} else {
			return null;
		}
	}

	if ('defaultTaxPercentage' in record) {
		const value = record.defaultTaxPercentage;
		if (typeof value !== 'string' && typeof value !== 'number') return null;
		const normalizedTax = String(value);
		if (!isValidTaxPercentage(normalizedTax)) return null;
		payload.defaultTaxPercentage = normalizedTax.trim();
	}

	if ('autoPrintReceipt' in record) {
		if (typeof record.autoPrintReceipt !== 'boolean') return null;
		payload.autoPrintReceipt = record.autoPrintReceipt;
	}

	if ('allowManualItemDiscount' in record) {
		if (typeof record.allowManualItemDiscount !== 'boolean') return null;
		payload.allowManualItemDiscount = record.allowManualItemDiscount;
	}

	return payload;
}

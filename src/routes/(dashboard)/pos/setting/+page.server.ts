import { fail } from '@sveltejs/kit';
import {
	POS_DATE_TOKENS,
	POS_RESET_SCHEDULES,
	isValidTaxPercentage,
	type PosDateToken,
	type PosResetSchedule,
	type UpdatePosSettingPayload
} from '#lib/contracts/pos.ts';
import { BAppError } from '#lib/server/hono-client.ts';
import {
	getPosSettings,
	resetPosSettings,
	updatePosSettings
} from '#lib/server/services/pos.service.ts';
import type { Actions, PageServerLoad } from './$types';

const INVALID_PAYLOAD_MESSAGE = 'Data pengaturan POS tidak valid.';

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

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseJson(raw: string): unknown {
	try {
		const parsed: unknown = JSON.parse(raw);
		return parsed;
	} catch {
		return null;
	}
}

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

function parseUpdatePayload(raw: unknown): UpdatePosSettingPayload | null {
	const record = isRecord(raw) ? raw : null;
	if (record === null) return null;

	for (const key of Object.keys(record)) {
		if (!isUpdatePayloadKey(key)) return null;
	}

	const payload: UpdatePosSettingPayload = {};

	if ('txPrefix' in record) {
		if (typeof record.txPrefix !== 'string') return null;
		const normalized = record.txPrefix
			.trim()
			.toUpperCase()
			.replace(/[^A-Z0-9]/g, '')
			.slice(0, 10);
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
			const trimmed = value.trim();
			payload.defaultWarehouseId = trimmed.length > 0 ? trimmed : null;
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

export const load: PageServerLoad = async (event) => {
	try {
		const settings = await getPosSettings(event);
		return { settings, loadError: null };
	} catch (err) {
		if (err instanceof BAppError) {
			return { settings: null, loadError: err.message };
		}
		throw err;
	}
};

export const actions: Actions = {
	save: async (event) => {
		const formData = await event.request.formData();
		const raw = formData.get('payload');

		if (typeof raw !== 'string') {
			return fail(400, { action: 'save' as const, message: INVALID_PAYLOAD_MESSAGE });
		}

		const payload = parseUpdatePayload(parseJson(raw));

		if (payload === null) {
			return fail(400, { action: 'save' as const, message: INVALID_PAYLOAD_MESSAGE });
		}

		try {
			const settings = await updatePosSettings(event, payload);
			return { action: 'save' as const, settings };
		} catch (err) {
			if (err instanceof BAppError) {
				return fail(err.status, { action: 'save' as const, message: err.message });
			}
			throw err;
		}
	},
	reset: async (event) => {
		try {
			const settings = await resetPosSettings(event);
			return { action: 'reset' as const, settings };
		} catch (err) {
			if (err instanceof BAppError) {
				return fail(err.status, { action: 'reset' as const, message: err.message });
			}
			throw err;
		}
	}
};

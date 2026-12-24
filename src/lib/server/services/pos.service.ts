import type { RequestEvent } from '@sveltejs/kit';
import type { PosSettingDto, UpdatePosSettingPayload } from '#lib/contracts/pos.ts';
import { BAppError, bAppRequest } from '#lib/server/hono-client.ts';

const POS_SETTINGS_ENDPOINT = '/api/v1/pos-settings';

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export async function getPosSettings(event: RequestEvent): Promise<PosSettingDto> {
	const data = await bAppRequest<unknown>(event, POS_SETTINGS_ENDPOINT);
	const record = isRecord(data) ? data : null;
	if (record === null) {
		throw new BAppError(502, 'Respons server pengaturan POS tidak valid.');
	}
	return record as unknown as PosSettingDto;
}

export async function updatePosSettings(
	event: RequestEvent,
	payload: UpdatePosSettingPayload
): Promise<PosSettingDto> {
	const data = await bAppRequest<unknown>(event, POS_SETTINGS_ENDPOINT, {
		method: 'PUT',
		body: JSON.stringify(payload)
	});
	const record = isRecord(data) ? data : null;
	if (record === null) {
		throw new BAppError(502, 'Respons server pengaturan POS tidak valid.');
	}
	return record as unknown as PosSettingDto;
}

export async function resetPosSettings(event: RequestEvent): Promise<PosSettingDto> {
	const data = await bAppRequest<unknown>(event, `${POS_SETTINGS_ENDPOINT}/reset`, {
		method: 'POST',
		body: JSON.stringify({})
	});
	const record = isRecord(data) ? data : null;
	if (record === null) {
		throw new BAppError(502, 'Respons server pengaturan POS tidak valid.');
	}
	return record as unknown as PosSettingDto;
}

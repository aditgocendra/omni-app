import { fail } from '@sveltejs/kit';
import { BAppError } from '#lib/server/hono-client.ts';
import {
	getPosSettings,
	resetPosSettings,
	updatePosSettings
} from '#lib/server/services/pos.service.ts';
import { parseJson } from '#lib/server/validation/helpers.ts';
import { parseUpdatePayload } from '#lib/server/validation/pos-setting-form.ts';
import type { Actions, PageServerLoad } from './$types';

const INVALID_PAYLOAD_MESSAGE = 'Data pengaturan POS tidak valid.';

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

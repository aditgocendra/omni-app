import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { BAppError } from '#lib/server/hono-client.ts';
import {
	disconnectStore,
	getIntegrationOverview,
	getShopeeAuthUrl,
	resyncStore,
	updateStoreSettings
} from '#lib/server/services/integration.service.ts';
import {
	parseConnectShopeeForm,
	parseStoreIdForm,
	parseUpdateSettingsForm
} from '#lib/server/validation/integration-form.ts';

export const load: PageServerLoad = async (event) => {
	try {
		const overview = await getIntegrationOverview(event);
		return { overview, loadError: null };
	} catch (err) {
		if (err instanceof BAppError) {
			return { overview: null, loadError: err.message };
		}
		throw err;
	}
};

export const actions: Actions = {
	connectShopee: async (event) => {
		const formData = await event.request.formData();
		const parsed = parseConnectShopeeForm(formData);
		if (!parsed.ok) {
			return fail(400, {
				action: 'connectShopee' as const,
				message: parsed.message
			});
		}

		try {
			const res = await getShopeeAuthUrl(event, {
				warehouseId: parsed.warehouseId,
				...(parsed.userId !== null ? { userId: parsed.userId } : {})
			});
			return { action: 'connectShopee' as const, authUrl: res.authUrl };
		} catch (err) {
			if (err instanceof BAppError) {
				return fail(err.status, {
					action: 'connectShopee' as const,
					message: err.message
				});
			}
			throw err;
		}
	},

	resync: async (event) => {
		const formData = await event.request.formData();
		const parsed = parseStoreIdForm(formData);
		if (!parsed.ok) {
			return fail(400, {
				action: 'resync' as const,
				message: parsed.message
			});
		}

		try {
			const store = await resyncStore(event, parsed.id);
			return { action: 'resync' as const, store };
		} catch (err) {
			if (err instanceof BAppError) {
				return fail(err.status, {
					action: 'resync' as const,
					message: err.message
				});
			}
			throw err;
		}
	},

	updateSettings: async (event) => {
		const formData = await event.request.formData();
		const parsed = parseUpdateSettingsForm(formData);
		if (!parsed.ok) {
			return fail(400, {
				action: 'updateSettings' as const,
				message: parsed.message
			});
		}

		try {
			const store = await updateStoreSettings(event, parsed.id, parsed.body);
			return { action: 'updateSettings' as const, store };
		} catch (err) {
			if (err instanceof BAppError) {
				return fail(err.status, {
					action: 'updateSettings' as const,
					message: err.message
				});
			}
			throw err;
		}
	},

	disconnect: async (event) => {
		const formData = await event.request.formData();
		const parsed = parseStoreIdForm(formData);
		if (!parsed.ok) {
			return fail(400, {
				action: 'disconnect' as const,
				message: parsed.message
			});
		}

		try {
			const store = await disconnectStore(event, parsed.id);
			return { action: 'disconnect' as const, store };
		} catch (err) {
			if (err instanceof BAppError) {
				return fail(err.status, {
					action: 'disconnect' as const,
					message: err.message
				});
			}
			throw err;
		}
	}
};

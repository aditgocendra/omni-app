import { error, fail, redirect } from "@sveltejs/kit";

import { BAppError } from "#lib/server/hono-client.ts";
import {
	cancelOpname,
	completeOpname,
	deleteOpname,
	getOpnameById,
} from "#lib/server/services/stock-opname.service.ts";

import type { Actions, PageServerLoad } from "./$types";

export const load: PageServerLoad = async (event) => {
	try {
		const opname = await getOpnameById(event, event.params.id);
		return { opname };
	} catch (err: unknown) {
		if (err instanceof BAppError) {
			error(err.status, err.message);
		}
		throw err;
	}
};

export const actions: Actions = {
	complete: async (event) => {
		try {
			await completeOpname(event, event.params.id);
			return { ok: true, action: "complete" };
		} catch (err: unknown) {
			if (err instanceof BAppError) {
				return fail(err.status, {
					action: "complete",
					message: err.message,
				});
			}
			throw err;
		}
	},
	cancel: async (event) => {
		try {
			await cancelOpname(event, event.params.id);
			return { ok: true, action: "cancel" };
		} catch (err: unknown) {
			if (err instanceof BAppError) {
				return fail(err.status, {
					action: "cancel",
					message: err.message,
				});
			}
			throw err;
		}
	},
	delete: async (event) => {
		try {
			await deleteOpname(event, event.params.id);
		} catch (err: unknown) {
			if (err instanceof BAppError) {
				return fail(err.status, {
					action: "delete",
					message: err.message,
				});
			}
			throw err;
		}
		redirect(303, "/inventory/stock-opname");
	},
};

import { fail, redirect } from "@sveltejs/kit";
import { BAppError } from "#lib/server/hono-client.ts";
import {
	completeOpname,
	getOpnameById,
	getOpnameCandidates,
	listOpnameRecorders,
	updateOpname,
} from "#lib/server/services/stock-opname.service.ts";
import { parseStockOpnamePayload } from "#lib/server/validation/stock-opname-form.ts";
import type { Actions, PageServerLoad } from "./$types";

export const load: PageServerLoad = async (event) => {
	const opnameId = event.params.id;
	try {
		const [recorders, opname] = await Promise.all([
			listOpnameRecorders(event),
			getOpnameById(event, opnameId),
		]);
		const initialCandidates =
			opname.status === "DRAFT"
				? await getOpnameCandidates(event, opname.warehouseId, {})
				: [];
		return { recorders, opname, initialCandidates, loadError: null };
	} catch (err) {
		if (err instanceof BAppError) {
			return {
				recorders: [],
				opname: null,
				initialCandidates: [],
				loadError: err.message,
			};
		}
		throw err;
	}
};

export const actions: Actions = {
	save: async (event) => {
		const formData = await event.request.formData();
		const payload = parseStockOpnamePayload(formData.get("payload"));
		const complete = formData.get("complete") === "true";

		if (!payload) {
			return fail(400, {
				action: "save" as const,
				message: "Invalid payload.",
			});
		}

		let savedId: string;
		try {
			const saved = await updateOpname(event, event.params.id, payload);
			savedId = saved.id;
		} catch (err) {
			if (err instanceof BAppError) {
				return fail(err.status, {
					action: "save" as const,
					message: err.message,
				});
			}
			throw err;
		}

		if (complete) {
			try {
				await completeOpname(event, savedId);
			} catch (err) {
				if (err instanceof BAppError) {
					return fail(err.status, {
						action: "save" as const,
						message: err.message,
						savedId,
					});
				}
				throw err;
			}
		}

		redirect(
			303,
			`/inventory/stock-opname/${savedId}?saved=${complete ? "completed" : "draft"}`,
		);
	},
};

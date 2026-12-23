import { fail, redirect } from "@sveltejs/kit";
import type { StockOpnamePayload } from "#lib/contracts/inventory.ts";
import { BAppError } from "#lib/server/hono-client.ts";
import {
	completeOpname,
	getOpnameById,
	getOpnameCandidates,
	listOpnameRecorders,
	updateOpname,
} from "#lib/server/services/stock-opname.service.ts";
import type { Actions, PageServerLoad } from "./$types";

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parsePayload(
	raw: FormDataEntryValue | null,
): StockOpnamePayload | null {
	if (typeof raw !== "string") return null;
	let parsed: unknown;
	try {
		parsed = JSON.parse(raw);
	} catch {
		return null;
	}
	const record = isRecord(parsed) ? parsed : null;
	if (!record) return null;
	const items = record.items;
	const warehouseId = record.warehouseId;
	if (!Array.isArray(items) || typeof warehouseId !== "string") return null;
	return parsed as StockOpnamePayload;
}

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
		const payload = parsePayload(formData.get("payload"));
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

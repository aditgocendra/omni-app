import { fail } from "@sveltejs/kit";
import type { Actions, PageServerLoad } from "./$types";
import type {
	StockOpnameListQuery,
	StockOpnameStatus,
	StockOpnameSummary,
} from "#lib/contracts/inventory.ts";
import { BAppError } from "#lib/server/hono-client.ts";
import {
	deleteOpname,
	deleteOpnames,
	listOpnames,
} from "#lib/server/services/stock-opname.service.ts";

const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 10;
const OPNAME_STATUSES: readonly StockOpnameStatus[] = [
	"DRAFT",
	"COMPLETED",
	"CANCELLED",
];

type StockOpnamePageData = {
	items: StockOpnameSummary[];
	total: number;
	page: number;
	limit: number;
	search: string;
	warehouseId: string;
	status: StockOpnameStatus | "all";
	loadError: string | null;
};

function parsePositiveInt(value: string | null, fallback: number): number {
	if (!value || !/^\d+$/.test(value)) return fallback;
	const parsed = Number(value);
	return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : fallback;
}

function parseStatus(value: string | null): StockOpnameStatus | null {
	if (!value) return null;
	return OPNAME_STATUSES.find((status) => status === value) ?? null;
}

function parseJsonStringArray(value: string): string[] {
	try {
		const parsed: unknown = JSON.parse(value);
		if (!Array.isArray(parsed)) return [];
		const items: unknown[] = parsed;
		return items.filter((item): item is string => typeof item === "string");
	} catch {
		return [];
	}
}

function extractIds(entries: FormDataEntryValue[]): string[] {
	const rawValues = entries.filter(
		(entry): entry is string => typeof entry === "string",
	);

	const singleValue = rawValues.length === 1 ? rawValues[0] : undefined;
	const values =
		singleValue && singleValue.trim().startsWith("[")
			? parseJsonStringArray(singleValue)
			: rawValues;

	return Array.from(
		new Set(
			values.map((value) => value.trim()).filter((value) => value.length > 0),
		),
	);
}

export const load: PageServerLoad = async (event) => {
	const params = event.url.searchParams;
	const search = params.get("search")?.trim() ?? "";
	const warehouseIdParam = params.get("warehouseId");
	const warehouseId =
		warehouseIdParam && warehouseIdParam !== "all" ? warehouseIdParam : "all";
	const status = parseStatus(params.get("status"));
	const page = parsePositiveInt(params.get("page"), DEFAULT_PAGE);
	const limit = parsePositiveInt(params.get("limit"), DEFAULT_LIMIT);

	const query: StockOpnameListQuery = { page, limit };
	if (search) query.search = search;
	if (warehouseId !== "all") query.warehouseId = warehouseId;
	if (status) query.status = status;

	try {
		const result = await listOpnames(event, query);
		const data: StockOpnamePageData = {
			items: result.items,
			total: result.total,
			page: result.page,
			limit: result.limit,
			search,
			warehouseId,
			status: status ?? "all",
			loadError: null,
		};
		return data;
	} catch (err: unknown) {
		if (err instanceof BAppError) {
			const data: StockOpnamePageData = {
				items: [],
				total: 0,
				page,
				limit,
				search,
				warehouseId,
				status: status ?? "all",
				loadError: err.message,
			};
			return data;
		}
		throw err;
	}
};

export const actions: Actions = {
	delete: async (event) => {
		const formData = await event.request.formData();
		const idValue = formData.get("id");
		const id = typeof idValue === "string" ? idValue.trim() : "";

		if (!id) {
			return fail(400, {
				action: "delete" as const,
				message: "Invalid stock opname id.",
			});
		}

		try {
			await deleteOpname(event, id);
			return { action: "delete" as const, deletedId: id };
		} catch (err: unknown) {
			if (err instanceof BAppError) {
				return fail(err.status, {
					action: "delete" as const,
					message: err.message,
				});
			}
			throw err;
		}
	},

	deleteMany: async (event) => {
		const formData = await event.request.formData();
		const ids = extractIds(formData.getAll("ids"));

		if (ids.length === 0) {
			return fail(400, {
				action: "deleteMany" as const,
				message: "No stock opname records selected.",
			});
		}

		try {
			const count = await deleteOpnames(event, ids);
			return { action: "deleteMany" as const, count };
		} catch (err: unknown) {
			if (err instanceof BAppError) {
				return fail(err.status, {
					action: "deleteMany" as const,
					message: err.message,
				});
			}
			throw err;
		}
	},
};

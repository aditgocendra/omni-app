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
import {
	extractStockOpnameIds,
	parsePositiveInt,
	parseStatus,
} from "#lib/server/validation/stock-opname-form.ts";

const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 10;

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
		const ids = extractStockOpnameIds(formData.getAll("ids"));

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

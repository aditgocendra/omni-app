import type { RequestEvent } from "@sveltejs/kit";
import { normalizePagination } from "#lib/contracts/api.ts";
import type { PagedFlat } from "#lib/contracts/api.ts";
import {
	type OpnameRecorder,
	type StockOpname,
	type StockOpnameCandidate,
	type StockOpnameCandidateQuery,
	type StockOpnameListQuery,
	type StockOpnameListResult,
	type StockOpnamePayload,
	type StockOpnameSummary,
} from "#lib/contracts/inventory.ts";
import { bAppRequest, BAppError } from "#lib/server/hono-client.ts";

const OPNAME_API_BASE = "/api/v1/inventory/opnames";

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

function normalizeScopeValue(value: string | null | undefined): string | null {
	if (!value || value === "all") return null;
	return value;
}

function toApiPayload(payload: StockOpnamePayload): StockOpnamePayload {
	return {
		warehouseId: payload.warehouseId,
		recorderId: payload.recorderId,
		method: payload.method,
		auditDate: payload.auditDate.slice(0, 10),
		notes: payload.notes?.trim() ?? "",
		scopeCategoryId: payload.scopeCategoryId ?? null,
		scopeBrandId: payload.scopeBrandId ?? null,
		items: payload.items.map((item) => ({
			variantId: item.variantId,
			countedQty: item.countedQty ?? null,
			condition: item.condition ?? "GOOD",
			notes: item.notes?.trim() ?? "",
		})),
	};
}

export async function listOpnames(
	event: RequestEvent,
	query: StockOpnameListQuery = {},
): Promise<StockOpnameListResult> {
	const params = new URLSearchParams();
	if (query.search?.trim()) params.set("search", query.search.trim());
	if (query.warehouseId && query.warehouseId !== "all") {
		params.set("warehouseId", query.warehouseId);
	}
	if (query.status && query.status !== "all") {
		params.set("status", query.status);
	}
	if (query.page) params.set("page", String(query.page));
	if (query.limit) params.set("limit", String(query.limit));

	const queryString = params.toString();
	const path = queryString
		? `${OPNAME_API_BASE}?${queryString}`
		: OPNAME_API_BASE;
	const raw = await bAppRequest<unknown>(event, path);

	let flat: PagedFlat<StockOpnameSummary>;
	if (Array.isArray(raw)) {
		const items = raw as StockOpnameSummary[];
		flat = {
			items,
			total: items.length,
			page: query.page ?? 1,
			limit: query.limit ?? items.length,
		};
	} else {
		const record = isRecord(raw) ? raw : null;
		const rawItems = record?.items;
		const rawTotal = record?.total;
		const rawPage = record?.page;
		const rawLimit = record?.limit;
		const items = Array.isArray(rawItems)
			? (rawItems as StockOpnameSummary[])
			: [];
		flat = {
			items,
			total: typeof rawTotal === "number" ? rawTotal : items.length,
			page: typeof rawPage === "number" ? rawPage : (query.page ?? 1),
			limit:
				typeof rawLimit === "number"
					? rawLimit
					: (query.limit ?? items.length),
		};
	}

	const normalized = normalizePagination(flat);
	return {
		items: normalized.items,
		total: normalized.pagination.total,
		page: normalized.pagination.page,
		limit: normalized.pagination.limit,
	};
}

export async function getOpnameById(
	event: RequestEvent,
	id: string,
): Promise<StockOpname> {
	return bAppRequest<StockOpname>(
		event,
		`${OPNAME_API_BASE}/${encodeURIComponent(id)}`,
	);
}

export async function getOpnameCandidates(
	event: RequestEvent,
	warehouseId: string,
	query: StockOpnameCandidateQuery = {},
): Promise<StockOpnameCandidate[]> {
	const params = new URLSearchParams({ warehouseId });
	const categoryId = normalizeScopeValue(query.categoryId);
	const brandId = normalizeScopeValue(query.brandId);
	if (categoryId) params.set("categoryId", categoryId);
	if (brandId) params.set("brandId", brandId);

	const raw = await bAppRequest<unknown>(
		event,
		`${OPNAME_API_BASE}/candidates?${params.toString()}`,
	);
	const candidates = Array.isArray(raw)
		? (raw as StockOpnameCandidate[])
		: [];

	const keyword = query.search?.trim().toLowerCase() ?? "";
	if (!keyword) return candidates;

	return candidates.filter(
		(candidate) =>
			candidate.sku.toLowerCase().includes(keyword) ||
			candidate.variantName.toLowerCase().includes(keyword) ||
			candidate.productName.toLowerCase().includes(keyword),
	);
}

export async function listOpnameRecorders(
	event: RequestEvent,
): Promise<OpnameRecorder[]> {
	const raw = await bAppRequest<unknown>(event, `${OPNAME_API_BASE}/recorders`);
	return Array.isArray(raw) ? (raw as OpnameRecorder[]) : [];
}

export async function createOpname(
	event: RequestEvent,
	payload: StockOpnamePayload,
): Promise<StockOpname> {
	return bAppRequest<StockOpname>(event, OPNAME_API_BASE, {
		method: "POST",
		body: JSON.stringify(toApiPayload(payload)),
	});
}

export async function updateOpname(
	event: RequestEvent,
	id: string,
	payload: StockOpnamePayload,
): Promise<StockOpname> {
	return bAppRequest<StockOpname>(
		event,
		`${OPNAME_API_BASE}/${encodeURIComponent(id)}`,
		{
			method: "PUT",
			body: JSON.stringify(toApiPayload(payload)),
		},
	);
}

export async function completeOpname(
	event: RequestEvent,
	id: string,
): Promise<StockOpname> {
	return bAppRequest<StockOpname>(
		event,
		`${OPNAME_API_BASE}/${encodeURIComponent(id)}/complete`,
		{
			method: "POST",
			body: JSON.stringify({}),
		},
	);
}

export async function cancelOpname(
	event: RequestEvent,
	id: string,
	notes?: string,
): Promise<StockOpname> {
	return bAppRequest<StockOpname>(
		event,
		`${OPNAME_API_BASE}/${encodeURIComponent(id)}/cancel`,
		{
			method: "POST",
			body: JSON.stringify({ notes: notes?.trim() ?? "" }),
		},
	);
}

export async function deleteOpname(
	event: RequestEvent,
	id: string,
): Promise<void> {
	await bAppRequest<void>(
		event,
		`${OPNAME_API_BASE}/${encodeURIComponent(id)}`,
		{
			method: "DELETE",
		},
	);
}

export async function deleteOpnames(
	event: RequestEvent,
	ids: string[],
): Promise<number> {
	if (ids.length === 0) {
		throw new BAppError(400, "No stock opname records selected.");
	}

	let deleted = 0;
	for (const id of ids) {
		await deleteOpname(event, id);
		deleted += 1;
	}
	return deleted;
}

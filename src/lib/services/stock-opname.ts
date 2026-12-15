import {
	completeOpname as completeOpnameApi,
	createOpname as createOpnameApi,
	getOpnameById as getOpnameByIdApi,
	getOpnameCandidates as getOpnameCandidatesApi,
	getOpnameFallbackWarehouses as getOpnameFallbackWarehousesApi,
	listOpnameRecorders as listOpnameRecordersApi,
	updateOpname as updateOpnameApi,
	StockOpnameServiceError as StockOpnameApiError,
} from "$lib/data/stock-opname.js";
import type { StockOpnamePayload } from "$lib/data/stock-opname.js";
import type {
	OpnameRecorder,
	StockOpname,
	StockOpnameCandidate,
	StockOpnameCandidateQuery,
	StockOpnameListQuery,
	StockOpnameListResult,
	StockOpnameSummary,
	StockOpnameWritePayload,
} from "$lib/types/inventory.js";

/**
 * Stock opname service.
 *
 * Every operation delegates to the live inventory API client in
 * `$lib/data/stock-opname.js`. The local helpers below only translate payloads
 * and errors; no mock data or local persistence is involved.
 */

const OPNAME_API_BASE = "/api/v1/inventory/opnames";

export interface OpnameScopeOption {
	id: string;
	name: string;
}

export class StockOpnameServiceError extends Error {
	readonly status: number;
	readonly statusCode: number;

	constructor(message: string, status = 400) {
		super(message);
		this.name = "StockOpnameServiceError";
		this.status = status;
		this.statusCode = status;
	}
}

interface OpnameEnvelope<T> {
	success: boolean;
	message?: string;
	data: T;
}

type StockOpnamePayloadWithScope = StockOpnameWritePayload & {
	scopeCategoryId?: string | null;
	scopeBrandId?: string | null;
};

function toServiceError(error: unknown): StockOpnameServiceError {
	if (error instanceof StockOpnameServiceError) return error;
	if (error instanceof StockOpnameApiError) {
		return new StockOpnameServiceError(
			error.message,
			error.statusCode > 0 ? error.statusCode : 500,
		);
	}
	if (error instanceof Error) return new StockOpnameServiceError(error.message);
	return new StockOpnameServiceError("Permintaan stock opname gagal.");
}

async function callApi<T>(action: () => Promise<T>): Promise<T> {
	try {
		return await action();
	} catch (error) {
		throw toServiceError(error);
	}
}

function toApiPayload(payload: StockOpnameWritePayload): StockOpnamePayload {
	const scoped = payload as StockOpnamePayloadWithScope;
	return {
		warehouseId: payload.warehouseId,
		recorderId: payload.recorderId,
		method: payload.method,
		auditDate: payload.auditDate.slice(0, 10),
		notes: payload.notes?.trim() ?? "",
		scopeCategoryId: scoped.scopeCategoryId ?? null,
		scopeBrandId: scoped.scopeBrandId ?? null,
		items: payload.items.map((item) => ({
			variantId: item.variantId,
			countedQty: item.countedQty ?? null,
			condition: item.condition,
			notes: item.notes?.trim() ?? "",
		})),
	};
}

async function requestOpname<T>(
	path: string,
	init: RequestInit = {},
): Promise<T> {
	const headers = new Headers(init.headers);
	if (!headers.has("Accept")) headers.set("Accept", "application/json");
	if (init.body !== undefined && !headers.has("Content-Type")) {
		headers.set("Content-Type", "application/json");
	}

	let response: Response;
	try {
		response = await fetch(`${OPNAME_API_BASE}${path}`, { ...init, headers });
	} catch {
		throw new StockOpnameServiceError(
			"Tidak dapat terhubung ke server inventori. Periksa koneksi Anda.",
		);
	}

	const rawBody = await response.text();
	let envelope: OpnameEnvelope<T> | null = null;
	if (rawBody.trim().length > 0) {
		try {
			envelope = JSON.parse(rawBody) as OpnameEnvelope<T>;
		} catch {
			envelope = null;
		}
	}

	if (!response.ok) {
		throw new StockOpnameServiceError(
			envelope?.message?.trim() ||
				`Permintaan stock opname gagal (HTTP ${response.status}).`,
			response.status,
		);
	}

	if (!envelope || envelope.success !== true || envelope.data === undefined) {
		throw new StockOpnameServiceError(
			envelope?.message?.trim() || "Respons server stock opname tidak valid.",
			response.status,
		);
	}

	return envelope.data;
}

async function requestDelete(path: string): Promise<void> {
	let response: Response;
	try {
		response = await fetch(`${OPNAME_API_BASE}${path}`, {
			method: "DELETE",
			headers: { Accept: "application/json" },
		});
	} catch {
		throw new StockOpnameServiceError(
			"Tidak dapat terhubung ke server inventori. Periksa koneksi Anda.",
		);
	}

	if (response.ok) return;

	const rawBody = await response.text();
	let message = "";
	if (rawBody.trim().length > 0) {
		try {
			const parsed = JSON.parse(rawBody) as { message?: string };
			message = parsed.message?.trim() ?? "";
		} catch {
			message = "";
		}
	}

	throw new StockOpnameServiceError(
		message || `Permintaan stock opname gagal (HTTP ${response.status}).`,
		response.status,
	);
}

export function getOpnameScopeOptions(): {
	categories: OpnameScopeOption[];
	brands: OpnameScopeOption[];
} {
	return { categories: [], brands: [] };
}

export function getOpnameFallbackWarehouses() {
	return getOpnameFallbackWarehousesApi();
}

export async function listOpnameRecorders(): Promise<OpnameRecorder[]> {
	return callApi(() => listOpnameRecordersApi());
}

export async function getOpnameCandidates(
	warehouseId: string,
	query: StockOpnameCandidateQuery = {},
): Promise<StockOpnameCandidate[]> {
	const candidates = await callApi(() =>
		getOpnameCandidatesApi(warehouseId, {
			categoryId: query.categoryId ?? null,
			brandId: query.brandId ?? null,
		}),
	);

	const keyword = query.search?.trim().toLowerCase() ?? "";
	if (!keyword) return candidates;

	return candidates.filter(
		(candidate) =>
			candidate.sku.toLowerCase().includes(keyword) ||
			candidate.variantName.toLowerCase().includes(keyword) ||
			candidate.productName.toLowerCase().includes(keyword),
	);
}

export async function listOpnames(
	query: StockOpnameListQuery = {},
): Promise<StockOpnameListResult> {
	return callApi(async () => {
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
		const data = await requestOpname<
			StockOpnameListResult | StockOpnameSummary[]
		>(queryString ? `?${queryString}` : "");

		if (Array.isArray(data)) {
			return {
				items: data,
				total: data.length,
				page: query.page ?? 1,
				limit: query.limit ?? data.length,
			};
		}

		const items = Array.isArray(data.items) ? data.items : [];
		return {
			items,
			total: typeof data.total === "number" ? data.total : items.length,
			page: typeof data.page === "number" ? data.page : (query.page ?? 1),
			limit:
				typeof data.limit === "number"
					? data.limit
					: (query.limit ?? items.length),
		};
	});
}

export async function getOpnameById(id: string): Promise<StockOpname> {
	return callApi(() => getOpnameByIdApi(id));
}

export async function createOpname(
	payload: StockOpnameWritePayload,
): Promise<StockOpname> {
	return callApi(() => createOpnameApi(toApiPayload(payload)));
}

export async function updateOpname(
	id: string,
	payload: StockOpnameWritePayload,
): Promise<StockOpname> {
	return callApi(() => updateOpnameApi(id, toApiPayload(payload)));
}

export async function completeOpname(id: string): Promise<StockOpname> {
	return callApi(() => completeOpnameApi(id));
}

export async function cancelOpname(
	id: string,
	notes?: string,
): Promise<StockOpname> {
	return callApi(() =>
		requestOpname<StockOpname>(`/${encodeURIComponent(id)}/cancel`, {
			method: "POST",
			body: JSON.stringify({ notes: notes?.trim() ?? "" }),
		}),
	);
}

export async function deleteOpname(id: string): Promise<void> {
	await callApi(() => requestDelete(`/${encodeURIComponent(id)}`));
}

export async function deleteOpnames(ids: string[]): Promise<number> {
	if (ids.length === 0) {
		throw new StockOpnameServiceError("No stock opname records selected.");
	}

	let deleted = 0;
	for (const id of ids) {
		await deleteOpname(id);
		deleted += 1;
	}
	return deleted;
}



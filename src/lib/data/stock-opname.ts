import type {
	OpnameRecorder,
	StockOpname,
	StockOpnameCandidate,
	StockOpnameItemCondition,
	StockOpnameMethod,
} from "$lib/types/inventory.js";

export const OPNAME_METHODS: StockOpnameMethod[] = [
	"FULL_COUNT",
	"CYCLE_COUNT",
	"SPOT_CHECK",
];

export const OPNAME_CONDITIONS: StockOpnameItemCondition[] = [
	"GOOD",
	"DAMAGED",
	"MISSING",
];









const OPNAME_API_BASE = "/api/v1/inventory/opnames";

interface OpnameEnvelope<T> {
	success: boolean;
	message?: string;
	data: T;
}

export interface StockOpnamePayloadItem {
	variantId: string;
	countedQty?: number | null;
	condition?: StockOpnameItemCondition;
	notes?: string;
}

export interface StockOpnamePayload {
	warehouseId: string;
	recorderId: string;
	method: StockOpnameMethod;
	auditDate: string;
	notes?: string;
	scopeCategoryId?: string | null;
	scopeBrandId?: string | null;
	items: StockOpnamePayloadItem[];
}

export interface OpnameCandidateScope {
	categoryId?: string | null;
	brandId?: string | null;
}

export class StockOpnameServiceError extends Error {
	readonly statusCode: number;

	constructor(message: string, statusCode = 0) {
		super(message);
		this.name = "StockOpnameServiceError";
		this.statusCode = statusCode;
	}
}

export interface OpnameFallbackWarehouse {
	id: string;
	name: string;
	code: string;
}

/**
 * No static fallback warehouses are bundled anymore. Warehouses come from the
 * master state / API, so this returns an empty list when nothing is available.
 */
export function getOpnameFallbackWarehouses(): OpnameFallbackWarehouse[] {
	return [];
}

function normalizeScopeValue(value: string | null | undefined): string | null {
	if (!value || value === "all") return null;
	return value;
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
	let payload: OpnameEnvelope<T> | null = null;
	if (rawBody.trim().length > 0) {
		try {
			payload = JSON.parse(rawBody) as OpnameEnvelope<T>;
		} catch {
			payload = null;
		}
	}

	if (!response.ok) {
		throw new StockOpnameServiceError(
			payload?.message?.trim() ||
				`Permintaan stock opname gagal (HTTP ${response.status}).`,
			response.status,
		);
	}

	if (!payload || payload.success !== true || payload.data === undefined) {
		throw new StockOpnameServiceError(
			payload?.message?.trim() || "Respons server stock opname tidak valid.",
			response.status,
		);
	}

	return payload.data;
}

export async function listOpnameRecorders(): Promise<OpnameRecorder[]> {
	const data = await requestOpname<OpnameRecorder[]>("/recorders");
	return Array.isArray(data) ? data : [];
}

export async function getOpnameById(id: string): Promise<StockOpname> {
	return requestOpname<StockOpname>(`/${encodeURIComponent(id)}`);
}

export async function getOpnameCandidates(
	warehouseId: string,
	scope: OpnameCandidateScope = {},
): Promise<StockOpnameCandidate[]> {
	const params = new URLSearchParams({ warehouseId });
	const categoryId = normalizeScopeValue(scope.categoryId);
	const brandId = normalizeScopeValue(scope.brandId);
	if (categoryId) params.set("categoryId", categoryId);
	if (brandId) params.set("brandId", brandId);

	const data = await requestOpname<StockOpnameCandidate[]>(
		`/candidates?${params.toString()}`,
	);
	return Array.isArray(data) ? data : [];
}

export async function createOpname(
	payload: StockOpnamePayload,
): Promise<StockOpname> {
	return requestOpname<StockOpname>("", {
		method: "POST",
		body: JSON.stringify(payload),
	});
}

export async function updateOpname(
	id: string,
	payload: StockOpnamePayload,
): Promise<StockOpname> {
	return requestOpname<StockOpname>(`/${encodeURIComponent(id)}`, {
		method: "PUT",
		body: JSON.stringify(payload),
	});
}

export async function completeOpname(id: string): Promise<StockOpname> {
	return requestOpname<StockOpname>(`/${encodeURIComponent(id)}/complete`, {
		method: "POST",
		body: JSON.stringify({}),
	});
}

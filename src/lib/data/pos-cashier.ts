/**
 * POS cashier API client.
 *
 * Mirrors the pattern used by `$lib/data/pos-setting.ts`: a thin request helper
 * around the BFF proxy (`/api/v1/*`) plus response types derived from
 * `b-app/src/validations/pos-transaction.schema.ts`. Decimals arrive as strings
 * and are normalized by the helpers at the bottom of this file.
 */

export const POS_TRANSACTIONS_API_BASE = "/api/v1/pos-transactions";

export type PosPaymentMethod = "CASH" | "QRIS";
export type PosTransactionStatus = "COMPLETED" | "VOIDED";

export interface PosCatalogItem {
	variantId: string;
	productId: string;
	sku: string;
	productName: string;
	variantName: string;
	categoryId: string;
	categoryName: string;
	imageUrl?: string | null;
	sellingPrice: string | null;
	stockOnHand: number;
}

export interface PosCatalogCategory {
	id: string;
	code: string;
	name: string;
}

export interface PosCatalogResponse {
	warehouseId: string;
	items: PosCatalogItem[];
	categories: PosCatalogCategory[];
}

export interface CheckoutItemInput {
	variantId: string;
	qty: number;
	discountAmount?: string | number;
}

export interface CheckoutPayload {
	warehouseId?: string;
	paymentMethod: PosPaymentMethod;
	cashReceived?: string | number;
	notes?: string;
	items: CheckoutItemInput[];
}

export interface PosReceiptBatchAllocation {
	batchId: string;
	qty: number;
	costPrice: string;
}

export interface PosReceiptItem {
	id: string;
	variantId: string;
	sku: string;
	productName: string;
	variantName: string;
	thumb?: string | null;
	qty: number;
	unitPrice: string;
	discountAmount: string;
	costPrice: string;
	lineTotal: string;
	batchAllocations?: PosReceiptBatchAllocation[] | null;
}

export interface PosReceiptCashier {
	id: string;
	username: string;
	fullName?: string | null;
}

export interface PosReceiptWarehouse {
	id: string;
	code: string;
	name: string;
}

export interface PosReceipt {
	id: string;
	code: string;
	status: PosTransactionStatus;
	createdAt: string;
	items: PosReceiptItem[];
	subtotal: string;
	discountTotal: string;
	taxPercentage: string;
	taxAmount: string;
	totalAmount: string;
	paymentMethod: PosPaymentMethod;
	cashReceived?: string | null;
	changeDue?: string | null;
	notes?: string | null;
	autoPrintReceipt: boolean;
	cashier: PosReceiptCashier;
	warehouse: PosReceiptWarehouse;
}

export interface GetCashierCatalogParams {
	warehouseId?: string;
	search?: string;
	categoryId?: string;
}

export interface PosTransactionListItem {
	id: string;
	code: string;
	status: PosTransactionStatus;
	createdAt: string;
	paymentMethod: PosPaymentMethod;
	subtotal: string;
	discountTotal: string;
	taxAmount: string;
	totalAmount: string;
	totalQty?: number;
	notes?: string | null;
	voidedAt?: string | null;
	cashier: PosReceiptCashier;
	warehouse: PosReceiptWarehouse;
}

export interface PosTransactionsMeta {
	page: number;
	limit: number;
	total: number;
	totalPages: number;
}

export interface PosTransactionsResponse {
	items: PosTransactionListItem[];
	meta: PosTransactionsMeta;
}

export interface GetPosTransactionsParams {
	page?: number;
	limit?: number;
	search?: string;
	warehouseId?: string;
	sortOrder?: string;
}

export interface PosTransactionDetail extends PosReceipt {
	voidedAt?: string | null;
}

export class PosCashierServiceError extends Error {
	readonly status: number;

	constructor(message: string, status = 0) {
		super(message);
		this.name = "PosCashierServiceError";
		this.status = status;
	}
}

interface PosTransactionEnvelope<T> {
	success: boolean;
	message?: string;
	data: T;
}

async function requestPosTransaction<T>(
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
		response = await fetch(`${POS_TRANSACTIONS_API_BASE}${path}`, {
			...init,
			headers,
		});
	} catch {
		throw new PosCashierServiceError(
			"Tidak dapat terhubung ke server POS. Periksa koneksi Anda.",
		);
	}

	const rawBody = await response.text();
	let payload: PosTransactionEnvelope<T> | null = null;
	if (rawBody.trim().length > 0) {
		try {
			payload = JSON.parse(rawBody) as PosTransactionEnvelope<T>;
		} catch {
			payload = null;
		}
	}

	if (!response.ok) {
		throw new PosCashierServiceError(
			payload?.message?.trim() ||
				`Permintaan transaksi POS gagal (HTTP ${response.status}).`,
			response.status,
		);
	}

	if (!payload || payload.success !== true || payload.data === undefined) {
		throw new PosCashierServiceError(
			payload?.message?.trim() ||
				"Respons server transaksi POS tidak valid.",
			response.status,
		);
	}

	return payload.data;
}

export async function getCashierCatalog(
	params: GetCashierCatalogParams = {},
): Promise<PosCatalogResponse> {
	const searchParams = new URLSearchParams();
	const warehouseId = params.warehouseId?.trim();
	if (warehouseId) searchParams.set("warehouseId", warehouseId);
	const search = params.search?.trim();
	if (search) searchParams.set("search", search);
	const categoryId = params.categoryId?.trim();
	if (categoryId) searchParams.set("categoryId", categoryId);

	const query = searchParams.toString();
	return requestPosTransaction<PosCatalogResponse>(
		`/catalog${query ? `?${query}` : ""}`,
	);
}

export async function checkoutPosTransaction(
	payload: CheckoutPayload,
): Promise<PosReceipt> {
	return requestPosTransaction<PosReceipt>("/checkout", {
		method: "POST",
		body: JSON.stringify(payload),
	});
}

export async function getPosTransactions(
	params: GetPosTransactionsParams = {},
): Promise<PosTransactionsResponse> {
	const searchParams = new URLSearchParams();
	if (typeof params.page === "number" && Number.isFinite(params.page)) {
		searchParams.set("page", String(params.page));
	}
	if (typeof params.limit === "number" && Number.isFinite(params.limit)) {
		searchParams.set("limit", String(params.limit));
	}
	const search = params.search?.trim();
	if (search) searchParams.set("search", search);
	const warehouseId = params.warehouseId?.trim();
	if (warehouseId) searchParams.set("warehouseId", warehouseId);
	const sortOrder = params.sortOrder?.trim();
	if (sortOrder) searchParams.set("sortOrder", sortOrder);

	const query = searchParams.toString();
	return requestPosTransaction<PosTransactionsResponse>(
		query ? `?${query}` : "",
	);
}

export async function getPosTransactionById(
	id: string,
): Promise<PosTransactionDetail> {
	return requestPosTransaction<PosTransactionDetail>(
		`/${encodeURIComponent(id)}`,
	);
}

/** Converts a backend decimal string (or number) into a finite number. */
export function toNumber(decimal: string | number | null | undefined): number {
	if (decimal === null || decimal === undefined) return 0;
	if (typeof decimal === "number") {
		return Number.isFinite(decimal) ? decimal : 0;
	}
	const raw = decimal.trim().replace(",", ".");
	if (raw.length === 0) return 0;
	const numeric = Number(raw);
	return Number.isFinite(numeric) ? numeric : 0;
}

/** Rounds to 2 decimals using HALF_UP (away from zero on ties). */
export function round2(value: number): number {
	if (!Number.isFinite(value)) return 0;
	const sign = value < 0 ? -1 : 1;
	const scaled = Math.abs(value) * 100;
	// Epsilon guards binary float artifacts like 1.005 * 100 = 100.49999999999999.
	const rounded = Math.round(scaled + Number.EPSILON * scaled);
	return (sign * rounded) / 100;
}

/** Formats a number or decimal string as Indonesian Rupiah without decimals. */
export function formatRupiah(amount?: number | string | null): string {
	const numeric = toNumber(amount);
	return new Intl.NumberFormat("id-ID", {
		style: "currency",
		currency: "IDR",
		minimumFractionDigits: 0,
		maximumFractionDigits: 0,
	}).format(numeric);
}

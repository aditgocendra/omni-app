export const OPNAME_METHODS = [
	"FULL_COUNT",
	"CYCLE_COUNT",
	"SPOT_CHECK",
] as const;

export type StockOpnameMethod = (typeof OPNAME_METHODS)[number];

export const OPNAME_CONDITIONS = [
	"GOOD",
	"DAMAGED",
	"MISSING",
] as const;

export type StockOpnameItemCondition = (typeof OPNAME_CONDITIONS)[number];

export type StockOpnameStatus = "DRAFT" | "COMPLETED" | "CANCELLED";

export interface StockOpnameItem {
	id: string;
	variantId: string;
	sku: string;
	variantName: string;
	productName: string;
	thumb: string | null;
	systemQty: number;
	countedQty: number | null;
	difference: number | null;
	costPrice: number;
	condition: StockOpnameItemCondition;
	notes: string;
}

export interface StockOpnameSummary {
	id: string;
	code: string;
	warehouseId: string;
	warehouseName: string;
	warehouseCode: string;
	recorderId: string;
	recorderName: string;
	method: StockOpnameMethod;
	status: StockOpnameStatus;
	auditDate: string;
	notes: string;
	totalVariants: number;
	totalSystemQty: number;
	totalCountedQty: number;
	totalDifference: number;
	adjustmentValue: number;
	createdAt: string;
	updatedAt: string;
	completedAt: string | null;
}

export interface StockOpname extends StockOpnameSummary {
	items: StockOpnameItem[];
}

export interface StockOpnameCandidate {
	variantId: string;
	sku: string;
	variantName: string;
	productName: string;
	thumb: string | null;
	systemQty: number;
	costPrice: number;
	categoryId: string;
	brandId: string;
}

export interface OpnameCandidateScope {
	categoryId?: string | null;
	brandId?: string | null;
}

export interface StockOpnameCandidateQuery extends OpnameCandidateScope {
	search?: string;
}

export interface StockOpnamePayloadItem {
	variantId: string;
	countedQty?: number | null;
	condition?: StockOpnameItemCondition;
	notes?: string;
}

export interface StockOpnamePayload {
	warehouseId: string;
	warehouseName?: string;
	warehouseCode?: string;
	recorderId: string;
	recorderName?: string;
	method: StockOpnameMethod;
	auditDate: string;
	notes?: string;
	scopeCategoryId?: string | null;
	scopeBrandId?: string | null;
	items: StockOpnamePayloadItem[];
}

export interface StockOpnameListQuery {
	search?: string;
	warehouseId?: string;
	status?: StockOpnameStatus | "all";
	categoryId?: string;
	brandId?: string;
	page?: number;
	limit?: number;
}

export interface StockOpnameListResult {
	items: StockOpnameSummary[];
	total: number;
	page: number;
	limit: number;
}

export interface OpnameScopeOption {
	id: string;
	name: string;
}

export interface OpnameScopeOptions {
	categories: OpnameScopeOption[];
	brands: OpnameScopeOption[];
}

export interface OpnameRecorder {
	id: string;
	name: string;
}

export interface StockOpnameFormItem {
	id?: string;
	variantId: string;
	sku: string;
	variantName: string;
	productName: string;
	thumb: string | null;
	systemQty: number;
	countedQty: number | null;
	costPrice: number;
	condition: StockOpnameItemCondition;
	notes: string;
}

export interface StockOpnameTotals {
	totalVariants: number;
	totalSystemQty: number;
	totalCountedQty: number;
	totalDifference: number;
	discrepancyCount: number;
	adjustmentValue: number;
}

export interface OpnameFallbackWarehouse {
	id: string;
	name: string;
	code: string;
}

/**
 * No static fallback warehouses are bundled; warehouses come from the master
 * state / API. Kept as an explicit empty constant for form bootstrapping.
 */
export const OPNAME_FALLBACK_WAREHOUSES: readonly OpnameFallbackWarehouse[] = [];

// ==========================================
// Stock Transfer Module
// ==========================================

export const NO_ORIGIN_VALUE = "__NONE__";

export const TRANSFER_WRITE_STATUSES = ["REQUESTED", "DRAFT", "IN_TRANSIT"] as const;

export type TransferStatus =
	| "DRAFT"
	| "REQUESTED"
	| "APPROVED"
	| "IN_TRANSIT"
	| "COMPLETED"
	| "REJECTED"
	| "CANCELLED";

export type TransferWriteStatus = (typeof TRANSFER_WRITE_STATUSES)[number];

export interface StockTransferRecord {
	id: string;
	codeTransfer: string;
	date: string;
	origin: string;
	destination: string;
	products: number;
	status: TransferStatus;
	manager?: string;
}

export interface RawTransferWarehouse {
	id: string;
	code: string;
	name: string;
}

export interface RawTransferVariant {
	id: string;
	sku: string;
	name: string;
	image?: string | null;
	stockOnHand?: number | null;
	product?: {
		id: string;
		name: string;
		thumb?: string | null;
	} | null;
}

export interface RawTransferItem {
	id: string;
	variantId: string;
	requestedQty?: number | null;
	shippedQty?: number | null;
	variant?: RawTransferVariant | null;
}

export interface RawTransferRecord {
	id: string;
	code: string;
	status: string;
	fromWarehouseId: string | null;
	toWarehouseId: string;
	notes: string | null;
	createdAt: string;
	fromWarehouse?: RawTransferWarehouse | null;
	toWarehouse?: RawTransferWarehouse | null;
	items?: RawTransferItem[];
}

export interface TransferWriteItem {
	variantId: string;
	requestedQty?: number;
	shippedQty?: number;
}

export interface TransferWritePayload {
	fromWarehouseId: string | null;
	toWarehouseId: string;
	status: TransferWriteStatus;
	notes: string | null;
	items: TransferWriteItem[];
}

export interface TransferProductVariantRaw {
	id: string;
	sku: string;
	name: string;
	image?: string | null;
	stockOnHand?: number | null;
}

export interface TransferProductRaw {
	id: string;
	name: string;
	thumb?: string | null;
	variants?: TransferProductVariantRaw[];
}

export interface TransferVariantOption {
	id: string;
	sku: string;
	name: string;
	productId: string;
	productName: string;
	image: string | null;
	stockOnHand: number;
}

export interface SearchedProductOption {
	id: string;
	name: string;
	thumb: string | null;
	variants: TransferVariantOption[];
}

export interface CreateTransferItemRow {
	id?: string;
	variantId: string;
	sku: string;
	variantName: string;
	productName: string;
	thumb: string | null;
	stockOnHand: number;
	requestedQty: number;
	shippedQty: number | null;
}

export interface BulkDeleteTransferResult {
	deletedCount: number;
	firstError: string | null;
}

// ==========================================
// Warehouse Module
// ==========================================

export interface Warehouse {
	id: string;
	code: string;
	name: string;
	isActive?: boolean;
	address?: string | null;
	userId?: string | null;
	user?: {
		id: string;
		username: string;
		fullName: string | null;
		email: string;
	} | null;
	createdAt?: string;
	_count?: {
		inventories?: number;
	};
}

export interface WarehouseRecord {
	id: string;
	warehouse: string;
	products: number;
	manager: string;
	createdAt: string;
	location?: string;
	code?: string;
	name?: string;
	userId?: string | null;
	address?: string | null;
	isActive?: boolean;
	user?: {
		id: string;
		username: string;
		fullName?: string | null;
		email: string;
	} | null;
}

export interface WarehouseAdminOption {
	id: string;
	username: string;
	fullName: string | null;
	email: string;
	role?: {
		id: string;
		key: string;
		name: string;
	};
}

export interface WarehouseWritePayload {
	code?: string;
	name: string;
	userId: string | null;
	address: string | null;
	isActive: boolean;
}

export interface BulkDeleteWarehouseResult {
	deletedCount: number;
	firstError: string | null;
}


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

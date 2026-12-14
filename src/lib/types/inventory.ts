/**
 * Stock Opname domain types.
 *
 * Shapes mirror the planned `/api/v1/inventory/opnames` contract so the
 * mock service layer can be replaced with real HTTP calls without changing UI code.
 */

export type StockOpnameStatus = "DRAFT" | "COMPLETED" | "CANCELLED";

export type StockOpnameMethod = "FULL_COUNT" | "CYCLE_COUNT" | "SPOT_CHECK";

export type StockOpnameItemCondition = "GOOD" | "DAMAGED" | "MISSING";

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

export interface StockOpnameItemInput {
	variantId: string;
	countedQty: number | null;
	condition: StockOpnameItemCondition;
	notes?: string;
}

export interface StockOpnameWritePayload {
	warehouseId: string;
	/** Display metadata for the mock layer; the API derives these server-side. */
	warehouseName?: string;
	warehouseCode?: string;
	auditDate: string;
	recorderId: string;
	/** Display metadata for the mock layer; the API derives these server-side. */
	recorderName?: string;
	method: StockOpnameMethod;
	notes?: string;
	items: StockOpnameItemInput[];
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

export interface StockOpnameCandidateQuery {
	search?: string;
	categoryId?: string;
	brandId?: string;
}

export interface OpnameRecorder {
	id: string;
	name: string;
}

/**
 * Editable row used by the create/edit form.
 * `StockOpnameItem` is structurally assignable to this shape for read-only rendering.
 */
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

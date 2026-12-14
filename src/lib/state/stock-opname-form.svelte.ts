import type {
	StockOpname,
	StockOpnameCandidate,
	StockOpnameFormItem,
	StockOpnameItemCondition,
	StockOpnameMethod,
	StockOpnameWritePayload,
} from "$lib/types/inventory.js";
import { toDateInputValue } from "$lib/utils/format.js";

export type StockOpnameValidationCode =
	| "warehouse"
	| "auditDate"
	| "recorder"
	| "items"
	| "counted"
	| "notes";

export class StockOpnameFormState {
	warehouseId = $state("");
	warehouseName = $state("");
	warehouseCode = $state("");
	auditDate = $state(toDateInputValue());
	recorderId = $state("");
	recorderName = $state("");
	method = $state<StockOpnameMethod>("FULL_COUNT");
	scopeCategoryId = $state("all");
	scopeBrandId = $state("all");
	notes = $state("");
	items = $state<StockOpnameFormItem[]>([]);
	isSubmitting = $state(false);

	readonly countedItems = $derived(
		this.items.filter((item) => item.countedQty !== null),
	);
	readonly totalVariants = $derived(this.items.length);
	readonly countedCount = $derived(this.countedItems.length);
	readonly totalSystemQty = $derived(
		this.items.reduce((sum, item) => sum + item.systemQty, 0),
	);
	readonly totalCountedQty = $derived(
		this.countedItems.reduce((sum, item) => sum + (item.countedQty ?? 0), 0),
	);
	readonly totalDifference = $derived(
		this.countedItems.reduce(
			(sum, item) => sum + (item.countedQty ?? 0) - item.systemQty,
			0,
		),
	);
	readonly discrepancyCount = $derived(
		this.countedItems.filter((item) => item.countedQty !== item.systemQty).length,
	);
	readonly adjustmentValue = $derived(
		this.countedItems.reduce(
			(sum, item) =>
				sum + ((item.countedQty ?? 0) - item.systemQty) * item.costPrice,
			0,
		),
	);
	readonly isAllCounted = $derived(
		this.items.length > 0 &&
			this.items.every((item) => item.countedQty !== null),
	);
	readonly canSaveDraft = $derived(
		Boolean(
			this.warehouseId &&
				this.auditDate &&
				this.recorderId &&
				this.items.length > 0,
		),
	);
	readonly canComplete = $derived(this.canSaveDraft && this.isAllCounted);

	setWarehouse(id: string, name: string, code: string): void {
		if (this.warehouseId === id) {
			this.warehouseName = name;
			this.warehouseCode = code;
			return;
		}
		this.warehouseId = id;
		this.warehouseName = name;
		this.warehouseCode = code;
		this.items = [];
	}

	setRecorder(id: string, name: string): void {
		this.recorderId = id;
		this.recorderName = name;
	}

	setItemsFromCandidates(candidates: StockOpnameCandidate[]): void {
		this.items = candidates.map((candidate) => ({
			variantId: candidate.variantId,
			sku: candidate.sku,
			variantName: candidate.variantName,
			productName: candidate.productName,
			thumb: candidate.thumb,
			systemQty: candidate.systemQty,
			countedQty: null,
			costPrice: candidate.costPrice,
			condition: "GOOD",
			notes: "",
		}));
	}

	addCandidate(candidate: StockOpnameCandidate): void {
		if (this.items.some((item) => item.variantId === candidate.variantId)) {
			return;
		}
		this.items = [
			...this.items,
			{
				variantId: candidate.variantId,
				sku: candidate.sku,
				variantName: candidate.variantName,
				productName: candidate.productName,
				thumb: candidate.thumb,
				systemQty: candidate.systemQty,
				countedQty: null,
				costPrice: candidate.costPrice,
				condition: "GOOD",
				notes: "",
			},
		];
	}

	removeItem(variantId: string): void {
		this.items = this.items.filter((item) => item.variantId !== variantId);
	}

	setCountedQty(variantId: string, value: number | null): void {
		const normalized =
			value === null || Number.isNaN(value)
				? null
				: Math.max(0, Math.trunc(value));
		this.items = this.items.map((item) =>
			item.variantId === variantId
				? { ...item, countedQty: normalized }
				: item,
		);
	}

	setCondition(variantId: string, condition: StockOpnameItemCondition): void {
		this.items = this.items.map((item) =>
			item.variantId === variantId ? { ...item, condition } : item,
		);
	}

	setItemNotes(variantId: string, notes: string): void {
		this.items = this.items.map((item) =>
			item.variantId === variantId ? { ...item, notes } : item,
		);
	}

	markAllCounted(): void {
		this.items = this.items.map((item) =>
			item.countedQty === null
				? { ...item, countedQty: item.systemQty }
				: item,
		);
	}

	loadFromRecord(record: StockOpname): void {
		this.warehouseId = record.warehouseId;
		this.warehouseName = record.warehouseName;
		this.warehouseCode = record.warehouseCode;
		this.auditDate = record.auditDate.slice(0, 10);
		this.recorderId = record.recorderId;
		this.recorderName = record.recorderName;
		this.method = record.method;
		this.notes = record.notes;
		this.items = record.items.map((item) => ({
			id: item.id,
			variantId: item.variantId,
			sku: item.sku,
			variantName: item.variantName,
			productName: item.productName,
			thumb: item.thumb,
			systemQty: item.systemQty,
			countedQty: item.countedQty,
			costPrice: item.costPrice,
			condition: item.condition,
			notes: item.notes,
		}));
	}

	validate(mode: "draft" | "complete"): StockOpnameValidationCode | null {
		if (!this.warehouseId) return "warehouse";
		if (!this.auditDate) return "auditDate";
		if (!this.recorderId) return "recorder";
		if (this.items.length === 0) return "items";
		if (this.notes.length > 500) return "notes";
		if (mode === "complete" && !this.isAllCounted) return "counted";
		return null;
	}

	toPayload(): StockOpnameWritePayload {
		return {
			warehouseId: this.warehouseId,
			warehouseName: this.warehouseName,
			warehouseCode: this.warehouseCode,
			auditDate: this.auditDate,
			recorderId: this.recorderId,
			recorderName: this.recorderName,
			method: this.method,
			notes: this.notes.trim(),
			items: this.items.map((item) => ({
				variantId: item.variantId,
				countedQty: item.countedQty,
				condition: item.condition,
				notes: item.notes.trim(),
			})),
		};
	}
}

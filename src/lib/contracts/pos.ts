/**
 * POS settings contracts and pure helpers.
 *
 * Shared between server services and UI forms. Free of I/O so both sides can
 * validate, normalize, and map POS settings payloads consistently.
 */

export type PosDateToken = 'NONE' | 'YYMMDD' | 'YYYYMMDD' | 'YYMM' | 'YYYYMM';
export type PosResetSchedule = 'DAILY' | 'MONTHLY' | 'YEARLY' | 'NEVER';

export const POS_DATE_TOKENS: PosDateToken[] = [
	'YYMMDD',
	'YYYYMMDD',
	'YYMM',
	'YYYYMM',
	'NONE'
];

export const POS_RESET_SCHEDULES: PosResetSchedule[] = [
	'DAILY',
	'MONTHLY',
	'YEARLY',
	'NEVER'
];

export interface PosSettingWarehouseSummary {
	id: string;
	code: string;
	name: string;
}

export interface PosSettingUserSummary {
	id: string;
	username: string;
	fullName?: string | null;
}

export interface PosSettingDto {
	id: string;
	txPrefix: string;
	txDateToken: PosDateToken;
	txSequenceDigit: number;
	txSeparator: string;
	txResetSchedule: PosResetSchedule;
	defaultWarehouseId?: string | null;
	defaultTaxPercentage: string;
	autoPrintReceipt: boolean;
	allowManualItemDiscount: boolean;
	updatedById?: string | null;
	createdAt: string;
	updatedAt: string;
	defaultWarehouse?: PosSettingWarehouseSummary | null;
	updatedBy?: PosSettingUserSummary | null;
}

export interface PosSettingForm {
	prefix: string;
	dateToken: PosDateToken;
	sequenceDigits: number;
	separator: string;
	resetSchedule: PosResetSchedule;
	warehouseId: string;
	taxPercentage: string;
	autoPrintReceipt: boolean;
	allowManualItemDiscount: boolean;
}

export interface UpdatePosSettingPayload {
	txPrefix?: string;
	txSequenceDigit?: number;
	txSeparator?: string;
	txDateToken?: PosDateToken;
	txResetSchedule?: PosResetSchedule;
	defaultWarehouseId?: string | null;
	defaultTaxPercentage?: string | number;
	autoPrintReceipt?: boolean;
	allowManualItemDiscount?: boolean;
}

export const DEFAULT_POS_SETTING_FORM: PosSettingForm = {
	prefix: 'ID',
	dateToken: 'YYMMDD',
	sequenceDigits: 5,
	separator: '-',
	resetSchedule: 'DAILY',
	warehouseId: '',
	taxPercentage: '11',
	autoPrintReceipt: true,
	allowManualItemDiscount: true
};

/** Normalizes the backend decimal-string tax value for display in the form. */
export function normalizeTaxPercentage(
	value: string | number | null | undefined
): string {
	if (value === null || value === undefined) {
		return DEFAULT_POS_SETTING_FORM.taxPercentage;
	}
	const raw = String(value).trim().replace(',', '.');
	if (raw.length === 0) return DEFAULT_POS_SETTING_FORM.taxPercentage;
	const numeric = Number(raw);
	if (!Number.isFinite(numeric)) return DEFAULT_POS_SETTING_FORM.taxPercentage;
	return String(numeric);
}

export function isValidTaxPercentage(value: string): boolean {
	const raw = value.trim();
	if (raw.length === 0) return false;
	const numeric = Number(raw);
	return Number.isFinite(numeric) && numeric >= 0 && numeric <= 100;
}

export function mapDtoToForm(dto: PosSettingDto): PosSettingForm {
	return {
		prefix: dto.txPrefix ?? DEFAULT_POS_SETTING_FORM.prefix,
		dateToken: dto.txDateToken ?? DEFAULT_POS_SETTING_FORM.dateToken,
		sequenceDigits:
			Number(dto.txSequenceDigit) || DEFAULT_POS_SETTING_FORM.sequenceDigits,
		separator: dto.txSeparator ?? '',
		resetSchedule: dto.txResetSchedule ?? DEFAULT_POS_SETTING_FORM.resetSchedule,
		warehouseId: dto.defaultWarehouseId ?? dto.defaultWarehouse?.id ?? '',
		taxPercentage: normalizeTaxPercentage(dto.defaultTaxPercentage),
		autoPrintReceipt: Boolean(dto.autoPrintReceipt),
		allowManualItemDiscount: Boolean(dto.allowManualItemDiscount)
	};
}

export function mapFormToPayload(form: PosSettingForm): UpdatePosSettingPayload {
	const prefix = form.prefix.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
	return {
		txPrefix: (prefix || DEFAULT_POS_SETTING_FORM.prefix).slice(0, 10),
		txSequenceDigit: Number(form.sequenceDigits),
		txSeparator: form.separator ?? '',
		txDateToken: form.dateToken,
		txResetSchedule: form.resetSchedule,
		defaultWarehouseId: form.warehouseId ? form.warehouseId : null,
		defaultTaxPercentage: form.taxPercentage.trim() || '0',
		autoPrintReceipt: form.autoPrintReceipt,
		allowManualItemDiscount: form.allowManualItemDiscount
	};
}

/**
 * POS cashier & transactions.
 *
 * Catalog, checkout receipt, and transaction history shapes mirrored from
 * `b-app/src/validations/pos-transaction.schema.ts`. Decimals arrive as
 * strings and are normalized by the helpers below.
 */

export type PosPaymentMethod = 'CASH' | 'QRIS';
export type PosTransactionStatus = 'COMPLETED' | 'VOIDED';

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

/** Converts a backend decimal string (or number) into a finite number. */
export function toNumber(decimal: string | number | null | undefined): number {
	if (decimal === null || decimal === undefined) return 0;
	if (typeof decimal === 'number') {
		return Number.isFinite(decimal) ? decimal : 0;
	}
	const raw = decimal.trim().replace(',', '.');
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
	return new Intl.NumberFormat('id-ID', {
		style: 'currency',
		currency: 'IDR',
		minimumFractionDigits: 0,
		maximumFractionDigits: 0
	}).format(numeric);
}


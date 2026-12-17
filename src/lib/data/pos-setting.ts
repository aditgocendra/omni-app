/**
 * POS settings API client.
 *
 * Mirrors the pattern used by `$lib/data/stock-opname.js`: a thin request helper
 * around the BFF proxy (`/api/v1/*`) plus payload mappers. No mock data and no
 * local persistence is involved here.
 */

export const POS_SETTINGS_API_BASE = "/api/v1/pos-settings";

export type PosDateToken = "NONE" | "YYMMDD" | "YYYYMMDD" | "YYMM" | "YYYYMM";
export type PosResetSchedule = "DAILY" | "MONTHLY" | "YEARLY" | "NEVER";

export const POS_DATE_TOKENS: PosDateToken[] = [
	"YYMMDD",
	"YYYYMMDD",
	"YYMM",
	"YYYYMM",
	"NONE",
];

export const POS_RESET_SCHEDULES: PosResetSchedule[] = [
	"DAILY",
	"MONTHLY",
	"YEARLY",
	"NEVER",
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
	prefix: "ID",
	dateToken: "YYMMDD",
	sequenceDigits: 5,
	separator: "-",
	resetSchedule: "DAILY",
	warehouseId: "",
	taxPercentage: "11",
	autoPrintReceipt: true,
	allowManualItemDiscount: true,
};

export class PosSettingServiceError extends Error {
	readonly status: number;

	constructor(message: string, status = 0) {
		super(message);
		this.name = "PosSettingServiceError";
		this.status = status;
	}
}

interface PosSettingEnvelope<T> {
	success: boolean;
	message?: string;
	data: T;
}

async function requestPosSetting<T>(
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
		response = await fetch(`${POS_SETTINGS_API_BASE}${path}`, {
			...init,
			headers,
		});
	} catch {
		throw new PosSettingServiceError(
			"Tidak dapat terhubung ke server POS. Periksa koneksi Anda.",
		);
	}

	const rawBody = await response.text();
	let payload: PosSettingEnvelope<T> | null = null;
	if (rawBody.trim().length > 0) {
		try {
			payload = JSON.parse(rawBody) as PosSettingEnvelope<T>;
		} catch {
			payload = null;
		}
	}

	if (!response.ok) {
		throw new PosSettingServiceError(
			payload?.message?.trim() ||
				`Permintaan pengaturan POS gagal (HTTP ${response.status}).`,
			response.status,
		);
	}

	if (!payload || payload.success !== true || payload.data === undefined) {
		throw new PosSettingServiceError(
			payload?.message?.trim() ||
				"Respons server pengaturan POS tidak valid.",
			response.status,
		);
	}

	return payload.data;
}

/** Normalizes the backend decimal-string tax value for display in the form. */
export function normalizeTaxPercentage(
	value: string | number | null | undefined,
): string {
	if (value === null || value === undefined) {
		return DEFAULT_POS_SETTING_FORM.taxPercentage;
	}
	const raw = String(value).trim().replace(",", ".");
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
		separator: dto.txSeparator ?? "",
		resetSchedule: dto.txResetSchedule ?? DEFAULT_POS_SETTING_FORM.resetSchedule,
		warehouseId: dto.defaultWarehouseId ?? dto.defaultWarehouse?.id ?? "",
		taxPercentage: normalizeTaxPercentage(dto.defaultTaxPercentage),
		autoPrintReceipt: Boolean(dto.autoPrintReceipt),
		allowManualItemDiscount: Boolean(dto.allowManualItemDiscount),
	};
}

export function mapFormToPayload(form: PosSettingForm): UpdatePosSettingPayload {
	const prefix = form.prefix.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
	return {
		txPrefix: (prefix || DEFAULT_POS_SETTING_FORM.prefix).slice(0, 10),
		txSequenceDigit: Number(form.sequenceDigits),
		txSeparator: form.separator ?? "",
		txDateToken: form.dateToken,
		txResetSchedule: form.resetSchedule,
		defaultWarehouseId: form.warehouseId ? form.warehouseId : null,
		defaultTaxPercentage: form.taxPercentage.trim() || "0",
		autoPrintReceipt: form.autoPrintReceipt,
		allowManualItemDiscount: form.allowManualItemDiscount,
	};
}

export async function getPosSettings(): Promise<PosSettingDto> {
	return requestPosSetting<PosSettingDto>("");
}

export async function updatePosSettings(
	payload: UpdatePosSettingPayload,
): Promise<PosSettingDto> {
	return requestPosSetting<PosSettingDto>("", {
		method: "PUT",
		body: JSON.stringify(payload),
	});
}

export async function resetPosSettings(): Promise<PosSettingDto> {
	return requestPosSetting<PosSettingDto>("/reset", {
		method: "POST",
		body: JSON.stringify({}),
	});
}



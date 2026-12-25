import type { RequestEvent } from '@sveltejs/kit';
import type {
	IntegrationOverviewResponse,
	MarketplaceAuthStatus,
	MarketplacePlatform,
	ShopeeAuthUrlResponse,
	StoreItem,
	SummaryItem,
	UpdateStoreSettingsBody
} from '#lib/contracts/integration.ts';
import { BAppError, bAppRequest } from '#lib/server/hono-client.ts';

const INTEGRATION_PATH = '/api/v1/integration';
const INVALID_RESPONSE_MESSAGE = 'Respons server integrasi tidak valid.';

const PLATFORM_VALUES: ReadonlySet<string> = new Set<string>([
	'SHOPEE',
	'TOKOPEDIA',
	'TIKTOK_SHOP',
	'LAZADA',
	'BLIBLI'
]);

const AUTH_STATUS_VALUES: ReadonlySet<string> = new Set<string>([
	'CONNECTED',
	'DISCONNECTED',
	'EXPIRED'
]);

function invalidResponseError(): BAppError {
	return new BAppError(502, INVALID_RESPONSE_MESSAGE);
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isUnknownArray(value: unknown): value is unknown[] {
	return Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
	return typeof value === 'string' && value.trim().length > 0;
}

function isString(value: unknown): value is string {
	return typeof value === 'string';
}

function isStringOrNull(value: unknown): value is string | null {
	return value === null || typeof value === 'string';
}

function isBoolean(value: unknown): value is boolean {
	return typeof value === 'boolean';
}

function isFiniteNumber(value: unknown): value is number {
	return typeof value === 'number' && Number.isFinite(value);
}

function isMarketplacePlatform(value: unknown): value is MarketplacePlatform {
	return typeof value === 'string' && PLATFORM_VALUES.has(value);
}

function isMarketplaceAuthStatus(value: unknown): value is MarketplaceAuthStatus {
	return typeof value === 'string' && AUTH_STATUS_VALUES.has(value);
}

function parseSummaryItem(value: unknown): SummaryItem | null {
	const record = isRecord(value) ? value : null;
	if (!record) {
		return null;
	}

	const platform = record.platform;
	if (!isMarketplacePlatform(platform)) {
		return null;
	}

	const activeCount = record.activeCount;
	if (!isFiniteNumber(activeCount)) {
		return null;
	}

	return { platform, activeCount };
}

function parseStoreItem(value: unknown): StoreItem | null {
	const record = isRecord(value) ? value : null;
	if (!record) {
		return null;
	}

	const id = record.id;
	const warehouseId = record.warehouseId;
	const warehouseName = record.warehouseName;
	const userId = record.userId;
	const adminName = record.adminName;
	const platform = record.platform;
	const externalShopId = record.externalShopId;
	const storeName = record.storeName;
	const storeUrl = record.storeUrl;
	const accountLabel = record.accountLabel;
	const status = record.status;
	const syncStock = record.syncStock;
	const syncOrders = record.syncOrders;
	const activeProductCount = record.activeProductCount;
	const lastSyncedAt = record.lastSyncedAt;
	const authExpiresAt = record.authExpiresAt;
	const lastError = record.lastError;

	if (
		!isNonEmptyString(id) ||
		!isNonEmptyString(warehouseId) ||
		!isString(warehouseName) ||
		!isStringOrNull(userId) ||
		!isStringOrNull(adminName) ||
		!isMarketplacePlatform(platform) ||
		!isNonEmptyString(externalShopId) ||
		!isString(storeName) ||
		!isStringOrNull(storeUrl) ||
		!isStringOrNull(accountLabel) ||
		!isMarketplaceAuthStatus(status) ||
		!isBoolean(syncStock) ||
		!isBoolean(syncOrders) ||
		!isFiniteNumber(activeProductCount) ||
		!isStringOrNull(lastSyncedAt) ||
		!isStringOrNull(authExpiresAt) ||
		!isStringOrNull(lastError)
	) {
		return null;
	}

	return {
		id,
		warehouseId,
		warehouseName,
		userId,
		adminName,
		platform,
		externalShopId,
		storeName,
		storeUrl,
		accountLabel,
		status,
		syncStock,
		syncOrders,
		activeProductCount,
		lastSyncedAt,
		authExpiresAt,
		lastError
	};
}

function parseIntegrationOverview(value: unknown): IntegrationOverviewResponse | null {
	const record = isRecord(value) ? value : null;
	if (!record) {
		return null;
	}

	const totalStores = record.totalStores;
	if (!isFiniteNumber(totalStores)) {
		return null;
	}

	const apiVersion = record.apiVersion;
	if (!isNonEmptyString(apiVersion)) {
		return null;
	}

	const rawSummary = record.summary;
	if (!isUnknownArray(rawSummary)) {
		return null;
	}
	const summary: SummaryItem[] = [];
	for (const entry of rawSummary) {
		const item = parseSummaryItem(entry);
		if (!item) {
			return null;
		}
		summary.push(item);
	}

	const rawStores = record.stores;
	if (!isUnknownArray(rawStores)) {
		return null;
	}
	const stores: StoreItem[] = [];
	for (const entry of rawStores) {
		const item = parseStoreItem(entry);
		if (!item) {
			return null;
		}
		stores.push(item);
	}

	return { summary, totalStores, apiVersion, stores };
}

function parseShopeeAuthUrl(value: unknown): ShopeeAuthUrlResponse | null {
	const record = isRecord(value) ? value : null;
	if (!record) {
		return null;
	}

	const authUrl = record.authUrl;
	if (!isNonEmptyString(authUrl)) {
		return null;
	}

	return { authUrl };
}

export async function getIntegrationOverview(
	event: RequestEvent
): Promise<IntegrationOverviewResponse> {
	const data = await bAppRequest<unknown>(event, INTEGRATION_PATH);
	const overview = parseIntegrationOverview(data);
	if (!overview) {
		throw invalidResponseError();
	}
	return overview;
}

export async function getShopeeAuthUrl(
	event: RequestEvent,
	params: { warehouseId: string; userId?: string | null }
): Promise<ShopeeAuthUrlResponse> {
	const warehouseId = params.warehouseId.trim();
	if (warehouseId.length === 0) {
		throw new BAppError(400, 'Parameter warehouseId wajib diisi.');
	}

	const searchParams = new URLSearchParams();
	searchParams.set('warehouseId', warehouseId);

	const rawUserId = params.userId;
	if (typeof rawUserId === 'string') {
		const userId = rawUserId.trim();
		if (userId.length > 0) {
			searchParams.set('userId', userId);
		}
	}

	const data = await bAppRequest<unknown>(
		event,
		`${INTEGRATION_PATH}/shopee/auth-url?${searchParams.toString()}`
	);
	const parsed = parseShopeeAuthUrl(data);
	if (!parsed) {
		throw invalidResponseError();
	}
	return parsed;
}

export async function resyncStore(event: RequestEvent, id: string): Promise<StoreItem> {
	const data = await bAppRequest<unknown>(
		event,
		`${INTEGRATION_PATH}/${encodeURIComponent(id)}/resync`,
		{ method: 'POST' }
	);
	const store = parseStoreItem(data);
	if (!store) {
		throw invalidResponseError();
	}
	return store;
}

export async function updateStoreSettings(
	event: RequestEvent,
	id: string,
	body: UpdateStoreSettingsBody
): Promise<StoreItem> {
	const data = await bAppRequest<unknown>(
		event,
		`${INTEGRATION_PATH}/${encodeURIComponent(id)}`,
		{
			method: 'PATCH',
			body: JSON.stringify(body)
		}
	);
	const store = parseStoreItem(data);
	if (!store) {
		throw invalidResponseError();
	}
	return store;
}

export async function disconnectStore(event: RequestEvent, id: string): Promise<StoreItem> {
	const data = await bAppRequest<unknown>(
		event,
		`${INTEGRATION_PATH}/${encodeURIComponent(id)}/disconnect`,
		{ method: 'POST' }
	);
	const store = parseStoreItem(data);
	if (!store) {
		throw invalidResponseError();
	}
	return store;
}

/**
 * Marketplace integration contracts.
 *
 * Public payload shapes shared by the server integration service and the UI.
 */

export type MarketplacePlatform =
	| 'SHOPEE'
	| 'TOKOPEDIA'
	| 'TIKTOK_SHOP'
	| 'LAZADA'
	| 'BLIBLI';

export type MarketplaceAuthStatus = 'CONNECTED' | 'DISCONNECTED' | 'EXPIRED';

export interface SummaryItem {
	platform: MarketplacePlatform;
	activeCount: number;
}

export interface StoreItem {
	id: string;
	warehouseId: string;
	warehouseName: string;
	userId: string | null;
	adminName: string | null;
	platform: MarketplacePlatform;
	externalShopId: string;
	storeName: string;
	storeUrl: string | null;
	accountLabel: string | null;
	status: MarketplaceAuthStatus;
	syncStock: boolean;
	syncOrders: boolean;
	activeProductCount: number;
	lastSyncedAt: string | null;
	authExpiresAt: string | null;
	lastError: string | null;
}

export interface IntegrationOverviewResponse {
	summary: SummaryItem[];
	totalStores: number;
	apiVersion: string;
	stores: StoreItem[];
}

export interface ShopeeAuthUrlResponse {
	authUrl: string;
}

export interface UpdateStoreSettingsBody {
	syncStock?: boolean;
	syncOrders?: boolean;
	accountLabel?: string | null;
	userId?: string | null;
}

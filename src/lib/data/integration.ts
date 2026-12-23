/**
 * Marketplace integration API client.
 *
 * Mirrors the pattern used by `$lib/data/pos-setting.ts`: a thin request helper
 * around the BFF proxy (`/api/v1/*`) plus typed payloads. Auth is carried by the
 * same-origin session cookie, so no token header is set here.
 */

export const INTEGRATIONS_API_BASE = "/api/v1/integration";

export type MarketplacePlatform =
  | "SHOPEE"
  | "TOKOPEDIA"
  | "TIKTOK_SHOP"
  | "LAZADA"
  | "BLIBLI";

export type MarketplaceAuthStatus = "CONNECTED" | "DISCONNECTED" | "EXPIRED";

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

export class IntegrationServiceError extends Error {
  readonly status: number;

  constructor(message: string, status = 0) {
    super(message);
    this.name = "IntegrationServiceError";
    this.status = status;
  }
}

interface IntegrationEnvelope<T> {
  success: boolean;
  message?: string;
  data: T;
}

async function requestIntegration<T>(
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
    response = await fetch(`${INTEGRATIONS_API_BASE}${path}`, {
      ...init,
      headers,
    });
  } catch {
    throw new IntegrationServiceError(
      "Tidak dapat terhubung ke server integrasi. Periksa koneksi Anda.",
    );
  }

  const rawBody = await response.text();
  let payload: IntegrationEnvelope<T> | null = null;
  if (rawBody.trim().length > 0) {
    try {
      payload = JSON.parse(rawBody) as IntegrationEnvelope<T>;
    } catch {
      payload = null;
    }
  }

  if (!response.ok) {
    throw new IntegrationServiceError(
      payload?.message?.trim() ||
        `Permintaan integrasi gagal (HTTP ${response.status}).`,
      response.status,
    );
  }

  if (!payload || payload.success !== true || payload.data === undefined) {
    throw new IntegrationServiceError(
      payload?.message?.trim() || "Respons server integrasi tidak valid.",
      response.status,
    );
  }

  return payload.data;
}

export async function getIntegrationOverview(): Promise<IntegrationOverviewResponse> {
  return requestIntegration<IntegrationOverviewResponse>("");
}

export async function getShopeeAuthUrl(
  warehouseId: string,
  userId?: string | null,
): Promise<ShopeeAuthUrlResponse> {
  const params = new URLSearchParams();
  params.set("warehouseId", warehouseId);
  if (userId !== null && userId !== undefined) {
    params.set("userId", userId);
  }
  return requestIntegration<ShopeeAuthUrlResponse>(
    `/shopee/auth-url?${params.toString()}`,
  );
}

export async function resyncStore(id: string): Promise<StoreItem> {
  return requestIntegration<StoreItem>(`/${id}/resync`, {
    method: "POST",
  });
}

export async function updateStoreSettings(
  id: string,
  body: UpdateStoreSettingsBody,
): Promise<StoreItem> {
  return requestIntegration<StoreItem>(`/${id}`, {
    method: "PATCH",
    body: JSON.stringify(body),
  });
}

export async function disconnectStore(id: string): Promise<StoreItem> {
  return requestIntegration<StoreItem>(`/${id}/disconnect`, {
    method: "POST",
  });
}

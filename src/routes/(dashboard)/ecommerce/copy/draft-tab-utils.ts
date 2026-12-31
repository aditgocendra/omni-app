import type { CopyChannel, DecimalValue, SourceOption } from '#lib/types/product-copy.ts';

export type DraftToastOptions = {
  href?: string;
  label?: string;
  tone?: 'success' | 'error' | 'info';
};

const IDR_FORMATTER = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0,
});

const UNSUPPORTED_TARGET_CHANNELS: readonly CopyChannel[] = ['TOKOPEDIA', 'TIKTOK_SHOP'];

export function formatIdrPrice(value: DecimalValue | null): string {
  if (value === null) return '-';
  const trimmed = typeof value === 'string' ? value.trim() : value;
  if (trimmed === '') return '-';
  const parsed = typeof trimmed === 'number' ? trimmed : Number(trimmed);
  return Number.isFinite(parsed) ? IDR_FORMATTER.format(parsed) : '-';
}

export function isUnsupportedTargetChannel(channel: CopyChannel): boolean {
  return UNSUPPORTED_TARGET_CHANNELS.includes(channel);
}

export function buildStoreNameMap(sources: SourceOption[]): Record<string, string> {
  const map: Record<string, string> = {};
  for (const opt of sources) {
    if (opt.channel === 'INTERNAL') {
      if (opt.warehouseId) {
        map[`wh:${opt.warehouseId}`] = opt.storeName;
      }
    } else if (opt.storeId) {
      map[opt.storeId] = opt.storeName;
    }
  }
  return map;
}

export function resolveSideLabel(
  channel: CopyChannel,
  storeId: string | null,
  warehouseId: string | null,
  storeNameMap: Record<string, string>,
): string {
  if (channel === 'INTERNAL') {
    const warehouseName = warehouseId ? storeNameMap[`wh:${warehouseId}`] : undefined;
    return warehouseName ?? 'Catalog Internal';
  }
  const storeName = storeId ? storeNameMap[storeId] : undefined;
  return storeName ? `${storeName} (${channel})` : channel;
}

export function buildDraftsQuery(params: {
  page: number;
  limit: number;
  status: 'ALL' | 'READY' | 'INCOMPLETE';
  search: string;
}): string {
  const query = new URLSearchParams();
  if (params.status !== 'ALL') query.set('status', params.status);
  const trimmedSearch = params.search.trim();
  if (trimmedSearch.length > 0) query.set('search', trimmedSearch);
  query.set('page', String(params.page));
  query.set('limit', String(params.limit));
  return query.toString();
}

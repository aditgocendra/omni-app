import type {
  CopyChannel,
  DecimalValue,
  Pagination,
  SourceOption,
  SourceProductItem,
} from '#lib/types/product-copy.ts';

export type CopySelectionItem = {
  externalId: string;
  title: string;
  sku: string | null;
  sourceWarehouseId?: string | null;
};

export const DEFAULT_SOURCE_LIMIT = 10;

export const EMPTY_PAGINATION: Pagination = {
  page: 1,
  limit: DEFAULT_SOURCE_LIMIT,
  total: 0,
  nextCursor: null,
  hasMore: false,
};

const IDR_FORMATTER = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0,
});

function isInternalChannel(channel: CopyChannel): boolean {
  return channel === 'INTERNAL';
}

export function optionKey(option: SourceOption): string {
  return `${option.channel}::${option.storeId ?? ''}::${option.warehouseId ?? ''}`;
}

export function pickDefaultSourceKey(list: SourceOption[]): string {
  const preferred = list.find((option) => isInternalChannel(option.channel));
  const selected = preferred ?? list[0];
  return selected ? optionKey(selected) : '';
}

export function channelBadgeLabel(option: SourceOption): string {
  return isInternalChannel(option.channel)
    ? `${option.storeName} (Internal)`
    : `${option.storeName} (${option.channel})`;
}

function toPriceNumber(value: DecimalValue | null): number | null {
  if (value === null) return null;
  if (typeof value === 'string' && value.trim() === '') return null;
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export function formatPriceRange(
  min: DecimalValue | null,
  max: DecimalValue | null,
): string {
  const minValue = toPriceNumber(min);
  const maxValue = toPriceNumber(max);
  if (minValue !== null && maxValue !== null) {
    if (minValue === maxValue) return IDR_FORMATTER.format(minValue);
    return `${IDR_FORMATTER.format(minValue)} - ${IDR_FORMATTER.format(maxValue)}`;
  }
  const single = minValue ?? maxValue;
  return single === null ? '-' : IDR_FORMATTER.format(single);
}

export function buildSourceProductsQuery(
  source: SourceOption,
  search: string,
  page: number,
  limit: number,
): string {
  const params = new URLSearchParams();
  params.set('sourceType', source.channel);
  if (isInternalChannel(source.channel)) {
    if (source.warehouseId) params.set('warehouseId', source.warehouseId);
  } else if (source.storeId) {
    params.set('storeId', source.storeId);
  }
  const trimmedSearch = search.trim();
  if (trimmedSearch.length > 0) params.set('search', trimmedSearch);
  params.set('page', String(page));
  params.set('limit', String(limit));
  return params.toString();
}

export function toCopySelectionItems(
  list: SourceProductItem[],
  source: SourceOption,
): CopySelectionItem[] {
  const warehouseId =
    isInternalChannel(source.channel) && source.warehouseId ? source.warehouseId : null;
  return list.map((item) => {
    const selection: CopySelectionItem = {
      externalId: item.id,
      title: item.name,
      sku: item.sku,
    };
    return warehouseId ? { ...selection, sourceWarehouseId: warehouseId } : selection;
  });
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

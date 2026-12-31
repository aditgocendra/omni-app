import type {
	CopyChannel,
	CopyDraftStatus,
	CopyItemStatus,
	CreateDraftItem,
	CreateDraftsBody,
	DraftVariantInput,
	GetSourceProductDetailQuery,
	ListCopiedQuery,
	ListDraftsQuery,
	ListSourceProductsQuery,
	PublishConflictPolicy,
	PublishDraftsBody,
	RetryCopiedItemBody,
	UpdateDraftBody
} from '#lib/server/services/product-copy.service.ts';
import {
	isRecord,
	isUuid,
	parseJson,
	toFiniteNumber,
	toPositiveInteger,
	toTrimmedString
} from './helpers.ts';

const COPY_CHANNEL_VALUES: ReadonlySet<string> = new Set<string>([
	'INTERNAL',
	'SHOPEE',
	'TOKOPEDIA',
	'TIKTOK_SHOP'
]);

const COPY_DRAFT_STATUS_VALUES: ReadonlySet<string> = new Set<string>(['READY', 'INCOMPLETE']);

const COPY_ITEM_STATUS_VALUES: ReadonlySet<string> = new Set<string>([
	'QUEUED',
	'PROCESSING',
	'SUCCESS',
	'FAILED'
]);

const PUBLISH_CONFLICT_POLICY_VALUES: ReadonlySet<string> = new Set<string>(['FAIL', 'SKIP']);

export type ParseResult<T> = { ok: true; data: T } | { ok: false; message: string };

function ok<T>(data: T): ParseResult<T> {
	return { ok: true, data };
}

function fail<T>(message: string): ParseResult<T> {
	return { ok: false, message };
}

function isCopyChannel(value: string): value is CopyChannel {
	return COPY_CHANNEL_VALUES.has(value);
}

function isCopyDraftStatus(value: string): value is CopyDraftStatus {
	return COPY_DRAFT_STATUS_VALUES.has(value);
}

function isCopyItemStatus(value: string): value is CopyItemStatus {
	return COPY_ITEM_STATUS_VALUES.has(value);
}

function isPublishConflictPolicy(value: string): value is PublishConflictPolicy {
	return PUBLISH_CONFLICT_POLICY_VALUES.has(value);
}

function readBodyRecord(input: unknown): Record<string, unknown> | null {
	if (typeof input === 'string') {
		const parsed = parseJson(input);
		return isRecord(parsed) ? parsed : null;
	}
	if (isRecord(input)) {
		return input;
	}
	return null;
}

function parsePaginationParams(
	params: URLSearchParams
): ParseResult<{ page: number; limit: number }> {
	let page = 1;
	const rawPage = toTrimmedString(params.get('page'));
	if (rawPage !== null) {
		const parsedPage = toPositiveInteger(rawPage);
		if (parsedPage === null) {
			return fail('Parameter page harus berupa bilangan bulat positif.');
		}
		page = parsedPage;
	}

	let limit = 20;
	const rawLimit = toTrimmedString(params.get('limit'));
	if (rawLimit !== null) {
		const parsedLimit = toPositiveInteger(rawLimit);
		if (parsedLimit === null || parsedLimit > 50) {
			return fail('Parameter limit harus berupa bilangan bulat 1 sampai 50.');
		}
		limit = parsedLimit;
	}

	return ok({ page, limit });
}

type SourceScope = {
	sourceType: CopyChannel;
	storeId?: string;
	warehouseId?: string;
};

function parseSourceScope(params: URLSearchParams): ParseResult<GetSourceProductDetailQuery> {
	const rawSourceType = toTrimmedString(params.get('sourceType'));
	if (rawSourceType === null) {
		return fail('Parameter sourceType wajib diisi.');
	}
	if (!isCopyChannel(rawSourceType)) {
		return fail('Parameter sourceType tidak valid.');
	}

	const storeId = toTrimmedString(params.get('storeId'));
	const warehouseId = toTrimmedString(params.get('warehouseId'));

	if (rawSourceType === 'INTERNAL') {
		if (storeId !== null) {
			return fail('storeId tidak diizinkan untuk sourceType INTERNAL.');
		}
		const scope: SourceScope = { sourceType: rawSourceType };
		if (warehouseId !== null) {
			if (!isUuid(warehouseId)) {
				return fail('Parameter warehouseId harus berupa UUID yang valid.');
			}
			scope.warehouseId = warehouseId;
		}
		return ok(scope);
	}

	if (storeId === null) {
		return fail('storeId wajib diisi untuk sourceType marketplace.');
	}
	if (warehouseId !== null) {
		return fail('warehouseId tidak diizinkan untuk sourceType marketplace.');
	}

	return ok({ sourceType: rawSourceType, storeId });
}

// --- Query validators ---

export function parseListSourceProductsQuery(
	params: URLSearchParams
): ParseResult<ListSourceProductsQuery> {
	const scopeResult = parseSourceScope(params);
	if (!scopeResult.ok) {
		return fail(scopeResult.message);
	}

	const paginationResult = parsePaginationParams(params);
	if (!paginationResult.ok) {
		return fail(paginationResult.message);
	}

	const query: ListSourceProductsQuery = {
		sourceType: scopeResult.data.sourceType,
		page: paginationResult.data.page,
		limit: paginationResult.data.limit
	};
	if (scopeResult.data.storeId !== undefined) {
		query.storeId = scopeResult.data.storeId;
	}
	if (scopeResult.data.warehouseId !== undefined) {
		query.warehouseId = scopeResult.data.warehouseId;
	}

	const search = toTrimmedString(params.get('search'));
	if (search !== null) {
		query.search = search;
	}

	const status = toTrimmedString(params.get('status'));
	if (status !== null) {
		query.status = status;
	}

	const cursor = toTrimmedString(params.get('cursor'));
	if (cursor !== null) {
		query.cursor = cursor;
	}

	return ok(query);
}

export function parseGetSourceProductDetailQuery(
	params: URLSearchParams
): ParseResult<GetSourceProductDetailQuery> {
	return parseSourceScope(params);
}

export function parseShopeeStoreQuery(params: URLSearchParams): ParseResult<{ storeId: string }> {
	const storeId = toTrimmedString(params.get('storeId'));
	if (storeId === null) {
		return fail('Parameter storeId wajib diisi.');
	}
	if (!isUuid(storeId)) {
		return fail('Parameter storeId harus berupa UUID yang valid.');
	}
	return ok({ storeId });
}

function parseBoundedQueryInteger(
	raw: string | null,
	fallback: number,
	min: number,
	max?: number
): number | null {
	if (raw === null) {
		return fallback;
	}
	const parsed = toFiniteNumber(raw);
	if (parsed === null) {
		return null;
	}
	const integer = min > 0 ? toPositiveSafeInteger(parsed) : toNonNegativeSafeInteger(parsed);
	if (integer === null || integer < min) {
		return null;
	}
	if (max !== undefined && integer > max) {
		return null;
	}
	return integer;
}

export function parseShopeeAttributesQuery(
	searchParams: URLSearchParams
): ParseResult<{ storeId: string; categoryId: number }> {
	const store = parseShopeeStoreQuery(searchParams);
	if (!store.ok) {
		return fail(store.message);
	}

	const categoryId = toPositiveSafeInteger(
		toFiniteNumber(searchParams.get('categoryId'))
	);
	if (categoryId === null) {
		return fail('Parameter categoryId harus berupa bilangan bulat positif.');
	}

	return ok({ storeId: store.data.storeId, categoryId });
}

export function parseShopeeBrandsQuery(searchParams: URLSearchParams): ParseResult<{
	storeId: string;
	categoryId: number;
	search?: string;
	offset: number;
	pageSize: number;
}> {
	const store = parseShopeeStoreQuery(searchParams);
	if (!store.ok) {
		return fail(store.message);
	}

	const categoryId = toPositiveSafeInteger(
		toFiniteNumber(searchParams.get('categoryId'))
	);
	if (categoryId === null) {
		return fail('Parameter categoryId harus berupa bilangan bulat positif.');
	}

	const offset = parseBoundedQueryInteger(searchParams.get('offset'), 0, 0);
	if (offset === null) {
		return fail('Parameter offset harus berupa bilangan bulat tidak negatif.');
	}

	const pageSize = parseBoundedQueryInteger(searchParams.get('pageSize'), 50, 1, 100);
	if (pageSize === null) {
		return fail('Parameter pageSize harus berupa bilangan bulat antara 1 sampai 100.');
	}

	const search = toTrimmedString(searchParams.get('search'));
	const data: {
		storeId: string;
		categoryId: number;
		search?: string;
		offset: number;
		pageSize: number;
	} = {
		storeId: store.data.storeId,
		categoryId,
		offset,
		pageSize
	};
	if (search !== null) {
		data.search = search;
	}

	return ok(data);
}

export function parseShopeeAttributeValuesQuery(
	searchParams: URLSearchParams
): ParseResult<{
	storeId: string;
	attributeId: number;
	search?: string;
	cursor: number;
	limit: number;
}> {
	const store = parseShopeeStoreQuery(searchParams);
	if (!store.ok) {
		return fail(store.message);
	}

	const attributeId = toPositiveSafeInteger(
		toFiniteNumber(searchParams.get('attributeId'))
	);
	if (attributeId === null) {
		return fail('Parameter attributeId harus berupa bilangan bulat positif.');
	}

	const cursor = parseBoundedQueryInteger(searchParams.get('cursor'), 0, 0);
	if (cursor === null) {
		return fail('Parameter cursor harus berupa bilangan bulat tidak negatif.');
	}

	const limit = parseBoundedQueryInteger(searchParams.get('limit'), 50, 1, 100);
	if (limit === null) {
		return fail('Parameter limit harus berupa bilangan bulat antara 1 sampai 100.');
	}

	const search = toTrimmedString(searchParams.get('search'));
	const data: {
		storeId: string;
		attributeId: number;
		search?: string;
		cursor: number;
		limit: number;
	} = {
		storeId: store.data.storeId,
		attributeId,
		cursor,
		limit
	};
	if (search !== null) {
		data.search = search;
	}

	return ok(data);
}

export function parseListDraftsQuery(params: URLSearchParams): ParseResult<ListDraftsQuery> {
	const paginationResult = parsePaginationParams(params);
	if (!paginationResult.ok) {
		return fail(paginationResult.message);
	}

	const query: ListDraftsQuery = {
		page: paginationResult.data.page,
		limit: paginationResult.data.limit
	};

	const rawStatus = toTrimmedString(params.get('status'));
	if (rawStatus !== null) {
		if (!isCopyDraftStatus(rawStatus)) {
			return fail('Parameter status tidak valid.');
		}
		query.status = rawStatus;
	}

	const rawSourceType = toTrimmedString(params.get('sourceType'));
	if (rawSourceType !== null) {
		if (!isCopyChannel(rawSourceType)) {
			return fail('Parameter sourceType tidak valid.');
		}
		query.sourceType = rawSourceType;
	}

	const rawTargetChannel = toTrimmedString(params.get('targetChannel'));
	if (rawTargetChannel !== null) {
		if (!isCopyChannel(rawTargetChannel)) {
			return fail('Parameter targetChannel tidak valid.');
		}
		query.targetChannel = rawTargetChannel;
	}

	const sourceStoreId = toTrimmedString(params.get('sourceStoreId'));
	if (sourceStoreId !== null) {
		query.sourceStoreId = sourceStoreId;
	}

	const targetStoreId = toTrimmedString(params.get('targetStoreId'));
	if (targetStoreId !== null) {
		query.targetStoreId = targetStoreId;
	}

	const search = toTrimmedString(params.get('search'));
	if (search !== null) {
		query.search = search;
	}

	return ok(query);
}

export function parseListCopiedItemsQuery(params: URLSearchParams): ParseResult<ListCopiedQuery> {
	const paginationResult = parsePaginationParams(params);
	if (!paginationResult.ok) {
		return fail(paginationResult.message);
	}

	const query: ListCopiedQuery = {
		page: paginationResult.data.page,
		limit: paginationResult.data.limit
	};

	const rawStatus = toTrimmedString(params.get('status'));
	if (rawStatus !== null) {
		if (!isCopyItemStatus(rawStatus)) {
			return fail('Parameter status tidak valid.');
		}
		query.status = rawStatus;
	}

	const rawSourceType = toTrimmedString(params.get('sourceType'));
	if (rawSourceType !== null) {
		if (!isCopyChannel(rawSourceType)) {
			return fail('Parameter sourceType tidak valid.');
		}
		query.sourceType = rawSourceType;
	}

	const rawTargetChannel = toTrimmedString(params.get('targetChannel'));
	if (rawTargetChannel !== null) {
		if (!isCopyChannel(rawTargetChannel)) {
			return fail('Parameter targetChannel tidak valid.');
		}
		query.targetChannel = rawTargetChannel;
	}

	const targetStoreId = toTrimmedString(params.get('targetStoreId'));
	if (targetStoreId !== null) {
		query.targetStoreId = targetStoreId;
	}

	const search = toTrimmedString(params.get('search'));
	if (search !== null) {
		query.search = search;
	}

	return ok(query);
}

// --- Field value helpers ---

function toNonNegativeNumber(value: unknown): number | null {
	const parsed = toFiniteNumber(value);
	if (parsed === null || parsed < 0) {
		return null;
	}
	return parsed;
}

function toNonNegativeInteger(value: unknown): number | null {
	const parsed = toFiniteNumber(value);
	if (parsed === null || !Number.isInteger(parsed) || parsed < 0) {
		return null;
	}
	return parsed;
}

function parseRequiredText(value: unknown, message: string): ParseResult<string> {
	const trimmed = toTrimmedString(value);
	if (trimmed === null) {
		return fail(message);
	}
	return ok(trimmed);
}

function parseRequiredNumber(value: unknown, message: string): ParseResult<number> {
	const parsed = toNonNegativeNumber(value);
	if (parsed === null) {
		return fail(message);
	}
	return ok(parsed);
}

function parseRequiredInteger(value: unknown, message: string): ParseResult<number> {
	const parsed = toNonNegativeInteger(value);
	if (parsed === null) {
		return fail(message);
	}
	return ok(parsed);
}

function parseNullableText(value: unknown, message: string): ParseResult<string | null> {
	if (value === null) {
		return ok(null);
	}
	if (typeof value !== 'string') {
		return fail(message);
	}
	return ok(value.trim());
}

function parseNullableTextChoice(value: unknown, message: string): ParseResult<string | null> {
	if (value === null) {
		return ok(null);
	}
	if (typeof value !== 'string') {
		return fail(message);
	}
	const trimmed = value.trim();
	return ok(trimmed.length === 0 ? null : trimmed);
}

function parseOptionalTextChoice(value: unknown, message: string): ParseResult<string | undefined> {
	if (value === undefined || value === null) {
		return ok(undefined);
	}
	if (typeof value !== 'string') {
		return fail(message);
	}
	const trimmed = value.trim();
	return ok(trimmed.length === 0 ? undefined : trimmed);
}

function parseOptionalUuidChoice(value: unknown, message: string): ParseResult<string | undefined> {
	if (value === undefined || value === null) {
		return ok(undefined);
	}
	if (typeof value !== 'string') {
		return fail(message);
	}
	const trimmed = value.trim();
	if (trimmed.length === 0) {
		return ok(undefined);
	}
	if (!isUuid(trimmed)) {
		return fail(message);
	}
	return ok(trimmed);
}

function parseNullableNumber(value: unknown, message: string): ParseResult<number | null> {
	if (value === null) {
		return ok(null);
	}
	if (typeof value === 'string' && value.trim().length === 0) {
		return ok(null);
	}
	return parseRequiredNumber(value, message);
}

function parseNullableInteger(value: unknown, message: string): ParseResult<number | null> {
	if (value === null) {
		return ok(null);
	}
	if (typeof value === 'string' && value.trim().length === 0) {
		return ok(null);
	}
	return parseRequiredInteger(value, message);
}

function parseStringArray(value: unknown, message: string): ParseResult<string[]> {
	if (!Array.isArray(value)) {
		return fail(message);
	}
	const items: string[] = [];
	for (const entry of value) {
		if (typeof entry !== 'string') {
			return fail(message);
		}
		items.push(entry);
	}
	return ok(items);
}


// --- Shopee channel attributes (exact contract) ---

export type ShopeeLogisticInfo = {
	logisticId: number;
	enabled: boolean;
};

export type ShopeeBrandAttribute = {
	brandId: number;
	originalBrandName: string;
};

export type ShopeeVariationOption = {
	variationOptionName: string;
	variationOptionId?: number;
	imageId?: string;
};

export type ShopeeVariationTier = {
	variationId: number;
	variationName?: string;
	variationGroupId?: number;
	options: ShopeeVariationOption[];
};

export type ShopeeAttributeValueInput = {
	valueId: number;
	originalValueName?: string | null;
	valueUnit?: string | null;
};

export type ShopeeAttributeInput = {
	attributeId: number;
	attributeValueList: ShopeeAttributeValueInput[];
};

export type ShopeeDimensionInput = {
	packageLengthCm: number;
	packageWidthCm: number;
	packageHeightCm: number;
};

export type ShopeeWholesaleInput = {
	minCount: number;
	maxCount: number;
	unitPrice: number;
};

export type ShopeePreOrderInput = {
	isPreOrder: boolean;
	daysToShip?: number | null;
};

export type ShopeeChannelAttributes = {
	categoryId: number;
	logisticInfo: ShopeeLogisticInfo[];
	brand?: ShopeeBrandAttribute;
	tierVariations?: ShopeeVariationTier[];
	variantTierIndexes?: number[][];
	attributeList?: ShopeeAttributeInput[];
	dimension?: ShopeeDimensionInput;
	minPurchaseLimit?: number;
	wholesale?: ShopeeWholesaleInput[];
	preOrder?: ShopeePreOrderInput;
	condition?: 'NEW' | 'USED';
	itemDangerous?: 0 | 1;
	variantDimensions?: Array<ShopeeDimensionInput | null>;
};

export type ShopeeChannelAttributesOptions = {
	// When provided, `variantTierIndexes` must match the draft variant count.
	variantCount?: number;
};

function toPositiveSafeInteger(value: unknown): number | null {
	if (typeof value !== 'number' || !Number.isSafeInteger(value) || value <= 0) {
		return null;
	}
	return value;
}

function toNonNegativeSafeInteger(value: unknown): number | null {
	if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) {
		return null;
	}
	return value;
}

function parseShopeeDimension(
	value: unknown,
	prefix: string
): ParseResult<ShopeeDimensionInput> {
	if (!isRecord(value)) {
		return fail(`${prefix}harus berupa objek.`);
	}

	const packageLengthCm = toFiniteNumber(value.packageLengthCm);
	if (packageLengthCm === null || packageLengthCm <= 0) {
		return fail(`${prefix}packageLengthCm harus berupa angka lebih dari 0.`);
	}

	const packageWidthCm = toFiniteNumber(value.packageWidthCm);
	if (packageWidthCm === null || packageWidthCm <= 0) {
		return fail(`${prefix}packageWidthCm harus berupa angka lebih dari 0.`);
	}

	const packageHeightCm = toFiniteNumber(value.packageHeightCm);
	if (packageHeightCm === null || packageHeightCm <= 0) {
		return fail(`${prefix}packageHeightCm harus berupa angka lebih dari 0.`);
	}

	return ok({ packageLengthCm, packageWidthCm, packageHeightCm });
}

function parseShopeeTierOption(
	value: unknown,
	prefix: string
): ParseResult<ShopeeVariationOption> {
	if (!isRecord(value)) {
		return fail(`${prefix}opsi tier harus berupa objek.`);
	}

	const variationOptionName = toTrimmedString(value.variationOptionName);
	if (variationOptionName === null) {
		return fail(`${prefix}variationOptionName wajib diisi.`);
	}

	const option: ShopeeVariationOption = { variationOptionName };

	if (value.variationOptionId !== undefined) {
		const variationOptionId = toPositiveSafeInteger(value.variationOptionId);
		if (variationOptionId === null) {
			return fail(`${prefix}variationOptionId harus berupa bilangan bulat positif.`);
		}
		option.variationOptionId = variationOptionId;
	}

	if (value.imageId !== undefined) {
		const imageId = toTrimmedString(value.imageId);
		if (imageId === null) {
			return fail(`${prefix}imageId wajib diisi.`);
		}
		option.imageId = imageId;
	}

	return ok(option);
}

function parseShopeeTier(value: unknown, prefix: string): ParseResult<ShopeeVariationTier> {
	if (!isRecord(value)) {
		return fail(`${prefix}tier harus berupa objek.`);
	}

	const variationId = toPositiveSafeInteger(value.variationId);
	if (variationId === null) {
		return fail(`${prefix}variationId harus berupa bilangan bulat positif.`);
	}

	const tier: ShopeeVariationTier = { variationId, options: [] };

	if (value.variationName !== undefined) {
		const variationName = toTrimmedString(value.variationName);
		if (variationName === null) {
			return fail(`${prefix}variationName wajib diisi.`);
		}
		tier.variationName = variationName;
	}

	if (value.variationGroupId !== undefined) {
		const variationGroupId = toNonNegativeSafeInteger(value.variationGroupId);
		if (variationGroupId === null) {
			return fail(`${prefix}variationGroupId harus berupa bilangan bulat tidak negatif.`);
		}
		tier.variationGroupId = variationGroupId;
	}

	const rawOptions = value.options;
	if (!Array.isArray(rawOptions) || rawOptions.length === 0) {
		return fail(`${prefix}options wajib berisi minimal 1 opsi.`);
	}

	const options: ShopeeVariationOption[] = [];
	for (const rawOption of rawOptions) {
		const option = parseShopeeTierOption(rawOption, prefix);
		if (!option.ok) {
			return fail(option.message);
		}
		options.push(option.data);
	}
	tier.options = options;

	return ok(tier);
}

export function parseShopeeChannelAttributes(
	value: unknown,
	options: ShopeeChannelAttributesOptions = {}
): ParseResult<ShopeeChannelAttributes> {
	if (!isRecord(value)) {
		return fail('channelAttributes wajib berupa objek.');
	}

	const categoryId = toPositiveSafeInteger(value.categoryId);
	if (categoryId === null) {
		return fail('categoryId harus berupa bilangan bulat positif.');
	}

	const rawLogisticInfo = value.logisticInfo;
	if (!Array.isArray(rawLogisticInfo) || rawLogisticInfo.length === 0) {
		return fail('logisticInfo wajib berisi minimal 1 layanan pengiriman.');
	}

	const logisticInfo: ShopeeLogisticInfo[] = [];
	for (const rawEntry of rawLogisticInfo) {
		if (!isRecord(rawEntry)) {
			return fail('Setiap logisticInfo harus berupa objek.');
		}
		const logisticId = toPositiveSafeInteger(rawEntry.logisticId);
		if (logisticId === null) {
			return fail('logisticId harus berupa bilangan bulat positif.');
		}
		const enabled = rawEntry.enabled;
		if (typeof enabled !== 'boolean') {
			return fail('enabled pada logisticInfo harus berupa boolean.');
		}
		logisticInfo.push({ logisticId, enabled });
	}

	const attributes: ShopeeChannelAttributes = { categoryId, logisticInfo };

	if (value.brand !== undefined) {
		if (!isRecord(value.brand)) {
			return fail('brand harus berupa objek.');
		}
		const brandId = toNonNegativeSafeInteger(value.brand.brandId);
		if (brandId === null) {
			return fail('brandId harus berupa bilangan bulat tidak negatif.');
		}
		const originalBrandName = toTrimmedString(value.brand.originalBrandName);
		if (originalBrandName === null) {
			return fail('originalBrandName wajib diisi.');
		}
		attributes.brand = { brandId, originalBrandName };
	}

	let tierVariations: ShopeeVariationTier[] | undefined;
	if (value.tierVariations !== undefined) {
		const rawTiers = value.tierVariations;
		if (!Array.isArray(rawTiers) || rawTiers.length === 0) {
			return fail('tierVariations wajib berisi 1 sampai 2 tier.');
		}
		if (rawTiers.length > 2) {
			return fail('tierVariations maksimal 2 tier.');
		}
		const tiers: ShopeeVariationTier[] = [];
		for (let index = 0; index < rawTiers.length; index += 1) {
			const tier = parseShopeeTier(rawTiers[index], `Tier ke-${index + 1}: `);
			if (!tier.ok) {
				return fail(tier.message);
			}
			tiers.push(tier.data);
		}
		tierVariations = tiers;
		attributes.tierVariations = tiers;
	}

	if (value.variantTierIndexes !== undefined) {
		const rawIndexes = value.variantTierIndexes;
		if (!Array.isArray(rawIndexes)) {
			return fail('variantTierIndexes wajib berupa array.');
		}
		if (tierVariations === undefined) {
			return fail('variantTierIndexes membutuhkan tierVariations.');
		}
		if (options.variantCount !== undefined && rawIndexes.length !== options.variantCount) {
			return fail('Jumlah variantTierIndexes harus sama dengan jumlah varian.');
		}

		const indexes: number[][] = [];
		for (const rawRow of rawIndexes) {
			if (!Array.isArray(rawRow)) {
				return fail('Setiap baris variantTierIndexes harus berupa array.');
			}
			if (rawRow.length !== tierVariations.length) {
				return fail('Setiap baris variantTierIndexes harus sepanjang jumlah tier.');
			}
			const row: number[] = [];
			for (let tierIndex = 0; tierIndex < rawRow.length; tierIndex += 1) {
				const rawValue = rawRow[tierIndex];
				const tier = tierVariations[tierIndex];
				if (tier === undefined) {
					return fail('Indeks tier pada variantTierIndexes tidak valid.');
				}
				if (typeof rawValue !== 'number' || !Number.isSafeInteger(rawValue)) {
					return fail('Setiap nilai variantTierIndexes harus berupa bilangan bulat.');
				}
				if (rawValue < 0 || rawValue >= tier.options.length) {
					return fail('Nilai variantTierIndexes di luar rentang opsi tier.');
				}
				row.push(rawValue);
			}
			indexes.push(row);
		}
		attributes.variantTierIndexes = indexes;
	}

	if (value.attributeList !== undefined) {
		const rawAttributeList = value.attributeList;
		if (!Array.isArray(rawAttributeList)) {
			return fail('attributeList wajib berupa array.');
		}

		const attributeList: ShopeeAttributeInput[] = [];
		for (const rawAttribute of rawAttributeList) {
			if (!isRecord(rawAttribute)) {
				return fail('Setiap attributeList harus berupa objek.');
			}
			const attributeId = toPositiveSafeInteger(rawAttribute.attributeId);
			if (attributeId === null) {
				return fail('attributeId harus berupa bilangan bulat positif.');
			}
			const rawAttributeValueList = rawAttribute.attributeValueList;
			if (!Array.isArray(rawAttributeValueList)) {
				return fail('attributeValueList wajib berupa array.');
			}

			const attributeValueList: ShopeeAttributeValueInput[] = [];
			for (const rawAttributeValue of rawAttributeValueList) {
				if (!isRecord(rawAttributeValue)) {
					return fail('Setiap attributeValueList harus berupa objek.');
				}
				const valueId = toNonNegativeSafeInteger(rawAttributeValue.valueId);
				if (valueId === null) {
					return fail('valueId harus berupa bilangan bulat tidak negatif.');
				}
				const parsedValue: ShopeeAttributeValueInput = { valueId };
				if (rawAttributeValue.originalValueName !== undefined) {
					if (rawAttributeValue.originalValueName === null) {
						parsedValue.originalValueName = null;
					} else {
						const originalValueName = toTrimmedString(rawAttributeValue.originalValueName);
						if (originalValueName === null) {
							return fail(
								'originalValueName pada attributeList harus berupa teks atau null.'
							);
						}
						parsedValue.originalValueName = originalValueName;
					}
				}
				if (rawAttributeValue.valueUnit !== undefined) {
					if (rawAttributeValue.valueUnit === null) {
						parsedValue.valueUnit = null;
					} else {
						const valueUnit = toTrimmedString(rawAttributeValue.valueUnit);
						if (valueUnit === null) {
							return fail('valueUnit pada attributeList harus berupa teks atau null.');
						}
						parsedValue.valueUnit = valueUnit;
					}
				}
				attributeValueList.push(parsedValue);
			}

			attributeList.push({ attributeId, attributeValueList });
		}
		attributes.attributeList = attributeList;
	}

	if (value.dimension !== undefined) {
		const dimension = parseShopeeDimension(value.dimension, 'dimension: ');
		if (!dimension.ok) {
			return fail(dimension.message);
		}
		attributes.dimension = dimension.data;
	}

	if (value.minPurchaseLimit !== undefined) {
		const minPurchaseLimit = toPositiveSafeInteger(value.minPurchaseLimit);
		if (minPurchaseLimit === null) {
			return fail('minPurchaseLimit harus berupa bilangan bulat positif.');
		}
		attributes.minPurchaseLimit = minPurchaseLimit;
	}

	if (value.wholesale !== undefined) {
		const rawWholesaleList = value.wholesale;
		if (!Array.isArray(rawWholesaleList)) {
			return fail('wholesale wajib berupa array.');
		}

		const wholesale: ShopeeWholesaleInput[] = [];
		for (const rawWholesale of rawWholesaleList) {
			if (!isRecord(rawWholesale)) {
				return fail('Setiap wholesale harus berupa objek.');
			}
			const minCount = toPositiveSafeInteger(rawWholesale.minCount);
			if (minCount === null) {
				return fail('minCount harus berupa bilangan bulat positif.');
			}
			const maxCount = toNonNegativeSafeInteger(rawWholesale.maxCount);
			if (maxCount === null) {
				return fail('maxCount harus berupa bilangan bulat tidak negatif.');
			}
			if (maxCount < minCount) {
				return fail('maxCount harus lebih besar atau sama dengan minCount.');
			}
			const unitPrice = toFiniteNumber(rawWholesale.unitPrice);
			if (unitPrice === null || unitPrice < 0) {
				return fail('unitPrice harus berupa angka tidak negatif.');
			}
			wholesale.push({ minCount, maxCount, unitPrice });
		}
		attributes.wholesale = wholesale;
	}

	if (value.preOrder !== undefined) {
		const rawPreOrder = value.preOrder;
		if (!isRecord(rawPreOrder)) {
			return fail('preOrder harus berupa objek.');
		}
		if (typeof rawPreOrder.isPreOrder !== 'boolean') {
			return fail('isPreOrder pada preOrder harus berupa boolean.');
		}
		const preOrder: ShopeePreOrderInput = { isPreOrder: rawPreOrder.isPreOrder };
		if (rawPreOrder.daysToShip !== undefined) {
			if (rawPreOrder.daysToShip === null) {
				preOrder.daysToShip = null;
			} else {
				const daysToShip = toPositiveSafeInteger(rawPreOrder.daysToShip);
				if (daysToShip === null) {
					return fail('daysToShip harus berupa bilangan bulat positif.');
				}
				preOrder.daysToShip = daysToShip;
			}
		}
		attributes.preOrder = preOrder;
	}

	if (value.condition !== undefined) {
		const condition = value.condition;
		if (condition !== 'NEW' && condition !== 'USED') {
			return fail("condition harus bernilai 'NEW' atau 'USED'.");
		}
		attributes.condition = condition;
	}

	if (value.itemDangerous !== undefined) {
		const itemDangerous = value.itemDangerous;
		if (itemDangerous !== 0 && itemDangerous !== 1) {
			return fail('itemDangerous harus bernilai 0 atau 1.');
		}
		attributes.itemDangerous = itemDangerous;
	}

	if (value.variantDimensions !== undefined) {
		const rawVariantDimensions = value.variantDimensions;
		if (!Array.isArray(rawVariantDimensions)) {
			return fail('variantDimensions wajib berupa array.');
		}
		if (
			options.variantCount !== undefined &&
			rawVariantDimensions.length !== options.variantCount
		) {
			return fail('Jumlah variantDimensions harus sama dengan jumlah varian.');
		}

		const variantDimensions: Array<ShopeeDimensionInput | null> = [];
		for (const rawVariantDimension of rawVariantDimensions) {
			if (rawVariantDimension === null) {
				variantDimensions.push(null);
				continue;
			}
			const dimension = parseShopeeDimension(rawVariantDimension, 'variantDimensions: ');
			if (!dimension.ok) {
				return fail(dimension.message);
			}
			variantDimensions.push(dimension.data);
		}
		attributes.variantDimensions = variantDimensions;
	}

	return ok(attributes);
}

// Reuse on draft update/publish helpers where the draft variant count is known.
export function parseShopeeChannelAttributesForVariants(
	value: unknown,
	variantCount: number
): ParseResult<ShopeeChannelAttributes> {
	return parseShopeeChannelAttributes(value, { variantCount });
}

// Non-Shopee targets only require a plain attributes object.
export function parseDraftChannelAttributes(
	channel: CopyChannel,
	value: unknown
): ParseResult<Record<string, unknown>> {
	if (!isRecord(value)) {
		return fail('channelAttributes wajib berupa objek.');
	}
	if (channel === 'SHOPEE') {
		const shopee = parseShopeeChannelAttributes(value);
		if (!shopee.ok) {
			return fail(shopee.message);
		}
	}
	return ok(value);
}

// --- Payload validators ---

function parseConflictPolicy(
	value: unknown,
	fallback: PublishConflictPolicy
): ParseResult<PublishConflictPolicy> {
	if (value === undefined || value === null) {
		return ok(fallback);
	}
	if (typeof value !== 'string' || !isPublishConflictPolicy(value)) {
		return fail('conflictPolicy harus bernilai FAIL atau SKIP.');
	}
	return ok(value);
}

type DraftChannelScope = {
	sourceType: CopyChannel;
	sourceStoreId: string | null;
	targetChannel: CopyChannel;
	targetStoreId: string | null;
};

function findDraftChannelIssue(scope: DraftChannelScope): string | null {
	const sourceIsMarketplace = scope.sourceType !== 'INTERNAL';
	const targetIsMarketplace = scope.targetChannel !== 'INTERNAL';

	if (!sourceIsMarketplace && !targetIsMarketplace) {
		return 'sourceType dan targetChannel tidak boleh sama-sama INTERNAL.';
	}

	if (
		scope.sourceStoreId !== null &&
		scope.targetStoreId !== null &&
		scope.sourceStoreId === scope.targetStoreId
	) {
		return 'sourceStoreId dan targetStoreId harus berbeda.';
	}

	if (!sourceIsMarketplace && targetIsMarketplace) {
		if (scope.sourceStoreId !== null) {
			return 'sourceStoreId tidak diizinkan untuk sourceType INTERNAL.';
		}
		if (scope.targetStoreId === null) {
			return 'targetStoreId wajib diisi untuk targetChannel marketplace.';
		}
		return null;
	}

	if (sourceIsMarketplace && !targetIsMarketplace) {
		if (scope.sourceStoreId === null) {
			return 'sourceStoreId wajib diisi untuk sourceType marketplace.';
		}
		if (scope.targetStoreId !== null) {
			return 'targetStoreId tidak diizinkan untuk targetChannel INTERNAL.';
		}
		return null;
	}

	if (scope.sourceStoreId === null) {
		return 'sourceStoreId wajib diisi untuk sourceType marketplace.';
	}
	if (scope.targetStoreId === null) {
		return 'targetStoreId wajib diisi untuk targetChannel marketplace.';
	}
	return null;
}

export function parseCreateDraftsBody(input: unknown): ParseResult<CreateDraftsBody> {
	const record = readBodyRecord(input);
	if (record === null) {
		return fail('Body permintaan tidak valid.');
	}

	const rawItems = record.items;
	if (!Array.isArray(rawItems)) {
		return fail('items wajib berupa array.');
	}
	if (rawItems.length === 0) {
		return fail('items minimal berisi 1 produk.');
	}
	if (rawItems.length > 50) {
		return fail('items maksimal berisi 50 produk.');
	}

	const items: CreateDraftItem[] = [];
	for (let index = 0; index < rawItems.length; index += 1) {
		const item = parseCreateDraftItem(rawItems[index], index + 1);
		if (!item.ok) {
			return fail(item.message);
		}
		items.push(item.data);
	}

	return ok({ items });
}

function parseCreateDraftItem(value: unknown, position: number): ParseResult<CreateDraftItem> {
	const prefix = `Item ke-${position}: `;
	if (!isRecord(value)) {
		return fail(`${prefix}data item tidak valid.`);
	}

	const sourceTypeValue = toTrimmedString(value.sourceType);
	if (sourceTypeValue === null || !isCopyChannel(sourceTypeValue)) {
		return fail(`${prefix}sourceType tidak valid.`);
	}

	const targetChannelValue = toTrimmedString(value.targetChannel);
	if (targetChannelValue === null || !isCopyChannel(targetChannelValue)) {
		return fail(`${prefix}targetChannel tidak valid.`);
	}

	const sourceExternalId = parseRequiredText(
		value.sourceExternalId,
		`${prefix}sourceExternalId wajib diisi.`
	);
	if (!sourceExternalId.ok) {
		return fail(sourceExternalId.message);
	}

	if (!isRecord(value.channelAttributes)) {
		return fail(`${prefix}channelAttributes wajib berupa objek.`);
	}
	const channelAttributes =
		Object.keys(value.channelAttributes).length === 0
			? ok(value.channelAttributes)
			: parseDraftChannelAttributes(targetChannelValue, value.channelAttributes);
	if (!channelAttributes.ok) {
		return fail(`${prefix}${channelAttributes.message}`);
	}

	const item: CreateDraftItem = {
		sourceType: sourceTypeValue,
		sourceExternalId: sourceExternalId.data,
		targetChannel: targetChannelValue,
		channelAttributes: channelAttributes.data
	};

	const sourceStoreId = parseOptionalTextChoice(
		value.sourceStoreId,
		`${prefix}sourceStoreId tidak valid.`
	);
	if (!sourceStoreId.ok) {
		return fail(sourceStoreId.message);
	}
	if (sourceStoreId.data !== undefined) {
		item.sourceStoreId = sourceStoreId.data;
	}

	const sourceWarehouseId = parseOptionalUuidChoice(
		value.sourceWarehouseId,
		`${prefix}sourceWarehouseId harus berupa UUID yang valid.`
	);
	if (!sourceWarehouseId.ok) {
		return fail(sourceWarehouseId.message);
	}
	if (sourceWarehouseId.data !== undefined) {
		item.sourceWarehouseId = sourceWarehouseId.data;
	}

	const targetStoreId = parseOptionalTextChoice(
		value.targetStoreId,
		`${prefix}targetStoreId tidak valid.`
	);
	if (!targetStoreId.ok) {
		return fail(targetStoreId.message);
	}
	if (targetStoreId.data !== undefined) {
		item.targetStoreId = targetStoreId.data;
	}

	const targetWarehouseId = parseOptionalUuidChoice(
		value.targetWarehouseId,
		`${prefix}targetWarehouseId harus berupa UUID yang valid.`
	);
	if (!targetWarehouseId.ok) {
		return fail(targetWarehouseId.message);
	}
	if (targetWarehouseId.data !== undefined) {
		item.targetWarehouseId = targetWarehouseId.data;
	}

	const targetCategoryId = parseOptionalUuidChoice(
		value.targetCategoryId,
		`${prefix}targetCategoryId harus berupa UUID yang valid.`
	);
	if (!targetCategoryId.ok) {
		return fail(targetCategoryId.message);
	}
	if (targetCategoryId.data !== undefined) {
		item.targetCategoryId = targetCategoryId.data;
	}

	const targetBrandId = parseOptionalUuidChoice(
		value.targetBrandId,
		`${prefix}targetBrandId harus berupa UUID yang valid.`
	);
	if (!targetBrandId.ok) {
		return fail(targetBrandId.message);
	}
	if (targetBrandId.data !== undefined) {
		item.targetBrandId = targetBrandId.data;
	}

	if (value.costPrice !== undefined) {
		const costPrice = parseNullableNumber(
			value.costPrice,
			`${prefix}costPrice harus berupa angka tidak negatif.`
		);
		if (!costPrice.ok) {
			return fail(costPrice.message);
		}
		item.costPrice = costPrice.data;
	}

	const scopeIssue = findDraftChannelIssue({
		sourceType: sourceTypeValue,
		sourceStoreId: item.sourceStoreId ?? null,
		targetChannel: targetChannelValue,
		targetStoreId: item.targetStoreId ?? null
	});
	if (scopeIssue !== null) {
		return fail(`${prefix}${scopeIssue}`);
	}

	return ok(item);
}

function parseDraftVariantInput(value: unknown, position: number): ParseResult<DraftVariantInput> {
	const prefix = `Varian ke-${position}: `;
	if (!isRecord(value)) {
		return fail(`${prefix}data varian tidak valid.`);
	}

	const name = parseRequiredText(value.name, `${prefix}name tidak boleh kosong.`);
	if (!name.ok) {
		return fail(name.message);
	}

	const price = parseRequiredNumber(
		value.price,
		`${prefix}price harus berupa angka tidak negatif.`
	);
	if (!price.ok) {
		return fail(price.message);
	}

	const stock = parseRequiredInteger(
		value.stock,
		`${prefix}stock harus berupa bilangan bulat tidak negatif.`
	);
	if (!stock.ok) {
		return fail(stock.message);
	}

	const variant: DraftVariantInput = {
		name: name.data,
		price: price.data,
		stock: stock.data
	};

	if (value.externalVariantId !== undefined) {
		const externalVariantId = parseNullableTextChoice(
			value.externalVariantId,
			`${prefix}externalVariantId tidak valid.`
		);
		if (!externalVariantId.ok) {
			return fail(externalVariantId.message);
		}
		variant.externalVariantId = externalVariantId.data;
	}

	if (value.sku !== undefined) {
		const sku = parseNullableTextChoice(value.sku, `${prefix}sku tidak valid.`);
		if (!sku.ok) {
			return fail(sku.message);
		}
		variant.sku = sku.data;
	}

	if (value.weightGram !== undefined) {
		const weightGram = parseNullableInteger(
			value.weightGram,
			`${prefix}weightGram harus berupa bilangan bulat tidak negatif.`
		);
		if (!weightGram.ok) {
			return fail(weightGram.message);
		}
		variant.weightGram = weightGram.data;
	}

	if (value.imageUrl !== undefined) {
		const imageUrl = parseNullableTextChoice(value.imageUrl, `${prefix}imageUrl tidak valid.`);
		if (!imageUrl.ok) {
			return fail(imageUrl.message);
		}
		variant.imageUrl = imageUrl.data;
	}

	return ok(variant);
}

export function parseUpdateDraftBody(input: unknown): ParseResult<UpdateDraftBody> {
	const record = readBodyRecord(input);
	if (record === null) {
		return fail('Body permintaan tidak valid.');
	}

	const body: UpdateDraftBody = {};

	if (record.title !== undefined) {
		const title = parseRequiredText(record.title, 'title tidak boleh kosong.');
		if (!title.ok) {
			return fail(title.message);
		}
		body.title = title.data;
	}

	if (record.description !== undefined) {
		const description = parseNullableText(record.description, 'description harus berupa teks.');
		if (!description.ok) {
			return fail(description.message);
		}
		body.description = description.data;
	}

	if (record.sku !== undefined) {
		const sku = parseRequiredText(record.sku, 'sku tidak boleh kosong.');
		if (!sku.ok) {
			return fail(sku.message);
		}
		body.sku = sku.data;
	}

	if (record.price !== undefined) {
		const price = parseRequiredNumber(record.price, 'price harus berupa angka tidak negatif.');
		if (!price.ok) {
			return fail(price.message);
		}
		body.price = price.data;
	}

	if (record.stock !== undefined) {
		const stock = parseRequiredInteger(
			record.stock,
			'stock harus berupa bilangan bulat tidak negatif.'
		);
		if (!stock.ok) {
			return fail(stock.message);
		}
		body.stock = stock.data;
	}

	if (record.weightGram !== undefined) {
		const weightGram = parseNullableInteger(
			record.weightGram,
			'weightGram harus berupa bilangan bulat tidak negatif.'
		);
		if (!weightGram.ok) {
			return fail(weightGram.message);
		}
		body.weightGram = weightGram.data;
	}

	if (record.thumbnailUrl !== undefined) {
		const thumbnailUrl = parseNullableTextChoice(record.thumbnailUrl, 'thumbnailUrl tidak valid.');
		if (!thumbnailUrl.ok) {
			return fail(thumbnailUrl.message);
		}
		body.thumbnailUrl = thumbnailUrl.data;
	}

	if (record.images !== undefined) {
		const images = parseStringArray(record.images, 'images harus berupa array teks.');
		if (!images.ok) {
			return fail(images.message);
		}
		body.images = images.data;
	}

	if (record.variants !== undefined) {
		const rawVariants = record.variants;
		if (!Array.isArray(rawVariants)) {
			return fail('variants harus berupa array.');
		}
		const variants: DraftVariantInput[] = [];
		for (let index = 0; index < rawVariants.length; index += 1) {
			const variant = parseDraftVariantInput(rawVariants[index], index + 1);
			if (!variant.ok) {
				return fail(variant.message);
			}
			variants.push(variant.data);
		}
		body.variants = variants;
	}

	if (record.targetCategoryId !== undefined) {
		if (record.targetCategoryId === null) {
			body.targetCategoryId = null;
		} else {
			const targetCategoryId = parseOptionalUuidChoice(
				record.targetCategoryId,
				'targetCategoryId harus berupa UUID yang valid.'
			);
			if (!targetCategoryId.ok) {
				return fail(targetCategoryId.message);
			}
			if (targetCategoryId.data !== undefined) {
				body.targetCategoryId = targetCategoryId.data;
			}
		}
	}

	if (record.targetWarehouseId !== undefined) {
		if (record.targetWarehouseId === null) {
			body.targetWarehouseId = null;
		} else {
			const targetWarehouseId = parseOptionalUuidChoice(
				record.targetWarehouseId,
				'targetWarehouseId harus berupa UUID yang valid.'
			);
			if (!targetWarehouseId.ok) {
				return fail(targetWarehouseId.message);
			}
			if (targetWarehouseId.data !== undefined) {
				body.targetWarehouseId = targetWarehouseId.data;
			}
		}
	}

	if (record.targetBrandId !== undefined) {
		if (record.targetBrandId === null) {
			body.targetBrandId = null;
		} else {
			const targetBrandId = parseOptionalUuidChoice(
				record.targetBrandId,
				'targetBrandId harus berupa UUID yang valid.'
			);
			if (!targetBrandId.ok) {
				return fail(targetBrandId.message);
			}
			if (targetBrandId.data !== undefined) {
				body.targetBrandId = targetBrandId.data;
			}
		}
	}

	return ok(body);
}

export function parseDeleteDraftsBody(input: unknown): ParseResult<string[]> {
	const record = readBodyRecord(input);
	if (record === null) {
		return fail('Body permintaan tidak valid.');
	}

	const rawIds = record.ids;
	if (!Array.isArray(rawIds)) {
		return fail('ids wajib berupa array.');
	}
	if (rawIds.length === 0) {
		return fail('ids minimal berisi 1 draft.');
	}
	if (rawIds.length > 100) {
		return fail('ids maksimal berisi 100 draft.');
	}

	const ids: string[] = [];
	for (const rawId of rawIds) {
		const id = toTrimmedString(rawId);
		if (id === null || !isUuid(id)) {
			return fail('Setiap id draft harus berupa UUID yang valid.');
		}
		ids.push(id);
	}

	return ok(ids);
}

export function parsePublishDraftsBody(input: unknown): ParseResult<PublishDraftsBody> {
	const record = readBodyRecord(input);
	if (record === null) {
		return fail('Body permintaan tidak valid.');
	}

	const rawDraftIds = record.draftIds;
	if (!Array.isArray(rawDraftIds)) {
		return fail('draftIds wajib berupa array.');
	}
	if (rawDraftIds.length === 0) {
		return fail('draftIds minimal berisi 1 draft.');
	}
	if (rawDraftIds.length > 50) {
		return fail('draftIds maksimal berisi 50 draft.');
	}

	const draftIds: string[] = [];
	for (const rawId of rawDraftIds) {
		const id = toTrimmedString(rawId);
		if (id === null || !isUuid(id)) {
			return fail('Setiap draftIds harus berupa UUID yang valid.');
		}
		draftIds.push(id);
	}

	const conflictPolicy = parseConflictPolicy(record.conflictPolicy, 'FAIL');
	if (!conflictPolicy.ok) {
		return fail(conflictPolicy.message);
	}

	return ok({ draftIds, conflictPolicy: conflictPolicy.data });
}

export function parseRetryCopiedItemBody(input: unknown): ParseResult<RetryCopiedItemBody> {
	if (input === null || input === undefined) {
		return ok({ conflictPolicy: 'FAIL' });
	}
	if (typeof input === 'string' && input.trim().length === 0) {
		return ok({ conflictPolicy: 'FAIL' });
	}

	const record = readBodyRecord(input);
	if (record === null) {
		return fail('Body permintaan tidak valid.');
	}

	const conflictPolicy = parseConflictPolicy(record.conflictPolicy, 'FAIL');
	if (!conflictPolicy.ok) {
		return fail(conflictPolicy.message);
	}

	return ok({ conflictPolicy: conflictPolicy.data });
}

// --- Path param validators ---

export function parseCopySourceProductExternalId(
	raw: string | null | undefined
): ParseResult<string> {
	const externalId = toTrimmedString(raw);
	if (externalId === null) {
		return fail('ID produk sumber wajib diisi.');
	}
	return ok(externalId);
}

export function parseCopyDraftId(raw: string | null | undefined): ParseResult<string> {
	const id = toTrimmedString(raw);
	if (id === null || !isUuid(id)) {
		return fail('ID draft tidak valid.');
	}
	return ok(id);
}

export function parseCopyItemId(raw: string | null | undefined): ParseResult<string> {
	const id = toTrimmedString(raw);
	if (id === null || !isUuid(id)) {
		return fail('ID item hasil salin tidak valid.');
	}
	return ok(id);
}



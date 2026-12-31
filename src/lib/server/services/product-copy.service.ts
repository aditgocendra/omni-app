import type { RequestEvent } from '@sveltejs/kit';
import { BAppError, bAppRequest } from '#lib/server/hono-client.ts';
import type {
	ShopeeCategoriesResponse,
	ShopeeLogisticsResponse,
	ShopeeAttributesResponse,
	ShopeeBrandsResponse,
	ShopeeAttributeValuesResponse,
	SourceOptionListResponse,
	SourceProductDetail,
	SourceProductListResponse,
	ListSourceProductsQuery,
	GetSourceProductDetailQuery,
	CreateDraftsBody,
	DraftItem,
	CreateDraftsResponse,
	ListDraftsQuery,
	DraftListResponse,
	UpdateDraftBody,
	DeleteDraftsBody,
	DeleteDraftsResponse,
	ListCopiedQuery,
	CopiedItem,
	CopiedListResponse,
	PublishDraftsBody,
	PublishDraftsResponse,
	RetryCopiedItemBody
} from '#lib/types/product-copy.ts';

const PRODUCT_COPY_PATH = '/api/v1/product-copies';

export type {
	ShopeeCategoryNode,
	ShopeeCategoriesResponse,
	ShopeeLogisticsSubChannel,
	ShopeeLogisticsGroup,
	ShopeeLogisticsResponse,
	CopyChannel,
	CopyDraftStatus,
	CopyItemStatus,
	PublishConflictPolicy,
	DecimalValue,
	Pagination,
	SourceOption,
	SourceOptionListResponse,
	SourceProductVariant,
	SourceProductItem,
	SourceProductDetail,
	SourceProductListResponse,
	ListSourceProductsQuery,
	GetSourceProductDetailQuery,
	DraftVariantInput,
	DraftVariantItem,
	CreateDraftItem,
	CreateDraftsBody,
	DraftItem,
	CreateDraftsResponse,
	ListDraftsQuery,
	DraftListResponse,
	UpdateDraftBody,
	DeleteDraftsBody,
	DeleteDraftsResponse,
	ListCopiedQuery,
	CopiedItem,
	CopiedListResponse,
	PublishDraftsBody,
	PublishDraftsResponse,
	RetryCopiedItemBody
} from '#lib/types/product-copy.ts';

// --- Request helpers ---

type QueryValue = string | number | boolean | null | undefined;

function buildQueryString(params: Record<string, QueryValue>): string {
	const searchParams = new URLSearchParams();
	for (const [key, value] of Object.entries(params)) {
		if (value === undefined || value === null) {
			continue;
		}
		const serialized = String(value);
		if (serialized.length === 0) {
			continue;
		}
		searchParams.set(key, serialized);
	}
	const query = searchParams.toString();
	return query.length > 0 ? `?${query}` : '';
}

function requirePathId(value: string, message: string): string {
	const trimmed = value.trim();
	if (trimmed.length === 0) {
		throw new BAppError(400, message);
	}
	return trimmed;
}

// --- Service functions ---

export async function listCopySources(event: RequestEvent): Promise<SourceOptionListResponse> {
	return bAppRequest<SourceOptionListResponse>(event, `${PRODUCT_COPY_PATH}/sources`);
}

export async function listSourceProducts(
	event: RequestEvent,
	query: ListSourceProductsQuery
): Promise<SourceProductListResponse> {
	const queryString = buildQueryString({
		sourceType: query.sourceType,
		storeId: query.storeId,
		warehouseId: query.warehouseId,
		search: query.search,
		status: query.status,
		cursor: query.cursor,
		page: query.page,
		limit: query.limit
	});

	return bAppRequest<SourceProductListResponse>(
		event,
		`${PRODUCT_COPY_PATH}/source-products${queryString}`
	);
}

export async function getSourceProductDetail(
	event: RequestEvent,
	externalId: string,
	query: GetSourceProductDetailQuery
): Promise<SourceProductDetail> {
	const id = requirePathId(externalId, 'ID produk sumber wajib diisi.');
	const queryString = buildQueryString({
		sourceType: query.sourceType,
		storeId: query.storeId,
		warehouseId: query.warehouseId
	});

	return bAppRequest<SourceProductDetail>(
		event,
		`${PRODUCT_COPY_PATH}/source-products/${encodeURIComponent(id)}${queryString}`
	);
}

export async function createDrafts(
	event: RequestEvent,
	body: CreateDraftsBody
): Promise<CreateDraftsResponse> {
	return bAppRequest<CreateDraftsResponse>(event, `${PRODUCT_COPY_PATH}/drafts`, {
		method: 'POST',
		body: JSON.stringify(body)
	});
}

export async function listDrafts(
	event: RequestEvent,
	query: ListDraftsQuery
): Promise<DraftListResponse> {
	const queryString = buildQueryString({
		status: query.status,
		sourceType: query.sourceType,
		targetChannel: query.targetChannel,
		sourceStoreId: query.sourceStoreId,
		targetStoreId: query.targetStoreId,
		search: query.search,
		page: query.page,
		limit: query.limit
	});

	return bAppRequest<DraftListResponse>(event, `${PRODUCT_COPY_PATH}/drafts${queryString}`);
}

export async function getDraftById(event: RequestEvent, id: string): Promise<DraftItem> {
	const draftId = requirePathId(id, 'ID draft wajib diisi.');
	return bAppRequest<DraftItem>(
		event,
		`${PRODUCT_COPY_PATH}/drafts/${encodeURIComponent(draftId)}`
	);
}

export async function updateDraft(
	event: RequestEvent,
	id: string,
	body: UpdateDraftBody
): Promise<DraftItem> {
	const draftId = requirePathId(id, 'ID draft wajib diisi.');
	return bAppRequest<DraftItem>(
		event,
		`${PRODUCT_COPY_PATH}/drafts/${encodeURIComponent(draftId)}`,
		{
			method: 'PATCH',
			body: JSON.stringify(body)
		}
	);
}

export async function deleteDrafts(
	event: RequestEvent,
	ids: string[]
): Promise<DeleteDraftsResponse> {
	const body: DeleteDraftsBody = { ids };
	return bAppRequest<DeleteDraftsResponse>(event, `${PRODUCT_COPY_PATH}/drafts`, {
		method: 'DELETE',
		body: JSON.stringify(body)
	});
}

export async function publishDrafts(
	event: RequestEvent,
	body: PublishDraftsBody
): Promise<PublishDraftsResponse> {
	return bAppRequest<PublishDraftsResponse>(event, `${PRODUCT_COPY_PATH}/drafts/publish`, {
		method: 'POST',
		body: JSON.stringify(body)
	});
}

export async function listCopiedItems(
	event: RequestEvent,
	query: ListCopiedQuery
): Promise<CopiedListResponse> {
	const queryString = buildQueryString({
		status: query.status,
		sourceType: query.sourceType,
		targetChannel: query.targetChannel,
		targetStoreId: query.targetStoreId,
		search: query.search,
		page: query.page,
		limit: query.limit
	});

	return bAppRequest<CopiedListResponse>(event, `${PRODUCT_COPY_PATH}/copied${queryString}`);
}

export async function retryCopiedItem(
	event: RequestEvent,
	id: string,
	body?: RetryCopiedItemBody
): Promise<CopiedItem> {
	const itemId = requirePathId(id, 'ID item hasil salin wajib diisi.');
	const init: RequestInit = { method: 'POST' };
	if (body !== undefined) {
		init.body = JSON.stringify(body);
	}

	return bAppRequest<CopiedItem>(
		event,
		`${PRODUCT_COPY_PATH}/copied/${encodeURIComponent(itemId)}/retry`,
		init
	);
}

export async function listShopeeCategories(
	event: RequestEvent,
	storeId: string
): Promise<ShopeeCategoriesResponse> {
	const queryString = buildQueryString({ storeId });
	return bAppRequest<ShopeeCategoriesResponse>(
		event,
		`${PRODUCT_COPY_PATH}/shopee/categories${queryString}`
	);
}

export async function listShopeeLogistics(
	event: RequestEvent,
	storeId: string
): Promise<ShopeeLogisticsResponse> {
	const queryString = buildQueryString({ storeId });
	return bAppRequest<ShopeeLogisticsResponse>(
		event,
		`${PRODUCT_COPY_PATH}/shopee/logistics${queryString}`
	);
}

export async function listShopeeAttributes(
	event: RequestEvent,
	query: { storeId: string; categoryId: number }
): Promise<ShopeeAttributesResponse> {
	const queryString = buildQueryString({
		storeId: query.storeId,
		categoryId: query.categoryId
	});
	return bAppRequest<ShopeeAttributesResponse>(
		event,
		`${PRODUCT_COPY_PATH}/shopee/attributes${queryString}`
	);
}

export async function listShopeeBrands(
	event: RequestEvent,
	query: {
		storeId: string;
		categoryId: number;
		search?: string;
		offset: number;
		pageSize: number;
	}
): Promise<ShopeeBrandsResponse> {
	const queryString = buildQueryString({
		storeId: query.storeId,
		categoryId: query.categoryId,
		search: query.search,
		offset: query.offset,
		pageSize: query.pageSize
	});
	return bAppRequest<ShopeeBrandsResponse>(
		event,
		`${PRODUCT_COPY_PATH}/shopee/brands${queryString}`
	);
}

export async function searchShopeeAttributeValues(
	event: RequestEvent,
	query: {
		storeId: string;
		attributeId: number;
		search?: string;
		cursor: number;
		limit: number;
	}
): Promise<ShopeeAttributeValuesResponse> {
	const queryString = buildQueryString({
		storeId: query.storeId,
		attributeId: query.attributeId,
		search: query.search,
		cursor: query.cursor,
		limit: query.limit
	});
	return bAppRequest<ShopeeAttributeValuesResponse>(
		event,
		`${PRODUCT_COPY_PATH}/shopee/attribute-values${queryString}`
	);
}

export type {
	ShopeeAttributeValueOption,
	ShopeeAttributeDefinition,
	ShopeeAttributesResponse,
	ShopeeBrandItem,
	ShopeeBrandsResponse,
	ShopeeAttributeValueSearchItem,
	ShopeeAttributeValuesResponse
} from '#lib/types/product-copy.ts';

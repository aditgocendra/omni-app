// --- Copy channels & statuses ---

export type CopyChannel = 'INTERNAL' | 'SHOPEE' | 'TOKOPEDIA' | 'TIKTOK_SHOP';
export type CopyDraftStatus = 'READY' | 'INCOMPLETE';
export type CopyItemStatus = 'QUEUED' | 'PROCESSING' | 'SUCCESS' | 'FAILED';
export type PublishConflictPolicy = 'FAIL' | 'SKIP';

// Prisma `Decimal` columns may be serialized as numbers or strings.
export type DecimalValue = number | string;

// --- Shared DTOs ---

export type Pagination = {
	page: number;
	limit: number;
	total: number;
	nextCursor: string | null;
	hasMore: boolean;
};

// --- Source browsing ---

export type SourceOption = {
	channel: CopyChannel;
	storeId: string | null;
	storeName: string;
	warehouseId: string | null;
	status: string;
	supportsListing: boolean;
};

export type SourceOptionListResponse = {
	options: SourceOption[];
};

export type SourceProductVariant = {
	externalVariantId: string;
	sku: string | null;
	name: string;
	price: DecimalValue;
	stock: number;
	weightGram: number | null;
	imageUrl: string | null;
};

export type SourceProductItem = {
	id: string;
	sourceType: CopyChannel;
	storeId: string | null;
	sku: string | null;
	name: string;
	thumbnailUrl: string | null;
	priceMin: DecimalValue | null;
	priceMax: DecimalValue | null;
	stockTotal: number;
	variantCount: number;
	status: string;
};

export type SourceProductDetail = SourceProductItem & {
	description: string | null;
	weightGram: number | null;
	images: string[];
	variants: SourceProductVariant[];
	rawCategoryId: string | null;
};

export type SourceProductListResponse = {
	items: SourceProductItem[];
	pagination: Pagination;
};

export type ListSourceProductsQuery = {
	sourceType: CopyChannel;
	storeId?: string;
	warehouseId?: string;
	search?: string;
	status?: string;
	cursor?: string;
	page: number;
	limit: number;
};

export type GetSourceProductDetailQuery = {
	sourceType: CopyChannel;
	storeId?: string;
	warehouseId?: string;
};

// --- Drafts (bidirectional copy) ---

export type DraftVariantInput = {
	externalVariantId?: string | null;
	sku?: string | null;
	name: string;
	price: number;
	stock: number;
	weightGram?: number | null;
	imageUrl?: string | null;
};

export type DraftVariantItem = {
	externalVariantId: string | null;
	sku: string | null;
	name: string;
	price: DecimalValue;
	stock: number;
	weightGram: number | null;
	imageUrl: string | null;
};

export type CreateDraftItem = {
	sourceType: CopyChannel;
	sourceStoreId?: string;
	sourceWarehouseId?: string;
	sourceExternalId: string;
	targetChannel: CopyChannel;
	targetStoreId?: string;
	targetWarehouseId?: string;
	targetCategoryId?: string;
	targetBrandId?: string;
	costPrice?: number | null;
	channelAttributes: Record<string, unknown>;
};

export type CreateDraftsBody = {
	items: CreateDraftItem[];
};

export type DraftItem = {
	id: string;
	sourceType: CopyChannel;
	sourceStoreId: string | null;
	sourceWarehouseId: string | null;
	sourceExternalId: string;
	targetChannel: CopyChannel;
	targetStoreId: string | null;
	targetWarehouseId: string | null;
	targetCategoryId: string | null;
	targetBrandId: string | null;
	status: CopyDraftStatus;
	title: string;
	description: string | null;
	sku: string | null;
	price: DecimalValue | null;
	stock: number;
	weightGram: number | null;
	costPrice: DecimalValue | null;
	thumbnailUrl: string | null;
	images: string[];
	variants: DraftVariantItem[];
	channelAttributes: Record<string, unknown>;
	createdAt: string;
	updatedAt: string;
};

export type CreateDraftsResponse = {
	items: DraftItem[];
};

export type ListDraftsQuery = {
	status?: CopyDraftStatus;
	sourceType?: CopyChannel;
	targetChannel?: CopyChannel;
	sourceStoreId?: string;
	targetStoreId?: string;
	search?: string;
	page: number;
	limit: number;
};

export type DraftListResponse = {
	items: DraftItem[];
	pagination: Pagination;
};

export type UpdateDraftBody = {
	title?: string;
	description?: string | null;
	sku?: string;
	price?: number;
	stock?: number;
	weightGram?: number | null;
	thumbnailUrl?: string | null;
	images?: string[];
	variants?: DraftVariantInput[];
	targetCategoryId?: string | null;
	targetWarehouseId?: string | null;
	targetBrandId?: string | null;
};

export type DeleteDraftsBody = {
	ids: string[];
};

export type DeleteDraftsResponse = {
	deletedCount: number;
};

// --- Copied items (copy job results) ---

export type ListCopiedQuery = {
	status?: CopyItemStatus;
	sourceType?: CopyChannel;
	targetChannel?: CopyChannel;
	targetStoreId?: string;
	search?: string;
	page: number;
	limit: number;
};

export type CopiedItem = {
	id: string;
	draftId: string | null;
	sourceType: CopyChannel;
	sourceStoreId: string | null;
	targetChannel: CopyChannel;
	targetStoreId: string | null;
	status: CopyItemStatus;
	externalProductId: string | null;
	errorMessage: string | null;
	createdAt: string;
	updatedAt: string;
	completedAt: string | null;
	snapshotTitle: string | null;
	snapshotSku: string | null;
	snapshotThumb: string | null;
	sourceStoreName: string | null;
	targetStoreName: string | null;
	attempts: number;
};

export type CopiedListResponse = {
	items: CopiedItem[];
	pagination: Pagination;
};

// --- Publish & retry ---

export type PublishDraftsBody = {
	draftIds: string[];
	conflictPolicy: PublishConflictPolicy;
};

export type PublishDraftsResponse = {
	items: CopiedItem[];
	total: number;
	succeeded: number;
	failed: number;
};

export type RetryCopiedItemBody = {
	conflictPolicy: PublishConflictPolicy;
};

// --- Shopee categories & logistics ---

export type ShopeeCategoryNode = {
	id: string;
	name: string;
	nameId?: string;
	children?: ShopeeCategoryNode[];
};

export type ShopeeCategoriesResponse = {
	categories: ShopeeCategoryNode[];
};

export type ShopeeLogisticsSubChannel = {
	logisticId: number;
	name: string;
	maxWeightGram: number | null;
};

export type ShopeeLogisticsGroup = {
	logisticId: number;
	name: string;
	description: string | null;
	enabled: boolean;
	forceEnable: boolean;
	codEnabled: boolean;
	maxWeightGram: number | null;
	minWeightGram: number | null;
	subChannels: ShopeeLogisticsSubChannel[];
};

export type ShopeeLogisticsResponse = {
	groups: ShopeeLogisticsGroup[];
};

// --- Shopee attributes & brands ---

export type ShopeeAttributeValueOption = {
	valueId: number;
	name: string;
	valueUnit: string | null;
};

export type ShopeeAttributeDefinition = {
	attributeId: number;
	name: string;
	nameId: string | null;
	isMandatory: boolean;
	inputType: string;
	formatType: string;
	inputValidationType: string | null;
	dateFormatType: string | null;
	supportSearchValue: boolean;
	maxInputValueNumber: number | null;
	attributeUnitList: string[];
	values: ShopeeAttributeValueOption[];
};

export type ShopeeAttributesResponse = {
	categoryId: number;
	attributes: ShopeeAttributeDefinition[];
};

export type ShopeeBrandItem = {
	brandId: number;
	originalBrandName: string;
	displayBrandName: string;
};

export type ShopeeBrandsResponse = {
	brands: ShopeeBrandItem[];
	isMandatory: boolean;
	hasNextPage: boolean;
	nextOffset: number;
};

export type ShopeeAttributeValueSearchItem = {
	valueId: number;
	valueName: string;
};

export type ShopeeAttributeValuesResponse = {
	values: ShopeeAttributeValueSearchItem[];
	cursor: number;
	hasNext: boolean;
};


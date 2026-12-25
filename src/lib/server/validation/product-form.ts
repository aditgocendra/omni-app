import type {
	AddStockBatchPayload,
	CreateProductPayload,
	ProductImageInput,
	ProductVariantInput,
	UpdateProductPayload
} from '#lib/contracts/product.ts';
import {
	isRecord,
	isUuid,
	parseJson,
	toFiniteNumber,
	toPositiveInteger,
	toTrimmedString
} from './helpers.ts';

export { isRecord, parseJson, toTrimmedString, toFiniteNumber, isUuid } from './helpers.ts';

export class ProductFormValidationError extends Error {
	constructor(message: string) {
		super(message);
		this.name = 'ProductFormValidationError';
	}
}

function requireTrimmedString(value: unknown, label: string): string {
	const trimmed = toTrimmedString(value);
	if (trimmed === null) {
		throw new ProductFormValidationError(`${label} wajib diisi.`);
	}
	return trimmed;
}

function parseNullableString(value: unknown, label: string): string | null {
	if (value === null || value === undefined) {
		return null;
	}
	if (typeof value !== 'string') {
		throw new ProductFormValidationError(`${label} harus berupa string atau null.`);
	}
	const trimmed = value.trim();
	return trimmed === '' ? null : trimmed;
}

function parseOptionalText(value: unknown, label: string): string | undefined {
	if (value === null || value === undefined) {
		return undefined;
	}
	if (typeof value !== 'string') {
		throw new ProductFormValidationError(`${label} harus berupa string.`);
	}
	const trimmed = value.trim();
	return trimmed === '' ? undefined : trimmed;
}

function requireBoolean(value: unknown, label: string): boolean {
	if (typeof value !== 'boolean') {
		throw new ProductFormValidationError(`${label} harus berupa boolean.`);
	}
	return value;
}

function requireNonNegativeNumber(value: unknown, label: string): number {
	const parsed = toFiniteNumber(value);
	if (parsed === null || parsed < 0) {
		throw new ProductFormValidationError(`${label} harus berupa angka >= 0.`);
	}
	return parsed;
}

function parseImage(value: unknown, index: number): ProductImageInput {
	const record = isRecord(value) ? value : null;
	if (!record) {
		throw new ProductFormValidationError(`Gambar ${index + 1} tidak valid.`);
	}

	const url = requireTrimmedString(record.url, `URL gambar ${index + 1}`);

	const altTextRaw = record.altText;
	if (altTextRaw !== undefined && altTextRaw !== null && typeof altTextRaw !== 'string') {
		throw new ProductFormValidationError(`Alt text gambar ${index + 1} harus berupa string.`);
	}
	const altText = typeof altTextRaw === 'string' ? altTextRaw.trim() : '';

	const sortOrder = toFiniteNumber(record.sortOrder);
	if (sortOrder === null || !Number.isInteger(sortOrder) || sortOrder < 0) {
		throw new ProductFormValidationError(
			`Urutan gambar ${index + 1} harus berupa bilangan bulat >= 0.`
		);
	}

	const image: ProductImageInput = { url, altText, sortOrder };
	if (isUuid(record.id)) {
		image.id = record.id;
	}
	return image;
}

function parseImages(value: unknown, required: boolean): ProductImageInput[] {
	if (value === undefined || value === null) {
		if (required) {
			throw new ProductFormValidationError('Gambar produk wajib berupa array.');
		}
		return [];
	}
	if (!Array.isArray(value)) {
		throw new ProductFormValidationError('Gambar produk harus berupa array.');
	}
	return value.map((item, index) => parseImage(item, index));
}

function parseVariant(value: unknown, index: number, includeId: boolean): ProductVariantInput {
	const record = isRecord(value) ? value : null;
	if (!record) {
		throw new ProductFormValidationError(`Varian ${index + 1} tidak valid.`);
	}
	const label = `Varian ${index + 1}`;

	const name = requireTrimmedString(record.name, `Nama ${label}`);
	const sku = requireTrimmedString(record.sku, `SKU ${label}`);
	const price = requireNonNegativeNumber(record.price, `Harga ${label}`);
	const costPrice = requireNonNegativeNumber(record.costPrice, `Harga modal ${label}`);
	const stock = requireNonNegativeNumber(record.stock, `Stok ${label}`);
	const weightGram = requireNonNegativeNumber(record.weightGram, `Berat ${label}`);
	const isDefault = requireBoolean(record.isDefault, `Default ${label}`);

	const imageRaw = record.image;
	let image: string | null;
	if (imageRaw === null || imageRaw === undefined) {
		image = null;
	} else if (typeof imageRaw === 'string') {
		const trimmed = imageRaw.trim();
		image = trimmed === '' ? null : trimmed;
	} else {
		throw new ProductFormValidationError(`Gambar ${label} harus berupa string atau null.`);
	}

	const variant: ProductVariantInput = {
		name,
		sku,
		price,
		costPrice,
		stock,
		weightGram,
		isDefault,
		image
	};
	if (includeId && isUuid(record.id)) {
		variant.id = record.id;
	}
	return variant;
}

function parseVariants(value: unknown, includeIds: boolean): ProductVariantInput[] {
	if (!Array.isArray(value) || value.length === 0) {
		throw new ProductFormValidationError('Varian produk wajib berupa array non-kosong.');
	}

	const seenSkus = new Set<string>();
	return value.map((item, index) => {
		const variant = parseVariant(item, index, includeIds);
		const skuKey = variant.sku.toLowerCase();
		if (seenSkus.has(skuKey)) {
			throw new ProductFormValidationError(`SKU "${variant.sku}" duplikat.`);
		}
		seenSkus.add(skuKey);
		return variant;
	});
}

type ProductRootFields = {
	categoryId: string;
	brandId: string | null;
	warehouseId: string | null;
	name: string;
	description?: string;
	thumb?: string;
	isActive: boolean;
};

function parseRootFields(raw: unknown): {
	record: Record<string, unknown>;
	fields: ProductRootFields;
} {
	const parsed = parseJson(raw);
	const record = isRecord(parsed) ? parsed : null;
	if (!record) {
		throw new ProductFormValidationError('Payload produk tidak valid.');
	}

	return {
		record,
		fields: {
			categoryId: requireTrimmedString(record.categoryId, 'Kategori'),
			brandId: parseNullableString(record.brandId, 'Merek'),
			warehouseId: parseNullableString(record.warehouseId, 'Gudang'),
			name: requireTrimmedString(record.name, 'Nama produk'),
			description: parseOptionalText(record.description, 'Deskripsi'),
			thumb: parseOptionalText(record.thumb, 'Thumbnail'),
			isActive: requireBoolean(record.isActive, 'Status aktif')
		}
	};
}

export function parseCreateProductPayload(raw: unknown): CreateProductPayload {
	const { record, fields } = parseRootFields(raw);
	const id = isUuid(record.id) ? record.id : null;
	const images = parseImages(record.images, false);
	const variants = parseVariants(record.variants, false);

	const payload: CreateProductPayload = {
		id: id ?? '',
		categoryId: fields.categoryId,
		brandId: fields.brandId,
		warehouseId: fields.warehouseId,
		name: fields.name,
		...(fields.description !== undefined ? { description: fields.description } : {}),
		...(fields.thumb !== undefined ? { thumb: fields.thumb } : {}),
		isActive: fields.isActive,
		...(images.length > 0 ? { images } : {}),
		variants
	};

	if (id === null) {
		// Omit the id key entirely so the backend generates it.
		Reflect.deleteProperty(payload, 'id');
	}

	return payload;
}

export function parseUpdateProductPayload(raw: unknown): UpdateProductPayload {
	const { record, fields } = parseRootFields(raw);
	const images = parseImages(record.images, true);
	const variants = parseVariants(record.variants, true);

	return {
		categoryId: fields.categoryId,
		brandId: fields.brandId,
		warehouseId: fields.warehouseId,
		name: fields.name,
		...(fields.description !== undefined ? { description: fields.description } : {}),
		...(fields.thumb !== undefined ? { thumb: fields.thumb } : {}),
		isActive: fields.isActive,
		images,
		variants
	};
}

function toActionTrimmedString(value: unknown): string {
	if (typeof value === 'number' && Number.isFinite(value)) {
		return String(value);
	}
	return toTrimmedString(value) ?? '';
}

const PRODUCT_ID_FIELDS = ['ids', 'id', 'ids[]', 'productIds', 'selectedIds'] as const;

function extractProductIds(formData: FormData): string[] {
	const ids = new Set<string>();

	const addValue = (value: unknown): void => {
		if (Array.isArray(value)) {
			const items: unknown[] = value;
			for (const item of items) {
				addValue(item);
			}
			return;
		}

		const text = toActionTrimmedString(value);
		if (!text) return;

		if (text.startsWith('[')) {
			const parsed = parseJson(text);
			if (Array.isArray(parsed)) {
				const items: unknown[] = parsed;
				for (const item of items) {
					addValue(item);
				}
				return;
			}
		}

		ids.add(text);
	};

	for (const field of PRODUCT_ID_FIELDS) {
		for (const value of formData.getAll(field)) {
			addValue(value);
		}
	}

	return Array.from(ids);
}

export function parseDeleteProductFormData(formData: FormData): string {
	const id = toActionTrimmedString(formData.get('id'));
	if (!id) {
		throw new ProductFormValidationError('Product ID is required.');
	}
	return id;
}

export function parseDeleteManyProductsFormData(formData: FormData): string[] {
	const ids = extractProductIds(formData);
	if (ids.length === 0) {
		throw new ProductFormValidationError('No products selected.');
	}
	return ids;
}

export function parseAddStockBatchFormData(formData: FormData): AddStockBatchPayload {
	const rawPayload = formData.get('payload');
	const parsedPayload = typeof rawPayload === 'string' ? parseJson(rawPayload) : null;
	const payloadRecord = isRecord(parsedPayload) ? parsedPayload : null;

	const readField = (key: string): unknown => {
		if (payloadRecord !== null && key in payloadRecord) {
			return payloadRecord[key];
		}
		return formData.get(key);
	};

	const warehouseId = toActionTrimmedString(readField('warehouseId'));
	const variantId = toActionTrimmedString(readField('variantId'));
	const qty = toPositiveInteger(readField('qty'));
	const costPrice = toFiniteNumber(readField('costPrice'));
	const sellingPrice = toFiniteNumber(readField('sellingPrice'));

	if (!warehouseId) {
		throw new ProductFormValidationError('Warehouse is required.');
	}

	if (!variantId) {
		throw new ProductFormValidationError('Variant is required.');
	}

	if (qty === null) {
		throw new ProductFormValidationError('Quantity must be a positive integer.');
	}

	if (costPrice === null || !Number.isFinite(costPrice) || costPrice <= 0) {
		throw new ProductFormValidationError('Cost price must be a positive number.');
	}

	const payload: AddStockBatchPayload = {
		warehouseId,
		variantId,
		qty,
		costPrice,
		status: 'ACTIVE'
	};

	if (sellingPrice !== null && Number.isFinite(sellingPrice) && sellingPrice > 0) {
		payload.sellingPrice = sellingPrice;
	}

	return payload;
}

export function parseActivateInboundFormData(formData: FormData): string {
	const inventoryId = toActionTrimmedString(formData.get('inventoryId'));
	if (!inventoryId) {
		throw new ProductFormValidationError('Inventory ID is required.');
	}
	return inventoryId;
}


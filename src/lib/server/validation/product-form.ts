import type {
	CreateProductPayload,
	ProductImageInput,
	ProductVariantInput,
	UpdateProductPayload
} from '#lib/contracts/product.ts';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export class ProductFormValidationError extends Error {
	constructor(message: string) {
		super(message);
		this.name = 'ProductFormValidationError';
	}
}

export function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function parseJson(value: unknown): unknown {
	if (typeof value !== 'string') {
		return value;
	}
	const trimmed = value.trim();
	if (trimmed === '') {
		return null;
	}
	try {
		return JSON.parse(trimmed) as unknown;
	} catch {
		return null;
	}
}

export function toTrimmedString(value: unknown): string | null {
	if (typeof value !== 'string') {
		return null;
	}
	const trimmed = value.trim();
	return trimmed === '' ? null : trimmed;
}

export function toFiniteNumber(value: unknown): number | null {
	if (typeof value === 'number') {
		return Number.isFinite(value) ? value : null;
	}
	if (typeof value === 'string') {
		const trimmed = value.trim();
		if (trimmed === '') {
			return null;
		}
		const parsed = Number(trimmed);
		return Number.isFinite(parsed) ? parsed : null;
	}
	return null;
}

export function isUuid(value: unknown): value is string {
	return typeof value === 'string' && UUID_PATTERN.test(value);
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


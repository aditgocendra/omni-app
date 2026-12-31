// Shared form state types, initializers, and payload builders for the Shopee draft editor.

import type { DecimalValue } from '#lib/types/product-copy.ts';

export type DimensionDraft = {
	packageLengthCm: string;
	packageWidthCm: string;
	packageHeightCm: string;
};

export type VariantRowDraft = {
	externalVariantId: string | null;
	sku: string;
	name: string;
	price: string;
	stock: string;
	weightGram: string;
	imageUrl: string;
	dimension: DimensionDraft;
	tierIndexes: number[];
};

export type TierOptionDraft = {
	variationOptionName: string;
	imageUrl: string;
};

export type TierDraft = {
	variationName: string;
	variationOptions: TierOptionDraft[];
};

export type AttributeValueDraft = {
	valueId: number;
	originalValueName: string;
	valueUnit: string;
};

export type WholesaleRowDraft = {
	minCount: string;
	maxCount: string;
	unitPrice: string;
};

export type ShopeeDraftExtras = {
	categoryId: string;
	logisticInfo: Array<{ logisticId: string; enabled: boolean }>;
	brandId: string;
	brandName: string;
	attributes: Record<number, AttributeValueDraft[]>;
	tierVariations: TierDraft[];
	productDimension: DimensionDraft;
	useVariantShipping: boolean;
	minPurchaseLimit: string;
	wholesale: WholesaleRowDraft[];
	isPreOrder: boolean;
	daysToShip: string;
	condition: 'NEW' | 'USED';
	itemDangerous: 0 | 1;
};

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function toTrimmedString(value: unknown): string {
	return typeof value === 'string' ? value.trim() : '';
}

function toFiniteNumber(value: unknown): number | null {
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

function toPositiveSafeInteger(value: unknown): number | null {
	const parsed = toFiniteNumber(value);
	if (parsed === null || !Number.isSafeInteger(parsed) || parsed <= 0) {
		return null;
	}
	return parsed;
}

function toNonNegativeSafeInteger(value: unknown): number | null {
	const parsed = toFiniteNumber(value);
	if (parsed === null || !Number.isSafeInteger(parsed) || parsed < 0) {
		return null;
	}
	return parsed;
}

function toDecimalText(value: unknown): string {
	if (typeof value === 'string') {
		return value.trim();
	}
	if (typeof value === 'number' && Number.isFinite(value)) {
		return String(value);
	}
	return '';
}

function toIntegerText(value: unknown, minimum: number): string {
	const parsed = toFiniteNumber(value);
	if (parsed === null || !Number.isSafeInteger(parsed) || parsed < minimum) {
		return '';
	}
	return String(parsed);
}

export function createEmptyDimension(): DimensionDraft {
	return {
		packageLengthCm: '',
		packageWidthCm: '',
		packageHeightCm: ''
	};
}

function readDimensionDraft(value: unknown): DimensionDraft {
	if (!isRecord(value)) {
		return createEmptyDimension();
	}
	return {
		packageLengthCm: toDecimalText(value.packageLengthCm),
		packageWidthCm: toDecimalText(value.packageWidthCm),
		packageHeightCm: toDecimalText(value.packageHeightCm)
	};
}

function readLogisticInfo(value: unknown): Array<{ logisticId: string; enabled: boolean }> {
	if (!Array.isArray(value)) {
		return [];
	}
	const rows: Array<{ logisticId: string; enabled: boolean }> = [];
	for (const entry of value) {
		if (!isRecord(entry)) {
			continue;
		}
		const logisticId = toIntegerText(entry.logisticId, 1);
		if (logisticId === '') {
			continue;
		}
		rows.push({ logisticId, enabled: entry.enabled === true });
	}
	return rows;
}

function readBrand(value: unknown): { brandId: string; brandName: string } {
	if (!isRecord(value)) {
		return { brandId: '', brandName: '' };
	}
	return {
		brandId: toIntegerText(value.brandId, 0),
		brandName: toTrimmedString(value.originalBrandName) || toTrimmedString(value.brandName)
	};
}

function readAttributeValueDrafts(value: unknown): AttributeValueDraft[] {
	if (!Array.isArray(value)) {
		return [];
	}
	const values: AttributeValueDraft[] = [];
	for (const entry of value) {
		if (!isRecord(entry)) {
			continue;
		}
		const valueId = toNonNegativeSafeInteger(entry.valueId);
		if (valueId === null) {
			continue;
		}
		values.push({
			valueId,
			originalValueName:
				toTrimmedString(entry.originalValueName) || toTrimmedString(entry.valueName),
			valueUnit: toTrimmedString(entry.valueUnit)
		});
	}
	return values;
}

function readAttributeMap(value: unknown): Record<number, AttributeValueDraft[]> {
	const attributes: Record<number, AttributeValueDraft[]> = {};
	if (Array.isArray(value)) {
		for (const entry of value) {
			if (!isRecord(entry)) {
				continue;
			}
			const attributeId = toPositiveSafeInteger(entry.attributeId);
			if (attributeId === null) {
				continue;
			}
			attributes[attributeId] = readAttributeValueDrafts(entry.attributeValueList);
		}
		return attributes;
	}
	if (isRecord(value)) {
		for (const [key, entry] of Object.entries(value)) {
			const attributeId = toPositiveSafeInteger(key);
			if (attributeId === null) {
				continue;
			}
			const list = isRecord(entry) ? entry.attributeValueList : entry;
			attributes[attributeId] = readAttributeValueDrafts(list);
		}
	}
	return attributes;
}

function readTierVariations(value: unknown): TierDraft[] {
	if (!Array.isArray(value)) {
		return [];
	}
	const tiers: TierDraft[] = [];
	for (const entry of value) {
		if (!isRecord(entry)) {
			continue;
		}
		let rawOptions: unknown[] = [];
		if (Array.isArray(entry.options)) {
			rawOptions = entry.options;
		} else if (Array.isArray(entry.variationOptions)) {
			rawOptions = entry.variationOptions;
		}
		const variationOptions: TierOptionDraft[] = [];
		for (const rawOption of rawOptions) {
			if (!isRecord(rawOption)) {
				continue;
			}
			variationOptions.push({
				variationOptionName:
					toTrimmedString(rawOption.variationOptionName) || toTrimmedString(rawOption.name),
				imageUrl: toTrimmedString(rawOption.imageUrl) || toTrimmedString(rawOption.imageId)
			});
		}
		tiers.push({
			variationName: toTrimmedString(entry.variationName) || toTrimmedString(entry.name),
			variationOptions
		});
	}
	return tiers;
}

function readWholesale(value: unknown): WholesaleRowDraft[] {
	if (!Array.isArray(value)) {
		return [];
	}
	const rows: WholesaleRowDraft[] = [];
	for (const entry of value) {
		if (!isRecord(entry)) {
			continue;
		}
		rows.push({
			minCount: toIntegerText(entry.minCount, 1),
			maxCount: toIntegerText(entry.maxCount, 0),
			unitPrice: toDecimalText(entry.unitPrice)
		});
	}
	return rows;
}

function readPreOrder(value: unknown): { isPreOrder: boolean; daysToShip: string } {
	if (!isRecord(value)) {
		return { isPreOrder: false, daysToShip: '' };
	}
	return {
		isPreOrder: value.isPreOrder === true,
		daysToShip: toIntegerText(value.daysToShip, 1)
	};
}

function readTierIndexes(value: unknown): number[] {
	if (!Array.isArray(value)) {
		return [];
	}
	const indexes: number[] = [];
	for (const entry of value) {
		const parsed = toNonNegativeSafeInteger(entry);
		if (parsed === null) {
			return [];
		}
		indexes.push(parsed);
	}
	return indexes;
}

export function createInitialShopeeExtras(
	channelAttributes: Record<string, unknown> | null,
	variantCount: number
): ShopeeDraftExtras {
	const source = channelAttributes ?? {};
	const brand = readBrand(source.brand);
	const preOrder = readPreOrder(source.preOrder);
	const rawVariantDimensions = source.variantDimensions;
	const useVariantShipping =
		variantCount > 1 &&
		Array.isArray(rawVariantDimensions) &&
		rawVariantDimensions.some((entry) => isRecord(entry));

	return {
		categoryId: toIntegerText(source.categoryId, 1),
		logisticInfo: readLogisticInfo(source.logisticInfo),
		brandId: brand.brandId,
		brandName: brand.brandName,
		attributes: readAttributeMap(source.attributeList),
		tierVariations: readTierVariations(source.tierVariations),
		productDimension: readDimensionDraft(source.dimension),
		useVariantShipping,
		minPurchaseLimit: toIntegerText(source.minPurchaseLimit, 1),
		wholesale: readWholesale(source.wholesale),
		isPreOrder: preOrder.isPreOrder,
		daysToShip: preOrder.daysToShip,
		condition: source.condition === 'USED' ? 'USED' : 'NEW',
		itemDangerous: source.itemDangerous === 1 ? 1 : 0
	};
}

export function createInitialVariantRows(
	variants: Array<{
		externalVariantId: string | null;
		sku: string | null;
		name: string;
		price: DecimalValue;
		stock: number;
		weightGram: number | null;
		imageUrl: string | null;
	}>,
	channelAttributes: Record<string, unknown> | null
): VariantRowDraft[] {
	const variantDimensionsValue = channelAttributes?.variantDimensions;
	const rawVariantDimensions: unknown[] = Array.isArray(variantDimensionsValue)
		? variantDimensionsValue
		: [];
	const variantTierIndexesValue = channelAttributes?.variantTierIndexes;
	const rawVariantTierIndexes: unknown[] = Array.isArray(variantTierIndexesValue)
		? variantTierIndexesValue
		: [];

	return variants.map((variant, index) => {
		const dimensionEntry = rawVariantDimensions[index];
		const tierIndexesEntry = rawVariantTierIndexes[index];
		return {
			externalVariantId: variant.externalVariantId,
			sku: variant.sku === null ? '' : variant.sku,
			name: variant.name,
			price: toDecimalText(variant.price),
			stock: toIntegerText(variant.stock, 0),
			weightGram: variant.weightGram === null ? '' : toIntegerText(variant.weightGram, 0),
			imageUrl: variant.imageUrl === null ? '' : variant.imageUrl,
			dimension: readDimensionDraft(dimensionEntry),
			tierIndexes: readTierIndexes(tierIndexesEntry)
		};
	});
}

export function parseDimensionDraft(
	draft: DimensionDraft,
	label: string
):
	| { ok: true; value: { packageLengthCm: number; packageWidthCm: number; packageHeightCm: number } | null }
	| { ok: false; message: string } {
	const lengthText = draft.packageLengthCm.trim();
	const widthText = draft.packageWidthCm.trim();
	const heightText = draft.packageHeightCm.trim();
	const blankCount =
		(lengthText === '' ? 1 : 0) +
		(widthText === '' ? 1 : 0) +
		(heightText === '' ? 1 : 0);
	if (blankCount === 3) {
		return { ok: true, value: null };
	}
	if (blankCount > 0) {
		return { ok: false, message: `${label} harus diisi lengkap (panjang, lebar, tinggi).` };
	}

	const packageLengthCm = Number(lengthText);
	if (!Number.isFinite(packageLengthCm) || packageLengthCm <= 0) {
		return { ok: false, message: `${label} panjang harus berupa angka lebih dari 0.` };
	}
	const packageWidthCm = Number(widthText);
	if (!Number.isFinite(packageWidthCm) || packageWidthCm <= 0) {
		return { ok: false, message: `${label} lebar harus berupa angka lebih dari 0.` };
	}
	const packageHeightCm = Number(heightText);
	if (!Number.isFinite(packageHeightCm) || packageHeightCm <= 0) {
		return { ok: false, message: `${label} tinggi harus berupa angka lebih dari 0.` };
	}

	return { ok: true, value: { packageLengthCm, packageWidthCm, packageHeightCm } };
}

export function buildShopeeChannelAttributes(
	extras: ShopeeDraftExtras,
	variants: VariantRowDraft[],
	mode: 'save' | 'publish'
): { ok: true; value: Record<string, unknown> } | { ok: false; message: string } {
	const categoryId = toPositiveSafeInteger(extras.categoryId);
	if (categoryId === null) {
		if (extras.categoryId.trim() === '') {
			return { ok: false, message: 'categoryId Shopee wajib diisi.' };
		}
		return { ok: false, message: 'categoryId Shopee harus berupa bilangan bulat positif.' };
	}

	const logisticInfo: Array<{ logisticId: number; enabled: boolean }> = [];
	for (let index = 0; index < extras.logisticInfo.length; index += 1) {
		const row = extras.logisticInfo[index];
		if (row === undefined) {
			continue;
		}
		const rawLogisticId = row.logisticId.trim();
		if (rawLogisticId === '') {
			continue;
		}
		const logisticId = toPositiveSafeInteger(rawLogisticId);
		if (logisticId === null) {
			return {
				ok: false,
				message: `logisticId layanan pengiriman ke-${index + 1} harus berupa bilangan bulat positif.`
			};
		}
		logisticInfo.push({ logisticId, enabled: row.enabled === true });
	}
	if (mode === 'publish') {
		const enabledCount = logisticInfo.filter((entry) => entry.enabled).length;
		if (enabledCount === 0) {
			return {
				ok: false,
				message: 'logisticInfo wajib berisi minimal 1 layanan pengiriman yang aktif.'
			};
		}
	}

	const value: Record<string, unknown> = { categoryId, logisticInfo };

	const brandIdText = extras.brandId.trim();
	const brandName = extras.brandName.trim();
	if (brandIdText !== '' && brandName !== '') {
		const brandId = toNonNegativeSafeInteger(brandIdText);
		if (brandId === null) {
			return { ok: false, message: 'brandId Shopee harus berupa bilangan bulat tidak negatif.' };
		}
		value.brand = { brandId, originalBrandName: brandName };
	}

	const attributeList: Array<Record<string, unknown>> = [];
	for (const [rawAttributeId, drafts] of Object.entries(extras.attributes)) {
		const attributeId = toPositiveSafeInteger(rawAttributeId);
		if (attributeId === null) {
			continue;
		}
		const attributeValueList: Array<Record<string, unknown>> = [];
		for (const draft of drafts) {
			const originalValueName = draft.originalValueName.trim();
			if (originalValueName === '') {
				continue;
			}
			const valueId = toNonNegativeSafeInteger(draft.valueId);
			if (valueId === null) {
				return {
					ok: false,
					message: `valueId atribut ${attributeId} harus berupa bilangan bulat tidak negatif.`
				};
			}
			const entry: Record<string, unknown> = { valueId, originalValueName };
			const valueUnit = draft.valueUnit.trim();
			if (valueUnit !== '') {
				entry.valueUnit = valueUnit;
			}
			attributeValueList.push(entry);
		}
		if (attributeValueList.length > 0) {
			attributeList.push({ attributeId, attributeValueList });
		}
	}
	if (attributeList.length > 0) {
		value.attributeList = attributeList;
	}

	if (!extras.useVariantShipping) {
		const dimension = parseDimensionDraft(extras.productDimension, 'Dimensi produk');
		if (!dimension.ok) {
			return dimension;
		}
		if (dimension.value !== null) {
			value.dimension = dimension.value;
		}
	} else if (variants.length > 1) {
		const variantDimensions: Array<{
			packageLengthCm: number;
			packageWidthCm: number;
			packageHeightCm: number;
		} | null> = [];
		for (let index = 0; index < variants.length; index += 1) {
			const variant = variants[index];
			if (variant === undefined) {
				continue;
			}
			const dimension = parseDimensionDraft(variant.dimension, `Dimensi varian ke-${index + 1}`);
			if (!dimension.ok) {
				return dimension;
			}
			variantDimensions.push(dimension.value);
		}
		value.variantDimensions = variantDimensions;
	}

	const minPurchaseLimitText = extras.minPurchaseLimit.trim();
	if (minPurchaseLimitText !== '') {
		const minPurchaseLimit = toPositiveSafeInteger(minPurchaseLimitText);
		if (minPurchaseLimit === null) {
			return { ok: false, message: 'minPurchaseLimit harus berupa bilangan bulat positif.' };
		}
		value.minPurchaseLimit = minPurchaseLimit;
	}

	const wholesale: Array<{ minCount: number; maxCount: number; unitPrice: number }> = [];
	for (let index = 0; index < extras.wholesale.length; index += 1) {
		const row = extras.wholesale[index];
		if (row === undefined) {
			continue;
		}
		const minCountText = row.minCount.trim();
		const maxCountText = row.maxCount.trim();
		const unitPriceText = row.unitPrice.trim();
		if (minCountText === '' && maxCountText === '' && unitPriceText === '') {
			continue;
		}
		if (minCountText === '' || maxCountText === '' || unitPriceText === '') {
			if (mode === 'save') {
				continue;
			}
			return {
				ok: false,
				message: `Harga grosir baris ke-${index + 1} harus diisi lengkap (min, max, harga).`
			};
		}
		const minCount = toPositiveSafeInteger(minCountText);
		if (minCount === null) {
			return {
				ok: false,
				message: `Harga grosir baris ke-${index + 1}: minCount harus bilangan bulat positif.`
			};
		}
		const maxCount = toNonNegativeSafeInteger(maxCountText);
		if (maxCount === null) {
			return {
				ok: false,
				message: `Harga grosir baris ke-${index + 1}: maxCount harus bilangan bulat tidak negatif.`
			};
		}
		if (maxCount < minCount) {
			return {
				ok: false,
				message: `Harga grosir baris ke-${index + 1}: maxCount tidak boleh kurang dari minCount.`
			};
		}
		const unitPrice = toFiniteNumber(unitPriceText);
		if (unitPrice === null || unitPrice < 0) {
			return {
				ok: false,
				message: `Harga grosir baris ke-${index + 1}: unitPrice harus berupa angka tidak negatif.`
			};
		}
		wholesale.push({ minCount, maxCount, unitPrice });
	}
	if (wholesale.length > 0) {
		value.wholesale = wholesale;
	}

	const preOrder: Record<string, unknown> = { isPreOrder: extras.isPreOrder };
	if (extras.isPreOrder) {
		const daysToShipText = extras.daysToShip.trim();
		if (daysToShipText !== '') {
			const daysToShip = toPositiveSafeInteger(daysToShipText);
			if (daysToShip === null) {
				return {
					ok: false,
					message: 'daysToShip pre-order harus berupa bilangan bulat positif.'
				};
			}
			preOrder.daysToShip = daysToShip;
		}
	}
	value.preOrder = preOrder;
	value.condition = extras.condition;
	value.itemDangerous = extras.itemDangerous;

	if (extras.tierVariations.length > 0 && variants.length > 1) {
		if (extras.tierVariations.length > 2) {
			return { ok: false, message: 'tierVariations maksimal 2 tier.' };
		}
		const tierVariations: Array<Record<string, unknown>> = [];
		for (let tierIndex = 0; tierIndex < extras.tierVariations.length; tierIndex += 1) {
			const tier = extras.tierVariations[tierIndex];
			if (tier === undefined) {
				continue;
			}
			const variationName = tier.variationName.trim();
			if (variationName === '') {
				return {
					ok: false,
					message: `Nama variasi tier ke-${tierIndex + 1} wajib diisi.`
				};
			}
			if (tier.variationOptions.length === 0) {
				return {
					ok: false,
					message: `Tier ke-${tierIndex + 1} wajib memiliki minimal 1 opsi.`
				};
			}
			const options: Array<Record<string, unknown>> = [];
			for (
				let optionIndex = 0;
				optionIndex < tier.variationOptions.length;
				optionIndex += 1
			) {
				const option = tier.variationOptions[optionIndex];
				if (option === undefined) {
					continue;
				}
				const variationOptionName = option.variationOptionName.trim();
				if (variationOptionName === '') {
					return {
						ok: false,
						message: `Opsi tier ke-${tierIndex + 1} ke-${optionIndex + 1} wajib diisi.`
					};
				}
				const optionPayload: Record<string, unknown> = { variationOptionName };
				const imageUrl = option.imageUrl.trim();
				if (imageUrl !== '') {
					optionPayload.imageUrl = imageUrl;
				}
				options.push(optionPayload);
			}
			tierVariations.push({ variationId: tierIndex + 1, variationName, options });
		}
		value.tierVariations = tierVariations;

		const variantTierIndexes: number[][] = [];
		for (let variantIndex = 0; variantIndex < variants.length; variantIndex += 1) {
			const variant = variants[variantIndex];
			if (variant === undefined) {
				continue;
			}
			if (variant.tierIndexes.length !== tierVariations.length) {
				return {
					ok: false,
					message: `Indeks tier varian ke-${variantIndex + 1} harus berisi ${tierVariations.length} nilai.`
				};
			}
			const indexes: number[] = [];
			for (let tierIndex = 0; tierIndex < variant.tierIndexes.length; tierIndex += 1) {
				const indexValue = variant.tierIndexes[tierIndex];
				const tier = extras.tierVariations[tierIndex];
				if (
					indexValue === undefined ||
					tier === undefined ||
					!Number.isSafeInteger(indexValue) ||
					indexValue < 0 ||
					indexValue >= tier.variationOptions.length
				) {
					return {
						ok: false,
						message: `Indeks tier varian ke-${variantIndex + 1} di luar rentang opsi tier.`
					};
				}
				indexes.push(indexValue);
			}
			variantTierIndexes.push(indexes);
		}
		value.variantTierIndexes = variantTierIndexes;
	}

	return { ok: true, value };
}

export function resolveEffectiveProductWeightGram(
	productWeightText: string,
	variants: VariantRowDraft[],
	useVariantShipping: boolean
): number | null {
	const parseWeight = (value: string): number | null => {
		const trimmed = value.trim();
		if (!/^\d+$/.test(trimmed)) {
			return null;
		}
		const parsed = Number(trimmed);
		return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
	};

	if (!useVariantShipping) {
		return parseWeight(productWeightText);
	}

	let maxWeightGram: number | null = null;
	for (const variant of variants) {
		const weightGram = parseWeight(variant.weightGram);
		if (weightGram === null) {
			continue;
		}
		if (maxWeightGram === null || weightGram > maxWeightGram) {
			maxWeightGram = weightGram;
		}
	}
	return maxWeightGram;
}

function cloneDimension(dimension: DimensionDraft): DimensionDraft {
	return {
		packageLengthCm: dimension.packageLengthCm,
		packageWidthCm: dimension.packageWidthCm,
		packageHeightCm: dimension.packageHeightCm
	};
}

type TierCombination = {
	indexes: number[];
	optionNames: string[];
};

function collectTierCombinations(
	tiers: TierDraft[],
	tierIndex: number,
	currentIndexes: number[],
	currentOptionNames: string[],
	combinations: TierCombination[]
): void {
	if (tierIndex >= tiers.length) {
		combinations.push({
			indexes: [...currentIndexes],
			optionNames: [...currentOptionNames]
		});
		return;
	}
	const tier = tiers[tierIndex];
	if (tier === undefined) {
		return;
	}
	for (let optionIndex = 0; optionIndex < tier.variationOptions.length; optionIndex += 1) {
		const option = tier.variationOptions[optionIndex];
		if (option === undefined) {
			continue;
		}
		currentIndexes.push(optionIndex);
		currentOptionNames.push(option.variationOptionName.trim());
		collectTierCombinations(
			tiers,
			tierIndex + 1,
			currentIndexes,
			currentOptionNames,
			combinations
		);
		currentIndexes.pop();
		currentOptionNames.pop();
	}
}

export function rebuildVariantsFromTiers(
	tiers: TierDraft[],
	existing: VariantRowDraft[]
): VariantRowDraft[] {
	const activeTiers = tiers.slice(0, 2);
	if (activeTiers.length === 0) {
		return [];
	}
	for (const tier of activeTiers) {
		if (tier.variationOptions.length === 0) {
			return [];
		}
	}

	const existingByKey = new Map<string, VariantRowDraft>();
	for (const row of existing) {
		const key = row.tierIndexes.join('|');
		if (!existingByKey.has(key)) {
			existingByKey.set(key, row);
		}
	}

	const combinations: TierCombination[] = [];
	collectTierCombinations(activeTiers, 0, [], [], combinations);

	const variants: VariantRowDraft[] = [];
	for (const combination of combinations) {
		const name = combination.optionNames.filter((part) => part !== '').join(' / ');
		const match = existingByKey.get(combination.indexes.join('|'));
		if (match === undefined) {
			variants.push({
				externalVariantId: null,
				sku: '',
				name,
				price: '',
				stock: '',
				weightGram: '',
				imageUrl: '',
				dimension: createEmptyDimension(),
				tierIndexes: [...combination.indexes]
			});
			continue;
		}
		variants.push({
			externalVariantId: match.externalVariantId,
			sku: match.sku,
			name,
			price: match.price,
			stock: match.stock,
			weightGram: match.weightGram,
			imageUrl: match.imageUrl,
			dimension: cloneDimension(match.dimension),
			tierIndexes: [...combination.indexes]
		});
	}
	return variants;
}

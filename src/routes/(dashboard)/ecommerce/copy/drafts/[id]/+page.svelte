<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { applyAction, deserialize } from '$app/forms';
	import { Badge } from '#lib/components/ui/badge/index.ts';
	import { Button, buttonVariants } from '#lib/components/ui/button/index.ts';
	import {
		Card,
		CardContent,
		CardDescription,
		CardHeader,
		CardTitle
	} from '#lib/components/ui/card/index.ts';
	import { Input } from '#lib/components/ui/input/index.ts';
	import { Label } from '#lib/components/ui/label/index.ts';
	import { Textarea } from '#lib/components/ui/textarea/index.ts';
	import { CategorySelectDialog } from '#lib/components/common/index.ts';
	import ProductForm from '#lib/components/product/ProductForm.svelte';
	import { i18n } from '#lib/i18n/index.ts';
	import type { DraftItem, ShopeeCategoryNode } from '#lib/types/product-copy.ts';
	import ProductMediaDropzone from './ProductMediaDropzone.svelte';
	import ShopeeDynamicAttributesSection from './ShopeeDynamicAttributesSection.svelte';
	import SalesInfoSection from './SalesInfoSection.svelte';
	import ShippingSection from './ShippingSection.svelte';
	import OtherInfoSection from './OtherInfoSection.svelte';
	import {
		buildShopeeChannelAttributes,
		createEmptyDimension,
		createInitialShopeeExtras,
		createInitialVariantRows,
		resolveEffectiveProductWeightGram
	} from './shopee-draft-state.ts';
	import type {
		DimensionDraft,
		ShopeeDraftExtras,
		VariantRowDraft
	} from './shopee-draft-state.ts';
	import { findCategoryBreadcrumbById, isLeafCategoryNode } from './shopee-picker-utils.ts';
	import type { ActionData, PageData } from './$types';

	type Readiness = {
		ready: boolean;
		missingFields: string[];
		unsupportedChannel: boolean;
	};

	type Banner = { kind: 'success' | 'warning' | 'error'; message: string };

	type SubmitMode = 'save' | 'publish';

	type PayloadVariant = {
		externalVariantId: string | null;
		sku: string | null;
		name: string;
		price: number;
		stock: number;
		weightGram: number | null;
		imageUrl: string | null;
	};

	type DraftPayload = {
		title?: string;
		description?: string | null;
		sku?: string;
		price?: number;
		stock?: number;
		weightGram?: number | null;
		thumbnailUrl?: string | null;
		images?: string[];
		variants?: PayloadVariant[];
		channelAttributes?: Record<string, unknown>;
		warehouseId?: string;
		targetCategoryId?: string;
	};

	type BuildResult = { ok: true; payload: DraftPayload } | { ok: false; message: string };

	type OptionalNumberResult =
		| { ok: true; value: number | null }
		| { ok: false; message: string };

	type VariantPayloadResult =
		| { ok: true; value: PayloadVariant }
		| { ok: false; message: string };

	type DialogCategoryNode = {
		id: string;
		name: string;
		nameId?: string;
		children?: DialogCategoryNode[];
	};

	let { data, form }: { data: PageData; form: ActionData } = $props();

	const draftSnapshot: DraftItem | null = untrack(() => data.draft);
	const targetChannel = untrack(() => draftSnapshot?.targetChannel ?? 'INTERNAL');
	const isShopee = targetChannel === 'SHOPEE';
	const targetStoreId = untrack(() => draftSnapshot?.targetStoreId ?? '');
	const targetWarehouseId = untrack(() => draftSnapshot?.targetWarehouseId ?? '');
	const targetCategoryId = untrack(() => draftSnapshot?.targetCategoryId ?? '');
	const channelLabel =
		targetChannel === 'SHOPEE'
			? 'Shopee'
			: targetChannel === 'INTERNAL'
				? 'Internal'
				: targetChannel;

	const initialPriceText = untrack(() =>
		toDecimalText(draftSnapshot === null ? null : draftSnapshot.price)
	);
	const initialStockText = untrack(() =>
		draftSnapshot === null ? '' : String(draftSnapshot.stock)
	);
	const initialWeightText = untrack(() => {
		if (draftSnapshot === null || draftSnapshot.weightGram === null) {
			return '';
		}
		return String(draftSnapshot.weightGram);
	});
	const initialVariantRows = untrack(() =>
		createInitialVariantRows(
			draftSnapshot === null ? [] : draftSnapshot.variants,
			draftSnapshot === null ? null : draftSnapshot.channelAttributes
		)
	);
	const initialExtras = untrack(() =>
		createInitialShopeeExtras(
			draftSnapshot === null ? null : draftSnapshot.channelAttributes,
			draftSnapshot === null ? 0 : draftSnapshot.variants.length
		)
	);
	const hasInitialTierVariations = initialExtras.tierVariations.length > 0;
	const initialSingleVariant = initialVariantRows[0];

	let title = $state(untrack(() => draftSnapshot?.title ?? ''));
	let description = $state(untrack(() => draftSnapshot?.description ?? ''));
	let sku = $state(untrack(() => draftSnapshot?.sku ?? ''));
	let price = $state(initialPriceText);
	let stock = $state(initialStockText);
	let weightGram = $state(initialWeightText);
	let images = $state<string[]>(
		untrack(() => (draftSnapshot === null ? [] : [...draftSnapshot.images]))
	);

	let variants = $state<VariantRowDraft[]>(initialVariantRows);
	let shopeeExtras = $state<ShopeeDraftExtras>(initialExtras);
	let singlePrice = $state(
		pickInitialSingleText(initialSingleVariant, 'price', initialPriceText, hasInitialTierVariations)
	);
	let singleStock = $state(
		pickInitialSingleText(initialSingleVariant, 'stock', initialStockText, hasInitialTierVariations)
	);

	let isSubmitting = $state(false);
	let localError = $state<string | null>(null);

	let categoryDialogOpen = $state(false);
	let categorySelectionError = $state<string | null>(null);
	let categoriesTree = $state<ShopeeCategoryNode[]>([]);
	let categoriesLoading = $state(false);
	let categoriesError = $state<string | null>(null);

	// Plain (non-reactive) request bookkeeping so effects/fetches never self-trigger loops.
	let categoriesRequestId = 0;
	let categoriesController: AbortController | null = null;

	const categoryBreadcrumb = $derived(
		findCategoryBreadcrumbById(categoriesTree, shopeeExtras.categoryId, i18n.locale)
	);
	const dialogCategories = $derived(toDialogCategoryNodes(categoriesTree));

	const banners = $derived.by<Banner[]>(() => {
		const list = buildServerBanners(form);
		if (localError !== null) {
			list.unshift({ kind: 'error', message: localError });
		}
		return list;
	});

	onMount(() => {
		if (isShopee) {
			void loadShopeeCategories();
		}
		return () => {
			categoriesController?.abort();
		};
	});

	function isRecord(value: unknown): value is Record<string, unknown> {
		return typeof value === 'object' && value !== null && !Array.isArray(value);
	}

	function toDecimalText(value: number | string | null): string {
		if (value === null) {
			return '';
		}
		return typeof value === 'number' ? String(value) : value;
	}

	function pickInitialSingleText(
		variant: VariantRowDraft | undefined,
		field: 'price' | 'stock',
		fallback: string,
		hasTiers: boolean
	): string {
		if (hasTiers) {
			return '';
		}
		if (variant === undefined) {
			return fallback;
		}
		const value = variant[field].trim();
		return value === '' ? fallback : value;
	}

	function readStringArray(value: unknown): string[] {
		if (!Array.isArray(value)) {
			return [];
		}
		const items: string[] = [];
		for (const entry of value) {
			if (typeof entry === 'string') {
				items.push(entry);
			}
		}
		return items;
	}

	function readReadiness(value: unknown): Readiness | null {
		if (!isRecord(value)) {
			return null;
		}
		if (typeof value.ready !== 'boolean' || typeof value.unsupportedChannel !== 'boolean') {
			return null;
		}
		if (!Array.isArray(value.missingFields)) {
			return null;
		}
		const missingFields: string[] = [];
		for (const entry of value.missingFields) {
			if (typeof entry === 'string') {
				missingFields.push(entry);
			}
		}
		return {
			ready: value.ready,
			missingFields,
			unsupportedChannel: value.unsupportedChannel
		};
	}

	function buildReadinessWarning(readiness: Readiness): string {
		if (readiness.unsupportedChannel) {
			return 'Draft tersimpan, tetapi publikasi ke channel ini belum diimplementasikan (501).';
		}
		if (readiness.missingFields.length === 0) {
			return 'Draft tersimpan, tetapi belum siap dipublikasikan.';
		}
		return `Draft tersimpan, tetapi belum siap dipublikasikan. Field belum lengkap atau tidak valid: ${readiness.missingFields.join(', ')}.`;
	}

	function buildServerBanners(value: unknown): Banner[] {
		if (!isRecord(value)) {
			return [];
		}
		const banners: Banner[] = [];
		const message = typeof value.message === 'string' ? value.message.trim() : '';
		if (message !== '') {
			banners.push({ kind: 'error', message });
			const missingFields = readStringArray(value.missingFields);
			if (missingFields.length > 0) {
				banners.push({
					kind: 'warning',
					message: `Field belum lengkap atau tidak valid: ${missingFields.join(', ')}.`
				});
			}
			return banners;
		}
		if (value.action === 'save') {
			banners.push({ kind: 'success', message: 'Draft berhasil disimpan.' });
			const readiness = readReadiness(value.readiness);
			if (readiness !== null && !readiness.ready) {
				banners.push({ kind: 'warning', message: buildReadinessWarning(readiness) });
			}
		}
		return banners;
	}

	function buildPublishReadinessMessage(missingFields: string[]): string {
		if (missingFields.length === 0) {
			return 'Draft belum siap dipublikasikan.';
		}
		return `Draft belum siap dipublikasikan. Field belum lengkap atau tidak valid: ${missingFields.join(', ')}.`;
	}

	function toDraftNumber(value: number | string | null): number {
		if (value === null) {
			return 0;
		}
		const parsed = typeof value === 'number' ? value : Number(value);
		return Number.isFinite(parsed) ? parsed : 0;
	}

	const internalDraftData = $derived.by(() => {
		if (draftSnapshot === null) {
			return null;
		}
		const primaryThumb = draftSnapshot.thumbnailUrl;
		return {
			id: draftSnapshot.id,
			title: draftSnapshot.title,
			sku: draftSnapshot.sku ?? '',
			description: draftSnapshot.description ?? '',
			price: toDraftNumber(draftSnapshot.price),
			stock: draftSnapshot.stock,
			weightGram: draftSnapshot.weightGram ?? 0,
			categoryId: draftSnapshot.targetCategoryId,
			brandId: draftSnapshot.targetBrandId,
			warehouseId: draftSnapshot.targetWarehouseId,
			images: draftSnapshot.images.map((url, index) => ({
				id: `draft-image-${index}`,
				url,
				altText: `Image ${index + 1}`,
				isPrimary: primaryThumb !== null ? url === primaryThumb : index === 0
			})),
			variants: draftSnapshot.variants.map((variant) => ({
				id: variant.externalVariantId ?? undefined,
				name: variant.name,
				sku: variant.sku ?? '',
				price: toDraftNumber(variant.price),
				stock: variant.stock,
				weightGram: variant.weightGram ?? 0,
				image: variant.imageUrl
			}))
		};
	});

	async function submitDraftAction(
		action: 'save' | 'publish',
		payload: Record<string, unknown>
	): Promise<{ ok: boolean; message?: string }> {
		const formData = new FormData();
		formData.set('payload', JSON.stringify(payload));
		formData.set('conflictPolicy', 'FAIL');
		try {
			const response = await fetch(`?/${action}`, {
				method: 'POST',
				headers: {
					accept: 'application/json',
					'x-sveltekit-action': 'true'
				},
				body: formData
			});
			const result = deserialize(await response.text());
			await applyAction(result);
			if (result.type === 'success' || result.type === 'redirect') {
				return { ok: true };
			}
			if (result.type === 'failure') {
				const failureData = isRecord(result.data) ? result.data : null;
				const failureMessage = failureData?.message;
				return {
					ok: false,
					message: typeof failureMessage === 'string' ? failureMessage : ''
				};
			}
			return { ok: false, message: 'Terjadi kesalahan pada server.' };
		} catch (error) {
			return {
				ok: false,
				message: error instanceof Error ? error.message : 'Gagal memproses draft.'
			};
		}
	}

	function parseOptionalNumber(raw: string, label: string): OptionalNumberResult {
		const trimmed = raw.trim();
		if (trimmed === '') {
			return { ok: true, value: null };
		}
		const parsed = Number(trimmed);
		if (!Number.isFinite(parsed) || parsed < 0) {
			return { ok: false, message: `${label} harus berupa angka tidak negatif.` };
		}
		return { ok: true, value: parsed };
	}

	function parseOptionalInteger(raw: string, label: string): OptionalNumberResult {
		const trimmed = raw.trim();
		if (trimmed === '') {
			return { ok: true, value: null };
		}
		const parsed = Number(trimmed);
		if (!Number.isFinite(parsed) || !Number.isInteger(parsed) || parsed < 0) {
			return { ok: false, message: `${label} harus berupa bilangan bulat tidak negatif.` };
		}
		return { ok: true, value: parsed };
	}

	function toPayloadVariant(row: VariantRowDraft, index: number): VariantPayloadResult {
		const prefix = `Varian ke-${index + 1}: `;
		const name = row.name.trim();
		if (name === '') {
			return { ok: false, message: `${prefix}name tidak boleh kosong.` };
		}
		const priceResult = parseOptionalNumber(row.price, `${prefix}price`);
		if (!priceResult.ok) {
			return { ok: false, message: priceResult.message };
		}
		if (priceResult.value === null) {
			return { ok: false, message: `${prefix}price wajib diisi.` };
		}
		const stockResult = parseOptionalInteger(row.stock, `${prefix}stock`);
		if (!stockResult.ok) {
			return { ok: false, message: stockResult.message };
		}
		if (stockResult.value === null) {
			return { ok: false, message: `${prefix}stock wajib diisi.` };
		}
		const weightResult = parseOptionalInteger(row.weightGram, `${prefix}weightGram`);
		if (!weightResult.ok) {
			return { ok: false, message: weightResult.message };
		}
		const trimmedSku = row.sku.trim();
		const trimmedImage = row.imageUrl.trim();
		return {
			ok: true,
			value: {
				externalVariantId: row.externalVariantId,
				sku: trimmedSku === '' ? null : trimmedSku,
				name,
				price: priceResult.value,
				stock: stockResult.value,
				weightGram: weightResult.value,
				imageUrl: trimmedImage === '' ? null : trimmedImage
			}
		};
	}

	function buildSyncedSingleVariant(
		priceValue: number,
		stockValue: number,
		weightValue: number | null
	): VariantRowDraft {
		const existing = variants[0];
		const existingName = existing === undefined ? '' : existing.name.trim();
		const fallbackName = title.trim() !== '' ? title.trim() : 'Default';
		const dimension: DimensionDraft =
			existing === undefined
				? createEmptyDimension()
				: {
						packageLengthCm: existing.dimension.packageLengthCm,
						packageWidthCm: existing.dimension.packageWidthCm,
						packageHeightCm: existing.dimension.packageHeightCm
					};
		return {
			externalVariantId: existing === undefined ? null : existing.externalVariantId,
			sku: existing === undefined ? '' : existing.sku,
			name: existingName === '' ? fallbackName : existingName,
			price: String(priceValue),
			stock: String(stockValue),
			weightGram: weightValue === null ? '' : String(weightValue),
			imageUrl: existing === undefined ? '' : existing.imageUrl,
			dimension,
			tierIndexes: []
		};
	}

	function buildShopeePayload(mode: SubmitMode): BuildResult {
		const trimmedTitle = title.trim();
		const trimmedDescription = description.trim();
		const effectiveWeightGram = resolveEffectiveProductWeightGram(
			weightGram,
			variants,
			shopeeExtras.useVariantShipping
		);

		let channelVariants: VariantRowDraft[] = variants;
		let payloadVariants: PayloadVariant[] = [];
		let priceValue: number | null = null;
		let stockValue: number | null = null;

		if (shopeeExtras.tierVariations.length === 0) {
			const priceResult = parseOptionalNumber(singlePrice, 'Harga');
			if (!priceResult.ok) {
				return { ok: false, message: priceResult.message };
			}
			const stockResult = parseOptionalInteger(singleStock, 'Stok');
			if (!stockResult.ok) {
				return { ok: false, message: stockResult.message };
			}
			priceValue = priceResult.value;
			stockValue = stockResult.value;
			if (priceValue !== null && stockValue !== null) {
				const syncedVariant = buildSyncedSingleVariant(
					priceValue,
					stockValue,
					effectiveWeightGram
				);
				const variantResult = toPayloadVariant(syncedVariant, 0);
				if (!variantResult.ok) {
					return { ok: false, message: variantResult.message };
				}
				channelVariants = [syncedVariant];
				payloadVariants = [variantResult.value];
			}
		} else {
			let minPrice: number | null = null;
			let totalStock = 0;
			for (let index = 0; index < variants.length; index += 1) {
				const row = variants[index];
				if (row === undefined) {
					continue;
				}
				const variantResult = toPayloadVariant(row, index);
				if (!variantResult.ok) {
					return { ok: false, message: variantResult.message };
				}
				payloadVariants.push(variantResult.value);
				if (minPrice === null || variantResult.value.price < minPrice) {
					minPrice = variantResult.value.price;
				}
				totalStock += variantResult.value.stock;
			}
			if (minPrice !== null) {
				priceValue = minPrice;
			}
			if (payloadVariants.length > 0) {
				stockValue = totalStock;
			}
		}

		if (mode === 'publish') {
			const missingFields: string[] = [];
			if (trimmedTitle === '') {
				missingFields.push('title');
			}
			if (trimmedDescription === '') {
				missingFields.push('description');
			}
			if (priceValue === null || priceValue <= 0) {
				missingFields.push('price');
			}
			if (shopeeExtras.tierVariations.length === 0 && stockValue === null) {
				missingFields.push('stock');
			}
			if (effectiveWeightGram === null) {
				missingFields.push('weightGram');
			}
			if (images.length < 1) {
				missingFields.push('images');
			}
			if (missingFields.length > 0) {
				return { ok: false, message: buildPublishReadinessMessage(missingFields) };
			}
		}

		const payload: DraftPayload = {};
		if (trimmedTitle !== '') {
			payload.title = trimmedTitle;
		}
		payload.description = trimmedDescription === '' ? null : description;
		const trimmedSku = sku.trim();
		if (trimmedSku !== '') {
			payload.sku = trimmedSku;
		}
		payload.thumbnailUrl = images[0] ?? null;
		payload.images = [...images];
		payload.weightGram = effectiveWeightGram;
		if (priceValue !== null) {
			payload.price = priceValue;
		}
		if (stockValue !== null) {
			payload.stock = stockValue;
		}
		if (payloadVariants.length > 0) {
			payload.variants = payloadVariants;
		}

		const channelAttributes = buildShopeeChannelAttributes(shopeeExtras, channelVariants, mode);
		if (!channelAttributes.ok) {
			return { ok: false, message: channelAttributes.message };
		}
		const logisticInfoValue: unknown = channelAttributes.value.logisticInfo;
		if (!Array.isArray(logisticInfoValue) || logisticInfoValue.length === 0) {
			return { ok: false, message: 'logisticInfo wajib berisi minimal 1 layanan pengiriman.' };
		}
		payload.channelAttributes = channelAttributes.value;

		return { ok: true, payload };
	}

	function buildDraftPayload(mode: SubmitMode): BuildResult {
		if (!isShopee) {
			return { ok: false, message: 'Form standar tidak lagi digunakan.' };
		}
		return buildShopeePayload(mode);
	}

	function handleFormSubmit(event: SubmitEvent): void {
		const formElement = event.currentTarget;
		if (!(formElement instanceof HTMLFormElement)) {
			return;
		}
		const submitter = event.submitter;
		const mode: SubmitMode =
			submitter instanceof HTMLButtonElement && submitter.value === 'publish'
				? 'publish'
				: 'save';
		const payloadField = formElement.elements.namedItem('payload');
		if (!(payloadField instanceof HTMLInputElement)) {
			event.preventDefault();
			localError = 'Form tidak siap: field payload tidak ditemukan.';
			return;
		}
		const result = buildDraftPayload(mode);
		if (!result.ok) {
			event.preventDefault();
			localError = result.message;
			isSubmitting = false;
			return;
		}
		localError = null;
		payloadField.value = JSON.stringify(result.payload);
		isSubmitting = true;
	}

	function parseCategoryNode(value: unknown): ShopeeCategoryNode | null {
		if (!isRecord(value)) {
			return null;
		}
		if (typeof value.id !== 'string' || typeof value.name !== 'string') {
			return null;
		}
		const node: ShopeeCategoryNode = { id: value.id, name: value.name };
		if (typeof value.nameId === 'string') {
			node.nameId = value.nameId;
		}
		if (Array.isArray(value.children)) {
			const children: ShopeeCategoryNode[] = [];
			for (const child of value.children) {
				const parsedChild = parseCategoryNode(child);
				if (parsedChild !== null) {
					children.push(parsedChild);
				}
			}
			node.children = children;
		}
		return node;
	}

	function extractCategories(payload: unknown): ShopeeCategoryNode[] | null {
		if (!isRecord(payload) || !isRecord(payload.data)) {
			return null;
		}
		const rawCategories = payload.data.categories;
		if (!Array.isArray(rawCategories)) {
			return null;
		}
		const categories: ShopeeCategoryNode[] = [];
		for (const entry of rawCategories) {
			const node = parseCategoryNode(entry);
			if (node !== null) {
				categories.push(node);
			}
		}
		return categories;
	}

	function toDialogCategoryNodes(nodes: ShopeeCategoryNode[]): DialogCategoryNode[] {
		const converted: DialogCategoryNode[] = [];
		for (const node of nodes) {
			const item: DialogCategoryNode = { id: node.id, name: node.name };
			if (node.nameId !== undefined) {
				item.nameId = node.nameId;
			}
			if (node.children !== undefined) {
				item.children = toDialogCategoryNodes(node.children);
			}
			converted.push(item);
		}
		return converted;
	}

	function findShopeeCategoryById(
		nodes: ShopeeCategoryNode[],
		targetId: string
	): ShopeeCategoryNode | null {
		for (const node of nodes) {
			if (node.id === targetId) {
				return node;
			}
			if (node.children !== undefined && node.children.length > 0) {
				const found = findShopeeCategoryById(node.children, targetId);
				if (found !== null) {
					return found;
				}
			}
		}
		return null;
	}

	async function readErrorMessage(response: Response, fallback: string): Promise<string> {
		try {
			const payload: unknown = await response.json();
			if (
				isRecord(payload) &&
				typeof payload.message === 'string' &&
				payload.message.trim().length > 0
			) {
				return payload.message;
			}
		} catch {
			// Abaikan kegagalan parsing respons dan gunakan pesan default.
		}
		return fallback;
	}

	async function loadShopeeCategories(): Promise<void> {
		if (targetStoreId.trim() === '') {
			categoriesError = 'Toko tujuan tidak tersedia untuk memuat kategori Shopee.';
			return;
		}
		categoriesController?.abort();
		const controller = new AbortController();
		categoriesController = controller;
		categoriesRequestId += 1;
		const requestId = categoriesRequestId;
		categoriesLoading = true;
		categoriesError = null;
		try {
			const response = await fetch(
				`/api/product-copies/shopee/categories?storeId=${encodeURIComponent(targetStoreId)}`,
				{ signal: controller.signal }
			);
			if (requestId !== categoriesRequestId) {
				return;
			}
			if (!response.ok) {
				const message = await readErrorMessage(response, 'Gagal memuat kategori Shopee.');
				if (requestId === categoriesRequestId) {
					categoriesError = message;
				}
				return;
			}
			const payload: unknown = await response.json();
			if (requestId !== categoriesRequestId) {
				return;
			}
			const categories = extractCategories(payload);
			if (categories === null) {
				categoriesError = 'Respons kategori Shopee tidak valid.';
				return;
			}
			categoriesTree = categories;
		} catch (error) {
			if (error instanceof DOMException && error.name === 'AbortError') {
				return;
			}
			if (requestId === categoriesRequestId) {
				categoriesError = 'Gagal memuat kategori Shopee. Periksa koneksi Anda lalu coba lagi.';
			}
		} finally {
			if (requestId === categoriesRequestId) {
				categoriesLoading = false;
			}
		}
	}

	function handleReloadCategories(): void {
		void loadShopeeCategories();
	}

	function openCategoryDialog(): void {
		categorySelectionError = null;
		categoryDialogOpen = true;
		if (categoriesTree.length === 0 && !categoriesLoading && categoriesError === null) {
			void loadShopeeCategories();
		}
	}

	function handleCategorySelect(_breadcrumb: string, selectedNode?: DialogCategoryNode): void {
		if (selectedNode === undefined) {
			categorySelectionError = 'Pilih sub-kategori paling akhir (leaf).';
			return;
		}
		const match = findShopeeCategoryById(categoriesTree, selectedNode.id);
		if (match === null) {
			categorySelectionError =
				'Kategori Shopee tidak ditemukan pada daftar. Muat ulang kategori lalu coba lagi.';
			return;
		}
		if (!isLeafCategoryNode(match)) {
			categorySelectionError = 'Pilih sub-kategori paling akhir (leaf).';
			return;
		}
		categorySelectionError = null;
		shopeeExtras.categoryId = match.id;
	}
</script>

{#if draftSnapshot !== null}
	{#if isShopee}
	<form
		method="POST"
		action="?/save"
		onsubmit={handleFormSubmit}
		novalidate
		class="mx-auto flex w-full max-w-5xl flex-col gap-4 px-4 py-6"
	>
		<input type="hidden" name="payload" />
		<input type="hidden" name="conflictPolicy" value="FAIL" />

		<header class="flex flex-wrap items-center gap-2">
			<h1 class="text-xl font-semibold text-foreground">Edit Draft Produk</h1>
			<Badge variant="outline">{channelLabel}</Badge>
			<Badge variant="secondary">{draftSnapshot.status}</Badge>
		</header>

		{#each banners as banner}
			<div
				role={banner.kind === 'error' ? 'alert' : 'status'}
				class={banner.kind === 'error'
					? 'rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-900 dark:border-red-500/40 dark:bg-red-500/10 dark:text-red-200'
					: banner.kind === 'warning'
						? 'rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200'
						: 'rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900 dark:border-emerald-500/40 dark:bg-emerald-500/10 dark:text-emerald-200'}
			>
				{banner.message}
			</div>
		{/each}

			<!-- 1. Informasi Produk -->
			<Card>
				<CardHeader>
					<CardTitle>Informasi Produk</CardTitle>
					<CardDescription>
						Lengkapi informasi dasar produk yang akan dipublikasikan ke Shopee.
					</CardDescription>
				</CardHeader>
				<CardContent class="space-y-5">
					<div class="space-y-2">
						<Label for="shopee-draft-images">Foto Produk</Label>
						<ProductMediaDropzone bind:images maxImages={9} disabled={isSubmitting} />
					</div>

					<div class="space-y-1.5">
						<Label for="shopee-draft-title">Judul Produk</Label>
						<Input
							id="shopee-draft-title"
							bind:value={title}
							required
							maxlength={120}
							placeholder="Contoh: Kaos Katun Premium Unisex"
							disabled={isSubmitting}
						/>
						<p class="text-xs text-muted-foreground">Judul produk wajib diisi.</p>
					</div>

					<div class="space-y-1.5">
						<span class="text-sm font-medium">Kategori Shopee</span>
						<div class="flex flex-wrap items-center gap-2">
							<Button
								type="button"
								variant="outline"
								size="sm"
								class="h-auto min-h-8 w-full justify-start gap-2 text-left whitespace-normal"
								onclick={openCategoryDialog}
								disabled={isSubmitting}
							>
								{#if categoryBreadcrumb !== null}
									<span class="font-medium">{categoryBreadcrumb}</span>
									<Badge variant="secondary">(ID: {shopeeExtras.categoryId})</Badge>
								{:else if shopeeExtras.categoryId.trim() !== ''}
									<span class="font-medium">Kategori Shopee</span>
									<Badge variant="secondary">(ID: {shopeeExtras.categoryId})</Badge>
								{:else}
									<span class="text-muted-foreground">Pilih kategori Shopee...</span>
								{/if}
							</Button>
							{#if categoriesLoading}
								<span class="text-xs text-muted-foreground">Memuat kategori...</span>
							{/if}
						</div>
						{#if categoriesError !== null}
							<div class="flex flex-wrap items-center gap-2 text-xs text-destructive">
								<span>{categoriesError}</span>
								<Button
									type="button"
									variant="outline"
									size="sm"
									onclick={handleReloadCategories}
									disabled={categoriesLoading || isSubmitting}
								>
									Coba Lagi
								</Button>
							</div>
						{/if}
						{#if categorySelectionError !== null}
							<p class="text-xs text-destructive">{categorySelectionError}</p>
						{/if}
					</div>

					<div class="space-y-1.5">
						<Label for="shopee-draft-sku">SKU Induk</Label>
						<Input
							id="shopee-draft-sku"
							bind:value={sku}
							placeholder="Contoh: OMN-SHOPEE-001"
							disabled={isSubmitting}
						/>
					</div>
				</CardContent>
			</Card>

			<!-- 2. Attributes -->
			<ShopeeDynamicAttributesSection
				targetStoreId={targetStoreId === '' ? null : targetStoreId}
				categoryId={shopeeExtras.categoryId}
				bind:brandId={shopeeExtras.brandId}
				bind:brandName={shopeeExtras.brandName}
				bind:attributes={shopeeExtras.attributes}
				disabled={isSubmitting}
			/>

			<!-- 3. Description -->
			<Card>
				<CardHeader>
					<CardTitle>Deskripsi Produk</CardTitle>
				</CardHeader>
				<CardContent>
					<Textarea
						id="shopee-draft-description"
						bind:value={description}
						rows={8}
						placeholder="Jelaskan detail produk, keunggulan, dan informasi penting lainnya."
						disabled={isSubmitting}
					/>
				</CardContent>
			</Card>

			<!-- 4. Informasi Penjualan -->
			<SalesInfoSection
				bind:variants
				bind:tierVariations={shopeeExtras.tierVariations}
				useVariantShipping={shopeeExtras.useVariantShipping}
				bind:minPurchaseLimit={shopeeExtras.minPurchaseLimit}
				bind:wholesale={shopeeExtras.wholesale}
				bind:singlePrice
				bind:singleStock
				disabled={isSubmitting}
			/>

			<!-- 5. Pengiriman -->
			<ShippingSection
				targetStoreId={targetStoreId === '' ? null : targetStoreId}
				hasMultipleVariants={variants.length > 1}
				bind:useVariantShipping={shopeeExtras.useVariantShipping}
				bind:productWeightGram={weightGram}
				bind:productDimension={shopeeExtras.productDimension}
				bind:itemDangerous={shopeeExtras.itemDangerous}
				bind:logisticInfo={shopeeExtras.logisticInfo}
				disabled={isSubmitting}
			/>

			<!-- 6. Lainnya -->
			<OtherInfoSection
				bind:isPreOrder={shopeeExtras.isPreOrder}
				bind:daysToShip={shopeeExtras.daysToShip}
				bind:condition={shopeeExtras.condition}
				disabled={isSubmitting}
			/>

			<CategorySelectDialog
				bind:open={categoryDialogOpen}
				value={shopeeExtras.categoryId}
				title="Pilih Kategori Shopee"
				categories={dialogCategories}
				onSelect={handleCategorySelect}
			/>

		<div
			class="sticky bottom-0 z-20 -mx-4 mt-2 flex flex-wrap items-center justify-between gap-3 border-t border-border bg-card/95 px-4 py-3 backdrop-blur"
		>
			<a href="/ecommerce/copy" class={buttonVariants({ variant: 'outline', size: 'sm' })}>
				Kembali
			</a>
			<div class="flex flex-wrap items-center gap-2">
				<Button type="submit" value="save" variant="outline" disabled={isSubmitting}>
					Simpan Draft
				</Button>
				<Button type="submit" value="publish" formaction="?/publish" disabled={isSubmitting}>
					Simpan &amp; Publish
				</Button>
			</div>
		</div>
	</form>
	{:else}
		<div class="mx-auto flex w-full max-w-5xl flex-col gap-4 px-4 py-6">
			<header class="flex flex-wrap items-center gap-2">
				<h1 class="text-xl font-semibold text-foreground">Edit Draft Produk</h1>
				<Badge variant="outline">{channelLabel}</Badge>
				<Badge variant="secondary">{draftSnapshot.status}</Badge>
			</header>

			{#each banners as banner}
				<div
					role={banner.kind === 'error' ? 'alert' : 'status'}
					class={banner.kind === 'error'
						? 'rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-900 dark:border-red-500/40 dark:bg-red-500/10 dark:text-red-200'
						: banner.kind === 'warning'
							? 'rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200'
							: 'rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900 dark:border-emerald-500/40 dark:bg-emerald-500/10 dark:text-emerald-200'}
				>
					{banner.message}
				</div>
			{/each}

			<ProductForm
				mode="uploadFromMarketplace"
				initialDraft={internalDraftData}
				backHref="/ecommerce/copy"
				onSaveDraft={(payload) => submitDraftAction('save', payload)}
				onPublishDraft={(payload) => submitDraftAction('publish', payload)}
			/>
		</div>
	{/if}
{:else}
	<div class="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-10">
		<Card>
			<CardHeader>
				<CardTitle>Draft tidak dapat dibuka</CardTitle>
				<CardDescription>
					{data.loadError ?? 'Draft tidak ditemukan atau sudah dihapus.'}
				</CardDescription>
			</CardHeader>
			<CardContent>
				<a href="/ecommerce/copy" class={buttonVariants({ variant: 'outline', size: 'sm' })}>
					Kembali
				</a>
			</CardContent>
		</Card>
	</div>
{/if}


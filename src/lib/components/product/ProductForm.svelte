<script lang="ts">
	import * as Button from "$lib/components/ui/button/index.js";
	import * as Card from "$lib/components/ui/card/index.js";
	import * as Select from "$lib/components/ui/select/index.js";
	import * as DropdownMenu from "$lib/components/ui/dropdown-menu/index.js";
	import * as Dialog from "$lib/components/ui/dialog/index.js";
	import { Input } from "$lib/components/ui/input/index.js";
	import { Textarea } from "$lib/components/ui/textarea/index.js";
	import { Label } from "$lib/components/ui/label/index.js";
	import { Switch } from "$lib/components/ui/switch/index.js";
	import { t } from "$lib/i18n/index.js";
	import { goto } from "$app/navigation";
	import { applyAction, deserialize } from "$app/forms";
	import { getMasterState } from "$lib/state/master.svelte.js";
	import { onMount, onDestroy, tick, untrack } from "svelte";
	import type {
		BackendProductDetail,
		CreateProductPayload,
		ProductImageInput,
		ProductStatus,
		ProductVariant,
		ProductVariantInput,
		UpdateProductPayload,
		UploadedImage,
	} from "#lib/contracts/product.ts";

	import PlusIcon from "@lucide/svelte/icons/plus";
	import Trash2Icon from "@lucide/svelte/icons/trash-2";
	import CheckIcon from "@lucide/svelte/icons/check";
	import ImagePlusIcon from "@lucide/svelte/icons/image-plus";
	import PackageIcon from "@lucide/svelte/icons/package";
	import LayersIcon from "@lucide/svelte/icons/layers";
	import WarehouseIcon from "@lucide/svelte/icons/warehouse";
	import UploadCloudIcon from "@lucide/svelte/icons/upload-cloud";
	import StarIcon from "@lucide/svelte/icons/star";
	import PencilIcon from "@lucide/svelte/icons/pencil";
	import XIcon from "@lucide/svelte/icons/x";
	import ChevronRightIcon from "@lucide/svelte/icons/chevron-right";
	import FileTextIcon from "@lucide/svelte/icons/file-text";
	import CheckCheckIcon from "@lucide/svelte/icons/check-check";
	import ScaleIcon from "@lucide/svelte/icons/scale";
	import RulerIcon from "@lucide/svelte/icons/ruler";
	import AlertCircleIcon from "@lucide/svelte/icons/alert-circle";
	import { CategorySelectDialog } from "$lib/components/common/index.js";
	import {
		validateSquareImage,
		uploadImageToBackend,
		type ImageValidationErrorCode,
	} from "$lib/utils/image-upload.js";

	interface MarketplaceDraftData {
		id: string;
		title?: string;
		sku?: string;
		description?: string;
		price?: number;
		stock?: number;
		weightGram?: number;
		categoryId?: string | null;
		brandId?: string | null;
		warehouseId?: string | null;
		images?: Array<{
			id?: string;
			url: string;
			key?: string;
			altText?: string;
			isPrimary?: boolean;
		}>;
		variants?: Array<{
			id?: string;
			name?: string;
			sku?: string;
			price?: number;
			costPrice?: number;
			stock?: number;
			weightGram?: number;
			image?: string | null;
		}>;
	}

	interface Props {
		mode: "create" | "edit" | "uploadFromMarketplace";
		productId?: string;
		initialProduct?: BackendProductDetail | null;
		initialLoadError?: string | null;
		/** Khusus mode uploadFromMarketplace */
		initialDraft?: MarketplaceDraftData | null;
		draftStatus?: string;
		onSaveDraft?: (payload: Record<string, unknown>) => Promise<{ ok: boolean; message?: string }>;
		onPublishDraft?: (payload: Record<string, unknown>) => Promise<{ ok: boolean; message?: string }>;
		backHref?: string;
	}


	let {
		mode,
		productId,
		initialProduct = null,
		initialLoadError = null,
		initialDraft = null,
		draftStatus = "",
		onSaveDraft,
		onPublishDraft,
		backHref = "/product/manage",
	}: Props = $props();

	const isLoadingProduct = false;
	const loadError = $derived(
		mode !== "edit"
			? null
			: !productId
				? t("product.edit.notFound")
				: initialLoadError === "NOT_FOUND"
					? t("product.edit.notFound")
					: initialLoadError,
	);
	let isNoWarehouseDialogOpen = $state(false);
	let isErrorDialogOpen = $state(false);
	let errorDialogTitle = $state("");
	let errorDialogMessage = $state("");

	function showErrorDialog(message: string, title?: string) {
		errorDialogTitle = title || t("product.create.errorDialogTitle");
		errorDialogMessage = message;
		isErrorDialogOpen = true;
	}

	function isRecord(value: unknown): value is Record<string, unknown> {
		return (
			typeof value === "object" &&
			value !== null &&
			!Array.isArray(value)
		);
	}

	function isUnknownArray(value: unknown): value is unknown[] {
		return Array.isArray(value);
	}

	function extractFriendlyErrorMessage(
		payload: unknown,
		fallback: string,
	): string {
		const record = isRecord(payload) ? payload : null;
		if (!record) return fallback;

		const errorRaw = record.error;
		const errorRecord = isRecord(errorRaw) ? errorRaw : null;
		const errorsRaw = record.errors;
		const errorsRecord = isRecord(errorsRaw) ? errorsRaw : null;
		const issueSources = [errorRecord, errorsRecord, record];

		for (const source of issueSources) {
			if (!source) continue;
			const issues = source.issues;
			if (!isUnknownArray(issues) || issues.length === 0) continue;
			const firstRaw = issues[0];
			const first = isRecord(firstRaw) ? firstRaw : null;
			if (!first) continue;
			const rawPath = first.path;
			const pathParts: Array<string | number> = [];
			if (isUnknownArray(rawPath)) {
				for (const part of rawPath) {
					if (typeof part === "string" || typeof part === "number") {
						pathParts.push(part);
					}
				}
			}
			const field =
				pathParts.length > 0 ? `${pathParts.join(".")}: ` : "";
			const issueMessageRaw = first.message;
			const issueMessage =
				typeof issueMessageRaw === "string" ? issueMessageRaw : "";
			if (issueMessage) {
				return `${field}${issueMessage}`;
			}
		}

		const rawMessageValue = record.message;
		const rawMessage =
			typeof rawMessageValue === "string"
				? rawMessageValue.trim()
				: "";
		if (rawMessage) {
			// Guard against raw Prisma/stack/code traces leaking into UI
			const looksLikeRawCode =
				rawMessage.includes("invocation in") ||
				rawMessage.includes("tx.") ||
				rawMessage.includes("prisma.") ||
				/[A-Za-z]:\\/.test(rawMessage);
			if (looksLikeRawCode) {
				if (rawMessage.toLowerCase().includes("sku")) {
					return "Duplicate SKU detected. Each product variant must have a unique SKU.";
				}
				return fallback;
			}
			return rawMessage;
		}

		return fallback;
	}

	type SubmitSaveResult =
		| { ok: true; data: Record<string, unknown> | null }
		| {
				ok: false;
				data: Record<string, unknown> | null;
				message: string;
			};

	async function submitSaveAction(
		formData: FormData,
	): Promise<SubmitSaveResult> {
		const res = await fetch("?/save", {
			method: "POST",
			headers: {
				accept: "application/json",
				"x-sveltekit-action": "true",
			},
			body: formData,
		});

		const result = deserialize(await res.text());
		await applyAction(result);

		if (result.type === "success") {
			const successRaw: unknown = result.data;
			const successData = isRecord(successRaw) ? successRaw : null;
			return { ok: true, data: successData };
		}

		if (result.type === "failure") {
			const failureRaw: unknown = result.data;
			const errData = isRecord(failureRaw) ? failureRaw : null;
			const failureMessageValue = errData?.message;
			const failureMessage =
				typeof failureMessageValue === "string"
					? failureMessageValue
					: "";
			return {
				ok: false,
				data: errData,
				message: failureMessage,
			};
		}

		if (result.type === "error") {
			return {
				ok: false,
				data: null,
				message: "Unexpected server error.",
			};
		}

		return { ok: false, data: null, message: "" };
	}

	let name = $state("");
	let sku = $state("");
	let category = $state("");
	let selectedCategoryId = $state<string | null>(null);
	let isCategoryDialogOpen = $state(false);
	let merk = $state("");
	let warehouse = $state("");
	let initialStock = $state(0);
	let price = $state(0);
	let description = $state("");
	let status = $state<ProductStatus>("active");
	let imageUrl = $state("");

	// Global Master Data state (loaded once at root layout)
	const master = getMasterState();
	const backendCategories = $derived(master.categories);
	const backendBrands = $derived(master.brands);
	const backendWarehouses = $derived(master.activeWarehouses);

	// Bulk input states for variants
	let bulkSku = $state("");
	let bulkPrice = $state<number | undefined>(undefined);
	let bulkCost = $state<number | undefined>(undefined);
	let bulkStock = $state<number | undefined>(undefined);

	// Bulk input states for weight & dimensions
	let bulkWeight = $state<number | undefined>(undefined);
	let bulkLength = $state<number | undefined>(undefined);
	let bulkWidth = $state<number | undefined>(undefined);
	let bulkHeight = $state<number | undefined>(undefined);

	let uploadedImages = $state<UploadedImage[]>([]);
	let variantFileMap = $state<Record<string, File>>({});

	let dropzoneElement = $state<HTMLDivElement | null>(null);
	let fileInputRef = $state<HTMLInputElement | null>(null);
	let dropzoneInstance: unknown = null;

	let variants = $state<ProductVariant[]>([]);

	const formattedSkuPrefix = $derived.by(() => {
		const trimmed = sku.trim().toUpperCase();
		if (!trimmed) return "SKU-";
		return trimmed.endsWith("-") ? trimmed : `${trimmed}-`;
	});

	const weightSummary = $derived.by(() => {
		const weights = variants
			.map((v) => v.weight)
			.filter((w): w is number => w != null && !isNaN(w));
		if (weights.length === 0) return "-";
		const min = Math.min(...weights);
		const max = Math.max(...weights);
		return min === max ? `${min} g` : `${min} - ${max} g`;
	});

	const dimensionsSummary = $derived.by(() => {
		const validVariants = variants.filter(
			(v) => v.length && v.width && v.height,
		);
		if (validVariants.length === 0) return "-";
		const first = validVariants[0];
		const isSame = validVariants.every(
			(v) =>
				v.length === first.length &&
				v.width === first.width &&
				v.height === first.height,
		);
		return isSame
			? `${first.length} × ${first.width} × ${first.height} cm`
			: `${validVariants.length} Sizes`;
	});

	let isSubmitting = $state(false);
	let toastMessage = $state<string | null>(null);

	// Derived Category Tree from global MasterState
	const categoryTree = $derived(master.categoryTree);

	const merkItems = $derived(
		backendBrands.map((b) => ({ value: b.id, label: b.name })),
	);
	const warehouseItems = $derived(
		backendWarehouses.map((w) => ({
			value: w.id,
			label: `${w.name} (${w.code})`,
		})),
	);
	const selectedMerkName = $derived(
		backendBrands.find((b) => b.id === merk)?.name || "-",
	);

	function buildCategoryBreadcrumb(categoryId: string): string {
		const catMap = new Map(backendCategories.map((c) => [c.id, c]));
		const parts: string[] = [];
		let currentId: string | null = categoryId;
		while (currentId) {
			const node = catMap.get(currentId);
			if (!node) break;
			parts.unshift(node.name);
			currentId = node.parentId;
		}
		return parts.join(" > ");
	}

	function deriveSkuPrefix(
		variantSkus: string[],
		fallbackName: string,
	): string {
		const cleaned = variantSkus.map((s) => s.trim()).filter(Boolean);
		if (cleaned.length === 0) {
			return (
				fallbackName
					.trim()
					.slice(0, 6)
					.toUpperCase()
					.replace(/[^A-Z0-9]/g, "") || "PRD"
			);
		}
		if (cleaned.length === 1) {
			const parts = cleaned[0].split("-");
			if (parts.length > 1) {
				parts.pop();
				return parts.join("-");
			}
			return cleaned[0];
		}
		const first = cleaned[0];
		let common = first;
		for (let i = 1; i < cleaned.length; i++) {
			while (!cleaned[i].startsWith(common) && common.length > 0) {
				common = common.slice(0, -1);
			}
		}
		if (common.endsWith("-")) {
			return common.slice(0, -1);
		}
		const lastDash = common.lastIndexOf("-");
		if (lastDash > 0) {
			return common.slice(0, lastDash);
		}
		return common || first;
	}

	let lastHydratedKey: string | null = null;

	$effect(() => {
		const key = `${productId ?? ""}:${initialProduct?.id ?? ""}`;
		if (
			mode !== "edit" ||
			!initialProduct ||
			key === lastHydratedKey
		) {
			return;
		}
		lastHydratedKey = key;

		const data = initialProduct;
		name = data.name;
		selectedCategoryId = data.categoryId;
		category =
			buildCategoryBreadcrumb(data.categoryId) ||
			(data.category ? data.category.name : "");
		merk = data.brandId || "";
		description = data.description || "";
		status = data.isActive ? "active" : "disable";

		const mappedImages: UploadedImage[] = (data.images ?? []).map(
			(img, idx) => ({
				id: img.id,
				imageId: img.id,
				name: img.altText || `Image ${idx + 1}`,
				size: 0,
				url: img.url,
				isPrimary: data.thumb ? img.url === data.thumb : idx === 0,
			}),
		);
		if (
			mappedImages.length > 0 &&
			!mappedImages.some((img) => img.isPrimary)
		) {
			mappedImages[0].isPrimary = true;
		}
		uploadedImages = mappedImages;
		imageUrl = data.thumb || mappedImages[0]?.url || "";

		const backendVariants = data.variants ?? [];
		const derivedPrefix = deriveSkuPrefix(
			backendVariants.map((v) => v.sku),
			data.name,
		);
		sku = derivedPrefix;
		const prefixWithDash = derivedPrefix
			? derivedPrefix.endsWith("-")
				? derivedPrefix
				: `${derivedPrefix}-`
			: "";

		variants = backendVariants.map((v, idx) => {
			const suffix =
				prefixWithDash && v.sku.startsWith(prefixWithDash)
					? v.sku.slice(prefixWithDash.length)
					: v.sku || `V${idx + 1}`;
			return {
				id: v.id,
				name: v.name,
				sku: v.sku,
				skuSuffix: suffix,
				stock: v.stockOnHand ?? 0,
				price: v.sellingPrice ?? 0,
				cost: v.costPrice ?? 0,
				weight: v.weightGram ?? 0,
				image: v.image || undefined,
				status: v.isActive ? "active" : "disable",
			};
		});

		price = backendVariants[0]?.sellingPrice ?? 0;
		initialStock =
			data.totalStock ??
			backendVariants.reduce(
				(sum, v) => sum + (v.stockOnHand ?? 0),
				0,
			);
	});

	let lastHydratedDraftId: string | null = null;

	$effect(() => {
		if (mode !== "uploadFromMarketplace" || !initialDraft || initialDraft.id === lastHydratedDraftId) {
			return;
		}
		lastHydratedDraftId = initialDraft.id;

		name = initialDraft.title ?? "";
		sku = initialDraft.sku ?? "";
		description = initialDraft.description ?? "";
		selectedCategoryId = initialDraft.categoryId ?? null;
		category = selectedCategoryId ? buildCategoryBreadcrumb(selectedCategoryId) : "";
		merk = initialDraft.brandId ?? "";
		warehouse = initialDraft.warehouseId ?? "";
		price = initialDraft.price ?? 0;
		initialStock = initialDraft.stock ?? 0;

		const mappedImages: UploadedImage[] = (initialDraft.images ?? []).map((img, idx) => ({
			id: img.id || `draft-img-${idx}`,
			imageId: img.id,
			key: img.key,
			name: img.altText || `Image ${idx + 1}`,
			size: 0,
			url: img.url,
			isPrimary: img.isPrimary ?? idx === 0,
		}));
		uploadedImages = mappedImages;
		imageUrl = mappedImages.find((i) => i.isPrimary)?.url || mappedImages[0]?.url || "";

		variants = (initialDraft.variants ?? []).map((v, idx) => ({
			id: v.id || `draft-var-${idx}`,
			name: v.name || `Variant ${idx + 1}`,
			sku: v.sku || sku || `V${idx + 1}`,
			skuSuffix: v.sku || `V${idx + 1}`,
			stock: v.stock ?? initialStock,
			price: v.price ?? price,
			cost: v.costPrice ?? 0,
			weight: v.weightGram ?? initialDraft.weightGram ?? 0,
			image: v.image || undefined,
			status: "active",
		}));
	});


	async function initDropzone() {
		if (
			typeof window === "undefined" ||
			!dropzoneElement ||
			dropzoneInstance
		) {
			return;
		}
		try {
			const dropzoneModule = await import("dropzone");
			const DropzoneConstructor =
				dropzoneModule.default || dropzoneModule.Dropzone;
			if (DropzoneConstructor) {
				const dz = new DropzoneConstructor(dropzoneElement, {
					url: "#",
					autoProcessQueue: false,
					createImageThumbnails: false,
					previewsContainer: false,
					maxFilesize: 1024, // 1024 MB
					acceptedFiles: "image/png,image/jpeg,image/webp",
					clickable: true,
					uploadMultiple: true,
				});

				dz.on("addedfile", (file: File) => {
					handleFileUpload(file);
					try {
						// Remove from Dropzone queue to prevent mock network upload
						dz.removeFile(
							file as unknown as import("dropzone").DropzoneFile,
						);
					} catch {
						// ignore
					}
				});

				dropzoneInstance = dz;
			}
		} catch (err) {
			console.error("Failed to initialize Dropzone:", err);
		}
	}

	onMount(async () => {
		if (backendWarehouses.length === 0) {
			isNoWarehouseDialogOpen = true;
		}
		await tick();
		await initDropzone();
	});

	onDestroy(() => {
		if (
			dropzoneInstance &&
			typeof (dropzoneInstance as { destroy?: () => void }).destroy ===
				"function"
		) {
			(dropzoneInstance as { destroy: () => void }).destroy();
			dropzoneInstance = null;
		}
	});

	function getValidationErrorMessage(
		errorCode?: ImageValidationErrorCode,
	): string {
		switch (errorCode) {
			case "INVALID_TYPE":
				return t("product.create.onlyImages");
			case "FILE_TOO_LARGE":
				return t("product.create.fileTooLarge");
			case "INVALID_RATIO":
				return t("product.create.invalidRatio");
			default:
				return t("product.create.onlyImages");
		}
	}

	async function handleFileUpload(file: File) {
		const validation = await validateSquareImage(file);
		if (!validation.valid) {
			showErrorDialog(getValidationErrorMessage(validation.errorCode));
			return;
		}

		const previewUrl = URL.createObjectURL(file);
		const isFirst = uploadedImages.length === 0;
		const newImg: UploadedImage = {
			id: `img-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
			name: file.name,
			size: file.size,
			url: previewUrl,
			file,
			isPrimary: isFirst,
		};

		uploadedImages = [...uploadedImages, newImg];
		if (isFirst || !imageUrl) {
			imageUrl = previewUrl;
		}
	}

	function handleManualFileInput(event: Event) {
		const input = event.target as HTMLInputElement;
		if (input.files) {
			Array.from(input.files).forEach((file) => {
				void handleFileUpload(file);
			});
		}
		input.value = "";
	}

	function setAsPrimary(id: string) {
		uploadedImages = uploadedImages.map((img) => {
			const isMatch = img.id === id;
			if (isMatch) imageUrl = img.url;
			return { ...img, isPrimary: isMatch };
		});
	}

	function removeUploadedImage(id: string) {
		const toRemove = uploadedImages.find((img) => img.id === id);
		if (toRemove?.url.startsWith("blob:")) {
			URL.revokeObjectURL(toRemove.url);
		}
		uploadedImages = uploadedImages.filter((img) => img.id !== id);

		if (toRemove?.isPrimary && uploadedImages.length > 0) {
			uploadedImages[0].isPrimary = true;
			imageUrl = uploadedImages[0].url;
		} else if (uploadedImages.length === 0) {
			imageUrl = "";
		}
	}

	function formatFileSize(bytes: number): string {
		if (bytes < 1024) return `${bytes} B`;
		if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
		return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
	}

	async function handleVariantImageUpload(variantId: string, event: Event) {
		const input = event.target as HTMLInputElement;
		const file = input.files?.[0];
		input.value = "";
		if (!file) return;

		const validation = await validateSquareImage(file);
		if (!validation.valid) {
			showErrorDialog(getValidationErrorMessage(validation.errorCode));
			return;
		}

		const previewUrl = URL.createObjectURL(file);
		const target = variants.find((v) => v.id === variantId);
		if (target) {
			if (
				target.image?.startsWith("blob:") &&
				variantFileMap[variantId]
			) {
				URL.revokeObjectURL(target.image);
			}
			target.image = previewUrl;
		}
		variantFileMap[variantId] = file;
	}

	function setVariantImageFromGallery(variantId: string, url: string) {
		const target = variants.find((v) => v.id === variantId);
		if (target) {
			if (
				target.image?.startsWith("blob:") &&
				variantFileMap[variantId]
			) {
				URL.revokeObjectURL(target.image);
			}
			delete variantFileMap[variantId];
			target.image = url;
		}
	}

	function removeVariantImage(variantId: string) {
		const target = variants.find((v) => v.id === variantId);
		if (target) {
			if (
				target.image?.startsWith("blob:") &&
				variantFileMap[variantId]
			) {
				URL.revokeObjectURL(target.image);
			}
			delete variantFileMap[variantId];
			target.image = "";
		}
	}

	function updateVariantSku(variant: ProductVariant) {
		const prefix = sku.trim().toUpperCase();
		const prefixFormatted = prefix
			? prefix.endsWith("-")
				? prefix
				: `${prefix}-`
			: "";
		const suffix = (variant.skuSuffix ?? "").trim().toUpperCase();
		variant.sku =
			prefixFormatted && suffix
				? `${prefixFormatted}${suffix}`
				: suffix || "";
	}

	function handleVariantSuffixInput(variant: ProductVariant, e: Event) {
		const target = e.target as HTMLInputElement;
		variant.skuSuffix = target.value.toUpperCase();
		updateVariantSku(variant);
	}

	function applyAllBulk() {
		const trimmedSuffix = bulkSku.trim().toUpperCase();
		variants.forEach((v, i) => {
			if (trimmedSuffix) {
				v.skuSuffix =
					variants.length > 1
						? `${trimmedSuffix}-${i + 1}`
						: trimmedSuffix;
				updateVariantSku(v);
			}
			if (bulkPrice != null && !isNaN(bulkPrice)) {
				v.price = bulkPrice;
			}
			if (bulkCost != null && !isNaN(bulkCost)) {
				v.cost = bulkCost;
			}
			if (bulkStock != null && !isNaN(bulkStock)) {
				v.stock = bulkStock;
			}
		});
	}

	function applyWeightDimensionsBulk() {
		variants.forEach((v) => {
			if (bulkWeight != null && !isNaN(bulkWeight)) {
				v.weight = bulkWeight;
			}
			if (bulkLength != null && !isNaN(bulkLength)) {
				v.length = bulkLength;
			}
			if (bulkWidth != null && !isNaN(bulkWidth)) {
				v.width = bulkWidth;
			}
			if (bulkHeight != null && !isNaN(bulkHeight)) {
				v.height = bulkHeight;
			}
		});
	}

	function addVariant() {
		const idx = variants.length + 1;
		const prev = variants[variants.length - 1];
		const defaultSuffix = bulkSku.trim()
			? `${bulkSku.trim().toUpperCase()}-${idx}`
			: `V${idx}`;
		const prefix = sku.trim().toUpperCase();
		const prefixFormatted = prefix
			? prefix.endsWith("-")
				? prefix
				: `${prefix}-`
			: "";

		const newVariant: ProductVariant = {
			id: `var-new-${Date.now()}`,
			name: ``,
			skuSuffix: defaultSuffix,
			sku: prefixFormatted
				? `${prefixFormatted}${defaultSuffix}`
				: defaultSuffix,
			image: imageUrl,
			stock: bulkStock != null && !isNaN(bulkStock) ? bulkStock : 0,
			price:
				bulkPrice != null && !isNaN(bulkPrice) ? bulkPrice : price || 0,
			cost: bulkCost != null && !isNaN(bulkCost) ? bulkCost : 0,
			status: "active",
			weight: bulkWeight ?? prev?.weight ?? 0,
			length: bulkLength ?? prev?.length ?? 0,
			width: bulkWidth ?? prev?.width ?? 0,
			height: bulkHeight ?? prev?.height ?? 0,
		};
		variants = [...variants, newVariant];
	}

	function removeVariant(id: string) {
		variants = variants.filter((v) => v.id !== id);
	}

	function formatRupiah(amount?: number): string {
		if (amount == null) return "-";
		return new Intl.NumberFormat("id-ID", {
			style: "currency",
			currency: "IDR",
			minimumFractionDigits: 0,
		}).format(amount);
	}

	// Synchronize variant SKUs when product SKU prefix changes
	$effect(() => {
		const prefix = sku.trim().toUpperCase();
		const prefixFormatted = prefix
			? prefix.endsWith("-")
				? prefix
				: `${prefix}-`
			: "";
		untrack(() => {
			variants.forEach((v) => {
				const suffix = (v.skuSuffix ?? "").trim().toUpperCase();
				v.sku =
					prefixFormatted && suffix
						? `${prefixFormatted}${suffix}`
						: suffix || "";
			});
		});
	});

	function buildDraftPayload(): Record<string, unknown> {
		const primaryImage =
			uploadedImages.find((img) => img.isPrimary) || uploadedImages[0];
		const thumb = primaryImage?.key || primaryImage?.url || imageUrl || null;
		const images = uploadedImages
			.map((img) => img.key || img.url)
			.filter((value) => value.trim() !== "");
		const draftVariants = variants.map((variant, index) => ({
			externalVariantId:
				variant.id.startsWith("draft-var-") ||
				variant.id.startsWith("var-new-")
					? null
					: variant.id,
			sku: variant.sku || null,
			name: variant.name || `Variant ${index + 1}`,
			price: variant.price ?? price ?? 0,
			stock: variant.stock ?? 0,
			weightGram: variant.weight ?? null,
			imageUrl: variant.image || null,
		}));
		return {
			title: name.trim(),
			sku: sku.trim(),
			description: description.trim(),
			targetCategoryId: selectedCategoryId,
			targetBrandId: merk || null,
			targetWarehouseId: warehouse || null,
			thumb,
			images,
			variants: draftVariants,
		};
	}

	async function handleDraftAction(type: "save" | "publish") {
		if (isSubmitting) return;
		if (type === "publish") {
			if (!name.trim() || !sku.trim()) {
				showErrorDialog(t("product.create.nameSkuRequired"));
				return;
			}
			if (!selectedCategoryId) {
				showErrorDialog(t("product.create.categoryRequired"));
				return;
			}
			if (!warehouse) {
				showErrorDialog(t("product.create.warehouseRequired"));
				return;
			}
		}
		const callback = type === "publish" ? onPublishDraft : onSaveDraft;
		if (!callback) {
			showErrorDialog("Aksi draft tidak tersedia untuk mode ini.");
			return;
		}
		isSubmitting = true;
		try {
			const result = await callback(buildDraftPayload());
			if (!result.ok) {
				showErrorDialog(result.message || "Gagal memproses draft.");
				return;
			}
			const successMessage =
				type === "publish"
					? "Draft berhasil dipublikasikan."
					: "Draft berhasil disimpan.";
			toastMessage = successMessage;
			setTimeout(() => {
				if (toastMessage === successMessage) {
					toastMessage = null;
				}
			}, 2500);
		} catch (err: unknown) {
			const message =
				err instanceof Error ? err.message : "Gagal memproses draft.";
			showErrorDialog(message);
		} finally {
			isSubmitting = false;
		}
	}

	async function handleSubmit() {
		if (backendWarehouses.length === 0) {
			isNoWarehouseDialogOpen = true;
			return;
		}
		if (!name.trim() || !sku.trim()) {
			showErrorDialog(t("product.create.nameSkuRequired"));
			return;
		}
		if (!selectedCategoryId) {
			showErrorDialog(t("product.create.categoryRequired"));
			return;
		}
		if (!warehouse) {
			showErrorDialog(t("product.create.warehouseRequired"));
			return;
		}
		if (
			variants.length === 0 ||
			!variants.some((v) => v.status !== "disable")
		) {
			showErrorDialog(t("product.create.variantRequired"));
			return;
		}

		// Ensure all variant SKUs have prefix and default suffix if empty
		const prefix = sku.trim().toUpperCase();
		const formattedPrefix = prefix.endsWith("-") ? prefix : `${prefix}-`;
		variants.forEach((v, i) => {
			const suffix =
				(v.skuSuffix ?? "").trim().toUpperCase() || `V${i + 1}`;
			v.skuSuffix = suffix;
			v.sku = `${formattedPrefix}${suffix}`;
		});

		// Ensure every variant SKU is unique before uploading or calling backend
		const seenSkus = new Map<string, number>();
		const duplicateSkus = new Set<string>();
		for (const v of variants) {
			const normalizedSku = (v.sku ?? "").trim().toUpperCase();
			const count = (seenSkus.get(normalizedSku) ?? 0) + 1;
			seenSkus.set(normalizedSku, count);
			if (count > 1) {
				duplicateSkus.add(normalizedSku);
			}
		}
		if (duplicateSkus.size > 0) {
			showErrorDialog(
				t("product.create.duplicateVariantSku", {
					skus: Array.from(duplicateSkus).join(", "),
				}),
			);
			return;
		}

		isSubmitting = true;

		// 1. Reuse existing productId in edit mode, or pre-generate in create mode
		const targetProductId =
			mode === "edit" && productId ? productId : crypto.randomUUID();
		const uuidRegex =
			/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
		const uploadedUrlMap = new Map<string, string>();
		const uploadedKeyMap = new Map<string, string>();
		try {
			const updatedImages: UploadedImage[] = [];
			for (const img of uploadedImages) {
				if (img.file) {
					const uploaded = await uploadImageToBackend(img.file, {
						productId: targetProductId,
						scope: "gallery",
					});
					uploadedUrlMap.set(img.url, uploaded.url);
					uploadedKeyMap.set(img.url, uploaded.key);
					if (img.url.startsWith("blob:")) {
						URL.revokeObjectURL(img.url);
					}
					updatedImages.push({
						...img,
						imageId: uploaded.imageId,
						url: uploaded.url,
						key: uploaded.key,
						file: undefined,
					});
				} else {
					if (img.key) {
						uploadedKeyMap.set(img.url, img.key);
					}
					updatedImages.push(img);
				}
			}
			uploadedImages = updatedImages;

			if (uploadedUrlMap.has(imageUrl)) {
				imageUrl = uploadedUrlMap.get(imageUrl) ?? imageUrl;
			}
			for (const v of variants) {
				const pendingVariantFile = variantFileMap[v.id];
				if (pendingVariantFile) {
					const uploadedVar = await uploadImageToBackend(
						pendingVariantFile,
						{
							productId: targetProductId,
							scope: "variants",
						},
					);
					if (v.image?.startsWith("blob:")) {
						URL.revokeObjectURL(v.image);
					}
					uploadedUrlMap.set(v.image ?? "", uploadedVar.url);
					uploadedKeyMap.set(uploadedVar.url, uploadedVar.key);
					v.image = uploadedVar.url;
					delete variantFileMap[v.id];
				} else if (v.image && uploadedUrlMap.has(v.image)) {
					v.image = uploadedUrlMap.get(v.image);
				}
			}
		} catch (uploadErr: unknown) {
			const msg =
				uploadErr instanceof Error
					? uploadErr.message
					: t("product.create.uploadFailed");
			showErrorDialog(msg);
			isSubmitting = false;
			return;
		}

		// 2. Submit to server action (store relative image keys in DB)
		try {
			if (!selectedCategoryId) {
				showErrorDialog(t("product.create.categoryRequired"));
				isSubmitting = false;
				return;
			}

			const primaryImg =
				uploadedImages.find((img) => img.isPrimary) ||
				uploadedImages[0];
			const primaryThumbPath =
				primaryImg?.key || primaryImg?.url || imageUrl || undefined;

			const finalImages: ProductImageInput[] = uploadedImages.map(
				(img, idx) => ({
					...(img.imageId && uuidRegex.test(img.imageId)
						? { id: img.imageId }
						: {}),
					url: img.key || img.url,
					altText: img.name,
					sortOrder: idx,
				}),
			);

			const finalVariants: ProductVariantInput[] = variants.map(
				(v, idx) => {
					const matchedGalleryImg = v.image
						? uploadedImages.find(
								(img) =>
									img.url === v.image || img.key === v.image,
							)
						: undefined;
					const variantImagePath =
						matchedGalleryImg?.key ||
						(v.image
							? uploadedKeyMap.get(v.image) || v.image
							: undefined);
					return {
						...(mode === "edit" && uuidRegex.test(v.id)
							? { id: v.id }
							: {}),
						name: v.name || `Variant ${idx + 1}`,
						sku: v.sku || `${formattedPrefix}V${idx + 1}`,
						price: v.price ?? price ?? 0,
						costPrice: v.cost ?? 0,
						stock: v.stock ?? 0,
						weightGram: v.weight || 0,
						isDefault: idx === 0,
						image: variantImagePath || null,
					};
				},
			);

			const payload: CreateProductPayload | UpdateProductPayload =
				mode === "edit"
					? {
							categoryId: selectedCategoryId,
							brandId: merk || null,
							warehouseId: warehouse || null,
							name: name.trim(),
							description: description.trim() || undefined,
							thumb: primaryThumbPath,
							isActive: status === "active",
							images: finalImages,
							variants: finalVariants,
						}
					: {
							id: targetProductId,
							categoryId: selectedCategoryId,
							brandId: merk || null,
							warehouseId: warehouse || null,
							name: name.trim(),
							description: description.trim() || undefined,
							thumb: primaryThumbPath,
							isActive: status === "active",
							images:
								finalImages.length > 0
									? finalImages
									: undefined,
							variants: finalVariants,
						};

			const formData = new FormData();
			formData.set("payload", JSON.stringify(payload));
			if (mode === "edit" && productId) {
				formData.set("id", productId);
			}

			const result = await submitSaveAction(formData);
			if (!result.ok) {
				const friendlyMessage = extractFriendlyErrorMessage(
					result.data ?? { message: result.message },
					"Failed to save product. Please check your input and try again.",
				);
				showErrorDialog(friendlyMessage);
				isSubmitting = false;
				return;
			}
		} catch (err: unknown) {
			console.error("Failed to submit product action:", err);
			const msg =
				err instanceof Error
					? err.message
					: "Failed to save product to backend";
			showErrorDialog(msg);
			isSubmitting = false;
			return;
		}

		toastMessage = t(
			mode === "edit"
				? "product.edit.updatedRedirecting"
				: "product.create.savedRedirecting",
			{ name },
		);

		setTimeout(() => void goto("/product/manage"), 1000);
	}
</script>

<svelte:head>
	<title
		>{t(mode === "edit" ? "product.edit.title" : "product.create.title")} | Cronsyst</title
	>
</svelte:head>

<div class="space-y-6 max-w-7xl mx-auto pb-12">
	<!-- Toast Message -->
	{#if toastMessage}
		<div
			class="fixed bottom-6 right-6 z-50 flex items-center gap-2.5 rounded-xl border border-primary/20 bg-background/95 px-4 py-3 text-xs font-medium text-foreground shadow-lg backdrop-blur-md transition-all animate-in fade-in slide-in-from-bottom-3"
		>
			<div
				class="flex size-5 items-center justify-center rounded-full bg-primary/10 text-primary"
			>
				<CheckIcon class="size-3" />
			</div>
			<span>{toastMessage}</span>
		</div>
	{/if}

	<!-- Header -->
	<div
		class="sticky top-16 z-20 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-border/80 bg-background py-4 transition-all"
	>
		<div>
			<h1
				class="font-heading text-xl font-bold tracking-tight text-foreground md:text-2xl"
			>
				{t(
					mode === "edit"
						? "product.edit.title"
						: "product.create.title",
				)}
			</h1>
			<p class="text-xs sm:text-sm text-muted-foreground mt-0.5">
				{t(
					mode === "edit"
						? "product.edit.subtitle"
						: "product.create.subtitle",
				)}
			</p>
		</div>

		<div class="flex items-center gap-2.5">
			{#if mode === "uploadFromMarketplace"}
				<Button.Root
					variant="outline"
					href={backHref}
					class="h-9 px-4 text-xs font-medium cursor-pointer"
				>
					Kembali
				</Button.Root>
				<Button.Root
					type="button"
					variant="outline"
					onclick={() => handleDraftAction("save")}
					disabled={isSubmitting}
					class="h-9 px-4 text-xs font-semibold cursor-pointer"
				>
					Simpan Draft
				</Button.Root>
				<Button.Root
					type="button"
					onclick={() => handleDraftAction("publish")}
					disabled={isSubmitting}
					class="h-9 gap-2 rounded-lg bg-primary px-4 text-xs font-semibold text-white shadow-xs hover:bg-primary/90 transition-all cursor-pointer"
				>
					<CheckIcon class="size-3.5" />
					<span>Simpan &amp; Publish</span>
				</Button.Root>
			{:else}
				<Button.Root
					variant="outline"
					href="/product/manage"
					class="h-9 px-4 text-xs font-medium cursor-pointer"
				>
					{t("common.cancel")}
				</Button.Root>
				<Button.Root
					onclick={handleSubmit}
					disabled={isSubmitting || isLoadingProduct || !!loadError}
					class="h-9 gap-2 rounded-lg bg-primary px-4 text-xs font-semibold text-white shadow-xs hover:bg-primary/90 transition-all cursor-pointer"
				>
					<CheckIcon class="size-3.5" />
					<span>
						{isSubmitting
							? t(
									mode === "edit"
										? "product.edit.updating"
										: "product.create.saving",
								)
							: t(
									mode === "edit"
										? "product.edit.updateProduct"
										: "product.create.saveProduct",
								)}
					</span>
				</Button.Root>
			{/if}
		</div>
	</div>

	{#if mode === "edit" && isLoadingProduct}
		<Card.Root
			class="p-10 rounded-xl border border-border/80 bg-card shadow-xs flex flex-col items-center justify-center gap-3 text-center"
		>
			<div
				class="size-7 rounded-full border-2 border-primary border-t-transparent animate-spin"
			></div>
			<p class="text-xs font-medium text-muted-foreground">
				{t("product.edit.loadingProduct")}
			</p>
		</Card.Root>
	{:else if mode === "edit" && loadError}
		<Card.Root
			class="p-10 rounded-xl border border-destructive/30 bg-card shadow-xs flex flex-col items-center justify-center gap-3 text-center"
		>
			<p class="text-sm font-medium text-destructive">{loadError}</p>
			<Button.Root
				variant="outline"
				href="/product/manage"
				class="h-9 px-4 text-xs font-medium cursor-pointer"
			>
				{t("product.edit.backToManage")}
			</Button.Root>
		</Card.Root>
	{:else}
		<!-- Main Form Content -->
		<div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
			<!-- Left / Main Form (2 cols) -->
			<div class="lg:col-span-2 space-y-6">
				<!-- Section 1: Product Images & Media (Dropzone) -->
				<Card.Root
					class="p-5 rounded-xl border border-border/80 bg-card shadow-xs space-y-4"
				>
					<div
						class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-2 border-b border-border/60"
					>
						<div>
							<h2
								class="font-heading text-sm font-bold text-foreground flex items-center gap-2"
							>
								<UploadCloudIcon class="size-4 text-primary" />
								<span>{t("product.create.uploadTitle")}</span>
							</h2>
							<p class="text-[11px] text-muted-foreground mt-0.5">
								{t("product.create.uploadDesc")}
							</p>
						</div>

						<div class="flex flex-wrap items-center gap-1.5">
							<span
								class="inline-flex items-center gap-1 rounded-md bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary"
							>
								{t("product.create.ratioBadge")}
							</span>
							<span
								class="inline-flex items-center gap-1 rounded-md bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground"
							>
								{t("product.create.maxSizeBadge")}
							</span>
						</div>
					</div>

					<!-- Dropzone Box -->
					<div
						bind:this={dropzoneElement}
						class="border-2 border-dashed border-border hover:border-primary/60 bg-muted/20 hover:bg-muted/40 transition-all rounded-xl p-6 text-center cursor-pointer flex flex-col items-center justify-center gap-2 group min-h-36"
					>
						<div
							class="size-11 rounded-full bg-primary/10 text-primary flex items-center justify-center group-hover:scale-105 transition-transform"
						>
							<UploadCloudIcon class="size-5" />
						</div>
						<div>
							<p class="text-xs font-semibold text-foreground">
								{t("product.create.dropzonePrompt")}
							</p>
							<p class="text-[11px] text-muted-foreground mt-0.5">
								{t("product.create.dropzoneHint")}
							</p>
						</div>

						<Button.Root
							type="button"
							variant="outline"
							size="sm"
							onclick={(e) => {
								e.stopPropagation();
								fileInputRef?.click();
							}}
							class="mt-1 gap-1.5 text-xs font-medium shadow-2xs cursor-pointer"
						>
							<PlusIcon class="size-3.5" />
							<span>{t("product.create.browseFiles")}</span>
						</Button.Root>

						<input
							type="file"
							accept="image/png,image/jpeg,image/webp"
							multiple
							class="hidden"
							bind:this={fileInputRef}
							onchange={handleManualFileInput}
						/>
					</div>

					<!-- Uploaded Gallery Grid (1:1 Ratio Square Preview) -->
					{#if uploadedImages.length > 0}
						<div class="space-y-2 pt-2">
							<div class="flex items-center justify-between">
								<span
									class="text-xs font-semibold text-foreground"
								>
									{t("product.create.totalImagesCount", {
										count: uploadedImages.length,
									})}
								</span>
							</div>

							<div
								class="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-3"
							>
								{#each uploadedImages as img (img.id)}
									<div
										class="relative aspect-square rounded-xl border border-border/80 bg-background overflow-hidden group shadow-2xs transition-all hover:border-primary/50"
									>
										<img
											src={img.url}
											alt={img.name}
											class="size-full object-cover aspect-square transition-transform group-hover:scale-105"
										/>

										<!-- Primary Badge -->
										{#if img.isPrimary}
											<div
												class="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-md bg-primary text-white text-[9px] font-bold shadow-xs flex items-center gap-1 z-10"
											>
												<StarIcon
													class="size-2.5 fill-white"
												/>
												<span>
													{t(
														"product.create.primaryCover",
													)}
												</span>
											</div>
										{/if}

										<!-- Hover Overlay Controls -->
										<div
											class="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col justify-between p-2 text-white z-20"
										>
											<div
												class="flex items-center justify-between"
											>
												<span
													class="text-[9px] font-mono opacity-80 truncate max-w-20"
												>
													{formatFileSize(img.size)}
												</span>
												<Button.Root
													type="button"
													variant="destructive"
													size="icon-xs"
													onclick={(e) => {
														e.stopPropagation();
														removeUploadedImage(
															img.id,
														);
													}}
													class="size-6 rounded-md p-0 cursor-pointer"
													title={t(
														"product.create.removeImage",
													)}
												>
													<Trash2Icon
														class="size-3"
													/>
												</Button.Root>
											</div>

											{#if !img.isPrimary}
												<Button.Root
													type="button"
													size="xs"
													onclick={(e) => {
														e.stopPropagation();
														setAsPrimary(img.id);
													}}
													class="w-full h-6 rounded text-[10px] font-semibold text-white transition-colors cursor-pointer flex items-center justify-center gap-1"
												>
													<StarIcon
														class="size-2.5"
													/>
													<span>
														{t(
															"product.create.setAsPrimary",
														)}
													</span>
												</Button.Root>
											{/if}
										</div>
									</div>
								{/each}
							</div>
						</div>
					{/if}
				</Card.Root>

				<!-- Section 2: General Info -->
				<Card.Root
					class="p-5 rounded-xl border border-border/80 bg-card shadow-xs"
				>
					<h2
						class="font-heading text-sm font-bold text-foreground mb-4 flex items-center gap-2"
					>
						<PackageIcon class="size-4 text-primary" />
						<span>{t("product.create.generalInfo")}</span>
					</h2>

					<div class="space-y-6 text-xs">
						<div class="space-y-1.5">
							<Label
								for="prod-name"
								class="text-xs font-semibold text-foreground"
							>
								{t("product.create.productName")}
								<span class="text-red-500">*</span>
							</Label>
							<Input
								id="prod-name"
								type="text"
								bind:value={name}
								placeholder="e.g. Apple iPhone 16 Pro Max"
								class="h-10 text-xs"
								required
							/>
						</div>

						<div class="space-y-1.5">
							<Label
								for="prod-category"
								class="text-xs font-semibold text-foreground flex items-center justify-between"
							>
								<span>
									{t("product.create.category")}
									<span class="text-red-500">*</span>
								</span>
								{#if category}
									<span
										class="text-[10px] font-normal text-muted-foreground"
									>
										{t(
											"product.categorySelect.clickToChange",
										)}
									</span>
								{/if}
							</Label>
							<div class="relative group">
								<input
									id="prod-category"
									type="text"
									readonly
									value={category}
									placeholder={t("product.create.category")}
									onclick={() =>
										(isCategoryDialogOpen = true)}
									class="h-10 w-full rounded-lg border border-border bg-card pl-3 pr-10 text-xs font-medium text-foreground shadow-xs cursor-pointer hover:border-primary/60 focus:border-primary focus:ring-1 focus:ring-primary focus:outline-hidden transition-all truncate"
								/>
								<Button.Root
									variant="ghost"
									size="icon-xs"
									type="button"
									onclick={() =>
										(isCategoryDialogOpen = true)}
									class="absolute right-2 top-1/2 -translate-y-1/2 size-6 rounded text-muted-foreground group-hover:text-primary transition-colors cursor-pointer p-0"
									title={t(
										"product.categorySelect.dialogTitle",
									)}
								>
									<ChevronRightIcon class="size-4" />
								</Button.Root>
							</div>
						</div>

						<div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
							<div class="space-y-1.5">
								<Label
									for="prod-sku"
									class="text-xs font-semibold text-foreground"
								>
									{t("product.create.sku")}
									<span class="text-red-500">*</span>
								</Label>
								<Input
									id="prod-sku"
									type="text"
									bind:value={sku}
									placeholder="e.g. APL-IP16PM"
									class="h-10 text-xs font-mono uppercase"
									required
								/>
							</div>

							<div class="space-y-1.5">
								<Label
									class="text-xs font-semibold text-foreground"
								>
									{t("product.create.merk")}
								</Label>
								<Select.Root
									type="single"
									bind:value={merk}
									items={merkItems}
								>
									<Select.Trigger
										class="h-10 w-full rounded-lg border border-border bg-card px-3 text-xs font-medium text-foreground shadow-xs cursor-pointer hover:border-primary/50 transition-colors"
									>
										<Select.Value
											placeholder={t(
												"product.create.merk",
											)}
										/>
									</Select.Trigger>
									<Select.Content>
										{#each merkItems as opt}
											<Select.Item
												value={opt.value}
												label={opt.label}
											>
												{opt.label}
											</Select.Item>
										{/each}
									</Select.Content>
								</Select.Root>
							</div>
						</div>

						<div
							class="mt-4 flex items-center justify-between p-3.5 rounded-lg border border-border/70 bg-muted/20"
						>
							<div>
								<span
									class="text-xs font-semibold text-foreground block"
								>
									{t("product.create.status")}
								</span>
								<span class="text-[11px] text-muted-foreground">
									{t("product.create.statusNotice")}
								</span>
							</div>
							<Switch
								checked={status === "active"}
								onCheckedChange={(checked: boolean) =>
									(status = checked ? "active" : "disable")}
							/>
						</div>
					</div>
				</Card.Root>

				<!-- Section 3: Description -->
				<Card.Root
					class="p-5 rounded-xl border border-border/80 bg-card shadow-xs"
				>
					<div class="mb-4">
						<h2
							class="font-heading text-sm font-bold text-foreground flex items-center gap-2"
						>
							<FileTextIcon class="size-4 text-primary" />
							<span>
								{t("product.create.descriptionSection")}
							</span>
						</h2>
						<p class="text-[11px] text-muted-foreground mt-0.5">
							{t("product.create.descriptionDesc")}
						</p>
					</div>

					<div class="space-y-2 text-xs">
						<Label
							for="prod-description"
							class="text-xs font-semibold text-foreground"
						>
							{t("product.create.description")}
						</Label>
						<Textarea
							id="prod-description"
							bind:value={description}
							rows={5}
							placeholder={t(
								"product.create.descriptionPlaceholder",
							)}
							class="w-full text-xs bg-card p-3 placeholder:text-muted-foreground/70 resize-y min-h-70 shadow-xs"
						/>
						<div
							class="flex items-center justify-between text-[11px] text-muted-foreground"
						>
							<span>{t("product.create.descriptionHint")}</span>
							<span class="font-mono text-[10px]">
								{description.length} / 3000
							</span>
						</div>
					</div>
				</Card.Root>

				<!-- Section 4: Product Variants -->
				<Card.Root
					class="p-5 rounded-xl border border-border/80 bg-card shadow-xs"
				>
					<div class="flex items-center justify-between mb-4">
						<div>
							<h2
								class="font-heading text-sm font-bold text-foreground flex items-center gap-2"
							>
								<LayersIcon class="size-4 text-primary" />
								<span>
									{t("product.create.variantsSection")}
								</span>
							</h2>
							<p class="text-[11px] text-muted-foreground mt-0.5">
								{t("product.create.variantsDesc")}
							</p>
						</div>

						<Button.Root
							type="button"
							variant="outline"
							size="sm"
							onclick={addVariant}
							class="h-8 gap-1.5 text-xs font-semibold text-primary border-primary/30 hover:bg-primary/10 cursor-pointer"
						>
							<PlusIcon class="size-3.5" />
							<span>{t("product.create.addVariant")}</span>
						</Button.Root>
					</div>

					{#if variants.length > 0}
						<div class="space-y-4">
							<!-- Bulk Edit / Apply to All Bar -->
							<div
								class="p-4 rounded-xl border space-y-3 shadow-2xs"
							>
								<div
									class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2.5 border-b border-primary/10"
								>
									<div class="flex items-center gap-2">
										<div class="space-y-0.5">
											<span
												class="text-xs font-semibold text-foreground flex items-center gap-1.5"
											>
												{t(
													"product.create.bulkEditTitle",
												)}
											</span>
											<p
												class="text-[10px] text-muted-foreground"
											>
												{t(
													"product.create.bulkEditDesc",
												)}
											</p>
										</div>
									</div>

									<Button.Root
										type="button"
										variant="outline"
										size="xs"
										onclick={applyAllBulk}
										class="h-7 px-2.5 text-[11px] font-semibold text-primary border-primary/30 hover:bg-primary hover:text-white transition-colors cursor-pointer shrink-0 self-start sm:self-auto"
									>
										<CheckCheckIcon class="size-3" />
										<span>
											{t("product.create.applyToAll")}
										</span>
									</Button.Root>
								</div>

								<!-- Row: SKU, Price, Cost, Stock -->
								<div
									class="grid grid-cols-1 sm:grid-cols-4 gap-2.5"
								>
									<div>
										<Label
											class="text-[10px] font-medium text-muted-foreground block mb-1"
										>
											{t("product.create.variantSku")}
										</Label>
										<div class="flex w-full">
											<span
												class="inline-flex shrink-0 items-center rounded-l-md border border-r-0 border-input bg-muted px-2.5 sm:px-3 text-xs font-mono text-muted-foreground select-none truncate max-w-35"
												title={formattedSkuPrefix}
											>
												{formattedSkuPrefix}
											</span>
											<Input
												type="text"
												bind:value={bulkSku}
												placeholder={t(
													"product.create.bulkSkuPlaceholder",
												)}
												class="rounded-l-none focus-visible:z-10 h-8 text-xs font-mono uppercase bg-background"
											/>
										</div>
									</div>

									<div>
										<Label
											class="text-[10px] font-medium text-muted-foreground block mb-1"
										>
											{t("product.create.variantPrice")}
										</Label>
										<Input
											type="number"
											min="0"
											step="1000"
											bind:value={bulkPrice}
											placeholder="0"
											class="h-8 text-xs font-mono bg-background"
										/>
									</div>

									<div>
										<Label
											class="text-[10px] font-medium text-muted-foreground block mb-1"
										>
											{t("product.create.variantCost")}
										</Label>
										<Input
											type="number"
											min="0"
											step="1000"
											bind:value={bulkCost}
											placeholder="0"
											class="h-8 text-xs font-mono bg-background"
										/>
									</div>

									<div>
										<Label
											class="text-[10px] font-medium text-muted-foreground block mb-1"
										>
											{t("product.create.variantStock")}
										</Label>
										<Input
											type="number"
											min="0"
											bind:value={bulkStock}
											placeholder="0"
											class="h-8 text-xs font-mono bg-background"
										/>
									</div>
								</div>
							</div>

							<!-- Variants List -->
							<div class="space-y-3">
								{#each variants as variant (variant.id)}
									<div
										class="p-3.5 rounded-xl border border-border/80 bg-muted/15 transition-colors hover:border-border"
									>
										<!-- Main Info Row -->
										<div
											class="flex flex-col sm:flex-row items-start sm:items-center gap-3"
										>
											<!-- 1:1 Variant Image Slot (Max 1 Image) -->
											<div
												class="relative size-14 rounded-lg border border-border/80 bg-background overflow-hidden flex items-center justify-center group aspect-square shadow-2xs"
											>
												{#if variant.image}
													<img
														src={variant.image}
														alt={variant.name}
														class="size-full object-cover aspect-square"
													/>
													<div
														class="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-1.5"
													>
														<DropdownMenu.Root>
															<DropdownMenu.Trigger
																class="p-1 rounded bg-white/20 hover:bg-white/40 text-white transition-colors cursor-pointer"
																title={t(
																	"product.create.pickFromGallery",
																)}
															>
																<PencilIcon
																	class="size-3"
																/>
															</DropdownMenu.Trigger>
															<DropdownMenu.Content
																align="start"
																class="w-48 p-1 text-xs"
															>
																<label
																	class="flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-muted cursor-pointer text-xs"
																>
																	<UploadCloudIcon
																		class="size-3.5 text-primary"
																	/>
																	<span>
																		{t(
																			"product.create.uploadNewVariantImg",
																		)}
																	</span>
																	<input
																		type="file"
																		accept="image/png,image/jpeg,image/webp"
																		class="hidden"
																		onchange={(
																			e,
																		) =>
																			handleVariantImageUpload(
																				variant.id,
																				e,
																			)}
																	/>
																</label>
																{#if uploadedImages.length > 0}
																	<DropdownMenu.Separator
																	/>
																	<div
																		class="px-2 py-1 text-[10px] text-muted-foreground font-semibold"
																	>
																		{t(
																			"product.create.pickFromGallery",
																		)}
																	</div>
																	<div
																		class="grid grid-cols-4 gap-1 p-1 max-h-36 overflow-y-auto"
																	>
																		{#each uploadedImages as img (img.id)}
																			<button
																				type="button"
																				onclick={() =>
																					setVariantImageFromGallery(
																						variant.id,
																						img.url,
																					)}
																				class="aspect-square rounded border border-border/60 hover:border-primary overflow-hidden relative cursor-pointer"
																				title={img.name}
																			>
																				<img
																					src={img.url}
																					alt={img.name}
																					class="size-full object-cover aspect-square"
																				/>
																			</button>
																		{/each}
																	</div>
																{/if}
															</DropdownMenu.Content>
														</DropdownMenu.Root>
														<Button.Root
															type="button"
															variant="destructive"
															size="icon-xs"
															onclick={() =>
																removeVariantImage(
																	variant.id,
																)}
															class="size-5 rounded p-0 cursor-pointer"
															title={t(
																"common.delete",
															)}
														>
															<XIcon
																class="size-3"
															/>
														</Button.Root>
													</div>
												{:else}
													<DropdownMenu.Root>
														<DropdownMenu.Trigger
															class="size-full flex flex-col items-center justify-center text-muted-foreground hover:text-primary hover:bg-primary/5 transition-colors cursor-pointer border border-dashed border-border rounded-lg"
															title={t(
																"product.create.uploadNewVariantImg",
															)}
														>
															<ImagePlusIcon
																class="size-4"
															/>
															<span
																class="text-[9px] font-medium mt-0.5"
															>
																1:1
															</span>
														</DropdownMenu.Trigger>
														<DropdownMenu.Content
															align="start"
															class="w-48 p-1 text-xs"
														>
															<label
																class="flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-muted cursor-pointer text-xs"
															>
																<UploadCloudIcon
																	class="size-3.5 text-primary"
																/>
																<span>
																	{t(
																		"product.create.uploadNewVariantImg",
																	)}
																</span>
																<input
																	type="file"
																	accept="image/png,image/jpeg,image/webp"
																	class="hidden"
																	onchange={(
																		e,
																	) =>
																		handleVariantImageUpload(
																			variant.id,
																			e,
																		)}
																/>
															</label>
															{#if uploadedImages.length > 0}
																<DropdownMenu.Separator
																/>
																<div
																	class="px-2 py-1 text-[10px] text-muted-foreground font-semibold"
																>
																	{t(
																		"product.create.pickFromGallery",
																	)}
																</div>
																<div
																	class="grid grid-cols-4 gap-1 p-1 max-h-36 overflow-y-auto"
																>
																	{#each uploadedImages as img (img.id)}
																		<button
																			type="button"
																			onclick={() =>
																				setVariantImageFromGallery(
																					variant.id,
																					img.url,
																				)}
																			class="aspect-square rounded border border-border/60 hover:border-primary overflow-hidden relative cursor-pointer"
																			title={img.name}
																		>
																			<img
																				src={img.url}
																				alt={img.name}
																				class="size-full object-cover aspect-square"
																			/>
																		</button>
																	{/each}
																</div>
															{/if}
														</DropdownMenu.Content>
													</DropdownMenu.Root>
												{/if}
											</div>

											<div
												class="flex-1 w-full sm:w-auto"
											>
												<Label
													class="text-[10px] text-muted-foreground block mb-1"
												>
													{t(
														"product.create.variantName",
													)}
												</Label>
												<Input
													type="text"
													bind:value={variant.name}
													placeholder="e.g. Space Black - 256GB"
													class="h-8.5 text-xs"
												/>
											</div>

											<div class="w-full sm:w-40">
												<Label
													class="text-[10px] text-muted-foreground block mb-1"
												>
													{t(
														"product.create.variantSku",
													)}
												</Label>
												<div class="flex w-full">
													<span
														class="inline-flex shrink-0 items-center rounded-l-md border border-r-0 border-input bg-muted px-2 sm:px-2.5 text-xs font-mono text-muted-foreground select-none truncate max-w-32.5"
														title={formattedSkuPrefix}
													>
														{formattedSkuPrefix}
													</span>
													<Input
														type="text"
														value={variant.skuSuffix ??
															""}
														oninput={(e) =>
															handleVariantSuffixInput(
																variant,
																e,
															)}
														placeholder={t(
															"product.create.bulkSkuPlaceholder",
														)}
														class="rounded-l-none focus-visible:z-10 h-8.5 text-xs font-mono uppercase bg-background"
													/>
												</div>
											</div>

											<div class="w-full sm:w-24">
												<Label
													class="text-[10px] text-muted-foreground block mb-1"
												>
													{t(
														"product.create.variantPrice",
													)}
												</Label>
												<Input
													type="number"
													min="0"
													step="1000"
													bind:value={variant.price}
													class="h-8.5 text-xs font-mono"
												/>
											</div>

											<div class="w-full sm:w-24">
												<Label
													class="text-[10px] text-muted-foreground block mb-1"
												>
													{t(
														"product.create.variantCost",
													)}
												</Label>
												<Input
													type="number"
													min="0"
													step="1000"
													bind:value={variant.cost}
													placeholder="0"
													class="h-8.5 text-xs font-mono"
												/>
											</div>

											<div class="w-full sm:w-16">
												<Label
													class="text-[10px] text-muted-foreground block mb-1"
												>
													{t(
														"product.create.variantStock",
													)}
												</Label>
												<Input
													type="number"
													min="0"
													bind:value={variant.stock}
													class="h-8.5 text-xs font-mono"
												/>
											</div>

											<Button.Root
												type="button"
												variant="ghost"
												size="icon-sm"
												onclick={() =>
													removeVariant(variant.id)}
												class="text-muted-foreground hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-md transition-colors cursor-pointer shrink-0 self-end sm:self-auto"
												title={t("common.delete")}
											>
												<Trash2Icon class="size-4" />
											</Button.Root>
										</div>
									</div>
								{/each}
							</div>
						</div>
					{:else}
						<div
							class="text-center py-6 border border-dashed border-border rounded-lg text-xs text-muted-foreground"
						>
							{t("product.create.noVariantsYet")}
						</div>
					{/if}
				</Card.Root>

				<!-- Section 5: Weight & Dimensions (Per Variant) -->
				<Card.Root
					class="p-5 rounded-xl border border-border/80 bg-card shadow-xs space-y-4"
				>
					<div
						class="flex flex-col sm:flex-row sm:items-center justify-between gap-2"
					>
						<div>
							<h2
								class="font-heading text-sm font-bold text-foreground flex items-center gap-2"
							>
								<ScaleIcon class="size-4 text-primary" />
								<span>
									{t(
										"product.create.weightDimensionsSection",
									)}
								</span>
							</h2>
							<p class="text-[11px] text-muted-foreground mt-0.5">
								{t("product.create.weightDimensionsDesc")}
							</p>
						</div>

						{#if variants.length > 0}
							<div
								class="text-[11px] font-medium text-muted-foreground bg-muted/60 px-2.5 py-1 rounded-md self-start sm:self-auto shrink-0"
							>
								{t("product.manage.variantsCount", {
									count: variants.length,
								})}
							</div>
						{/if}
					</div>

					{#if variants.length > 0}
						<!-- Bulk Edit for Weight & Dimensions -->
						<div
							class="p-4 rounded-xl border space-y-3 shadow-2xs bg-card"
						>
							<div
								class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2.5 border-b border-primary/10"
							>
								<div class="space-y-0.5">
									<span
										class="text-xs font-semibold text-foreground flex items-center gap-1.5"
									>
										{t(
											"product.create.bulkEditWeightDimTitle",
										)}
									</span>
									<p
										class="text-[10px] text-muted-foreground"
									>
										{t(
											"product.create.bulkEditWeightDimDesc",
										)}
									</p>
								</div>

								<Button.Root
									type="button"
									variant="outline"
									size="xs"
									onclick={applyWeightDimensionsBulk}
									class="h-7 px-2.5 text-[11px] font-semibold text-primary border-primary/30 hover:bg-primary hover:text-white transition-colors cursor-pointer shrink-0 self-start sm:self-auto"
								>
									<CheckCheckIcon class="size-3" />
									<span>
										{t("product.create.applyToAll")}
									</span>
								</Button.Root>
							</div>

							<div
								class="grid grid-cols-2 sm:grid-cols-4 gap-2.5"
							>
								<div>
									<Label
										class="text-[10px] font-medium text-muted-foreground block mb-1"
									>
										{t("product.create.weightLabel")} (g)
									</Label>
									<div class="relative">
										<Input
											type="number"
											min="0"
											step="1"
											bind:value={bulkWeight}
											placeholder="0"
											class="h-8 text-xs font-mono pr-7 bg-background"
										/>
										<span
											class="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] text-muted-foreground pointer-events-none"
										>
											g
										</span>
									</div>
								</div>

								<div>
									<Label
										class="text-[10px] font-medium text-muted-foreground block mb-1"
									>
										{t("product.create.lengthLabel")} (cm)
									</Label>
									<div class="relative">
										<Input
											type="number"
											min="0"
											step="0.1"
											bind:value={bulkLength}
											placeholder="0"
											class="h-8 text-xs font-mono pr-8 bg-background"
										/>
										<span
											class="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] text-muted-foreground pointer-events-none"
										>
											cm
										</span>
									</div>
								</div>

								<div>
									<Label
										class="text-[10px] font-medium text-muted-foreground block mb-1"
									>
										{t("product.create.widthLabel")} (cm)
									</Label>
									<div class="relative">
										<Input
											type="number"
											min="0"
											step="0.1"
											bind:value={bulkWidth}
											placeholder="0"
											class="h-8 text-xs font-mono pr-8 bg-background"
										/>
										<span
											class="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] text-muted-foreground pointer-events-none"
										>
											cm
										</span>
									</div>
								</div>

								<div>
									<Label
										class="text-[10px] font-medium text-muted-foreground block mb-1"
									>
										{t("product.create.heightLabel")} (cm)
									</Label>
									<div class="relative">
										<Input
											type="number"
											min="0"
											step="0.1"
											bind:value={bulkHeight}
											placeholder="0"
											class="h-8 text-xs font-mono pr-8 bg-background"
										/>
										<span
											class="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] text-muted-foreground pointer-events-none"
										>
											cm
										</span>
									</div>
								</div>
							</div>
						</div>

						<!-- Per-Variant Weight & Dimensions List -->
						<div class="space-y-3">
							{#each variants as variant (variant.id)}
								<div
									class="p-3.5 rounded-xl border border-border/80 bg-muted/15 transition-colors hover:border-border space-y-2.5"
								>
									<div
										class="flex flex-col lg:flex-row lg:items-center justify-between gap-3"
									>
										<!-- Left: Variant Image & Identity -->
										<div
											class="flex items-center gap-3 min-w-44 shrink-0"
										>
											<div
												class="relative size-12 rounded-lg border border-border/80 bg-background overflow-hidden flex items-center justify-center aspect-square shadow-2xs shrink-0"
											>
												{#if variant.image}
													<img
														src={variant.image}
														alt={variant.name}
														class="size-full object-cover aspect-square"
													/>
												{:else}
													<PackageIcon
														class="size-5 text-muted-foreground/60"
													/>
												{/if}
											</div>

											<div class="min-w-0">
												<span
													class="font-semibold text-xs text-foreground block truncate"
												>
													{variant.name ||
														t(
															"product.create.variantName",
														)}
												</span>
												<span
													class="font-mono text-[10px] text-muted-foreground uppercase block truncate"
												>
													{variant.sku || "-"}
												</span>
											</div>
										</div>

										<!-- Right: Inputs for Weight, Length, Width, Height -->
										<div
											class="grid grid-cols-2 sm:grid-cols-4 gap-2.5 flex-1"
										>
											<!-- Weight -->
											<div>
												<Label
													class="text-[10px] font-medium text-muted-foreground block mb-1"
												>
													{t(
														"product.create.weightLabel",
													)}
												</Label>
												<div class="relative">
													<Input
														type="number"
														min="0"
														step="1"
														bind:value={
															variant.weight
														}
														placeholder="0"
														class="h-8 text-xs font-mono pr-7 bg-background"
													/>
													<span
														class="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] text-muted-foreground pointer-events-none"
													>
														g
													</span>
												</div>
											</div>

											<!-- Length -->
											<div>
												<Label
													class="text-[10px] font-medium text-muted-foreground block mb-1"
												>
													{t(
														"product.create.lengthLabel",
													)}
												</Label>
												<div class="relative">
													<Input
														type="number"
														min="0"
														step="0.1"
														bind:value={
															variant.length
														}
														placeholder="0"
														class="h-8 text-xs font-mono pr-8 bg-background"
													/>
													<span
														class="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] text-muted-foreground pointer-events-none"
													>
														cm
													</span>
												</div>
											</div>

											<!-- Width -->
											<div>
												<Label
													class="text-[10px] font-medium text-muted-foreground block mb-1"
												>
													{t(
														"product.create.widthLabel",
													)}
												</Label>
												<div class="relative">
													<Input
														type="number"
														min="0"
														step="0.1"
														bind:value={
															variant.width
														}
														placeholder="0"
														class="h-8 text-xs font-mono pr-8 bg-background"
													/>
													<span
														class="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] text-muted-foreground pointer-events-none"
													>
														cm
													</span>
												</div>
											</div>

											<!-- Height -->
											<div>
												<Label
													class="text-[10px] font-medium text-muted-foreground block mb-1"
												>
													{t(
														"product.create.heightLabel",
													)}
												</Label>
												<div class="relative">
													<Input
														type="number"
														min="0"
														step="0.1"
														bind:value={
															variant.height
														}
														placeholder="0"
														class="h-8 text-xs font-mono pr-8 bg-background"
													/>
													<span
														class="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] text-muted-foreground pointer-events-none"
													>
														cm
													</span>
												</div>
											</div>
										</div>
									</div>

									<!-- Variant Volumetric Info Footer -->
									{#if variant.length && variant.width && variant.height}
										<div
											class="pt-2 border-t border-border/40 flex items-center justify-between text-[10px] text-muted-foreground"
										>
											<div
												class="flex items-center gap-1.5"
											>
												<RulerIcon
													class="size-3 text-muted-foreground/70"
												/>
												<span>
													{t(
														"product.create.volumetricCalculation",
													)}: {variant.length} × {variant.width}
													× {variant.height} / 6000
												</span>
											</div>
											<span
												class="font-mono font-medium text-foreground"
											>
												{t(
													"product.create.volumetricWeight",
												)}: {(
													(variant.length *
														variant.width *
														variant.height) /
													6000
												).toFixed(2)} kg
											</span>
										</div>
									{/if}
								</div>
							{/each}
						</div>
					{:else}
						<div
							class="text-center py-6 border border-dashed border-border rounded-lg text-xs text-muted-foreground"
						>
							{t("product.create.noVariantsYet")}
						</div>
					{/if}
				</Card.Root>

				<!-- Section 6: Warehouse -->
				<Card.Root
					class="p-5 rounded-xl border border-border/80 bg-card shadow-xs"
				>
					<h2
						class="font-heading text-sm font-bold text-foreground mb-4 flex items-center gap-2"
					>
						<WarehouseIcon class="size-4 text-primary" />
						<span>{t("product.create.warehouseStock")}</span>
					</h2>

					<div class="space-y-1.5">
						<Label class="text-xs font-semibold text-foreground">
							{t("product.create.warehouse")}
						</Label>
						<Select.Root
							type="single"
							bind:value={warehouse}
							items={warehouseItems}
						>
							<Select.Trigger
								class="h-10 w-full rounded-lg border border-border bg-card px-3 text-xs font-medium text-foreground shadow-xs cursor-pointer hover:border-primary/50 transition-colors"
							>
								<Select.Value
									placeholder={t("product.create.warehouse")}
								/>
							</Select.Trigger>
							<Select.Content>
								{#each warehouseItems as opt}
									<Select.Item
										value={opt.value}
										label={opt.label}
									>
										{opt.label}
									</Select.Item>
								{/each}
							</Select.Content>
						</Select.Root>
					</div>
				</Card.Root>
			</div>

			<!-- Right / Sidebar Info (1 col) -->
			<div class="space-y-6">
				<!-- Card: Product Image Preview (1:1 Ratio) -->
				<Card.Root
					class="p-5 rounded-xl border border-border/80 bg-card shadow-xs"
				>
					<h2
						class="font-heading text-sm font-bold text-foreground mb-3 flex items-center gap-2"
					>
						<ImagePlusIcon class="size-4 text-primary" />
						<span>{t("product.create.image")}</span>
					</h2>

					<!-- Preview Image Box (1:1 Ratio) -->
					<div
						class="relative aspect-square w-full rounded-xl overflow-hidden border border-border/80 bg-muted/40 flex items-center justify-center shadow-xs"
					>
						{#if imageUrl}
							<img
								src={imageUrl}
								alt="Product preview"
								class="size-full object-cover aspect-square"
							/>
							<div
								class="absolute bottom-2 left-2 px-2 py-0.5 rounded-md bg-black/60 backdrop-blur-xs text-white text-[10px] font-medium"
							>
								1:1 Ratio
							</div>
						{:else}
							<div
								class="flex flex-col items-center gap-1.5 text-muted-foreground"
							>
								<ImagePlusIcon class="size-8 stroke-1" />
								<span class="text-[11px]">
									{t("product.create.imagePreview")}
								</span>
							</div>
						{/if}
					</div>

					<div class="mt-3.5 space-y-2 text-xs">
						<Label
							for="img-url-input"
							class="text-xs font-semibold"
						>
							{t("product.create.imageUrl")}
						</Label>
						<Input
							id="img-url-input"
							type="url"
							bind:value={imageUrl}
							placeholder="https://..."
							class="h-9 text-xs"
						/>
					</div>

					<!-- Pick from Uploaded Images -->
					{#if uploadedImages.length > 0}
						<div class="mt-3 pt-3 border-t border-border/60">
							<span
								class="text-[10px] text-muted-foreground block mb-2 font-medium"
							>
								{t("product.create.pickFromGallery")}
							</span>
							<div class="grid grid-cols-4 gap-2">
								{#each uploadedImages as img (img.id)}
									<button
										type="button"
										onclick={() => setAsPrimary(img.id)}
										class="aspect-square rounded-lg border {imageUrl ===
										img.url
											? 'border-primary ring-2 ring-primary/20'
											: 'border-border/60 hover:border-primary/50'} overflow-hidden relative cursor-pointer transition-all"
									>
										<img
											src={img.url}
											alt={img.name}
											class="size-full object-cover aspect-square"
										/>
									</button>
								{/each}
							</div>
						</div>
					{/if}
				</Card.Root>

				<!-- Summary Card -->
				<Card.Root
					class="p-5 rounded-xl border border-border/80 bg-card shadow-xs space-y-3.5 text-xs"
				>
					<h3
						class="font-heading font-bold text-foreground text-xs uppercase tracking-wider"
					>
						{t("product.create.catalogSummary")}
					</h3>

					<div class="space-y-2 divide-y divide-border/50">
						<div class="flex justify-between py-1.5">
							<span class="text-muted-foreground">
								{t("product.create.summaryName")}
							</span>
							<span
								class="font-semibold text-foreground text-right truncate max-w-36"
							>
								{name || "-"}
							</span>
						</div>
						<div class="flex justify-between py-1.5">
							<span class="text-muted-foreground">
								{t("product.create.summarySku")}
							</span>
							<span class="font-mono font-medium text-foreground">
								{sku || "-"}
							</span>
						</div>
						<div class="flex justify-between py-1.5">
							<span class="text-muted-foreground">
								{t("product.create.summaryCategory")}
							</span>
							<span
								class="font-medium text-foreground text-right truncate max-w-36"
							>
								{category || "-"}
							</span>
						</div>
						<div class="flex justify-between py-1.5">
							<span class="text-muted-foreground">
								{t("product.create.summaryBrand")}
							</span>
							<span class="font-medium text-foreground">
								{selectedMerkName}
							</span>
						</div>
						<div class="flex justify-between py-1.5">
							<span class="text-muted-foreground">
								{t("product.create.summaryPrice")}
							</span>
							<span class="font-mono font-bold text-foreground">
								{formatRupiah(price)}
							</span>
						</div>
						<div class="flex justify-between py-1.5">
							<span class="text-muted-foreground">
								{t("product.create.summaryVariants")}
							</span>
							<span class="font-semibold text-primary">
								{t("product.manage.variantsCount", {
									count: variants.length,
								})}
							</span>
						</div>
						<div class="flex justify-between py-1.5">
							<span class="text-muted-foreground">
								{t("product.create.summaryStock")}
							</span>
							<span class="font-mono font-bold text-foreground">
								{initialStock}
								{t("product.manage.unit")}
							</span>
						</div>
						<div class="flex justify-between py-1.5">
							<span class="text-muted-foreground">
								{t("product.create.summaryWeight")}
							</span>
							<span class="font-medium text-foreground">
								{weightSummary}
							</span>
						</div>
						<div class="flex justify-between py-1.5">
							<span class="text-muted-foreground">
								{t("product.create.summaryDimensions")}
							</span>
							<span class="font-mono text-foreground text-[11px]">
								{dimensionsSummary}
							</span>
						</div>
					</div>
				</Card.Root>
			</div>
		</div>
	{/if}

	<!-- Nested Category Select Dialog -->
	<CategorySelectDialog
		bind:open={isCategoryDialogOpen}
		value={category}
		categories={categoryTree}
		title={t("product.categorySelect.editCategoryTitle")}
		onSelect={(selectedBreadcrumb, selectedNode) => {
			category = selectedBreadcrumb;
			selectedCategoryId = selectedNode?.id ?? null;
		}}
	/>

	<!-- Missing Warehouse Dialog -->
	<Dialog.Root bind:open={isNoWarehouseDialogOpen}>
		<Dialog.Content class="sm:max-w-md rounded-xl">
			<Dialog.Header>
				<div class="flex items-center gap-3">
					<div
						class="flex size-10 shrink-0 items-center justify-center rounded-full bg-amber-500/10 text-amber-600"
					>
						<WarehouseIcon class="size-5" />
					</div>
					<div>
						<Dialog.Title class="font-heading text-base font-bold">
							{t("product.create.noWarehouseTitle")}
						</Dialog.Title>
					</div>
				</div>
				<Dialog.Description
					class="pt-2 text-xs sm:text-sm text-muted-foreground"
				>
					{t("product.create.noWarehouseDesc")}
				</Dialog.Description>
			</Dialog.Header>
			<Dialog.Footer
				class="mt-4 flex flex-col-reverse sm:flex-row sm:justify-end gap-2"
			>
				<Button.Root
					variant="outline"
					href="/product/manage"
					class="h-9 px-4 text-xs font-medium cursor-pointer"
				>
					{t("product.edit.backToManage")}
				</Button.Root>
				<Button.Root
					href="/inventory/warehouse"
					class="h-9 gap-2 rounded-lg bg-primary px-4 text-xs font-semibold text-white shadow-xs hover:bg-primary/90 cursor-pointer"
				>
					<WarehouseIcon class="size-3.5" />
					<span>{t("product.create.goToWarehouse")}</span>
				</Button.Root>
			</Dialog.Footer>
		</Dialog.Content>
	</Dialog.Root>

	<!-- Error Message Dialog -->
	<Dialog.Root bind:open={isErrorDialogOpen}>
		<Dialog.Content class="sm:max-w-md rounded-xl">
			<Dialog.Header>
				<div class="flex items-center gap-3">
					<div
						class="flex size-10 shrink-0 items-center justify-center rounded-full bg-destructive/10 text-destructive"
					>
						<AlertCircleIcon class="size-5" />
					</div>
					<div>
						<Dialog.Title
							class="font-heading text-base font-bold text-foreground"
						>
							{errorDialogTitle ||
								t("product.create.errorDialogTitle")}
						</Dialog.Title>
					</div>
				</div>
				<Dialog.Description
					class="pt-2 text-xs sm:text-sm text-muted-foreground whitespace-pre-wrap wrap-break-word"
				>
					{errorDialogMessage}
				</Dialog.Description>
			</Dialog.Header>
			<Dialog.Footer class="mt-4 flex justify-end">
				<Button.Root
					type="button"
					onclick={() => (isErrorDialogOpen = false)}
					class="h-9 rounded-lg bg-primary px-5 text-xs font-semibold text-white shadow-xs hover:bg-primary/90 cursor-pointer"
				>
					{t("common.close")}
				</Button.Root>
			</Dialog.Footer>
		</Dialog.Content>
	</Dialog.Root>
</div>

<script lang="ts">
	import * as DropdownMenu from "$lib/components/ui/dropdown-menu/index.js";
	import * as Button from "$lib/components/ui/button/index.js";
	import { buttonVariants } from "$lib/components/ui/button/index.js";
	import * as Dialog from "$lib/components/ui/dialog/index.js";
	import * as Select from "$lib/components/ui/select/index.js";
	import { Input } from "$lib/components/ui/input/index.js";
	import { Label } from "$lib/components/ui/label/index.js";
	import { Switch } from "$lib/components/ui/switch/index.js";
	import {
		DataTable,
		ConfirmDialog,
		CategorySelectDialog,
		type DataTableColumn,
	} from "$lib/components/common/index.js";
	import { t } from "$lib/i18n/index.js";
	import { applyAction, deserialize } from "$app/forms";
	import { goto, refreshAll } from "$app/navigation";
	import { page } from "$app/state";
	import { untrack } from "svelte";
	import { getMasterState } from "$lib/state/master.svelte.js";
	import { cn } from "$lib/utils.js";
	import type { PageProps } from "./$types";
	import type {
		AddStockBatchPayload,
		ProductRecord,
		ProductStatus,
		ProductVariant,
		ProductVariantTarget,
		RawProduct,
		RawProductVariant,
		VariantBatchDetailResponse,
		VariantStockBatch,
	} from "#lib/contracts/product.ts";
	import { fetchVariantStockBatches } from "#lib/api/product.ts";
	import { ApiClientError } from "#lib/api/http.ts";

	import PlusIcon from "@lucide/svelte/icons/plus";
	import SearchIcon from "@lucide/svelte/icons/search";
	import EllipsisVerticalIcon from "@lucide/svelte/icons/ellipsis-vertical";
	import EyeIcon from "@lucide/svelte/icons/eye";
	import PencilIcon from "@lucide/svelte/icons/pencil";
	import Trash2Icon from "@lucide/svelte/icons/trash-2";
	import RotateCcwIcon from "@lucide/svelte/icons/rotate-ccw";
	import CalendarIcon from "@lucide/svelte/icons/calendar";
	import XIcon from "@lucide/svelte/icons/x";
	import CheckIcon from "@lucide/svelte/icons/check";
	import PackageIcon from "@lucide/svelte/icons/package";
	import ChevronDownIcon from "@lucide/svelte/icons/chevron-down";
	import ChevronRightIcon from "@lucide/svelte/icons/chevron-right";
	import LayersIcon from "@lucide/svelte/icons/layers";

	let { data }: PageProps = $props();

	const master = getMasterState();
	const isLoading = $state(false);
	const backendCategories = $derived(master.categories);
	const backendBrands = $derived(master.brands);
	const backendWarehouses = $derived(master.activeWarehouses);

	// Filter derived from URL (server load data)
	const selectedCategory = $derived(data.filters.categoryId || "all");
	const selectedMerk = $derived(data.filters.brandId || "all");
	const selectedWarehouse = $derived(data.filters.warehouseId ?? "");
	const searchQuery = $derived(data.filters.search ?? "");

	const selectedCategoryBreadcrumb = $derived(
		selectedCategory === "all"
			? ""
			: findCategoryBreadcrumb(master.categoryTree, selectedCategory),
	);

	let searchInput = $state("");
	let lastServerSearch = $state<string | undefined>(undefined);

	let products = $derived.by<ProductRecord[]>(() => {
		const rawProducts: readonly RawProduct[] = Array.isArray(data.products)
			? data.products
			: [];
		const activeWarehouseName =
			backendWarehouses.find((w) => w.id === selectedWarehouse)?.name ||
			"-";

		return rawProducts.map((p: RawProduct): ProductRecord => {
			const primaryVariant = p.variants?.[0];
			return {
				id: p.id,
				name: p.name,
				sku: primaryVariant?.sku || p.slug.toUpperCase(),
				image:
					p.thumb ||
					primaryVariant?.image ||
					"https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?w=150&auto=format&fit=crop&q=80",
				category: p.category?.name || "General",
				merk: p.brand?.name || "-",
				warehouse: activeWarehouseName,
				stock: p.totalStock ?? 0,
				price:
					primaryVariant?.sellingPrice ??
					primaryVariant?.price ??
					0,
				status: p.isActive ? "active" : "disable",
				createdAt: new Date(p.createdAt).toLocaleDateString("id-ID"),
				variants:
					p.variants?.map(
						(v: RawProductVariant): ProductVariant => ({
							id: v.id,
							name: v.name,
							sku: v.sku,
							image: v.image || p.thumb || undefined,
							stock: v.stockOnHand ?? 0,
							price: v.sellingPrice ?? v.price ?? 0,
							cost: v.costPrice ?? 0,
							status: v.isActive ? "active" : "disable",
						}),
					) ?? [],
			};
		});
	});

	// Filter, Sort & Pagination states
	let isCategoryFilterDialogOpen = $state(false);
	let sortKey = $state<string | null>(null);
	let sortDirection = $state<"asc" | "desc" | "none">("none");
	let currentPage = $state(1);
	let pageSize = $state(10); // Minimum 10 per page as specified

	// Selection, Expandable Rows & Dialog states
	let selectedIds = $state<(string | number)[]>([]);
	let expandedIds = $state<(string | number)[]>([]);
	let selectedProduct = $state<ProductRecord | null>(null);
	let productToDelete = $state<ProductRecord | null>(null);

	let isDetailModalOpen = $state(false);
	let isEditModalOpen = $state(false);
	let isDeleteModalOpen = $state(false);
	let isBulkDeleteModalOpen = $state(false);
	let isAddStockModalOpen = $state(false);
	let isAddingStock = $state(false);
	let addStockError = $state<string | null>(null);
	let addStockTarget = $state<ProductVariantTarget | null>(null);
	let addStockWarehouseId = $state("");
	let addStockQty = $state(1);
	let addStockCostPrice = $state(0);
	let addStockSellingPrice = $state(0);

	let isBatchModalOpen = $state(false);
	let isLoadingBatches = $state(false);
	let isActivatingInbound = $state(false);
	let batchError = $state<string | null>(null);
	let batchTarget = $state<ProductVariantTarget | null>(null);
	let batchDetail = $state<VariantBatchDetailResponse | null>(null);
	let toastMessage = $state<string | null>(null);

	// Edit form states
	let formName = $state("");
	let formSku = $state("");
	let formCategory = $state("");
	let formMerk = $state("");
	let formWarehouse = $state("");
	let formStock = $state(0);
	let formStatus = $state<ProductStatus>("active");

	const merkFilterItems = $derived([
		{ value: "all", label: t("product.manage.filterMerk") },
		...backendBrands.map((b) => ({ value: b.id, label: b.name })),
	]);

	const warehouseFilterItems = $derived(
		backendWarehouses.map((w) => ({
			value: w.id,
			label: `${w.name} (${w.code})`,
		})),
	);

	$effect(() => {
		const serverSearch = data.filters.search ?? "";
		if (untrack(() => lastServerSearch) !== serverSearch) {
			lastServerSearch = serverSearch;
			searchInput = serverSearch;
		}
	});

	$effect(() => {
		if (data.loadError) {
			console.error(data.loadError);
		}
	});

	function showToast(msg: string) {
		toastMessage = msg;
		setTimeout(() => {
			if (toastMessage === msg) toastMessage = null;
		}, 3000);
	}

	function parseDate(dateStr: string): number {
		const parts = dateStr.split("/");
		if (parts.length === 3) {
			const day = parseInt(parts[0], 10);
			const month = parseInt(parts[1], 10) - 1;
			const year = parseInt(parts[2], 10);
			return new Date(year, month, day).getTime();
		}
		return 0;
	}

	function formatRupiah(amount?: number | null): string {
		if (amount == null) return "-";
		return new Intl.NumberFormat("id-ID", {
			style: "currency",
			currency: "IDR",
			minimumFractionDigits: 0,
		}).format(amount);
	}

	function isInboundBatch(batch: VariantStockBatch): boolean {
		return batch.status === "INBOUND" && batch.remainingQty > 0;
	}

	type CategoryBreadcrumbNode = {
		id: string;
		name: string;
		children?: readonly CategoryBreadcrumbNode[];
	};

	function findCategoryBreadcrumb(
		nodes: readonly CategoryBreadcrumbNode[],
		targetId: string,
		parents: readonly string[] = [],
	): string {
		for (const node of nodes) {
			const path = [...parents, node.name];
			if (node.id === targetId) {
				return path.join(" / ");
			}
			const children = node.children ?? [];
			if (children.length > 0) {
				const nested = findCategoryBreadcrumb(children, targetId, path);
				if (nested) return nested;
			}
		}
		return "";
	}

	function applyFilters(next: {
		categoryId?: string;
		brandId?: string;
		warehouseId?: string;
		search?: string;
	}) {
		const url = new URL(page.url.href);

		if (next.categoryId !== undefined) {
			if (!next.categoryId || next.categoryId === "all") {
				url.searchParams.delete("categoryId");
			} else {
				url.searchParams.set("categoryId", next.categoryId);
			}
		}

		if (next.brandId !== undefined) {
			if (!next.brandId || next.brandId === "all") {
				url.searchParams.delete("brandId");
			} else {
				url.searchParams.set("brandId", next.brandId);
			}
		}

		if (next.warehouseId !== undefined) {
			if (!next.warehouseId) {
				url.searchParams.delete("warehouseId");
			} else {
				url.searchParams.set("warehouseId", next.warehouseId);
			}
		}

		if (next.search !== undefined) {
			const search = next.search.trim();
			if (!search) {
				url.searchParams.delete("search");
			} else {
				url.searchParams.set("search", search);
			}
		}

		currentPage = 1;
		selectedIds = [];
		void goto(`${url.pathname}${url.search}`, {
			replace: true,
			reset: false,
		});
	}

	function isRecord(value: unknown): value is Record<string, unknown> {
		return (
			typeof value === "object" && value !== null && !Array.isArray(value)
		);
	}

	type SubmitProductActionSuccess = {
		ok: true;
		data: Record<string, unknown> | null;
	};

	type SubmitProductActionFailure = {
		ok: false;
		status: number;
		data: Record<string, unknown> | null;
		message: string;
	};

	async function submitProductAction(
		actionName: string,
		formData: FormData,
	): Promise<SubmitProductActionSuccess | SubmitProductActionFailure> {
		try {
			const res = await fetch(`?/${actionName}`, {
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
				return {
					ok: true,
					data: isRecord(result.data) ? result.data : null,
				};
			}

			if (result.type === "failure") {
				const errData = isRecord(result.data) ? result.data : null;
				const rawMessage = errData?.message;
				const rawFirstError = errData?.firstError;
				const message =
					(typeof rawMessage === "string" && rawMessage) ||
					(typeof rawFirstError === "string" && rawFirstError) ||
					"Action failed.";
				return {
					ok: false,
					status: result.status,
					data: errData,
					message,
				};
			}

			if (result.type === "error") {
				return {
					ok: false,
					status: 500,
					data: null,
					message: "Unexpected server error.",
				};
			}

			return {
				ok: false,
				status: 500,
				data: null,
				message: "Unexpected server error.",
			};
		} catch (err: unknown) {
			const message =
				err instanceof Error && err.message
					? err.message
					: "Unexpected server error.";
			return {
				ok: false,
				status: 500,
				data: null,
				message,
			};
		}
	}

	// Table Columns configuration (Sorting on Name and CreatedAt)
	const columns = $derived<DataTableColumn<ProductRecord>[]>([
		{
			id: "name",
			header: t("product.manage.colProduct"),
			sortable: true,
		},
		{
			id: "merk",
			header: t("product.manage.brand"),
			sortable: true,
		},
		{
			id: "stock",
			header: t("product.manage.colStock"),
			align: "center",
		},
		{
			id: "status",
			header: t("product.manage.colStatus"),
			align: "center",
		},
		{
			id: "createdAt",
			header: t("product.manage.colCreatedAt"),
			sortable: true,
			accessorFn: (row: ProductRecord) => parseDate(row.createdAt),
		},
		{
			id: "actions",
			header: t("product.manage.colActions"),
			align: "right",
		},
	]);

	// Filtered products returned by backend query (categoryId, brandId, warehouseId, search)
	const filteredProducts = $derived(products);

	function handleSearch() {
		applyFilters({ search: searchInput });
	}

	function clearSearch() {
		searchInput = "";
		applyFilters({ search: "" });
	}

	function clearCategoryFilter() {
		applyFilters({ categoryId: "all" });
	}

	function resetFilters() {
		searchInput = "";
		sortKey = null;
		sortDirection = "none";
		applyFilters({
			categoryId: "all",
			brandId: "all",
			warehouseId: "",
			search: "",
		});
		showToast(t("product.manage.resetFiltersNotice"));
	}

	// Status Toggle
	function toggleProductStatus(productId: string, active: boolean) {
		const newStatus: ProductStatus = active ? "active" : "disable";
		products = products.map((p) =>
			p.id === productId ? { ...p, status: newStatus } : p,
		);
		const prod = products.find((p) => p.id === productId);
		const statusLabel = active
			? t("product.manage.statusActive")
			: t("product.manage.statusDisable");
		showToast(
			`${prod?.name ?? "Product"} ${t("product.manage.statusChangedTo")} ${statusLabel}`,
		);
	}

	function openAddVariantStock(
		product: ProductRecord,
		variant: ProductVariant,
	) {
		addStockTarget = { product, variant };
		addStockWarehouseId =
			selectedWarehouse || backendWarehouses[0]?.id || "";
		addStockQty = 1;
		addStockCostPrice = variant.cost ?? 0;
		addStockSellingPrice = variant.price ?? 0;
		addStockError = null;
		isAddStockModalOpen = true;
	}

	async function handleSubmitAddStock() {
		if (!addStockTarget) return;
		const qty = Number(addStockQty);
		const costPrice = Number(addStockCostPrice);
		const sellingPrice = Number(addStockSellingPrice);

		if (
			!addStockWarehouseId ||
			!Number.isInteger(qty) ||
			qty <= 0 ||
			!Number.isFinite(costPrice) ||
			costPrice <= 0
		) {
			addStockError = t("product.manage.addStockInvalid");
			return;
		}

		isAddingStock = true;
		addStockError = null;
		try {
			const payload: AddStockBatchPayload = {
				warehouseId: addStockWarehouseId,
				variantId: addStockTarget.variant.id,
				qty,
				costPrice,
				...(sellingPrice > 0 ? { sellingPrice } : {}),
				status: "ACTIVE",
			};
			const formData = new FormData();
			formData.set("payload", JSON.stringify(payload));

			const result = await submitProductAction("addBatch", formData);
			if (!result.ok) {
				addStockError =
					result.message ||
					"Failed to add stock batch. Please try again.";
				return;
			}

			const variantLabel = `${addStockTarget.product.name} - ${addStockTarget.variant.name}`;
			isAddStockModalOpen = false;
			addStockTarget = null;
			showToast(
				t("product.manage.addStockSuccess", {
					qty,
					name: variantLabel,
				}),
			);
			await refreshAll();
		} catch (err: unknown) {
			console.error("Failed to add variant stock:", err);
			addStockError =
				err instanceof Error && err.message
					? err.message
					: "Failed to add stock batch. Please try again.";
		} finally {
			isAddingStock = false;
		}
	}

	async function openVariantBatches(
		product: ProductRecord,
		variant: ProductVariant,
	) {
		const warehouseId = selectedWarehouse || backendWarehouses[0]?.id || "";
		batchTarget = { product, variant };
		batchDetail = null;
		batchError = null;
		isBatchModalOpen = true;

		if (!warehouseId) {
			batchError = "No active warehouse selected.";
			return;
		}

		isLoadingBatches = true;
		try {
			batchDetail = await fetchVariantStockBatches({
				warehouseId,
				variantId: variant.id,
			});
		} catch (err: unknown) {
			console.error("Failed to load variant stock batches:", err);
			batchError =
				err instanceof ApiClientError
					? err.message || "Failed to load variant stock batches."
					: err instanceof Error
						? err.message ||
							"Failed to load variant stock batches."
						: "Failed to load variant stock batches.";
		} finally {
			isLoadingBatches = false;
		}
	}

	async function handleActivateInbound() {
		if (!batchDetail?.inventoryId || !batchTarget) return;
		const inventoryId = batchDetail.inventoryId;
		const target = batchTarget;
		isActivatingInbound = true;
		batchError = null;
		try {
			const formData = new FormData();
			formData.set("inventoryId", inventoryId);

			const result = await submitProductAction(
				"activateInbound",
				formData,
			);

			if (!result.ok) {
				batchError =
					result.message || "Failed to activate inbound batch.";
				return;
			}

			showToast("Inbound stock batch activated!");
			await Promise.all([
				openVariantBatches(target.product, target.variant),
				refreshAll(),
			]);
		} catch (err: unknown) {
			console.error("Failed to activate inbound batch:", err);
			batchError =
				err instanceof Error && err.message
					? err.message
					: "Failed to activate inbound batch.";
		} finally {
			isActivatingInbound = false;
		}
	}

	function toggleRowExpanded(productId: string) {
		if (expandedIds.includes(productId)) {
			expandedIds = expandedIds.filter((id) => id !== productId);
		} else {
			expandedIds = [...expandedIds, productId];
		}
	}

	// Action Handlers
	function openDetail(product: ProductRecord) {
		selectedProduct = product;
		isDetailModalOpen = true;
	}

	function openEdit(product: ProductRecord) {
		void goto(`/product/manage/edit?id=${product.id}`);
	}

	function handleSaveEdit() {
		if (!selectedProduct) return;
		if (!formName.trim() || !formSku.trim()) {
			showToast(t("product.manage.nameSkuRequired"));
			return;
		}

		products = products.map((p) =>
			p.id === selectedProduct?.id
				? {
						...p,
						name: formName.trim(),
						sku: formSku.trim().toUpperCase(),
						category: formCategory,
						merk: formMerk,
						warehouse: formWarehouse,
						stock: Number(formStock) || 0,
						status: formStatus,
					}
				: p,
		);

		isEditModalOpen = false;
		showToast(t("product.manage.productUpdated", { name: formName }));
	}

	function handleOpenDelete(product: ProductRecord) {
		productToDelete = product;
		isDeleteModalOpen = true;
	}

	async function handleConfirmDelete() {
		if (!productToDelete) return;
		const targetId = productToDelete.id;
		const deletedName = productToDelete.name;

		const formData = new FormData();
		formData.set("id", targetId);

		const result = await submitProductAction("delete", formData);
		if (!result.ok) {
			showToast(result.message);
			isDeleteModalOpen = false;
			return;
		}

		selectedIds = selectedIds.filter((id) => id !== targetId);
		expandedIds = expandedIds.filter((id) => id !== targetId);
		showToast(t("product.manage.productDeleted", { name: deletedName }));
		isDeleteModalOpen = false;
		productToDelete = null;
		await refreshAll();
	}

	function handleOpenBulkDelete(ids?: (string | number)[]) {
		if (ids && ids.length > 0) selectedIds = ids;
		if (selectedIds.length === 0) return;
		isBulkDeleteModalOpen = true;
	}

	async function handleConfirmBulkDelete() {
		const targetIds = [...selectedIds];
		const formData = new FormData();
		formData.set("ids", JSON.stringify(targetIds));

		const result = await submitProductAction("deleteMany", formData);
		const data = result.data;
		const deletedCountValue = data?.deletedCount;
		const deletedCount =
			typeof deletedCountValue === "number" ? deletedCountValue : 0;
		const rawFirstError = data?.firstError;
		const rawMessage = data?.message;
		const errorMessage =
			(typeof rawFirstError === "string" && rawFirstError) ||
			(typeof rawMessage === "string" && rawMessage) ||
			(!result.ok ? result.message : "");

		expandedIds = expandedIds.filter((id) => !targetIds.includes(id));
		selectedIds = [];
		isBulkDeleteModalOpen = false;
		await refreshAll();

		if (deletedCount > 0) {
			showToast(
				t("product.manage.bulkProductsDeleted", {
					count: deletedCount,
				}),
			);
		} else if (errorMessage) {
			showToast(errorMessage);
		}
	}
</script>

<svelte:head>
	<title>{t("product.manage.title")} | Cronsyst</title>
</svelte:head>

<div class="space-y-6">
	<!-- Toast Notification Banner -->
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

	<!-- Header & Action Bar [Title Modul judul dan sub judul (kegunaan) - tombol create] (justify between - center) -->
	<!-- Catatan: tombol create mengarah ke page : product/manage/create sehingga bukan dialog -->
	<div
		class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"
	>
		<div>
			<h1
				class="font-heading text-2xl font-bold tracking-tight text-foreground md:text-3xl"
			>
				{t("product.manage.title")}
			</h1>
			<p class="text-xs sm:text-sm text-muted-foreground mt-1.5">
				{t("product.manage.subtitle")}
			</p>
		</div>

		<div>
			<a
				href="/product/manage/create"
				class={cn(
					buttonVariants({ variant: "default", size: "default" }),
					"h-10 gap-2 rounded-lg bg-primary px-4 text-xs font-semibold text-white shadow-sm hover:bg-primary/90 transition-all cursor-pointer",
				)}
			>
				<PlusIcon class="size-4" />
				<span>{t("product.manage.createBtn")}</span>
			</a>
		</div>
	</div>

	<!-- Search & Filters Container [search kolom (name, sku) - width full, filter berdasar category, filter berdasar merk, filter berdasar gudang, tombol reset] (full size) -->
	<div class="w-full space-y-3">
		<div class="flex flex-col gap-3 lg:flex-row lg:items-center">
			<!-- Search Column (name, sku) - full width -->
			<form
				onsubmit={(e) => {
					e.preventDefault();
					handleSearch();
				}}
				class="flex flex-1 items-center gap-2"
			>
				<div class="relative flex-1">
					<SearchIcon
						class="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground z-10"
					/>
					<Input
						type="text"
						role="searchbox"
						bind:value={searchInput}
						placeholder={t("product.manage.searchPlaceholder")}
						class="h-10 w-full rounded-lg border border-border/80 bg-white dark:bg-card pl-10 pr-9 text-xs sm:text-sm text-foreground placeholder:text-muted-foreground/70 focus:border-primary focus:outline-hidden focus:ring-1 focus:ring-primary focus-visible:border-primary focus-visible:ring-1 focus-visible:ring-primary shadow-xs transition-all [&::-webkit-search-cancel-button]:hidden [&::-webkit-search-decoration]:hidden"
					/>
					{#if searchInput || searchQuery}
						<button
							type="button"
							onclick={clearSearch}
							class="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
							aria-label="Clear search"
						>
							<XIcon class="size-4" />
						</button>
					{/if}
				</div>
				<Button.Root
					type="submit"
					class="h-10 shrink-0 gap-1.5 rounded-lg bg-primary px-4 text-xs font-semibold text-white shadow-xs hover:bg-primary/90 transition-all cursor-pointer"
				>
					<SearchIcon class="size-3.5" />
					<span>{t("product.manage.searchBtn")}</span>
				</Button.Root>
			</form>

			<!-- Filter by Category (CategorySelectDialog) -->
			<div class="relative w-full sm:w-56">
				<button
					type="button"
					onclick={() => (isCategoryFilterDialogOpen = true)}
					class="flex h-10 w-full items-center justify-between gap-2 rounded-lg border border-border bg-white dark:bg-card px-3 text-left text-xs font-medium text-foreground shadow-xs cursor-pointer hover:border-primary/50 hover:bg-slate-50 dark:hover:bg-muted/60 transition-colors"
				>
					<span
						class={cn(
							"truncate",
							selectedCategory === "all" &&
								"text-muted-foreground",
						)}
					>
						{selectedCategoryBreadcrumb ||
							t("product.manage.filterCategory")}
					</span>
					{#if selectedCategory === "all"}
						<ChevronRightIcon
							class="size-3.5 shrink-0 text-muted-foreground"
						/>
					{/if}
				</button>
				{#if selectedCategory !== "all"}
					<button
						type="button"
						onclick={clearCategoryFilter}
						class="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
						aria-label="Clear category filter"
					>
						<XIcon class="size-3.5" />
					</button>
				{/if}
			</div>

			<!-- Filter by Merk -->
			<div class="w-full sm:w-44">
				<Select.Root
					type="single"
					bind:value={() => selectedMerk, (v) =>
						applyFilters({ brandId: v || "all" })}
					items={merkFilterItems}
				>
					<Select.Trigger
						class="h-10 w-full rounded-lg border border-border bg-white dark:bg-card px-3 text-xs font-medium text-foreground shadow-xs cursor-pointer hover:border-primary/50 hover:bg-slate-50 dark:hover:bg-muted/60 transition-colors"
					>
						<Select.Value
							placeholder={t("product.manage.filterMerk")}
						/>
					</Select.Trigger>
					<Select.Content>
						{#each merkFilterItems as opt}
							<Select.Item value={opt.value} label={opt.label}>
								{opt.label}
							</Select.Item>
						{/each}
					</Select.Content>
				</Select.Root>
			</div>

			<!-- Filter by Warehouse (Gudang) -->
			<div class="w-full sm:w-56">
				<Select.Root
					type="single"
					bind:value={() => selectedWarehouse, (v) =>
						applyFilters({ warehouseId: v || "" })}
					items={warehouseFilterItems}
				>
					<Select.Trigger
						class="h-10 w-full rounded-lg border border-border bg-white dark:bg-card px-3 text-xs font-medium text-foreground shadow-xs cursor-pointer hover:border-primary/50 hover:bg-slate-50 dark:hover:bg-muted/60 transition-colors"
					>
						<Select.Value
							placeholder={t("product.manage.filterWarehouse")}
						/>
					</Select.Trigger>
					<Select.Content>
						{#each warehouseFilterItems as opt}
							<Select.Item value={opt.value} label={opt.label}>
								{opt.label}
							</Select.Item>
						{/each}
					</Select.Content>
				</Select.Root>
			</div>

			<!-- Reset Button -->
			<Button.Root
				variant="outline"
				onclick={resetFilters}
				class="h-10 gap-1.5 rounded-lg border border-border bg-white dark:bg-card px-3.5 text-xs font-semibold text-foreground hover:bg-slate-50 dark:hover:bg-muted hover:text-foreground shadow-xs cursor-pointer shrink-0 transition-colors group/reset"
				title="Reset all filters"
			>
				<RotateCcwIcon
					class="size-3.5 text-muted-foreground group-hover/reset:text-foreground transition-colors"
				/>
				<span>{t("product.manage.reset")}</span>
			</Button.Root>

			{#if selectedIds.length > 0}
				<Button.Root
					type="button"
					variant="destructive"
					size="default"
					onclick={() => handleOpenBulkDelete()}
					class="h-10 gap-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white px-3.5 text-xs font-semibold shadow-xs cursor-pointer shrink-0 transition-all animate-in fade-in"
				>
					<Trash2Icon class="size-3.5" />
					<span>{t("common.delete")} ({selectedIds.length})</span>
				</Button.Root>
			{/if}
		</div>
	</div>

	<!-- Product Management Table Card (DataTable with Pagination min 10 & Sorting on Name and CreatedAt & Collapsible Row) -->
	<DataTable
		data={filteredProducts}
		{columns}
		loading={isLoading}
		bind:page={currentPage}
		bind:perPage={pageSize}
		perPageOptions={[10, 20, 50, 100]}
		bind:sortKey
		bind:sortDirection
		emptyMessage={t("product.manage.emptyState")}
		emptyIcon={PackageIcon}
		selectable={true}
		bind:selectedIds
		bind:expandedIds
		onBulkDelete={handleOpenBulkDelete}
	>
		{#snippet cell({
			item,
			column,
		}: {
			item: ProductRecord;
			column: DataTableColumn<ProductRecord>;
		})}
			{#if column.id === "name"}
				<!-- Product: (gambar product, nama produk, sku) + collapsible button for variant -->
				<div class="flex items-center gap-3">
					<!-- Collapsible trigger for product variants -->
					{#if item.variants && item.variants.length > 0}
						<Button.Root
							variant="ghost"
							type="button"
							onclick={(e) => {
								e.stopPropagation();
								toggleRowExpanded(item.id);
							}}
							size="icon"
							class="flex size-7 shrink-0 items-center justify-center text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
							title={expandedIds.includes(item.id)
								? t("product.manage.toggleVariantsClose")
								: t("product.manage.toggleVariantsOpen")}
							aria-label="Toggle product variants"
						>
							{#if expandedIds.includes(item.id)}
								<ChevronDownIcon class="size-4 text-primary" />
							{:else}
								<ChevronRightIcon class="size-4" />
							{/if}
						</Button.Root>
					{:else}
						<div class="size-7 shrink-0"></div>
					{/if}

					<!-- Product Image -->
					<div
						class="relative size-12 shrink-0 overflow-hidden rounded-lg border border-border/80 bg-muted/40 shadow-xs"
					>
						<img
							src={item.image}
							alt={item.name}
							class="h-full w-full object-cover"
							loading="lazy"
						/>
					</div>

					<!-- Product Name, SKU, Category & Variants Badge -->
					<div class="flex flex-col min-w-0">
						<button
							type="button"
							class="text-left text-xs font-semibold text-foreground truncate max-w-xs sm:max-w-md hover:text-primary transition-colors cursor-pointer"
							onclick={() => openDetail(item)}
						>
							{item.name}
						</button>
						<div class="flex flex-wrap items-center gap-2 mt-0.5">
							<span
								class="font-mono text-[11px] text-muted-foreground"
							>
								{item.sku}
							</span>
							<span class="text-[10px] text-muted-foreground/60"
								>•</span
							>
							{#if item.variants && item.variants.length > 0}
								<span
									class="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary"
								>
									<LayersIcon class="size-2.5" />
									{t("product.manage.variantsCount", {
										count: item.variants.length,
									})}
								</span>
							{/if}
						</div>
					</div>
				</div>
			{:else if column.id === "merk"}
				<span
					class="inline-flex items-center rounded-md bg-muted/60 px-2.5 py-1 text-xs font-medium text-foreground"
				>
					{item.merk || "-"}
				</span>
			{:else if column.id === "stock"}
				<!-- Stok: e.g. 100 -->
				<span
					class="font-mono text-xs font-bold text-foreground bg-slate-100 dark:bg-muted/70 px-2.5 py-1 rounded-md shadow-xs"
				>
					{item.stock}
				</span>
			{:else if column.id === "status"}
				<!-- Status: Switch Button - Active / Disable -->
				<div class="flex items-center justify-center gap-2">
					<Switch
						checked={item.status === "active"}
						onCheckedChange={(checked: boolean) =>
							toggleProductStatus(item.id, checked)}
						size="sm"
						aria-label="Toggle product status"
					/>
				</div>
			{:else if column.id === "createdAt"}
				<!-- CreatedAt: 18/02/2026 -->
				<span
					class="inline-flex items-center gap-1.5 font-mono text-xs text-muted-foreground"
				>
					<CalendarIcon class="size-3 text-muted-foreground/70" />
					{item.createdAt}
				</span>
			{:else if column.id === "actions"}
				<!-- Actions: More button with Dropdown menu (detail, edit, delete) -->
				<DropdownMenu.Root>
					<DropdownMenu.Trigger
						class={buttonVariants({
							variant: "ghost",
							size: "icon-sm",
							class: "bg-white dark:bg-card hover:bg-slate-50 dark:hover:bg-muted text-muted-foreground hover:text-foreground cursor-pointer transition-colors",
						})}
						aria-label="Product actions"
					>
						<EllipsisVerticalIcon class="size-4" />
						<span class="sr-only">Actions</span>
					</DropdownMenu.Trigger>
					<DropdownMenu.Content align="end" class="w-44 p-1">
						<DropdownMenu.Item
							onclick={() => openDetail(item)}
							class="cursor-pointer gap-2 text-xs py-1.5"
						>
							<EyeIcon class="size-3.5 text-muted-foreground" />
							<span>{t("product.manage.actionDetail")}</span>
						</DropdownMenu.Item>
						<DropdownMenu.Item
							onclick={() => openEdit(item)}
							class="cursor-pointer gap-2 text-xs py-1.5"
						>
							<PencilIcon
								class="size-3.5 text-muted-foreground"
							/>
							<span>{t("product.manage.actionEdit")}</span>
						</DropdownMenu.Item>
						<DropdownMenu.Separator />
						<DropdownMenu.Item
							onclick={() => handleOpenDelete(item)}
							class="cursor-pointer gap-2 text-xs py-1.5 text-red-600 dark:text-red-400 focus:text-red-600 focus:bg-red-50 dark:focus:bg-red-950/40"
						>
							<Trash2Icon class="size-3.5" />
							<span>{t("product.manage.actionDelete")}</span>
						</DropdownMenu.Item>
					</DropdownMenu.Content>
				</DropdownMenu.Root>
			{/if}
		{/snippet}

		<!-- Collapsible Nested Variant Row -->
		{#snippet expandedRowSnippet({ item }: { item: ProductRecord })}
			<div
				class="p-4 sm:p-5 border-y border-border/70 animate-in fade-in slide-in-from-top-1 duration-200"
			>
				<div class="flex items-center gap-2 mb-3">
					<div
						class="flex size-6 items-center justify-center rounded-md bg-primary/10 text-primary"
					>
						<LayersIcon class="size-3.5" />
					</div>
					<h4
						class="text-xs font-bold text-foreground tracking-wider"
					>
						{t("product.manage.variantsTitle", {
							count: item.variants?.length ?? 0,
						})}
					</h4>
				</div>

				{#if item.variants && item.variants.length > 0}
					<div
						class="overflow-hidden rounded-lg border border-border/80 bg-white dark:bg-card shadow-xs"
					>
						<table class="w-full text-xs">
							<thead>
								<tr
									class="border-b border-border/70 bg-muted/40 text-[11px] font-semibold text-muted-foreground uppercase"
								>
									<th class="py-2.5 px-4 text-left">
										{t("product.manage.variant")}
									</th>
									<th class="py-2.5 px-4 text-right">
										{t("product.manage.variantCost")}
									</th>
									<th class="py-2.5 px-4 text-right">
										{t("product.manage.variantPrice")}
									</th>
									<th class="py-2.5 px-4 text-right">
										{t("product.manage.variantStock")}
									</th>
									<th class="py-2.5 px-4 text-right">
										{t("product.manage.colActions")}
									</th>
								</tr>
							</thead>
							<tbody
								class="divide-y divide-border/50 font-normal"
							>
								{#each item.variants as variant}
									<tr
										class="hover:bg-muted/30 transition-colors"
									>
										<!-- Variant: Gambar Variant, Nama Variant, Sku Variant -->
										<td class="py-2.5 px-4">
											<div
												class="flex items-center gap-3"
											>
												<div
													class="relative size-10 shrink-0 overflow-hidden rounded-md border border-border/70 bg-muted/30 shadow-2xs"
												>
													<img
														src={variant.image ||
															item.image}
														alt={variant.name}
														class="h-full w-full object-cover"
														loading="lazy"
													/>
												</div>
												<div
													class="flex flex-col min-w-0"
												>
													<span
														class="font-semibold text-xs text-foreground truncate"
													>
														{variant.name}
													</span>
													<span
														class="font-mono text-[11px] text-muted-foreground"
													>
														{variant.sku}
													</span>
												</div>
											</div>
										</td>
										<!-- Cost: modal idr -->
										<td
											class="py-2.5 px-4 text-right text-muted-foreground"
										>
											{formatRupiah(variant.cost)}
										</td>
										<!-- Price: harga idr -->
										<td
											class="py-2.5 px-4 text-right text-muted-foreground"
										>
											{formatRupiah(variant.price)}
										</td>
										<!-- Stock: 20 -->
										<td class="py-2.5 px-4 text-right">
											<button
												type="button"
												onclick={() =>
													openVariantBatches(
														item,
														variant,
													)}
												class="inline-flex items-center gap-1 rounded-md bg-muted px-2.5 py-0.5 font-mono text-xs font-semibold text-foreground hover:bg-primary/10 hover:text-primary transition-colors cursor-pointer"
												title={t(
													"product.manage.viewBatches",
												)}
											>
												<span>{variant.stock}</span>
												<LayersIcon
													class="size-3 opacity-60"
												/>
											</button>
										</td>
										<!-- Action: View Batches & Add Stock -->
										<td class="py-2.5 px-4 text-right">
											<div
												class="inline-flex items-center justify-end gap-1.5"
											>
												<Button.Root
													type="button"
													variant="outline"
													size="sm"
													onclick={() =>
														openVariantBatches(
															item,
															variant,
														)}
													class="h-7 gap-1 rounded-md px-2.5 text-[11px] font-medium hover:border-primary/50 hover:text-primary cursor-pointer"
												>
													<LayersIcon class="size-3" />
													<span>
														{t(
															"product.manage.viewBatches",
														)}
													</span>
												</Button.Root>
												<Button.Root
													type="button"
													variant="outline"
													size="sm"
													onclick={() =>
														openAddVariantStock(
															item,
															variant,
														)}
													class="h-7 gap-1 rounded-md px-2.5 text-[11px] font-medium hover:border-primary/50 hover:text-primary cursor-pointer"
												>
													<PlusIcon class="size-3" />
													<span>
														{t(
															"product.manage.addVariantStock",
														)}
													</span>
												</Button.Root>
											</div>
										</td>
									</tr>
								{/each}
							</tbody>
						</table>
					</div>
				{:else}
					<p class="text-xs text-muted-foreground italic">
						{t("product.manage.noVariantsFound")}
					</p>
				{/if}
			</div>
		{/snippet}
	</DataTable>
</div>

<!-- Modal 1: Detail Product -->
<Dialog.Root bind:open={isDetailModalOpen}>
	<Dialog.Content class="sm:max-w-xl">
		<Dialog.Header>
			<Dialog.Title class="text-base font-bold text-foreground">
				{t("product.manage.detailProductTitle")}
			</Dialog.Title>
			<Dialog.Description class="text-xs text-muted-foreground">
				{t("product.manage.detailProductDesc")}
			</Dialog.Description>
		</Dialog.Header>

		{#if selectedProduct}
			<div class="space-y-4 py-2 text-xs">
				<div
					class="flex items-center gap-4 p-3.5 rounded-xl border border-border/70 bg-muted/30"
				>
					<img
						src={selectedProduct.image}
						alt={selectedProduct.name}
						class="size-16 rounded-lg object-cover border border-border"
					/>
					<div class="flex-1 min-w-0">
						<h3
							class="font-heading text-sm font-bold text-foreground truncate"
						>
							{selectedProduct.name}
						</h3>
						<p
							class="font-mono text-xs text-muted-foreground mt-0.5"
						>
							SKU: {selectedProduct.sku}
						</p>
						<div class="flex items-center gap-2 mt-1">
							<span
								class="inline-flex items-center gap-1 text-[11px] font-semibold text-primary bg-primary/10 px-2 py-0.5 rounded-md"
							>
								{selectedProduct.category}
							</span>
							<span
								class="text-[11px] font-medium text-muted-foreground"
							>
								{t("product.manage.brand")}: {selectedProduct.merk}
							</span>
						</div>
					</div>
				</div>

				<div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
					<div class="p-3 rounded-lg border border-border/60 bg-card">
						<span class="text-muted-foreground block text-[11px]">
							{t("product.manage.totalStock")}
						</span>
						<span
							class="font-mono text-sm font-bold text-foreground mt-0.5 block"
						>
							{selectedProduct.stock}
							{t("product.manage.unit")}
						</span>
					</div>

					<div class="p-3 rounded-lg border border-border/60 bg-card">
						<span class="text-muted-foreground block text-[11px]">
							{t("product.manage.colStatus")}
						</span>
						<span
							class={cn(
								"inline-flex items-center gap-1.5 mt-1 font-semibold text-xs",
								selectedProduct.status === "active"
									? "text-emerald-600 dark:text-emerald-400"
									: "text-muted-foreground",
							)}
						>
							<span
								class={cn(
									"size-2 rounded-full",
									selectedProduct.status === "active"
										? "bg-emerald-500"
										: "bg-slate-400",
								)}
							></span>
							{selectedProduct.status === "active"
								? t("product.manage.statusActive")
								: t("product.manage.statusDisable")}
						</span>
					</div>

					<div class="p-3 rounded-lg border border-border/60 bg-card">
						<span class="text-muted-foreground block text-[11px]">
							{t("product.manage.basePrice")}
						</span>
						<span
							class="font-mono text-xs font-semibold text-foreground mt-1 block"
						>
							{formatRupiah(selectedProduct.price)}
						</span>
					</div>

					<div class="p-3 rounded-lg border border-border/60 bg-card">
						<span class="text-muted-foreground block text-[11px]">
							{t("product.manage.colCreatedAt")}
						</span>
						<span
							class="font-mono text-xs text-foreground mt-1 block font-medium"
						>
							{selectedProduct.createdAt}
						</span>
					</div>
				</div>

				<div class="p-3 rounded-lg border border-border/60 bg-card">
					<span class="text-muted-foreground block text-[11px]">
						{t("product.manage.storageWarehouse")}
					</span>
					<span class="font-medium text-foreground mt-0.5 block">
						{selectedProduct.warehouse}
					</span>
				</div>

				<!-- Variants in Detail Dialog -->
				{#if selectedProduct.variants && selectedProduct.variants.length > 0}
					<div class="space-y-2">
						<h4
							class="font-bold text-xs text-foreground uppercase tracking-wider"
						>
							{t("product.manage.variantsList", {
								count: selectedProduct.variants.length,
							})}
						</h4>
						<div
							class="max-h-56 overflow-y-auto rounded-lg border border-border"
						>
							<table class="w-full text-xs">
								<thead>
									<tr
										class="bg-muted/50 border-b border-border text-[11px] text-muted-foreground"
									>
										<th class="py-2.5 px-3 text-left"
											>{t("product.manage.variant")}</th
										>
										<th class="py-2.5 px-3 text-right"
											>{t(
												"product.manage.variantCost",
											)}</th
										>
										<th class="py-2.5 px-3 text-right"
											>{t(
												"product.manage.variantPrice",
											)}</th
										>
										<th class="py-2.5 px-3 text-center"
											>{t(
												"product.manage.variantStock",
											)}</th
										>
									</tr>
								</thead>
								<tbody
									class="divide-y divide-border font-normal"
								>
									{#each selectedProduct.variants as v}
										<tr class="hover:bg-muted/20">
											<td class="py-2 px-3">
												<div
													class="flex items-center gap-2.5"
												>
													<img
														src={v.image ||
															selectedProduct.image}
														alt={v.name}
														class="size-8 rounded-md object-cover border border-border shrink-0"
													/>
													<div
														class="flex flex-col min-w-0"
													>
														<span
															class="font-semibold text-foreground truncate"
															>{v.name}</span
														>
														<span
															class="font-mono text-[10px] text-muted-foreground"
															>{v.sku}</span
														>
													</div>
												</div>
											</td>
											<td
												class="py-2 px-3 text-right font-medium font-mono text-muted-foreground"
											>
												{formatRupiah(v.cost)}
											</td>
											<td
												class="py-2 px-3 text-right font-medium font-mono"
											>
												{formatRupiah(v.price)}
											</td>
											<td
												class="py-2 px-3 text-center font-mono"
											>
												<span
													class="inline-flex items-center rounded-md bg-muted px-2 py-0.5 text-xs font-semibold"
												>
													{v.stock}
												</span>
											</td>
										</tr>
									{/each}
								</tbody>
							</table>
						</div>
					</div>
				{/if}
			</div>
		{/if}

		<Dialog.Footer class="pt-2">
			<Button.Root
				variant="outline"
				onclick={() => (isDetailModalOpen = false)}
				class="h-9 text-xs"
			>
				{t("common.cancel")}
			</Button.Root>
		</Dialog.Footer>
	</Dialog.Content>
</Dialog.Root>

<!-- Modal 2: Edit Product -->
<Dialog.Root bind:open={isEditModalOpen}>
	<Dialog.Content class="sm:max-w-lg">
		<Dialog.Header>
			<Dialog.Title class="text-base font-bold text-foreground">
				{t("product.manage.editProductTitle")}
			</Dialog.Title>
			<Dialog.Description class="text-xs text-muted-foreground">
				{t("product.manage.editProductDesc")}
			</Dialog.Description>
		</Dialog.Header>

		{#if selectedProduct}
			<form
				onsubmit={(e) => {
					e.preventDefault();
					handleSaveEdit();
				}}
				class="space-y-3.5 py-2 text-xs"
			>
				<div class="space-y-1">
					<Label for="edit-prod-name" class="text-xs font-semibold"
						>{t("product.manage.productName")}</Label
					>
					<Input
						id="edit-prod-name"
						type="text"
						bind:value={formName}
						class="h-9 text-xs"
						required
					/>
				</div>

				<div class="grid grid-cols-2 gap-3">
					<div class="space-y-1">
						<Label for="edit-prod-sku" class="text-xs font-semibold"
							>{t("product.manage.productSku")}</Label
						>
						<Input
							id="edit-prod-sku"
							type="text"
							bind:value={formSku}
							class="h-9 text-xs font-mono uppercase"
							required
						/>
					</div>

					<div class="space-y-1">
						<Label
							for="edit-prod-stock"
							class="text-xs font-semibold"
							>{t("product.manage.colStock")}</Label
						>
						<Input
							id="edit-prod-stock"
							type="number"
							min="0"
							bind:value={formStock}
							class="h-9 text-xs font-mono"
							required
						/>
					</div>
				</div>

				<div class="grid grid-cols-2 gap-3">
					<div class="space-y-1">
						<Label class="text-xs font-semibold"
							>{t("product.manage.category")}</Label
						>
						<select
							bind:value={formCategory}
							class="h-9 w-full rounded-md border border-border bg-background px-3 text-xs"
						>
							{#each backendCategories as cat}
								<option value={cat.name}>{cat.name}</option>
							{/each}
						</select>
					</div>

					<div class="space-y-1">
						<Label class="text-xs font-semibold"
							>{t("product.manage.brand")}</Label
						>
						<select
							bind:value={formMerk}
							class="h-9 w-full rounded-md border border-border bg-background px-3 text-xs"
						>
							{#each backendBrands as mrk}
								<option value={mrk.name}>{mrk.name}</option>
							{/each}
						</select>
					</div>
				</div>

				<div class="space-y-1">
					<Label class="text-xs font-semibold"
						>{t("product.manage.warehouse")}</Label
					>
					<select
						bind:value={formWarehouse}
						class="h-9 w-full rounded-md border border-border bg-background px-3 text-xs"
					>
						{#each backendWarehouses as wh}
							<option value={wh.name}>{wh.name}</option>
						{/each}
					</select>
				</div>

				<div
					class="flex items-center justify-between p-3 rounded-lg border border-border/80 bg-muted/20"
				>
					<div>
						<span
							class="text-xs font-semibold text-foreground block"
							>{t("product.manage.colStatus")}</span
						>
						<span class="text-[11px] text-muted-foreground"
							>{t("product.manage.activateProductNotice")}</span
						>
					</div>
					<Switch
						checked={formStatus === "active"}
						onCheckedChange={(checked: boolean) =>
							(formStatus = checked ? "active" : "disable")}
					/>
				</div>

				<Dialog.Footer class="pt-4 gap-2">
					<Button.Root
						type="button"
						variant="outline"
						onclick={() => (isEditModalOpen = false)}
						class="h-9 text-xs"
					>
						{t("common.cancel")}
					</Button.Root>
					<Button.Root
						type="submit"
						class="h-9 text-xs bg-primary text-white hover:bg-primary/90"
					>
						{t("common.save")}
					</Button.Root>
				</Dialog.Footer>
			</form>
		{/if}
	</Dialog.Content>
</Dialog.Root>

<!-- Modal 3: Delete Confirmation (Single & Bulk) -->
<ConfirmDialog
	bind:open={isDeleteModalOpen}
	title={t("product.manage.deleteTitle")}
	description={t("product.manage.deleteDesc")}
	variant="danger"
	confirmLabel={t("common.deleteNow")}
	cancelLabel={t("common.cancel")}
	onConfirm={handleConfirmDelete}
>
	{#if productToDelete}
		<p>
			{t("product.manage.deleteConfirmSingleQuestion")}
			<strong class="text-red-600 dark:text-red-400 font-bold">
				{productToDelete.name} ({productToDelete.sku})
			</strong>?
		</p>
		<p class="text-xs text-muted-foreground">
			{t("product.manage.deleteConfirmSingleWarning")}
		</p>
	{/if}
</ConfirmDialog>

<ConfirmDialog
	bind:open={isBulkDeleteModalOpen}
	title={t("product.manage.deleteBulkTitle", { count: selectedIds.length })}
	description={t("product.manage.deleteBulkDesc")}
	variant="danger"
	confirmLabel={t("common.deleteNow")}
	cancelLabel={t("common.cancel")}
	onConfirm={handleConfirmBulkDelete}
>
	<p>
		{t("product.manage.deleteConfirmBulkQuestion", {
			count: selectedIds.length,
		})}
	</p>
	<p class="text-xs text-muted-foreground">
		{t("product.manage.deleteConfirmBulkWarn")}
	</p>
</ConfirmDialog>

<!-- Category Filter Select Dialog -->
<CategorySelectDialog
	bind:open={isCategoryFilterDialogOpen}
	value={selectedCategoryBreadcrumb}
	categories={master.categoryTree}
	title={t("product.manage.filterCategory")}
	onSelect={(_selectedBreadcrumb, selectedNode) => {
		applyFilters({ categoryId: selectedNode?.id ?? "all" });
	}}
/>

<!-- Add Variant Stock Dialog -->
<Dialog.Root bind:open={isAddStockModalOpen}>
	<Dialog.Content class="sm:max-w-md rounded-xl">
		<Dialog.Header>
			<Dialog.Title class="font-heading text-base font-bold text-foreground">
				{t("product.manage.addStockTitle")}
			</Dialog.Title>
			<Dialog.Description class="text-xs text-muted-foreground">
				{t("product.manage.addStockDesc")}
			</Dialog.Description>
		</Dialog.Header>

		{#if addStockTarget}
			<form
				onsubmit={(e) => {
					e.preventDefault();
					void handleSubmitAddStock();
				}}
				class="space-y-4 py-2 text-xs"
			>
				<div
					class="flex items-center gap-3 rounded-lg border border-border/70 bg-muted/30 p-3"
				>
					<img
						src={addStockTarget.variant.image ||
							addStockTarget.product.image}
						alt={addStockTarget.variant.name}
						class="size-11 shrink-0 rounded-md border border-border object-cover"
					/>
					<div class="min-w-0 flex-1">
						<p class="truncate font-semibold text-foreground">
							{addStockTarget.product.name}
						</p>
						<p class="truncate text-muted-foreground">
							{addStockTarget.variant.name} ·{" "}
							<span class="font-mono">
								{addStockTarget.variant.sku}
							</span>
						</p>
					</div>
				</div>

				<div class="space-y-1.5">
					<Label class="text-xs font-semibold">
						{t("product.manage.addStockWarehouse")}
					</Label>
					<select
						bind:value={addStockWarehouseId}
						class="h-9 w-full rounded-md border border-border bg-background px-3 text-xs"
						required
					>
						{#each backendWarehouses as wh}
							<option value={wh.id}>
								{wh.name} ({wh.code})
							</option>
						{/each}
					</select>
				</div>

				<div class="space-y-1.5">
					<Label class="text-xs font-semibold">
						{t("product.manage.addStockQty")}
					</Label>
					<Input
						type="number"
						min={1}
						step={1}
						bind:value={addStockQty}
						class="h-9 text-xs font-mono"
						required
					/>
				</div>

				<div class="grid grid-cols-2 gap-3">
					<div class="space-y-1.5">
						<Label class="text-xs font-semibold">
							{t("product.manage.addStockCost")}
						</Label>
						<Input
							type="number"
							min={1}
							step="any"
							bind:value={addStockCostPrice}
							class="h-9 text-xs font-mono"
							required
						/>
					</div>
					<div class="space-y-1.5">
						<Label class="text-xs font-semibold">
							{t("product.manage.addStockSellingPrice")}
						</Label>
						<Input
							type="number"
							min={0}
							step="any"
							bind:value={addStockSellingPrice}
							class="h-9 text-xs font-mono"
						/>
					</div>
				</div>

				{#if addStockError}
					<div
						class="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
					>
						{addStockError}
					</div>
				{/if}

				<Dialog.Footer class="pt-2 flex justify-end gap-2">
					<Button.Root
						type="button"
						variant="outline"
						onclick={() => (isAddStockModalOpen = false)}
						class="h-9 px-4 text-xs font-medium cursor-pointer"
					>
						{t("common.cancel")}
					</Button.Root>
					<Button.Root
						type="submit"
						disabled={isAddingStock}
						class="h-9 gap-1.5 rounded-lg bg-primary px-4 text-xs font-semibold text-white shadow-xs hover:bg-primary/90 cursor-pointer"
					>
						<PlusIcon class="size-3.5" />
						<span>
							{isAddingStock
								? t("product.manage.addStockSubmitting")
								: t("product.manage.addStockSubmit")}
						</span>
					</Button.Root>
				</Dialog.Footer>
			</form>
		{/if}
	</Dialog.Content>
</Dialog.Root>

<!-- Variant Stock Batches Detail Dialog -->
<Dialog.Root bind:open={isBatchModalOpen}>
	<Dialog.Content class="sm:max-w-2xl rounded-xl">
		<Dialog.Header>
			<Dialog.Title class="font-heading text-base font-bold text-foreground">
				{t("product.manage.batchDetailTitle")}
			</Dialog.Title>
			<Dialog.Description class="text-xs text-muted-foreground">
				{t("product.manage.batchDetailDesc")}
			</Dialog.Description>
		</Dialog.Header>

		{#if batchTarget}
			<div class="space-y-4 py-2 text-xs">
				<div
					class="flex items-center gap-3 rounded-lg border border-border/70 bg-muted/30 p-3"
				>
					<img
						src={batchTarget.variant.image ||
							batchTarget.product.image}
						alt={batchTarget.variant.name}
						class="size-11 shrink-0 rounded-md border border-border object-cover"
					/>
					<div class="min-w-0 flex-1">
						<p class="truncate font-semibold text-foreground">
							{batchTarget.product.name}
						</p>
						<p class="truncate text-muted-foreground">
							{batchTarget.variant.name} ·{" "}
							<span class="font-mono">
								{batchTarget.variant.sku}
							</span>
						</p>
					</div>
					<div class="text-right">
						<span class="text-[11px] text-muted-foreground block">
							{t("product.manage.warehouse")}
						</span>
						<span class="font-semibold text-foreground">
							{batchDetail?.warehouse
								? `${batchDetail.warehouse.name} (${batchDetail.warehouse.code})`
								: backendWarehouses.find(
										(w) => w.id === selectedWarehouse,
									)?.name || "-"}
						</span>
					</div>
				</div>

				{#if isLoadingBatches}
					<div
						class="flex items-center justify-center gap-2 py-8 text-muted-foreground"
					>
						<div
							class="size-5 rounded-full border-2 border-primary border-t-transparent animate-spin"
						></div>
						<span>Loading batches...</span>
					</div>
				{:else if batchError}
					<div
						class="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
					>
						{batchError}
					</div>
				{:else if batchDetail}
					<div class="grid grid-cols-3 gap-2.5">
						<div class="rounded-lg border border-border/70 bg-card p-3">
							<span class="text-[11px] text-muted-foreground block">
								{t("product.manage.variantStock")}
							</span>
							<span class="font-mono text-sm font-bold text-foreground">
								{batchDetail.stockOnHand}
							</span>
						</div>
						<div class="rounded-lg border border-border/70 bg-card p-3">
							<span class="text-[11px] text-muted-foreground block">
								{t("product.manage.batchReserved")}
							</span>
							<span class="font-mono text-sm font-bold text-foreground">
								{batchDetail.stockReserved}
							</span>
						</div>
						<div class="rounded-lg border border-border/70 bg-card p-3">
							<span class="text-[11px] text-muted-foreground block">
								{t("product.manage.variantPrice")}
							</span>
							<span class="font-mono text-sm font-bold text-foreground">
								{formatRupiah(batchDetail.sellingPrice)}
							</span>
						</div>
					</div>

					{#if batchDetail.batches.length === 0}
						<p
							class="py-6 text-center text-xs text-muted-foreground italic"
						>
							{t("product.manage.noBatchesFound")}
						</p>
					{:else}
						<div
							class="overflow-x-auto rounded-lg border border-border/80 max-h-72"
						>
							<table class="w-full text-xs">
								<thead>
									<tr
										class="border-b border-border/70 bg-muted/40 text-[11px] font-semibold text-muted-foreground uppercase"
									>
										<th class="py-2 px-3 text-left">
											{t("product.manage.batchId")}
										</th>
										<th class="py-2 px-3 text-left">
											{t("product.manage.batchStatus")}
										</th>
										<th class="py-2 px-3 text-right">
											{t("product.manage.batchQty")}
										</th>
										<th class="py-2 px-3 text-right">
											{t("product.manage.batchCostPrice")}
										</th>
										<th class="py-2 px-3 text-right">
											{t("product.manage.batchReceivedAt")}
										</th>
									</tr>
								</thead>
								<tbody class="divide-y divide-border/50">
									{#each batchDetail.batches as batch}
										<tr
											class={cn(
												"transition-colors",
												batch.isCurrentFifo
													? "bg-primary/5"
													: "hover:bg-muted/30",
											)}
										>
											<td class="py-2 px-3">
												<div class="flex items-center gap-1.5">
													<span
														class="font-mono text-[11px] text-foreground"
													>
														{batch.id.slice(0, 8)}
													</span>
													{#if batch.isCurrentFifo}
														<span
															class="inline-flex items-center rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-400"
														>
															{t(
																"product.manage.batchCurrentFifo",
															)}
														</span>
													{/if}
												</div>
											</td>
											<td class="py-2 px-3">
												<span
													class={cn(
														"inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold",
														batch.status === "ACTIVE"
															? "bg-blue-500/15 text-blue-700 dark:text-blue-400"
															: batch.status ===
																  "INBOUND"
																? "bg-amber-500/15 text-amber-700 dark:text-amber-400"
																: "bg-muted text-muted-foreground",
													)}
												>
													{batch.status}
												</span>
											</td>
											<td
												class="py-2 px-3 text-right font-mono font-semibold text-foreground"
											>
												{batch.remainingQty} / {batch.initialQty}
											</td>
											<td
												class="py-2 px-3 text-right font-mono text-muted-foreground"
											>
												{formatRupiah(batch.costPrice)}
											</td>
											<td
												class="py-2 px-3 text-right text-[11px] text-muted-foreground"
											>
												{batch.receivedAt
													? new Date(
															batch.receivedAt,
														).toLocaleString("id-ID")
													: "-"}
											</td>
										</tr>
									{/each}
								</tbody>
							</table>
						</div>
					{/if}
				{/if}

				<Dialog.Footer class="pt-2 flex justify-between sm:justify-end gap-2">
					<Button.Root
						type="button"
						variant="outline"
						onclick={() => (isBatchModalOpen = false)}
						class="h-9 px-4 text-xs font-medium cursor-pointer"
					>
						{t("common.close")}
					</Button.Root>
					{#if batchDetail?.inventoryId && batchDetail.batches.some(isInboundBatch)}
						<Button.Root
							type="button"
							variant="secondary"
							disabled={isActivatingInbound}
							onclick={() => void handleActivateInbound()}
							class="h-9 gap-1.5 rounded-lg px-4 text-xs font-semibold cursor-pointer"
						>
							<CheckIcon class="size-3.5" />
							<span>
								{isActivatingInbound
									? "Activating..."
									: "Activate Inbound"}
							</span>
						</Button.Root>
					{/if}
					<Button.Root
						type="button"
						onclick={() => {
							const target = batchTarget;
							isBatchModalOpen = false;
							if (target) {
								openAddVariantStock(
									target.product,
									target.variant,
								);
							}
						}}
						class="h-9 gap-1.5 rounded-lg bg-primary px-4 text-xs font-semibold text-white shadow-xs hover:bg-primary/90 cursor-pointer"
					>
						<PlusIcon class="size-3.5" />
						<span>{t("product.manage.addVariantStock")}</span>
					</Button.Root>
				</Dialog.Footer>
			</div>
		{/if}
	</Dialog.Content>
</Dialog.Root>

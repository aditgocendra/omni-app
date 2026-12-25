<script lang="ts">
	import type { PageProps } from "./$types";
	import { applyAction, deserialize } from "$app/forms";
	import { refreshAll } from "$app/navigation";

	import * as DropdownMenu from "$lib/components/ui/dropdown-menu/index.js";
	import * as Button from "$lib/components/ui/button/index.js";
	import { buttonVariants } from "$lib/components/ui/button/index.js";
	import * as Dialog from "$lib/components/ui/dialog/index.js";
	import * as Select from "$lib/components/ui/select/index.js";
	import { Input } from "$lib/components/ui/input/index.js";
	import { Label } from "$lib/components/ui/label/index.js";
	import { Textarea } from "$lib/components/ui/textarea/index.js";
	import {
		DataTable,
		ConfirmDialog,
		type DataTableColumn,
	} from "$lib/components/common/index.js";
	import { t } from "$lib/i18n/index.js";
	import { getMasterState } from "$lib/state/master.svelte.js";
	import { ApiClientError } from "#lib/api/http.ts";
	import { fetchTransferProducts } from "#lib/api/stock-transfer.ts";
	import {
		NO_ORIGIN_VALUE,
		type CreateTransferItemRow,
		type RawTransferRecord,
		type SearchedProductOption,
		type StockTransferRecord,
		type TransferProductRaw,
		type TransferStatus,
		type TransferVariantOption,
		type TransferWritePayload,
		type TransferWriteStatus,
	} from "#lib/contracts/inventory.ts";

	import PlusIcon from "@lucide/svelte/icons/plus";
	import SearchIcon from "@lucide/svelte/icons/search";
	import EllipsisVerticalIcon from "@lucide/svelte/icons/ellipsis-vertical";
	import EyeIcon from "@lucide/svelte/icons/eye";
	import CheckIcon from "@lucide/svelte/icons/check";
	import XIcon from "@lucide/svelte/icons/x";
	import PencilIcon from "@lucide/svelte/icons/pencil";
	import Trash2Icon from "@lucide/svelte/icons/trash-2";
	import ArrowRightLeftIcon from "@lucide/svelte/icons/arrow-right-left";
	import RotateCcwIcon from "@lucide/svelte/icons/rotate-ccw";
	import CalendarIcon from "@lucide/svelte/icons/calendar";
	import PackageIcon from "@lucide/svelte/icons/package";

	let { data }: PageProps = $props();

	function mapTransferRecord(tr: RawTransferRecord): StockTransferRecord {
		return {
			id: tr.id,
			codeTransfer: tr.code,
			date: new Date(tr.createdAt).toLocaleDateString("id-ID"),
			origin: tr.fromWarehouse
				? `${tr.fromWarehouse.name} (${tr.fromWarehouse.code})`
				: "Pusat / Request",
			destination: tr.toWarehouse
				? `${tr.toWarehouse.name} (${tr.toWarehouse.code})`
				: "-",
			products:
				tr.items?.reduce(
					(sum, it) => sum + (it.shippedQty || it.requestedQty || 0),
					0,
				) ?? 0,
			status: tr.status as TransferStatus,
			manager: "Warehouse Ops",
		};
	}

	const rawTransfers = $derived<RawTransferRecord[]>(data.transfers);

	const transfers = $derived<StockTransferRecord[]>(
		rawTransfers.map(mapTransferRecord),
	);

	const rawTransfersById = $derived.by(() => {
		const rawMap: Record<string, RawTransferRecord> = {};
		for (const tr of rawTransfers) {
			rawMap[tr.id] = tr;
		}
		return rawMap;
	});

	// Filter, Sort & Pagination states
	let searchQuery = $state("");
	let selectedWarehouse = $state("all");
	let selectedStatus = $state("all");
	let sortDirection = $state<"asc" | "desc" | "none">("none");
	let currentPage = $state(1);
	let pageSize = $state(5);

	$effect(() => {
		searchQuery;
		selectedWarehouse;
		selectedStatus;
		currentPage = 1;
		selectedIds = [];
	});

	const columns = $derived<DataTableColumn<StockTransferRecord>[]>([
		{
			id: "code",
			header: t("warehouse.transfer.colCode"),
		},
		{
			id: "date",
			header: t("warehouse.transfer.colDate"),
			sortable: true,
		},
		{
			id: "origin",
			header: t("warehouse.transfer.colOrigin"),
		},
		{
			id: "destination",
			header: t("warehouse.transfer.colDestination"),
		},
		{
			id: "products",
			header: t("warehouse.transfer.colProducts"),
		},
		{
			id: "status",
			header: t("warehouse.transfer.colStatus"),
		},
		{
			id: "actions",
			header: t("warehouse.transfer.colActions"),
			align: "right",
		},
	]);

	const master = getMasterState();
	const activeWarehouses = $derived(master.activeWarehouses);

	let formMode = $state<"create" | "edit">("create");
	let editingTransferId = $state<string | null>(null);
	let editingTransferCode = $state("");
	let createStatus = $state<TransferWriteStatus>("REQUESTED");
	let createFromWarehouseId = $state(NO_ORIGIN_VALUE);
	let createToWarehouseId = $state("");
	let createNotes = $state("");
	let createItems = $state<CreateTransferItemRow[]>([]);
	let variantSearchInput = $state("");
	let variantSearchInputRef = $state<HTMLInputElement | null>(null);
	let hasSearchedProducts = $state(false);
	let isProductDropdownOpen = $state(false);
	let searchedProducts = $state<SearchedProductOption[]>([]);
	let selectedVariantByProduct = $state<Record<string, string>>({});
	let isLoadingVariants = $state(false);
	let isCreatingTransfer = $state(false);
	let createTransferError = $state<string | null>(null);

	const createStatusItems = [
		{
			value: "REQUESTED",
			label: "REQUESTED (Pull Request to Destination)",
		},
		{ value: "DRAFT", label: "DRAFT (Push Draft from Origin)" },
		{
			value: "IN_TRANSIT",
			label: "IN_TRANSIT (Push & Ship FIFO Immediately)",
		},
	];

	const originWarehouseItems = $derived([
		...(createStatus === "REQUESTED"
			? [
					{
						value: NO_ORIGIN_VALUE,
						label: "Open Request (No Origin Yet)",
					},
				]
			: []),
		...activeWarehouses.map((wh) => ({
			value: wh.id,
			label: `${wh.name} (${wh.code})`,
		})),
	]);

	const destinationWarehouseItems = $derived(
		activeWarehouses.map((wh) => ({
			value: wh.id,
			label: `${wh.name} (${wh.code})`,
		})),
	);

	async function loadTransferVariants(warehouseId?: string, search?: string) {
		const trimmedSearch = search?.trim() ?? "";
		if (!trimmedSearch) {
			hasSearchedProducts = false;
			searchedProducts = [];
			selectedVariantByProduct = {};
			return;
		}

		isLoadingVariants = true;
		hasSearchedProducts = true;
		try {
			const effectiveWarehouseId =
				warehouseId && warehouseId !== NO_ORIGIN_VALUE
					? warehouseId
					: undefined;
			const products: TransferProductRaw[] = await fetchTransferProducts({
				search: trimmedSearch,
				...(effectiveWarehouseId
					? { warehouseId: effectiveWarehouseId }
					: {}),
				limit: 30,
			});
			const fallbackImg =
				"https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?w=150&auto=format&fit=crop&q=80";
			const nextSelection: Record<string, string> = {};
			const list: SearchedProductOption[] = [];

			for (const p of products) {
				const productThumb =
					p.thumb || p.variants?.[0]?.image || fallbackImg;
				const mappedVariants: TransferVariantOption[] = (
					p.variants ?? []
				).map((v) => ({
					id: v.id,
					name: v.name,
					sku: v.sku,
					productId: p.id,
					productName: p.name,
					image: v.image || productThumb,
					stockOnHand: v.stockOnHand ?? 0,
				}));
				if (mappedVariants.length > 0) {
					list.push({
						id: p.id,
						name: p.name,
						thumb: productThumb,
						variants: mappedVariants,
					});
					nextSelection[p.id] =
						selectedVariantByProduct[p.id] &&
						mappedVariants.some(
							(v) => v.id === selectedVariantByProduct[p.id],
						)
							? selectedVariantByProduct[p.id]
							: mappedVariants[0].id;
				}
			}
			searchedProducts = list;
			selectedVariantByProduct = nextSelection;
		} catch (error: unknown) {
			if (error instanceof ApiClientError) {
				searchedProducts = [];
				selectedVariantByProduct = {};
				showToast(error.message);
			} else {
				console.error("Failed to load variants for transfer:", error);
			}
		} finally {
			isLoadingVariants = false;
		}
	}

	// Dialog & Toast states
	let isCreateModalOpen = $state(false);
	let isDetailModalOpen = $state(false);
	let isDeleteModalOpen = $state(false);
	let transferToDelete = $state<StockTransferRecord | null>(null);
	let selectedIds = $state<(string | number)[]>([]);
	let selectedTransfer = $state<StockTransferRecord | null>(null);
	let toastMessage = $state<string | null>(null);

	const warehouseFilterOptions = $derived([
		{ value: "all", label: t("warehouse.transfer.filterWarehouse") },
		...activeWarehouses.map((wh) => ({
			value: wh.name,
			label: `${wh.name} (${wh.code})`,
		})),
	]);

	const statusFilterOptions = $derived([
		{ value: "all", label: t("warehouse.transfer.filterStatus") },
		{ value: "DRAFT", label: "DRAFT" },
		{ value: "REQUESTED", label: "REQUESTED" },
		{ value: "APPROVED", label: "APPROVED" },
		{ value: "IN_TRANSIT", label: "IN_TRANSIT" },
		{ value: "COMPLETED", label: "COMPLETED" },
		{ value: "REJECTED", label: "REJECTED" },
		{ value: "CANCELLED", label: "CANCELLED" },
	]);

	function showToast(msg: string) {
		toastMessage = msg;
		setTimeout(() => {
			if (toastMessage === msg) toastMessage = null;
		}, 3000);
	}

	$effect(() => {
		if (data.loadError) {
			showToast(data.loadError);
		}
	});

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

	function toggleSortDate() {
		if (sortDirection === "none") {
			sortDirection = "asc";
		} else if (sortDirection === "asc") {
			sortDirection = "desc";
		} else {
			sortDirection = "none";
		}
	}

	function resetFilters() {
		searchQuery = "";
		selectedWarehouse = "all";
		selectedStatus = "all";
		sortDirection = "none";
		showToast("Filters reset to default.");
	}

	// Filtered & Sorted Records
	const filteredTransfers = $derived.by(() => {
		const q = searchQuery.trim().toLowerCase();

		let result = transfers.filter((item) => {
			// Search by code transfer or warehouse manager
			const matchSearch =
				!q ||
				item.codeTransfer.toLowerCase().includes(q) ||
				(item.manager && item.manager.toLowerCase().includes(q)) ||
				item.origin.toLowerCase().includes(q) ||
				item.destination.toLowerCase().includes(q);

			// Filter by warehouse (origin or destination)
			const matchWarehouse =
				selectedWarehouse === "all" ||
				item.origin.includes(selectedWarehouse) ||
				item.destination.includes(selectedWarehouse);

			// Filter by status
			const matchStatus =
				selectedStatus === "all" ||
				item.status.toLowerCase() === selectedStatus.toLowerCase();

			return matchSearch && matchWarehouse && matchStatus;
		});

		if (sortDirection !== "none") {
			result = [...result].sort((a, b) => {
				const timeA = parseDate(a.date);
				const timeB = parseDate(b.date);
				return sortDirection === "asc" ? timeA - timeB : timeB - timeA;
			});
		}

		return result;
	});

	// Actions
	function openCreate() {
		formMode = "create";
		editingTransferId = null;
		editingTransferCode = "";
		createStatus = "REQUESTED";
		createFromWarehouseId = activeWarehouses[0]?.id ?? NO_ORIGIN_VALUE;
		createToWarehouseId =
			activeWarehouses[1]?.id ?? activeWarehouses[0]?.id ?? "";
		createNotes = "";
		createItems = [];
		variantSearchInput = "";
		hasSearchedProducts = false;
		isProductDropdownOpen = false;
		searchedProducts = [];
		selectedVariantByProduct = {};
		createTransferError = null;
		isCreateModalOpen = true;
	}

	function handleSearchTransferVariants() {
		if (!variantSearchInput.trim()) {
			hasSearchedProducts = false;
			isProductDropdownOpen = false;
			searchedProducts = [];
			return;
		}
		isProductDropdownOpen = true;
		const effectiveOriginId =
			createFromWarehouseId === NO_ORIGIN_VALUE || !createFromWarehouseId
				? undefined
				: createFromWarehouseId;
		void loadTransferVariants(effectiveOriginId, variantSearchInput);
	}

	function addProductVariantToTransfer(
		prod: SearchedProductOption,
		variant: TransferVariantOption,
	) {
		if (!createItems.some((it) => it.variantId === variant.id)) {
			createItems = [
				...createItems,
				{
					variantId: variant.id,
					sku: variant.sku,
					variantName: variant.name,
					productName: prod.name,
					thumb: variant.image ?? prod.thumb,
					stockOnHand: variant.stockOnHand,
					requestedQty: 1,
					shippedQty: null,
				},
			];
		}

		isProductDropdownOpen = false;
		variantSearchInput = "";
		hasSearchedProducts = false;
		searchedProducts = [];
		selectedVariantByProduct = {};

		requestAnimationFrame(() => {
			variantSearchInputRef?.focus();
		});
	}

	function handleCreateStatusChange(nextStatus: string) {
		if (
			nextStatus === "REQUESTED" ||
			nextStatus === "DRAFT" ||
			nextStatus === "IN_TRANSIT"
		) {
			createStatus = nextStatus;
			if (
				nextStatus !== "REQUESTED" &&
				createFromWarehouseId === NO_ORIGIN_VALUE
			) {
				createFromWarehouseId = activeWarehouses[0]?.id ?? "";
				if (hasSearchedProducts && variantSearchInput.trim()) {
					void loadTransferVariants(
						createFromWarehouseId || undefined,
						variantSearchInput,
					);
				}
			}
		}
	}

	function handleOriginWarehouseChange(nextWarehouseId: string) {
		createFromWarehouseId = nextWarehouseId;
		if (hasSearchedProducts && variantSearchInput.trim()) {
			const effectiveOriginId =
				nextWarehouseId === NO_ORIGIN_VALUE || !nextWarehouseId
					? undefined
					: nextWarehouseId;
			void loadTransferVariants(effectiveOriginId, variantSearchInput);
		}
	}

	function removeCreateItemRow(index: number) {
		createItems = createItems.filter((_, idx) => idx !== index);
	}

	type TransferActionName =
		| "create"
		| "update"
		| "approveAndShip"
		| "ship"
		| "receive"
		| "reject"
		| "delete"
		| "deleteMany";

	type TransferActionOutcome =
		| { ok: true; data: Record<string, unknown> | null }
		| {
				ok: false;
				status: number;
				data: Record<string, unknown> | null;
				message: string;
		  };

	function isRecord(value: unknown): value is Record<string, unknown> {
		return (
			typeof value === "object" && value !== null && !Array.isArray(value)
		);
	}

	async function submitTransferAction(
		actionName: TransferActionName,
		formData: FormData,
	): Promise<TransferActionOutcome> {
		const res = await fetch(`?/${actionName}`, {
			method: "POST",
			body: formData,
			headers: {
				accept: "application/json",
				"x-sveltekit-action": "true",
			},
		});
		const result = deserialize(await res.text());
		await applyAction(result);

		if (result.type === "success") {
			await refreshAll();
			return {
				ok: true,
				data: isRecord(result.data) ? result.data : null,
			};
		}

		if (result.type === "failure") {
			const errData = isRecord(result.data) ? result.data : null;
			if (actionName === "approveAndShip" && errData?.approved === true) {
				await refreshAll();
			}
			const message =
				typeof errData?.message === "string"
					? errData.message
					: typeof errData?.firstError === "string"
						? errData.firstError
						: "Action failed";
			return {
				ok: false,
				status: result.status,
				data: errData,
				message,
			};
		}

		return {
			ok: false,
			status: 500,
			data: null,
			message: "Unexpected server error",
		};
	}

	async function handleCreateSubmit() {
		createTransferError = null;
		const normalizedFromWarehouseId =
			createFromWarehouseId === NO_ORIGIN_VALUE || !createFromWarehouseId
				? null
				: createFromWarehouseId;

		if (!createToWarehouseId) {
			createTransferError = "Destination warehouse is required.";
			return;
		}
		if (createStatus !== "REQUESTED" && !normalizedFromWarehouseId) {
			createTransferError =
				"Source warehouse is required for Draft or In-Transit transfers.";
			return;
		}
		if (
			normalizedFromWarehouseId &&
			normalizedFromWarehouseId === createToWarehouseId
		) {
			createTransferError =
				"Origin and destination warehouses cannot be the same.";
			return;
		}

		const validItems = createItems.filter(
			(it) =>
				it.variantId &&
				Number.isInteger(Number(it.requestedQty)) &&
				Number(it.requestedQty) > 0,
		);
		if (
			validItems.length === 0 ||
			validItems.length !== createItems.length
		) {
			createTransferError =
				"Every item must have a selected variant and a positive quantity.";
			return;
		}

		const uniqueVariants = new Set(validItems.map((it) => it.variantId));
		if (uniqueVariants.size !== validItems.length) {
			createTransferError =
				"Duplicate variants are not allowed in the same transfer.";
			return;
		}

		const payload: TransferWritePayload = {
			fromWarehouseId: normalizedFromWarehouseId,
			toWarehouseId: createToWarehouseId,
			status: createStatus,
			notes: createNotes.trim() || null,
			items: validItems.map((it) =>
				createStatus === "REQUESTED"
					? {
							variantId: it.variantId,
							requestedQty: Number(it.requestedQty),
						}
					: {
							variantId: it.variantId,
							shippedQty: Number(it.requestedQty),
						},
			),
		};

		isCreatingTransfer = true;
		try {
			const isEdit = formMode === "edit" && editingTransferId !== null;
			const formData = new FormData();
			if (isEdit && editingTransferId) {
				formData.set("id", editingTransferId);
			}
			formData.set("payload", JSON.stringify(payload));

			const result = await submitTransferAction(
				isEdit ? "update" : "create",
				formData,
			);

			if (!result.ok) {
				createTransferError =
					result.message ||
					(formMode === "edit"
						? "Failed to update stock transfer."
						: "Failed to create stock transfer.");
				return;
			}

			const createdCode =
				typeof result.data?.code === "string" ? result.data.code : "";

			isCreateModalOpen = false;
			showToast(
				formMode === "edit"
					? `Transfer order ${editingTransferCode} updated successfully!`
					: `Transfer order ${createdCode} created successfully!`,
			);
		} catch (error: unknown) {
			console.error("Failed to save stock transfer:", error);
			createTransferError =
				error instanceof ApiClientError
					? error.message
					: formMode === "edit"
						? "Failed to update stock transfer."
						: "Failed to create stock transfer.";
		} finally {
			isCreatingTransfer = false;
		}
	}

	function handleDetail(item: StockTransferRecord) {
		selectedTransfer = item;
		isDetailModalOpen = true;
	}

	async function handleAccept(item: StockTransferRecord) {
		const raw = rawTransfersById[item.id];
		if (!raw) {
			showToast("Only live backend transfers can be processed.");
			return;
		}

		try {
			const formData = new FormData();
			formData.set("id", raw.id);

			if (raw.status === "REQUESTED") {
				if (!raw.fromWarehouseId) {
					showToast(
						"Assign an Origin Warehouse first (via Edit) before accepting.",
					);
					handleEdit(item);
					return;
				}
				formData.set("fromWarehouseId", raw.fromWarehouseId);
				const result = await submitTransferAction(
					"approveAndShip",
					formData,
				);
				if (!result.ok) {
					showToast(result.message || "Failed to approve transfer.");
					return;
				}
				showToast(
					`Transfer ${item.codeTransfer} approved & shipped (IN_TRANSIT)!`,
				);
			} else if (raw.status === "DRAFT" || raw.status === "APPROVED") {
				const result = await submitTransferAction("ship", formData);
				if (!result.ok) {
					showToast(result.message || "Failed to ship transfer.");
					return;
				}
				showToast(
					`Transfer ${item.codeTransfer} shipped (IN_TRANSIT)!`,
				);
			} else if (raw.status === "IN_TRANSIT") {
				const result = await submitTransferAction("receive", formData);
				if (!result.ok) {
					showToast(result.message || "Failed to receive transfer.");
					return;
				}
				showToast(
					`Transfer ${item.codeTransfer} received & completed!`,
				);
			} else {
				showToast(`Transfer is already ${raw.status}.`);
				return;
			}
		} catch (error: unknown) {
			console.error("Accept transfer failed:", error);
			showToast(
				error instanceof ApiClientError
					? error.message
					: "Failed to process transfer acceptance.",
			);
		}
	}

	async function handleReject(item: StockTransferRecord) {
		const raw = rawTransfersById[item.id];
		if (!raw) {
			showToast("Only live backend transfers can be rejected.");
			return;
		}

		try {
			const formData = new FormData();
			formData.set("id", raw.id);
			const result = await submitTransferAction("reject", formData);
			if (!result.ok) {
				showToast(result.message || "Failed to reject transfer.");
				return;
			}
			showToast(`Transfer ${item.codeTransfer} rejected.`);
		} catch (error: unknown) {
			console.error("Reject transfer failed:", error);
			showToast(
				error instanceof ApiClientError
					? error.message
					: "Failed to reject transfer.",
			);
		}
	}

	function handleEdit(item: StockTransferRecord) {
		const raw = rawTransfersById[item.id];
		if (!raw) {
			showToast("Only live backend transfers can be edited.");
			return;
		}
		if (raw.status !== "DRAFT" && raw.status !== "REQUESTED") {
			showToast("Only DRAFT or REQUESTED transfers can be edited.");
			return;
		}

		const fallbackImg =
			"https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?w=150&auto=format&fit=crop&q=80";

		formMode = "edit";
		editingTransferId = raw.id;
		editingTransferCode = raw.code;
		createStatus = raw.status === "DRAFT" ? "DRAFT" : "REQUESTED";
		createFromWarehouseId = raw.fromWarehouseId || NO_ORIGIN_VALUE;
		createToWarehouseId = raw.toWarehouseId;
		createNotes = raw.notes || "";
		createItems = (raw.items ?? []).map((it) => {
			const prodName = it.variant?.product?.name || "Product";
			const varName = it.variant?.name || "Variant";
			const varSku = it.variant?.sku || "-";
			const varImg =
				it.variant?.image || it.variant?.product?.thumb || fallbackImg;
			return {
				variantId: it.variantId,
				sku: varSku,
				variantName: varName,
				productName: prodName,
				thumb: varImg,
				stockOnHand: it.variant?.stockOnHand ?? 0,
				requestedQty: it.shippedQty || it.requestedQty || 1,
				shippedQty: it.shippedQty ?? null,
			};
		});
		variantSearchInput = "";
		hasSearchedProducts = false;
		isProductDropdownOpen = false;
		searchedProducts = [];
		selectedVariantByProduct = {};
		createTransferError = null;
		isCreateModalOpen = true;
	}

	function handleDelete(item: StockTransferRecord) {
		transferToDelete = item;
		isDeleteModalOpen = true;
	}

	function handleOpenBulkDelete(ids?: (string | number)[]) {
		if (ids && ids.length > 0) selectedIds = ids;
		if (selectedIds.length === 0) return;
		transferToDelete = null;
		isDeleteModalOpen = true;
	}

	async function handleConfirmDelete(): Promise<void> {
		if (transferToDelete) {
			const code = transferToDelete.codeTransfer;
			const id = transferToDelete.id;
			try {
				const formData = new FormData();
				formData.set("id", id);
				const result = await submitTransferAction("delete", formData);
				if (!result.ok) {
					showToast(
						result.message || `Failed to delete transfer ${code}.`,
					);
					return;
				}
				selectedIds = selectedIds.filter(
					(selectedId) => selectedId !== id,
				);
				showToast(`Transfer ${code} deleted.`);
			} catch (error: unknown) {
				console.error("Delete transfer failed:", error);
				showToast(
					error instanceof ApiClientError
						? error.message
						: `Failed to delete transfer ${code}.`,
				);
			} finally {
				transferToDelete = null;
			}
			return;
		}

		const idsToDelete = selectedIds.map((id) => String(id));
		if (idsToDelete.length === 0) {
			transferToDelete = null;
			return;
		}

		try {
			const formData = new FormData();
			formData.set("ids", JSON.stringify(idsToDelete));
			const result = await submitTransferAction("deleteMany", formData);
			if (!result.ok) {
				showToast(
					result.message || "Failed to delete selected transfers.",
				);
				return;
			}

			const deletedCount =
				typeof result.data?.deletedCount === "number"
					? result.data.deletedCount
					: 0;
			const firstError =
				typeof result.data?.firstError === "string"
					? result.data.firstError
					: null;

			selectedIds = [];
			if (deletedCount > 0) {
				showToast(
					firstError
						? `${deletedCount} transfer berhasil dihapus. ${firstError}`
						: `${deletedCount} transfer berhasil dihapus.`,
				);
			} else if (firstError) {
				showToast(firstError);
			}
		} catch (error: unknown) {
			console.error("Bulk delete transfers failed:", error);
			showToast(
				error instanceof ApiClientError
					? error.message
					: "Failed to delete selected transfers.",
			);
		} finally {
			transferToDelete = null;
		}
	}
</script>

<svelte:head>
	<title>{t("warehouse.transfer.title")} | Cronsyst</title>
</svelte:head>

<div class="space-y-6">
	<!-- Toast Notification -->
	{#if toastMessage}
		<div
			class="fixed bottom-6 right-6 z-50 flex items-center gap-2.5 rounded-lg border border-primary/20 bg-card px-4 py-3 text-sm text-foreground shadow-lg shadow-black/10 transition-all animate-in fade-in slide-in-from-bottom-2"
		>
			<CheckIcon class="size-4.5 text-emerald-500" />
			<span class="font-medium">{toastMessage}</span>
		</div>
	{/if}

	<!-- Module Header: Title, Subtitle, and Create Button (justify-between, items-center) -->
	<div
		class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-border/60 pb-5"
	>
		<div>
			<h1
				class="font-heading text-2xl font-bold tracking-tight text-foreground md:text-3xl"
			>
				{t("warehouse.transfer.title")}
			</h1>
			<p class="text-xs sm:text-sm text-muted-foreground mt-1.5">
				{t("warehouse.transfer.subtitle")}
			</p>
		</div>

		<div>
			<Button.Root
				onclick={openCreate}
				size="default"
				class="h-9.5 gap-2 rounded-lg bg-primary px-4 text-xs font-semibold text-white shadow-sm hover:bg-primary/90 transition-all cursor-pointer"
			>
				<PlusIcon class="size-4" />
				<span>{t("warehouse.transfer.createBtn")}</span>
			</Button.Root>
		</div>
	</div>

	<!-- Search & Filters Container (full size, search, filter warehouse, filter status, reset button) -->
	<div class="w-full space-y-3">
		<div class="flex flex-col gap-3 lg:flex-row lg:items-center">
			<!-- Search Column (based on code transfer or warehouse manager) - width full -->
			<div class="relative flex-1">
				<SearchIcon
					class="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground z-10"
				/>
				<Input
					type="text"
					role="searchbox"
					bind:value={searchQuery}
					placeholder={t("warehouse.transfer.searchPlaceholder")}
					class="h-10 w-full rounded-lg border border-border/80 bg-white dark:bg-card pl-10 pr-9 text-xs sm:text-sm text-foreground placeholder:text-muted-foreground/70 focus:border-primary focus:outline-hidden focus:ring-1 focus:ring-primary focus-visible:border-primary focus-visible:ring-1 focus-visible:ring-primary shadow-xs transition-all [&::-webkit-search-cancel-button]:hidden [&::-webkit-search-decoration]:hidden"
				/>
				{#if searchQuery}
					<button
						type="button"
						onclick={() => (searchQuery = "")}
						class="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
						aria-label="Clear search"
					>
						<XIcon class="size-4" />
					</button>
				{/if}
			</div>

			<!-- Filter by Warehouse -->
			<div class="w-full sm:w-56">
				<Select.Root
					type="single"
					bind:value={selectedWarehouse}
					items={warehouseFilterOptions}
				>
					<Select.Trigger
						class="h-10 w-full rounded-lg border border-border bg-white dark:bg-card px-3 text-xs font-medium text-foreground shadow-xs cursor-pointer hover:border-primary/50 hover:bg-slate-50 dark:hover:bg-muted/60 transition-colors"
					>
						<Select.Value
							placeholder={t(
								"warehouse.transfer.filterWarehouse",
							)}
						/>
					</Select.Trigger>
					<Select.Content>
						{#each warehouseFilterOptions as opt}
							<Select.Item value={opt.value} label={opt.label}>
								{opt.label}
							</Select.Item>
						{/each}
					</Select.Content>
				</Select.Root>
			</div>

			<!-- Filter by Status -->
			<div class="w-full sm:w-44">
				<Select.Root
					type="single"
					bind:value={selectedStatus}
					items={statusFilterOptions}
				>
					<Select.Trigger
						class="h-10 w-full rounded-lg border border-border bg-white dark:bg-card px-3 text-xs font-medium text-foreground shadow-xs cursor-pointer hover:border-primary/50 hover:bg-slate-50 dark:hover:bg-muted/60 transition-colors"
					>
						<Select.Value
							placeholder={t("warehouse.transfer.filterStatus")}
						/>
					</Select.Trigger>
					<Select.Content>
						{#each statusFilterOptions as opt}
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
				<span>{t("warehouse.transfer.reset")}</span>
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

	<!-- Stock Transfer Table Card (Reusable DataTable with Pagination & Selection) -->
	<DataTable
		data={filteredTransfers}
		{columns}
		bind:page={currentPage}
		bind:perPage={pageSize}
		perPageOptions={[5, 10, 20, 50]}
		sortKey="date"
		{sortDirection}
		onSort={() => toggleSortDate()}
		emptyMessage={t("warehouse.transfer.emptyState")}
		emptyIcon={ArrowRightLeftIcon}
		selectable={true}
		bind:selectedIds
		onBulkDelete={handleOpenBulkDelete}
	>
		{#snippet cell({
			item,
			column,
		}: {
			item: StockTransferRecord;
			column: DataTableColumn<StockTransferRecord>;
		})}
			{#if column.id === "code"}
				<span class="font-mono text-xs font-bold text-primary">
					{item.codeTransfer}
				</span>
			{:else if column.id === "date"}
				<span
					class="inline-flex items-center gap-1 font-mono text-xs text-muted-foreground"
				>
					<CalendarIcon class="size-3 text-muted-foreground/70" />
					{item.date}
				</span>
			{:else if column.id === "origin"}
				<div
					class="flex items-center gap-1.5 text-xs text-foreground font-medium"
				>
					<span>{item.origin}</span>
				</div>
			{:else if column.id === "destination"}
				<div
					class="flex items-center gap-1.5 text-xs text-foreground font-medium"
				>
					<span>{item.destination}</span>
				</div>
			{:else if column.id === "products"}
				<span
					class="inline-flex items-center gap-1.5 font-semibold text-xs text-foreground bg-muted/60 px-2.5 py-1 rounded-md"
				>
					<PackageIcon class="size-3 text-muted-foreground" />
					{item.products} units
				</span>
			{:else if column.id === "status"}
				{#if item.status === "COMPLETED"}
					<span
						class="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
					>
						<span class="size-1.5 rounded-full bg-emerald-500"
						></span>
						{item.status}
					</span>
				{:else if item.status === "IN_TRANSIT"}
					<span
						class="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold bg-blue-500/10 text-blue-600 dark:text-blue-400"
					>
						<span class="size-1.5 rounded-full bg-blue-500"></span>
						{item.status}
					</span>
				{:else if item.status === "APPROVED"}
					<span
						class="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold bg-indigo-500/10 text-indigo-600 dark:text-indigo-400"
					>
						<span class="size-1.5 rounded-full bg-indigo-500"
						></span>
						{item.status}
					</span>
				{:else if item.status === "REQUESTED" || item.status === "DRAFT"}
					<span
						class="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold bg-amber-500/10 text-amber-600 dark:text-amber-400"
					>
						<span class="size-1.5 rounded-full bg-amber-500"></span>
						{item.status}
					</span>
				{:else}
					<span
						class="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold bg-rose-500/10 text-rose-600 dark:text-rose-400"
					>
						<span class="size-1.5 rounded-full bg-rose-500"></span>
						{item.status}
					</span>
				{/if}
			{:else if column.id === "actions"}
				<DropdownMenu.Root>
					<DropdownMenu.Trigger
						class={buttonVariants({
							variant: "ghost",
							size: "icon-sm",
							class: "bg-white dark:bg-card hover:bg-slate-50 dark:hover:bg-muted text-muted-foreground hover:text-foreground cursor-pointer transition-colors",
						})}
						aria-label="More actions"
					>
						<EllipsisVerticalIcon class="size-4" />
					</DropdownMenu.Trigger>
					<DropdownMenu.Content
						align="end"
						class="w-40 rounded-lg shadow-md border border-border/80 bg-white dark:bg-card p-1"
					>
						<!-- Detail -->
						<DropdownMenu.Item
							onclick={() => handleDetail(item)}
							class="flex items-center gap-2 px-2.5 py-1.5 text-xs rounded-md cursor-pointer hover:bg-muted"
						>
							<EyeIcon class="size-3.5 text-muted-foreground" />
							<span>{t("warehouse.transfer.detail")}</span>
						</DropdownMenu.Item>

						{#if item.status === "DRAFT" || item.status === "REQUESTED" || item.status === "APPROVED" || item.status === "IN_TRANSIT"}
							<!-- Accept / Receive -->
							<DropdownMenu.Item
								onclick={() => handleAccept(item)}
								class="flex items-center gap-2 px-2.5 py-1.5 text-xs rounded-md cursor-pointer text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/10"
							>
								<CheckIcon class="size-3.5 text-emerald-500" />
								<span>
									{item.status === "IN_TRANSIT"
										? "Receive"
										: t("warehouse.transfer.accept")}
								</span>
							</DropdownMenu.Item>

							{#if item.status !== "IN_TRANSIT"}
								<!-- Reject -->
								<DropdownMenu.Item
									onclick={() => handleReject(item)}
									class="flex items-center gap-2 px-2.5 py-1.5 text-xs rounded-md cursor-pointer text-rose-600 dark:text-rose-400 hover:bg-rose-500/10"
								>
									<XIcon class="size-3.5 text-rose-500" />
									<span>
										{t("warehouse.transfer.reject")}
									</span>
								</DropdownMenu.Item>
							{/if}
						{/if}

						{#if item.status === "DRAFT" || item.status === "REQUESTED"}
							<!-- Edit -->
							<DropdownMenu.Item
								onclick={() => handleEdit(item)}
								class="flex items-center gap-2 px-2.5 py-1.5 text-xs rounded-md cursor-pointer hover:bg-muted"
							>
								<PencilIcon
									class="size-3.5 text-muted-foreground"
								/>
								<span>{t("warehouse.transfer.edit")}</span>
							</DropdownMenu.Item>
						{/if}

						<DropdownMenu.Separator
							class="my-1 border-t border-border/60"
						/>

						<!-- Delete -->
						<DropdownMenu.Item
							onclick={() => handleDelete(item)}
							class="flex items-center gap-2 px-2.5 py-1.5 text-xs rounded-md cursor-pointer text-destructive hover:bg-destructive/10"
						>
							<Trash2Icon class="size-3.5 text-destructive" />
							<span>{t("warehouse.transfer.delete")}</span>
						</DropdownMenu.Item>
					</DropdownMenu.Content>
				</DropdownMenu.Root>
			{/if}
		{/snippet}

		{#snippet emptySnippet()}
			<div class="flex flex-col items-center justify-center gap-2">
				<ArrowRightLeftIcon class="size-8 text-muted-foreground/40" />
				<p>{t("warehouse.transfer.emptyState")}</p>
				<Button.Root
					variant="ghost"
					size="sm"
					onclick={resetFilters}
					class="text-xs text-primary"
				>
					Clear filters
				</Button.Root>
			</div>
		{/snippet}
	</DataTable>
</div>

<!-- Modal: Create / Edit Stock Transfer (Reusable) -->
<Dialog.Root bind:open={isCreateModalOpen}>
	<Dialog.Content
		class="sm:max-w-2xl rounded-xl max-h-[90vh] overflow-y-auto"
	>
		<Dialog.Header>
			<Dialog.Title
				class="font-heading text-base font-bold text-foreground"
			>
				{formMode === "edit"
					? `Edit Stock Transfer · ${editingTransferCode}`
					: t("warehouse.transfer.createBtn")}
			</Dialog.Title>
			<Dialog.Description class="text-xs text-muted-foreground">
				{formMode === "edit"
					? "Update transfer mode, warehouses, product variants, or notes for this transfer."
					: "Create a pull request or push stock transfer between warehouses."}
			</Dialog.Description>
		</Dialog.Header>

		<form
			onsubmit={(e) => {
				e.preventDefault();
				void handleCreateSubmit();
			}}
			class="space-y-4 pt-2"
		>
			<div class="space-y-1.5">
				<Label
					for="create-transfer-status"
					class="text-xs font-semibold text-foreground"
				>
					Transfer Mode / Status
				</Label>
				<Select.Root
					type="single"
					value={createStatus}
					onValueChange={handleCreateStatusChange}
					items={createStatusItems}
				>
					<Select.Trigger
						id="create-transfer-status"
						class="h-9 w-full rounded-lg border border-border bg-card px-3 text-xs text-foreground shadow-xs"
					>
						<Select.Value placeholder="Select transfer mode" />
					</Select.Trigger>
					<Select.Content>
						{#each createStatusItems as item}
							<Select.Item value={item.value} label={item.label}>
								{item.label}
							</Select.Item>
						{/each}
					</Select.Content>
				</Select.Root>
			</div>

			<div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
				<div class="space-y-1.5">
					<Label
						for="create-origin-warehouse"
						class="text-xs font-semibold text-foreground"
					>
						{t("warehouse.transfer.colOrigin")}
						{#if createStatus === "REQUESTED"}
							<span class="text-muted-foreground font-normal">
								(Optional)
							</span>
						{/if}
					</Label>
					<Select.Root
						type="single"
						value={createFromWarehouseId}
						onValueChange={handleOriginWarehouseChange}
						items={originWarehouseItems}
					>
						<Select.Trigger
							id="create-origin-warehouse"
							class="h-9 w-full rounded-lg border border-border bg-card px-3 text-xs text-foreground shadow-xs"
						>
							<Select.Value
								placeholder="Select origin warehouse"
							/>
						</Select.Trigger>
						<Select.Content>
							{#each originWarehouseItems as item}
								<Select.Item
									value={item.value}
									label={item.label}
								>
									{item.label}
								</Select.Item>
							{/each}
						</Select.Content>
					</Select.Root>
				</div>

				<div class="space-y-1.5">
					<Label
						for="create-destination-warehouse"
						class="text-xs font-semibold text-foreground"
					>
						{t("warehouse.transfer.colDestination")}
					</Label>
					<Select.Root
						type="single"
						bind:value={createToWarehouseId}
						items={destinationWarehouseItems}
					>
						<Select.Trigger
							id="create-destination-warehouse"
							class="h-9 w-full rounded-lg border border-border bg-card px-3 text-xs text-foreground shadow-xs"
						>
							<Select.Value
								placeholder="Select destination warehouse"
							/>
						</Select.Trigger>
						<Select.Content>
							{#each destinationWarehouseItems as item}
								<Select.Item
									value={item.value}
									label={item.label}
								>
									{item.label}
								</Select.Item>
							{/each}
						</Select.Content>
					</Select.Root>
				</div>
			</div>

			<div class="space-y-3">
				<Label class="text-xs font-semibold text-foreground">
					Add Product Variants
				</Label>

				<!-- Search Product Dropdown Container -->
				<div class="relative">
					<div class="flex items-center gap-2">
						<div class="relative flex-1">
							<SearchIcon
								class="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
							/>
							<Input
								type="text"
								bind:ref={variantSearchInputRef}
								bind:value={variantSearchInput}
								placeholder="Search product name or SKU..."
								onkeydown={(e: KeyboardEvent) => {
									if (e.key === "Enter") {
										e.preventDefault();
										handleSearchTransferVariants();
									} else if (e.key === "Escape") {
										isProductDropdownOpen = false;
									}
								}}
								class="h-9 pl-9 text-xs"
							/>
						</div>
						<Button.Root
							type="button"
							variant="secondary"
							size="sm"
							onclick={handleSearchTransferVariants}
							disabled={isLoadingVariants}
							class="h-9 gap-1.5 px-3 text-xs font-medium cursor-pointer shrink-0"
						>
							<SearchIcon class="size-3.5" />
							<span>
								{isLoadingVariants ? "Searching..." : "Search"}
							</span>
						</Button.Root>
					</div>

					<!-- Search Dropdown Panel (opens when user presses Enter or clicks Search) -->
					{#if isProductDropdownOpen && (hasSearchedProducts || isLoadingVariants)}
						<div
							class="absolute left-0 right-0 top-full z-50 mt-1.5 rounded-xl border border-border bg-popover text-popover-foreground shadow-lg"
						>
							<div
								class="flex items-center justify-between border-b border-border/60 px-3 py-2"
							>
								<span
									class="text-[11px] font-semibold text-muted-foreground"
								>
									{isLoadingVariants
										? "Searching products..."
										: `Search Results (${searchedProducts.length})`}
								</span>
								<Button.Root
									type="button"
									variant="ghost"
									size="icon"
									onclick={() =>
										(isProductDropdownOpen = false)}
									class="size-6 text-muted-foreground hover:text-foreground cursor-pointer"
									aria-label="Close search results"
								>
									<XIcon class="size-3.5" />
								</Button.Root>
							</div>
							<div
								class="max-h-60 overflow-y-auto divide-y divide-border/50"
							>
								{#if isLoadingVariants}
									<p
										class="p-4 text-center text-xs text-muted-foreground"
									>
										Searching products...
									</p>
								{:else if searchedProducts.length === 0}
									<p
										class="p-4 text-center text-xs text-muted-foreground"
									>
										No products found matching "{variantSearchInput}".
									</p>
								{:else}
									{#each searchedProducts as prod}
										{const selectedVariantId =
											$derived(selectedVariantByProduct[prod.id] ||
											prod.variants[0]?.id)}
										{const selectedVariant =
											$derived(prod.variants.find(
												(v) =>
													v.id === selectedVariantId,
											) ?? prod.variants[0])}
										{const isAdded = $derived(selectedVariant
											? createItems.some(
													(it) =>
														it.variantId ===
														selectedVariant.id,
												)
											: false)}
										<div
											class="flex flex-col gap-2.5 p-3 text-xs hover:bg-muted/30 transition-colors"
										>
											<div
												class="flex items-center gap-3"
											>
												<img
													src={prod.thumb}
													alt={prod.name}
													class="size-11 shrink-0 rounded-md border border-border object-cover bg-background"
												/>
												<div class="min-w-0 flex-1">
													<p
														class="truncate font-semibold text-foreground"
													>
														{prod.name}
													</p>
													<p
														class="text-[11px] text-muted-foreground"
													>
														{prod.variants.length} variant(s)
													</p>
												</div>
											</div>

											{#if selectedVariant}
												<div
													class="flex items-center gap-2"
												>
													<div class="flex-1 min-w-0">
														<Select.Root
															type="single"
															bind:value={
																selectedVariantByProduct[
																	prod.id
																]
															}
															items={prod.variants.map(
																(v) => ({
																	value: v.id,
																	label: `${v.name} (${v.sku}) · Stock: ${v.stockOnHand}`,
																}),
															)}
														>
															<Select.Trigger
																class="h-9 w-full rounded-lg border border-border bg-card px-2.5 text-xs text-foreground shadow-xs"
															>
																<div
																	class="flex items-center gap-2 min-w-0 flex-1"
																>
																	<img
																		src={selectedVariant.image}
																		alt={selectedVariant.name}
																		class="size-5 shrink-0 rounded object-cover border border-border"
																	/>
																	<span
																		class="truncate"
																	>
																		{selectedVariant.name}
																		({selectedVariant.sku})
																		· Stock: {selectedVariant.stockOnHand}
																	</span>
																</div>
															</Select.Trigger>
															<Select.Content>
																{#each prod.variants as v}
																	<Select.Item
																		value={v.id}
																		label={`${v.name} (${v.sku}) · Stock: ${v.stockOnHand}`}
																	>
																		<div
																			class="flex items-center gap-2"
																		>
																			<img
																				src={v.image}
																				alt={v.name}
																				class="size-6 shrink-0 rounded object-cover border border-border"
																			/>
																			<div
																				class="min-w-0"
																			>
																				<p
																					class="truncate text-xs font-medium"
																				>
																					{v.name}
																				</p>
																				<p
																					class="text-[10px] text-muted-foreground font-mono"
																				>
																					{v.sku}
																					·
																					Stock:
																					{v.stockOnHand}
																				</p>
																			</div>
																		</div>
																	</Select.Item>
																{/each}
															</Select.Content>
														</Select.Root>
													</div>

													<Button.Root
														type="button"
														variant={isAdded
															? "secondary"
															: "outline"}
														size="sm"
														disabled={isAdded}
														onclick={() =>
															addProductVariantToTransfer(
																prod,
																selectedVariant,
															)}
														class="h-9 gap-1 px-3 text-xs shrink-0 cursor-pointer"
													>
														{#if isAdded}
															<CheckIcon
																class="size-3.5"
															/>
															<span>Added</span>
														{:else}
															<PlusIcon
																class="size-3.5"
															/>
															<span>Add</span>
														{/if}
													</Button.Root>
												</div>
											{/if}
										</div>
									{/each}
								{/if}
							</div>
						</div>
					{/if}
				</div>

				<!-- Selected Transfer Items -->
				<div class="space-y-2">
					<Label class="text-xs font-semibold text-foreground">
						Selected Items ({createItems.length})
					</Label>
					{#if createItems.length === 0}
						<p
							class="rounded-lg border border-dashed border-border/80 p-3 text-center text-[11px] text-muted-foreground"
						>
							Search and click "Add" above to include product
							variants.
						</p>
					{:else}
						<div class="space-y-2 max-h-44 overflow-y-auto pr-1">
							{#each createItems as itemRow, idx}
								<div
									class="flex items-center gap-2.5 rounded-lg border border-border/70 bg-card px-3 py-2"
								>
									<img
										src={itemRow.thumb}
										alt={`${itemRow.productName} — ${itemRow.variantName} (${itemRow.sku})`}
										class="size-9 shrink-0 rounded-md border border-border object-cover"
									/>
									<div class="min-w-0 flex-1">
										<p
											class="truncate text-xs font-medium text-foreground"
										>
											{itemRow.productName} — {itemRow.variantName} ({itemRow.sku})
										</p>
										<p
											class="text-[11px] text-muted-foreground"
										>
											Stock: <span class="font-mono">
												{itemRow.stockOnHand}
											</span>
										</p>
									</div>
									<Input
										type="number"
										min={1}
										step={1}
										bind:value={itemRow.requestedQty}
										placeholder="Qty"
										class="h-8 w-20 shrink-0 text-xs font-mono"
										required
									/>
									<Button.Root
										type="button"
										variant="ghost"
										size="icon"
										onclick={() => removeCreateItemRow(idx)}
										class="size-8 shrink-0 text-muted-foreground hover:bg-destructive/10 hover:text-destructive cursor-pointer"
										aria-label="Remove item"
									>
										<Trash2Icon class="size-3.5" />
									</Button.Root>
								</div>
							{/each}
						</div>
					{/if}
				</div>
			</div>

			<div class="space-y-1.5">
				<Label
					for="create-transfer-notes"
					class="text-xs font-semibold text-foreground"
				>
					Notes (Optional)
				</Label>
				<Textarea
					id="create-transfer-notes"
					rows={2}
					bind:value={createNotes}
					placeholder="e.g. Restock urgent menjelang promo akhir pekan"
					class="text-xs"
				/>
			</div>

			{#if createTransferError}
				<div
					class="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
				>
					{createTransferError}
				</div>
			{/if}

			<Dialog.Footer
				class="pt-4 border-t border-border/60 flex justify-end gap-2"
			>
				<Button.Root
					type="button"
					variant="outline"
					size="sm"
					onclick={() => (isCreateModalOpen = false)}
					class="text-xs cursor-pointer"
				>
					{t("common.cancel")}
				</Button.Root>
				<Button.Root
					type="submit"
					size="sm"
					disabled={isCreatingTransfer}
					class="text-xs font-semibold bg-primary text-white hover:bg-primary/90 cursor-pointer"
				>
					{isCreatingTransfer
						? formMode === "edit"
							? "Updating..."
							: "Creating..."
						: formMode === "edit"
							? "Update Transfer"
							: "Create Transfer"}
				</Button.Root>
			</Dialog.Footer>
		</form>
	</Dialog.Content>
</Dialog.Root>

<!-- Modal: Detail Stock Transfer -->
{#if isDetailModalOpen && selectedTransfer}
	<div
		class="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-150"
	>
		<div
			class="relative w-full max-w-md rounded-xl border border-border/80 bg-card p-6 shadow-xl transition-all"
		>
			<div
				class="flex items-center justify-between pb-4 border-b border-border/60"
			>
				<div class="flex items-center gap-2">
					<ArrowRightLeftIcon class="size-4.5 text-primary" />
					<h3 class="font-heading text-lg font-bold text-foreground">
						Transfer Order Detail
					</h3>
				</div>
				<button
					type="button"
					onclick={() => (isDetailModalOpen = false)}
					class="rounded-md text-muted-foreground hover:text-foreground cursor-pointer"
				>
					<XIcon class="size-4" />
				</button>
			</div>

			<div class="space-y-3.5 py-4 text-xs">
				<div
					class="flex justify-between items-center py-2 border-b border-border/40"
				>
					<span class="text-muted-foreground">Code Transfer:</span>
					<span class="font-mono font-bold text-primary">
						{selectedTransfer.codeTransfer}
					</span>
				</div>
				<div
					class="flex justify-between items-center py-2 border-b border-border/40"
				>
					<span class="text-muted-foreground">Date:</span>
					<span class="font-mono text-foreground">
						{selectedTransfer.date}
					</span>
				</div>
				<div
					class="flex justify-between items-center py-2 border-b border-border/40"
				>
					<span class="text-muted-foreground">Origin Hub:</span>
					<span class="font-semibold text-foreground text-right">
						{selectedTransfer.origin}
					</span>
				</div>
				<div
					class="flex justify-between items-center py-2 border-b border-border/40"
				>
					<span class="text-muted-foreground">Destination Hub:</span>
					<span class="font-semibold text-foreground text-right">
						{selectedTransfer.destination}
					</span>
				</div>
				<div
					class="flex justify-between items-center py-2 border-b border-border/40"
				>
					<span class="text-muted-foreground">
						Quantity Dispatched:
					</span>
					<span class="font-semibold text-foreground">
						{selectedTransfer.products} Items
					</span>
				</div>
				<div
					class="flex justify-between items-center py-2 border-b border-border/40"
				>
					<span class="text-muted-foreground">Status:</span>
					<span class="font-semibold text-foreground">
						{selectedTransfer.status}
					</span>
				</div>
			</div>

			<div class="flex items-center justify-end pt-2">
				<Button.Root
					type="button"
					variant="outline"
					size="sm"
					onclick={() => (isDetailModalOpen = false)}
					class="text-xs cursor-pointer bg-white dark:bg-card hover:bg-slate-50 border border-border shadow-xs"
				>
					Close
				</Button.Root>
			</div>
		</div>
	</div>
{/if}

<!-- Modal: Delete Confirmation (Single & Bulk) -->
<ConfirmDialog
	bind:open={isDeleteModalOpen}
	title={transferToDelete
		? t("warehouse.transfer.deleteTitle")
		: t("warehouse.transfer.deleteBulkTitle", {
				count: selectedIds.length,
			})}
	description={transferToDelete
		? t("warehouse.transfer.deleteDesc")
		: t("warehouse.transfer.deleteBulkDesc")}
	variant="danger"
	confirmLabel={t("common.deleteNow")}
	cancelLabel={t("common.cancel")}
	onConfirm={handleConfirmDelete}
>
	{#if transferToDelete}
		<p>
			{t("warehouse.transfer.deleteConfirmSingleQuestion")}
			<strong class="text-red-600 dark:text-red-400 font-bold">
				{transferToDelete.codeTransfer}
			</strong>?
		</p>
		<p class="text-xs text-muted-foreground">
			{t("warehouse.transfer.deleteConfirmSingleWarning")}
		</p>
	{:else}
		<p>
			{t("warehouse.transfer.deleteConfirmBulkQuestion", {
				count: selectedIds.length,
			})}
		</p>
		<p class="text-xs text-muted-foreground">
			{t("warehouse.transfer.deleteConfirmBulkWarn")}
		</p>
	{/if}
</ConfirmDialog>

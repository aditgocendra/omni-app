<script lang="ts">
	import * as DropdownMenu from "$lib/components/ui/dropdown-menu/index.js";
	import * as Button from "$lib/components/ui/button/index.js";
	import * as Select from "$lib/components/ui/select/index.js";
	import * as Dialog from "$lib/components/ui/dialog/index.js";
	import { Input } from "$lib/components/ui/input/index.js";
	import {
		DataTable,
		type DataTableColumn,
	} from "$lib/components/common/index.js";
	import { t } from "$lib/i18n/index.js";
	import { getMasterState } from "$lib/state/master.svelte";
	import {
		formatRupiah,
		toNumber,
		type PosTransactionDetail,
		type PosTransactionListItem,
		type PosTransactionsMeta,
	} from "#lib/contracts/pos.ts";
	import {
		fetchPosTransactionById,
		fetchPosTransactions,
	} from "#lib/api/pos.ts";
	import { ApiClientError } from "#lib/api/http.ts";

	import StoreIcon from "@lucide/svelte/icons/store";
	import SearchIcon from "@lucide/svelte/icons/search";
	import EllipsisVerticalIcon from "@lucide/svelte/icons/ellipsis-vertical";
	import EyeIcon from "@lucide/svelte/icons/eye";
	import PrinterIcon from "@lucide/svelte/icons/printer";
	import RotateCcwIcon from "@lucide/svelte/icons/rotate-ccw";
	import CalendarIcon from "@lucide/svelte/icons/calendar";
	import XIcon from "@lucide/svelte/icons/x";
	import CheckIcon from "@lucide/svelte/icons/check";

	type SortDirection = "asc" | "desc" | "none";
	type PosTransactionRow = PosTransactionListItem & { totalQty?: number };

	// Server-side table state
	let items = $state<PosTransactionListItem[]>([]);
	let meta = $state<PosTransactionsMeta>({
		page: 1,
		limit: 10,
		total: 0,
		totalPages: 0,
	});
	let isLoading = $state(true);
	let loadRequestId = 0;

	let page = $state(1);
	let limit = $state(10);
	let searchQuery = $state("");
	let debouncedSearch = $state("");
	let selectedWarehouseId = $state("all");
	let sortKey = $state<string | null>("date");
	let sortDirection = $state<SortDirection>("desc");
	let sortOrder = $state<"asc" | "desc">("desc");

	// Receipt detail modal state
	let isDetailOpen = $state(false);
	let isLoadingDetail = $state(false);
	let detailTransaction = $state<PosTransactionDetail | null>(null);
	let detailRequestId = 0;

	// Toast state
	let toastMessage = $state<string | null>(null);
	let toastVariant = $state<"success" | "error">("success");
	let toastTimer: ReturnType<typeof setTimeout> | null = null;

	// Debounce bookkeeping
	let searchDebounceTimer: ReturnType<typeof setTimeout> | null = null;
	let hasSearchEffectRun = false;
	let skipNextSearchDebounce = false;

	const warehouseOptions = $derived(
		getMasterState().activeWarehouses.map((warehouse) => ({
			value: warehouse.id,
			label: `${warehouse.code} - ${warehouse.name}`,
		})),
	);

	const warehouseFilterItems = $derived([
		{ value: "all", label: t("pos.transaction.filterWarehouse") },
		...warehouseOptions,
	]);

	const dateFormatter = new Intl.DateTimeFormat("id-ID", {
		day: "2-digit",
		month: "2-digit",
		year: "numeric",
	});

	function formatTransactionDate(value: string): string {
		if (!value) return "-";
		const date = new Date(value);
		if (Number.isNaN(date.getTime())) return "-";
		return dateFormatter.format(date);
	}

	const dateTimeFormatter = new Intl.DateTimeFormat("id-ID", {
		day: "2-digit",
		month: "2-digit",
		year: "numeric",
		hour: "2-digit",
		minute: "2-digit",
	});

	function formatReceiptDate(value: string): string {
		if (!value) return "-";
		const date = new Date(value);
		if (Number.isNaN(date.getTime())) return "-";
		return dateTimeFormatter.format(date);
	}

	function showToast(message: string, variant: "success" | "error" = "success") {
		toastMessage = message;
		toastVariant = variant;
		if (toastTimer) clearTimeout(toastTimer);
		toastTimer = setTimeout(() => {
			if (toastMessage === message) toastMessage = null;
		}, 3200);
	}

	// Debounce search 300ms; skip first run to avoid double fetch on mount
	$effect(() => {
		const query = searchQuery;
		if (!hasSearchEffectRun) {
			hasSearchEffectRun = true;
			return;
		}
		if (skipNextSearchDebounce) {
			skipNextSearchDebounce = false;
			return;
		}
		if (searchDebounceTimer) clearTimeout(searchDebounceTimer);
		searchDebounceTimer = setTimeout(() => {
			searchDebounceTimer = null;
			debouncedSearch = query.trim();
			page = 1;
		}, 300);
		return () => {
			if (searchDebounceTimer) {
				clearTimeout(searchDebounceTimer);
				searchDebounceTimer = null;
			}
		};
	});

	// Changing warehouse or page size resets to the first page
	$effect(() => {
		selectedWarehouseId;
		limit;
		page = 1;
	});

	// Single fetch per batch of dependency changes
	$effect(() => {
		const params = {
			page,
			limit,
			search: debouncedSearch.trim(),
			warehouseId:
				selectedWarehouseId === "all" ? undefined : selectedWarehouseId,
			sortOrder,
		};
		void loadTransactions(params);
	});

	async function loadTransactions(params: {
		page: number;
		limit: number;
		search: string;
		warehouseId?: string;
		sortOrder: string;
	}) {
		const requestId = ++loadRequestId;
		isLoading = true;
		try {
			const response = await fetchPosTransactions({
				page: params.page,
				limit: params.limit,
				search: params.search || undefined,
				warehouseId: params.warehouseId,
				sortOrder: params.sortOrder,
			});
			if (requestId !== loadRequestId) return;
			items = response.items;
			meta = response.meta;
		} catch (error) {
			if (requestId !== loadRequestId) return;
			const message =
				error instanceof ApiClientError
					? error.message
					: "Gagal memuat riwayat transaksi POS.";
			showToast(message, "error");
		} finally {
			if (requestId === loadRequestId) isLoading = false;
		}
	}

	// Table Columns configuration (server-side, only DATE is sortable)
	const columns = $derived<DataTableColumn<PosTransactionListItem>[]>([
		{
			id: "transactionId",
			header: t("pos.transaction.colTransactionId"),
		},
		{
			id: "date",
			header: t("pos.transaction.colDate"),
			sortable: true,
		},
		{
			id: "qty",
			header: t("pos.transaction.colQty"),
			align: "center",
		},
		{
			id: "totalPayment",
			header: t("pos.transaction.colTotalPayment"),
			align: "right",
		},
		{
			id: "actions",
			header: t("pos.transaction.colActions"),
			align: "right",
		},
	]);

	function handleSort(_key: string, direction: SortDirection) {
		const normalized = direction === "none" ? "asc" : direction;
		sortKey = "date";
		sortDirection = normalized;
		sortOrder = normalized;
		page = 1;
	}

	function handleResetFilters() {
		if (searchDebounceTimer) {
			clearTimeout(searchDebounceTimer);
			searchDebounceTimer = null;
		}
		if (searchQuery.trim().length > 0) skipNextSearchDebounce = true;
		searchQuery = "";
		debouncedSearch = "";
		selectedWarehouseId = "all";
		sortKey = "date";
		sortDirection = "desc";
		sortOrder = "desc";
		page = 1;
		showToast(t("pos.transaction.resetFiltersNotice"));
	}

	// Fetch the full transaction receipt and open the detail modal.
	async function handleViewDetail(row: PosTransactionListItem) {
		const requestId = ++detailRequestId;
		isLoadingDetail = true;
		try {
			const detail = await fetchPosTransactionById(row.id);
			if (requestId !== detailRequestId) return;
			detailTransaction = detail;
			isDetailOpen = true;
		} catch (error) {
			if (requestId !== detailRequestId) return;
			const message =
				error instanceof ApiClientError
					? error.message
					: "Gagal memuat detail transaksi POS.";
			showToast(message, "error");
		} finally {
			if (requestId === detailRequestId) isLoadingDetail = false;
		}
	}

	function handlePrintReceipt() {
		window.print();
	}

	function getTotalQty(row: PosTransactionListItem): number {
		return (row as PosTransactionRow).totalQty ?? 0;
	}
</script>

<svelte:head>
	<title>{t("pos.transaction.title")} | Cronsyst</title>
</svelte:head>

<div class="space-y-6">
	<!-- Toast Message -->
	{#if toastMessage}
		<div
			class="fixed bottom-6 right-6 z-50 flex items-center gap-2.5 rounded-xl border bg-background/95 px-4 py-3 text-xs font-medium shadow-lg backdrop-blur-md transition-all animate-in fade-in slide-in-from-bottom-3 {toastVariant === 'error'
				? 'border-red-500/30 text-red-600'
				: 'border-primary/20 text-foreground'}"
		>
			<div
				class="flex size-5 items-center justify-center rounded-full {toastVariant ===
				'error'
					? 'bg-red-500/10 text-red-600'
					: 'bg-primary/10 text-primary'}"
			>
				<CheckIcon class="size-3" />
			</div>
			<span>{toastMessage}</span>
		</div>
	{/if}

	<!-- Header & Action Bar [Title Modul judul dan sub judul (kegunaan) - tombol cashier (redirect kehalaman cashier)] (justify between - center) -->
	<!-- Catatan: tombol cashier mengarah ke page : /cashier sehingga bukan dialog dan diluar dashboard -->
	<div
		class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"
	>
		<div>
			<h1
				class="font-heading text-2xl font-bold tracking-tight text-foreground md:text-3xl"
			>
				{t("pos.transaction.title")}
			</h1>
			<p class="text-xs sm:text-sm text-muted-foreground mt-1.5">
				{t("pos.transaction.subtitle")}
			</p>
		</div>

		<div>
			<Button.Root
				variant="default"
				href="/cashier"
				class="h-10 gap-2 rounded-lg bg-primary px-4 text-xs font-semibold text-white shadow-sm hover:bg-primary/90 transition-all cursor-pointer"
			>
				<StoreIcon class="size-4" />
				<span>{t("pos.transaction.cashierBtn")}</span>
			</Button.Root>
		</div>
	</div>

	<!-- Search & Filters Container [search kolom (Transaction ID) - width full, filter berdasar gudang, tombol reset] (full size) -->
	<div class="w-full space-y-3">
		<div class="flex flex-col gap-3 sm:flex-row sm:items-center">
			<!-- Search Column (Transaction ID) - full width -->
			<div class="relative flex-1">
				<SearchIcon
					class="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground z-10"
				/>
				<Input
					type="text"
					role="searchbox"
					bind:value={searchQuery}
					placeholder={t("pos.transaction.searchPlaceholder")}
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
			<div class="w-full sm:w-64">
				<Select.Root
					type="single"
					bind:value={selectedWarehouseId}
					items={warehouseFilterItems}
				>
					<Select.Trigger
						class="h-10 w-full rounded-lg border border-border bg-white dark:bg-card px-3 text-xs font-medium text-foreground shadow-xs cursor-pointer hover:border-primary/50 hover:bg-slate-50 dark:hover:bg-muted/60 transition-colors"
					>
						<Select.Value
							placeholder={t("pos.transaction.filterWarehouse")}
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
				type="button"
				variant="outline"
				size="default"
				onclick={handleResetFilters}
				class="h-10 px-4 text-xs font-semibold gap-1.5 border-border bg-white text-foreground hover:bg-slate-50 dark:bg-card dark:border-border dark:hover:bg-muted cursor-pointer shrink-0"
			>
				<RotateCcwIcon class="size-3.5" />
				<span>{t("pos.transaction.reset")}</span>
			</Button.Root>
		</div>
	</div>

	<!-- Data Table Section -->
	<DataTable
		data={items}
		{columns}
		manualPagination={true}
		totalCount={meta.total}
		loading={isLoading}
		bind:page
		bind:perPage={limit}
		perPageOptions={[10, 20, 50, 100]}
		bind:sortKey
		bind:sortDirection
		onSort={handleSort}
		emptyMessage={t("pos.transaction.emptyState")}
		selectable={false}
	>
		{#snippet cell({ item, column })}
			{#if column.id === "transactionId"}
				<div class="flex items-center gap-2.5 py-1">
					<div class="min-w-0">
						<span
							class="font-mono text-xs font-semibold text-foreground tracking-tight block truncate"
						>
							{item.code}
						</span>
						<span
							class="text-[11px] text-muted-foreground block truncate"
						>
							{item.warehouse.name}
						</span>
					</div>
				</div>
			{:else if column.id === "date"}
				<div
					class="flex items-center gap-1.5 text-xs text-muted-foreground"
				>
					<CalendarIcon class="size-3.5 shrink-0 opacity-70" />
					<span class="font-mono text-foreground font-medium">
						{formatTransactionDate(item.createdAt)}
					</span>
				</div>
			{:else if column.id === "qty"}
				<div
					class="inline-flex items-center gap-1.5 font-semibold text-xs text-foreground bg-muted/60 px-2.5 py-1 rounded-md"
				>
					<span>{getTotalQty(item)}</span>
					<span
						>{getTotalQty(item) === 1 ? "item" : "items"}</span
					>
				</div>
			{:else if column.id === "totalPayment"}
				<div class="text-right">
					<span class="font-mono text-xs font-bold text-foreground">
						{formatRupiah(item.totalAmount)}
					</span>
					<span
						class="flex items-center justify-end gap-1 text-[10px] text-muted-foreground"
					>
						<span
							>{item.paymentMethod === "QRIS"
								? "QRIS"
								: "Cash"}</span
						>
						{#if item.status === "VOIDED"}
							<span
								class="inline-flex items-center rounded-full bg-red-500/10 px-1.5 py-0.5 text-[9px] font-bold tracking-wide text-red-600"
							>
								VOIDED
							</span>
						{/if}
					</span>
				</div>
			{:else if column.id === "actions"}
				<div class="flex items-center justify-end">
					<DropdownMenu.Root>
						<DropdownMenu.Trigger
							class="size-8 rounded-md flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
							title={t("pos.transaction.colActions")}
						>
							<EllipsisVerticalIcon class="size-4" />
						</DropdownMenu.Trigger>
						<DropdownMenu.Content align="end" class="w-40 p-1 text-xs">
							<DropdownMenu.Item
								onclick={() => handleViewDetail(item)}
								disabled={isLoadingDetail}
								class="flex items-center gap-2 px-2.5 py-1.5 rounded-md hover:bg-muted cursor-pointer text-xs"
							>
								{#if isLoadingDetail}
									<span
										class="size-3.5 animate-spin rounded-full border-2 border-muted-foreground/30 border-t-muted-foreground"
									></span>
									<span>Memuat...</span>
								{:else}
									<EyeIcon
										class="size-3.5 text-muted-foreground"
									/>
									<span>{t("pos.transaction.actionDetail")}</span>
								{/if}
							</DropdownMenu.Item>
						</DropdownMenu.Content>
					</DropdownMenu.Root>
				</div>
			{/if}
		{/snippet}
	</DataTable>

	<!-- Receipt Detail Modal -->
	<Dialog.Root bind:open={isDetailOpen}>
		<Dialog.Content class="sm:max-w-md p-0 gap-0 overflow-hidden">
			{#if detailTransaction}
				<div class="receipt-print-area max-h-[75vh] overflow-y-auto">
					<Dialog.Header class="border-b px-5 py-4">
						<div class="flex items-start justify-between gap-3">
							<div class="min-w-0">
								<Dialog.Title class="text-sm font-bold text-foreground">
									Struk Transaksi
								</Dialog.Title>
								<Dialog.Description
									class="mt-1 font-mono text-xs text-muted-foreground"
								>
									{detailTransaction.code}
								</Dialog.Description>
							</div>
							<span
								class="inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[10px] font-bold tracking-wide {detailTransaction.status ===
								'VOIDED'
									? 'bg-red-500/10 text-red-600'
									: 'bg-emerald-500/10 text-emerald-600'}"
							>
								{detailTransaction.status}
							</span>
						</div>

						<div class="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 text-[11px]">
							<div>
								<span class="block text-muted-foreground">Tanggal</span>
								<span class="font-mono font-medium text-foreground">
									{formatReceiptDate(detailTransaction.createdAt)}
								</span>
							</div>
							<div>
								<span class="block text-muted-foreground">Gudang</span>
								<span class="block truncate font-medium text-foreground">
									{detailTransaction.warehouse.name}
								</span>
							</div>
							<div class="col-span-2">
								<span class="block text-muted-foreground">Kasir</span>
								<span class="block truncate font-medium text-foreground">
									{detailTransaction.cashier.fullName ??
										detailTransaction.cashier.username}
								</span>
							</div>
						</div>
					</Dialog.Header>

					<!-- Items -->
					<div class="divide-y px-5">
						{#each detailTransaction.items as item (item.id)}
							<div class="flex items-start justify-between gap-3 py-2.5 text-xs">
								<div class="min-w-0">
									<p class="truncate font-medium text-foreground">
										{item.productName}
									</p>
									{#if item.variantName && item.variantName !== "Default"}
										<p class="truncate text-[11px] text-muted-foreground">
											{item.variantName}
										</p>
									{/if}
									<p class="mt-0.5 font-mono text-[11px] text-muted-foreground">
										{item.qty} × {formatRupiah(item.unitPrice)}
									</p>
								</div>
								<span class="shrink-0 font-mono font-semibold text-foreground">
									{formatRupiah(item.lineTotal)}
								</span>
							</div>
						{/each}
					</div>

					<!-- Totals -->
					<div class="space-y-1.5 border-t px-5 py-3 text-xs">
						<div class="flex items-center justify-between">
							<span class="text-muted-foreground">Subtotal</span>
							<span class="font-mono text-foreground">
								{formatRupiah(detailTransaction.subtotal)}
							</span>
						</div>
						{#if toNumber(detailTransaction.discountTotal) !== 0}
							<div class="flex items-center justify-between">
								<span class="text-muted-foreground">Diskon</span>
								<span class="font-mono text-red-600">
									-{formatRupiah(detailTransaction.discountTotal)}
								</span>
							</div>
						{/if}
						<div class="flex items-center justify-between">
							<span class="text-muted-foreground">
								Pajak ({toNumber(detailTransaction.taxPercentage)}%)
							</span>
							<span class="font-mono text-foreground">
								{formatRupiah(detailTransaction.taxAmount)}
							</span>
						</div>
						<div class="flex items-center justify-between border-t pt-2">
							<span class="font-semibold text-foreground">Total</span>
							<span class="font-mono text-sm font-bold text-foreground">
								{formatRupiah(detailTransaction.totalAmount)}
							</span>
						</div>
					</div>

					<!-- Payment -->
					<div class="space-y-1.5 border-t px-5 py-3 text-xs">
						<div class="flex items-center justify-between">
							<span class="text-muted-foreground">Metode Pembayaran</span>
							<span class="font-medium text-foreground">
								{detailTransaction.paymentMethod === "CASH"
									? "Cash"
									: detailTransaction.paymentMethod}
							</span>
						</div>
						{#if detailTransaction.paymentMethod === "CASH"}
							<div class="flex items-center justify-between">
								<span class="text-muted-foreground">Uang Diterima</span>
								<span class="font-mono text-foreground">
									{formatRupiah(detailTransaction.cashReceived)}
								</span>
							</div>
							<div class="flex items-center justify-between">
								<span class="text-muted-foreground">Kembalian</span>
								<span class="font-mono text-foreground">
									{formatRupiah(detailTransaction.changeDue)}
								</span>
							</div>
						{/if}
					</div>

					{#if detailTransaction.notes && detailTransaction.notes.trim().length > 0}
						<div class="border-t px-5 py-3 text-xs">
							<span class="block text-muted-foreground">Catatan</span>
							<p class="mt-1 whitespace-pre-wrap text-foreground">
								{detailTransaction.notes}
							</p>
						</div>
					{/if}
				</div>
			{/if}

			<Dialog.Footer
				class="flex-row items-center justify-end gap-2 border-t px-5 py-3"
			>
				<Button.Root
					type="button"
					variant="outline"
					onclick={() => (isDetailOpen = false)}
					class="h-9 px-4 text-xs font-semibold cursor-pointer"
				>
					Tutup
				</Button.Root>
				<Button.Root
					type="button"
					variant="default"
					onclick={handlePrintReceipt}
					disabled={!detailTransaction}
					class="h-9 gap-1.5 px-4 text-xs font-semibold cursor-pointer"
				>
					<PrinterIcon class="size-3.5" />
					<span>Print Receipt</span>
				</Button.Root>
			</Dialog.Footer>
		</Dialog.Content>
	</Dialog.Root>
</div>

<style>
	@media print {
		:global(body *) {
			visibility: hidden !important;
		}

		.receipt-print-area,
		.receipt-print-area * {
			visibility: visible !important;
		}

		.receipt-print-area {
			position: fixed;
			inset: 0;
			margin: 0 auto;
			width: 100%;
			max-width: 80mm;
			max-height: none;
			overflow: visible;
		}
	}
</style>






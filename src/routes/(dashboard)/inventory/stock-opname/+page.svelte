<script lang="ts">
	import { untrack } from "svelte";
	import { goto, refreshAll } from "$app/navigation";
	import { deserialize } from "$app/forms";
	import type { PageProps } from "./$types";

	import * as DropdownMenu from "$lib/components/ui/dropdown-menu/index.js";
	import * as Button from "$lib/components/ui/button/index.js";
	import { buttonVariants } from "$lib/components/ui/button/index.js";
	import * as Select from "$lib/components/ui/select/index.js";
	import { Input } from "$lib/components/ui/input/index.js";
	import { Badge } from "$lib/components/ui/badge/index.js";
	import {
		DataTable,
		ConfirmDialog,
		type DataTableColumn,
	} from "$lib/components/common/index.js";

	import { t } from "$lib/i18n/index.js";
	import { cn } from "$lib/utils.js";
	import { formatDateDisplay } from "$lib/utils/format.js";
	import { getMasterState } from "$lib/state/master.svelte.js";
	import type {
		StockOpnameStatus,
		StockOpnameSummary,
	} from "#lib/contracts/inventory.ts";

	import PlusIcon from "@lucide/svelte/icons/plus";
	import SearchIcon from "@lucide/svelte/icons/search";
	import EllipsisVerticalIcon from "@lucide/svelte/icons/ellipsis-vertical";
	import EyeIcon from "@lucide/svelte/icons/eye";
	import PencilIcon from "@lucide/svelte/icons/pencil";
	import Trash2Icon from "@lucide/svelte/icons/trash-2";
	import RotateCcwIcon from "@lucide/svelte/icons/rotate-ccw";
	import CalendarIcon from "@lucide/svelte/icons/calendar";
	import LayersIcon from "@lucide/svelte/icons/layers";
	import XIcon from "@lucide/svelte/icons/x";
	import CheckIcon from "@lucide/svelte/icons/check";
	import ClipboardCheckIcon from "@lucide/svelte/icons/clipboard-check";

	let { data }: PageProps = $props();

	const master = getMasterState();

	const opnames = $derived(data.items);
	let isLoading = $state(false);

	let searchQuery = $derived(data.search);
	let selectedWarehouse = $derived(data.warehouseId);
	let selectedStatus = $derived<string>(data.status);
	let sortKey = $state<string | null>(null);
	let sortDirection = $state<"asc" | "desc" | "none">("none");
	let currentPage = $derived(data.page);
	let pageSize = $derived(data.limit);

	let selectedIds = $state<(string | number)[]>([]);
	let opnameToDelete = $state<StockOpnameSummary | null>(null);
	let isDeleteOpen = $state(false);
	let isBulkDeleteOpen = $state(false);
	let isDeleting = $state(false);
	let toastMessage = $derived<string | null>(data.loadError ?? null);

	const warehouseFilterOptions = $derived.by(() => {
		const map = new Map<string, string>();
		for (const warehouse of master.activeWarehouses) {
			map.set(warehouse.id, warehouse.name);
		}
		for (const opname of opnames) {
			if (!map.has(opname.warehouseId)) {
				map.set(opname.warehouseId, opname.warehouseName);
			}
		}
		return [
			{ value: "all", label: t("warehouse.opname.filterWarehouse") },
			...Array.from(map.entries()).map(([value, label]) => ({ value, label })),
		];
	});

	const statusFilterOptions = $derived([
		{ value: "all", label: t("warehouse.opname.filterStatus") },
		{ value: "DRAFT", label: t("warehouse.opname.statusDraft") },
		{ value: "COMPLETED", label: t("warehouse.opname.statusCompleted") },
		{ value: "CANCELLED", label: t("warehouse.opname.statusCancelled") },
	]);

	const columns = $derived<DataTableColumn<StockOpnameSummary>[]>([
		{ id: "code", header: t("warehouse.opname.colCode") },
		{
			id: "date",
			header: t("warehouse.opname.colDate"),
			sortable: true,
			accessorFn: (item) => new Date(item.auditDate).getTime(),
		},
		{ id: "warehouse", header: t("warehouse.opname.colWarehouse") },
		{ id: "products", header: t("warehouse.opname.colProducts") },
		{ id: "recorder", header: t("warehouse.opname.colRecorder") },
		{ id: "status", header: t("warehouse.opname.colStatus") },
		{
			id: "actions",
			header: t("warehouse.opname.colActions"),
			align: "right",
		},
	]);

	function buildOpnameUrl(options: {
		search: string;
		warehouseId: string;
		status: string;
		page: number;
		limit: number;
	}): string {
		const params = new URLSearchParams();
		const search = options.search.trim();
		if (search) params.set("search", search);
		if (options.warehouseId && options.warehouseId !== "all") {
			params.set("warehouseId", options.warehouseId);
		}
		if (options.status && options.status !== "all") {
			params.set("status", options.status);
		}
		if (options.page > 1) params.set("page", String(options.page));
		if (options.limit !== 10) params.set("limit", String(options.limit));

		const queryString = params.toString();
		return queryString
			? `/inventory/stock-opname?${queryString}`
			: "/inventory/stock-opname";
	}

	async function navigateTo(targetUrl: string): Promise<void> {
		isLoading = true;
		try {
			await goto(targetUrl, { replace: true, reset: false });
		} catch (error: unknown) {
			showToast(
				error instanceof Error
					? error.message
					: t("warehouse.opname.loadError"),
			);
		} finally {
			isLoading = false;
		}
	}

	$effect(() => {
		const nextSearch = data.search;
		const nextWarehouseId = data.warehouseId;
		const nextStatus = data.status;
		const nextPage = data.page;
		const nextLimit = data.limit;

		untrack(() => {
			searchQuery = nextSearch;
			selectedWarehouse = nextWarehouseId;
			selectedStatus = nextStatus;
			currentPage = nextPage;
			pageSize = nextLimit;
		});
	});

	$effect(() => {
		const search = searchQuery.trim();
		const warehouseId = selectedWarehouse;
		const status = selectedStatus;
		const page = currentPage;
		const limit = pageSize;

		const filtersChanged =
			search !== data.search ||
			warehouseId !== data.warehouseId ||
			status !== data.status;
		const paginationChanged = page !== data.page || limit !== data.limit;

		if (!filtersChanged && !paginationChanged) return;

		const targetPage = filtersChanged ? 1 : page;
		const timeout = setTimeout(
			() => {
				selectedIds = [];
				void navigateTo(
					buildOpnameUrl({
						search,
						warehouseId,
						status,
						page: targetPage,
						limit,
					}),
				);
			},
			filtersChanged ? 250 : 0,
		);

		return () => clearTimeout(timeout);
	});

	$effect(() => {
		if (data.loadError) {
			showToast(data.loadError);
		}
	});

	function showToast(message: string): void {
		toastMessage = message;
		setTimeout(() => {
			if (toastMessage === message) toastMessage = null;
		}, 3000);
	}

	function statusLabel(status: StockOpnameStatus): string {
		if (status === "DRAFT") return t("warehouse.opname.statusDraft");
		if (status === "COMPLETED") return t("warehouse.opname.statusCompleted");
		return t("warehouse.opname.statusCancelled");
	}

	function statusClass(status: StockOpnameStatus): string {
		if (status === "COMPLETED")
			return "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400";
		if (status === "CANCELLED")
			return "bg-rose-500/10 text-rose-600 dark:text-rose-400";
		return "bg-slate-500/10 text-slate-600 dark:text-slate-400";
	}

	function methodLabel(opname: StockOpnameSummary): string {
		if (opname.method === "FULL_COUNT")
			return t("warehouse.opname.form.methodFullCount");
		if (opname.method === "CYCLE_COUNT")
			return t("warehouse.opname.form.methodCycleCount");
		return t("warehouse.opname.form.methodSpotCheck");
	}

	function isRecord(value: unknown): value is Record<string, unknown> {
		return typeof value === "object" && value !== null && !Array.isArray(value);
	}

	type ActionOutcome =
		| { ok: true; data: Record<string, unknown> }
		| { ok: false; message: string | null };

	async function submitAction(
		action: "delete" | "deleteMany",
		formData: FormData,
	): Promise<ActionOutcome> {
		const response = await fetch(`?/${action}`, {
			method: "POST",
			body: formData,
			headers: { "x-sveltekit-action": "true" },
		});
		const payload: unknown = deserialize(await response.text());

		if (isRecord(payload) && payload.type === "success") {
			return {
				ok: true,
				data: isRecord(payload.data) ? payload.data : {},
			};
		}

		if (
			isRecord(payload) &&
			payload.type === "failure" &&
			isRecord(payload.data)
		) {
			const message = payload.data.message;
			return {
				ok: false,
				message: typeof message === "string" ? message : null,
			};
		}

		return { ok: false, message: null };
	}

	function resetFilters(): void {
		searchQuery = "";
		selectedWarehouse = "all";
		selectedStatus = "all";
		currentPage = 1;
		sortKey = null;
		sortDirection = "none";
		selectedIds = [];
		showToast(t("warehouse.opname.filtersReset"));
	}

	function openDelete(opname: StockOpnameSummary): void {
		opnameToDelete = opname;
		isDeleteOpen = true;
	}

	function openBulkDelete(): void {
		if (selectedIds.length === 0) return;
		const draftIds = selectedIds.filter(
			(id) => opnames.find((opname) => opname.id === id)?.status === "DRAFT",
		);
		if (draftIds.length === 0) {
			showToast(t("warehouse.opname.bulkDeleteNoDraft"));
			return;
		}
		selectedIds = draftIds;
		opnameToDelete = null;
		isBulkDeleteOpen = true;
	}

	async function confirmDelete(): Promise<void> {
		if (!opnameToDelete || isDeleting) return;
		const deletedId = opnameToDelete.id;
		isDeleting = true;
		try {
			const formData = new FormData();
			formData.set("id", String(deletedId));
			const result = await submitAction("delete", formData);
			if (!result.ok) {
				showToast(result.message ?? t("warehouse.opname.deleteError"));
				return;
			}
			selectedIds = selectedIds.filter((id) => id !== deletedId);
			isDeleteOpen = false;
			opnameToDelete = null;
			showToast(t("warehouse.opname.deleteSuccess"));
			await refreshAll();
		} catch (error: unknown) {
			showToast(
				error instanceof Error
					? error.message
					: t("warehouse.opname.deleteError"),
			);
		} finally {
			isDeleting = false;
		}
	}

	async function confirmBulkDelete(): Promise<void> {
		if (selectedIds.length === 0 || isDeleting) return;
		const ids = selectedIds.map(String);
		isDeleting = true;
		try {
			const formData = new FormData();
			for (const id of ids) {
				formData.append("ids", id);
			}
			const result = await submitAction("deleteMany", formData);
			if (!result.ok) {
				showToast(result.message ?? t("warehouse.opname.deleteError"));
				return;
			}
			const rawCount = result.data.count;
			const count = typeof rawCount === "number" ? rawCount : ids.length;
			selectedIds = [];
			isBulkDeleteOpen = false;
			showToast(t("warehouse.opname.bulkDeleteSuccess", { count }));
			await refreshAll();
		} catch (error: unknown) {
			showToast(
				error instanceof Error
					? error.message
					: t("warehouse.opname.deleteError"),
			);
		} finally {
			isDeleting = false;
		}
	}
</script>

<div class="space-y-6">
	{#if toastMessage}
		<div
			class="fixed bottom-6 right-6 z-50 flex items-center gap-2.5 rounded-lg border border-primary/20 bg-card px-4 py-3 text-sm text-foreground shadow-lg shadow-black/10 transition-all animate-in fade-in slide-in-from-bottom-2"
		>
			<CheckIcon class="size-4.5 text-emerald-500" />
			<span class="font-medium">{toastMessage}</span>
		</div>
	{/if}

	<div class="flex flex-col gap-4 border-b border-border/60 pb-5 sm:flex-row sm:items-center sm:justify-between">
		<div>
			<h1 class="font-heading text-2xl font-bold tracking-tight text-foreground md:text-3xl">
				{t("warehouse.opname.title")}
			</h1>
			<p class="mt-1.5 text-xs text-muted-foreground sm:text-sm">
				{t("warehouse.opname.subtitle")}
			</p>
		</div>

		<Button.Root
			onclick={() => goto("/inventory/stock-opname/create")}
			size="default"
			class="h-9.5 gap-2 rounded-lg bg-primary px-4 text-xs font-semibold text-white shadow-sm hover:bg-primary/90"
		>
			<PlusIcon class="size-4" />
			<span>{t("warehouse.opname.createBtn")}</span>
		</Button.Root>
	</div>

	<div class="w-full space-y-3">
		<div class="flex flex-col gap-3 lg:flex-row lg:items-center">
			<div class="relative flex-1">
				<SearchIcon
					class="pointer-events-none absolute left-3.5 top-1/2 z-10 size-4 -translate-y-1/2 text-muted-foreground"
				/>
				<Input
					type="text"
					role="searchbox"
					bind:value={searchQuery}
					placeholder={t("warehouse.opname.searchPlaceholder")}
					class="h-10 w-full rounded-lg border border-border/80 bg-white pl-10 pr-9 text-xs text-foreground shadow-xs placeholder:text-muted-foreground/70 focus:border-primary focus:outline-hidden focus:ring-1 focus:ring-primary dark:bg-card sm:text-sm"
				/>
				{#if searchQuery}
					<button
						type="button"
						onclick={() => (searchQuery = "")}
						class="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
						aria-label="Clear search"
					>
						<XIcon class="size-4" />
					</button>
				{/if}
			</div>

			<div class="w-full sm:w-56">
				<Select.Root
					type="single"
					bind:value={selectedWarehouse}
					items={warehouseFilterOptions}
				>
					<Select.Trigger
						class="h-10 w-full rounded-lg border border-border bg-white px-3 text-xs font-medium text-foreground shadow-xs hover:border-primary/50 hover:bg-slate-50 dark:bg-card dark:hover:bg-muted/60"
					>
						<Select.Value placeholder={t("warehouse.opname.filterWarehouse")} />
					</Select.Trigger>
					<Select.Content>
						{#each warehouseFilterOptions as option (option.value)}
							<Select.Item value={option.value} label={option.label}>{option.label}</Select.Item>
						{/each}
					</Select.Content>
				</Select.Root>
			</div>

			<div class="w-full sm:w-44">
				<Select.Root
					type="single"
					bind:value={selectedStatus}
					items={statusFilterOptions}
				>
					<Select.Trigger
						class="h-10 w-full rounded-lg border border-border bg-white px-3 text-xs font-medium text-foreground shadow-xs hover:border-primary/50 hover:bg-slate-50 dark:bg-card dark:hover:bg-muted/60"
					>
						<Select.Value placeholder={t("warehouse.opname.filterStatus")} />
					</Select.Trigger>
					<Select.Content>
						{#each statusFilterOptions as option (option.value)}
							<Select.Item value={option.value} label={option.label}>{option.label}</Select.Item>
						{/each}
					</Select.Content>
				</Select.Root>
			</div>

			<Button.Root
				variant="outline"
				onclick={resetFilters}
				class="h-10 shrink-0 gap-1.5 rounded-lg border border-border bg-white px-3.5 text-xs font-semibold text-foreground shadow-xs hover:bg-slate-50 dark:bg-card dark:hover:bg-muted"
				title="Reset all filters"
			>
				<RotateCcwIcon class="size-3.5 text-muted-foreground" />
				<span>{t("warehouse.opname.reset")}</span>
			</Button.Root>
		</div>
	</div>

	<DataTable
		data={opnames}
		{columns}
		loading={isLoading}
		bind:page={currentPage}
		bind:perPage={pageSize}
		bind:sortKey
		bind:sortDirection
		perPageOptions={[10, 20, 50, 100]}
		emptyMessage={t("warehouse.opname.emptyState")}
		emptyIcon={ClipboardCheckIcon}
		selectable={true}
		bind:selectedIds
		onBulkDelete={openBulkDelete}
	>
		{#snippet cell({ item, column }: { item: StockOpnameSummary; column: DataTableColumn<StockOpnameSummary> })}
			{#if column.id === "code"}
				<div class="flex flex-col">
					<span class="font-mono text-xs font-bold text-primary">{item.code}</span>
					<span class="text-[10px] text-muted-foreground">{methodLabel(item)}</span>
				</div>
			{:else if column.id === "date"}
				<span class="inline-flex items-center gap-1 font-mono text-xs text-muted-foreground">
					<CalendarIcon class="size-3 text-muted-foreground/70" />
					{formatDateDisplay(item.auditDate)}
				</span>
			{:else if column.id === "warehouse"}
				<div class="flex flex-col">
					<span class="text-xs font-medium text-foreground">{item.warehouseName}</span>
					<span class="font-mono text-[10px] text-muted-foreground">{item.warehouseCode}</span>
				</div>
			{:else if column.id === "products"}
				<Badge
					variant="secondary"
					class="gap-1 border-transparent bg-primary/10 px-2.5 py-0.5 text-xs font-medium tracking-tight text-primary hover:bg-primary/15"
				>
					<LayersIcon class="size-3" />
					{t("warehouse.opname.variantBadge", { count: item.totalVariants })}
				</Badge>
			{:else if column.id === "recorder"}
				<span class="text-xs font-medium text-foreground">{item.recorderName}</span>
			{:else if column.id === "status"}
				<span class={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold", statusClass(item.status))}>
					<span class="size-1.5 rounded-full bg-current opacity-70"></span>
					{statusLabel(item.status)}
				</span>
			{:else if column.id === "actions"}
				<DropdownMenu.Root>
					<DropdownMenu.Trigger
						class={buttonVariants({
							variant: "ghost",
							size: "icon-sm",
							class: "bg-white text-muted-foreground hover:bg-slate-50 hover:text-foreground dark:bg-card dark:hover:bg-muted",
						})}
						aria-label="More actions"
					>
						<EllipsisVerticalIcon class="size-4" />
					</DropdownMenu.Trigger>
					<DropdownMenu.Content
						align="end"
						class="w-40 rounded-lg border border-border/80 bg-white p-1 shadow-md dark:bg-card"
					>
						<DropdownMenu.Item
							onclick={() => goto(`/inventory/stock-opname/${item.id}`)}
							class="flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-1.5 text-xs hover:bg-muted"
						>
							<EyeIcon class="size-3.5 text-muted-foreground" />
							<span>{t("warehouse.opname.detail")}</span>
						</DropdownMenu.Item>
						{#if item.status === "DRAFT"}
							<DropdownMenu.Item
								onclick={() => goto(`/inventory/stock-opname/${item.id}/edit`)}
								class="flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-1.5 text-xs hover:bg-muted"
							>
								<PencilIcon class="size-3.5 text-muted-foreground" />
								<span>{t("warehouse.opname.edit")}</span>
							</DropdownMenu.Item>
							<DropdownMenu.Separator class="my-1 border-t border-border/60" />
							<DropdownMenu.Item
								onclick={() => openDelete(item)}
								class="flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-1.5 text-xs text-destructive hover:bg-destructive/10"
							>
								<Trash2Icon class="size-3.5 text-destructive" />
								<span>{t("warehouse.opname.delete")}</span>
							</DropdownMenu.Item>
						{/if}
					</DropdownMenu.Content>
				</DropdownMenu.Root>
			{/if}
		{/snippet}

		{#snippet emptySnippet()}
			<div class="flex flex-col items-center justify-center gap-2">
				<ClipboardCheckIcon class="size-8 text-muted-foreground/40" />
				<p>{t("warehouse.opname.emptyState")}</p>
				<Button.Root variant="ghost" size="sm" onclick={resetFilters} class="text-xs text-primary">
					{t("warehouse.opname.reset")}
				</Button.Root>
			</div>
		{/snippet}
	</DataTable>
</div>

<ConfirmDialog
	bind:open={isDeleteOpen}
	variant="danger"
	title={t("warehouse.opname.deleteTitle")}
	description={t("warehouse.opname.deleteDesc")}
	message={opnameToDelete
		? `${t("warehouse.opname.deleteConfirmSingleQuestion")} ${opnameToDelete.code}?`
		: ""}
	submessage={t("warehouse.opname.deleteConfirmSingleWarning")}
	loading={isDeleting}
	onConfirm={confirmDelete}
/>

<ConfirmDialog
	bind:open={isBulkDeleteOpen}
	variant="danger"
	title={t("warehouse.opname.deleteBulkTitle", { count: selectedIds.length })}
	description={t("warehouse.opname.deleteBulkDesc")}
	message={t("warehouse.opname.deleteConfirmBulkQuestion", { count: selectedIds.length })}
	submessage={t("warehouse.opname.deleteConfirmBulkWarn")}
	loading={isDeleting}
	onConfirm={confirmBulkDelete}
/>



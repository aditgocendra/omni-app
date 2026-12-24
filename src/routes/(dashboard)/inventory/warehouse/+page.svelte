<script lang="ts">
	import * as DropdownMenu from "$lib/components/ui/dropdown-menu/index.js";
	import * as Button from "$lib/components/ui/button/index.js";
	import { buttonVariants } from "$lib/components/ui/button/index.js";
	import * as Dialog from "$lib/components/ui/dialog/index.js";
	import * as Select from "$lib/components/ui/select/index.js";
	import { Input } from "$lib/components/ui/input/index.js";
	import { Label } from "$lib/components/ui/label/index.js";
	import { Textarea } from "$lib/components/ui/textarea/index.js";
	import { Switch } from "$lib/components/ui/switch/index.js";
	import { Badge } from "$lib/components/ui/badge/index.js";
	import {
		DataTable,
		ConfirmDialog,
		type DataTableColumn,
	} from "$lib/components/common/index.js";
	import { t } from "$lib/i18n/index.js";
	import { invalidate } from "$app/navigation";
	import { applyAction, deserialize } from "$app/forms";
	import type { PageProps } from "./$types";
	import { getMasterState } from "$lib/state/master.svelte.js";
	import type { WarehouseRecord, WarehouseWritePayload } from "#lib/contracts/inventory.ts";

	import PlusIcon from "@lucide/svelte/icons/plus";
	import SearchIcon from "@lucide/svelte/icons/search";
	import EllipsisVerticalIcon from "@lucide/svelte/icons/ellipsis-vertical";
	import EyeIcon from "@lucide/svelte/icons/eye";
	import CopyIcon from "@lucide/svelte/icons/copy";
	import PencilIcon from "@lucide/svelte/icons/pencil";
	import Trash2Icon from "@lucide/svelte/icons/trash-2";
	import WarehouseIcon from "@lucide/svelte/icons/warehouse";
	import PackageIcon from "@lucide/svelte/icons/package";
	import CalendarIcon from "@lucide/svelte/icons/calendar";
	import XIcon from "@lucide/svelte/icons/x";
	import CheckIcon from "@lucide/svelte/icons/check";
	import Loader2Icon from "@lucide/svelte/icons/loader-2";
	import UserCheckIcon from "@lucide/svelte/icons/user-check";

	let { data }: PageProps = $props();
	const warehouseAdmins = $derived(data.admins);

	const master = getMasterState();
	const isLoadingWarehouses = false;
	let isSubmitting = $state(false);

	// Derived from global MasterState (no redundant per-page fetch)
	const warehouses = $derived.by<WarehouseRecord[]>(() =>
		master.warehouses.map((w) => ({
			id: w.id,
			code: w.code,
			name: w.name,
			warehouse: `${w.name} (${w.code})`,
			products: w._count?.inventories ?? 0,
			manager: w.user
				? w.user.fullName || w.user.username
				: t("warehouse.manage.managerUnassigned"),
			userId: w.userId ?? null,
			user: w.user ?? null,
			createdAt: w.createdAt
				? new Date(w.createdAt).toLocaleDateString("en-US")
				: "-",
			location: w.address || "National Logistics Hub",
			address: w.address || "",
			isActive: w.isActive ?? true,
		})),
	);

	interface WarehouseActionSuccess {
		ok: true;
		deletedCount: number | null;
		firstError: string | null;
	}

	interface WarehouseActionFailure {
		ok: false;
		message: string | null;
	}

	type WarehouseActionOutcome = WarehouseActionSuccess | WarehouseActionFailure;

	function isRecord(value: unknown): value is Record<string, unknown> {
		return typeof value === "object" && value !== null && !Array.isArray(value);
	}

	function extractActionFailureMessage(payload: unknown): string | null {
		const record = isRecord(payload) ? payload : null;
		const messageValue = record?.message;
		if (typeof messageValue === "string" && messageValue.trim().length > 0) {
			return messageValue;
		}
		const firstErrorValue = record?.firstError;
		if (typeof firstErrorValue === "string" && firstErrorValue.trim().length > 0) {
			return firstErrorValue;
		}
		return null;
	}

	async function submitWarehouseAction(
		actionName: string,
		formData: FormData,
	): Promise<WarehouseActionOutcome> {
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
				await invalidate("app:master-data");
				const dataValue: unknown = result.data;
				const record = isRecord(dataValue) ? dataValue : null;
				const deletedCountValue = record?.deletedCount;
				const firstErrorValue = record?.firstError;
				return {
					ok: true,
					deletedCount: typeof deletedCountValue === "number" ? deletedCountValue : null,
					firstError:
						typeof firstErrorValue === "string" && firstErrorValue.trim().length > 0
							? firstErrorValue
							: null,
				};
			}

			if (result.type === "failure") {
				const dataValue: unknown = result.data;
				return { ok: false, message: extractActionFailureMessage(dataValue) };
			}

			if (result.type === "error") {
				const errorValue: unknown = result.error;
				if (errorValue instanceof Error && errorValue.message.trim().length > 0) {
					return { ok: false, message: errorValue.message };
				}
				if (typeof errorValue === "string" && errorValue.trim().length > 0) {
					return { ok: false, message: errorValue };
				}
				return { ok: false, message: null };
			}

			return { ok: true, deletedCount: null, firstError: null };
		} catch (cause: unknown) {
			if (cause instanceof Error && cause.message.trim().length > 0) {
				return { ok: false, message: cause.message };
			}
			if (typeof cause === "string" && cause.trim().length > 0) {
				return { ok: false, message: cause };
			}
			return { ok: false, message: null };
		}
	}

	// Search, Sort & Pagination state
	let searchQuery = $state("");
	let sortDirection = $state<"asc" | "desc" | "none">("none");
	let currentPage = $state(1);
	let pageSize = $state(5);

	$effect(() => {
		searchQuery;
		currentPage = 1;
		selectedIds = [];
	});

	const columns = $derived<DataTableColumn<WarehouseRecord>[]>([
		{
			id: "warehouse",
			header: t("warehouse.manage.colWarehouse"),
		},
		{
			id: "products",
			header: t("warehouse.manage.colProducts"),
		},
		{
			id: "manager",
			header: t("warehouse.manage.colManager"),
		},
		{
			id: "createdAt",
			header: t("warehouse.manage.colCreatedAt"),
			sortable: true,
		},
		{
			id: "actions",
			header: t("warehouse.manage.colActions"),
			align: "right",
		},
	]);

	// Reusable Modal States (Single dialog for both Create & Edit)
	let isFormModalOpen = $state(false);
	let modalMode = $state<"create" | "edit">("create");

	let isDetailModalOpen = $state(false);
	let isDeleteModalOpen = $state(false);
	let warehouseToDelete = $state<WarehouseRecord | null>(null);
	let selectedIds = $state<(string | number)[]>([]);
	let selectedWarehouse = $state<WarehouseRecord | null>(null);
	let toastMessage = $state<string | null>(null);

	// Schema-matching input states:
	// code: CHAR(5) - disabled on edit
	// name: VarChar(255)
	// userId: UUID? (warehouse_admin)
	// address: Text?
	// isActive: Boolean (default true)
	let formCode = $state("");
	let formName = $state("");
	let formUserId = $state<string>("unassigned");
	let formAddress = $state("");
	let formIsActive = $state(true);

	function showToast(msg: string) {
		toastMessage = msg;
		setTimeout(() => {
			if (toastMessage === msg) toastMessage = null;
		}, 3500);
	}

	function parseDate(dateStr: string): number {
		const parts = dateStr.split("/");
		if (parts.length === 3) {
			const month = parseInt(parts[0], 10) - 1;
			const day = parseInt(parts[1], 10);
			const year = parseInt(parts[2], 10);
			return new Date(year, month, day).getTime();
		}
		return 0;
	}

	function toggleSortCreatedAt() {
		if (sortDirection === "none") {
			sortDirection = "asc";
		} else if (sortDirection === "asc") {
			sortDirection = "desc";
		} else {
			sortDirection = "none";
		}
	}

	// Filter and Sort derived data
	const filteredWarehouses = $derived.by(() => {
		const q = searchQuery.trim().toLowerCase();
		let result = warehouses.filter((item) => {
			if (!q) return true;
			const matchWarehouse = item.warehouse.toLowerCase().includes(q);
			const matchManager = item.manager.toLowerCase().includes(q);
			const matchCode = (item.code || "").toLowerCase().includes(q);
			return matchWarehouse || matchManager || matchCode;
		});

		if (sortDirection !== "none") {
			result = [...result].sort((a, b) => {
				const timeA = parseDate(a.createdAt);
				const timeB = parseDate(b.createdAt);
				return sortDirection === "asc" ? timeA - timeB : timeB - timeA;
			});
		}

		return result;
	});

	// Reusable Modal Actions (English First)
	function openCreate() {
		modalMode = "create";
		selectedWarehouse = null;
		formCode = "";
		formName = "";
		formUserId = "unassigned";
		formAddress = "";
		formIsActive = true;
		isFormModalOpen = true;
	}

	function handleEdit(item: WarehouseRecord) {
		modalMode = "edit";
		selectedWarehouse = item;
		// Code is disabled on edit
		formCode = item.code || (item.warehouse.match(/\(([A-Z0-9]{5})\)/)?.[1] ?? item.warehouse.slice(0, 5).toUpperCase());
		formName = item.name || item.warehouse.replace(/\s*\([A-Z0-9]{5}\)\s*/, "");
		formUserId = item.userId || "unassigned";
		formAddress = item.address || item.location || "";
		formIsActive = item.isActive !== undefined ? item.isActive : true;
		isFormModalOpen = true;
	}

	async function handleFormSubmit() {
		if (!formName.trim()) {
			showToast(t("warehouse.manage.toastNameRequired"));
			return;
		}

		const assignedUserId = formUserId && formUserId !== "unassigned" ? formUserId : null;

		if (modalMode === "create") {
			const cleanedCode = formCode.trim().toUpperCase();
			if (cleanedCode.length !== 5) {
				showToast(t("warehouse.manage.toastCodeLength"));
				return;
			}

			isSubmitting = true;
			try {
				const payload: WarehouseWritePayload = {
					code: cleanedCode,
					name: formName.trim(),
					userId: assignedUserId,
					address: formAddress.trim() || null,
					isActive: formIsActive,
				};
				const formData = new FormData();
				formData.set("payload", JSON.stringify(payload));

				const outcome = await submitWarehouseAction("create", formData);
				if (!outcome.ok) {
					showToast(outcome.message ?? t("warehouse.manage.toastCreateError"));
					return;
				}

				showToast(t("warehouse.manage.toastCreated", { name: formName.trim(), code: cleanedCode }));
				isFormModalOpen = false;
			} finally {
				isSubmitting = false;
			}
		} else {
			// Edit Mode: Code is disabled and preserved
			if (!selectedWarehouse?.id) return;

			isSubmitting = true;
			try {
				const payload: WarehouseWritePayload = {
					name: formName.trim(),
					userId: assignedUserId,
					address: formAddress.trim() || null,
					isActive: formIsActive,
				};
				const formData = new FormData();
				formData.set("id", selectedWarehouse.id);
				formData.set("payload", JSON.stringify(payload));

				const outcome = await submitWarehouseAction("update", formData);
				if (!outcome.ok) {
					showToast(outcome.message ?? t("warehouse.manage.toastUpdateError"));
					return;
				}

				showToast(t("warehouse.manage.toastUpdated", { name: formName.trim() }));
				isFormModalOpen = false;
			} finally {
				isSubmitting = false;
			}
		}
	}

	function handleDetail(item: WarehouseRecord) {
		selectedWarehouse = item;
		isDetailModalOpen = true;
	}

	function handleCopy(item: WarehouseRecord) {
		const copyText = `Warehouse: ${item.warehouse} | Code: ${item.code || "-"} | Manager: ${item.manager} | Products: ${item.products} | CreatedAt: ${item.createdAt}`;
		if (navigator?.clipboard) {
			navigator.clipboard.writeText(copyText);
		}
		showToast(`Copied data for ${item.warehouse} to clipboard!`);
	}

	function handleDelete(item: WarehouseRecord) {
		warehouseToDelete = item;
		isDeleteModalOpen = true;
	}

	function handleOpenBulkDelete(ids?: (string | number)[]) {
		if (ids && ids.length > 0) selectedIds = ids;
		if (selectedIds.length === 0) return;
		warehouseToDelete = null;
		isDeleteModalOpen = true;
	}

	async function handleConfirmDelete() {
		if (warehouseToDelete) {
			const targetId = warehouseToDelete.id;
			const targetName = warehouseToDelete.name || warehouseToDelete.warehouse;
			const formData = new FormData();
			formData.set("id", targetId);

			const outcome = await submitWarehouseAction("delete", formData);
			if (outcome.ok) {
				showToast(t("warehouse.manage.toastDeleted", { name: targetName }));
				selectedIds = selectedIds.filter((id) => String(id) !== targetId);
			} else {
				showToast(outcome.message ?? t("warehouse.manage.toastDeleteError"));
			}
		} else {
			const count = selectedIds.length;
			const ids = selectedIds.map((id) => String(id));
			const formData = new FormData();
			formData.set("ids", JSON.stringify(ids));

			const outcome = await submitWarehouseAction("deleteMany", formData);
			if (outcome.ok) {
				const deletedCount = outcome.deletedCount ?? count;
				const successMessage = t("warehouse.manage.toastBulkDeleted", { count: deletedCount });
				showToast(
					outcome.firstError
						? `${successMessage}: ${outcome.firstError}`
						: successMessage,
				);
				selectedIds = [];
			} else {
				showToast(outcome.message ?? t("warehouse.manage.toastDeleteError"));
			}
		}
		warehouseToDelete = null;
		isDeleteModalOpen = false;
	}
</script>

<svelte:head>
	<title>{t("warehouse.manage.title")} | Cronsyst</title>
</svelte:head>

<div class="space-y-6">
	{#if data.adminsLoadError}
		<div
			role="alert"
			class="flex items-center gap-2.5 rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-xs text-destructive"
		>
			<span class="font-medium">{data.adminsLoadError}</span>
		</div>
	{/if}

	<!-- Toast Feedback Notification -->
	{#if toastMessage}
		<div
			class="fixed bottom-6 right-6 z-50 flex items-center gap-2.5 rounded-lg border border-primary/20 bg-card px-4 py-3 text-sm text-foreground shadow-lg shadow-black/10 transition-all animate-in fade-in slide-in-from-bottom-2"
		>
			<CheckIcon class="size-4.5 text-emerald-500" />
			<span class="font-medium">{toastMessage}</span>
		</div>
	{/if}

	<!-- Module Header: Title, Subtitle, and Create Button -->
	<div
		class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-border/60 pb-5"
	>
		<div>
			<h1
				class="font-heading text-2xl font-bold tracking-tight text-foreground md:text-3xl"
			>
				{t("warehouse.manage.title")}
			</h1>
			<p class="text-xs sm:text-sm text-muted-foreground mt-1.5">
				{t("warehouse.manage.subtitle")}
			</p>
		</div>

		<div>
			<Button.Root
				onclick={openCreate}
				size="default"
				class="h-10 gap-2 rounded-lg bg-primary px-4 text-xs font-semibold text-white shadow-sm hover:bg-primary/90 transition-all cursor-pointer"
			>
				<PlusIcon class="size-4" />
				<span>{t("warehouse.manage.createBtn")}</span>
			</Button.Root>
		</div>
	</div>

	<!-- Search Column (based on Warehouse, Manager, Code) - Full Size -->
	<div class="w-full">
		<div class="relative w-full">
			<SearchIcon
				class="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground z-10"
			/>
			<Input
				type="text"
				role="searchbox"
				bind:value={searchQuery}
				placeholder={t("warehouse.manage.searchPlaceholder")}
				class="h-10 w-full rounded-lg border border-border/80 bg-white dark:bg-card pl-10 pr-9 text-xs sm:text-sm text-foreground placeholder:text-muted-foreground/70 focus:border-primary focus:outline-hidden focus:ring-1 focus:ring-primary focus-visible:border-primary focus-visible:ring-1 focus-visible:ring-primary shadow-xs transition-all [&::-webkit-search-cancel-button]:hidden [&::-webkit-search-decoration]:hidden"
			/>
			{#if searchQuery}
				<button
					type="button"
					onclick={() => (searchQuery = "")}
					class="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer transition-colors"
					aria-label="Clear search"
				>
					<XIcon class="size-4" />
				</button>
			{/if}
		</div>
	</div>

	<!-- Warehouse Table Card (Reusable DataTable with Pagination & Selection) -->
	<DataTable
		data={filteredWarehouses}
		{columns}
		bind:page={currentPage}
		bind:perPage={pageSize}
		perPageOptions={[5, 10, 20, 50]}
		sortKey="createdAt"
		{sortDirection}
		onSort={() => toggleSortCreatedAt()}
		emptyMessage={t("warehouse.manage.emptyState")}
		emptyIcon={WarehouseIcon}
		selectable={true}
		bind:selectedIds
		onBulkDelete={handleOpenBulkDelete}
	>
		{#snippet cell({
			item,
			column,
		}: {
			item: WarehouseRecord;
			column: DataTableColumn<WarehouseRecord>;
		})}
			{#if column.id === "warehouse"}
				<div class="space-y-1">
					<div class="flex items-center gap-2">
						<span class="font-medium text-xs sm:text-sm text-foreground">
							{item.name || item.warehouse}
						</span>
						{#if item.code}
							<Badge variant="outline" class="font-mono text-[10px] px-1.5 py-0 border-border bg-muted/40">
								{item.code}
							</Badge>
						{/if}
						<Badge
							variant={item.isActive !== false ? "default" : "secondary"}
							class="text-[10px] px-1.5 py-0 {item.isActive !== false ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20' : 'bg-muted text-muted-foreground'}"
						>
							{item.isActive !== false ? t("warehouse.manage.statusActive") : t("warehouse.manage.statusInactive")}
						</Badge>
					</div>
					{#if item.address || item.location}
						<span
							class="text-[11px] text-muted-foreground block truncate max-w-xs"
						>
							{item.address || item.location}
						</span>
					{/if}
				</div>
			{:else if column.id === "products"}
				<span
					class="inline-flex items-center gap-1.5 font-semibold text-xs text-foreground bg-muted/60 px-2.5 py-1 rounded-md"
				>
					<PackageIcon class="size-3 text-muted-foreground" />
					{item.products}
				</span>
			{:else if column.id === "manager"}
				<div class="flex flex-col">
					<span class="font-medium text-xs text-foreground">{item.manager}</span>
					{#if item.user?.email}
						<span class="text-[10px] text-muted-foreground">{item.user.email}</span>
					{/if}
				</div>
			{:else if column.id === "createdAt"}
				<span
					class="inline-flex items-center gap-1 font-mono text-xs text-muted-foreground"
				>
					<CalendarIcon class="size-3 text-muted-foreground/70" />
					{item.createdAt}
				</span>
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
							<span>{t("warehouse.manage.detail")}</span>
						</DropdownMenu.Item>

						<!-- Copy -->
						<DropdownMenu.Item
							onclick={() => handleCopy(item)}
							class="flex items-center gap-2 px-2.5 py-1.5 text-xs rounded-md cursor-pointer hover:bg-muted"
						>
							<CopyIcon class="size-3.5 text-muted-foreground" />
							<span>{t("warehouse.manage.copy")}</span>
						</DropdownMenu.Item>

						<!-- Edit -->
						<DropdownMenu.Item
							onclick={() => handleEdit(item)}
							class="flex items-center gap-2 px-2.5 py-1.5 text-xs rounded-md cursor-pointer hover:bg-muted"
						>
							<PencilIcon
								class="size-3.5 text-muted-foreground"
							/>
							<span>{t("warehouse.manage.edit")}</span>
						</DropdownMenu.Item>

						<DropdownMenu.Separator
							class="my-1 border-t border-border/60"
						/>

						<!-- Delete -->
						<DropdownMenu.Item
							onclick={() => handleDelete(item)}
							class="flex items-center gap-2 px-2.5 py-1.5 text-xs rounded-md cursor-pointer text-destructive hover:bg-destructive/10"
						>
							<Trash2Icon class="size-3.5 text-destructive" />
							<span>{t("warehouse.manage.delete")}</span>
						</DropdownMenu.Item>
					</DropdownMenu.Content>
				</DropdownMenu.Root>
			{/if}
		{/snippet}

		{#snippet emptySnippet()}
			<div class="flex flex-col items-center justify-center gap-2 py-8">
				{#if isLoadingWarehouses}
					<Loader2Icon class="size-8 animate-spin text-primary" />
					<p class="text-sm text-muted-foreground">{t("warehouse.manage.loadingUsers") || "Loading warehouses..."}</p>
				{:else}
					<WarehouseIcon class="size-8 text-muted-foreground/40" />
					<p class="text-sm text-muted-foreground">{t("warehouse.manage.emptyState")}</p>
					{#if searchQuery}
						<Button.Root
							variant="ghost"
							size="sm"
							onclick={() => (searchQuery = "")}
							class="text-xs text-primary"
						>
							Clear search query
						</Button.Root>
					{/if}
				{/if}
			</div>
		{/snippet}
	</DataTable>
</div>

<!-- ========================================================================= -->
<!-- Unified Reusable Dialog: Create & Edit Warehouse Facility (English First) -->
<!-- ========================================================================= -->
<Dialog.Root bind:open={isFormModalOpen}>
	<Dialog.Content
		class="w-full max-w-lg rounded-xl border border-border/80 bg-card p-6 shadow-xl"
	>
		<Dialog.Header class="pb-4 border-b border-border/60 text-left">
			<div class="flex items-center gap-2">
				<WarehouseIcon class="size-5 text-primary" />
				<Dialog.Title
					class="font-heading text-lg font-bold text-foreground"
				>
					{modalMode === "create"
						? t("warehouse.manage.createBtn")
						: t("warehouse.manage.editTitle")}
				</Dialog.Title>
			</div>
			<Dialog.Description class="text-xs text-muted-foreground mt-1">
				{modalMode === "create"
					? t("warehouse.manage.createDesc")
					: t("warehouse.manage.editDesc")}
			</Dialog.Description>
		</Dialog.Header>

		<form
			onsubmit={(e) => {
				e.preventDefault();
				handleFormSubmit();
			}}
			class="space-y-4 pt-4"
		>
			<!-- Field 1: Code (CHAR(5) - Disabled on Edit Mode) -->
			<div class="space-y-1.5">
				<div class="flex items-center justify-between">
					<Label
						for="warehouse-form-code"
						class="text-xs font-semibold text-foreground"
					>
						{t("warehouse.manage.codeLabel")} <span class="text-destructive">*</span>
					</Label>
					{#if modalMode === "edit"}
						<Badge variant="secondary" class="text-[10px] uppercase font-mono px-1.5 py-0">
							{t("warehouse.manage.codeLockedBadge")}
						</Badge>
					{/if}
				</div>
				<Input
					id="warehouse-form-code"
					type="text"
					maxlength={5}
					bind:value={formCode}
					disabled={modalMode === "edit"}
					oninput={(e) => {
						if (modalMode === "create") {
							formCode = e.currentTarget.value.toUpperCase();
						}
					}}
					placeholder="e.g. WHJKT"
					class="h-9 w-full rounded-lg border-border/80 bg-background px-3 text-xs font-mono uppercase {modalMode === 'edit' ? 'bg-muted/70 cursor-not-allowed opacity-80' : ''}"
					required
				/>
				{#if modalMode === "edit"}
					<p class="text-[11px] text-muted-foreground">
						{t("warehouse.manage.codeHelpEdit")}
					</p>
				{:else}
					<p class="text-[11px] text-muted-foreground">
						{t("warehouse.manage.codeHelpCreate")}
					</p>
				{/if}
			</div>

			<!-- Field 2: Name (VarChar(255)) -->
			<div class="space-y-1.5">
				<Label
					for="warehouse-form-name"
					class="text-xs font-semibold text-foreground"
				>
					{t("warehouse.manage.nameLabel")} <span class="text-destructive">*</span>
				</Label>
				<Input
					id="warehouse-form-name"
					type="text"
					bind:value={formName}
					placeholder={t("warehouse.manage.namePlaceholder")}
					class="h-9 w-full rounded-lg border-border/80 bg-background px-3 text-xs"
					required
				/>
			</div>

			<!-- Field 3: User Manager (Select from warehouse_admin users) -->
			<div class="space-y-1.5">
				<div class="flex items-center justify-between">
					<Label
						for="warehouse-form-user"
						class="text-xs font-semibold text-foreground flex items-center gap-1.5"
					>
						<UserCheckIcon class="size-3.5 text-primary" />
						{t("warehouse.manage.managerLabel")}
					</Label>
				</div>

				<Select.Root
					type="single"
					bind:value={formUserId}
				>
					<Select.Trigger
						id="warehouse-form-user"
						class="h-9 w-full rounded-lg border-border/80 bg-background px-3 text-xs text-foreground cursor-pointer shadow-xs truncate"
					>
						<Select.Value placeholder={t("warehouse.manage.managerPlaceholder")} />
					</Select.Trigger>
					<Select.Content class="max-h-56">
						<Select.Item value="unassigned" label={t("warehouse.manage.managerUnassigned")}>
							<span class="text-muted-foreground italic">{t("warehouse.manage.managerUnassigned")}</span>
						</Select.Item>
						{#each warehouseAdmins as admin (admin.id)}
							<Select.Item
								value={admin.id}
								label={`${admin.fullName || admin.username} (${admin.email})`}
							>
								<div class="flex flex-col text-left py-0.5">
									<span class="font-medium text-xs text-foreground">
										{admin.fullName || admin.username}
									</span>
									<span class="text-[11px] text-muted-foreground">
										{admin.email}
									</span>
								</div>
							</Select.Item>
						{/each}
					</Select.Content>
				</Select.Root>
				<p class="text-[11px] text-muted-foreground">
					{t("warehouse.manage.managerHelp")}
				</p>
			</div>

			<!-- Field 4: Address (Text?) -->
			<div class="space-y-1.5">
				<Label
					for="warehouse-form-address"
					class="text-xs font-semibold text-foreground"
				>
					{t("warehouse.manage.addressLabel")}
				</Label>
				<Textarea
					id="warehouse-form-address"
					bind:value={formAddress}
					placeholder={t("warehouse.manage.addressPlaceholder")}
					rows={3}
					class="w-full rounded-lg border-border/80 bg-background p-2.5 text-xs text-foreground placeholder:text-muted-foreground/70"
				/>
			</div>

			<!-- Field 5: isActive (Boolean - Switch) -->
			<div class="flex items-center justify-between rounded-lg border border-border/70 bg-muted/20 p-3">
				<div class="space-y-0.5">
					<Label
						for="warehouse-form-status"
						class="text-xs font-semibold text-foreground cursor-pointer"
					>
						{t("warehouse.manage.statusLabel")}
					</Label>
					<p class="text-[11px] text-muted-foreground">
						{formIsActive
							? t("warehouse.manage.statusActiveDesc")
							: t("warehouse.manage.statusInactiveDesc")}
					</p>
				</div>
				<Switch
					id="warehouse-form-status"
					checked={formIsActive}
					onCheckedChange={(val) => (formIsActive = val)}
				/>
			</div>

			<!-- Modal Footer: Submit and Cancel -->
			<Dialog.Footer
				class="flex items-center justify-end gap-2 pt-4 border-t border-border/60"
			>
				<Button.Root
					type="button"
					variant="outline"
					size="sm"
					onclick={() => (isFormModalOpen = false)}
					class="text-xs cursor-pointer bg-white dark:bg-card hover:bg-slate-50 border border-border shadow-xs"
					disabled={isSubmitting}
				>
					{t("common.cancel")}
				</Button.Root>
				<Button.Root
					type="submit"
					size="sm"
					class="text-xs font-semibold bg-primary text-white hover:bg-primary/90 cursor-pointer gap-1.5"
					disabled={isSubmitting}
				>
					{#if isSubmitting}
						<Loader2Icon class="size-3.5 animate-spin" />
						<span>{t("warehouse.manage.saving")}</span>
					{:else if modalMode === "create"}
						<span>{t("warehouse.manage.saveBtn")}</span>
					{:else}
						<span>{t("warehouse.manage.updateBtn")}</span>
					{/if}
				</Button.Root>
			</Dialog.Footer>
		</form>
	</Dialog.Content>
</Dialog.Root>

<!-- ========================================================================= -->
<!-- Modal: Detail Warehouse                                                   -->
<!-- ========================================================================= -->
<Dialog.Root bind:open={isDetailModalOpen}>
	<Dialog.Content
		class="w-full max-w-md rounded-xl border border-border/80 bg-card p-6 shadow-xl"
	>
		{#if selectedWarehouse}
			<Dialog.Header class="pb-4 border-b border-border/60 text-left">
				<div class="flex items-center gap-2">
					<WarehouseIcon class="size-5 text-primary" />
					<Dialog.Title
						class="font-heading text-lg font-bold text-foreground"
					>
						{t("warehouse.manage.detailTitle")}
					</Dialog.Title>
				</div>
				<Dialog.Description class="text-xs text-muted-foreground mt-0.5">
					{t("warehouse.manage.detailDesc")}
				</Dialog.Description>
			</Dialog.Header>

			<div class="space-y-3.5 py-4 text-xs">
				<div
					class="flex justify-between items-center py-2 border-b border-border/40"
				>
					<span class="text-muted-foreground">{t("warehouse.manage.detailCode")}</span>
					<Badge variant="outline" class="font-mono text-xs px-2 py-0.5">
						{selectedWarehouse.code || selectedWarehouse.warehouse.match(/\(([A-Z0-9]{5})\)/)?.[1] || "-"}
					</Badge>
				</div>
				<div
					class="flex justify-between items-center py-2 border-b border-border/40"
				>
					<span class="text-muted-foreground">{t("warehouse.manage.detailName")}</span>
					<span class="font-semibold text-foreground"
						>{selectedWarehouse.name || selectedWarehouse.warehouse}</span
					>
				</div>
				<div
					class="flex justify-between items-center py-2 border-b border-border/40"
				>
					<span class="text-muted-foreground">{t("warehouse.manage.detailStatus")}</span>
					<Badge
						variant={selectedWarehouse.isActive !== false ? "default" : "secondary"}
						class="text-[11px] {selectedWarehouse.isActive !== false ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20' : 'bg-muted text-muted-foreground'}"
					>
						{selectedWarehouse.isActive !== false ? t("warehouse.manage.statusActive") : t("warehouse.manage.statusInactive")}
					</Badge>
				</div>
				<div
					class="flex justify-between items-center py-2 border-b border-border/40"
				>
					<span class="text-muted-foreground">{t("warehouse.manage.detailManager")}</span>
					<div class="text-right">
						<span class="font-semibold text-foreground block"
							>{selectedWarehouse.manager}</span
						>
						{#if selectedWarehouse.user?.email}
							<span class="text-[11px] text-muted-foreground block"
								>{selectedWarehouse.user.email}</span
							>
						{/if}
					</div>
				</div>
				<div
					class="flex justify-between items-center py-2 border-b border-border/40"
				>
					<span class="text-muted-foreground"
						>{t("warehouse.manage.detailInventory")}</span
					>
					<span class="font-semibold text-foreground"
						>{selectedWarehouse.products} SKUs</span
					>
				</div>
				<div
					class="flex justify-between items-center py-2 border-b border-border/40"
				>
					<span class="text-muted-foreground">{t("warehouse.manage.detailCreatedAt")}</span>
					<span class="font-mono text-foreground"
						>{selectedWarehouse.createdAt}</span
					>
				</div>
				{#if selectedWarehouse.address || selectedWarehouse.location}
					<div
						class="flex justify-between items-start py-2 border-b border-border/40"
					>
						<span class="text-muted-foreground">{t("warehouse.manage.detailAddress")}</span>
						<span
							class="font-medium text-foreground text-right max-w-50"
							>{selectedWarehouse.address || selectedWarehouse.location}</span
						>
					</div>
				{/if}
			</div>

			<Dialog.Footer class="flex items-center justify-end pt-2">
				<Button.Root
					type="button"
					variant="outline"
					size="sm"
					onclick={() => (isDetailModalOpen = false)}
					class="text-xs cursor-pointer bg-white dark:bg-card hover:bg-slate-50 border border-border shadow-xs"
				>
					{t("warehouse.manage.close")}
				</Button.Root>
			</Dialog.Footer>
		{/if}
	</Dialog.Content>
</Dialog.Root>

<!-- ========================================================================= -->
<!-- Modal: Delete Confirmation (Single & Bulk)                                -->
<!-- ========================================================================= -->
<ConfirmDialog
	bind:open={isDeleteModalOpen}
	title={warehouseToDelete
		? t("warehouse.manage.deleteTitle")
		: t("warehouse.manage.deleteBulkTitle", { count: selectedIds.length })}
	description={warehouseToDelete
		? t("warehouse.manage.deleteDesc")
		: t("warehouse.manage.deleteBulkDesc")}
	variant="danger"
	confirmLabel={t("common.deleteNow")}
	cancelLabel={t("common.cancel")}
	onConfirm={handleConfirmDelete}
>
	{#if warehouseToDelete}
		<p>
			{t("warehouse.manage.deleteConfirmSingleQuestion")}
			<strong class="text-red-600 dark:text-red-400 font-bold"
				>{warehouseToDelete.name || warehouseToDelete.warehouse}</strong
			>?
		</p>
		<p class="text-xs text-muted-foreground">
			{t("warehouse.manage.deleteConfirmSingleWarning")}
		</p>
	{:else}
		<p>
			{t("warehouse.manage.deleteConfirmBulkQuestion", {
				count: selectedIds.length,
			})}
		</p>
		<p class="text-xs text-muted-foreground">
			{t("warehouse.manage.deleteConfirmBulkWarn")}
		</p>
	{/if}
</ConfirmDialog>

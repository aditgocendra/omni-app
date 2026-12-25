<script lang="ts">
	import * as DropdownMenu from "$lib/components/ui/dropdown-menu/index.js";
	import * as Button from "$lib/components/ui/button/index.js";
	import { buttonVariants } from "$lib/components/ui/button/index.js";
	import * as Dialog from "$lib/components/ui/dialog/index.js";
	import { Input } from "$lib/components/ui/input/index.js";
	import { Label } from "$lib/components/ui/label/index.js";
	import {
		DataTable,
		ConfirmDialog,
		type DataTableColumn,
	} from "$lib/components/common/index.js";
	import { t } from "$lib/i18n/index.js";
	import { applyAction, deserialize } from "$app/forms";
	import { invalidate } from "$app/navigation";
	import { getMasterState } from "$lib/state/master.svelte.js";
	import type { ProductMerkRecord } from "#lib/contracts/product.ts";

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
	import AlertCircleIcon from "@lucide/svelte/icons/alert-circle";
	import TagIcon from "@lucide/svelte/icons/tag";
	import PackageIcon from "@lucide/svelte/icons/package";
	import Loader2Icon from "@lucide/svelte/icons/loader-2";
	import LinkIcon from "@lucide/svelte/icons/link";
	import { onMount } from "svelte";

	// Live dataset
	// Global MasterState (no redundant per-page fetch)
	const master = getMasterState();
	const merks = $derived.by<ProductMerkRecord[]>(() =>
		master.brands.map((b) => ({
			id: b.id,
			name: b.name,
			merk: b.name,
			slug: b.slug,
			products: b._count?.products ?? 0,
			createdAt: b.createdAt
				? new Date(b.createdAt).toLocaleDateString("en-US", {
						year: "numeric",
						month: "short",
						day: "2-digit",
					})
				: "-",
		})),
	);
	const isLoading = false;
	let isSubmitting = $state(false);

	// Filter, Sort & Pagination states
	let searchQuery = $state("");
	let sortKey = $state<string | null>(null);
	let sortDirection = $state<"asc" | "desc" | "none">("none");
	let currentPage = $state(1);
	let pageSize = $state(10);

	// Selection & Dialog states
	let selectedIds = $state<(string | number)[]>([]);
	let selectedMerk = $state<ProductMerkRecord | null>(null);
	let merkToDelete = $state<ProductMerkRecord | null>(null);

	// Unified Reusable Form Dialog (Create / Edit)
	let isFormModalOpen = $state(false);
	let modalMode = $state<"create" | "edit">("create");
	let isDetailModalOpen = $state(false);
	let isDeleteModalOpen = $state(false);
	let isBulkDeleteModalOpen = $state(false);

	// Notification toast
	let toastMessage = $state<string | null>(null);
	let toastType = $state<"success" | "error">("success");

	// Form inputs for Create / Edit
	// Schema: name VARCHAR(100), slug VARCHAR(100) unique
	let formName = $state("");
	let formSlug = $state("");

	function showToast(msg: string, type: "success" | "error" = "success") {
		toastMessage = msg;
		toastType = type;
		setTimeout(() => {
			if (toastMessage === msg) toastMessage = null;
		}, 3500);
	}

	function isRecord(value: unknown): value is Record<string, unknown> {
		return typeof value === "object" && value !== null && !Array.isArray(value);
	}

	function getErrorMessage(err: unknown, fallback: string): string {
		if (err instanceof Error && err.message) return err.message;
		if (typeof err === "string" && err.trim().length > 0) return err;
		return fallback;
	}

	type BrandActionOutcome = {
		ok: boolean;
		message: string | null;
		deletedCount: number;
		errors: string[];
	};

	async function submitBrandAction(
		actionName: string,
		formData: FormData,
	): Promise<BrandActionOutcome> {
		const res = await fetch(`?/${actionName}`, {
			method: "POST",
			headers: { accept: "application/json", "x-sveltekit-action": "true" },
			body: formData,
		});

		const result = deserialize(await res.text());
		const dataRecord =
			result.type === "success" || result.type === "failure"
				? isRecord(result.data)
					? result.data
					: null
				: null;

		const rawMessage: unknown = dataRecord ? dataRecord.message : null;
		const rawDeletedCount: unknown = dataRecord ? dataRecord.deletedCount : null;
		const rawErrors: unknown = dataRecord ? dataRecord.errors : null;

		const errors: string[] = [];
		if (Array.isArray(rawErrors)) {
			const errorList: unknown[] = rawErrors;
			for (const entry of errorList) {
				if (typeof entry === "string" && entry.length > 0) errors.push(entry);
			}
		}

		await applyAction(result);

		return {
			ok: result.type === "success",
			message: typeof rawMessage === "string" && rawMessage.length > 0 ? rawMessage : null,
			deletedCount: typeof rawDeletedCount === "number" ? rawDeletedCount : 0,
			errors,
		};
	}

	$effect(() => {
		searchQuery;
		currentPage = 1;
		selectedIds = [];
	});

	// Table Columns configuration (English first)
	const columns = $derived<DataTableColumn<ProductMerkRecord>[]>([
		{
			id: "merk",
			header: t("product.merk.colMerk"),
			sortable: true,
		},
		{
			id: "slug",
			header: t("product.merk.slug"),
			sortable: true,
		},
		{
			id: "products",
			header: t("product.merk.colProducts"),
			align: "center",
		},
		{
			id: "createdAt",
			header: t("product.merk.colCreatedAt"),
			sortable: true,
		},
		{
			id: "actions",
			header: t("product.merk.colActions"),
			align: "right",
		},
	]);

	// Filtered merks based on search input (name or slug)
	const filteredMerks = $derived.by(() => {
		const q = searchQuery.trim().toLowerCase();
		return merks.filter((item) => {
			if (!q) return true;
			return (
				(item.name && item.name.toLowerCase().includes(q)) ||
				(item.merk && item.merk.toLowerCase().includes(q)) ||
				(item.slug && item.slug.toLowerCase().includes(q))
			);
		});
	});

	function resetFilters() {
		searchQuery = "";
		sortKey = null;
		sortDirection = "none";
		showToast(t("product.merk.reset"));
	}

	// Action Handlers
	function openCreate() {
		modalMode = "create";
		selectedMerk = null;
		formName = "";
		formSlug = "";
		isFormModalOpen = true;
	}

	function openEdit(m: ProductMerkRecord) {
		modalMode = "edit";
		selectedMerk = m;
		formName = m.name || m.merk;
		formSlug = m.slug;
		isFormModalOpen = true;
	}

	function openDetail(m: ProductMerkRecord) {
		selectedMerk = m;
		isDetailModalOpen = true;
	}

	// Unified Form Submission (Create / Edit)
	async function handleFormSubmit() {
		const cleanName = formName.trim();
		const cleanSlug = formSlug.trim();

		if (!cleanName || cleanName.length < 2 || cleanName.length > 100) {
			showToast("Brand name must be between 2 and 100 characters", "error");
			return;
		}

		isSubmitting = true;
		try {
			const formData = new FormData();
			formData.set("name", cleanName);
			formData.set("slug", cleanSlug);

			if (modalMode === "create") {
				const outcome = await submitBrandAction("create", formData);
				if (!outcome.ok) {
					showToast(outcome.message || "Failed to create brand", "error");
					return;
				}

				showToast(t("product.merk.merkCreated", { name: cleanName }));
				isFormModalOpen = false;
				await invalidate("app:master-data");
			} else {
				if (!selectedMerk) return;

				formData.set("id", String(selectedMerk.id));
				const outcome = await submitBrandAction("update", formData);
				if (!outcome.ok) {
					showToast(outcome.message || "Failed to update brand", "error");
					return;
				}

				showToast(t("product.merk.merkUpdated", { name: cleanName }));
				isFormModalOpen = false;
				await invalidate("app:master-data");
			}
		} catch (err: unknown) {
			console.error("Brand save error:", err);
			showToast(
				getErrorMessage(
					err,
					modalMode === "create" ? "Failed to create brand" : "Failed to update brand",
				),
				"error",
			);
		} finally {
			isSubmitting = false;
		}
	}

	function handleOpenDelete(m: ProductMerkRecord) {
		merkToDelete = m;
		isDeleteModalOpen = true;
	}

	async function handleConfirmDelete() {
		if (!merkToDelete) return;
		const deletedName = merkToDelete.name || merkToDelete.merk;
		const targetId = merkToDelete.id;

		isSubmitting = true;
		try {
			const formData = new FormData();
			formData.set("id", String(targetId));

			const outcome = await submitBrandAction("delete", formData);
			if (!outcome.ok) {
				showToast(outcome.message || "Cannot delete brand", "error");
				return;
			}

			showToast(t("product.merk.merkDeleted", { name: deletedName }));
			isDeleteModalOpen = false;
			merkToDelete = null;
			await invalidate("app:master-data");
		} catch (err: unknown) {
			console.error("Delete brand error:", err);
			showToast(getErrorMessage(err, "Cannot delete brand"), "error");
		} finally {
			isSubmitting = false;
		}
	}

	function handleOpenBulkDelete(ids?: (string | number)[]) {
		if (ids && ids.length > 0) selectedIds = ids;
		if (selectedIds.length === 0) return;
		isBulkDeleteModalOpen = true;
	}

	async function handleConfirmBulkDelete() {
		const targetIds = [...selectedIds];
		if (targetIds.length === 0) return;

		isSubmitting = true;
		let outcome: BrandActionOutcome | null = null;

		try {
			const formData = new FormData();
			formData.set("ids", JSON.stringify([...targetIds]));
			outcome = await submitBrandAction("deleteMany", formData);
		} catch (err: unknown) {
			console.error("Bulk delete brand error:", err);
			showToast(getErrorMessage(err, "Cannot delete brand"), "error");
		} finally {
			selectedIds = [];
			isBulkDeleteModalOpen = false;
			isSubmitting = false;
			await invalidate("app:master-data");
		}

		if (!outcome) return;

		if (outcome.deletedCount > 0) {
			showToast(t("product.merk.bulkMerksDeleted", { count: outcome.deletedCount }));
		}
		if (outcome.errors.length > 0) {
			showToast(`Some brands could not be deleted: ${outcome.errors[0]}`, "error");
		} else if (!outcome.ok && outcome.message) {
			showToast(outcome.message, "error");
		}
	}
</script>

<svelte:head>
	<title>{t("product.merk.title")} | Cronsyst</title>
</svelte:head>

<div class="space-y-6">
	<!-- Toast Notification Banner -->
	{#if toastMessage}
		<div
			class="fixed bottom-6 right-6 z-50 flex items-center gap-2.5 rounded-xl border px-4 py-3 text-xs font-medium shadow-lg backdrop-blur-md transition-all animate-in fade-in slide-in-from-bottom-3 {toastType === 'error'
				? 'border-red-500/30 bg-red-50/95 text-red-900 dark:bg-red-950/95 dark:text-red-200'
				: 'border-primary/20 bg-background/95 text-foreground'}"
		>
			<div
				class="flex size-5 items-center justify-center rounded-full {toastType === 'error'
					? 'bg-red-500/20 text-red-600 dark:text-red-400'
					: 'bg-primary/10 text-primary'}"
			>
				{#if toastType === "error"}
					<AlertCircleIcon class="size-3" />
				{:else}
					<CheckIcon class="size-3" />
				{/if}
			</div>
			<span>{toastMessage}</span>
		</div>
	{/if}

	<!-- Header & Action Bar -->
	<div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
		<div>
			<h1 class="font-heading text-2xl font-bold tracking-tight text-foreground md:text-3xl">
				{t("product.merk.title")}
			</h1>
			<p class="text-xs sm:text-sm text-muted-foreground mt-1.5">
				{t("product.merk.subtitle")}
			</p>
		</div>

		<div>
			<Button.Root
				onclick={openCreate}
				size="default"
				class="h-10 gap-2 rounded-lg bg-primary px-4 text-xs font-semibold text-white shadow-sm hover:bg-primary/90 transition-all cursor-pointer"
			>
				<PlusIcon class="size-4" />
				<span>{t("product.merk.createBtn")}</span>
			</Button.Root>
		</div>
	</div>

	<!-- Search & Filters Container -->
	<div class="w-full space-y-3">
		<div class="flex flex-col gap-3 sm:flex-row sm:items-center">
			<!-- Search Column (name / slug) -->
			<div class="relative flex-1">
				<SearchIcon
					class="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground z-10"
				/>
				<Input
					type="text"
					role="searchbox"
					bind:value={searchQuery}
					placeholder={t("product.merk.searchPlaceholder")}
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
				<span>{t("product.merk.reset")}</span>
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

	<!-- Merk / Brand Table Card -->
	<DataTable
		data={filteredMerks}
		{columns}
		bind:page={currentPage}
		bind:perPage={pageSize}
		perPageOptions={[10, 20, 50, 100]}
		bind:sortKey
		bind:sortDirection
		emptyMessage={isLoading ? t("product.merk.loading") : t("product.merk.emptyState")}
		emptyIcon={TagIcon}
		selectable={true}
		bind:selectedIds
		onBulkDelete={handleOpenBulkDelete}
	>
		{#snippet cell({
			item,
			column,
		}: {
			item: ProductMerkRecord;
			column: DataTableColumn<ProductMerkRecord>;
		})}
			{#if column.id === "merk"}
				<!-- Brand Name + Avatar badge -->
				<div class="flex items-center gap-3">
					<div
						class="flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary font-bold text-xs"
					>
						{(item.name || item.merk).slice(0, 2).toUpperCase()}
					</div>
					<div class="flex flex-col">
						<button
							type="button"
							class="text-left text-xs font-semibold text-foreground hover:text-primary transition-colors cursor-pointer"
							onclick={() => openDetail(item)}
						>
							{item.name || item.merk}
						</button>
						<span class="inline-flex items-center gap-1 text-[11px] text-muted-foreground mt-0.5 font-mono">
							<LinkIcon class="size-2.5" />
							{item.slug}
						</span>
					</div>
				</div>
			{:else if column.id === "slug"}
				<!-- Slug badge -->
				<span class="inline-flex items-center gap-1 font-mono text-xs text-muted-foreground bg-muted/50 border border-border/60 px-2 py-0.5 rounded-md">
					{item.slug}
				</span>
			{:else if column.id === "products"}
				<!-- Products count -->
				<span
					class="inline-flex items-center gap-1.5 font-semibold text-xs text-foreground bg-muted/60 px-2.5 py-1 rounded-md"
				>
					<PackageIcon class="size-3 text-muted-foreground" />
					{item.products}
				</span>
			{:else if column.id === "createdAt"}
				<!-- CreatedAt -->
				<span
					class="inline-flex items-center gap-1.5 font-mono text-xs text-muted-foreground"
				>
					<CalendarIcon class="size-3 text-muted-foreground/70" />
					{item.createdAt}
				</span>
			{:else if column.id === "actions"}
				<!-- Actions: Dropdown menu -->
				<DropdownMenu.Root>
					<DropdownMenu.Trigger
						class={buttonVariants({
							variant: "ghost",
							size: "icon-sm",
							class: "bg-white dark:bg-card hover:bg-slate-50 dark:hover:bg-muted text-muted-foreground hover:text-foreground cursor-pointer transition-colors",
						})}
						aria-label="Merk actions"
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
							<span>{t("product.merk.actionDetail")}</span>
						</DropdownMenu.Item>
						<DropdownMenu.Item
							onclick={() => openEdit(item)}
							class="cursor-pointer gap-2 text-xs py-1.5"
						>
							<PencilIcon class="size-3.5 text-muted-foreground" />
							<span>{t("product.merk.actionEdit")}</span>
						</DropdownMenu.Item>
						<DropdownMenu.Separator />
						<DropdownMenu.Item
							onclick={() => handleOpenDelete(item)}
							class="cursor-pointer gap-2 text-xs py-1.5 text-red-600 dark:text-red-400 focus:text-red-600 focus:bg-red-50 dark:focus:bg-red-950/40"
						>
							<Trash2Icon class="size-3.5" />
							<span>{t("product.merk.actionDelete")}</span>
						</DropdownMenu.Item>
					</DropdownMenu.Content>
				</DropdownMenu.Root>
			{/if}
		{/snippet}
	</DataTable>
</div>

<!-- Reusable Unified Dialog (Create & Edit) -->
<Dialog.Root bind:open={isFormModalOpen}>
	<Dialog.Content class="sm:max-w-md">
		<Dialog.Header>
			<Dialog.Title class="text-base font-bold text-foreground">
				{modalMode === "create"
					? t("product.merk.formDialogTitleCreate")
					: t("product.merk.formDialogTitleEdit")}
			</Dialog.Title>
			<Dialog.Description class="text-xs text-muted-foreground">
				{modalMode === "create"
					? t("product.merk.formDialogDescCreate")
					: t("product.merk.formDialogDescEdit")}
			</Dialog.Description>
		</Dialog.Header>

		<form
			onsubmit={(e) => {
				e.preventDefault();
				handleFormSubmit();
			}}
			class="space-y-4 py-2 text-xs"
		>
			<!-- Brand Name: String @db.VarChar(100) -->
			<div class="space-y-1.5">
				<Label for="merk-form-name" class="text-xs font-semibold">
					{t("product.merk.brandName")} <span class="text-red-500">*</span>
				</Label>
				<Input
					id="merk-form-name"
					type="text"
					maxlength={100}
					bind:value={formName}
					placeholder="e.g. Apple, Sony, Nike"
					class="h-9 text-xs"
					required
				/>
				<div class="flex justify-between text-[11px] text-muted-foreground">
					<span>Min. 2, max. 100 characters</span>
					<span class="font-mono">{formName.length}/100</span>
				</div>
			</div>

			<!-- Brand Slug: String @unique @db.VarChar(100) -->
			<div class="space-y-1.5">
				<Label for="merk-form-slug" class="text-xs font-semibold">
					{t("product.merk.slug")}
				</Label>
				<Input
					id="merk-form-slug"
					type="text"
					maxlength={100}
					bind:value={formSlug}
					placeholder={t("product.merk.slugPlaceholder")}
					class="h-9 text-xs font-mono"
				/>
				<span class="text-[11px] text-muted-foreground">
					{t("product.merk.slugHint")}
				</span>
			</div>

			<Dialog.Footer class="pt-2 gap-2">
				<Button.Root
					type="button"
					variant="outline"
					onclick={() => (isFormModalOpen = false)}
					class="h-9 text-xs cursor-pointer"
					disabled={isSubmitting}
				>
					{t("common.cancel")}
				</Button.Root>
				<Button.Root
					type="submit"
					disabled={isSubmitting}
					class="h-9 text-xs bg-primary text-white hover:bg-primary/90 gap-1.5 cursor-pointer"
				>
					{#if isSubmitting}
						<Loader2Icon class="size-3.5 animate-spin" />
					{/if}
					<span>
						{modalMode === "create"
							? t("common.save")
							: t("product.merk.saveChanges")}
					</span>
				</Button.Root>
			</Dialog.Footer>
		</form>
	</Dialog.Content>
</Dialog.Root>

<!-- Detail Dialog -->
<Dialog.Root bind:open={isDetailModalOpen}>
	<Dialog.Content class="sm:max-w-md">
		<Dialog.Header>
			<Dialog.Title class="text-base font-bold text-foreground">
				{t("product.merk.detailMerkTitle")}
			</Dialog.Title>
			<Dialog.Description class="text-xs text-muted-foreground">
				{t("product.merk.detailMerkDesc")}
			</Dialog.Description>
		</Dialog.Header>

		{#if selectedMerk}
			<div class="space-y-3.5 py-2 text-xs">
				<div class="flex items-center gap-3.5 p-3.5 rounded-xl border border-border/70 bg-muted/30">
					<div
						class="flex size-12 items-center justify-center font-bold text-base text-primary bg-primary/10 border border-primary/20 rounded-xl"
					>
						{(selectedMerk.name || selectedMerk.merk).slice(0, 2).toUpperCase()}
					</div>
					<div>
						<h3 class="font-heading text-sm font-bold text-foreground">
							{selectedMerk.name || selectedMerk.merk}
						</h3>
						<p class="text-xs text-muted-foreground mt-0.5">
							{t("product.merk.registeredProducts", { count: selectedMerk.products })}
						</p>
					</div>
				</div>

				<div class="grid grid-cols-2 gap-3">
					<div class="p-3 rounded-lg border border-border/60 bg-card">
						<span class="text-muted-foreground block text-[11px]">{t("product.merk.slug")}</span>
						<span class="font-mono text-foreground text-xs mt-1 block font-medium truncate">
							{selectedMerk.slug}
						</span>
					</div>

					<div class="p-3 rounded-lg border border-border/60 bg-card">
						<span class="text-muted-foreground block text-[11px]">{t("product.merk.registeredDate")}</span>
						<span class="font-mono text-foreground text-xs mt-1 block font-medium">
							{selectedMerk.createdAt}
						</span>
					</div>
				</div>
			</div>
		{/if}

		<Dialog.Footer class="pt-2">
			<Button.Root
				variant="outline"
				onclick={() => (isDetailModalOpen = false)}
				class="h-9 text-xs cursor-pointer"
			>
				{t("common.cancel")}
			</Button.Root>
		</Dialog.Footer>
	</Dialog.Content>
</Dialog.Root>

<!-- Delete Confirmation Dialog (Single) -->
<ConfirmDialog
	bind:open={isDeleteModalOpen}
	title={t("product.merk.deleteTitle")}
	description={t("product.merk.deleteDesc")}
	variant="danger"
	confirmLabel={t("common.deleteNow")}
	cancelLabel={t("common.cancel")}
	onConfirm={handleConfirmDelete}
>
	{#if merkToDelete}
		<p>
			{t("product.merk.deleteConfirmSingleQuestion")}
			<strong class="text-red-600 dark:text-red-400 font-bold">
				{merkToDelete.name || merkToDelete.merk}
			</strong>?
		</p>
		<p class="text-xs text-muted-foreground">
			{t("product.merk.deleteConfirmSingleWarning")}
		</p>
	{/if}
</ConfirmDialog>

<!-- Bulk Delete Confirmation Dialog -->
<ConfirmDialog
	bind:open={isBulkDeleteModalOpen}
	title={t("product.merk.deleteBulkTitle", { count: selectedIds.length })}
	description={t("product.merk.deleteBulkDesc")}
	variant="danger"
	confirmLabel={t("common.deleteNow")}
	cancelLabel={t("common.cancel")}
	onConfirm={handleConfirmBulkDelete}
>
	<p>
		{t("product.merk.deleteConfirmBulkQuestion", {
			count: selectedIds.length,
		})}
	</p>
	<p class="text-xs text-muted-foreground">
		{t("product.merk.deleteConfirmBulkWarn")}
	</p>
</ConfirmDialog>

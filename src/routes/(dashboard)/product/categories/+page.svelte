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
		CategorySelectDialog,
		type DataTableColumn,
	} from "$lib/components/common/index.js";
	import { t } from "$lib/i18n/index.js";
	import { applyAction, deserialize } from "$app/forms";
	import { invalidate } from "$app/navigation";
	import { getMasterState } from "$lib/state/master.svelte.js";
	import type { CategoryNode, ProductCategoryRecord } from "#lib/contracts/product.ts";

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
	import TagsIcon from "@lucide/svelte/icons/tags";
	import PackageIcon from "@lucide/svelte/icons/package";
	import Loader2Icon from "@lucide/svelte/icons/loader-2";
	import FolderTreeIcon from "@lucide/svelte/icons/folder-tree";
	import { onMount } from "svelte";

	// Global MasterState (no redundant per-page fetch)
	const master = getMasterState();
	const categories = $derived.by<ProductCategoryRecord[]>(() =>
		master.categories.map((c) => ({
			id: c.id,
			code: c.code ?? "",
			name: c.name,
			category: c.name,
			parentId: c.parentId ?? null,
			parent: c.parent
				? { id: c.parent.id, code: c.parent.code, name: c.parent.name }
				: null,
			products: c._count?.products ?? 0,
			createdAt: c.createdAt
				? new Date(c.createdAt).toLocaleDateString("en-US", {
						year: "numeric",
						month: "short",
						day: "2-digit",
					})
				: "-",
			description: c.description || "",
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
	let selectedCategory = $state<ProductCategoryRecord | null>(null);
	let categoryToDelete = $state<ProductCategoryRecord | null>(null);

	// Unified Reusable Form Dialog (Create / Edit)
	let isFormModalOpen = $state(false);
	let modalMode = $state<"create" | "edit">("create");
	let isDetailModalOpen = $state(false);
	let isDeleteModalOpen = $state(false);
	let isBulkDeleteModalOpen = $state(false);
	let isParentCategorySelectOpen = $state(false);

	// Notification toast
	let toastMessage = $state<string | null>(null);
	let toastType = $state<"success" | "error">("success");

	// Form inputs for Create / Edit
	// Schema: code CHAR(3) unique, name VARCHAR(32), parentId UUID?
	let formCode = $state("");
	let formName = $state("");
	let formParentId = $state<string | null>(null);
	let formParentBreadcrumb = $state("");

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

	function getErrorMessage(err: unknown): string {
		if (err instanceof Error && err.message) return err.message;
		if (typeof err === "string" && err) return err;
		return "";
	}

	type CategoryActionOutcome = {
		ok: boolean;
		message: string | null;
		deletedCount: number;
		errors: string[];
	};

	async function submitCategoryAction(
		actionName: string,
		formData: FormData,
	): Promise<CategoryActionOutcome> {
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

		const rawData: unknown =
			result.type === "success" || result.type === "failure" ? result.data : null;
		const record = isRecord(rawData) ? rawData : null;

		const rawMessage = record ? record.message : null;
		const message = typeof rawMessage === "string" ? rawMessage : null;

		const rawDeletedCount = record ? record.deletedCount : null;
		const deletedCount =
			typeof rawDeletedCount === "number" && Number.isFinite(rawDeletedCount)
				? rawDeletedCount
				: 0;

		const rawErrorsField = record ? record.errors : null;
		const rawErrors: unknown[] = Array.isArray(rawErrorsField) ? rawErrorsField : [];
		const errors = rawErrors.filter((item): item is string => typeof item === "string");

		return {
			ok: result.type === "success",
			message,
			deletedCount,
			errors,
		};
	}

	$effect(() => {
		searchQuery;
		currentPage = 1;
		selectedIds = [];
	});

	// Build CategoryNode tree for CategorySelectDialog, excluding the active category & descendants to prevent cycles
	const availableParentTree = $derived.by<CategoryNode[]>(() => {
		const excludeId = modalMode === "edit" && selectedCategory ? selectedCategory.id : null;
		const excludeSet = new Set<string>();

		if (excludeId) {
			excludeSet.add(excludeId);
			let added = true;
			while (added) {
				added = false;
				for (const c of categories) {
					if (c.parentId && excludeSet.has(c.parentId) && !excludeSet.has(c.id)) {
						excludeSet.add(c.id);
						added = true;
					}
				}
			}
		}

		const eligible = categories.filter((c) => !excludeSet.has(c.id));
		const nodeMap = new Map<string, CategoryNode>();

		for (const c of eligible) {
			nodeMap.set(c.id, {
				id: c.id,
				parentId: c.parentId ?? null,
				name: c.name,
				children: [],
			});
		}

		const roots: CategoryNode[] = [];
		for (const c of eligible) {
			const node = nodeMap.get(c.id)!;
			if (c.parentId && nodeMap.has(c.parentId)) {
				nodeMap.get(c.parentId)!.children.push(node);
			} else {
				roots.push(node);
			}
		}

		return roots;
	});

	// Table Columns configuration (English first)
	const columns = $derived<DataTableColumn<ProductCategoryRecord>[]>([
		{
			id: "code",
			header: t("product.categories.colCode"),
			align: "center",
		},
		{
			id: "category",
			header: t("product.categories.colCategory"),
			sortable: true,
		},
		{
			id: "parent",
			header: t("product.categories.colParent"),
			align: "left",
		},
		{
			id: "products",
			header: t("product.categories.colProducts"),
			align: "center",
		},
		{
			id: "createdAt",
			header: t("product.categories.colCreatedAt"),
			sortable: true,
		},
		{
			id: "actions",
			header: t("product.categories.colActions"),
			align: "right",
		},
	]);

	// Filtered categories based on search input (name or code)
	const filteredCategories = $derived.by(() => {
		const q = searchQuery.trim().toLowerCase();
		return categories.filter((item) => {
			if (!q) return true;
			return (
				item.name.toLowerCase().includes(q) ||
				item.code.toLowerCase().includes(q) ||
				(item.parent && item.parent.name.toLowerCase().includes(q))
			);
		});
	});

	function resetFilters() {
		searchQuery = "";
		sortKey = null;
		sortDirection = "none";
		showToast(t("product.categories.reset"));
	}

	// Action Handlers
	function openCreate() {
		modalMode = "create";
		selectedCategory = null;
		formCode = "";
		formName = "";
		formParentId = null;
		formParentBreadcrumb = "";
		isFormModalOpen = true;
	}

	function openEdit(cat: ProductCategoryRecord) {
		modalMode = "edit";
		selectedCategory = cat;
		formCode = cat.code;
		formName = cat.name || cat.category;
		formParentId = cat.parentId ?? null;
		formParentBreadcrumb = cat.parent ? cat.parent.name : "";
		isFormModalOpen = true;
	}

	function openDetail(cat: ProductCategoryRecord) {
		selectedCategory = cat;
		isDetailModalOpen = true;
	}

	// Unified Form Submission (Create / Edit)
	async function handleFormSubmit() {
		const cleanCode = formCode.trim().toUpperCase();
		const cleanName = formName.trim();

		if (cleanCode.length !== 3) {
			showToast("Category code must be exactly 3 uppercase letters (e.g. ELC)", "error");
			return;
		}

		if (!cleanName || cleanName.length > 32) {
			showToast("Category name must be between 1 and 32 characters", "error");
			return;
		}

		isSubmitting = true;
		try {
			if (modalMode === "create") {
				const formData = new FormData();
				formData.set("code", cleanCode);
				formData.set("name", cleanName);
				formData.set("parentId", formParentId ?? "");

				const outcome = await submitCategoryAction("create", formData);
				if (!outcome.ok) {
					throw new Error(outcome.message || "Failed to create category");
				}

				showToast(t("product.categories.categoryCreated", { name: cleanName, code: cleanCode }));
				isFormModalOpen = false;
				await invalidate("app:master-data");
			} else {
				if (!selectedCategory) return;

				const formData = new FormData();
				formData.set("id", selectedCategory.id);
				formData.set("name", cleanName);
				formData.set("parentId", formParentId ?? "");

				const outcome = await submitCategoryAction("update", formData);
				if (!outcome.ok) {
					throw new Error(outcome.message || "Failed to update category");
				}

				showToast(t("product.categories.categoryUpdated", { name: cleanName }));
				isFormModalOpen = false;
				await invalidate("app:master-data");
			}
		} catch (err: unknown) {
			console.error("Category save error:", err);
			showToast(getErrorMessage(err) || "Operation failed", "error");
		} finally {
			isSubmitting = false;
		}
	}

	function handleOpenDelete(cat: ProductCategoryRecord) {
		categoryToDelete = cat;
		isDeleteModalOpen = true;
	}

	async function handleConfirmDelete() {
		if (!categoryToDelete) return;
		const deletedName = categoryToDelete.name;

		try {
			const formData = new FormData();
			formData.set("id", categoryToDelete.id);

			const outcome = await submitCategoryAction("delete", formData);
			if (!outcome.ok) {
				throw new Error(outcome.message || "Failed to delete category");
			}

			showToast(t("product.categories.categoryDeleted", { name: deletedName }));
			isDeleteModalOpen = false;
			categoryToDelete = null;
			await invalidate("app:master-data");
		} catch (err: unknown) {
			console.error("Delete category error:", err);
			showToast(getErrorMessage(err) || "Cannot delete category", "error");
		}
	}

	function handleOpenBulkDelete(ids?: (string | number)[]) {
		if (ids && ids.length > 0) selectedIds = ids;
		if (selectedIds.length === 0) return;
		isBulkDeleteModalOpen = true;
	}

	async function handleConfirmBulkDelete() {
		const targetIds = selectedIds.map((id) => String(id));
		let successCount = 0;
		let failedMessages: string[] = [];

		try {
			const formData = new FormData();
			formData.set("ids", JSON.stringify(targetIds));

			const outcome = await submitCategoryAction("deleteMany", formData);
			successCount = outcome.deletedCount;
			failedMessages = outcome.errors;

			if (!outcome.ok && failedMessages.length === 0) {
				failedMessages = [outcome.message || "Failed to delete categories"];
			}
		} catch (err: unknown) {
			console.error("Bulk delete categories error:", err);
			failedMessages = [getErrorMessage(err) || "Failed to delete categories"];
		} finally {
			selectedIds = [];
			isBulkDeleteModalOpen = false;
			await invalidate("app:master-data");
		}

		if (successCount > 0) {
			showToast(t("product.categories.bulkCategoriesDeleted", { count: successCount }));
		}
		if (failedMessages.length > 0) {
			showToast(`Some categories could not be deleted: ${failedMessages[0]}`, "error");
		}
	}
</script>

<svelte:head>
	<title>{t("product.categories.title")} | Cronsyst</title>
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
				{t("product.categories.title")}
			</h1>
			<p class="text-xs sm:text-sm text-muted-foreground mt-1.5">
				{t("product.categories.subtitle")}
			</p>
		</div>

		<div>
			<Button.Root
				onclick={openCreate}
				size="default"
				class="h-10 gap-2 rounded-lg bg-primary px-4 text-xs font-semibold text-white shadow-sm hover:bg-primary/90 transition-all cursor-pointer"
			>
				<PlusIcon class="size-4" />
				<span>{t("product.categories.createBtn")}</span>
			</Button.Root>
		</div>
	</div>

	<!-- Search & Filters Container -->
	<div class="w-full space-y-3">
		<div class="flex flex-col gap-3 sm:flex-row sm:items-center">
			<!-- Search Column (name / code) -->
			<div class="relative flex-1">
				<SearchIcon
					class="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground z-10"
				/>
				<Input
					type="text"
					role="searchbox"
					bind:value={searchQuery}
					placeholder={t("product.categories.searchPlaceholder")}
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
				<span>{t("product.categories.reset")}</span>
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

	<!-- Categories Table Card -->
	<DataTable
		data={filteredCategories}
		{columns}
		bind:page={currentPage}
		bind:perPage={pageSize}
		perPageOptions={[10, 20, 50, 100]}
		bind:sortKey
		bind:sortDirection
		emptyMessage={isLoading ? t("product.categories.loading") : t("product.categories.emptyState")}
		emptyIcon={TagsIcon}
		selectable={true}
		bind:selectedIds
		onBulkDelete={handleOpenBulkDelete}
	>
		{#snippet cell({
			item,
			column,
		}: {
			item: ProductCategoryRecord;
			column: DataTableColumn<ProductCategoryRecord>;
		})}
			{#if column.id === "code"}
				<!-- Code: 3 letters uppercase (e.g. ELC) -->
				<span
					class="inline-flex items-center justify-center font-mono font-bold text-xs tracking-wider text-primary bg-primary/10 border border-primary/20 px-2.5 py-1 rounded-md"
				>
					{item.code}
				</span>
			{:else if column.id === "category"}
				<!-- Category Name -->
				<div class="flex flex-col">
					<button
						type="button"
						class="text-left text-xs font-semibold text-foreground hover:text-primary transition-colors cursor-pointer"
						onclick={() => openDetail(item)}
					>
						{item.name}
					</button>
					{#if item.parent}
						<span class="text-[11px] text-muted-foreground truncate max-w-sm mt-0.5 flex items-center gap-1">
							<FolderTreeIcon class="size-3 text-muted-foreground/70" />
							<span>Subcategory of <strong class="font-medium text-foreground">{item.parent.name}</strong></span>
						</span>
					{/if}
				</div>
			{:else if column.id === "parent"}
				<!-- Parent Category badge -->
				{#if item.parent}
					<span class="inline-flex items-center gap-1.5 text-xs font-medium text-foreground bg-muted/50 border border-border/60 px-2 py-0.5 rounded-md">
						<FolderTreeIcon class="size-3 text-muted-foreground" />
						<span>{item.parent.name}</span>
						<span class="font-mono text-[10px] text-muted-foreground uppercase">({item.parent.code})</span>
					</span>
				{:else}
					<span class="inline-flex items-center text-xs text-muted-foreground italic font-normal">
						{t("product.categories.rootCategory")}
					</span>
				{/if}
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
				<!-- Actions: More button with Dropdown menu -->
				<DropdownMenu.Root>
					<DropdownMenu.Trigger
						class={buttonVariants({
							variant: "ghost",
							size: "icon-sm",
							class: "bg-white dark:bg-card hover:bg-slate-50 dark:hover:bg-muted text-muted-foreground hover:text-foreground cursor-pointer transition-colors",
						})}
						aria-label="Category actions"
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
							<span>{t("product.categories.actionDetail")}</span>
						</DropdownMenu.Item>
						<DropdownMenu.Item
							onclick={() => openEdit(item)}
							class="cursor-pointer gap-2 text-xs py-1.5"
						>
							<PencilIcon class="size-3.5 text-muted-foreground" />
							<span>{t("product.categories.actionEdit")}</span>
						</DropdownMenu.Item>
						<DropdownMenu.Separator />
						<DropdownMenu.Item
							onclick={() => handleOpenDelete(item)}
							class="cursor-pointer gap-2 text-xs py-1.5 text-red-600 dark:text-red-400 focus:text-red-600 focus:bg-red-50 dark:focus:bg-red-950/40"
						>
							<Trash2Icon class="size-3.5" />
							<span>{t("product.categories.actionDelete")}</span>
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
					? t("product.categories.formDialogTitleCreate")
					: t("product.categories.formDialogTitleEdit")}
			</Dialog.Title>
			<Dialog.Description class="text-xs text-muted-foreground">
				{modalMode === "create"
					? t("product.categories.formDialogDescCreate")
					: t("product.categories.formDialogDescEdit")}
			</Dialog.Description>
		</Dialog.Header>

		<form
			onsubmit={(e) => {
				e.preventDefault();
				handleFormSubmit();
			}}
			class="space-y-4 py-2 text-xs"
		>
			<!-- 1. Category Code: String @unique @db.Char(3) -->
			<div class="space-y-1.5">
				<div class="flex items-center justify-between">
					<Label for="cat-form-code" class="text-xs font-semibold">
						{t("product.categories.categoryCode")} <span class="text-red-500">*</span>
					</Label>
					{#if modalMode === "edit"}
						<span class="text-[10px] text-muted-foreground uppercase tracking-wider font-mono bg-muted px-1.5 py-0.5 rounded">
							Read-only
						</span>
					{/if}
				</div>
				<Input
					id="cat-form-code"
					type="text"
					maxlength={3}
					bind:value={formCode}
					disabled={modalMode === "edit"}
					placeholder="e.g. ELC"
					class="h-9 text-xs font-mono uppercase tracking-wider disabled:bg-muted/60 disabled:cursor-not-allowed"
					required
				/>
				<span class="text-[11px] text-muted-foreground">
					{modalMode === "edit"
						? "Category prefix code cannot be modified once created."
						: t("product.categories.codeHint")}
				</span>
			</div>

			<!-- 2. Category Name: String @db.VarChar(32) -->
			<div class="space-y-1.5">
				<Label for="cat-form-name" class="text-xs font-semibold">
					{t("product.categories.categoryName")} <span class="text-red-500">*</span>
				</Label>
				<Input
					id="cat-form-name"
					type="text"
					maxlength={32}
					bind:value={formName}
					placeholder="e.g. Gadgets & Electronics"
					class="h-9 text-xs"
					required
				/>
				<div class="flex justify-between text-[11px] text-muted-foreground">
					<span>Maximum 32 characters</span>
					<span class="font-mono">{formName.length}/32</span>
				</div>
			</div>

			<!-- 3. Parent Category Selection using CategorySelectDialog: String? @map("parent_id") @db.Uuid -->
			<div class="space-y-1.5">
				<Label class="text-xs font-semibold">
					{t("product.categories.parentCategory")}
				</Label>
				<div class="flex items-center gap-2">
					<div
						class="flex-1 flex items-center justify-between h-9 px-3 rounded-md border border-border bg-background text-xs"
					>
						{#if formParentId && formParentBreadcrumb}
							<span class="font-medium text-foreground truncate flex items-center gap-1.5">
								<FolderTreeIcon class="size-3.5 text-primary" />
								{formParentBreadcrumb}
							</span>
						{:else}
							<span class="text-muted-foreground italic">
								{t("product.categories.rootCategory")}
							</span>
						{/if}
						{#if formParentId}
							<button
								type="button"
								onclick={() => {
									formParentId = null;
									formParentBreadcrumb = "";
								}}
								class="text-muted-foreground hover:text-red-500 p-0.5 transition-colors cursor-pointer"
								title={t("product.categories.clearParent")}
								aria-label="Clear parent category"
							>
								<XIcon class="size-3.5" />
							</button>
						{/if}
					</div>
					<Button.Root
						type="button"
						variant="outline"
						size="sm"
						onclick={() => (isParentCategorySelectOpen = true)}
						class="h-9 text-xs shrink-0 gap-1.5 cursor-pointer"
					>
						<FolderTreeIcon class="size-3.5" />
						<span>{formParentId ? "Change" : "Browse"}</span>
					</Button.Root>
				</div>
				<span class="text-[11px] text-muted-foreground">
					{t("product.categories.parentCategoryPlaceholder")}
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
							: t("product.categories.saveChanges")}
					</span>
				</Button.Root>
			</Dialog.Footer>
		</form>
	</Dialog.Content>
</Dialog.Root>

<!-- CategorySelectDialog instance for selecting Parent Category -->
<CategorySelectDialog
	bind:open={isParentCategorySelectOpen}
	value={formParentBreadcrumb}
	categories={availableParentTree}
	title={t("product.categories.chooseParent")}
	onSelect={(breadcrumb, selectedNode) => {
		if (selectedNode) {
			formParentId = selectedNode.id;
			formParentBreadcrumb = breadcrumb;
		}
	}}
/>

<!-- Detail Dialog -->
<Dialog.Root bind:open={isDetailModalOpen}>
	<Dialog.Content class="sm:max-w-md">
		<Dialog.Header>
			<Dialog.Title class="text-base font-bold text-foreground">
				{t("product.categories.detailCategoryTitle")}
			</Dialog.Title>
			<Dialog.Description class="text-xs text-muted-foreground">
				{t("product.categories.detailCategoryDesc")}
			</Dialog.Description>
		</Dialog.Header>

		{#if selectedCategory}
			<div class="space-y-3.5 py-2 text-xs">
				<div class="flex items-center gap-3.5 p-3.5 rounded-xl border border-border/70 bg-muted/30">
					<span
						class="inline-flex size-12 items-center justify-center font-mono font-bold text-base tracking-wider text-primary bg-primary/10 border border-primary/20 rounded-xl"
					>
						{selectedCategory.code}
					</span>
					<div>
						<h3 class="font-heading text-sm font-bold text-foreground">
							{selectedCategory.name}
						</h3>
						<p class="text-xs text-muted-foreground mt-0.5">
							{t("product.categories.registeredProducts", { count: selectedCategory.products })}
						</p>
					</div>
				</div>

				<div class="grid grid-cols-2 gap-3">
					<div class="p-3 rounded-lg border border-border/60 bg-card">
						<span class="text-muted-foreground block text-[11px]">{t("product.categories.prefixCode")}</span>
						<span class="font-mono font-bold text-foreground text-xs mt-1 block">
							{selectedCategory.code}
						</span>
					</div>

					<div class="p-3 rounded-lg border border-border/60 bg-card">
						<span class="text-muted-foreground block text-[11px]">{t("product.categories.createdDate")}</span>
						<span class="font-mono text-foreground text-xs mt-1 block font-medium">
							{selectedCategory.createdAt}
						</span>
					</div>
				</div>

				<div class="p-3 rounded-lg border border-border/60 bg-card">
					<span class="text-muted-foreground block text-[11px] mb-1">{t("product.categories.parentCategory")}</span>
					<p class="text-foreground text-xs font-medium flex items-center gap-1.5">
						{#if selectedCategory.parent}
							<FolderTreeIcon class="size-3.5 text-primary" />
							<span>{selectedCategory.parent.name} ({selectedCategory.parent.code})</span>
						{:else}
							<span class="text-muted-foreground italic">{t("product.categories.rootCategory")}</span>
						{/if}
					</p>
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
	title={t("product.categories.deleteTitle")}
	description={t("product.categories.deleteDesc")}
	variant="danger"
	confirmLabel={t("common.deleteNow")}
	cancelLabel={t("common.cancel")}
	onConfirm={handleConfirmDelete}
>
	{#if categoryToDelete}
		<p>
			{t("product.categories.deleteConfirmSingleQuestion")}
			<strong class="text-red-600 dark:text-red-400 font-bold">
				{categoryToDelete.name} ({categoryToDelete.code})
			</strong>?
		</p>
		<p class="text-xs text-muted-foreground">
			{t("product.categories.deleteConfirmSingleWarning")}
		</p>
	{/if}
</ConfirmDialog>

<!-- Bulk Delete Confirmation Dialog -->
<ConfirmDialog
	bind:open={isBulkDeleteModalOpen}
	title={t("product.categories.deleteBulkTitle", { count: selectedIds.length })}
	description={t("product.categories.deleteBulkDesc")}
	variant="danger"
	confirmLabel={t("common.deleteNow")}
	cancelLabel={t("common.cancel")}
	onConfirm={handleConfirmBulkDelete}
>
	<p>
		{t("product.categories.deleteConfirmBulkQuestion", {
			count: selectedIds.length,
		})}
	</p>
	<p class="text-xs text-muted-foreground">
		{t("product.categories.deleteConfirmBulkWarn")}
	</p>
</ConfirmDialog>

<script lang="ts">
	import * as Tabs from "$lib/components/ui/tabs/index.js";
	import * as Button from "$lib/components/ui/button/index.js";
	import * as Dialog from "$lib/components/ui/dialog/index.js";
	import * as Select from "$lib/components/ui/select/index.js";
	import * as Card from "$lib/components/ui/card/index.js";
	import * as Input from "$lib/components/ui/input/index.js";
	import { Label } from "$lib/components/ui/label/index.js";
	import { Badge } from "$lib/components/ui/badge/index.js";
	import DataTable, { type DataTableColumn } from "$lib/components/common/DataTable.svelte";
	import { initialEcommerceCopyProducts } from "$lib/mocks/ecommerce.js";
	import type { EcommerceCopyItem } from "$lib/types/index.js";
	import { t } from "$lib/i18n/index.js";

	// Icons
	import CopyIcon from "@lucide/svelte/icons/copy";
	import CheckCircle2Icon from "@lucide/svelte/icons/check-circle-2";
	import RefreshCwIcon from "@lucide/svelte/icons/refresh-cw";
	import SendIcon from "@lucide/svelte/icons/send";
	import Trash2Icon from "@lucide/svelte/icons/trash-2";
	import LayersIcon from "@lucide/svelte/icons/layers";
	import ArrowRightIcon from "@lucide/svelte/icons/arrow-right";
	import SearchIcon from "@lucide/svelte/icons/search";
	import XIcon from "@lucide/svelte/icons/x";

	let activeTab = $state<"Product" | "Draft" | "Copied">("Product");
	let items = $state<EcommerceCopyItem[]>([...initialEcommerceCopyProducts]);
	let toastMessage = $state<string | null>(null);

	// Pagination state per tab
	let productPage = $state(1);
	let productPerPage = $state(5);
	let draftPage = $state(1);
	let draftPerPage = $state(5);
	let copiedPage = $state(1);
	let copiedPerPage = $state(5);

	// Copy Dialog state
	let isCopyModalOpen = $state(false);
	let selectedCopyProduct = $state<EcommerceCopyItem | null>(null);
	let targetChannelChoice = $state("Shopee (Official Store Jakarta)");

	const SYSTEM_CHANNEL = "Catalog Internal";

	// Toolbar state (search, channel filter, store filter, bulk copy)
	let searchInput = $state("");
	let searchQuery = $state("");
	let channelFilter = $state(SYSTEM_CHANNEL);
	let storeFilter = $state("all");
	let isBulkCopyModalOpen = $state(false);
	let bulkTargetChoice = $state("Shopee (Official Store Jakarta)");

	// Bulk edit (checkbox) state shared by the three tab tables
	let selectedIds = $state<(string | number)[]>([]);
	let bulkCopyItems = $state<EcommerceCopyItem[]>([]);

	const targetStoreOptions = [
		{ value: "Shopee (Official Store Jakarta)", label: "Shopee (Official Store Jakarta)" },
		{ value: "Tokopedia Official", label: "Tokopedia Official" },
		{ value: "TikTok Shop Indonesia", label: "TikTok Shop Indonesia" },
		{ value: "Lazada Flagship", label: "Lazada Flagship" },
	];

	const bulkTargetOptions = $derived([
		{ value: "catalog-internal", label: t("ecommerce.copy.systemTargetLabel") },
		...targetStoreOptions,
	]);

	const isSystemCopy = $derived(selectedCopyProduct?.direction === "to-system");

	function showToast(msg: string) {
		toastMessage = msg;
		setTimeout(() => {
			if (toastMessage === msg) toastMessage = null;
		}, 3500);
	}

	function formatRupiah(amount?: number): string {
		if (amount == null) return "-";
		return new Intl.NumberFormat("id-ID", {
			style: "currency",
			currency: "IDR",
			minimumFractionDigits: 0,
		}).format(amount);
	}

	const productItems = $derived(items.filter((i) => i.status === "Product"));
	const draftItems = $derived(items.filter((i) => i.status === "Draft"));
	const copiedItems = $derived(items.filter((i) => i.status === "Copied"));

	function getItemStore(item: EcommerceCopyItem): string {
		return item.direction === "to-system" ? item.sourceChannel : item.targetChannel;
	}

	const channelFilterOptions = $derived.by(() => {
		const channels = Array.from(new Set(items.map((item) => item.sourceChannel)))
			.filter((channel) => channel !== SYSTEM_CHANNEL)
			.sort((a, b) => a.localeCompare(b));
		return [
			{ value: SYSTEM_CHANNEL, label: t("ecommerce.copy.systemTargetLabel") },
			...channels.map((channel) => ({ value: channel, label: channel })),
		];
	});



	const channelFilterLabel = $derived(
		channelFilterOptions.find((option) => option.value === channelFilter)?.label ?? channelFilter,
	);

	function handleSearch() {
		searchQuery = searchInput.trim();
	}

	function clearSearch() {
		searchInput = "";
		searchQuery = "";
	}

	function matchesFilters(item: EcommerceCopyItem): boolean {
		const query = searchQuery.trim().toLowerCase();
		const matchesSearch =
			query.length === 0 ||
			item.name.toLowerCase().includes(query) ||
			item.sku.toLowerCase().includes(query);
		const matchesChannel = item.sourceChannel === channelFilter;
		const matchesStore = storeFilter === "all" || getItemStore(item) === storeFilter;
		return matchesSearch && matchesChannel && matchesStore;
	}

	const filteredProductItems = $derived(productItems.filter(matchesFilters));
	const filteredDraftItems = $derived(draftItems.filter(matchesFilters));
	const filteredCopiedItems = $derived(copiedItems.filter(matchesFilters));

	const activeVisibleItems = $derived(
		activeTab === "Product"
			? filteredProductItems
			: activeTab === "Draft"
				? filteredDraftItems
				: filteredCopiedItems,
	);

	const activeUnfilteredItems = $derived(
		activeTab === "Product" ? productItems : activeTab === "Draft" ? draftItems : copiedItems,
	);

	const tableEmptyMessage = $derived(
		activeUnfilteredItems.length > 0
			? t("ecommerceCopy.noMatchedItems")
			: t("ecommerce.copy.emptyState"),
	);

	// Reset pagination and row selection whenever the toolbar filters change
	$effect(() => {
		searchQuery;
		channelFilter;
		storeFilter;
		productPage = 1;
		draftPage = 1;
		copiedPage = 1;
		selectedIds = [];
	});

	// Clear row selection when switching between tabs
	$effect(() => {
		activeTab;
		selectedIds = [];
	});

	const copyColumns = $derived<DataTableColumn<EcommerceCopyItem>[]>([
		{ id: "name", header: t("ecommerce.copy.colName") },
		{ id: "sourceChannel", header: t("ecommerce.copy.colSource") },
		{ id: "targetChannel", header: t("ecommerce.copy.colTarget") },
		{ id: "price", header: t("ecommerce.copy.colPrice"), align: "right" },
		{ id: "stock", header: t("ecommerce.copy.colStock"), align: "center" },
		{ id: "status", header: t("ecommerce.copy.colStatus"), align: "center" },
		{ id: "actions", header: t("ecommerce.copy.colActions"), align: "right" },
	]);

	function openCopyModal(item: EcommerceCopyItem) {
		selectedCopyProduct = item;
		if (item.direction === "to-ecommerce") {
			const matchedOption = targetStoreOptions.find((opt) => opt.value === item.targetChannel);
			targetChannelChoice = matchedOption ? matchedOption.value : "Shopee (Official Store Jakarta)";
		}
		isCopyModalOpen = true;
	}

	function handleStartCopy() {
		if (!selectedCopyProduct) return;
		const direction = selectedCopyProduct.direction;
		const newItem: EcommerceCopyItem = {
			...selectedCopyProduct,
			id: `cp-draft-${Date.now()}`,
			direction,
			sourceChannel: selectedCopyProduct.sourceChannel,
			targetChannel: direction === "to-system" ? "Catalog Internal" : targetChannelChoice,
			status: "Draft",
			updatedAt: "31/10/2026",
		};
		items = [newItem, ...items];
		isCopyModalOpen = false;
		activeTab = "Draft";
		showToast(
			direction === "to-system"
				? t("ecommerce.copy.copyToSystemSuccess")
				: t("ecommerce.copy.copyToEcommerceSuccess"),
		);
	}

	function handlePublishDraft(id: string) {
		items = items.map((i) => {
			if (i.id === id) {
				return { ...i, status: "Copied", updatedAt: "31/10/2026" };
			}
			return i;
		});
		showToast(t("ecommerce.copy.publishSuccess"));
	}

	function handleDeleteItem(id: string) {
		items = items.filter((i) => i.id !== id);
		showToast(t("ecommerce.copy.deleteSuccess"));
	}

	function handleSyncItem(name: string) {
		showToast(t("ecommerce.copy.syncSuccess", { name }));
	}

	function getSelectedItems(): EcommerceCopyItem[] {
		return activeVisibleItems.filter((item) => selectedIds.includes(item.id));
	}

	function openBulkCopyModal() {
		if (activeVisibleItems.length === 0) return;
		bulkCopyItems = activeVisibleItems;
		bulkTargetChoice = "Shopee (Official Store Jakarta)";
		isBulkCopyModalOpen = true;
	}

	// Bulk edit from the checkbox selection bar
	function openBulkCopySelected() {
		const chosen = getSelectedItems();
		if (chosen.length === 0) return;
		bulkCopyItems = chosen;
		bulkTargetChoice = "Shopee (Official Store Jakarta)";
		isBulkCopyModalOpen = true;
	}

	function handleBulkDeleteSelected(ids: (string | number)[]) {
		if (ids.length === 0) return;
		items = items.filter((item) => !ids.includes(item.id));
		selectedIds = [];
		showToast(t("ecommerce.copy.deleteSuccess"));
	}

	function handleBulkCopy() {
		if (bulkCopyItems.length === 0) return;
		const toSystem = bulkTargetChoice === "catalog-internal";
		const newItems: EcommerceCopyItem[] = bulkCopyItems.map((item, index) => ({
			...item,
			id: `cp-draft-${Date.now()}-${index}`,
			direction: toSystem ? "to-system" : "to-ecommerce",
			targetChannel: toSystem ? "Catalog Internal" : bulkTargetChoice,
			status: "Draft",
			updatedAt: "31/10/2026",
		}));
		items = [...newItems, ...items];
		isBulkCopyModalOpen = false;
		selectedIds = [];
		activeTab = "Draft";
		showToast(t("ecommerceCopy.bulkCopySuccess", { count: newItems.length }));
	}
</script>

<svelte:head>
	<title>{t("ecommerce.copy.title")} | OmniFlow</title>
</svelte:head>

{#snippet commonCell(item: EcommerceCopyItem, column: DataTableColumn<EcommerceCopyItem>)}
	{#if column.id === "name"}
		<div class="flex items-center gap-3">
			<img
				src={item.image}
				alt={item.name}
				class="size-10 rounded-lg object-cover border border-border/70 shrink-0"
			/>
			<div class="min-w-0 max-w-sm">
				<p class="font-medium text-xs text-foreground truncate">{item.name}</p>
				<span class="font-mono text-[10px] text-muted-foreground">
					{item.sku} • {t("ecommerce.copy.variantsCount", { count: item.variantsCount })}
				</span>
			</div>
		</div>
	{:else if column.id === "sourceChannel"}
		<span class="font-medium text-foreground">{item.sourceChannel}</span>
	{:else if column.id === "targetChannel"}
		<span class="inline-flex items-center gap-1 text-primary font-medium">
			<ArrowRightIcon class="size-3 text-muted-foreground" />
			{item.direction === "to-system"
				? t("ecommerce.copy.systemTargetLabel")
				: item.targetChannel}
		</span>
	{:else if column.id === "price"}
		<span class="font-mono font-bold text-foreground">{formatRupiah(item.price)}</span>
	{:else if column.id === "stock"}
		<span class="font-mono">{t("ecommerce.copy.stockUnit", { count: item.stock })}</span>
	{/if}
{/snippet}

{#snippet bulkCopyAction({ selectedCount }: { selectedCount: number })}
	<Button.Root
		type="button"
		size="sm"
		onclick={openBulkCopySelected}
		class="h-8 shrink-0 cursor-pointer gap-1.5 bg-primary px-3 text-xs font-semibold text-white shadow-xs hover:bg-primary/90"
	>
		<CopyIcon class="size-3.5" />
		<span>{t("ecommerceCopy.copyBtn")} ({selectedCount})</span>
	</Button.Root>
{/snippet}

<div class="space-y-6 p-4 sm:p-6 lg:p-8 max-w-9xl mx-auto">
	<!-- Toast Notification -->
	{#if toastMessage}
		<div
			class="fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-xl bg-foreground px-4 py-3 text-xs font-semibold text-background shadow-xl animate-in slide-in-from-bottom-5 duration-200"
		>
			<CheckCircle2Icon class="size-4 text-emerald-400" />
			<span>{toastMessage}</span>
		</div>
	{/if}

	<!-- Header -->
	<div class="pb-2 border-b border-border/60">
		<h1 class="font-heading text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
			<CopyIcon class="size-6 text-primary" />
			<span>{t("ecommerce.copy.title")}</span>
		</h1>
		<p class="text-xs text-muted-foreground mt-0.5 max-w-2xl">
			{t("ecommerce.copy.subtitle")}
		</p>
	</div>

	<!-- Tabs : Product, Draft, Copied -->
	<Tabs.Root bind:value={activeTab} class="space-y-4">
		<Tabs.List class="grid w-full max-w-md grid-cols-3 h-10 p-1 bg-muted/70 rounded-xl">
			<Tabs.Trigger value="Product" class="text-xs font-semibold rounded-lg cursor-pointer">
				{t("ecommerce.copy.tabProduct")} ({productItems.length})
			</Tabs.Trigger>
			<Tabs.Trigger value="Draft" class="text-xs font-semibold rounded-lg cursor-pointer">
				{t("ecommerce.copy.tabDraft")} ({draftItems.length})
			</Tabs.Trigger>
			<Tabs.Trigger value="Copied" class="text-xs font-semibold rounded-lg cursor-pointer">
				{t("ecommerce.copy.tabCopied")} ({copiedItems.length})
			</Tabs.Trigger>
		</Tabs.List>

		<!-- Toolbar Card : Search, Channel Filter, Store Filter, Copy Action -->
		<Card.Root class="border-border/70 shadow-2xs">
			<Card.Content>
				<div class="flex flex-col gap-2.5 sm:flex-row sm:items-center">
					<div class="relative min-w-0 flex-1">
						<SearchIcon
							class="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
						/>
						<Input.Root
							type="text"
							bind:value={searchInput}
							placeholder={t("ecommerceCopy.searchPlaceholder")}
							aria-label={t("ecommerceCopy.searchPlaceholder")}
							onkeydown={(e) => {
								if (e.key === "Enter") {
									e.preventDefault();
									handleSearch();
								}
							}}
							class="h-9 pl-8 pr-8 text-xs"
						/>
						{#if searchInput}
							<button
								type="button"
								onclick={clearSearch}
								aria-label={t("ecommerceCopy.clearSearch")}
								title={t("ecommerceCopy.clearSearch")}
								class="absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer text-muted-foreground hover:text-foreground"
							>
								<XIcon class="size-3.5" />
							</button>
						{/if}
					</div>

					<Button.Root
						type="button"
						size="sm"
						onclick={handleSearch}
						class="h-9 shrink-0 cursor-pointer gap-1.5 text-xs font-semibold"
					>
						<SearchIcon class="size-3.5" />
						<span>{t("common.search")}</span>
					</Button.Root>

					<Select.Root type="single" bind:value={channelFilter} items={channelFilterOptions}>
						<Select.Trigger
							class="h-9 w-full text-xs sm:w-52"
							aria-label={t("ecommerceCopy.filterChannelLabel")}
						>
							<Select.Value />
						</Select.Trigger>
						<Select.Content>
							{#each channelFilterOptions as option (option.value)}
								<Select.Item value={option.value} label={option.label}>
									{option.label}
								</Select.Item>
							{/each}
						</Select.Content>
					</Select.Root>

				</div>
			</Card.Content>
		</Card.Root>

		<!-- TAB 1: PRODUCT TABLE -->
		<Tabs.Content value="Product" class="focus-visible:outline-none">
			<DataTable
				data={filteredProductItems}
				columns={copyColumns}
				bind:page={productPage}
				bind:perPage={productPerPage}
				perPageOptions={[5, 10, 20, 50]}
				showPagination={true}
				showPageSize={true}
				showItemCount={true}
				emptyMessage={tableEmptyMessage}
				selectable={true}
				bind:selectedIds
				bulkActionSnippet={bulkCopyAction}
			>
				{#snippet cell({ item, column })}
					{#if column.id === "status"}
						<Badge variant="outline" class="text-[10px] bg-primary/5 text-primary border-primary/20">
							{t("ecommerce.copy.statusReady")}
						</Badge>
					{:else if column.id === "actions"}
						<Button.Root
							type="button"
							size="xs"
							onclick={() => openCopyModal(item)}
							class="h-7 px-3 text-[11px] font-semibold bg-primary text-white hover:bg-primary/90 cursor-pointer gap-1.5 shadow-2xs"
						>
							{#if item.direction === "to-system"}
								<LayersIcon class="size-3" />
								<span>{t("ecommerce.copy.copyToSystem")}</span>
							{:else}
								<CopyIcon class="size-3" />
								<span>{t("ecommerce.copy.copyToEcommerce")}</span>
							{/if}
						</Button.Root>
					{:else}
						{@render commonCell(item, column)}
					{/if}
				{/snippet}
			</DataTable>
		</Tabs.Content>

		<!-- TAB 2: DRAFT TABLE -->
		<Tabs.Content value="Draft" class="focus-visible:outline-none">
			<DataTable
				data={filteredDraftItems}
				columns={copyColumns}
				bind:page={draftPage}
				bind:perPage={draftPerPage}
				perPageOptions={[5, 10, 20, 50]}
				showPagination={true}
				showPageSize={true}
				showItemCount={true}
				emptyMessage={tableEmptyMessage}
				selectable={true}
				bind:selectedIds
				bulkActionSnippet={bulkCopyAction}
				onBulkDelete={handleBulkDeleteSelected}
			>
				{#snippet cell({ item, column })}
					{#if column.id === "status"}
						<Badge variant="outline" class="text-[10px] bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/30">
							{t("ecommerce.copy.statusDraft")}
						</Badge>
					{:else if column.id === "actions"}
						<div class="flex items-center justify-end gap-1.5">
							<Button.Root
								type="button"
								size="xs"
								onclick={() => handlePublishDraft(item.id)}
								class="h-7 px-2.5 text-[11px] font-semibold bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer gap-1"
							>
								<SendIcon class="size-3" />
								<span>{t("ecommerce.copy.publishDraft")}</span>
							</Button.Root>
							<Button.Root
								type="button"
								variant="ghost"
								size="icon-xs"
								onclick={() => handleDeleteItem(item.id)}
								class="size-7 text-destructive hover:bg-destructive/10 cursor-pointer"
								title={t("common.delete")}
							>
								<Trash2Icon class="size-3.5" />
							</Button.Root>
						</div>
					{:else}
						{@render commonCell(item, column)}
					{/if}
				{/snippet}
			</DataTable>
		</Tabs.Content>

		<!-- TAB 3: COPIED TABLE -->
		<Tabs.Content value="Copied" class="focus-visible:outline-none">
			<DataTable
				data={filteredCopiedItems}
				columns={copyColumns}
				bind:page={copiedPage}
				bind:perPage={copiedPerPage}
				perPageOptions={[5, 10, 20, 50]}
				showPagination={true}
				showPageSize={true}
				showItemCount={true}
				emptyMessage={tableEmptyMessage}
				selectable={true}
				bind:selectedIds
				bulkActionSnippet={bulkCopyAction}
			>
				{#snippet cell({ item, column })}
					{#if column.id === "status"}
						<Badge variant="default" class="text-[10px] bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30 gap-1">
							<CheckCircle2Icon class="size-3" />
							{t("ecommerce.copy.statusCopied")}
						</Badge>
					{:else if column.id === "actions"}
						<Button.Root
							type="button"
							variant="outline"
							size="xs"
							onclick={() => handleSyncItem(item.name)}
							class="h-7 px-2.5 text-[11px] font-medium cursor-pointer gap-1"
						>
							<RefreshCwIcon class="size-3" />
							<span>{t("ecommerce.copy.syncNow")}</span>
						</Button.Root>
					{:else}
						{@render commonCell(item, column)}
					{/if}
				{/snippet}
			</DataTable>
		</Tabs.Content>
	</Tabs.Root>
</div>

<!-- Copy Dialog Modal -->
<Dialog.Root bind:open={isCopyModalOpen}>
	<Dialog.Content class="max-w-md p-6 sm:rounded-2xl">
		{#if selectedCopyProduct}
			<Dialog.Header>
				<Dialog.Title class="font-heading text-lg font-bold flex items-center gap-2">
					{#if isSystemCopy}
						<LayersIcon class="size-5 text-primary" />
						<span>{t("ecommerce.copy.copyModalTitleToSystem")}</span>
					{:else}
						<CopyIcon class="size-5 text-primary" />
						<span>{t("ecommerce.copy.copyModalTitleToEcommerce")}</span>
					{/if}
				</Dialog.Title>
				<Dialog.Description class="text-xs text-muted-foreground">
					{#if isSystemCopy}
						{t("ecommerce.copy.copyModalDescToSystem")}
					{:else}
						{t("ecommerce.copy.copyModalDescToEcommerce")}
					{/if}
				</Dialog.Description>
			</Dialog.Header>

			<div class="space-y-4 my-2 text-xs">
				<div class="p-3 rounded-lg border border-border/70 bg-muted/20 flex items-center gap-3">
					<img
						src={selectedCopyProduct.image}
						alt={selectedCopyProduct.name}
						class="size-11 rounded-lg object-cover border border-border/80 shrink-0"
					/>
					<div class="min-w-0 flex-1">
						<p class="font-semibold text-foreground truncate">{selectedCopyProduct.name}</p>
						<p class="font-mono text-[10px] text-muted-foreground">
							{selectedCopyProduct.sku} • {formatRupiah(selectedCopyProduct.price)}
						</p>
					</div>
				</div>

				{#if isSystemCopy}
					<div>
						<Label class="text-xs font-semibold text-foreground mb-1 block">
							{t("ecommerce.copy.colTarget")}
						</Label>
						<div class="p-3 rounded-lg border border-primary/30 bg-primary/5 flex items-center gap-2.5">
							<LayersIcon class="size-4 text-primary shrink-0" />
							<div class="min-w-0">
								<p class="font-semibold text-foreground">
									{t("ecommerce.copy.systemTargetLabel")}
								</p>
								<p class="text-[10px] text-muted-foreground truncate">
									{selectedCopyProduct.sourceChannel} →
									{t("ecommerce.copy.systemTargetLabel")}
								</p>
							</div>
						</div>
					</div>
				{:else}
					<div>
						<Label class="text-xs font-semibold text-foreground mb-1 block">
							{t("ecommerce.copy.selectTargetStore")}
						</Label>
						<Select.Root
							type="single"
							bind:value={targetChannelChoice}
							items={targetStoreOptions}
						>
							<Select.Trigger class="h-9 w-full text-xs">
								<Select.Value />
							</Select.Trigger>
							<Select.Content>
								{#each targetStoreOptions as option (option.value)}
									<Select.Item value={option.value} label={option.label}>
										{option.label}
									</Select.Item>
								{/each}
							</Select.Content>
						</Select.Root>
					</div>
				{/if}
			</div>

			<Dialog.Footer class="flex flex-row items-center justify-end gap-2 pt-2">
				<Button.Root
					type="button"
					variant="outline"
					size="sm"
					onclick={() => (isCopyModalOpen = false)}
					class="cursor-pointer text-xs h-9"
				>
					{t("common.cancel")}
				</Button.Root>
				<Button.Root
					type="button"
					size="sm"
					onclick={handleStartCopy}
					class="bg-primary text-white hover:bg-primary/90 font-semibold cursor-pointer text-xs h-9 gap-1.5"
				>
					{#if isSystemCopy}
						<LayersIcon class="size-3.5" />
						<span>{t("ecommerce.copy.confirmCopyToSystem")}</span>
					{:else}
						<CopyIcon class="size-3.5" />
						<span>{t("ecommerce.copy.confirmCopyToEcommerce")}</span>
					{/if}
				</Button.Root>
			</Dialog.Footer>
		{/if}
	</Dialog.Content>
</Dialog.Root>

<!-- Bulk Copy Dialog (Toolbar Action) -->
<Dialog.Root bind:open={isBulkCopyModalOpen}>
	<Dialog.Content class="max-w-md p-6 sm:rounded-2xl">
		<Dialog.Header>
			<Dialog.Title class="font-heading text-lg font-bold flex items-center gap-2">
				<CopyIcon class="size-5 text-primary" />
				<span>{t("ecommerceCopy.bulkCopyTitle")}</span>
			</Dialog.Title>
			<Dialog.Description class="text-xs text-muted-foreground">
				{t("ecommerceCopy.bulkCopyDesc", { count: bulkCopyItems.length })}
			</Dialog.Description>
		</Dialog.Header>

		<div class="space-y-4 my-2 text-xs">
			<div
				class="p-3 rounded-lg border border-border/70 bg-muted/20 flex items-center justify-between gap-3"
			>
				<div class="flex items-center gap-2.5 min-w-0">
					<LayersIcon class="size-4 text-primary shrink-0" />
					<div class="min-w-0">
						<p class="font-semibold text-foreground">
							{t("ecommerceCopy.bulkSelectedCount", { count: bulkCopyItems.length })}
						</p>
						<p class="text-[10px] text-muted-foreground truncate">
							{channelFilterLabel}
							{#if storeFilter !== "all"}
								• {storeFilter}
							{/if}
							{#if searchQuery.trim()}
								• "{searchQuery.trim()}"
							{/if}
						</p>
					</div>
				</div>
				<Badge variant="outline" class="text-[10px] shrink-0">
					{t(`ecommerce.copy.tab${activeTab}`)}
				</Badge>
			</div>

			<div>
				<Label class="text-xs font-semibold text-foreground mb-1 block">
					{t("ecommerceCopy.bulkSelectTarget")}
				</Label>
				<Select.Root type="single" bind:value={bulkTargetChoice} items={bulkTargetOptions}>
					<Select.Trigger class="h-9 w-full text-xs">
						<Select.Value />
					</Select.Trigger>
					<Select.Content>
						{#each bulkTargetOptions as option (option.value)}
							<Select.Item value={option.value} label={option.label}>
								{option.label}
							</Select.Item>
						{/each}
					</Select.Content>
				</Select.Root>
			</div>
		</div>

		<Dialog.Footer class="flex flex-row items-center justify-end gap-2 pt-2">
			<Button.Root
				type="button"
				variant="outline"
				size="sm"
				onclick={() => (isBulkCopyModalOpen = false)}
				class="cursor-pointer text-xs h-9"
			>
				{t("common.cancel")}
			</Button.Root>
			<Button.Root
				type="button"
				size="sm"
				onclick={handleBulkCopy}
				disabled={bulkCopyItems.length === 0}
				class="bg-primary text-white hover:bg-primary/90 font-semibold cursor-pointer text-xs h-9 gap-1.5"
			>
				<CopyIcon class="size-3.5" />
				<span>{t("ecommerceCopy.bulkConfirm")}</span>
			</Button.Root>
		</Dialog.Footer>
	</Dialog.Content>
</Dialog.Root>


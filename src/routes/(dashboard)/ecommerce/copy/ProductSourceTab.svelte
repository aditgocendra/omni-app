<script lang="ts">
  import { untrack } from 'svelte';
  import * as Button from '#lib/components/ui/button/index.ts';
  import { DataTable, type DataTableColumn } from '#lib/components/ui/data-table/index.ts';
  import { Input } from '#lib/components/ui/input/index.ts';
  import * as Select from '#lib/components/ui/select/index.ts';
  import type {
    CopyChannel,
    Pagination,
    SourceOption,
    SourceProductItem,
    SourceProductListResponse,
  } from '#lib/types/product-copy.ts';
  import {
    buildSourceProductsQuery,
    channelBadgeLabel,
    EMPTY_PAGINATION,
    formatPriceRange,
    isRecord,
    optionKey,
    pickDefaultSourceKey,
    toCopySelectionItems,
    type CopySelectionItem,
  } from './source-tab-utils.ts';

  type OpenCopyPayload = {
    sourceType: CopyChannel;
    sourceStoreId: string | null;
    items: CopySelectionItem[];
  };

  type Props = {
    sources: SourceOption[];
    initialData: SourceProductListResponse | null;
    onOpenCopy: (payload: OpenCopyPayload) => void;
  };

  let { sources, initialData, onOpenCopy }: Props = $props();

  const columns: DataTableColumn<SourceProductItem>[] = [
    { id: 'product', header: 'Produk' },
    { id: 'price', header: 'Harga' },
    { id: 'stock', header: 'Stok' },
    { id: 'actions', header: 'Aksi', align: 'right' },
  ];

  let selectedSourceKey: string = $state(untrack(() => pickDefaultSourceKey(sources)));
  let items: SourceProductItem[] = $state(untrack(() => initialData?.items ?? []));
  let pagination: Pagination = $state(
    untrack(() => initialData?.pagination ?? EMPTY_PAGINATION),
  );
  let currentPage: number = $state(untrack(() => initialData?.pagination.page ?? 1));
  let pageSize: number = $state(
    untrack(() => initialData?.pagination.limit ?? EMPTY_PAGINATION.limit),
  );
  let searchInput: string = $state('');
  let activeSearch: string = $state('');
  let selectedIds: (string | number)[] = $state([]);
  let loading: boolean = $state(false);
  let errorMessage: string | null = $state(null);

  let activeSource = $derived(
    sources.find((option) => optionKey(option) === selectedSourceKey) ?? null,
  );
  let selectedItems = $derived(items.filter((item) => selectedIds.includes(item.id)));
  let emptyMessage = $derived(
    activeSearch === ''
      ? 'Belum ada produk pada sumber ini.'
      : `Tidak ada produk yang cocok dengan pencarian "${activeSearch}".`,
  );
  const sourceOptions = $derived(
    sources.map((option) => ({
      value: optionKey(option),
      label: channelBadgeLabel(option),
    })),
  );
  function isUnknownArray(value: unknown): value is unknown[] {
    return Array.isArray(value);
  }

  function isSourceProductItem(value: unknown): value is SourceProductItem {
    return (
      isRecord(value) &&
      typeof value.id === 'string' &&
      typeof value.name === 'string' &&
      (value.sku === null || typeof value.sku === 'string')
    );
  }

  function isPagination(value: unknown): value is Pagination {
    return (
      isRecord(value) &&
      typeof value.page === 'number' &&
      typeof value.limit === 'number' &&
      typeof value.total === 'number'
    );
  }

  function isSourceProductListResponse(value: unknown): value is SourceProductListResponse {
    if (!isRecord(value)) return false;
    const rawItems = value.items;
    if (!isUnknownArray(rawItems)) return false;
    if (!rawItems.every((entry) => isSourceProductItem(entry))) return false;
    return isPagination(value.pagination);
  }

  let isInitialQuery = true;
  let lastSourceKey = '';
  let lastSearch = '';
  let lastPage = 1;
  let lastPageSize = 10;
  let requestCounter = 0;

  async function fetchProducts(
    source: SourceOption,
    search: string,
    page: number,
    limit: number,
  ): Promise<void> {
    const requestId = ++requestCounter;
    loading = true;
    errorMessage = null;
    selectedIds = [];
    try {
      const query = buildSourceProductsQuery(source, search, page, limit);
      const response = await fetch(`/api/product-copies/source-products?${query}`);
      const payload: unknown = await response.json().catch(() => null);
      if (requestId !== requestCounter) return;
      const fallbackMessage = 'Gagal memuat produk sumber.';
      const returnedMessage =
        isRecord(payload) && typeof payload.message === 'string' && payload.message.trim() !== ''
          ? payload.message
          : fallbackMessage;
      if (!response.ok || !isRecord(payload) || payload.success !== true) {
        errorMessage = returnedMessage;
        return;
      }
      const data = payload.data;
      if (!isSourceProductListResponse(data)) {
        errorMessage = returnedMessage;
        return;
      }
      items = data.items;
      pagination = data.pagination;
    } catch (error) {
      if (requestId !== requestCounter) return;
      errorMessage =
        error instanceof Error && error.message.trim() !== ''
          ? error.message
          : 'Gagal memuat produk sumber.';
    } finally {
      if (requestId === requestCounter) loading = false;
    }
  }

  $effect(() => {
    const sourceKey = selectedSourceKey;
    const search = activeSearch;
    const page = currentPage;
    const limit = pageSize;

    if (isInitialQuery) {
      isInitialQuery = false;
      lastSourceKey = sourceKey;
      lastSearch = search;
      lastPage = page;
      lastPageSize = limit;
      return;
    }

    if (
      sourceKey === lastSourceKey &&
      search === lastSearch &&
      page === lastPage &&
      limit === lastPageSize
    ) {
      return;
    }

    lastSourceKey = sourceKey;
    lastSearch = search;
    lastPage = page;
    lastPageSize = limit;
    selectedIds = [];

    const source = sources.find((option) => optionKey(option) === sourceKey) ?? null;
    if (!source) return;
    void fetchProducts(source, search, page, limit);
  });

  function handleSourceChange(value: string | undefined) {
    if (!value || value === selectedSourceKey) return;
    selectedSourceKey = value;
    searchInput = '';
    activeSearch = '';
    selectedIds = [];
    currentPage = 1;
  }

  function handleSearchSubmit(event: SubmitEvent) {
    event.preventDefault();
    const nextSearch = searchInput.trim();
    const isSameQuery = nextSearch === activeSearch && currentPage === 1;
    selectedIds = [];
    activeSearch = nextSearch;
    currentPage = 1;
    if (!isSameQuery) return;
    const source = activeSource;
    if (source) void fetchProducts(source, activeSearch, 1, pageSize);
  }

  function handleClearSearch() {
    searchInput = '';
    activeSearch = '';
    selectedIds = [];
    currentPage = 1;
  }

  function openSingleCopy(item: SourceProductItem) {
    const source = activeSource;
    if (!source) return;
    onOpenCopy({
      sourceType: source.channel,
      sourceStoreId: source.storeId ?? null,
      items: toCopySelectionItems([item], source),
    });
  }

  function openBulkCopy() {
    const source = activeSource;
    const selection = selectedItems;
    if (!source || selection.length === 0) return;
    onOpenCopy({
      sourceType: source.channel,
      sourceStoreId: source.storeId ?? null,
      items: toCopySelectionItems(selection, source),
    });
  }
</script>

<div class="space-y-4">
  <div
    class="flex flex-col gap-4 rounded-xl border bg-card p-4 md:flex-row md:items-end md:justify-between"
  >
    <div class="flex flex-1 flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
      <div class="flex min-w-56 flex-col gap-1.5">
        <Select.Root
          type="single"
          value={selectedSourceKey}
          onValueChange={handleSourceChange}
          items={sourceOptions}
        >
          <Select.Trigger class="h-9 w-full text-sm" disabled={loading}>
            <Select.Value placeholder="Pilih sumber produk" />
          </Select.Trigger>
          <Select.Content>
            {#each sourceOptions as option (option.value)}
              <Select.Item value={option.value} label={option.label}>
                {option.label}
              </Select.Item>
            {/each}
          </Select.Content>
        </Select.Root>
      </div>

      <form
        class="flex flex-1 flex-col gap-2 sm:flex-row sm:items-end"
        onsubmit={handleSearchSubmit}
      >
        <div class="flex flex-1 flex-col gap-1.5">
          <Input
            type="search"
            placeholder="Cari nama produk atau SKU..."
            bind:value={searchInput}
          />
        </div>
        <div class="flex items-center gap-2">
          <Button.Root
            type="submit"
            variant="secondary"
            class="h-9 px-4 text-sm font-medium"
            disabled={loading || !activeSource}
          >
            Cari
          </Button.Root>
          <Button.Root
            type="button"
            variant="outline"
            class="h-9 px-4 text-sm font-medium"
            disabled={loading || (searchInput === '' && activeSearch === '')}
            onclick={handleClearSearch}
          >
            Reset
          </Button.Root>
        </div>
      </form>
    </div>

    <Button.Root
      type="button"
      class="h-9 shrink-0 px-4 text-sm font-medium"
      disabled={loading || !activeSource || selectedItems.length === 0}
      onclick={openBulkCopy}
    >
      Copy Selected ({selectedItems.length})
    </Button.Root>
  </div>

  {#if errorMessage}
    <div
      role="alert"
      class="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive"
    >
      {errorMessage}
    </div>
  {/if}

  <DataTable
    data={items}
    {columns}
    totalCount={pagination.total}
    manualPagination={true}
    loading={loading}
    bind:page={currentPage}
    bind:perPage={pageSize}
    perPageOptions={[10, 20, 50]}
    selectable={true}
    bind:selectedIds
    emptyMessage={emptyMessage}
  >
    {#snippet cell({
      item,
      column,
    }: {
      item: SourceProductItem;
      column: DataTableColumn<SourceProductItem>;
    })}
      {#if column.id === 'product'}
        <div class="flex items-center gap-3">
          {#if item.thumbnailUrl}
            <img
              src={item.thumbnailUrl}
              alt={item.name}
              class="h-11 w-11 shrink-0 rounded-md border object-cover"
              loading="lazy"
            />
          {:else}
            <div
              class="flex h-11 w-11 shrink-0 items-center justify-center rounded-md border bg-muted text-[10px] font-medium text-muted-foreground"
            >
              No img
            </div>
          {/if}
          <div class="min-w-0 space-y-0.5">
            <p class="truncate font-medium">{item.name}</p>
            <p class="text-xs text-muted-foreground">SKU: {item.sku ?? '-'}</p>
            {#if item.variantCount > 1}
              <p class="text-xs text-muted-foreground">{item.variantCount} varian</p>
            {/if}
          </div>
        </div>
      {:else if column.id === 'price'}
        <span class="whitespace-nowrap font-medium">
          {formatPriceRange(item.priceMin, item.priceMax)}
        </span>
      {:else if column.id === 'stock'}
        <span class="whitespace-nowrap">{item.stockTotal}</span>
      {:else if column.id === 'actions'}
        <Button.Root
          type="button"
          size="sm"
          class="h-8 px-3 text-xs font-medium"
          disabled={loading || !activeSource}
          onclick={() => openSingleCopy(item)}
        >
          Copy
        </Button.Root>
      {/if}
    {/snippet}
  </DataTable>
</div>

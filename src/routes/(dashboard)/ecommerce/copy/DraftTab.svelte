<script lang="ts">
  import { untrack } from 'svelte';
  import PackageIcon from '@lucide/svelte/icons/package';
  import * as Button from '$lib/components/ui/button/index.js';
  import { DataTable, type DataTableColumn } from '$lib/components/ui/data-table/index.js';
  import { Input } from '$lib/components/ui/input/index.js';
  import * as DropdownMenu from "$lib/components/ui/dropdown-menu/index.js";
  import * as Select from '$lib/components/ui/select/index.js';
	import { buttonVariants } from "$lib/components/ui/button/index.js";
  import type {
    CopyDraftStatus,
    DeleteDraftsResponse,
    DraftItem,
    DraftListResponse,
    Pagination,
    PublishDraftsResponse,
    SourceOption,
  } from '#lib/types/product-copy.ts';
  import {
    buildDraftsQuery,
    formatIdrPrice,
    isUnsupportedTargetChannel,
    resolveSideLabel,
    type DraftToastOptions,
	buildStoreNameMap
} from './draft-tab-utils.ts';
  import { EMPTY_PAGINATION, isRecord } from './source-tab-utils.ts';
  // import { EllipsisVerticalIcon, EyeIcon, Trash2Icon, SendIcon } from 'lucide-svelte';
  import { goto } from '$app/navigation';

  import EllipsisVerticalIcon from "@lucide/svelte/icons/ellipsis-vertical";
  import EyeIcon from "@lucide/svelte/icons/eye";	
  import Trash2Icon from "@lucide/svelte/icons/trash-2";
  import ArrowRightLeftIcon from "@lucide/svelte/icons/arrow-right-left";

  type StatusFilter = 'ALL' | CopyDraftStatus;

  type ApiResult<T> =
    | { success: true; data: T }
    | { success: false; message: string };

  type Props = {
    sources: SourceOption[];
    initialData: DraftListResponse | null;
    onPublished: () => void;
    onToast: (message: string, opts?: DraftToastOptions) => void;
  };

  let { sources, initialData, onPublished, onToast }: Props = $props();

  let items = $state<DraftItem[]>(untrack(() => initialData?.items ?? []));
  let pagination = $state<Pagination>(
    untrack(() => ({ ...(initialData?.pagination ?? EMPTY_PAGINATION) })),
  );
  let currentPage: number = $state(untrack(() => initialData?.pagination.page ?? 1));
  let pageSize: number = $state(
    untrack(() => initialData?.pagination.limit ?? EMPTY_PAGINATION.limit),
  );
  let statusFilter = $state<StatusFilter>('ALL');
  let searchInput = $state('');
  let searchQuery = $state('');
  let selectedIds = $state<(string | number)[]>([]);
  let loading = $state(false);
  let publishingId = $state<string | null>(null);
  let deleting = $state(false);
  let errorMessage = $state<string | null>(null);

  const statusFilterItems = [
    { value: 'ALL', label: 'All' },
    { value: 'READY', label: 'Ready' },
    { value: 'INCOMPLETE', label: 'Incomplete' },
  ];

  const draftColumns: DataTableColumn<DraftItem>[] = [
    { id: 'title', header: 'Produk' },
    { id: 'direction', header: 'Arah' },
    { id: 'status', header: 'Status' },
    { id: 'price', header: 'Harga & Berat' },
    { id: 'actions', header: 'Aksi', align: 'right' },
  ];

  const busyDraftId = $derived(publishingId);
  const bulkDeleting = $derived(deleting);
  const storeNameMap = $derived(buildStoreNameMap(sources));

  function extractErrorMessage(payload: unknown, fallback: string): string {
    if (isRecord(payload) && typeof payload.message === 'string') {
      const message = payload.message.trim();
      if (message.length > 0) return message;
    }
    return fallback;
  }

  async function requestApi<T>(input: string, init?: RequestInit): Promise<ApiResult<T>> {
    try {
      const response = await fetch(input, init);
      let payload: unknown = null;
      try {
        payload = await response.json();
      } catch {
        payload = null;
      }

      if (response.ok === false || response.status >= 400) {
        return {
          success: false,
          message: extractErrorMessage(payload, `Permintaan gagal (HTTP ${response.status}).`),
        };
      }

      if (
        isRecord(payload) &&
        payload.success === true &&
        'data' in payload &&
        payload.data !== undefined
      ) {
        return { success: true, data: payload.data as T };
      }

      return {
        success: false,
        message: extractErrorMessage(payload, 'Respons server tidak valid.'),
      };
    } catch (error) {
      return {
        success: false,
        message:
          error instanceof Error && error.message.length > 0
            ? error.message
            : 'Tidak dapat terhubung ke server.',
      };
    }
  }

  let isInitialQuery = true;
  let lastStatusFilter: StatusFilter = 'ALL';
  let lastSearch = '';
  let lastPage = 1;
  let lastPageSize = EMPTY_PAGINATION.limit;
  let requestCounter = 0;

  async function fetchDrafts(page: number, limit: number): Promise<void> {
    const requestId = ++requestCounter;
    loading = true;
    errorMessage = null;
    try {
      const query = buildDraftsQuery({
        page,
        limit,
        status: statusFilter,
        search: searchQuery,
      });
      const result = await requestApi<DraftListResponse>(`/api/product-copies/drafts?${query}`, {
        method: 'GET',
      });
      if (requestId !== requestCounter) return;
      if (!result.success) {
        errorMessage = result.message;
        return;
      }
      items = result.data.items;
      pagination = result.data.pagination;
      const visibleIds = new Set(items.map((item) => item.id));
      selectedIds = selectedIds.filter((id) => visibleIds.has(String(id)));
    } finally {
      if (requestId === requestCounter) loading = false;
    }
  }

  $effect(() => {
    const status = statusFilter;
    const search = searchQuery;
    const page = currentPage;
    const limit = pageSize;

    if (isInitialQuery) {
      isInitialQuery = false;
      lastStatusFilter = status;
      lastSearch = search;
      lastPage = page;
      lastPageSize = limit;
      return;
    }

    if (
      status === lastStatusFilter &&
      search === lastSearch &&
      page === lastPage &&
      limit === lastPageSize
    ) {
      return;
    }

    lastStatusFilter = status;
    lastSearch = search;
    lastPage = page;
    lastPageSize = limit;
    selectedIds = [];
    void fetchDrafts(page, limit);
  });

  function syncPageState(page: number): void {
    currentPage = page;
    lastPage = page;
    lastPageSize = pageSize;
    lastStatusFilter = statusFilter;
    lastSearch = searchQuery;
  }

  export async function refresh(resetPage = false): Promise<void> {
    const targetPage = resetPage ? 1 : currentPage;
    syncPageState(targetPage);
    await fetchDrafts(targetPage, pageSize);
  }

  function resolvePublishFailureMessage(data: PublishDraftsResponse, draftId: string): string {
    const failedItem =
      data.items.find((item) => item.draftId === draftId && item.errorMessage !== null) ??
      data.items.find((item) => item.errorMessage !== null);
    const message = failedItem?.errorMessage?.trim();
    return message !== undefined && message.length > 0 ? message : 'Draft gagal dipublikasikan.';
  }

  async function handlePublish(draft: DraftItem): Promise<void> {
    if (publishingId !== null) return;
    publishingId = draft.id;
    errorMessage = null;
    try {
      const result = await requestApi<PublishDraftsResponse>('/api/product-copies/drafts/publish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ draftIds: [draft.id], conflictPolicy: 'FAIL' }),
      });

      if (!result.success) {
        errorMessage = result.message;
        onToast(result.message, {
          href: `/ecommerce/copy/drafts/${draft.id}`,
          label: 'Adjust Attributes',
          tone: 'error',
        });
        return;
      }

      if (result.data.failed > 0) {
        const message = resolvePublishFailureMessage(result.data, draft.id);
        errorMessage = message;
        onToast(message, {
          href: `/ecommerce/copy/drafts/${draft.id}`,
          label: 'Adjust Attributes',
          tone: 'error',
        });
        onPublished();
        return;
      }

      onToast('Draft berhasil dipublikasikan.', { tone: 'success' });
      onPublished();
      const remainingOnPage = items.filter((item) => item.id !== draft.id).length;
      const nextPage = currentPage > 1 && remainingOnPage === 0 ? currentPage - 1 : currentPage;
      syncPageState(nextPage);
      await fetchDrafts(nextPage, pageSize);
    } finally {
      publishingId = null;
    }
  }

  async function deleteByIds(ids: string[]): Promise<void> {
    if (ids.length === 0 || deleting) return;
    const confirmed = window.confirm(`Hapus ${ids.length} draft terpilih?`);
    if (!confirmed) return;

    deleting = true;
    errorMessage = null;
    try {
      const result = await requestApi<DeleteDraftsResponse>('/api/product-copies/drafts', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids }),
      });

      if (!result.success) {
        errorMessage = result.message;
        onToast(result.message, { tone: 'error' });
        return;
      }

      const { deletedCount } = result.data;
      const removedIds = new Set(ids);
      const remainingOnPage = items.filter((item) => !removedIds.has(item.id)).length;
      const nextPage = currentPage > 1 && remainingOnPage === 0 ? currentPage - 1 : currentPage;

      selectedIds = [];
      onToast(`${deletedCount} draft berhasil dihapus.`, { tone: 'success' });
      syncPageState(nextPage);
      await fetchDrafts(nextPage, pageSize);
    } finally {
      deleting = false;
    }
  }

  function handleSearchSubmit(event: SubmitEvent): void {
    event.preventDefault();
    const nextSearch = searchInput.trim();
    const isSameQuery = nextSearch === searchQuery && currentPage === 1;
    selectedIds = [];
    searchQuery = nextSearch;
    currentPage = 1;
    if (!isSameQuery) return;
    void fetchDrafts(1, pageSize);
  }

  function handleClearSearch(): void {
    searchInput = '';
    const isSameQuery = searchQuery === '' && currentPage === 1;
    selectedIds = [];
    searchQuery = '';
    currentPage = 1;
    if (!isSameQuery) return;
    void fetchDrafts(1, pageSize);
  }

  function handleStatusChange(nextStatus: string): void {
    if (nextStatus !== 'ALL' && nextStatus !== 'READY' && nextStatus !== 'INCOMPLETE') return;
    const isSameQuery = nextStatus === statusFilter && currentPage === 1;
    statusFilter = nextStatus;
    selectedIds = [];
    currentPage = 1;
    if (!isSameQuery) return;
    void fetchDrafts(1, pageSize);
  }

  function handleBulkDelete(ids: (string | number)[]): void {
    void deleteByIds(ids.map((id) => String(id)));
  }
</script>

<div class="space-y-4">
  <div class="rounded-xl border bg-card p-4">
    <div class="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
      <div class="flex flex-1 flex-col gap-3 sm:flex-row sm:items-center">
        <div class="flex items-center gap-2">
        
          <Select.Root
            type="single"
            bind:value={() => statusFilter, (value) => {
              if (value) handleStatusChange(value);
            }}
            items={statusFilterItems}
          >
            <Select.Trigger id="draft-status-filter" class="h-9 w-36" disabled={loading}>
              <Select.Value placeholder="Status" />
            </Select.Trigger>
            <Select.Content>
              {#each statusFilterItems as opt (opt.value)}
                <Select.Item value={opt.value} label={opt.label}>
                  {opt.label}
                </Select.Item>
              {/each}
            </Select.Content>
          </Select.Root>
        </div>

        <form class="flex flex-1 flex-wrap items-center gap-2" onsubmit={handleSearchSubmit}>
          <Input
            type="search"
            class="h-9 min-w-0 flex-1"
            placeholder="Cari draft..."
            aria-label="Cari draft"
            bind:value={searchInput}
            disabled={loading}
          />
          <Button.Root type="submit" variant="outline" size="lg" class="px-3" disabled={loading}>
            Cari
          </Button.Root>
          <Button.Root
            type="button"
            variant="outline"
            size="lg"
            class="px-3"
            onclick={handleClearSearch}
            disabled={loading}
          >
            Reset
          </Button.Root>
        </form>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <Button.Root
          type="button"
          variant="outline"
          size="lg"
          class="px-3"
          onclick={() => {
            void refresh();
          }}
          disabled={loading}
        >
          Refresh
        </Button.Root>
      </div>
    </div>
  </div>

  {#if errorMessage}
    <div
      role="alert"
      class="rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive"
    >
      {errorMessage}
    </div>
  {/if}

  <DataTable
    data={items}
    columns={draftColumns}
    loading={loading}
    manualPagination={true}
    totalCount={pagination.total}
    bind:page={currentPage}
    bind:perPage={pageSize}
    perPageOptions={[10, 20, 50]}
    emptyMessage="Belum ada draft."
    emptyIcon={PackageIcon}
    selectable
    bind:selectedIds
    onBulkDelete={handleBulkDelete}
    selectedLabel="draft terpilih"
    deselectLabel="Batalkan pilihan"
    deleteLabel="Delete Selected"
  >
    {#snippet cell({
      item,
      column,
    }: {
      item: DraftItem;
      column: DataTableColumn<DraftItem>;
    })}
      {#if column.id === 'title'}
        <div class="flex items-center gap-3">
          {#if item.thumbnailUrl}
            <img
              src={item.thumbnailUrl}
              alt={item.title}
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
          <div class="min-w-0">
            <p class="truncate font-medium text-foreground">{item.title}</p>
            <p class="text-xs text-muted-foreground">SKU: {item.sku ?? '-'}</p>
          </div>
        </div>
      {:else if column.id === 'direction'}
        <span class="inline-flex items-center gap-1.5 whitespace-nowrap">
          <span>{resolveSideLabel(item.sourceType, item.sourceStoreId, item.sourceWarehouseId, storeNameMap)}</span>
          <span aria-hidden="true" class="text-muted-foreground">→</span>
          <span>{resolveSideLabel(item.targetChannel, item.targetStoreId, item.targetWarehouseId, storeNameMap)}</span>
        </span>
      {:else if column.id === 'status'}
           <span
						class={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold 
              ${item.status === "READY" 
                ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" 
                : "bg-amber-500/10 text-amber-600 dark:text-amber-400"}`
              }
					>
						<span class="size-1.5 rounded-full bg-emerald-500"
						></span>
						{item.status}
					</span>
      {:else if column.id === 'price'}
        <p class="font-medium text-foreground">{formatIdrPrice(item.price)}</p>
        <p class="text-xs text-muted-foreground">
          {item.weightGram !== null && item.weightGram > 0 ? item.weightGram + ' g' : 'Berat belum diisi'}
          {#if item.targetChannel === 'SHOPEE' && item.weightGram !== null && item.weightGram > 0}
            <span>· ≈ {(item.weightGram / 1000).toFixed(2)} kg</span>
          {/if}
        </p>
        {#if item.variants.length > 0}
          <p class="text-xs text-muted-foreground">{item.variants.length} varian</p>
        {/if}
      {:else if column.id === 'actions'}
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
							onclick={() => goto(`/ecommerce/copy/drafts/${item.id}`)}
							class="flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-1.5 text-xs hover:bg-muted"
						>
							<EyeIcon class="size-3.5 text-muted-foreground" />
							<span>Adjust Attributes</span>
						</DropdownMenu.Item>

            <DropdownMenu.Item							
              disabled={isUnsupportedTargetChannel(item.targetChannel)}
              onclick={() => handlePublish}
              class={`flex items-center gap-2 rounded-md px-2.5 py-1.5 text-xs ${
                isUnsupportedTargetChannel(item.targetChannel)
                  ? 'cursor-not-allowed opacity-50 pointer-events-none'
                  : 'cursor-pointer hover:bg-muted'
              }`}
            >
							<ArrowRightLeftIcon class="size-3.5 text-muted-foreground" />
							<span>Publish</span>
						</DropdownMenu.Item>

            
            <DropdownMenu.Item							
              disabled={busyDraftId !== null || bulkDeleting || item.status !== 'READY'}
              onclick={() => deleteByIds([item.id])}
              class={`flex items-center gap-2 rounded-md px-2.5 py-1.5 text-xs ${
                busyDraftId !== null || bulkDeleting || item.status !== 'READY'
                  ? 'cursor-not-allowed opacity-50 pointer-events-none'
                  : 'cursor-pointer hover:bg-muted'
              }`}
            >
							<Trash2Icon class="size-3.5 text-muted-foreground" />
							<span>Delete</span>
						</DropdownMenu.Item>
					
					</DropdownMenu.Content>
				</DropdownMenu.Root>
      	
       
      {/if}
    {/snippet}
  </DataTable>
</div>

<script lang="ts">
	import { untrack } from 'svelte';
	import ArrowRightLeftIcon from '@lucide/svelte/icons/arrow-right-left';
	import * as Button from '$lib/components/ui/button/index.js';
	import { DataTable, type DataTableColumn } from '$lib/components/ui/data-table/index.js';
	import { Input } from '$lib/components/ui/input/index.js';
	import { Label } from '$lib/components/ui/label/index.js';
	import * as Select from '$lib/components/ui/select/index.js';
	import type {
		CopiedItem,
		CopiedListResponse,
		CopyItemStatus,
		Pagination,
	} from '#lib/types/product-copy.ts';
	import type { DraftToastOptions } from './draft-tab-utils.ts';
	import { buildCopiedQuery, copiedStatusClass, isCopyItemStatus } from './copied-tab-utils.ts';
	import { EMPTY_PAGINATION, isRecord } from './source-tab-utils.ts';

	type Props = {
		initialData: CopiedListResponse | null;
		onToast: (message: string, opts?: DraftToastOptions) => void;
	};

	let { initialData, onToast }: Props = $props();

	type StatusFilter = 'ALL' | CopyItemStatus;

	let items = $state<CopiedItem[]>(untrack(() => initialData?.items ?? []));
	let pagination = $state<Pagination>(
		untrack(() => ({ ...(initialData?.pagination ?? EMPTY_PAGINATION) })),
	);
	let currentPage = $state(untrack(() => initialData?.pagination.page ?? 1));
	let pageSize = $state(untrack(() => initialData?.pagination.limit ?? EMPTY_PAGINATION.limit));
	let searchInput = $state('');
	let searchQuery = $state('');
	let statusFilter = $state<StatusFilter>('ALL');
	let loading = $state(false);
	let retryingId = $state<string | null>(null);
	let errorMessage = $state<string | null>(null);

	const statusFilterItems = [
		{ value: 'ALL', label: 'Semua status' },
		{ value: 'QUEUED', label: 'Queued' },
		{ value: 'PROCESSING', label: 'Processing' },
		{ value: 'SUCCESS', label: 'Success' },
		{ value: 'FAILED', label: 'Failed' },
	];

	const copiedColumns: DataTableColumn<CopiedItem>[] = [
		{ id: 'product', header: 'Produk' },
		{ id: 'direction', header: 'Arah' },
		{ id: 'status', header: 'Status' },
		{ id: 'attempts', header: 'Attempts', align: 'center' },
		{ id: 'note', header: 'Keterangan' },
		{ id: 'actions', header: 'Aksi', align: 'right' },
	];

	let isInitialQuery = true;
	let lastStatusFilter: StatusFilter = 'ALL';
	let lastSearch = '';
	let lastPage = 1;
	let lastPageSize = EMPTY_PAGINATION.limit;
	let requestCounter = 0;

	async function fetchCopied(page: number, limit: number): Promise<void> {
		const requestId = ++requestCounter;
		loading = true;
		errorMessage = null;
		try {
			const query = buildCopiedQuery({
				page,
				limit,
				status: statusFilter,
				search: searchQuery,
			});
			const response = await fetch(`/api/product-copies/copied?${query}`, {
				headers: { accept: 'application/json' },
			});
			const payload: unknown = await response.json().catch(() => null);
			if (requestId !== requestCounter) return;
			if (!response.ok || !isRecord(payload) || payload.success !== true) {
				const message =
					isRecord(payload) && typeof payload.message === 'string'
						? payload.message
						: 'Gagal memuat daftar produk tersalin.';
				errorMessage = message;
				onToast(message, { tone: 'error' });
				return;
			}
			const data = payload.data;
			if (!isRecord(data) || !Array.isArray(data.items) || !isRecord(data.pagination)) {
				const message = 'Respons daftar produk tersalin tidak valid.';
				errorMessage = message;
				onToast(message, { tone: 'error' });
				return;
			}
			const rawItems: unknown[] = data.items;
			items = rawItems.filter(
				(item): item is CopiedItem => isRecord(item) && typeof item.id === 'string',
			);
			pagination = data.pagination as unknown as Pagination;
		} catch (error) {
			if (requestId !== requestCounter) return;
			const message =
				error instanceof Error ? error.message : 'Gagal memuat daftar produk tersalin.';
			errorMessage = message;
			onToast(message, { tone: 'error' });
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
		void fetchCopied(page, limit);
	});

	function syncPageState(page: number): void {
		currentPage = page;
		lastPage = page;
		lastPageSize = pageSize;
		lastStatusFilter = statusFilter;
		lastSearch = searchQuery;
	}

	async function handleRetry(item: CopiedItem): Promise<void> {
		if (retryingId !== null) return;
		retryingId = item.id;
		errorMessage = null;
		let failureMessage: string | null = null;
		try {
			const response = await fetch(
				`/api/product-copies/copied/${encodeURIComponent(item.id)}/retry`,
				{
					method: 'POST',
					headers: { 'content-type': 'application/json', accept: 'application/json' },
					body: JSON.stringify({ conflictPolicy: 'FAIL' }),
				},
			);
			const payload: unknown = await response.json().catch(() => null);
			const data = isRecord(payload) && isRecord(payload.data) ? payload.data : null;
			const failed =
				!response.ok ||
				!isRecord(payload) ||
				payload.success !== true ||
				data?.status === 'FAILED';
			if (failed) {
				failureMessage =
					(isRecord(payload) && typeof payload.message === 'string'
						? payload.message
						: null) ??
					(data && typeof data.errorMessage === 'string' ? data.errorMessage : null) ??
					'Gagal mengulang proses copy.';
			}
		} catch (error) {
			failureMessage =
				error instanceof Error ? error.message : 'Gagal mengulang proses copy.';
		} finally {
			retryingId = null;
		}
		await fetchCopied(currentPage, pageSize);
		if (failureMessage !== null) {
			errorMessage = failureMessage;
			const opts: DraftToastOptions = { tone: 'error' };
			if (item.draftId) {
				opts.href = '/ecommerce/copy/drafts/' + item.draftId;
				opts.label = 'Adjust Attributes';
			}
			onToast(failureMessage, opts);
		} else {
			onToast('Proses copy berhasil diulang.', { tone: 'success' });
		}
	}

	function handleSearchSubmit(event: SubmitEvent): void {
		event.preventDefault();
		const nextSearch = searchInput.trim();
		const isSameQuery = nextSearch === searchQuery && currentPage === 1;
		searchQuery = nextSearch;
		currentPage = 1;
		if (!isSameQuery) return;
		void fetchCopied(1, pageSize);
	}

	function handleClearSearch(): void {
		searchInput = '';
		const isSameQuery = searchQuery === '' && currentPage === 1;
		searchQuery = '';
		currentPage = 1;
		if (!isSameQuery) return;
		void fetchCopied(1, pageSize);
	}

	function handleStatusChange(nextStatus: string): void {
		const nextFilter: StatusFilter = isCopyItemStatus(nextStatus) ? nextStatus : 'ALL';
		const isSameQuery = nextFilter === statusFilter && currentPage === 1;
		statusFilter = nextFilter;
		currentPage = 1;
		if (!isSameQuery) return;
		void fetchCopied(1, pageSize);
	}

	export async function refresh(resetPage = false): Promise<void> {
		const targetPage = resetPage ? 1 : currentPage;
		syncPageState(targetPage);
		await fetchCopied(targetPage, pageSize);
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
						<Select.Trigger id="copied-status-filter" class="h-9 w-40" disabled={loading}>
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
						id="copied-search-input"
						type="search"
						class="h-9 min-w-0 flex-1"
						placeholder="Cari produk tersalin..."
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
		columns={copiedColumns}
		loading={loading}
		manualPagination={true}
		totalCount={pagination.total}
		bind:page={currentPage}
		bind:perPage={pageSize}
		perPageOptions={[10, 20, 50]}
		emptyMessage="Belum ada riwayat produk tersalin."
		emptyIcon={ArrowRightLeftIcon}
	>
		{#snippet cell({
			item,
			column,
		}: {
			item: CopiedItem;
			column: DataTableColumn<CopiedItem>;
		})}
			{#if column.id === 'product'}
				<div class="flex items-center gap-3">
					{#if item.snapshotThumb}
						<img
							src={item.snapshotThumb}
							alt={item.snapshotTitle ?? 'Produk tersalin'}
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
						<p class="truncate font-medium text-foreground">
							{item.snapshotTitle ?? '(Tanpa judul)'}
						</p>
						<p class="truncate text-xs text-muted-foreground">
							SKU: {item.snapshotSku ?? '-'}
						</p>
					</div>
				</div>
			{:else if column.id === 'direction'}
				<span class="inline-flex items-center gap-1.5 whitespace-nowrap text-muted-foreground">
					<span>{item.sourceStoreName ?? item.sourceType}</span>
					<span aria-hidden="true">→</span>
					<span>{item.targetStoreName ?? item.targetChannel}</span>
				</span>
			{:else if column.id === 'status'}
				<span
					class="inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium {copiedStatusClass(
						item.status,
					)}"
				>
					{item.status}
				</span>
			{:else if column.id === 'attempts'}
				{item.attempts}
			{:else if column.id === 'note'}
				{#if item.errorMessage}
					<span class="block max-w-60 truncate text-destructive" title={item.errorMessage}>
						{item.errorMessage}
					</span>
				{:else if item.externalProductId}
					<span class="text-muted-foreground">ID: {item.externalProductId}</span>
				{:else}
					<span class="text-muted-foreground">-</span>
				{/if}
			{:else if column.id === 'actions'}
				{#if item.status === 'FAILED' && item.draftId !== null}
					<div class="flex items-center justify-end gap-2">
						<Button.Root
							href={`/ecommerce/copy/drafts/${item.draftId}`}
							variant="outline"
							size="sm"
							class="h-8 px-3 text-xs"
						>
							Adjust
						</Button.Root>
						<Button.Root
							type="button"
							size="sm"
							class="h-8 px-3 text-xs"
							onclick={() => void handleRetry(item)}
							disabled={retryingId !== null}
						>
							{retryingId === item.id ? 'Retrying...' : 'Retry'}
						</Button.Root>
					</div>
				{:else}
					<span class="text-muted-foreground">-</span>
				{/if}
			{/if}
		{/snippet}
	</DataTable>
</div>

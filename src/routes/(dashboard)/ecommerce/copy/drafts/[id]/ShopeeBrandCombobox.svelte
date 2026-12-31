<script lang="ts">
	import { onDestroy, untrack } from 'svelte';
	import * as Popover from '#lib/components/ui/popover/index.ts';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { Input } from '#lib/components/ui/input/index.ts';
	import type { ShopeeBrandItem, ShopeeBrandsResponse } from '#lib/types/product-copy.ts';

	type BrandResponseEnvelope = {
		success: boolean;
		message?: string;
		data?: ShopeeBrandsResponse;
	};

	type Props = {
		targetStoreId: string | null;
		categoryId: string;
		brandId?: string;
		brandName?: string;
		disabled?: boolean;
		onMandatoryChange?: (isMandatory: boolean) => void;
	};

	let {
		targetStoreId,
		categoryId,
		brandId = $bindable(''),
		brandName = $bindable(''),
		disabled = false,
		onMandatoryChange
	}: Props = $props();

	let open = $state(false);
	let searchQuery = $state('');
	let brands = $state<ShopeeBrandItem[]>([]);
	let isMandatory = $state(false);
	let hasNextPage = $state(false);
	let nextOffset = $state(0);
	let isLoading = $state(false);
	let isLoadingMore = $state(false);
	let errorMessage = $state<string | null>(null);

	let requestId = 0;
	let controller: AbortController | null = null;
	let wasOpen = false;
	let lastStoreId = untrack(() => targetStoreId);
	let lastCategoryId = untrack(() => categoryId);

	let hasSelection = $derived(brandId.trim() !== '' || brandName.trim() !== '');
	let displayLabel = $derived(brandName.trim() !== '' ? brandName : 'Pilih merek (brand)...');
	let isTriggerDisabled = $derived(disabled || !targetStoreId || categoryId.trim() === '');

	function brandLabel(item: ShopeeBrandItem): string {
		if (item.brandId === 0) {
			return item.originalBrandName || item.displayBrandName;
		}
		return item.displayBrandName || item.originalBrandName;
	}

	function isSelected(item: ShopeeBrandItem): boolean {
		return String(item.brandId) === brandId;
	}

	function selectBrand(item: ShopeeBrandItem): void {
		brandId = String(item.brandId);
		brandName = item.originalBrandName || item.displayBrandName;
		open = false;
	}

	function clearBrand(): void {
		brandId = '';
		brandName = '';
		open = false;
	}

	async function loadBrands(append: boolean, query: string): Promise<void> {
		const storeId = targetStoreId;
		const category = categoryId.trim();

		if (!storeId || !category) {
			brands = [];
			isLoading = false;
			isLoadingMore = false;
			return;
		}

		const currentRequestId = ++requestId;
		controller?.abort();
		const activeController = new AbortController();
		controller = activeController;

		if (append) {
			isLoadingMore = true;
		} else {
			isLoading = true;
			brands = [];
			hasNextPage = false;
			nextOffset = 0;
		}
		errorMessage = null;

		const offset = append ? nextOffset : 0;
		const params = new URLSearchParams({
			storeId,
			categoryId: category,
			search: query.trim(),
			offset: String(offset),
			pageSize: '50'
		});

		try {
			const response = await fetch(`/api/product-copies/shopee/brands?${params.toString()}`, {
				method: 'GET',
				headers: { Accept: 'application/json' },
				signal: activeController.signal
			});

			const rawBody = await response.text();

			if (currentRequestId !== requestId) {
				return;
			}

			let payload: BrandResponseEnvelope | null = null;
			if (rawBody.trim() !== '') {
				try {
					payload = JSON.parse(rawBody) as BrandResponseEnvelope;
				} catch {
					payload = null;
				}
			}

			if (!response.ok || !payload?.success || !payload.data) {
				throw new Error(payload?.message || `Gagal memuat merek (HTTP ${response.status}).`);
			}

			const data = payload.data;
			brands = append ? [...brands, ...data.brands] : data.brands;
			hasNextPage = data.hasNextPage;
			nextOffset = data.nextOffset;
			isMandatory = data.isMandatory;
			onMandatoryChange?.(data.isMandatory);
		} catch (error) {
			if (activeController.signal.aborted || currentRequestId !== requestId) {
				return;
			}
			errorMessage = error instanceof Error ? error.message : 'Gagal memuat merek.';
		} finally {
			if (currentRequestId === requestId) {
				isLoading = false;
				isLoadingMore = false;
			}
		}
	}

	function retry(): void {
		void loadBrands(false, searchQuery);
	}

	function loadMore(): void {
		if (isLoading || isLoadingMore || !hasNextPage) {
			return;
		}
		void loadBrands(true, searchQuery);
	}

	$effect(() => {
		if (targetStoreId === lastStoreId && categoryId === lastCategoryId) {
			return;
		}

		lastStoreId = targetStoreId;
		lastCategoryId = categoryId;

		requestId += 1;
		controller?.abort();
		controller = null;
		wasOpen = false;

		brandId = '';
		brandName = '';
		searchQuery = '';
		brands = [];
		isMandatory = false;
		hasNextPage = false;
		nextOffset = 0;
		errorMessage = null;
		isLoading = false;
		isLoadingMore = false;
		onMandatoryChange?.(false);
	});

	$effect(() => {
		const isOpenPopover = open;
		const storeId = targetStoreId;
		const category = categoryId.trim();
		const query = searchQuery;

		if (!isOpenPopover) {
			wasOpen = false;
			controller?.abort();
			return;
		}

		if (!storeId || !category) {
			brands = [];
			return;
		}

		if (!wasOpen) {
			wasOpen = true;
			void loadBrands(false, query);
			return;
		}

		controller?.abort();

		const timer = setTimeout(() => {
			void loadBrands(false, query);
		}, 300);

		return () => {
			clearTimeout(timer);
		};
	});

	onDestroy(() => {
		controller?.abort();
	});
</script>

<div class="flex w-full items-center gap-2">
	<Popover.Root bind:open>
		<Popover.Trigger
			type="button"
			class="flex h-10 w-full min-w-0 items-center justify-between gap-2 rounded-md border border-input bg-background px-3 py-2 text-left text-sm ring-offset-background transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
			disabled={isTriggerDisabled}
			aria-label="Pilih merek Shopee"
		>
			<span
				class={brandName.trim() !== ''
					? 'min-w-0 flex-1 truncate text-foreground'
					: 'min-w-0 flex-1 truncate text-muted-foreground'}
			>
				{displayLabel}
			</span>
			<span class="flex shrink-0 items-center gap-2">
				{#if isMandatory}
					<span
						class="rounded-full border border-destructive/40 bg-destructive/10 px-2 py-0.5 text-[10px] font-medium text-destructive"
					>
						Wajib
					</span>
				{/if}
				<svg
					class="h-4 w-4 shrink-0 opacity-50"
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="2"
					aria-hidden="true"
				>
					<path d="m6 9 6 6 6-6" stroke-linecap="round" stroke-linejoin="round" />
				</svg>
			</span>
		</Popover.Trigger>
		<Popover.Content class="w-80 max-w-[calc(100vw-2rem)] p-0" align="start" sideOffset={4}>
			<div class="border-b border-border p-2">
				<Input
					bind:value={searchQuery}
					class="h-9"
					placeholder="Cari merek..."
					aria-label="Cari merek Shopee"
				/>
			</div>
			<div class="max-h-72 overflow-y-auto">
				{#if isLoading && brands.length === 0}
					<div class="space-y-2 p-3" role="status" aria-label="Memuat merek">
						<div class="h-8 animate-pulse rounded-md bg-muted"></div>
						<div class="h-8 animate-pulse rounded-md bg-muted"></div>
						<div class="h-8 animate-pulse rounded-md bg-muted"></div>
					</div>
				{:else if errorMessage}
					<div class="space-y-3 p-3">
						<p class="text-sm text-destructive" role="alert">{errorMessage}</p>
						<Button type="button" variant="outline" size="sm" onclick={retry}>Coba Lagi</Button>
					</div>
				{:else if brands.length === 0}
					<p class="p-3 text-sm text-muted-foreground">
						{searchQuery.trim() !== ''
							? 'Merek tidak ditemukan.'
							: 'Belum ada merek untuk kategori ini.'}
					</p>
				{:else}
					<div class="p-1" role="listbox" aria-label="Daftar merek Shopee">
						{#each brands as item (item.brandId)}
							<Button
								type="button"
								variant="ghost"
								role="option"
								aria-selected={isSelected(item)}
								class={isSelected(item)
									? 'h-auto flex w-full items-center justify-between gap-2 rounded-sm bg-accent px-2 py-1.5 text-left text-sm text-accent-foreground'
									: 'h-auto flex w-full items-center justify-between gap-2 rounded-sm px-2 py-1.5 text-left text-sm hover:bg-accent hover:text-accent-foreground'}
								onclick={() => selectBrand(item)}
							>
								<span class="min-w-0 flex-1 truncate">{brandLabel(item)}</span>
								{#if isSelected(item)}
									<svg
										class="h-4 w-4 shrink-0"
										viewBox="0 0 24 24"
										fill="none"
										stroke="currentColor"
										stroke-width="2"
										aria-hidden="true"
									>
										<path
											d="m5 12 4 4L19 6"
											stroke-linecap="round"
											stroke-linejoin="round"
										/>
									</svg>
								{/if}
							</Button>
						{/each}
					</div>
					{#if isLoadingMore}
						<div
							class="flex items-center justify-center gap-2 border-t border-border p-2 text-xs text-muted-foreground"
							role="status"
						>
							<span
								class="h-3 w-3 animate-spin rounded-full border-2 border-muted-foreground border-t-transparent"
							></span>
							Memuat...
						</div>
					{/if}
					{#if hasNextPage}
						<div class="border-t border-border p-2">
							<Button
								type="button"
								variant="ghost"
								size="sm"
								class="w-full"
								onclick={loadMore}
								disabled={isLoadingMore}
							>
								Muat lebih banyak
							</Button>
						</div>
					{/if}
				{/if}
			</div>
		</Popover.Content>
	</Popover.Root>

	{#if hasSelection}
		<Button type="button" variant="ghost" size="sm" onclick={clearBrand} disabled={disabled}>
			Hapus
		</Button>
	{/if}
</div>

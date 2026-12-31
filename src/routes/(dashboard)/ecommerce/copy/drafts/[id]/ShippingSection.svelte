<script lang="ts">
	import ChevronDownIcon from '@lucide/svelte/icons/chevron-down';
	import { Badge } from '#lib/components/ui/badge/index.ts';
	import { Card, CardContent, CardHeader, CardTitle } from '#lib/components/ui/card/index.ts';
	import { Switch } from '#lib/components/ui/switch/index.ts';
	import type { ShopeeLogisticsGroup } from '#lib/types/product-copy.ts';
	import type { DimensionDraft } from './shopee-draft-state.ts';
	import {
		formatMaxWeightGram,
		syncSelectedLogistics,
		toLogisticDraftList,
	} from './shopee-picker-utils.ts';

	type LogisticInfoEntry = {
		logisticId: string;
		enabled: boolean;
	};

	type Props = {
		targetStoreId: string | null;
		hasMultipleVariants: boolean;
		useVariantShipping?: boolean;
		productWeightGram?: string;
		productDimension?: DimensionDraft;
		itemDangerous?: 0 | 1;
		logisticInfo?: LogisticInfoEntry[];
		disabled?: boolean;
	};

	let {
		targetStoreId,
		hasMultipleVariants,
		useVariantShipping = $bindable<boolean>(false),
		productWeightGram = $bindable<string>(''),
		productDimension = $bindable<DimensionDraft>({
			packageLengthCm: '',
			packageWidthCm: '',
			packageHeightCm: '',
		}),
		itemDangerous = $bindable<0 | 1>(0),
		logisticInfo = $bindable<LogisticInfoEntry[]>([]),
		disabled = false,
	}: Props = $props();

	const inputClass =
		'flex h-8 w-full rounded-lg border border-border bg-white px-2.5 py-1 text-sm text-foreground shadow-xs transition-colors outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-card';

	let logisticsGroups = $state<ShopeeLogisticsGroup[]>([]);
	let selectedIds = $state<Set<number>>(new Set<number>());
	let expandedIds = $state<Set<number>>(new Set<number>());
	let orphanIds = $state<string[]>([]);
	let isLoading = $state(false);
	let loadError = $state<string | null>(null);
	let reloadTick = $state(0);

	const activeGroupCount = $derived(
		logisticsGroups.filter((group) => group.forceEnable || selectedIds.has(group.logisticId)).length
	);

	function parseLogisticsPayload(payload: unknown): ShopeeLogisticsGroup[] | null {
		if (typeof payload !== 'object' || payload === null || Array.isArray(payload)) {
			return null;
		}
		const data = (payload as { data?: unknown }).data;
		if (typeof data !== 'object' || data === null || Array.isArray(data)) {
			return null;
		}
		const groups = (data as { groups?: unknown }).groups;
		if (!Array.isArray(groups)) {
			return null;
		}
		return groups as ShopeeLogisticsGroup[];
	}

	function applyGroups(groups: ShopeeLogisticsGroup[]) {
		logisticsGroups = groups;
		const synced = syncSelectedLogistics(groups, logisticInfo);
		const nextSelected = new Set<number>(synced.selectedIds);
		selectedIds = nextSelected;
		orphanIds = synced.orphanIds;
		expandedIds = new Set<number>(groups.map((group) => group.logisticId));
		logisticInfo = toLogisticDraftList(groups, nextSelected);
	}

	async function loadLogistics(storeId: string, signal: AbortSignal, tick: number) {
		isLoading = true;
		loadError = null;
		try {
			const response = await fetch(
				`/api/product-copies/shopee/logistics?storeId=${encodeURIComponent(storeId)}`,
				{ signal }
			);
			if (signal.aborted || tick !== reloadTick) {
				return;
			}
			if (!response.ok) {
				loadError = `Gagal memuat jasa kirim (HTTP ${response.status}).`;
				return;
			}
			const payload: unknown = await response.json();
			if (signal.aborted || tick !== reloadTick) {
				return;
			}
			const parsedGroups = parseLogisticsPayload(payload);
			if (parsedGroups === null) {
				loadError = 'Format data layanan pengiriman Shopee tidak valid.';
				return;
			}
			applyGroups(parsedGroups);
		} catch (error) {
			if (signal.aborted || tick !== reloadTick) {
				return;
			}
			if (error instanceof DOMException && error.name === 'AbortError') {
				return;
			}
			loadError = 'Gagal memuat jasa kirim. Periksa koneksi Anda lalu coba lagi.';
		} finally {
			if (!signal.aborted && tick === reloadTick) {
				isLoading = false;
			}
		}
	}

	$effect(() => {
		const storeId = targetStoreId;
		const tick = reloadTick;
		if (storeId === null || storeId.trim().length === 0) {
			logisticsGroups = [];
			selectedIds = new Set<number>();
			expandedIds = new Set<number>();
			orphanIds = [];
			isLoading = false;
			loadError = null;
			return;
		}
		const controller = new AbortController();
		void loadLogistics(storeId, controller.signal, tick);
		return () => {
			controller.abort();
		};
	});

	function isGroupExpanded(logisticId: number): boolean {
		return expandedIds.has(logisticId);
	}

	function isGroupActive(group: ShopeeLogisticsGroup): boolean {
		return group.forceEnable || selectedIds.has(group.logisticId);
	}

	function toggleGroup(group: ShopeeLogisticsGroup) {
		if (disabled || group.forceEnable) {
			return;
		}
		const next = new Set<number>(selectedIds);
		if (next.has(group.logisticId)) {
			next.delete(group.logisticId);
		} else {
			next.add(group.logisticId);
		}
		selectedIds = next;
		logisticInfo = toLogisticDraftList(logisticsGroups, next);
	}

	function toggleExpanded(logisticId: number) {
		const next = new Set<number>(expandedIds);
		if (next.has(logisticId)) {
			next.delete(logisticId);
		} else {
			next.add(logisticId);
		}
		expandedIds = next;
	}

	function updateDimension(field: keyof DimensionDraft, value: string) {
		productDimension = { ...productDimension, [field]: value };
	}
</script>

<Card>
	<CardHeader>
		<CardTitle>Pengiriman</CardTitle>
	</CardHeader>
	<CardContent class="space-y-6">
		<div class="flex items-start justify-between gap-4">
			<div class="space-y-1">
				<p class="text-sm font-medium">Berat &amp; Dimensi berbeda untuk tiap variasi</p>
				{#if hasMultipleVariants}
					<p class="text-xs text-muted-foreground">
						Aktifkan jika berat dan ukuran paket diatur per variasi.
					</p>
				{:else}
					<p class="text-xs text-muted-foreground">
						Hanya tersedia jika produk memiliki lebih dari satu variasi.
					</p>
				{/if}
			</div>
			<Switch
				bind:checked={useVariantShipping}
				disabled={disabled || !hasMultipleVariants}
				aria-label="Berat &amp; Dimensi berbeda untuk tiap variasi"
			/>
		</div>

		{#if useVariantShipping}
			<div
				role="note"
				class="rounded-lg border border-sky-200 bg-sky-50 p-3 text-xs text-sky-900 dark:border-sky-500/40 dark:bg-sky-500/10 dark:text-sky-200"
			>
				Berat dan ukuran paket diatur per variasi pada bagian
				<span class="font-medium">Informasi Penjualan</span>.
			</div>
		{:else}
			<div class="grid gap-4 sm:grid-cols-2">
				<div class="space-y-1.5">
					<label for="shopee-product-weight-gram" class="text-sm font-medium">Berat (gr)</label>
					<input
						id="shopee-product-weight-gram"
						type="number"
						min="0"
						inputmode="numeric"
						placeholder="Contoh: 500"
						value={productWeightGram}
						disabled={disabled}
						oninput={(event) => {
							productWeightGram = event.currentTarget.value;
						}}
						class={inputClass}
					/>
				</div>
				<div class="space-y-1.5">
					<p class="text-sm font-medium">Ukuran Paket (L × P × T cm)</p>
					<div class="grid grid-cols-3 gap-2">
						<input
								type="number"
								min="0"
								inputmode="decimal"
								placeholder="0"
								aria-label="Panjang (cm)"
								value={productDimension.packageLengthCm}
								disabled={disabled}
								oninput={(event) => updateDimension('packageLengthCm', event.currentTarget.value)}
								class={inputClass}
							/>
						<input
								type="number"
								min="0"
								inputmode="decimal"
								placeholder="0"
								aria-label="Lebar (cm)"
								value={productDimension.packageWidthCm}
								disabled={disabled}
								oninput={(event) => updateDimension('packageWidthCm', event.currentTarget.value)}
								class={inputClass}
							/>
						<input
								type="number"
								min="0"
								inputmode="decimal"
								placeholder="0"
								aria-label="Tinggi (cm)"
								value={productDimension.packageHeightCm}
								disabled={disabled}
								oninput={(event) => updateDimension('packageHeightCm', event.currentTarget.value)}
								class={inputClass}
							/>
					</div>
				</div>
			</div>
		{/if}
		<div class="space-y-3">
			<h3 class="text-sm font-medium">Produk Berbahaya</h3>
			<div class="space-y-2" role="radiogroup" aria-label="Produk Berbahaya">
				<label
					class="flex items-start gap-2 text-sm {disabled
						? 'cursor-not-allowed opacity-60'
						: 'cursor-pointer'}"
				>
					<input
						type="radio"
						name="shopee-item-dangerous"
						value="0"
						checked={itemDangerous === 0}
						disabled={disabled}
						onchange={() => {
							itemDangerous = 0;
						}}
						class="mt-0.5 size-4 shrink-0 accent-primary"
					/>
					<span>Tidak</span>
				</label>
				<label
					class="flex items-start gap-2 text-sm {disabled
						? 'cursor-not-allowed opacity-60'
						: 'cursor-pointer'}"
				>
					<input
						type="radio"
						name="shopee-item-dangerous"
						value="1"
						checked={itemDangerous === 1}
						disabled={disabled}
						onchange={() => {
							itemDangerous = 1;
						}}
						class="mt-0.5 size-4 shrink-0 accent-primary"
					/>
					<span>Mengandung baterai/magnet/cairan/bahan mudah terbakar</span>
				</label>
			</div>
			<div
				role="note"
				class="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200"
			>
				<p class="font-medium">Permenhub 60/2019 Pasal 60b</p>
				<p class="mt-1 leading-relaxed">
					Produk yang mengandung baterai, magnet, cairan, atau bahan mudah terbakar wajib ditandai
					sebagai produk berbahaya dan mengikuti ketentuan pengiriman yang berlaku.
				</p>
			</div>
		</div>
		<div class="space-y-3">
			<div class="flex items-center justify-between gap-2">
				<h3 class="text-sm font-medium">Ongkos Kirim / Jasa Kirim</h3>
				{#if isLoading}
					<span class="text-xs text-muted-foreground">Memuat...</span>
				{/if}
			</div>

			{#if targetStoreId === null || targetStoreId.trim().length === 0}
				<div class="rounded-lg border border-dashed p-4 text-xs text-muted-foreground">
					Pilih toko tujuan terlebih dahulu untuk memuat jasa kirim.
				</div>
			{:else if isLoading}
				<div class="space-y-2" aria-busy="true">
					<div class="h-16 animate-pulse rounded-lg border bg-muted/40"></div>
					<div class="h-16 animate-pulse rounded-lg border bg-muted/40"></div>
				</div>
			{:else if loadError !== null}
				<div
					role="alert"
					class="flex items-start justify-between gap-3 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-900 dark:border-red-500/40 dark:bg-red-500/10 dark:text-red-200"
				>
					<p>{loadError}</p>
					<button
						type="button"
						onclick={() => {
							reloadTick += 1;
						}}
						class="shrink-0 rounded-md border border-red-300 bg-white px-2 py-1 text-xs font-medium text-red-800 transition-colors hover:bg-red-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:border-red-500/40 dark:bg-transparent dark:text-red-200 dark:hover:bg-red-500/10"
					>
						Coba Lagi
					</button>
				</div>
			{:else if logisticsGroups.length === 0}
				<div class="rounded-lg border border-dashed p-4 text-xs text-muted-foreground">
					Belum ada jasa kirim yang tersedia untuk toko ini.
				</div>
			{:else}
				{#if orphanIds.length > 0}
					<div
						role="alert"
						class="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200"
					>
						Beberapa jasa kirim yang tersimpan tidak lagi tersedia untuk toko ini (ID:
						{orphanIds.join(', ')}). Pilihan tersebut telah dihapus.
					</div>
				{/if}
				{#if activeGroupCount === 0}
					<div
						role="alert"
						class="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200"
					>
						Pilih minimal satu jasa kirim agar produk dapat diterbitkan.
					</div>
				{/if}
				<div class="space-y-2">
					{#each logisticsGroups as group (group.logisticId)}
						<div class="rounded-lg border">
							<div class="flex items-start gap-3 p-3">
								<button
									type="button"
									aria-expanded={isGroupExpanded(group.logisticId)}
									aria-label={isGroupExpanded(group.logisticId)
										? `Sembunyikan detail ${group.name}`
										: `Tampilkan detail ${group.name}`}
									onclick={() => toggleExpanded(group.logisticId)}
									class="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
								>
									<ChevronDownIcon
										class="size-4 transition-transform {isGroupExpanded(group.logisticId)
											? 'rotate-180'
											: ''}"
									/>
								</button>
								<div class="min-w-0 flex-1">
									<div class="flex flex-wrap items-center gap-2">
										<span class="text-sm font-medium">{group.name}</span>
										{#if group.forceEnable}
											<Badge
												variant="secondary"
												class="border-amber-300 bg-amber-100 text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-200"
											>
												Wajib aktif
											</Badge>
										{/if}
										{#if group.codEnabled}
											<Badge
												variant="outline"
												class="border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-500/40 dark:bg-emerald-500/10 dark:text-emerald-200"
											>
												COD
											</Badge>
										{/if}
										{#if formatMaxWeightGram(group.maxWeightGram) !== null}
											<span class="text-xs text-muted-foreground">
												{formatMaxWeightGram(group.maxWeightGram)}
											</span>
										{/if}
									</div>
									{#if group.description}
										<p class="mt-1 text-xs text-muted-foreground">{group.description}</p>
									{/if}
								</div>
								<button
									type="button"
									role="switch"
									aria-checked={isGroupActive(group)}
									aria-label={isGroupActive(group)
										? `Nonaktifkan ${group.name}`
										: `Aktifkan ${group.name}`}
									disabled={disabled || group.forceEnable}
									onclick={() => toggleGroup(group)}
									class="mt-0.5 relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors outline-none select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-50 {isGroupActive(
										group
									)
										? 'bg-primary'
										: 'bg-slate-200 dark:bg-slate-700'}"
								>
									<span
										class="pointer-events-none block size-5 rounded-full bg-white shadow-sm ring-0 transition-transform {isGroupActive(
											group
										)
											? 'translate-x-5'
											: 'translate-x-0'}"
									></span>
								</button>
							</div>
							{#if isGroupExpanded(group.logisticId)}
								<div class="border-t px-3 py-2">
									<p class="text-xs font-medium text-muted-foreground">Layanan pengiriman</p>
									{#if group.subChannels.length > 0}
										<ul class="mt-1.5 space-y-1">
											{#each group.subChannels as sub (sub.logisticId)}
												<li
													class="flex items-center justify-between gap-2 text-xs text-muted-foreground"
												>
													<span class="truncate">{sub.name}</span>
													{#if sub.maxWeightGram !== null}
														<span class="shrink-0">(maks {sub.maxWeightGram}gr)</span>
													{/if}
												</li>
											{/each}
										</ul>
									{:else}
										<p class="mt-1.5 text-xs text-muted-foreground">
											Tidak ada layanan turunan.
										</p>
									{/if}
								</div>
							{/if}
						</div>
					{/each}
				</div>
			{/if}
		</div>
	</CardContent>
</Card>






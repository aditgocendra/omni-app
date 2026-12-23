<script lang="ts">
	import { onMount } from "svelte";
	import { goto } from "$app/navigation";
	import { page } from "$app/state";
	import * as Button from "$lib/components/ui/button/index.js";
	import * as Dialog from "$lib/components/ui/dialog/index.js";
	import * as Select from "$lib/components/ui/select/index.js";
	import { Input } from "$lib/components/ui/input/index.js";
	import { Label } from "$lib/components/ui/label/index.js";
	import { Badge } from "$lib/components/ui/badge/index.js";
	import { Switch } from "$lib/components/ui/switch/index.js";
	import {
		disconnectStore,
		getIntegrationOverview,
		getShopeeAuthUrl,
		IntegrationServiceError,
		resyncStore,
		updateStoreSettings,
	} from "$lib/data/integration";
	import type {
		MarketplacePlatform,
		StoreItem,
		SummaryItem,
		UpdateStoreSettingsBody,
	} from "$lib/data/integration";
	import { t } from "$lib/i18n/index.js";

	// Icons
	import StoreIcon from "@lucide/svelte/icons/store";
	import PlusIcon from "@lucide/svelte/icons/plus";
	import CheckCircle2Icon from "@lucide/svelte/icons/check-circle-2";
	import XCircleIcon from "@lucide/svelte/icons/x-circle";
	import RefreshCwIcon from "@lucide/svelte/icons/refresh-cw";
	import ExternalLinkIcon from "@lucide/svelte/icons/external-link";
	import ShieldCheckIcon from "@lucide/svelte/icons/shield-check";
	import SettingsIcon from "@lucide/svelte/icons/settings";
	import GlobeIcon from "@lucide/svelte/icons/globe";

	const PLATFORM_ORDER: MarketplacePlatform[] = [
		"SHOPEE",
		"TOKOPEDIA",
		"TIKTOK_SHOP",
		"LAZADA",
		"BLIBLI",
	];
	const PLATFORM_LABELS: Record<MarketplacePlatform, string> = {
		SHOPEE: "Shopee",
		TOKOPEDIA: "Tokopedia",
		TIKTOK_SHOP: "TikTok Shop",
		LAZADA: "Lazada",
		BLIBLI: "Blibli",
	};

	let stores = $state<StoreItem[]>([]);
	let summary = $state<SummaryItem[]>([]);
	let totalStores = $state(0);
	let apiVersion = $state("");
	let isLoading = $state(true);
	let loadError = $state<string | null>(null);

	let toastMessage = $state<string | null>(null);
	let toastIsError = $state(false);

	// Connect Store Modal
	let isConnectModalOpen = $state(false);
	let newStoreChannel = $state<
		"Shopee" | "Tokopedia" | "Lazada" | "TikTok Shop" | "Blibli"
	>("Shopee");
	let warehouseId = $state("");
	let isSubmitting = $state(false);

	// Per-store action states
	let resyncingIds = $state<string[]>([]);

	// Store Settings Modal
	let isSettingsModalOpen = $state(false);
	let settingsStoreId = $state<string | null>(null);
	let settingsStoreName = $state("");
	let settingsSyncStock = $state(false);
	let settingsSyncOrders = $state(false);
	let settingsAccountLabel = $state("");
	let isSavingSettings = $state(false);

	// Disconnect Confirm Dialog
	let isDisconnectModalOpen = $state(false);
	let disconnectTarget = $state<StoreItem | null>(null);
	let isDisconnecting = $state(false);

	// Daftar gudang diambil dari data toko yang sudah terhubung (belum ada helper gudang di step ini)
	let warehouseOptions = $derived.by(() => {
		const map = new Map<string, string>();
		for (const s of stores) {
			if (s.warehouseId && !map.has(s.warehouseId)) {
				map.set(s.warehouseId, s.warehouseName || s.warehouseId);
			}
		}
		return [...map.entries()].map(([value, label]) => ({ value, label }));
	});

	function showToast(msg: string, isError = false) {
		toastIsError = isError;
		toastMessage = msg;
		setTimeout(() => {
			if (toastMessage === msg) toastMessage = null;
		}, 3500);
	}

	function formatDateTime(value: string | null): string {
		if (!value) return "-";
		const date = new Date(value);
		if (Number.isNaN(date.getTime())) return value;
		return date.toLocaleString("id-ID", {
			day: "2-digit",
			month: "2-digit",
			year: "numeric",
			hour: "2-digit",
			minute: "2-digit",
		});
	}

	function activeCountFor(platform: MarketplacePlatform): number {
		return summary.find((s) => s.platform === platform)?.activeCount ?? 0;
	}

	function getErrorMessage(err: unknown, fallback: string): string {
		return err instanceof IntegrationServiceError ? err.message : fallback;
	}

	async function loadOverview() {
		isLoading = true;
		loadError = null;
		try {
			const data = await getIntegrationOverview();
			stores = data.stores ?? [];
			summary = data.summary ?? [];
			totalStores = data.totalStores ?? stores.length;
			apiVersion = data.apiVersion ?? "";
			if (!warehouseId && stores[0]?.warehouseId) {
				warehouseId = stores[0].warehouseId;
			}
		} catch (err) {
			loadError = getErrorMessage(err, "Gagal memuat data integrasi.");
			stores = [];
			summary = [];
			totalStores = 0;
			apiVersion = "";
		} finally {
			isLoading = false;
		}
	}

	async function handleAuthCallback() {
		const params = new URLSearchParams(page.url.search);
		const connected = params.get("connected");
		const error = params.get("error");
		if (!connected && !error) return;

		if (connected === "1") {
			showToast(t("ecommerce.integration.connectSuccess"));
		} else if (error) {
			showToast(`Koneksi marketplace gagal: ${error}`, true);
		}

		await goto(page.url.pathname, {
			replaceState: true,
		});
	}

	async function handleConnectNewStore() {
		if (newStoreChannel !== "Shopee") {
			showToast("Saat ini hanya integrasi Shopee yang tersedia.", true);
			return;
		}
		const selectedWarehouseId = warehouseId.trim();
		if (!selectedWarehouseId) {
			showToast("ID gudang wajib diisi sebelum menghubungkan Shopee.", true);
			return;
		}

		isSubmitting = true;
		try {
			const res = await getShopeeAuthUrl(selectedWarehouseId);
			window.location.href = res.authUrl;
		} catch (err) {
			isSubmitting = false;
			showToast(
				getErrorMessage(err, "Gagal memulai otorisasi Shopee."),
				true,
			);
		}
	}

	function replaceStore(updated: StoreItem) {
		stores = stores.map((s) => (s.id === updated.id ? updated : s));
	}

	function recomputeSummary() {
		summary = PLATFORM_ORDER.map((platform) => ({
			platform,
			activeCount: stores.filter(
				(s) => s.platform === platform && s.status === "CONNECTED",
			).length,
		}));
	}

	function isResyncing(id: string): boolean {
		return resyncingIds.includes(id);
	}

	function canResync(store: StoreItem): boolean {
		return store.platform === "SHOPEE" && store.status !== "DISCONNECTED";
	}

	async function handleResync(store: StoreItem) {
		if (!canResync(store) || isResyncing(store.id)) return;
		resyncingIds = [...resyncingIds, store.id];
		try {
			const updated = await resyncStore(store.id);
			const statusChanged = updated.status !== store.status;
			replaceStore(updated);
			if (statusChanged) {
				await loadOverview();
			}
			showToast(`Sinkronisasi ${store.storeName} berhasil.`);
		} catch (err) {
			showToast(
				getErrorMessage(err, `Gagal menyinkronkan ${store.storeName}.`),
				true,
			);
		} finally {
			resyncingIds = resyncingIds.filter((id) => id !== store.id);
		}
	}

	function openSettings(store: StoreItem) {
		settingsStoreId = store.id;
		settingsStoreName = store.storeName;
		settingsSyncStock = store.syncStock;
		settingsSyncOrders = store.syncOrders;
		settingsAccountLabel = store.accountLabel ?? "";
		isSettingsModalOpen = true;
	}

	async function handleSaveSettings() {
		if (!settingsStoreId || isSavingSettings) return;
		const label = settingsAccountLabel.trim();
		if (label.length > 100) {
			showToast("Label akun maksimal 100 karakter.", true);
			return;
		}
		const body: UpdateStoreSettingsBody = {
			syncStock: settingsSyncStock,
			syncOrders: settingsSyncOrders,
			accountLabel: label.length > 0 ? label : null,
		};
		isSavingSettings = true;
		try {
			const updated = await updateStoreSettings(settingsStoreId, body);
			replaceStore(updated);
			isSettingsModalOpen = false;
			showToast("Pengaturan toko berhasil disimpan.");
		} catch (err) {
			showToast(getErrorMessage(err, "Gagal menyimpan pengaturan toko."), true);
		} finally {
			isSavingSettings = false;
		}
	}

	function openDisconnect(store: StoreItem) {
		disconnectTarget = store;
		isDisconnectModalOpen = true;
	}

	async function handleConfirmDisconnect() {
		const target = disconnectTarget;
		if (!target || isDisconnecting) return;
		isDisconnecting = true;
		try {
			const updated = await disconnectStore(target.id);
			replaceStore(updated);
			recomputeSummary();
			isDisconnectModalOpen = false;
			disconnectTarget = null;
			showToast(`Toko ${target.storeName} berhasil diputus.`);
		} catch (err) {
			showToast(getErrorMessage(err, "Gagal memutus toko."), true);
		} finally {
			isDisconnecting = false;
		}
	}

	function handleReconnect(store: StoreItem) {
		newStoreChannel = "Shopee";
		if (store.warehouseId) warehouseId = store.warehouseId;
		isConnectModalOpen = true;
	}

	onMount(async () => {
		await handleAuthCallback();
		await loadOverview();
	});
</script>

<svelte:head>
	<title>{t("ecommerce.integration.title")} | OmniFlow</title>
</svelte:head>

<div class="space-y-6 p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto">
	<!-- Toast Notification -->
	{#if toastMessage}
		<div
			class="fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-xl bg-foreground px-4 py-3 text-xs font-semibold text-background shadow-xl animate-in slide-in-from-bottom-5 duration-200"
		>
			{#if toastIsError}
				<XCircleIcon class="size-4 text-red-400" />
			{:else}
				<CheckCircle2Icon class="size-4 text-emerald-400" />
			{/if}
			<span>{toastMessage}</span>
		</div>
	{/if}

	<!-- Header -->
	<div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-border/60">
		<div>
			<h1 class="font-heading text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
				<GlobeIcon class="size-6 text-primary" />
				<span>{t("ecommerce.integration.title")}</span>
			</h1>
			<p class="text-xs text-muted-foreground mt-0.5 max-w-2xl">
				{t("ecommerce.integration.subtitle")}
			</p>
		</div>

		<!-- Tombol Hubungkan Toko Baru -->
		<Button.Root
			type="button"
			onclick={() => (isConnectModalOpen = true)}
			class="h-9 px-4 text-xs font-semibold bg-primary text-white hover:bg-primary/90 cursor-pointer flex items-center gap-2 shrink-0 self-start sm:self-center shadow-xs"
		>
			<PlusIcon class="size-4" />
			<span>{t("ecommerce.integration.connectStoreBtn")}</span>
		</Button.Root>
	</div>

	<!-- Marketplace Platforms Overview Cards -->
	<div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
		{#each PLATFORM_ORDER as platform}
			{@const connectedCount = activeCountFor(platform)}
			<div class="p-3.5 rounded-xl border border-border/80 bg-card flex flex-col justify-between space-y-2">
				<div class="flex items-center justify-between">
					<span class="font-bold text-xs text-foreground">{PLATFORM_LABELS[platform]}</span>
					{#if connectedCount > 0}
						<span class="size-2 rounded-full bg-emerald-500 animate-pulse"></span>
					{:else}
						<span class="size-2 rounded-full bg-muted-foreground/40"></span>
					{/if}
				</div>
				<div class="flex items-center justify-between text-[11px] text-muted-foreground">
					<span>Toko Aktif:</span>
					<span class="font-bold font-mono text-foreground">{connectedCount} Toko</span>
				</div>
			</div>
		{/each}
	</div>

	{#if isLoading}
		<!-- Loading State -->
		<div class="rounded-xl border border-border/80 bg-card p-10 flex flex-col items-center justify-center gap-3 text-center shadow-2xs">
			<RefreshCwIcon class="size-6 text-muted-foreground animate-spin" />
			<p class="text-xs text-muted-foreground">Memuat data integrasi toko...</p>
		</div>
	{:else if loadError}
		<!-- Error State -->
		<div class="rounded-xl border border-destructive/40 bg-card p-10 flex flex-col items-center justify-center gap-3 text-center shadow-2xs">
			<XCircleIcon class="size-6 text-destructive" />
			<p class="text-xs font-semibold text-foreground">{loadError}</p>
			<Button.Root
				type="button"
				variant="outline"
				size="sm"
				onclick={() => loadOverview()}
				class="h-8 px-3 text-[11px] cursor-pointer gap-1.5"
			>
				<RefreshCwIcon class="size-3.5" />
				<span>Coba Lagi</span>
			</Button.Root>
		</div>
	{:else if stores.length === 0}
		<!-- Empty State -->
		<div class="rounded-xl border border-border/80 bg-card p-10 flex flex-col items-center justify-center gap-3 text-center shadow-2xs">
			<StoreIcon class="size-6 text-muted-foreground" />
			<p class="text-xs font-semibold text-foreground">Belum ada toko yang terhubung.</p>
			<p class="text-[11px] text-muted-foreground max-w-sm">
				Hubungkan toko marketplace Anda untuk mulai menyinkronkan stok dan pesanan.
			</p>
			<Button.Root
				type="button"
				size="sm"
				onclick={() => (isConnectModalOpen = true)}
				class="h-8 px-3 text-[11px] font-semibold bg-primary text-white hover:bg-primary/90 cursor-pointer gap-1.5"
			>
				<PlusIcon class="size-3.5" />
				<span>{t("ecommerce.integration.connectStoreBtn")}</span>
			</Button.Root>
		</div>
	{:else}
	<!-- List Toko Yang Sudah Terhubung Dengan Aplikasi -->
	<div class="rounded-xl border border-border/80 bg-card overflow-hidden shadow-2xs">
		<div class="p-4 border-b border-border/70 flex items-center justify-between">
			<div class="flex items-center gap-2">
				<StoreIcon class="size-4 text-primary" />
				<h2 class="text-xs font-bold text-foreground uppercase tracking-wider">
					{t("ecommerce.integration.connectedStores")} ({totalStores})
				</h2>
			</div>

			<span class="text-[11px] text-muted-foreground">
				Multi-store Channel API {apiVersion || "-"}
			</span>
		</div>

		<div class="overflow-x-auto">
			<table class="w-full text-xs">
				<thead>
					<tr class="border-b border-border/70 bg-muted/40 text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">
						<th class="py-3 px-4 text-left">{t("ecommerce.integration.colStoreName")}</th>
						<th class="py-3 px-4 text-left">{t("ecommerce.integration.colChannel")}</th>
						<th class="py-3 px-4 text-left">{t("ecommerce.integration.colAccount")}</th>
						<th class="py-3 px-4 text-center">{t("ecommerce.integration.colStatus")}</th>
						<th class="py-3 px-4 text-center">Auto-Sync</th>
						<th class="py-3 px-4 text-center">{t("ecommerce.integration.colActiveProducts")}</th>
						<th class="py-3 px-4 text-center">{t("ecommerce.integration.colLastSync")}</th>
						<th class="py-3 px-4 text-right">{t("ecommerce.integration.colActions")}</th>
					</tr>
				</thead>
				<tbody class="divide-y divide-border/60">
					{#each stores as store}
						<tr class="hover:bg-muted/20 transition-colors">
							<td class="py-3 px-4">
								<div class="min-w-0">
									<p class="font-semibold text-xs text-foreground truncate">{store.storeName}</p>
									{#if store.storeUrl}
										<a
											href={store.storeUrl}
											target="_blank"
											rel="noopener noreferrer"
											class="text-[10px] text-primary hover:underline inline-flex items-center gap-0.5 truncate max-w-xs"
										>
											<span>{store.storeUrl}</span>
											<ExternalLinkIcon class="size-2.5" />
										</a>
									{/if}
								</div>
							</td>
							<td class="py-3 px-4">
								<Badge variant="outline" class="font-medium text-[11px]">
									{PLATFORM_LABELS[store.platform]}
								</Badge>
							</td>
							<td class="py-3 px-4 font-mono text-muted-foreground text-[11px]">
								<span title={`${store.adminName ?? "-"} · ${store.warehouseName}`}>
									{store.accountLabel ?? "-"}
								</span>
							</td>
							<td class="py-3 px-4 text-center">
								{#if store.status === "CONNECTED"}
									<span
										class="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-600 bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/20"
										title={store.lastError ?? undefined}
									>
										<CheckCircle2Icon class="size-3" />
										{t("ecommerce.integration.statusActive")}
									</span>
								{:else}
									<span
										class="inline-flex items-center gap-1 text-[10px] font-bold text-muted-foreground bg-muted px-2 py-0.5 rounded-full border border-border"
										title={store.lastError ?? undefined}
									>
										<XCircleIcon class="size-3" />
										{store.status === "EXPIRED"
											? "Kedaluwarsa"
											: t("ecommerce.integration.statusInactive")}
									</span>
								{/if}
								{#if store.lastError}
									<p
										class="mt-1 text-[10px] text-destructive max-w-40 mx-auto truncate"
										title={store.lastError}
									>
										{store.lastError}
									</p>
								{/if}

							</td>
							<td class="py-3 px-4 text-center">
								<div class="flex items-center justify-center gap-2">
									<span class="text-[10px] {store.syncStock ? 'text-primary font-semibold' : 'text-muted-foreground'}">Stok</span>
									<span class="text-[10px] text-muted-foreground">•</span>
									<span class="text-[10px] {store.syncOrders ? 'text-primary font-semibold' : 'text-muted-foreground'}">Pesanan</span>
								</div>
							</td>
							<td class="py-3 px-4 text-center font-mono">
								{store.activeProductCount} SKU
							</td>
							<td
								class="py-3 px-4 text-center font-mono text-muted-foreground text-[11px]"
								title={store.authExpiresAt ? `Otorisasi berlaku hingga ${formatDateTime(store.authExpiresAt)}` : undefined}
							>
								{formatDateTime(store.lastSyncedAt)}
							</td>
							<td class="py-3 px-4 text-right">
								<div class="flex items-center justify-end gap-1.5">
									{#if store.status === "CONNECTED"}
										<Button.Root
											type="button"
											variant="outline"
											size="xs"
											disabled={!canResync(store) || isResyncing(store.id)}
											onclick={() => handleResync(store)}
											class="h-7 px-2 text-[11px] gap-1 {canResync(store) && !isResyncing(store.id)
												? 'cursor-pointer'
												: 'cursor-not-allowed opacity-60'}"
											title={t("ecommerce.integration.syncBtn")}
										>
											{#if isResyncing(store.id)}
												<RefreshCwIcon class="size-3 animate-spin text-muted-foreground" />
											{:else}
												<RefreshCwIcon class="size-3 text-muted-foreground" />
											{/if}
											<span class="hidden sm:inline">{t("ecommerce.integration.syncBtn")}</span>
										</Button.Root>
										<Button.Root
											type="button"
											variant="outline"
											size="xs"
											onclick={() => openSettings(store)}
											class="h-7 px-2 text-[11px] cursor-pointer"
											title="Pengaturan Toko"
										>
											<SettingsIcon class="size-3" />
											<span class="hidden sm:inline">Pengaturan</span>
										</Button.Root>
										<Button.Root
											type="button"
											variant="ghost"
											size="xs"
											onclick={() => openDisconnect(store)}
											class="h-7 px-2 text-[11px] text-destructive cursor-pointer"
										>
											{t("ecommerce.integration.disconnectBtn")}
										</Button.Root>
									{:else}
										<Button.Root
											type="button"
											size="xs"
											onclick={() => handleReconnect(store)}
											class="h-7 px-2.5 text-[11px] font-semibold bg-primary text-white hover:bg-primary/90 cursor-pointer"
										>
											{t("ecommerce.integration.reconnectBtn")}
										</Button.Root>
									{/if}
								</div>
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	</div>
	{/if}
</div>

<!-- Modal Dialog: Penghubungan Toko E-Commerce Baru -->
<Dialog.Root bind:open={isConnectModalOpen}>
	<Dialog.Content class="max-w-md p-6 sm:rounded-2xl">
		<Dialog.Header>
			<Dialog.Title class="font-heading text-lg font-bold flex items-center gap-2">
				<ShieldCheckIcon class="size-5 text-primary" />
				<span>{t("ecommerce.integration.connectModalTitle")}</span>
			</Dialog.Title>
			<Dialog.Description class="text-xs text-muted-foreground">
				{t("ecommerce.integration.connectModalDesc")}
			</Dialog.Description>
		</Dialog.Header>

		<div class="space-y-4 my-2 text-xs">
			<div>
				<Label class="text-xs font-semibold text-foreground mb-1 block">
					{t("ecommerce.integration.selectPlatform")}
				</Label>
				<Select.Root
					type="single"
					bind:value={newStoreChannel}
					items={[
						{ value: "Shopee", label: "Shopee Open Platform" },
						{ value: "Tokopedia", label: "Tokopedia Seller API" },
						{ value: "TikTok Shop", label: "TikTok Shop Partner Center" },
						{ value: "Lazada", label: "Lazada Open Platform" },
						{ value: "Blibli", label: "Blibli Merchant API" },
					]}
				>
					<Select.Trigger class="h-9 w-full text-xs">
						<Select.Value />
					</Select.Trigger>
					<Select.Content>
						<Select.Item value="Shopee" label="Shopee Open Platform">Shopee Open Platform</Select.Item>
						<Select.Item value="Tokopedia" label="Tokopedia Seller API">Tokopedia Seller API</Select.Item>
						<Select.Item value="TikTok Shop" label="TikTok Shop Partner Center">TikTok Shop Partner Center</Select.Item>
						<Select.Item value="Lazada" label="Lazada Open Platform">Lazada Open Platform</Select.Item>
						<Select.Item value="Blibli" label="Blibli Merchant API">Blibli Merchant API</Select.Item>
					</Select.Content>
				</Select.Root>
			</div>

			<div>
				<Label class="text-xs font-semibold text-foreground mb-1 block">
					Gudang Penjual
				</Label>
				{#if warehouseOptions.length > 1}
					<Select.Root
						type="single"
						bind:value={warehouseId}
						items={warehouseOptions}
					>
						<Select.Trigger class="h-9 w-full text-xs">
							<Select.Value />
						</Select.Trigger>
						<Select.Content>
							{#each warehouseOptions as option}
								<Select.Item value={option.value} label={option.label}>
									{option.label}
								</Select.Item>
							{/each}
						</Select.Content>
					</Select.Root>
				{:else}
					<Input
						type="text"
						bind:value={warehouseId}
						placeholder="UUID gudang, contoh: 3f1c2a9e-7b40-4d2e-9a11-1d6f0c8b2e77"
						class="text-xs h-9 font-mono"
					/>
					<p class="text-[10px] text-muted-foreground mt-1">
						Daftar gudang belum tersedia di langkah ini; masukkan ID gudang (UUID) secara manual.
					</p>
				{/if}
			</div>

			{#if newStoreChannel !== "Shopee"}
				<div class="p-3 rounded-xl border border-border/70 bg-muted/20 text-[11px] text-muted-foreground">
					Saat ini hanya integrasi Shopee yang sudah tersedia. Pilih Shopee untuk melanjutkan otorisasi.
				</div>
			{/if}

			<div class="p-3 rounded-xl border border-border/70 bg-muted/20 text-[11px] text-muted-foreground space-y-1">
				<p class="font-semibold text-foreground flex items-center gap-1.5">
					<ShieldCheckIcon class="size-3.5 text-primary" />
					<span>Keamanan Otorisasi OAuth 2.0</span>
				</p>
				<p class="leading-relaxed">
					Sistem akan mengarahkan Anda ke portal login resmi marketplace untuk memberikan izin akses sinkronisasi stok dan pesanan secara aman tanpa menyimpan kata sandi akun Anda.
				</p>
			</div>
		</div>

		<Dialog.Footer class="flex flex-row items-center justify-end gap-2 pt-2">
			<Button.Root
				type="button"
				variant="outline"
				size="sm"
				onclick={() => {
					isSubmitting = false;
					isConnectModalOpen = false;
				}}
				class="cursor-pointer text-xs h-9"
			>
				{t("common.cancel")}
			</Button.Root>
			<Button.Root
				type="button"
				size="sm"
				disabled={isSubmitting ||
					newStoreChannel !== "Shopee" ||
					warehouseId.trim().length === 0}
				onclick={handleConnectNewStore}
				class="bg-primary text-white hover:bg-primary/90 font-semibold cursor-pointer text-xs h-9 gap-1.5 disabled:cursor-not-allowed disabled:opacity-60"
			>
				<span>{isSubmitting ? "Menghubungkan..." : t("ecommerce.integration.proceedAuth")}</span>
			</Button.Root>
		</Dialog.Footer>
	</Dialog.Content>
</Dialog.Root>

<!-- Modal Dialog: Pengaturan Toko -->
<Dialog.Root bind:open={isSettingsModalOpen}>
	<Dialog.Content class="max-w-md p-6 sm:rounded-2xl">
		<Dialog.Header>
			<Dialog.Title class="font-heading text-lg font-bold flex items-center gap-2">
				<SettingsIcon class="size-5 text-primary" />
				<span>Pengaturan Toko</span>
			</Dialog.Title>
			<Dialog.Description class="text-xs text-muted-foreground">
				Atur preferensi sinkronisasi untuk {settingsStoreName || "toko ini"}.
			</Dialog.Description>
		</Dialog.Header>

		<div class="space-y-4 my-2 text-xs">
			<div class="flex items-center justify-between gap-3 p-3 rounded-xl border border-border/70 bg-muted/20">
				<div>
					<p class="font-semibold text-foreground">Sinkronisasi Stok</p>
					<p class="text-[10px] text-muted-foreground">Kirim perubahan stok ke marketplace.</p>
				</div>
				<Switch bind:checked={settingsSyncStock} />
			</div>

			<div class="flex items-center justify-between gap-3 p-3 rounded-xl border border-border/70 bg-muted/20">
				<div>
					<p class="font-semibold text-foreground">Sinkronisasi Pesanan</p>
					<p class="text-[10px] text-muted-foreground">Tarik pesanan baru dari marketplace.</p>
				</div>
				<Switch bind:checked={settingsSyncOrders} />
			</div>

			<div>
				<Label class="text-xs font-semibold text-foreground mb-1 block">
					Label Akun
				</Label>
				<Input
					type="text"
					bind:value={settingsAccountLabel}
					maxlength={100}
					placeholder="Contoh: Toko Utama"
					class="text-xs h-9"
				/>
				<p class="text-[10px] text-muted-foreground mt-1">
					Maksimal 100 karakter. Kosongkan untuk menghapus label.
				</p>
			</div>
		</div>

		<Dialog.Footer class="flex flex-row items-center justify-end gap-2 pt-2">
			<Button.Root
				type="button"
				variant="outline"
				size="sm"
				disabled={isSavingSettings}
				onclick={() => (isSettingsModalOpen = false)}
				class="cursor-pointer text-xs h-9"
			>
				{t("common.cancel")}
			</Button.Root>
			<Button.Root
				type="button"
				size="sm"
				disabled={isSavingSettings}
				onclick={handleSaveSettings}
				class="bg-primary text-white hover:bg-primary/90 font-semibold cursor-pointer text-xs h-9 disabled:cursor-not-allowed disabled:opacity-60"
			>
				<span>{isSavingSettings ? "Menyimpan..." : "Simpan"}</span>
			</Button.Root>
		</Dialog.Footer>
	</Dialog.Content>
</Dialog.Root>

<!-- Modal Dialog: Konfirmasi Putuskan Toko -->
<Dialog.Root bind:open={isDisconnectModalOpen}>
	<Dialog.Content class="max-w-md p-6 sm:rounded-2xl">
		<Dialog.Header>
			<Dialog.Title class="font-heading text-lg font-bold flex items-center gap-2">
				<XCircleIcon class="size-5 text-destructive" />
				<span>Putuskan Toko</span>
			</Dialog.Title>
			<Dialog.Description class="text-xs text-muted-foreground">
				Toko {disconnectTarget?.storeName ?? ""} akan diputus dan sinkronisasi otomatis berhenti.
				Tindakan ini tidak dapat dibatalkan.
			</Dialog.Description>
		</Dialog.Header>

		<div class="p-3 my-2 rounded-xl border border-destructive/30 bg-destructive/5 text-[11px] text-muted-foreground">
			Anda dapat menghubungkan kembali toko ini kapan saja melalui alur otorisasi Shopee.
		</div>

		<Dialog.Footer class="flex flex-row items-center justify-end gap-2 pt-2">
			<Button.Root
				type="button"
				variant="outline"
				size="sm"
				disabled={isDisconnecting}
				onclick={() => (isDisconnectModalOpen = false)}
				class="cursor-pointer text-xs h-9"
			>
				{t("common.cancel")}
			</Button.Root>
			<Button.Root
				type="button"
				size="sm"
				disabled={isDisconnecting}
				onclick={handleConfirmDisconnect}
				class="bg-destructive text-white hover:bg-destructive/90 font-semibold cursor-pointer text-xs h-9 disabled:cursor-not-allowed disabled:opacity-60"
			>
				<span>{isDisconnecting ? "Memutus..." : t("ecommerce.integration.disconnectBtn")}</span>
			</Button.Root>
		</Dialog.Footer>
	</Dialog.Content>
</Dialog.Root>



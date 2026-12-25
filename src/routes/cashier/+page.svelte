<script lang="ts">
	import * as Button from "$lib/components/ui/button/index.js";
	import * as Dialog from "$lib/components/ui/dialog/index.js";
	import { Input } from "$lib/components/ui/input/index.js";
	import { Label } from "$lib/components/ui/label/index.js";
	import ThemeToggle from "$lib/components/layout/ThemeToggle.svelte";
	import LanguageSwitcher from "$lib/components/layout/LanguageSwitcher.svelte";
	import { t } from "$lib/i18n/index.js";
	import { onMount, tick } from "svelte";
	import { SvelteSet } from "svelte/reactivity";
	import { applyAction, deserialize } from "$app/forms";
	import type { PageProps } from "./$types";
	import { ApiClientError } from "#lib/api/http.ts";
	import { getSessionUserDisplayName } from "#lib/contracts/auth.ts";
	import { fetchCashierCatalog } from "#lib/api/pos.ts";
	import {
		formatRupiah,
		round2,
		toNumber,
		type CheckoutItemInput,
		type CheckoutPayload,
		type PosCatalogCategory,
		type PosCatalogItem,
		type PosPaymentMethod,
		type PosReceipt,
		type PosSettingDto,
	} from "#lib/contracts/pos.ts";
	import { getMasterState } from "$lib/state/master.svelte.js";

	import StoreIcon from "@lucide/svelte/icons/store";
	import SearchIcon from "@lucide/svelte/icons/search";
	import PlusIcon from "@lucide/svelte/icons/plus";
	import MinusIcon from "@lucide/svelte/icons/minus";
	import Trash2Icon from "@lucide/svelte/icons/trash-2";
	import ShoppingCartIcon from "@lucide/svelte/icons/shopping-cart";
	import QrCodeIcon from "@lucide/svelte/icons/qr-code";
	import BanknoteIcon from "@lucide/svelte/icons/banknote";
	import PrinterIcon from "@lucide/svelte/icons/printer";
	import CheckIcon from "@lucide/svelte/icons/check";
	import XIcon from "@lucide/svelte/icons/x";
	import ClockIcon from "@lucide/svelte/icons/clock";
	import UserIcon from "@lucide/svelte/icons/user";
	import PackageIcon from "@lucide/svelte/icons/package";

	interface CartLine {
		variantId: string;
		productId: string;
		sku: string;
		productName: string;
		variantName: string;
		imageUrl: string | null;
		unitPrice: number;
		qty: number;
		discountAmount: number;
		maxStock: number;
	}

	interface CashierActionOutcome {
		receipt: PosReceipt | null;
		message: string | null;
	}

	const master = getMasterState();

	let { data }: PageProps = $props();

	let settings = $state<PosSettingDto | null>(null);
	let warehouseId = $state("");
	let catalogItems = $state<PosCatalogItem[]>([]);
	let categories = $state<PosCatalogCategory[]>([]);
	let isLoadingCatalog = $state(false);
	let catalogRequestId = 0;
	let catalogInitialized = false;
	let lastSearchQuery = "";
	let hasHydratedLoad = false;

	const failedImages = new SvelteSet<string>();

	let toast = $state<{ type: "success" | "error"; message: string } | null>(null);
	let toastTimer: ReturnType<typeof setTimeout> | undefined;

	const activeWarehouseName = $derived.by(() => {
		const defaultName = settings?.defaultWarehouse?.name;
		if (defaultName) return defaultName;
		return (
			master.activeWarehouses.find((warehouse) => warehouse.id === warehouseId)
				?.name ?? "—"
		);
	});

	const cashierName = $derived(
		getSessionUserDisplayName(data.user, t("cashier.cashierFallback")),
	);
	const taxPercentage = $derived(
		Number(settings?.defaultTaxPercentage ?? 0) || 0,
	);
	const allowManualItemDiscount = $derived(
		settings?.allowManualItemDiscount === true,
	);

	// Search & Category states
	let searchQuery = $state("");
	let selectedCategory = $state<string>("all");

	// Cart items
	let cart = $state<CartLine[]>([]);
	let paymentMethod = $state<PosPaymentMethod>("QRIS");
	let cashReceived = $state<number | undefined>(undefined);

	// Checkout & Receipt
	let isSubmitting = $state(false);
	let receipt = $state<PosReceipt | null>(null);
	let isReceiptOpen = $state(false);

	// Live Time
	let currentTime = $state(
		new Date().toLocaleTimeString("id-ID", {
			hour: "2-digit",
			minute: "2-digit",
		}),
	);

	onMount(() => {
		const interval = setInterval(() => {
			currentTime = new Date().toLocaleTimeString("id-ID", {
				hour: "2-digit",
				minute: "2-digit",
			});
		}, 20000);
		return () => clearInterval(interval);
	});

	// Totals
	const subtotal = $derived.by(() =>
		cart.reduce((sum, line) => sum + line.unitPrice * line.qty, 0),
	);

	const discountTotal = $derived.by(() =>
		cart.reduce((sum, line) => sum + lineDiscount(line), 0),
	);

	const taxableAmount = $derived.by(() => Math.max(0, subtotal - discountTotal));

	const taxAmount = $derived.by(() =>
		round2((taxableAmount * taxPercentage) / 100),
	);

	const totalAmount = $derived.by(() => taxableAmount + taxAmount);

	const totalItemsCount = $derived.by(() =>
		cart.reduce((count, line) => count + line.qty, 0),
	);

	const changeDue = $derived.by(() => {
		if (paymentMethod !== "CASH") return 0;
		return Math.max(0, (cashReceived ?? 0) - totalAmount);
	});

	const canCheckout = $derived.by(
		() =>
			cart.length > 0 &&
			!isSubmitting &&
			(paymentMethod !== "CASH" || (cashReceived ?? 0) >= totalAmount),
	);

	$effect(() => {
		if (hasHydratedLoad) return;
		hasHydratedLoad = true;

		settings = data.settings;
		if (data.settingsError) {
			showToast("error", t("cashier.settingsLoadFailed"));
		}

		warehouseId =
			settings?.defaultWarehouseId ??
			settings?.defaultWarehouse?.id ??
			master.activeWarehouses[0]?.id ??
			"";

		catalogInitialized = true;
		lastSearchQuery = searchQuery.trim();
		void loadCatalog();
	});

	$effect(() => {
		const query = searchQuery.trim();
		if (!catalogInitialized || query === lastSearchQuery) return;

		const timer = setTimeout(() => {
			lastSearchQuery = query;
			void loadCatalog();
		}, 300);

		return () => clearTimeout(timer);
	});

	function showToast(type: "success" | "error", message: string) {
		toast = { type, message };
		if (toastTimer) clearTimeout(toastTimer);
		toastTimer = setTimeout(() => {
			toast = null;
		}, 3200);
	}

	function isRecord(value: unknown): value is Record<string, unknown> {
		return typeof value === "object" && value !== null && !Array.isArray(value);
	}

	function resolveErrorMessage(error: unknown, fallback: string): string {
		if (error instanceof ApiClientError && error.message.trim()) {
			return error.message;
		}
		if (error instanceof Error && error.message.trim()) return error.message;
		if (typeof error === "string" && error.trim()) return error;
		return fallback;
	}

	async function loadCatalog(options: { showSpinner?: boolean } = {}) {
		const requestId = ++catalogRequestId;
		if (options.showSpinner !== false) isLoadingCatalog = true;

		try {
			const response = await fetchCashierCatalog({
				warehouseId: warehouseId || undefined,
				search: searchQuery.trim() || undefined,
				categoryId: selectedCategory === "all" ? undefined : selectedCategory,
			});
			if (requestId !== catalogRequestId) return;

			catalogItems = response.items;
			const merged = new Map(
				categories.map((category) => [category.id, category]),
			);
			for (const category of response.categories) {
				merged.set(category.id, category);
			}
			categories = [...merged.values()];
		} catch (error) {
			if (requestId !== catalogRequestId) return;
			catalogItems = [];
			showToast("error", resolveErrorMessage(error, t("cashier.loadFailed")));
		} finally {
			if (requestId === catalogRequestId) isLoadingCatalog = false;
		}
	}

	function selectCategory(categoryId: string) {
		if (selectedCategory === categoryId) return;
		selectedCategory = categoryId;
		void loadCatalog();
	}

	async function submitCashierAction(
		actionName: string,
		formData: FormData,
	): Promise<CashierActionOutcome> {
		const response = await fetch(`?/${actionName}`, {
			method: "POST",
			body: formData,
			headers: {
				accept: "application/json",
				"x-sveltekit-action": "true",
			},
		});

		const result = deserialize(await response.text());
		await applyAction(result);

		if (result.type === "success") {
			const rawData: unknown = result.data;
			const successData = isRecord(rawData) ? rawData : null;
			const rawReceipt: unknown = successData?.receipt;
			const receiptRecord = isRecord(rawReceipt) ? rawReceipt : null;
			return {
				receipt: receiptRecord
					? (receiptRecord as unknown as PosReceipt)
					: null,
				message: null,
			};
		}

		if (result.type === "failure") {
			const rawData: unknown = result.data;
			const failureData = isRecord(rawData) ? rawData : null;
			const rawMessage: unknown = failureData?.message;
			const message =
				typeof rawMessage === "string" && rawMessage.trim().length > 0
					? rawMessage
					: null;
			return { receipt: null, message };
		}

		if (result.type === "error") {
			const rawError: unknown = result.error;
			const errorRecord = isRecord(rawError) ? rawError : null;
			const rawMessage: unknown = errorRecord?.message;
			const message =
				typeof rawMessage === "string" && rawMessage.trim().length > 0
					? rawMessage
					: null;
			return { receipt: null, message };
		}

		return { receipt: null, message: null };
	}

	function isUnavailable(item: PosCatalogItem): boolean {
		return item.stockOnHand <= 0 || item.sellingPrice == null;
	}

	function lineDiscount(line: CartLine): number {
		return Math.min(
			Math.max(line.discountAmount || 0, 0),
			line.unitPrice * line.qty,
		);
	}

	function addToCart(product: PosCatalogItem) {
		if (isUnavailable(product)) return;

		const existing = cart.find((line) => line.variantId === product.variantId);
		if (existing) {
			if (existing.qty >= existing.maxStock) return;
			cart = cart.map((line) =>
				line.variantId === product.variantId
					? { ...line, qty: line.qty + 1 }
					: line,
			);
			return;
		}

		cart = [
			...cart,
			{
				variantId: product.variantId,
				productId: product.productId,
				sku: product.sku,
				productName: product.productName,
				variantName: product.variantName,
				imageUrl: product.imageUrl ?? null,
				unitPrice: toNumber(product.sellingPrice),
				qty: 1,
				discountAmount: 0,
				maxStock: product.stockOnHand,
			},
		];
	}

	function updateQty(variantId: string, delta: number) {
		cart = cart.flatMap((line) => {
			if (line.variantId !== variantId) return [line];
			const nextQty = line.qty + delta;
			if (nextQty <= 0) return [];
			if (delta > 0 && line.qty >= line.maxStock) return [line];
			return [{ ...line, qty: Math.min(nextQty, line.maxStock) }];
		});
	}

	function updateDiscount(variantId: string, rawValue: string) {
		const numeric = Number(rawValue);
		cart = cart.map((line) => {
			if (line.variantId !== variantId) return line;
			const maxDiscount = line.unitPrice * line.qty;
			const clamped = Number.isFinite(numeric)
				? Math.min(Math.max(numeric, 0), maxDiscount)
				: 0;
			return { ...line, discountAmount: clamped };
		});
	}

	function clearCart() {
		cart = [];
		cashReceived = undefined;
	}

	function formatReceiptDate(value: string): string {
		const date = new Date(value);
		if (Number.isNaN(date.getTime())) return value;
		return `${date.toLocaleDateString("id-ID")} ${date.toLocaleTimeString(
			"id-ID",
			{
				hour: "2-digit",
				minute: "2-digit",
			},
		)}`;
	}

	async function handleCheckout() {
		if (!canCheckout) return;
		isSubmitting = true;

		try {
			const items: CheckoutItemInput[] = cart.map((line) => {
				const item: CheckoutItemInput = {
					variantId: line.variantId,
					qty: line.qty,
				};
				if (settings?.allowManualItemDiscount === true) {
					const discount = lineDiscount(line);
					if (discount > 0) item.discountAmount = discount;
				}
				return item;
			});

			const payload: CheckoutPayload = {
				paymentMethod,
				items,
			};
			if (warehouseId) payload.warehouseId = warehouseId;
			if (paymentMethod === "CASH" && cashReceived !== undefined) {
				payload.cashReceived = cashReceived;
			}

			const formData = new FormData();
			formData.set("payload", JSON.stringify(payload));

			const outcome = await submitCashierAction("checkout", formData);
			if (!outcome.receipt) {
				showToast("error", outcome.message ?? t("cashier.checkoutFailed"));
				return;
			}

			const nextReceipt = outcome.receipt;
			receipt = nextReceipt;
			isReceiptOpen = true;
			cart = [];
			cashReceived = undefined;
			void loadCatalog({ showSpinner: false });
			showToast("success", t("cashier.paymentSuccess"));

			await tick();
			if (nextReceipt.autoPrintReceipt) window.print();
		} catch (error) {
			showToast(
				"error",
				resolveErrorMessage(error, t("cashier.checkoutFailed")),
			);
		} finally {
			isSubmitting = false;
		}
	}

	function startNewOrder() {
		isReceiptOpen = false;
		paymentMethod = "QRIS";
		cashReceived = undefined;
	}
</script>

<svelte:head>
	<title>{t("cashier.title")} | Cronsyst POS</title>
</svelte:head>

<div
	class="min-h-screen flex flex-col bg-background text-foreground selection:bg-primary selection:text-white"
>
	<!-- Standalone POS Header Bar -->
	<header
		class="h-16 border-b border-border/80 bg-card px-4 sm:px-6 flex items-center justify-between gap-4 shrink-0 shadow-xs"
	>
		<!-- Left: Back Button & Branding -->
		<div class="flex items-center gap-3">
			<div class="flex items-center gap-2">
				<div
					class="size-8 rounded-lg bg-primary text-white flex items-center justify-center shadow-xs"
				>
					<StoreIcon class="size-4" />
				</div>
				<div>
					<h1
						class="font-heading font-bold text-sm tracking-tight leading-none text-foreground"
					>
						Cronsyst POS
					</h1>
					<p class="text-[11px] text-muted-foreground mt-0.5">
						Register #01 • {activeWarehouseName}
					</p>
				</div>
			</div>
		</div>

		<!-- Right: Status, Time, Theme & i18n -->
		<div class="flex items-center gap-2.5">
			<div
				class="hidden md:flex items-center gap-2 px-2.5 py-1 rounded-lg border border-border/60 bg-muted/40 text-xs"
			>
				<ClockIcon class="size-3.5 text-muted-foreground" />
				<span class="font-mono font-medium">{currentTime}</span>
			</div>

			<div
				class="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-border/60 bg-muted/40 text-xs"
			>
				<UserIcon class="size-3.5 text-primary" />
				<span class="font-medium">{cashierName}</span>
			</div>

			<LanguageSwitcher />
			<ThemeToggle />
		</div>
	</header>

	<!-- Main Cashier Split Screen -->
	<div class="flex-1 flex flex-col lg:flex-row overflow-hidden">
		<!-- Left / Center: Catalog & Products Grid (2/3 width) -->
		<main
			class="flex-1 flex flex-col overflow-y-auto p-4 sm:p-6 space-y-4 border-r border-border/70"
		>
			<!-- Top Filter Bar -->
			<div class="space-y-3">
				<!-- Search Input -->
				<div class="relative w-full">
					<SearchIcon
						class="absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-muted-foreground"
					/>
					<Input
						type="text"
						bind:value={searchQuery}
						placeholder={t("cashier.searchProduct")}
						class="h-10 pl-10 pr-9 text-xs sm:text-sm bg-card shadow-xs"
					/>
					{#if searchQuery}
						<button
							type="button"
							onclick={() => (searchQuery = "")}
							class="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
						>
							<XIcon class="size-4" />
						</button>
					{/if}
				</div>

				<!-- Category Horizontal Pills -->
				<div
					class="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none"
				>
					<button
						type="button"
						onclick={() => selectCategory("all")}
						class="px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer {selectedCategory ===
						'all'
							? 'bg-primary text-white shadow-xs'
							: 'bg-card border border-border text-foreground hover:bg-muted'}"
					>
						{t("cashier.allCategories")}
					</button>
					{#each categories as category (category.id)}
						<button
							type="button"
							onclick={() => selectCategory(category.id)}
							class="px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer {selectedCategory ===
							category.id
								? 'bg-primary text-white shadow-xs'
								: 'bg-card border border-border text-foreground hover:bg-muted'}"
						>
							{category.name}
						</button>
					{/each}
				</div>
			</div>

			<!-- Product Grid -->
			{#if isLoadingCatalog}
				<div
					class="text-center py-12 text-muted-foreground text-xs flex items-center justify-center gap-2"
				>
					<PackageIcon class="size-4 animate-pulse" />
					<span>{t("cashier.loadingCatalog")}</span>
				</div>
			{:else if catalogItems.length === 0}
				<div class="text-center py-12 text-muted-foreground text-xs">
					<PackageIcon class="size-8 mx-auto mb-2 opacity-50" />
					<p>
						{searchQuery.trim()
							? t("cashier.searchEmpty")
							: t("cashier.catalogEmpty")}
					</p>
				</div>
			{:else}
				<div class="grid grid-cols-3 sm:grid-cols-4 xl:grid-cols-5 gap-3.5">
					{#each catalogItems as product (product.variantId)}
						{const unavailable = $derived(isUnavailable(product))}
						{const imageUrl = $derived(product.imageUrl?.trim() ?? "")}
						<div
							role="button"
							tabindex={unavailable ? -1 : 0}
							aria-disabled={unavailable}
							onclick={() => addToCart(product)}
							onkeydown={(e) => {
								if (unavailable) return;
								if (e.key === "Enter" || e.key === " ") {
									e.preventDefault();
									addToCart(product);
								}
							}}
							class="group flex flex-col text-left p-3 rounded-xl border border-border/80 bg-card transition-all relative {unavailable
								? 'opacity-50 pointer-events-none cursor-not-allowed'
								: 'hover:border-primary hover:shadow-md cursor-pointer'}"
						>
							<!-- Image Container -->
							<div
								class="aspect-square w-full rounded-lg overflow-hidden bg-muted/40 mb-2.5 relative"
							>
								{#if imageUrl && !failedImages.has(product.variantId)}
									<img
										src={imageUrl}
										alt={product.productName}
										class="size-full object-cover group-hover:scale-105 transition-transform"
										onerror={() => failedImages.add(product.variantId)}
									/>
								{:else}
									<div
										class="size-full flex items-center justify-center"
									>
										<PackageIcon
											class="size-8 text-muted-foreground"
										/>
									</div>
								{/if}

								{#if unavailable}
									<span
										class="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-md bg-red-600 text-[9px] font-semibold text-white"
									>
										{t("cashier.outOfStock")}
									</span>
								{/if}

								<span
									class="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded-md bg-black/60 text-[9px] font-mono text-white backdrop-blur-xs"
								>
									{t("cashier.stockAvailable", {
										count: product.stockOnHand,
									})}
								</span>
							</div>

							<!-- Info -->
							<div class="flex-1 flex flex-col justify-between">
								<div>
									<span
										class="text-[10px] font-mono text-muted-foreground block truncate"
									>
										{product.sku}
									</span>
									<h3
										class="font-medium text-xs text-foreground line-clamp-2 leading-snug group-hover:text-primary transition-colors"
									>
										{product.productName}
									</h3>
									{#if product.variantName && product.variantName !== "Default"}
										<p
											class="text-[10px] text-muted-foreground truncate mt-0.5"
										>
											{product.variantName}
										</p>
									{/if}
								</div>

								<div
									class="mt-2 pt-2 border-t border-border/50 flex items-center justify-between"
								>
									<span
										class="font-mono font-bold text-xs text-primary"
									>
										{product.sellingPrice == null
											? "—"
											: formatRupiah(product.sellingPrice)}
									</span>
									<div
										class="size-6 rounded-md bg-primary/10 text-primary group-hover:bg-primary group-hover:text-white flex items-center justify-center transition-colors"
									>
										<PlusIcon class="size-3.5" />
									</div>
								</div>
							</div>
						</div>
					{/each}
				</div>
			{/if}
		</main>

		<!-- Right: Current Order & Checkout Drawer (1/3 width, min-w 380px) -->
		<aside
			class="w-full lg:w-96 xl:w-105 bg-card flex flex-col shrink-0 shadow-lg border-t lg:border-t-0"
		>
			<!-- Order Header -->
			<div
				class="p-4 border-b border-border/80 flex items-center justify-between"
			>
				<div class="flex items-center gap-2">
					<ShoppingCartIcon class="size-4 text-primary" />
					<h2 class="font-heading font-bold text-sm text-foreground">
						{t("cashier.cartTitle")}
					</h2>
					<span
						class="px-2 py-0.5 rounded-full bg-primary/10 text-primary text-[11px] font-mono font-semibold"
					>
						{totalItemsCount}
					</span>
				</div>

				{#if cart.length > 0}
					<Button.Root
						type="button"
						variant="ghost"
						size="xs"
						onclick={clearCart}
						class="text-[11px] text-muted-foreground hover:text-red-500 cursor-pointer"
					>
						{t("cashier.clearCart")}
					</Button.Root>
				{/if}
			</div>

			<!-- Cart Items List (Scrollable) -->
			<div
				class="flex-1 overflow-y-auto p-4 space-y-3 min-h-60 max-h-[42vh] lg:max-h-none"
			>
				{#each cart as line (line.variantId)}
					<div
						class="p-2.5 rounded-xl border border-border/80 bg-muted/20 space-y-2"
					>
						<div class="flex items-center gap-3">
							<div
								class="size-12 rounded-lg border border-border/80 bg-background overflow-hidden shrink-0"
							>
								{#if line.imageUrl && !failedImages.has(line.variantId)}
									<img
										src={line.imageUrl}
										alt={line.productName}
										class="size-full object-cover"
										onerror={() => failedImages.add(line.variantId)}
									/>
								{:else}
									<PackageIcon
										class="size-5 m-auto text-muted-foreground"
									/>
								{/if}
							</div>

							<div class="min-w-0 flex-1">
								<h4
									class="font-medium text-xs text-foreground truncate"
								>
									{line.productName}
								</h4>
								{#if line.variantName && line.variantName !== "Default"}
									<p
										class="text-[10px] text-muted-foreground truncate"
									>
										{line.variantName}
									</p>
								{/if}
								<p
									class="font-mono text-[10px] text-muted-foreground"
								>
									{line.sku}
								</p>
								<p
									class="font-mono font-bold text-xs text-primary mt-0.5"
								>
									{formatRupiah(
										line.unitPrice * line.qty - lineDiscount(line),
									)}
								</p>
							</div>

							<!-- Qty Controls -->
							<div
								class="flex items-center gap-1.5 shrink-0 bg-background border border-border/80 rounded-lg p-1"
							>
								<button
									type="button"
									onclick={() => updateQty(line.variantId, -1)}
									class="size-6 rounded flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer"
								>
									{#if line.qty === 1}
										<Trash2Icon class="size-3 text-red-500" />
									{:else}
										<MinusIcon class="size-3" />
									{/if}
								</button>
								<span
									class="font-mono font-bold text-xs px-1 min-w-5 text-center"
									>{line.qty}</span
								>
								<button
									type="button"
									onclick={() => updateQty(line.variantId, 1)}
									disabled={line.qty >= line.maxStock}
									class="size-6 rounded flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
								>
									<PlusIcon class="size-3" />
								</button>
							</div>
						</div>

						{#if allowManualItemDiscount}
							<div class="flex items-center justify-between gap-2">
								<span class="text-[10px] text-muted-foreground"
									>{t("cashier.itemDiscount")}</span
								>
								<Input
									type="number"
									min="0"
									max={line.unitPrice * line.qty}
									step="100"
									value={line.discountAmount}
									oninput={(event) =>
										updateDiscount(
											line.variantId,
											(event.currentTarget as unknown as HTMLInputElement)
												.value,
										)}
									class="h-7 w-28 font-mono text-xs text-right"
								/>
							</div>
						{/if}
					</div>
				{/each}

				{#if cart.length === 0}
					<div
						class="h-full flex flex-col items-center justify-center text-center p-6 text-muted-foreground"
					>
						<div
							class="size-12 rounded-full bg-muted flex items-center justify-center mb-2"
						>
							<ShoppingCartIcon class="size-6 stroke-1" />
						</div>
						<p class="font-semibold text-xs text-foreground">
							{t("cashier.cartEmpty")}
						</p>
						<p class="text-[11px] mt-1 max-w-52">
							{t("cashier.cartEmptyHint")}
						</p>
					</div>
				{/if}
			</div>

			<!-- Checkout Drawer Footer -->
			<div class="p-4 border-t border-border/80 bg-card space-y-3.5">
				<!-- Subtotals & Tax Breakdown -->
				<div
					class="space-y-1.5 text-xs text-muted-foreground border-b border-border/60 pb-3"
				>
					<div class="flex justify-between">
						<span>{t("cashier.subtotal")}</span>
						<span class="font-mono font-medium text-foreground"
							>{formatRupiah(subtotal)}</span
						>
					</div>
					{#if discountTotal > 0}
						<div class="flex justify-between">
							<span>{t("cashier.discount")}</span>
							<span class="font-mono font-medium text-red-500"
								>-{formatRupiah(discountTotal)}</span
							>
						</div>
					{/if}
					<div class="flex justify-between">
						<span>{t("cashier.tax", { percentage: taxPercentage })}</span>
						<span class="font-mono font-medium text-foreground"
							>{formatRupiah(taxAmount)}</span
						>
					</div>
					<div
						class="flex justify-between text-sm font-bold text-foreground pt-1.5"
					>
						<span>{t("cashier.total")}</span>
						<span class="font-mono text-lg text-primary"
							>{formatRupiah(totalAmount)}</span
						>
					</div>
				</div>

				<!-- Payment Method Selector -->
				<div class="space-y-1.5">
					<Label class="text-[11px] font-semibold text-foreground">
						{t("cashier.selectPaymentMethod")}
					</Label>
					<div class="grid grid-cols-2 gap-1.5">
						<button
							type="button"
							onclick={() => (paymentMethod = "QRIS")}
							class="flex flex-col items-center gap-1 p-2 rounded-lg border text-xs font-medium cursor-pointer transition-all {paymentMethod ===
							'QRIS'
								? 'border-primary bg-primary/10 text-primary font-bold'
								: 'border-border/80 hover:bg-muted text-muted-foreground'}"
						>
							<QrCodeIcon class="size-4" />
							<span class="text-[10px]">{t("cashier.qris")}</span>
						</button>
						<button
							type="button"
							onclick={() => (paymentMethod = "CASH")}
							class="flex flex-col items-center gap-1 p-2 rounded-lg border text-xs font-medium cursor-pointer transition-all {paymentMethod ===
							'CASH'
								? 'border-primary bg-primary/10 text-primary font-bold'
								: 'border-border/80 hover:bg-muted text-muted-foreground'}"
						>
							<BanknoteIcon class="size-4" />
							<span class="text-[10px]">{t("cashier.cash")}</span>
						</button>
					</div>
				</div>

				<!-- Cash Tender & Change Due -->
				{#if paymentMethod === "CASH" && cart.length > 0}
					<div
						class="p-2.5 rounded-lg border border-border/80 bg-muted/20 space-y-2 text-xs"
					>
						<div class="flex items-center justify-between">
							<span class="text-[11px] text-muted-foreground"
								>{t("cashier.amountPaid")}:</span
							>
							<Input
								type="number"
								min="0"
								step="1000"
								bind:value={cashReceived}
								placeholder={String(totalAmount)}
								class="h-7 w-32 font-mono text-xs text-right"
							/>
						</div>
						<div
							class="flex items-center justify-between font-semibold pt-1 border-t border-border/50"
						>
							<span class="text-[11px] text-foreground"
								>{t("cashier.changeDue")}:</span
							>
							<span class="font-mono text-emerald-600 font-bold"
								>{formatRupiah(changeDue)}</span
							>
						</div>
						{#if (cashReceived ?? 0) < totalAmount}
							<p class="text-[10px] text-red-500">
								{t("cashier.cashInsufficient")}
							</p>
						{/if}
					</div>
				{/if}

				<!-- Charge Button -->
				<Button.Root
					type="button"
					onclick={handleCheckout}
					disabled={!canCheckout}
					class="w-full h-11 text-sm font-bold bg-primary text-white hover:bg-primary/90 shadow-md cursor-pointer disabled:opacity-50 disabled:pointer-events-none"
				>
					<span>
						{isSubmitting
							? t("cashier.processing")
							: `${t("cashier.checkoutBtn")} • ${formatRupiah(totalAmount)}`}
					</span>
				</Button.Root>
			</div>
		</aside>
	</div>
</div>

<!-- Payment Successful Receipt Modal -->
<Dialog.Root bind:open={isReceiptOpen}>
	<Dialog.Content class="max-w-md p-6 sm:rounded-2xl">
		{#if receipt}
			<div class="text-center space-y-3">
				<div
					class="size-14 rounded-full bg-emerald-500/10 text-emerald-600 flex items-center justify-center mx-auto animate-in zoom-in-75"
				>
					<CheckIcon class="size-8" />
				</div>

				<Dialog.Title
					class="font-heading text-xl font-bold text-foreground"
				>
					{t("cashier.paymentSuccess")}
				</Dialog.Title>

				<Dialog.Description class="text-xs text-muted-foreground">
					{t("cashier.paymentSuccessDesc", {
						id: receipt.code,
					})}
				</Dialog.Description>
			</div>

			<!-- Digital Receipt Paper Style -->
			<div
				class="my-4 p-4 rounded-xl border border-dashed border-border/80 bg-muted/20 space-y-3 text-xs"
			>
				<div class="space-y-1 border-b border-border/60 pb-2">
					<div
						class="flex justify-between items-center text-[11px] text-muted-foreground"
					>
						<span class="font-mono font-bold text-foreground"
							>{receipt.code}</span
						>
						<span class="font-mono"
							>{formatReceiptDate(receipt.createdAt)}</span
						>
					</div>
					<div
						class="flex justify-between items-center text-[10px] text-muted-foreground"
					>
						<span>{receipt.warehouse.name}</span>
						<span
							>{receipt.cashier.fullName ??
								receipt.cashier.username}</span
						>
					</div>
				</div>

				<div class="space-y-1.5 divide-y divide-border/40">
					{#each receipt.items as item (item.id)}
						<div
							class="flex justify-between items-start gap-2 pt-1.5"
						>
							<div class="min-w-0 pr-2">
								<p
									class="font-medium text-xs text-foreground truncate"
								>
									{item.productName}
								</p>
								{#if item.variantName && item.variantName !== "Default"}
									<p
										class="text-[10px] text-muted-foreground truncate"
									>
										{item.variantName}
									</p>
								{/if}
								<p
									class="font-mono text-[10px] text-muted-foreground"
								>
									{item.qty} × {formatRupiah(item.unitPrice)}
								</p>
							</div>
							<span class="font-mono font-medium text-foreground"
								>{formatRupiah(item.lineTotal)}</span
							>
						</div>
					{/each}
				</div>

				<div class="border-t border-border/70 pt-2 space-y-1">
					<div
						class="flex justify-between text-muted-foreground text-[11px]"
					>
						<span>{t("cashier.subtotal")}</span>
						<span class="font-mono"
							>{formatRupiah(receipt.subtotal)}</span
						>
					</div>
					{#if toNumber(receipt.discountTotal) > 0}
						<div
							class="flex justify-between text-muted-foreground text-[11px]"
						>
							<span>{t("cashier.discount")}</span>
							<span class="font-mono"
								>-{formatRupiah(receipt.discountTotal)}</span
							>
						</div>
					{/if}
					<div
						class="flex justify-between text-muted-foreground text-[11px]"
					>
						<span
							>{t("cashier.tax", {
								percentage: toNumber(receipt.taxPercentage),
							})}</span
						>
						<span class="font-mono"
							>{formatRupiah(receipt.taxAmount)}</span
						>
					</div>
					<div
						class="flex justify-between font-bold text-sm text-foreground pt-1 border-t border-border/60"
					>
						<span>{t("cashier.total")}</span>
						<span class="font-mono text-primary"
							>{formatRupiah(receipt.totalAmount)}</span
						>
					</div>
					<div
						class="flex justify-between text-[11px] text-muted-foreground pt-0.5"
					>
						<span>{t("pos.transaction.paymentMethod")}:</span>
						<span class="font-semibold text-foreground"
							>{receipt.paymentMethod}</span
						>
					</div>
					{#if receipt.paymentMethod === "CASH"}
						<div
							class="flex justify-between text-[11px] text-muted-foreground"
						>
							<span>{t("cashier.cashReceived")}:</span>
							<span class="font-mono text-foreground"
								>{formatRupiah(receipt.cashReceived)}</span
							>
						</div>
						<div
							class="flex justify-between text-[11px] text-muted-foreground"
						>
							<span>{t("cashier.changeDue")}:</span>
							<span class="font-mono text-foreground"
								>{formatRupiah(receipt.changeDue)}</span
							>
						</div>
					{/if}
				</div>
			</div>

			<Dialog.Footer class="flex flex-col sm:flex-row gap-2">
				<Button.Root
					type="button"
					variant="outline"
					size="sm"
					onclick={() => window.print()}
					class="h-9 gap-1.5 text-xs font-semibold cursor-pointer w-full sm:w-auto"
				>
					<PrinterIcon class="size-4" />
					<span>{t("cashier.printReceipt")}</span>
				</Button.Root>
				<Button.Root
					type="button"
					size="sm"
					onclick={startNewOrder}
					class="h-9 gap-1.5 text-xs font-bold bg-primary text-white hover:bg-primary/90 cursor-pointer w-full sm:flex-1"
				>
					<span>{t("cashier.newTransaction")}</span>
				</Button.Root>
			</Dialog.Footer>
		{/if}
	</Dialog.Content>
</Dialog.Root>

{#if toast}
	<div
		class="fixed bottom-6 right-6 z-50 flex items-center gap-2 rounded-lg border px-4 py-3 text-xs font-medium shadow-lg {toast.type ===
		'success'
			? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700'
			: 'border-red-500/40 bg-red-500/10 text-red-700'}"
		role="status"
	>
		{#if toast.type === "success"}
			<CheckIcon class="size-4" />
		{:else}
			<XIcon class="size-4" />
		{/if}
		<span>{toast.message}</span>
	</div>
{/if}

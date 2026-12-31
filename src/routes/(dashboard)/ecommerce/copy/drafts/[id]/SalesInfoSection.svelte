<script lang="ts">
	import LoaderCircle from '@lucide/svelte/icons/loader-circle';
	import UploadCloud from '@lucide/svelte/icons/upload-cloud';
	import X from '@lucide/svelte/icons/x';
	import {
		Card,
		CardContent,
		CardDescription,
		CardHeader,
		CardTitle
	} from '#lib/components/ui/card/index.ts';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { Input } from '#lib/components/ui/input/index.ts';
	import { Label } from '#lib/components/ui/label/index.ts';
	import { isAllowedImageType, uploadImageToBackend } from '$lib/utils/image-upload.ts';
	import {
		createEmptyDimension,
		rebuildVariantsFromTiers,
		type TierDraft,
		type VariantRowDraft,
		type WholesaleRowDraft
	} from './shopee-draft-state.ts';

	type Props = {
		variants?: VariantRowDraft[];
		tierVariations?: TierDraft[];
		useVariantShipping: boolean;
		minPurchaseLimit?: string;
		wholesale?: WholesaleRowDraft[];
		singlePrice?: string;
		singleStock?: string;
		disabled?: boolean;
	};

	let {
		variants = $bindable<VariantRowDraft[]>([]),
		tierVariations = $bindable<TierDraft[]>([]),
		useVariantShipping,
		minPurchaseLimit = $bindable<string>(''),
		wholesale = $bindable<WholesaleRowDraft[]>([]),
		singlePrice = $bindable<string>(''),
		singleStock = $bindable<string>(''),
		disabled = false
	}: Props = $props();

	let uploadingImageIndex = $state<number | null>(null);
	let imageError = $state('');
	let pendingOptionNames = $state<Record<number, string>>({});
	let bulkPrice = $state('');
	let bulkStock = $state('');
	let bulkWeight = $state('');
	let bulkLength = $state('');
	let bulkWidth = $state('');
	let bulkHeight = $state('');

	const hasBulkValues = $derived(
		bulkPrice.trim() !== '' ||
			bulkStock.trim() !== '' ||
			(useVariantShipping &&
				(bulkWeight.trim() !== '' ||
					bulkLength.trim() !== '' ||
					bulkWidth.trim() !== '' ||
					bulkHeight.trim() !== ''))
	);

	function variantDisplayLabel(variant: VariantRowDraft, index: number): string {
		const name = variant.name.trim();
		return name === '' ? `Varian ${index + 1}` : name;
	}

	function withAdjustedTierIndexes(rows: VariantRowDraft[], tierCount: number): VariantRowDraft[] {
		return rows.map((row) => {
			const indexes = row.tierIndexes.slice(0, tierCount);
			while (indexes.length < tierCount) {
				indexes.push(0);
			}
			return { ...row, tierIndexes: indexes };
		});
	}

	function syncVariantsFromTiers(): void {
		variants = rebuildVariantsFromTiers(
			tierVariations,
			withAdjustedTierIndexes(variants, tierVariations.length)
		);
	}

	function activateVariations(): void {
		if (disabled || tierVariations.length > 0) {
			return;
		}
		const nextTiers: TierDraft[] = [
			{
				variationName: '',
				variationOptions: [{ variationOptionName: '', imageUrl: '' }]
			}
		];
		const seed: VariantRowDraft[] =
			variants.length > 0
				? variants.map((row) => ({ ...row, tierIndexes: [0] }))
				: [
						{
							externalVariantId: null,
							sku: '',
							name: '',
							price: singlePrice,
							stock: singleStock,
							weightGram: '',
							imageUrl: '',
							dimension: createEmptyDimension(),
							tierIndexes: [0]
						}
					];
		const rebuilt = rebuildVariantsFromTiers(nextTiers, seed);
		const singleVariant = rebuilt[0];
		if (singleVariant !== undefined) {
			if (singleVariant.price.trim() === '') {
				singleVariant.price = singlePrice;
			}
			if (singleVariant.stock.trim() === '') {
				singleVariant.stock = singleStock;
			}
		}
		tierVariations = nextTiers;
		variants = rebuilt;
		pendingOptionNames = {};
	}

	function addTier(): void {
		if (disabled || tierVariations.length >= 2) {
			return;
		}
		tierVariations = [
			...tierVariations,
			{
				variationName: '',
				variationOptions: [{ variationOptionName: '', imageUrl: '' }]
			}
		];
		syncVariantsFromTiers();
		pendingOptionNames = {};
	}

	function removeTier(tierIndex: number): void {
		if (disabled) {
			return;
		}
		const nextTiers = tierVariations.filter((_, index) => index !== tierIndex);
		pendingOptionNames = {};
		if (nextTiers.length === 0) {
			const firstVariant = variants[0];
			if (firstVariant !== undefined) {
				if (firstVariant.price.trim() !== '') {
					singlePrice = firstVariant.price;
				}
				if (firstVariant.stock.trim() !== '') {
					singleStock = firstVariant.stock;
				}
			}
			tierVariations = [];
			variants = [];
			return;
		}
		const existing = variants.map((row) => ({
			...row,
			tierIndexes: row.tierIndexes.filter((_, index) => index !== tierIndex)
		}));
		tierVariations = nextTiers;
		variants = rebuildVariantsFromTiers(nextTiers, existing);
	}

	function handleTierNameInput(tierIndex: number, value: string): void {
		if (disabled) {
			return;
		}
		const tier = tierVariations[tierIndex];
		if (tier === undefined) {
			return;
		}
		tierVariations[tierIndex] = { ...tier, variationName: value };
		syncVariantsFromTiers();
	}

	function getPendingOptionName(tierIndex: number): string {
		return pendingOptionNames[tierIndex] ?? '';
	}

	function setPendingOptionName(tierIndex: number, value: string): void {
		pendingOptionNames[tierIndex] = value;
	}

	function addOption(tierIndex: number): void {
		if (disabled) {
			return;
		}
		const name = getPendingOptionName(tierIndex).trim();
		if (name === '') {
			return;
		}
		const tier = tierVariations[tierIndex];
		if (tier === undefined) {
			return;
		}
		if (tier.variationOptions.some((option) => option.variationOptionName.trim() === name)) {
			return;
		}
		tierVariations[tierIndex] = {
			...tier,
			variationOptions: [...tier.variationOptions, { variationOptionName: name, imageUrl: '' }]
		};
		pendingOptionNames[tierIndex] = '';
		syncVariantsFromTiers();
	}

	function removeOption(tierIndex: number, optionIndex: number): void {
		if (disabled) {
			return;
		}
		const tier = tierVariations[tierIndex];
		if (tier === undefined || tier.variationOptions.length <= 1) {
			return;
		}
		const existing = variants
			.filter((row) => row.tierIndexes[tierIndex] !== optionIndex)
			.map((row) => {
				const indexes = [...row.tierIndexes];
				const currentIndex = indexes[tierIndex];
				if (currentIndex !== undefined && currentIndex > optionIndex) {
					indexes[tierIndex] = currentIndex - 1;
				}
				return { ...row, tierIndexes: indexes };
			});
		tierVariations[tierIndex] = {
			...tier,
			variationOptions: tier.variationOptions.filter((_, index) => index !== optionIndex)
		};
		variants = rebuildVariantsFromTiers(tierVariations, existing);
	}

	function handleOptionNameInput(tierIndex: number, optionIndex: number, value: string): void {
		if (disabled) {
			return;
		}
		const tier = tierVariations[tierIndex];
		if (tier === undefined) {
			return;
		}
		const option = tier.variationOptions[optionIndex];
		if (option === undefined) {
			return;
		}
		tierVariations[tierIndex] = {
			...tier,
			variationOptions: tier.variationOptions.map((entry, index) =>
				index === optionIndex ? { ...entry, variationOptionName: value } : entry
			)
		};
		syncVariantsFromTiers();
	}

	async function handleVariantImageChange(
		index: number,
		input: HTMLInputElement
	): Promise<void> {
		const file = input.files?.[0] ?? null;
		input.value = '';
		if (disabled || file === null || uploadingImageIndex !== null) {
			return;
		}
		if (!isAllowedImageType(file)) {
			imageError = 'Format gambar tidak didukung. Gunakan PNG, JPG, atau WEBP.';
			return;
		}
		const variant = variants[index];
		if (variant === undefined) {
			return;
		}
		uploadingImageIndex = index;
		imageError = '';
		try {
			const result = await uploadImageToBackend(file, { scope: 'variants' });
			const target = variants[index];
			if (target !== undefined && target === variant) {
				target.imageUrl = result.url;
			}
		} catch (error) {
			imageError =
				error instanceof Error && error.message.trim() !== ''
					? `Gagal mengunggah "${file.name}": ${error.message}`
					: `Gagal mengunggah "${file.name}".`;
		} finally {
			uploadingImageIndex = null;
		}
	}

	function clearVariantImage(index: number): void {
		if (disabled) {
			return;
		}
		const variant = variants[index];
		if (variant !== undefined) {
			variant.imageUrl = '';
		}
	}

	function applyBulkValues(): void {
		if (disabled || variants.length === 0) {
			return;
		}
		const price = bulkPrice.trim();
		const stock = bulkStock.trim();
		const weight = bulkWeight.trim();
		const length = bulkLength.trim();
		const width = bulkWidth.trim();
		const height = bulkHeight.trim();
		for (const variant of variants) {
			if (price !== '') {
				variant.price = price;
			}
			if (stock !== '') {
				variant.stock = stock;
			}
			if (!useVariantShipping) {
				continue;
			}
			if (weight !== '') {
				variant.weightGram = weight;
			}
			if (length !== '') {
				variant.dimension.packageLengthCm = length;
			}
			if (width !== '') {
				variant.dimension.packageWidthCm = width;
			}
			if (height !== '') {
				variant.dimension.packageHeightCm = height;
			}
		}
	}

	function addWholesaleRow(): void {
		if (disabled) {
			return;
		}
		wholesale = [...wholesale, { minCount: '', maxCount: '', unitPrice: '' }];
	}

	function removeWholesaleRow(index: number): void {
		if (disabled) {
			return;
		}
		wholesale = wholesale.filter((_, rowIndex) => rowIndex !== index);
	}
</script>

<Card>
	<CardHeader>
		<CardTitle>Informasi Penjualan</CardTitle>
		<CardDescription>
			Atur harga, stok, variasi, minimal pembelian, dan harga grosir produk.
		</CardDescription>
	</CardHeader>
	<CardContent class="space-y-6">
		<section class="space-y-4">
			<div class="space-y-1">
				<h3 class="text-sm font-semibold">Variasi Produk</h3>
				<p class="text-xs text-muted-foreground">
					{#if tierVariations.length === 0}
						Produk dijual dengan satu harga dan stok.
					{:else}
						Maksimal 2 tier variasi. Data tiap varian dapat diisi pada tabel di bawah.
					{/if}
				</p>
			</div>

			{#if tierVariations.length === 0}
				<div class="space-y-3">
					<div class="grid gap-3 sm:grid-cols-2">
						<div class="space-y-1.5">
							<Label for="sales-single-price">Harga (Rp)</Label>
							<Input
								id="sales-single-price"
								type="number"
								min="0"
								step="0.01"
								inputmode="decimal"
								placeholder="Contoh: 99000"
								value={singlePrice}
								disabled={disabled}
								oninput={(event) => {
									singlePrice = event.currentTarget.value;
								}}
							/>
						</div>
						<div class="space-y-1.5">
							<Label for="sales-single-stock">Stok</Label>
							<Input
								id="sales-single-stock"
								type="number"
								min="0"
								step="1"
								inputmode="numeric"
								placeholder="Contoh: 100"
								value={singleStock}
								disabled={disabled}
								oninput={(event) => {
									singleStock = event.currentTarget.value;
								}}
							/>
						</div>
					</div>
					<div class="flex flex-wrap items-center gap-3">
						<Button
							type="button"
							variant="outline"
							size="sm"
							disabled={disabled}
							onclick={activateVariations}
						>
							Aktifkan Variasi
						</Button>
						<p class="text-xs text-muted-foreground">
							Gunakan variasi jika produk memiliki pilihan seperti warna atau ukuran.
						</p>
					</div>
				</div>
			{:else}
				<div class="space-y-3">
					{#each tierVariations as tier, tierIndex (tierIndex)}
						<div class="space-y-3 rounded-lg border border-border bg-muted/20 p-3">
							<div class="flex flex-wrap items-end gap-2">
								<div class="min-w-40 flex-1 space-y-1.5">
									<Label for={`tier-name-${tierIndex}`} class="text-xs">
										Nama Variasi {tierIndex + 1}
									</Label>
									<Input
										id={`tier-name-${tierIndex}`}
										class="h-8 text-xs"
										placeholder={tierIndex === 0 ? 'Contoh: Warna' : 'Contoh: Ukuran'}
										value={tier.variationName}
										disabled={disabled}
										oninput={(event) => {
											handleTierNameInput(tierIndex, event.currentTarget.value);
										}}
									/>
								</div>
								<Button
									type="button"
									variant="outline"
									size="sm"
									class="text-destructive"
									disabled={disabled}
									onclick={() => removeTier(tierIndex)}
								>
									Hapus Tier
								</Button>
							</div>

							<div class="space-y-2">
								<span class="text-xs font-medium text-muted-foreground">Opsi</span>
								<div class="flex flex-wrap items-center gap-1.5">
									{#each tier.variationOptions as option, optionIndex (optionIndex)}
										<span
											class="inline-flex max-w-full items-center gap-1 rounded-full border border-border bg-white py-0.5 pl-2.5 pr-1 dark:bg-card"
										>
											<input
												type="text"
												class="w-24 min-w-0 bg-transparent text-xs text-foreground outline-none"
												placeholder="Nama opsi"
												aria-label={`Nama opsi tier ${tierIndex + 1} ke-${optionIndex + 1}`}
												value={option.variationOptionName}
												disabled={disabled}
												oninput={(event) => {
													handleOptionNameInput(
														tierIndex,
														optionIndex,
														event.currentTarget.value
													);
												}}
											/>
											<button
												type="button"
												class="inline-flex size-4 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive disabled:cursor-not-allowed disabled:opacity-40"
												aria-label={`Hapus opsi ${optionIndex + 1} pada tier ${tierIndex + 1}`}
												disabled={disabled || tier.variationOptions.length <= 1}
												onclick={() => removeOption(tierIndex, optionIndex)}
											>
												<X class="size-2.5" />
											</button>
										</span>
									{/each}
								</div>
								<div class="flex flex-wrap items-center gap-2">
									<Input
										class="h-8 max-w-56 text-xs"
										placeholder="Tambah opsi..."
										aria-label={`Opsi baru untuk tier ${tierIndex + 1}`}
										value={getPendingOptionName(tierIndex)}
										disabled={disabled}
										oninput={(event) => {
											setPendingOptionName(tierIndex, event.currentTarget.value);
										}}
										onkeydown={(event) => {
											if (event.key === 'Enter') {
												event.preventDefault();
												addOption(tierIndex);
											}
										}}
									/>
									<Button
										type="button"
										variant="outline"
										size="sm"
										disabled={disabled || getPendingOptionName(tierIndex).trim() === ''}
										onclick={() => addOption(tierIndex)}
									>
										Tambah Opsi
									</Button>
								</div>
							</div>
						</div>
					{/each}

					<div class="flex flex-wrap items-center gap-2">
						{#if tierVariations.length < 2}
							<Button
								type="button"
								variant="outline"
								size="sm"
								disabled={disabled}
								onclick={addTier}
							>
								Tambah Tier
							</Button>
						{:else}
							<p class="text-xs text-muted-foreground">Maksimal 2 tier variasi.</p>
						{/if}
					</div>
				</div>

				{#if imageError !== ''}
					<div
						class="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive"
						role="alert"
					>
						<p class="min-w-0 flex-1">{imageError}</p>
						<button
							type="button"
							class="inline-flex size-5 shrink-0 items-center justify-center rounded-sm transition-colors hover:bg-destructive/10"
							aria-label="Tutup pesan kesalahan gambar"
							onclick={() => {
								imageError = '';
							}}
						>
							<X class="size-3" />
						</button>
					</div>
				{/if}

				<div class="space-y-2">
					<div class="flex flex-wrap items-center justify-between gap-2">
						<h4 class="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
							Tabel Daftar Variasi
						</h4>
						<span class="text-xs text-muted-foreground">{variants.length} varian</span>
					</div>
					<div class="overflow-x-auto rounded-lg border border-border">
						<table class="w-full min-w-225 border-collapse text-sm">
							<thead>
								<tr class="border-b border-border bg-muted/50 text-left">
									<th class="min-w-64 px-3 py-2 text-xs font-medium text-muted-foreground">
										Varian
									</th>
									<th class="min-w-32 px-3 py-2 text-xs font-medium text-muted-foreground">
										Harga
									</th>
									<th class="min-w-24 px-3 py-2 text-xs font-medium text-muted-foreground">
										Stok
									</th>
									<th class="min-w-28 px-3 py-2 text-xs font-medium text-muted-foreground">
										Berat
									</th>
									<th class="min-w-52 px-3 py-2 text-xs font-medium text-muted-foreground">
										Ukuran Paket
									</th>
								</tr>
							</thead>
							<tbody>
								{#each variants as variant, index (index)}
									<tr class="border-t border-border align-top first:border-t-0">
										<td class="px-3 py-2.5">
											<div class="flex items-start gap-2">
												<div class="relative shrink-0">
													{#if uploadingImageIndex === index}
														<div
															class="flex size-12 items-center justify-center rounded-md border border-border bg-muted"
														>
															<LoaderCircle class="size-4 animate-spin text-muted-foreground" />
														</div>
													{:else if variant.imageUrl !== ''}
														<label
															class={disabled
																? 'block size-12 cursor-not-allowed overflow-hidden rounded-md border border-border bg-muted opacity-60'
																: 'block size-12 cursor-pointer overflow-hidden rounded-md border border-border bg-muted transition-opacity hover:opacity-80'}
															aria-label={`Ganti gambar ${variantDisplayLabel(variant, index)}`}
														>
															<input
																type="file"
																class="sr-only"
																accept="image/png,image/jpeg,image/webp"
																disabled={disabled}
																onchange={(event) => {
																	void handleVariantImageChange(index, event.currentTarget);
																}}
															/>
															<img
																src={variant.imageUrl}
																alt={variantDisplayLabel(variant, index)}
																class="h-full w-full object-cover"
															/>
														</label>
														<button
															type="button"
															class="absolute -right-1.5 -top-1.5 inline-flex size-4 items-center justify-center rounded-full bg-destructive text-white shadow-sm transition-colors hover:bg-destructive/90 disabled:cursor-not-allowed disabled:opacity-50"
															aria-label={`Hapus gambar ${variantDisplayLabel(variant, index)}`}
															disabled={disabled}
															onclick={() => clearVariantImage(index)}
														>
															<X class="size-2.5" />
														</button>
													{:else}
														<label
															class={disabled
																? 'flex size-12 cursor-not-allowed flex-col items-center justify-center gap-0.5 rounded-md border border-dashed border-border bg-muted/30 text-muted-foreground opacity-60'
																: 'flex size-12 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-md border border-dashed border-border bg-muted/30 text-muted-foreground transition-colors hover:bg-muted'}
															aria-label={`Unggah gambar ${variantDisplayLabel(variant, index)}`}
														>
															<input
																type="file"
																class="sr-only"
																accept="image/png,image/jpeg,image/webp"
																disabled={disabled}
																onchange={(event) => {
																	void handleVariantImageChange(index, event.currentTarget);
																}}
															/>
															<UploadCloud class="size-4" />
															<span class="text-[9px] font-medium leading-none">Foto</span>
														</label>
													{/if}
												</div>
												<div class="min-w-0 flex-1 space-y-1">
													<p class="truncate text-xs font-medium text-foreground">
														{variantDisplayLabel(variant, index)}
													</p>
													<Input
														class="h-7 text-xs"
														placeholder="SKU"
														aria-label={`SKU ${variantDisplayLabel(variant, index)}`}
														value={variant.sku}
														disabled={disabled}
														oninput={(event) => {
															variant.sku = event.currentTarget.value;
														}}
													/>
												</div>
											</div>
										</td>
										<td class="px-3 py-2.5">
											<div
												class="flex h-8 items-center overflow-hidden rounded-md border border-input bg-white shadow-xs focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50 dark:bg-card"
											>
												<span class="pl-2 pr-1 text-[11px] font-medium text-muted-foreground">
													Rp
												</span>
												<input
													type="number"
													min="0"
													step="0.01"
													inputmode="decimal"
													class="h-full w-full min-w-0 bg-transparent pr-2 text-sm outline-none disabled:cursor-not-allowed disabled:opacity-50"
													aria-label={`Harga ${variantDisplayLabel(variant, index)}`}
													value={variant.price}
													disabled={disabled}
													oninput={(event) => {
														variant.price = event.currentTarget.value;
													}}
												/>
											</div>
										</td>
										<td class="px-3 py-2.5">
											<Input
												class="h-8 text-xs"
												type="number"
												min="0"
												step="1"
												inputmode="numeric"
												aria-label={`Stok ${variantDisplayLabel(variant, index)}`}
												value={variant.stock}
												disabled={disabled}
												oninput={(event) => {
													variant.stock = event.currentTarget.value;
												}}
											/>
										</td>
										<td class="px-3 py-2.5">
											{#if useVariantShipping}
												<div
													class="flex h-8 items-center overflow-hidden rounded-md border border-input bg-white shadow-xs focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50 dark:bg-card"
												>
													<input
														type="number"
														min="0"
														step="1"
														inputmode="numeric"
														class="h-full w-full min-w-0 bg-transparent pl-2 text-sm outline-none disabled:cursor-not-allowed disabled:opacity-50"
														aria-label={`Berat ${variantDisplayLabel(variant, index)} dalam gram`}
														value={variant.weightGram}
														disabled={disabled}
														oninput={(event) => {
															variant.weightGram = event.currentTarget.value;
														}}
													/>
													<span class="pl-1 pr-2 text-[11px] font-medium text-muted-foreground">
														gr
													</span>
												</div>
											{:else}
												<p class="py-2 text-xs text-muted-foreground">Ikuti Pengiriman</p>
											{/if}
										</td>
										<td class="px-3 py-2.5">
											{#if useVariantShipping}
												<div
													class="inline-flex h-8 items-center overflow-hidden rounded-md border border-input bg-white shadow-xs focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50 dark:bg-card"
												>
													<span
														class="border-r border-input bg-muted/40 px-1.5 py-1 text-[10px] font-medium text-muted-foreground"
													>
														L
													</span>
													<input
														type="number"
														min="0"
														step="0.01"
														inputmode="decimal"
														class="h-full w-11 bg-transparent px-1 text-center text-xs outline-none disabled:cursor-not-allowed disabled:opacity-50"
														aria-label={`Panjang paket ${variantDisplayLabel(variant, index)} (cm)`}
														value={variant.dimension.packageLengthCm}
														disabled={disabled}
														oninput={(event) => {
															variant.dimension.packageLengthCm =
																event.currentTarget.value;
														}}
													/>
													<span
														class="border-l border-input bg-muted/40 px-1.5 py-1 text-[10px] font-medium text-muted-foreground"
													>
														P
													</span>
													<input
														type="number"
														min="0"
														step="0.01"
														inputmode="decimal"
														class="h-full w-11 bg-transparent px-1 text-center text-xs outline-none disabled:cursor-not-allowed disabled:opacity-50"
														aria-label={`Lebar paket ${variantDisplayLabel(variant, index)} (cm)`}
														value={variant.dimension.packageWidthCm}
														disabled={disabled}
														oninput={(event) => {
															variant.dimension.packageWidthCm =
																event.currentTarget.value;
														}}
													/>
													<span
														class="border-l border-input bg-muted/40 px-1.5 py-1 text-[10px] font-medium text-muted-foreground"
													>
														T
													</span>
													<input
														type="number"
														min="0"
														step="0.01"
														inputmode="decimal"
														class="h-full w-11 bg-transparent px-1 text-center text-xs outline-none disabled:cursor-not-allowed disabled:opacity-50"
														aria-label={`Tinggi paket ${variantDisplayLabel(variant, index)} (cm)`}
														value={variant.dimension.packageHeightCm}
														disabled={disabled}
														oninput={(event) => {
															variant.dimension.packageHeightCm =
																event.currentTarget.value;
														}}
													/>
													<span
														class="border-l border-input px-1.5 text-[10px] font-medium text-muted-foreground"
													>
														cm
													</span>
												</div>
											{:else}
												<p class="py-2 text-xs text-muted-foreground">Ikuti Pengiriman</p>
											{/if}
										</td>
									</tr>
								{/each}
							</tbody>
						</table>
					</div>
				</div>

				<div class="rounded-lg border border-dashed border-border bg-muted/20 p-3">
					<div class="flex flex-wrap items-end gap-2">
						<div class="space-y-1">
							<Label for="bulk-price" class="text-[11px] text-muted-foreground">Harga</Label>
							<div
								class="flex h-8 items-center overflow-hidden rounded-md border border-input bg-white shadow-xs focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50 dark:bg-card"
							>
								<span class="pl-2 pr-1 text-[10px] font-medium text-muted-foreground">Rp</span>
								<input
									id="bulk-price"
									type="number"
									min="0"
									step="0.01"
									inputmode="decimal"
									class="h-full w-24 bg-transparent pr-2 text-xs outline-none disabled:cursor-not-allowed disabled:opacity-50"
									value={bulkPrice}
									disabled={disabled}
									oninput={(event) => {
										bulkPrice = event.currentTarget.value;
									}}
								/>
							</div>
						</div>
						<div class="space-y-1">
							<Label for="bulk-stock" class="text-[11px] text-muted-foreground">Stok</Label>
							<Input
								id="bulk-stock"
								class="h-8 w-24 text-xs"
								type="number"
								min="0"
								step="1"
								inputmode="numeric"
								value={bulkStock}
								disabled={disabled}
								oninput={(event) => {
									bulkStock = event.currentTarget.value;
								}}
							/>
						</div>
						{#if useVariantShipping}
							<div class="space-y-1">
								<Label for="bulk-weight" class="text-[11px] text-muted-foreground">
									Berat (gr)
								</Label>
								<Input
									id="bulk-weight"
									class="h-8 w-24 text-xs"
									type="number"
									min="0"
									step="1"
									inputmode="numeric"
									value={bulkWeight}
									disabled={disabled}
									oninput={(event) => {
										bulkWeight = event.currentTarget.value;
									}}
								/>
							</div>
							<div class="space-y-1">
								<span class="text-[11px] font-medium text-muted-foreground">L / P / T (cm)</span>
								<div
									class="flex h-8 items-center overflow-hidden rounded-md border border-input bg-white shadow-xs focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50 dark:bg-card"
								>
									<input
										type="number"
										min="0"
										step="0.01"
										inputmode="decimal"
										class="h-full w-10 bg-transparent px-1 text-center text-xs outline-none disabled:cursor-not-allowed disabled:opacity-50"
										aria-label="Panjang paket untuk semua varian (cm)"
										value={bulkLength}
										disabled={disabled}
										oninput={(event) => {
											bulkLength = event.currentTarget.value;
										}}
									/>
									<span class="text-[10px] text-muted-foreground">/</span>
									<input
										type="number"
										min="0"
										step="0.01"
										inputmode="decimal"
										class="h-full w-10 bg-transparent px-1 text-center text-xs outline-none disabled:cursor-not-allowed disabled:opacity-50"
										aria-label="Lebar paket untuk semua varian (cm)"
										value={bulkWidth}
										disabled={disabled}
										oninput={(event) => {
											bulkWidth = event.currentTarget.value;
										}}
									/>
									<span class="text-[10px] text-muted-foreground">/</span>
									<input
										type="number"
										min="0"
										step="0.01"
										inputmode="decimal"
										class="h-full w-10 bg-transparent px-1 text-center text-xs outline-none disabled:cursor-not-allowed disabled:opacity-50"
										aria-label="Tinggi paket untuk semua varian (cm)"
										value={bulkHeight}
										disabled={disabled}
										oninput={(event) => {
											bulkHeight = event.currentTarget.value;
										}}
									/>
								</div>
							</div>
						{/if}
						<Button
							type="button"
							variant="outline"
							size="sm"
							disabled={disabled || !hasBulkValues}
							onclick={applyBulkValues}
						>
							Terapkan ke Semua
						</Button>
					</div>
					<p class="mt-2 text-[11px] text-muted-foreground">
						Isi kolom yang ingin disamakan ke seluruh varian, lalu klik Terapkan ke Semua.
					</p>
				</div>

			{/if}
		</section>

		<section class="space-y-2 border-t border-border pt-6">
			<div class="max-w-52 space-y-1.5">
				<Label for="min-purchase-limit">Minimal Jumlah Pembelian</Label>
				<Input
					id="min-purchase-limit"
					type="number"
					min="1"
					step="1"
					inputmode="numeric"
					placeholder="Contoh: 1"
					value={minPurchaseLimit}
					disabled={disabled}
					oninput={(event) => {
						minPurchaseLimit = event.currentTarget.value;
					}}
				/>
			</div>
			<p class="text-xs text-muted-foreground">
				Opsional. Kosongkan jika tidak ada batas minimum pembelian.
			</p>
		</section>

		<section class="space-y-3 border-t border-border pt-6">
			<div class="flex flex-wrap items-start justify-between gap-2">
				<div class="space-y-1">
					<h3 class="text-sm font-semibold">Grosir (Wholesale)</h3>
					<p class="text-xs text-muted-foreground">
						Min ≤ Maks; harga makin turun untuk pembelian lebih banyak.
					</p>
				</div>
				<Button
					type="button"
					variant="outline"
					size="sm"
					disabled={disabled}
					onclick={addWholesaleRow}
				>
					+ Tambah Tingkat Grosir
				</Button>
			</div>

			{#if wholesale.length === 0}
				<p
					class="rounded-lg border border-dashed border-border px-3 py-4 text-center text-xs text-muted-foreground"
				>
					Belum ada tingkat grosir.
				</p>
			{:else}
				<div class="space-y-2">
					{#each wholesale as row, index (index)}
						<div
							class="grid gap-2 rounded-lg border border-border p-3 sm:grid-cols-[1fr_1fr_1.2fr_auto] sm:items-end"
						>
							<div class="space-y-1">
								<Label
									for={`wholesale-min-${index}`}
									class="text-[11px] text-muted-foreground"
								>
									Min. Beli
								</Label>
								<Input
									id={`wholesale-min-${index}`}
									class="h-8 text-xs"
									type="number"
									min="1"
									step="1"
									inputmode="numeric"
									value={row.minCount}
									disabled={disabled}
									oninput={(event) => {
										row.minCount = event.currentTarget.value;
									}}
								/>
							</div>
							<div class="space-y-1">
								<Label
									for={`wholesale-max-${index}`}
									class="text-[11px] text-muted-foreground"
								>
									Maks. Beli
								</Label>
								<Input
									id={`wholesale-max-${index}`}
									class="h-8 text-xs"
									type="number"
									min="1"
									step="1"
									inputmode="numeric"
									value={row.maxCount}
									disabled={disabled}
									oninput={(event) => {
										row.maxCount = event.currentTarget.value;
									}}
								/>
							</div>
							<div class="space-y-1">
								<Label
									for={`wholesale-price-${index}`}
									class="text-[11px] text-muted-foreground"
								>
									Harga Satuan (Rp)
								</Label>
								<Input
									id={`wholesale-price-${index}`}
									class="h-8 text-xs"
									type="number"
									min="0"
									step="0.01"
									inputmode="decimal"
									value={row.unitPrice}
									disabled={disabled}
									oninput={(event) => {
										row.unitPrice = event.currentTarget.value;
									}}
								/>
							</div>
							<Button
								type="button"
								variant="outline"
								size="sm"
								class="text-destructive"
								disabled={disabled}
								onclick={() => removeWholesaleRow(index)}
							>
								Hapus
							</Button>
						</div>
					{/each}
				</div>
			{/if}
		</section>
	</CardContent>
</Card>


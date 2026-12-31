<script lang="ts">
	import * as Button from "$lib/components/ui/button/index.js";
	import * as Dialog from "$lib/components/ui/dialog/index.js";
	import { Label } from "$lib/components/ui/label/index.js";
	import * as Select from "$lib/components/ui/select/index.js";
	import CopyIcon from "@lucide/svelte/icons/copy";
	import LayersIcon from "@lucide/svelte/icons/layers";
	import type {
		CopyChannel,
		CreateDraftItem,
		CreateDraftsBody,
		CreateDraftsResponse,
		SourceOption
	} from "#lib/types/product-copy.ts";

	type CopyTargetItem = {
		externalId: string;
		title: string;
		sku: string | null;
		sourceWarehouseId?: string | null;
	};

	type TargetOption = {
		key: string;
		channel: CopyChannel;
		storeId: string | null;
		label: string;
		draftOnly: boolean;
	};

	type DraftsSuccessEnvelope = {
		success: true;
		message: string;
		data: CreateDraftsResponse;
	};

	const INTERNAL_TARGET_KEY = "INTERNAL:";
	const DRAFT_ONLY_NOTE = "Hanya draft — publish belum didukung.";

	let {
		open = $bindable(false),
		sources,
		sourceType,
		sourceStoreId,
		items,
		onCreated
	}: {
		open?: boolean;
		sources: SourceOption[];
		sourceType: CopyChannel;
		sourceStoreId: string | null;
		items: CopyTargetItem[];
		onCreated: (createdIds: string[], targetChannel: CopyChannel) => void;
	} = $props();

	let selectedTargetKey = $state(INTERNAL_TARGET_KEY);
	let submitting = $state(false);
	let errorMessage = $state<string | null>(null);

	function channelLabel(channel: CopyChannel): string {
		switch (channel) {
			case "INTERNAL":
				return "Catalog Internal";
			case "SHOPEE":
				return "Shopee";
			case "TOKOPEDIA":
				return "Tokopedia";
			case "TIKTOK_SHOP":
				return "TikTok Shop";
		}
	}

	function isDraftOnlyChannel(channel: CopyChannel): boolean {
		return channel === "TOKOPEDIA" || channel === "TIKTOK_SHOP";
	}

	function isConnectedMarketplace(option: SourceOption): boolean {
		if (option.channel === "INTERNAL" || option.storeId === null) {
			return false;
		}
		if (option.storeId.trim().length === 0) {
			return false;
		}
		const status = option.status.trim().toUpperCase();
		return status === "CONNECTED" || status === "ACTIVE";
	}

	function toTargetOption(option: SourceOption): TargetOption {
		const draftOnly = isDraftOnlyChannel(option.channel);
		const storeName =
			option.storeName.trim().length > 0 ? option.storeName : channelLabel(option.channel);
		return {
			key: `${option.channel}:${option.storeId ?? ""}`,
			channel: option.channel,
			storeId: option.storeId,
			label: `${storeName} (${channelLabel(option.channel)})${draftOnly ? " — Draft saja" : ""}`,
			draftOnly
		};
	}

	const targetOptions = $derived.by<TargetOption[]>(() => {
		const options: TargetOption[] = [];
		const seen = new Set<string>();

		function pushOption(option: TargetOption): void {
			if (seen.has(option.key)) {
				return;
			}
			seen.add(option.key);
			options.push(option);
		}

		if (sourceType === "INTERNAL") {
			for (const option of sources) {
				if (!isConnectedMarketplace(option)) {
					continue;
				}
				pushOption(toTargetOption(option));
			}
		} else {
			pushOption({
				key: INTERNAL_TARGET_KEY,
				channel: "INTERNAL",
				storeId: null,
				label: "Catalog Internal",
				draftOnly: false
			});
			for (const option of sources) {
				if (!isConnectedMarketplace(option)) {
					continue;
				}
				if (option.storeId === sourceStoreId) {
					continue;
				}
				pushOption(toTargetOption(option));
			}
		}

		return options;
	});

	const selectedTargetOption = $derived(
		targetOptions.find((option) => option.key === selectedTargetKey) ?? null
	);

	const singleItem = $derived(items.length === 1 ? items[0] ?? null : null);

	const bulkPreview = $derived.by(() => {
		if (items.length <= 1) {
			return "";
		}
		const preview = items
			.slice(0, 2)
			.map((item) => item.title)
			.join(", ");
		const remaining = items.length - 2;
		return remaining > 0 ? `${preview}, +${remaining} lainnya` : preview;
	});

	const dialogDescription = $derived.by(() => {
		if (items.length === 0) {
			return "Tidak ada produk yang dipilih untuk disalin.";
		}
		if (items.length === 1) {
			return "Pilih toko tujuan untuk menyalin produk ini sebagai draft.";
		}
		return `Pilih toko tujuan untuk menyalin ${items.length} produk sebagai draft.`;
	});

	$effect(() => {
		if (!open) {
			return;
		}
		errorMessage = null;
		const availableOptions = targetOptions;
		if (!availableOptions.some((option) => option.key === selectedTargetKey)) {
			selectedTargetKey = availableOptions[0]?.key ?? "";
		}
	});

	function isRecord(value: unknown): value is Record<string, unknown> {
		return typeof value === "object" && value !== null && !Array.isArray(value);
	}

	function isDraftsSuccessEnvelope(value: unknown): value is DraftsSuccessEnvelope {
		if (!isRecord(value) || value.success !== true) {
			return false;
		}
		if (!isRecord(value.data)) {
			return false;
		}
		const rawItems = value.data.items;
		if (!Array.isArray(rawItems)) {
			return false;
		}
		return rawItems.every(
			(entry: unknown) =>
				isRecord(entry) && typeof entry.id === "string" && entry.id.trim().length > 0
		);
	}

	function readErrorMessage(payload: unknown, fallback: string): string {
		if (!isRecord(payload)) {
			return fallback;
		}
		const message = payload.message;
		if (typeof message === "string" && message.trim().length > 0) {
			return message;
		}
		return fallback;
	}

	function extractCreatedIds(payload: unknown): string[] {
		if (!isDraftsSuccessEnvelope(payload)) {
			return [];
		}
		return payload.data.items.map((item) => item.id);
	}

	function buildDraftItem(item: CopyTargetItem, target: TargetOption): CreateDraftItem {
		const draft: CreateDraftItem = {
			sourceType,
			sourceExternalId: item.externalId,
			targetChannel: target.channel,
			channelAttributes: {}
		};

		if (sourceType === "INTERNAL") {
			const warehouseId = item.sourceWarehouseId ?? null;
			if (warehouseId !== null && warehouseId.length > 0) {
				draft.sourceWarehouseId = warehouseId;
			}
		} else if (sourceStoreId !== null && sourceStoreId.length > 0) {
			draft.sourceStoreId = sourceStoreId;
		}

		if (target.channel !== "INTERNAL" && target.storeId !== null && target.storeId.length > 0) {
			draft.targetStoreId = target.storeId;
		}

		return draft;
	}

	async function handleSubmit(event: SubmitEvent): Promise<void> {
		event.preventDefault();
		if (submitting) {
			return;
		}

		const target = selectedTargetOption;
		if (target === null) {
			errorMessage = "Tidak ada toko tujuan yang tersedia.";
			return;
		}
		if (items.length === 0) {
			errorMessage = "Tidak ada produk yang dipilih untuk disalin.";
			return;
		}

		submitting = true;
		errorMessage = null;

		try {
			const body: CreateDraftsBody = {
				items: items.map((item) => buildDraftItem(item, target))
			};
			const response = await fetch("/api/product-copies/drafts", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify(body)
			});
			const payload: unknown = await response.json();
			if (!response.ok) {
				errorMessage = readErrorMessage(
					payload,
					`Gagal membuat draft (HTTP ${response.status}).`
				);
				return;
			}

			const createdIds = extractCreatedIds(payload);
			onCreated(createdIds, target.channel);
			open = false;
		} catch (error) {
			errorMessage =
				error instanceof Error && error.message.length > 0
					? error.message
					: "Gagal menghubungi server. Silakan coba lagi.";
		} finally {
			submitting = false;
		}
	}
</script>

<Dialog.Root bind:open>
	<Dialog.Content class="max-w-md p-6 sm:rounded-2xl">
		<Dialog.Header>
			<Dialog.Title class="font-heading text-lg font-bold flex items-center gap-2">
				<CopyIcon class="size-5 text-primary" />
				<span>Salin Produk</span>
			</Dialog.Title>
			<Dialog.Description class="text-xs text-muted-foreground">
				{dialogDescription}
			</Dialog.Description>
		</Dialog.Header>

		<form class="space-y-4 my-2 text-xs" onsubmit={handleSubmit}>
			{#if singleItem}
				<div class="p-3 rounded-lg border border-border/70 bg-muted/20 flex items-center gap-3">
					<div class="min-w-0 flex-1">
						<p class="font-semibold text-foreground truncate">{singleItem.title}</p>
						<p class="font-mono text-[10px] text-muted-foreground">
							{singleItem.sku ?? "Tanpa SKU"} • {channelLabel(sourceType)}
						</p>
					</div>
				</div>
			{:else if items.length > 1}
				<div
					class="p-3 rounded-lg border border-border/70 bg-muted/20 flex items-center justify-between gap-3"
				>
					<div class="flex items-center gap-2.5 min-w-0">
						<LayersIcon class="size-4 text-primary shrink-0" />
						<div class="min-w-0">
							<p class="font-semibold text-foreground">{items.length} produk dipilih</p>
							<p class="text-[10px] text-muted-foreground truncate">{bulkPreview}</p>
						</div>
					</div>
					<span class="text-[10px] font-medium text-muted-foreground shrink-0">
						{channelLabel(sourceType)}
					</span>
				</div>
			{:else}
				<div
					class="p-3 rounded-lg border border-dashed border-border/70 bg-muted/20 text-[11px] text-muted-foreground"
				>
					Tidak ada produk untuk disalin.
				</div>
			{/if}

			<div>
				<Label for="copy-target-store" class="text-xs font-semibold text-foreground mb-1 block">
					Toko Tujuan
				</Label>
				{#if targetOptions.length > 0}
					<Select.Root type="single" bind:value={selectedTargetKey} disabled={submitting}>
						<Select.Trigger
							id="copy-target-store"
							class="h-9 w-full rounded-md border border-border bg-background px-3 text-xs text-foreground shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-60"
						>
							<Select.Value />
						</Select.Trigger>
						<Select.Content>
							{#each targetOptions as option (option.key)}
								<Select.Item value={option.key} label={option.label}>{option.label}</Select.Item>
							{/each}
						</Select.Content>
					</Select.Root>
					{#if selectedTargetOption?.draftOnly}
						<p class="mt-1.5 text-[10px] text-amber-600 dark:text-amber-400">
							{DRAFT_ONLY_NOTE}
						</p>
					{/if}
				{:else}
					<div
						class="p-3 rounded-lg border border-dashed border-border/70 bg-muted/20 text-[11px] text-muted-foreground"
					>
						Tidak ada toko tujuan yang valid. Hubungkan toko marketplace terlebih dahulu.
					</div>
				{/if}
			</div>

			{#if errorMessage}
				<div
					role="alert"
					class="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-[11px] text-destructive"
				>
					{errorMessage}
				</div>
			{/if}

			<Dialog.Footer class="flex flex-row items-center justify-end gap-2 pt-2">
				<Button.Root
					type="button"
					variant="outline"
					size="sm"
					disabled={submitting}
					onclick={() => (open = false)}
					class="cursor-pointer text-xs h-9"
				>
					Batal
				</Button.Root>
				<Button.Root
					type="submit"
					size="sm"
					disabled={submitting || items.length === 0 || selectedTargetOption === null}
					class="bg-primary text-white hover:bg-primary/90 font-semibold cursor-pointer text-xs h-9 gap-1.5"
				>
					{#if submitting}
						<span
							class="size-3.5 animate-spin rounded-full border-2 border-current border-t-transparent"
						></span>
						<span>Membuat Draft...</span>
					{:else}
						<CopyIcon class="size-3.5" />
						<span>Buat Draft</span>
					{/if}
				</Button.Root>
			</Dialog.Footer>
		</form>
	</Dialog.Content>
</Dialog.Root>

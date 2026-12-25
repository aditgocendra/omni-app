<script lang="ts">
	import * as Table from "$lib/components/ui/table/index.js";
	import * as Select from "$lib/components/ui/select/index.js";
	import * as Button from "$lib/components/ui/button/index.js";
	import { Input } from "$lib/components/ui/input/index.js";
	import { Badge } from "$lib/components/ui/badge/index.js";
	import { t } from "$lib/i18n/index.js";
	import { cn } from "$lib/utils.js";
	import { formatNumber, formatSignedNumber } from "$lib/utils/format.js";
	import type {
		StockOpnameFormItem,
		StockOpnameItemCondition,
	} from "$lib/types/inventory.js";

	import SearchIcon from "@lucide/svelte/icons/search";
	import XIcon from "@lucide/svelte/icons/x";
	import PackageIcon from "@lucide/svelte/icons/package";
	import Trash2Icon from "@lucide/svelte/icons/trash-2";
	import ClipboardCheckIcon from "@lucide/svelte/icons/clipboard-check";
	import CheckCheckIcon from "@lucide/svelte/icons/check-check";

	interface Props {
		items: StockOpnameFormItem[];
		readonly?: boolean;
		onCountedChange?: (variantId: string, value: number | null) => void;
		onConditionChange?: (
			variantId: string,
			value: StockOpnameItemCondition,
		) => void;
		onNotesChange?: (variantId: string, value: string) => void;
		onRemove?: (variantId: string) => void;
		onMarkAllCounted?: () => void;
	}

	let {
		items,
		readonly = false,
		onCountedChange,
		onConditionChange,
		onNotesChange,
		onRemove,
		onMarkAllCounted,
	}: Props = $props();

	let searchQuery = $state("");

	const filteredItems = $derived.by(() => {
		const keyword = searchQuery.trim().toLowerCase();
		if (!keyword) return items;
		return items.filter(
			(item) =>
				item.sku.toLowerCase().includes(keyword) ||
				item.variantName.toLowerCase().includes(keyword) ||
				item.productName.toLowerCase().includes(keyword),
		);
	});

	const countedCount = $derived(
		items.filter((item) => item.countedQty !== null).length,
	);

	const conditionItems = $derived([
		{ value: "GOOD", label: t("warehouse.opname.form.conditionGood") },
		{ value: "DAMAGED", label: t("warehouse.opname.form.conditionDamaged") },
		{ value: "MISSING", label: t("warehouse.opname.form.conditionMissing") },
	]);

	function differenceOf(item: StockOpnameFormItem): number | null {
		return item.countedQty === null ? null : item.countedQty - item.systemQty;
	}

	function differenceClass(value: number | null): string {
		if (value === null) return "bg-muted text-muted-foreground";
		if (value === 0)
			return "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400";
		if (value > 0) return "bg-amber-500/10 text-amber-600 dark:text-amber-400";
		return "bg-rose-500/10 text-rose-600 dark:text-rose-400";
	}

	function handleCountedInput(item: StockOpnameFormItem, event: Event): void {
		const input = event.currentTarget as HTMLInputElement;
		const raw = input.value.trim();
		if (raw === "") {
			onCountedChange?.(item.variantId, null);
			return;
		}
		const parsed = Number(raw);
		onCountedChange?.(item.variantId, Number.isNaN(parsed) ? null : parsed);
	}
</script>

<div class="space-y-4">
	<div class="flex flex-col gap-3 lg:flex-row lg:items-center">
		<div class="relative flex-1">
			<SearchIcon
				class="pointer-events-none absolute left-3.5 top-1/2 z-10 size-4 -translate-y-1/2 text-muted-foreground"
			/>
			<Input
				type="text"
				role="searchbox"
				bind:value={searchQuery}
				placeholder={t("warehouse.opname.form.searchVariant")}
				class="h-10 w-full rounded-lg border border-border/80 bg-white pl-10 pr-9 text-xs text-foreground shadow-xs placeholder:text-muted-foreground/70 focus:border-primary focus:outline-hidden focus:ring-1 focus:ring-primary dark:bg-card sm:text-sm"
			/>
			{#if searchQuery}
				<button
					type="button"
					onclick={() => (searchQuery = "")}
					class="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
					aria-label={t("warehouse.opname.form.clearSearch")}
				>
					<XIcon class="size-4" />
				</button>
			{/if}
		</div>

		<div class="flex flex-wrap items-center gap-2">
			<Badge
				variant="secondary"
				class="h-8 gap-1.5 border-transparent bg-primary/10 px-3 text-[11px] font-semibold text-primary"
			>
				<ClipboardCheckIcon class="size-3.5" />
				{t("warehouse.opname.form.progress", {
					counted: countedCount,
					total: items.length,
				})}
			</Badge>

			{#if !readonly && onMarkAllCounted}
				<Button.Root
					type="button"
					variant="outline"
					size="sm"
					onclick={onMarkAllCounted}
					class="h-8 gap-1.5 border-border bg-white text-[11px] font-semibold text-foreground shadow-xs hover:bg-slate-50 dark:bg-card dark:hover:bg-muted"
				>
					<CheckCheckIcon class="size-3.5" />
					{t("warehouse.opname.form.markAllCounted")}
				</Button.Root>
			{/if}
		</div>
	</div>

	{#if items.length === 0}
		<div
			class="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border/80 bg-muted/20 px-6 py-12 text-center"
		>
			<PackageIcon class="size-8 text-muted-foreground/40" />
			<p class="text-xs text-muted-foreground">
				{t("warehouse.opname.form.noItems")}
			</p>
		</div>
	{:else}
		<div class="overflow-x-auto rounded-xl border border-border/70">
			<Table.Root class="w-full min-w-240">
				<Table.Header>
					<Table.Row class="border-b border-border/70 hover:bg-transparent">
						<Table.Head class="px-4 py-3 text-left text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
							{t("warehouse.opname.form.product")}
						</Table.Head>
						<Table.Head class="px-3 py-3 text-left text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
							SKU
						</Table.Head>
						<Table.Head class="px-3 py-3 text-right text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
							{t("warehouse.opname.form.systemQty")}
						</Table.Head>
						<Table.Head class="px-3 py-3 text-right text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
							{t("warehouse.opname.form.countedQty")}
						</Table.Head>
						<Table.Head class="px-3 py-3 text-center text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
							{t("warehouse.opname.form.difference")}
						</Table.Head>
						<Table.Head class="px-3 py-3 text-left text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
							{t("warehouse.opname.form.condition")}
						</Table.Head>
						<Table.Head class="px-3 py-3 text-left text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
							{t("warehouse.opname.form.itemNotes")}
						</Table.Head>
						{#if !readonly}
							<Table.Head class="w-12 px-3 py-3 text-right text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
								{t("warehouse.opname.form.actions")}
							</Table.Head>
						{/if}
					</Table.Row>
				</Table.Header>
				<Table.Body>
					{#each filteredItems as item (item.variantId)}
						{const difference = $derived(differenceOf(item))}
						<Table.Row class="border-b border-border/50 hover:bg-muted/30">
							<Table.Cell class="px-4 py-3">
								<div class="flex items-center gap-2.5">
									<div class="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-md border border-border/70 bg-muted">
										{#if item.thumb}
											<img src={item.thumb} alt={item.productName} class="size-full object-cover" />
										{:else}
											<PackageIcon class="size-4 text-muted-foreground/60" />
										{/if}
									</div>
									<div class="min-w-0">
										<p class="truncate text-xs font-semibold text-foreground">{item.productName}</p>
										<p class="truncate text-[11px] text-muted-foreground">{item.variantName}</p>
									</div>
								</div>
							</Table.Cell>
							<Table.Cell class="px-3 py-3">
								<span class="font-mono text-[11px] text-muted-foreground">{item.sku}</span>
							</Table.Cell>
							<Table.Cell class="px-3 py-3 text-right">
								<span class="font-mono text-xs font-semibold text-foreground">{formatNumber(item.systemQty)}</span>
							</Table.Cell>
							<Table.Cell class="px-3 py-3 text-right">
								{#if readonly}
									<span class="font-mono text-xs font-semibold text-foreground">
										{item.countedQty === null ? "—" : formatNumber(item.countedQty)}
									</span>
								{:else}
									<input
										type="number"
										min="0"
										step="1"
										value={item.countedQty ?? ""}
										oninput={(event) => handleCountedInput(item, event)}
										class="h-8 w-20 rounded-md border border-border bg-white px-2 text-right font-mono text-xs text-foreground shadow-xs focus:border-primary focus:outline-hidden focus:ring-1 focus:ring-primary dark:bg-card"
										aria-label={`${t("warehouse.opname.form.countedQty")} ${item.sku}`}
									/>
								{/if}
							</Table.Cell>
							<Table.Cell class="px-3 py-3 text-center">
								<span class={cn("inline-flex min-w-12 items-center justify-center rounded-full px-2 py-0.5 font-mono text-[11px] font-semibold", differenceClass(difference))}>
									{difference === null ? "—" : formatSignedNumber(difference)}
								</span>
							</Table.Cell>
							<Table.Cell class="px-3 py-3">
								{#if readonly}
									<span class="text-[11px] font-medium text-foreground">
										{item.condition === "GOOD"
											? t("warehouse.opname.form.conditionGood")
											: item.condition === "DAMAGED"
												? t("warehouse.opname.form.conditionDamaged")
												: t("warehouse.opname.form.conditionMissing")}
									</span>
								{:else}
									<Select.Root
										type="single"
										value={item.condition}
										items={conditionItems}
										onValueChange={(value) => {
											if (value === "GOOD" || value === "DAMAGED" || value === "MISSING") {
												onConditionChange?.(item.variantId, value);
											}
										}}
									>
										<Select.Trigger class="h-8 w-28 rounded-md border border-border bg-white px-2 text-[11px] font-medium text-foreground shadow-xs dark:bg-card">
											<Select.Value placeholder={t("warehouse.opname.form.condition")} />
										</Select.Trigger>
										<Select.Content>
											{#each conditionItems as option (option.value)}
												<Select.Item value={option.value} label={option.label}>{option.label}</Select.Item>
											{/each}
										</Select.Content>
									</Select.Root>
								{/if}
							</Table.Cell>
							<Table.Cell class="px-3 py-3">
								{#if readonly}
									<span class="text-[11px] text-muted-foreground">{item.notes || "—"}</span>
								{:else}
									<input
										type="text"
										value={item.notes}
										oninput={(event) => onNotesChange?.(item.variantId, (event.currentTarget as HTMLInputElement).value)}
										placeholder={t("warehouse.opname.form.itemNotesPlaceholder")}
										class="h-8 w-40 rounded-md border border-border bg-white px-2 text-[11px] text-foreground shadow-xs placeholder:text-muted-foreground/60 focus:border-primary focus:outline-hidden focus:ring-1 focus:ring-primary dark:bg-card"
										aria-label={`${t("warehouse.opname.form.itemNotes")} ${item.sku}`}
									/>
								{/if}
							</Table.Cell>
							{#if !readonly}
								<Table.Cell class="px-3 py-3 text-right">
									<Button.Root
										type="button"
										variant="ghost"
										size="icon-sm"
										onclick={() => onRemove?.(item.variantId)}
										class="text-muted-foreground hover:text-destructive"
										aria-label={`${t("warehouse.opname.form.remove")} ${item.sku}`}
									>
										<Trash2Icon class="size-4" />
									</Button.Root>
								</Table.Cell>
							{/if}
						</Table.Row>
					{/each}
					{#if filteredItems.length === 0}
						<Table.Row>
							<Table.Cell colspan={readonly ? 7 : 8} class="px-4 py-10 text-center text-xs text-muted-foreground">
								{t("warehouse.opname.form.noSearchResults")}
							</Table.Cell>
						</Table.Row>
					{/if}
				</Table.Body>
			</Table.Root>
		</div>
	{/if}
</div>


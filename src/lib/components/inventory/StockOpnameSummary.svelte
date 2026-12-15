<script lang="ts">
	import * as Card from "$lib/components/ui/card/index.js";
	import { t } from "$lib/i18n/index.js";
	import { formatCurrency, formatNumber, formatSignedNumber } from "$lib/utils/format.js";
	import { cn } from "$lib/utils.js";
	import type { Component } from "svelte";

	import LayersIcon from "@lucide/svelte/icons/layers";
	import DatabaseIcon from "@lucide/svelte/icons/database";
	import ClipboardCheckIcon from "@lucide/svelte/icons/clipboard-check";
	import ScaleIcon from "@lucide/svelte/icons/scale";
	import AlertTriangleIcon from "@lucide/svelte/icons/alert-triangle";
	import WalletIcon from "@lucide/svelte/icons/wallet";

	interface Props {
		totalVariants: number;
		totalSystemQty: number;
		totalCountedQty: number;
		totalDifference: number;
		discrepancyCount: number;
		adjustmentValue: number;
		class?: string;
	}

	let {
		totalVariants,
		totalSystemQty,
		totalCountedQty,
		totalDifference,
		discrepancyCount,
		adjustmentValue,
		class: className,
	}: Props = $props();

	interface SummaryItem {
		id: string;
		label: string;
		value: string;
		icon: Component<{ class?: string }>;
		valueClass?: string;
		iconClass: string;
	}

	const summaryItems = $derived<SummaryItem[]>([
		{
			id: "variants",
			label: t("warehouse.opname.form.totalVariants"),
			value: formatNumber(totalVariants),
			icon: LayersIcon,
			iconClass: "bg-primary/10 text-primary",
		},
		{
			id: "system",
			label: t("warehouse.opname.form.totalSystemQty"),
			value: formatNumber(totalSystemQty),
			icon: DatabaseIcon,
			iconClass: "bg-slate-500/10 text-slate-600 dark:text-slate-300",
		},
		{
			id: "counted",
			label: t("warehouse.opname.form.totalCountedQty"),
			value: formatNumber(totalCountedQty),
			icon: ClipboardCheckIcon,
			iconClass: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
		},
		{
			id: "difference",
			label: t("warehouse.opname.form.totalDifference"),
			value: formatSignedNumber(totalDifference),
			icon: ScaleIcon,
			iconClass:
				totalDifference === 0
					? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
					: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
			valueClass:
				totalDifference === 0
					? "text-foreground"
					: totalDifference > 0
						? "text-amber-600 dark:text-amber-400"
						: "text-rose-600 dark:text-rose-400",
		},
		{
			id: "discrepancy",
			label: t("warehouse.opname.form.discrepancyVariants"),
			value: formatNumber(discrepancyCount),
			icon: AlertTriangleIcon,
			iconClass: "bg-rose-500/10 text-rose-600 dark:text-rose-400",
		},
		{
			id: "adjustment",
			label: t("warehouse.opname.form.adjustmentValue"),
			value: formatCurrency(adjustmentValue),
			icon: WalletIcon,
			iconClass: "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400",
		},
	]);
</script>

<Card.Root class={cn("border border-border/80 bg-card p-0 shadow-xs", className)}>
	<div class="grid grid-cols-2 divide-x divide-y divide-border/60 sm:grid-cols-3 xl:grid-cols-6">
		{#each summaryItems as item (item.id)}
			<div class="flex items-start gap-3 p-4">
				<div
					class={cn(
						"flex size-9 shrink-0 items-center justify-center rounded-lg",
						item.iconClass,
					)}
				>
					<item.icon class="size-4.5" />
				</div>
				<div class="min-w-0 space-y-1">
					<p class="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
						{item.label}
					</p>
					<p
						class={cn(
							"truncate font-heading text-sm font-bold text-foreground sm:text-base",
							item.valueClass,
						)}
						title={item.value}
					>
						{item.value}
					</p>
				</div>
			</div>
		{/each}
	</div>
</Card.Root>

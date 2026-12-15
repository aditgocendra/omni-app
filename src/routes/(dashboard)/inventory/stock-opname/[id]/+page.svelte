<script lang="ts">
	import { goto } from "$app/navigation";
	import { page } from "$app/state";

	import * as Button from "$lib/components/ui/button/index.js";
	import * as Card from "$lib/components/ui/card/index.js";
	import { Badge } from "$lib/components/ui/badge/index.js";
	import { ConfirmDialog } from "$lib/components/common/index.js";
	import StockOpnameItemTable from "$lib/components/inventory/StockOpnameItemTable.svelte";
	import StockOpnameSummary from "$lib/components/inventory/StockOpnameSummary.svelte";

	import { t } from "$lib/i18n/index.js";
	import { cn } from "$lib/utils.js";
	import { formatDateDisplay, formatDateTimeDisplay } from "$lib/utils/format.js";
	import {
		StockOpnameServiceError,
		cancelOpname,
		completeOpname,
		deleteOpname,
		getOpnameById,
	} from "$lib/services/stock-opname.js";
	import type { StockOpname, StockOpnameStatus } from "$lib/types/inventory.js";

	import ArrowLeftIcon from "@lucide/svelte/icons/arrow-left";
	import CheckCircle2Icon from "@lucide/svelte/icons/check-circle-2";
	import XCircleIcon from "@lucide/svelte/icons/x-circle";
	import PencilIcon from "@lucide/svelte/icons/pencil";
	import Trash2Icon from "@lucide/svelte/icons/trash-2";
	import PrinterIcon from "@lucide/svelte/icons/printer";
	import LoaderCircleIcon from "@lucide/svelte/icons/loader-circle";
	import AlertCircleIcon from "@lucide/svelte/icons/alert-circle";
	import ClipboardCheckIcon from "@lucide/svelte/icons/clipboard-check";
	import CalendarIcon from "@lucide/svelte/icons/calendar";
	import WarehouseIcon from "@lucide/svelte/icons/warehouse";
	import UserIcon from "@lucide/svelte/icons/user";
	import FileTextIcon from "@lucide/svelte/icons/file-text";

	let opname = $state<StockOpname | null>(null);
	let isLoading = $state(true);
	let loadError = $state<string | null>(null);
	let actionError = $state<string | null>(null);
	let isActionLoading = $state(false);

	let isCompleteOpen = $state(false);
	let isCancelOpen = $state(false);
	let isDeleteOpen = $state(false);

	const opnameId = $derived(page.params.id ?? "");
	const savedState = $derived(page.url.searchParams.get("saved"));

	const isDraft = $derived(opname?.status === "DRAFT");

	const methodLabel = $derived.by(() => {
		if (!opname) return "";
		if (opname.method === "FULL_COUNT")
			return t("warehouse.opname.form.methodFullCount");
		if (opname.method === "CYCLE_COUNT")
			return t("warehouse.opname.form.methodCycleCount");
		return t("warehouse.opname.form.methodSpotCheck");
	});

	function statusLabel(status: StockOpnameStatus): string {
		if (status === "DRAFT") return t("warehouse.opname.statusDraft");
		if (status === "COMPLETED") return t("warehouse.opname.statusCompleted");
		return t("warehouse.opname.statusCancelled");
	}

	function statusClass(status: StockOpnameStatus): string {
		if (status === "COMPLETED")
			return "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400";
		if (status === "CANCELLED")
			return "bg-rose-500/10 text-rose-600 dark:text-rose-400";
		return "bg-slate-500/10 text-slate-600 dark:text-slate-400";
	}

	async function load(id: string): Promise<void> {
		isLoading = true;
		loadError = null;
		try {
			opname = await getOpnameById(id);
		} catch (error: unknown) {
			loadError =
				error instanceof StockOpnameServiceError
					? error.message
					: t("warehouse.opname.detailPage.loadError");
			opname = null;
		} finally {
			isLoading = false;
		}
	}

	async function runAction(action: "complete" | "cancel" | "delete"): Promise<void> {
		if (!opname) return;
		actionError = null;
		isActionLoading = true;
		try {
			if (action === "complete") {
				opname = await completeOpname(opname.id);
			} else if (action === "cancel") {
				opname = await cancelOpname(opname.id);
			} else {
				await deleteOpname(opname.id);
				goto("/inventory/stock-opname");
			}
		} catch (error: unknown) {
			actionError =
				error instanceof StockOpnameServiceError
					? error.message
					: t("warehouse.opname.detailPage.actionError");
		} finally {
			isActionLoading = false;
		}
	}

	function printAudit(): void {
		if (typeof window !== "undefined") window.print();
	}

	$effect(() => {
		const id = page.params.id;
		if (id) void load(id);
	});
</script>

<svelte:head>
	<title>{t("warehouse.opname.detailPage.title")} | Cronsyst</title>
</svelte:head>

<div class="space-y-6">
	<div class="flex flex-col gap-4 border-b border-border/60 pb-5 lg:flex-row lg:items-center lg:justify-between">
		<div class="flex items-start gap-3">
			<Button.Root
				variant="outline"
				size="icon"
				onclick={() => goto("/inventory/stock-opname")}
				class="mt-0.5 border-border bg-white text-muted-foreground shadow-xs hover:text-foreground dark:bg-card"
				aria-label={t("warehouse.opname.detailPage.back")}
			>
				<ArrowLeftIcon class="size-4" />
			</Button.Root>
			<div>
				<div class="flex flex-wrap items-center gap-2">
					<h1 class="font-heading text-2xl font-bold tracking-tight text-foreground md:text-3xl">
						{t("warehouse.opname.detailPage.title")}
					</h1>
					{#if opname}
						<Badge
							variant="secondary"
							class={cn(
								"border-transparent px-2.5 py-0.5 text-[10px] font-semibold",
								statusClass(opname.status),
							)}
						>
							{statusLabel(opname.status)}
						</Badge>
					{/if}
				</div>
				<p class="mt-1.5 text-xs text-muted-foreground sm:text-sm">
					{t("warehouse.opname.detailPage.subtitle")}
				</p>
			</div>
		</div>

		{#if opname}
			<div class="flex flex-wrap items-center gap-2">
				<Button.Root
					variant="outline"
					onclick={printAudit}
					class="h-9.5 gap-1.5 rounded-lg border-border bg-white px-4 text-xs font-semibold text-foreground shadow-xs hover:bg-slate-50 dark:bg-card dark:hover:bg-muted"
				>
					<PrinterIcon class="size-4" />
					{t("warehouse.opname.detailPage.print")}
				</Button.Root>
				{#if isDraft}
					<Button.Root
						variant="outline"
						onclick={() => {
							if (opname) goto(`/inventory/stock-opname/${opname.id}/edit`);
						}}
						disabled={isActionLoading}
						class="h-9.5 gap-1.5 rounded-lg border-border bg-white px-4 text-xs font-semibold text-foreground shadow-xs hover:bg-slate-50 dark:bg-card dark:hover:bg-muted"
					>
						<PencilIcon class="size-4" />
						{t("warehouse.opname.edit")}
					</Button.Root>
					<Button.Root
						variant="outline"
						onclick={() => (isCancelOpen = true)}
						disabled={isActionLoading}
						class="h-9.5 gap-1.5 rounded-lg border-border bg-white px-4 text-xs font-semibold text-amber-600 shadow-xs hover:bg-amber-50 dark:bg-card dark:text-amber-400 dark:hover:bg-amber-500/10"
					>
						<XCircleIcon class="size-4" />
						{t("warehouse.opname.detailPage.cancel")}
					</Button.Root>
					<Button.Root
						variant="outline"
						onclick={() => (isDeleteOpen = true)}
						disabled={isActionLoading}
						class="h-9.5 gap-1.5 rounded-lg border-destructive/30 bg-white px-4 text-xs font-semibold text-destructive shadow-xs hover:bg-destructive/5 dark:bg-card"
					>
						<Trash2Icon class="size-4" />
						{t("warehouse.opname.detailPage.delete")}
					</Button.Root>
					<Button.Root
						onclick={() => (isCompleteOpen = true)}
						disabled={isActionLoading}
						class="h-9.5 gap-1.5 rounded-lg bg-primary px-4 text-xs font-semibold text-white shadow-sm hover:bg-primary/90"
					>
						{#if isActionLoading}
							<LoaderCircleIcon class="size-4 animate-spin" />
						{:else}
							<CheckCircle2Icon class="size-4" />
						{/if}
						{t("warehouse.opname.detailPage.complete")}
					</Button.Root>
				{/if}
			</div>
		{/if}
	</div>

	{#if savedState === "draft"}
		<div class="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/5 px-4 py-3 text-xs font-medium text-emerald-700 dark:text-emerald-400">
			<CheckCircle2Icon class="size-4" />
			{t("warehouse.opname.detailPage.draftSavedBanner")}
		</div>
	{:else if savedState === "completed"}
		<div class="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/5 px-4 py-3 text-xs font-medium text-emerald-700 dark:text-emerald-400">
			<CheckCircle2Icon class="size-4" />
			{t("warehouse.opname.detailPage.completedBanner")}
		</div>
	{/if}

	{#if actionError}
		<div class="flex items-start gap-2.5 rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-xs text-destructive">
			<AlertCircleIcon class="mt-0.5 size-4 shrink-0" />
			<span>{actionError}</span>
		</div>
	{/if}

	{#if isLoading}
		<Card.Root class="flex items-center justify-center gap-2 border border-border/80 bg-card p-12 text-xs text-muted-foreground shadow-xs">
			<LoaderCircleIcon class="size-4 animate-spin" />
			{t("warehouse.opname.detailPage.loading")}
		</Card.Root>
	{:else if loadError || !opname}
		<Card.Root class="flex flex-col items-center justify-center gap-3 border border-border/80 bg-card p-10 text-center shadow-xs">
			<AlertCircleIcon class="size-8 text-destructive/70" />
			<p class="text-sm font-medium text-foreground">
				{loadError ?? t("warehouse.opname.detailPage.notFound")}
			</p>
			<Button.Root
				variant="outline"
				onclick={() => goto("/inventory/stock-opname")}
				class="h-9 gap-1.5 rounded-lg text-xs"
			>
				<ArrowLeftIcon class="size-4" />
				{t("warehouse.opname.detailPage.back")}
			</Button.Root>
		</Card.Root>
	{:else}

		<Card.Root class="border border-border/80 bg-card p-0 shadow-xs">
			<Card.Header class="border-b border-border/60 p-5">
				<div class="flex flex-wrap items-center justify-between gap-2">
					<div class="flex items-center gap-2">
						<div class="flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
							<ClipboardCheckIcon class="size-4.5" />
						</div>
						<div>
							<p class="font-mono text-sm font-bold text-primary">{opname.code}</p>
							<p class="text-[11px] text-muted-foreground">
								{t("warehouse.opname.detailPage.auditInformation")}
							</p>
						</div>
					</div>
					<Badge variant="outline" class="border-border text-[10px] font-semibold text-muted-foreground">
						{methodLabel}
					</Badge>
				</div>
			</Card.Header>
			<Card.Content class="grid gap-4 p-5 sm:grid-cols-2 xl:grid-cols-3">
				<div class="flex items-start gap-2.5">
					<WarehouseIcon class="mt-0.5 size-4 text-muted-foreground" />
					<div>
						<p class="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
							{t("warehouse.opname.detailPage.warehouse")}
						</p>
						<p class="text-xs font-semibold text-foreground">
							{opname.warehouseName} ({opname.warehouseCode})
						</p>
					</div>
				</div>
				<div class="flex items-start gap-2.5">
					<CalendarIcon class="mt-0.5 size-4 text-muted-foreground" />
					<div>
						<p class="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
							{t("warehouse.opname.detailPage.auditDate")}
						</p>
						<p class="font-mono text-xs font-semibold text-foreground">
							{formatDateDisplay(opname.auditDate)}
						</p>
					</div>
				</div>
				<div class="flex items-start gap-2.5">
					<UserIcon class="mt-0.5 size-4 text-muted-foreground" />
					<div>
						<p class="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
							{t("warehouse.opname.detailPage.recorder")}
						</p>
						<p class="text-xs font-semibold text-foreground">{opname.recorderName}</p>
					</div>
				</div>
				<div class="flex items-start gap-2.5">
					<FileTextIcon class="mt-0.5 size-4 text-muted-foreground" />
					<div>
						<p class="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
							{t("warehouse.opname.detailPage.createdAt")}
						</p>
						<p class="font-mono text-xs font-semibold text-foreground">
							{formatDateTimeDisplay(opname.createdAt)}
						</p>
					</div>
				</div>
				<div class="flex items-start gap-2.5">
					<CheckCircle2Icon class="mt-0.5 size-4 text-muted-foreground" />
					<div>
						<p class="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
							{t("warehouse.opname.detailPage.completedAt")}
						</p>
						<p class="font-mono text-xs font-semibold text-foreground">
							{opname.completedAt ? formatDateTimeDisplay(opname.completedAt) : "—"}
						</p>
					</div>
				</div>
			</Card.Content>
		</Card.Root>

		<div class="space-y-3">
			<div>
				<h2 class="font-heading text-base font-bold text-foreground">
					{t("warehouse.opname.detailPage.summary")}
				</h2>
				<p class="text-xs text-muted-foreground">
					{t("warehouse.opname.form.sectionSummaryDesc")}
				</p>
			</div>
			<StockOpnameSummary
				totalVariants={opname.totalVariants}
				totalSystemQty={opname.totalSystemQty}
				totalCountedQty={opname.totalCountedQty}
				totalDifference={opname.totalDifference}
				discrepancyCount={opname.items.filter((item) => item.countedQty !== null && item.countedQty !== item.systemQty).length}
				adjustmentValue={opname.adjustmentValue}
			/>
		</div>

		<Card.Root class="border border-border/80 bg-card p-0 shadow-xs">
			<Card.Header class="border-b border-border/60 p-5">
				<Card.Title class="font-heading text-base font-bold text-foreground">
					{t("warehouse.opname.detailPage.items")}
				</Card.Title>
				<Card.Description class="text-xs text-muted-foreground">
					{t("warehouse.opname.detailPage.readonlyNotice")}
				</Card.Description>
			</Card.Header>
			<Card.Content class="p-5">
				<StockOpnameItemTable items={opname.items} readonly={true} />
			</Card.Content>
		</Card.Root>

		<Card.Root class="border border-border/80 bg-card p-0 shadow-xs">
			<Card.Header class="border-b border-border/60 p-5">
				<Card.Title class="font-heading text-base font-bold text-foreground">
					{t("warehouse.opname.detailPage.notes")}
				</Card.Title>
			</Card.Header>
			<Card.Content class="p-5">
				<p class="whitespace-pre-line text-xs text-muted-foreground">
					{opname.notes || t("warehouse.opname.detailPage.noNotes")}
				</p>
			</Card.Content>
		</Card.Root>
	{/if}
</div>

<ConfirmDialog
	bind:open={isCompleteOpen}
	variant="warning"
	title={t("warehouse.opname.form.completeConfirmTitle")}
	description={t("warehouse.opname.form.completeConfirmDesc")}
	confirmLabel={t("warehouse.opname.detailPage.complete")}
	loading={isActionLoading}
	onConfirm={() => runAction("complete")}
/>

<ConfirmDialog
	bind:open={isCancelOpen}
	variant="warning"
	title={t("warehouse.opname.detailPage.cancelConfirmTitle")}
	description={t("warehouse.opname.detailPage.cancelConfirmDesc")}
	confirmLabel={t("warehouse.opname.detailPage.cancel")}
	loading={isActionLoading}
	onConfirm={() => runAction("cancel")}
/>

<ConfirmDialog
	bind:open={isDeleteOpen}
	variant="danger"
	title={t("warehouse.opname.detailPage.deleteConfirmTitle")}
	description={t("warehouse.opname.detailPage.deleteConfirmDesc")}
	loading={isActionLoading}
	onConfirm={() => runAction("delete")}
/>

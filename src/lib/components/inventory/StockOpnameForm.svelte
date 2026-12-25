<script lang="ts">
	import { onMount } from "svelte";
	import { applyAction, deserialize } from "$app/forms";
	import { goto } from "$app/navigation";
	import { page } from "$app/state";

	import * as Button from "$lib/components/ui/button/index.js";
	import * as Card from "$lib/components/ui/card/index.js";
	import * as Dialog from "$lib/components/ui/dialog/index.js";
	import * as Select from "$lib/components/ui/select/index.js";
	import { Input } from "$lib/components/ui/input/index.js";
	import { Label } from "$lib/components/ui/label/index.js";
	import { Textarea } from "$lib/components/ui/textarea/index.js";
	import { Badge } from "$lib/components/ui/badge/index.js";
	import { ConfirmDialog } from "$lib/components/common/index.js";
	import StockOpnameItemTable from "./StockOpnameItemTable.svelte";
	import StockOpnameSummary from "./StockOpnameSummary.svelte";

	import { t } from "$lib/i18n/index.js";
	import { toDateInputValue } from "$lib/utils/format.js";
	import { getMasterState } from "$lib/state/master.svelte.js";
	import {
		StockOpnameFormState,
		type StockOpnameValidationCode,
	} from "$lib/state/stock-opname-form.svelte.js";
	import { ApiClientError } from "#lib/api/http.ts";
	import { fetchOpnameCandidates } from "#lib/api/stock-opname.ts";
	import { getSessionUserDisplayName } from "#lib/contracts/auth.ts";
	import {
		OPNAME_FALLBACK_WAREHOUSES,
		type OpnameRecorder,
		type StockOpname,
		type StockOpnameCandidate,
		type StockOpnameCandidateQuery,
		type StockOpnameMethod,
	} from "#lib/contracts/inventory.ts";

	import ArrowLeftIcon from "@lucide/svelte/icons/arrow-left";
	import SaveIcon from "@lucide/svelte/icons/save";
	import CheckCircle2Icon from "@lucide/svelte/icons/check-circle-2";
	import LoaderCircleIcon from "@lucide/svelte/icons/loader-circle";
	import RefreshCwIcon from "@lucide/svelte/icons/refresh-cw";
	import PlusIcon from "@lucide/svelte/icons/plus";
	import SearchIcon from "@lucide/svelte/icons/search";
	import XIcon from "@lucide/svelte/icons/x";
	import AlertCircleIcon from "@lucide/svelte/icons/alert-circle";
	import ClipboardListIcon from "@lucide/svelte/icons/clipboard-list";
	import PackageIcon from "@lucide/svelte/icons/package";
	import WarehouseIcon from "@lucide/svelte/icons/warehouse";

	interface Props {
		mode: "create" | "edit";
		opnameId?: string;
		recorders?: OpnameRecorder[];
		initialOpname?: StockOpname | null;
		initialCandidates?: StockOpnameCandidate[];
		initialLoadError?: string | null;
	}

	let {
		mode,
		opnameId,
		recorders = [],
		initialOpname = null,
		initialCandidates = [],
		initialLoadError = null,
	}: Props = $props();

	const form = new StockOpnameFormState();
	const master = getMasterState();

	let availableCandidates = $state<StockOpnameCandidate[]>([]);
	let isLoading = $state(true);
	let isCandidatesLoading = $state(false);
	let loadError = $state<string | null>(null);
	let submitError = $state<string | null>(null);
	let savedDraftId = $state<string | null>(null);

	let isAddDialogOpen = $state(false);
	let addSearch = $state("");
	let isCompleteDialogOpen = $state(false);
	let isReloadDialogOpen = $state(false);
	let isWarehouseDialogOpen = $state(false);
	let pendingWarehouseId = $state<string | null>(null);

	const isEdit = $derived(mode === "edit");
	const hasSavedDraft = $derived(mode === "create" && savedDraftId !== null);
	const savedDraftHref = $derived(
		savedDraftId ? `/inventory/stock-opname/${savedDraftId}/edit` : null,
	);
	const todayValue = toDateInputValue();

	const warehouseOptions = $derived.by(() => {
		const base =
			master.activeWarehouses.length > 0
				? master.activeWarehouses.map((warehouse) => ({
						value: warehouse.id,
						label: `${warehouse.name} (${warehouse.code})`,
						name: warehouse.name,
						code: warehouse.code,
					}))
				: OPNAME_FALLBACK_WAREHOUSES.map((warehouse) => ({
						value: warehouse.id,
						label: `${warehouse.name} (${warehouse.code})`,
						name: warehouse.name,
						code: warehouse.code,
					}));

		if (
			form.warehouseId &&
			!base.some((option) => option.value === form.warehouseId)
		) {
			return [
				{
					value: form.warehouseId,
					label: `${form.warehouseName} (${form.warehouseCode})`,
					name: form.warehouseName,
					code: form.warehouseCode,
				},
				...base,
			];
		}
		return base;
	});

	const methodItems = $derived([
		{ value: "FULL_COUNT", label: t("warehouse.opname.form.methodFullCount") },
		{ value: "CYCLE_COUNT", label: t("warehouse.opname.form.methodCycleCount") },
		{ value: "SPOT_CHECK", label: t("warehouse.opname.form.methodSpotCheck") },
	]);

	const recorderItems = $derived(
		recorders.map((recorder) => ({
			value: recorder.id,
			label: recorder.name,
		})),
	);

	const categoryItems = $derived.by(() => {
		const categories: { id: string; name: string }[] = master.categories;
		return [
			{ value: "all", label: t("warehouse.opname.form.allCategories") },
			...categories.map((category) => ({
				value: category.id,
				label: category.name,
			})),
		];
	});

	const brandItems = $derived.by(() => {
		const brands: { id: string; name: string }[] = master.brands;
		return [
			{ value: "all", label: t("warehouse.opname.form.allBrands") },
			...brands.map((brand) => ({
				value: brand.id,
				label: brand.name,
			})),
		];
	});

	const addCandidateResults = $derived.by(() => {
		const keyword = addSearch.trim().toLowerCase();
		return availableCandidates.filter((candidate) => {
			const isUsed = form.items.some(
				(item) => item.variantId === candidate.variantId,
			);
			if (isUsed) return false;
			if (!keyword) return true;
			return (
				candidate.sku.toLowerCase().includes(keyword) ||
				candidate.variantName.toLowerCase().includes(keyword) ||
				candidate.productName.toLowerCase().includes(keyword)
			);
		});
	});

	const pageTitle = $derived(
		isEdit
			? t("warehouse.opname.form.editTitle")
			: t("warehouse.opname.form.createTitle"),
	);

	function validationMessage(code: StockOpnameValidationCode): string {
		return t(`warehouse.opname.form.validation.${code}`);
	}

	function resolveWarehouseOption(id: string) {
		return warehouseOptions.find((option) => option.value === id);
	}

	function isRecord(value: unknown): value is Record<string, unknown> {
		return typeof value === "object" && value !== null && !Array.isArray(value);
	}

	async function loadCandidates(replaceItems: boolean): Promise<void> {
		if (!form.warehouseId) return;
		isCandidatesLoading = true;
		try {
			const query: StockOpnameCandidateQuery = {};
			if (form.scopeCategoryId && form.scopeCategoryId !== "all") {
				query.categoryId = form.scopeCategoryId;
			}
			if (form.scopeBrandId && form.scopeBrandId !== "all") {
				query.brandId = form.scopeBrandId;
			}
			const candidates = await fetchOpnameCandidates(form.warehouseId, query);
			availableCandidates = candidates;
			if (replaceItems || form.items.length === 0) {
				form.setItemsFromCandidates(candidates);
			}
		} catch (error: unknown) {
			submitError =
				error instanceof ApiClientError
					? error.message
					: t("warehouse.opname.form.candidateLoadError");
		} finally {
			isCandidatesLoading = false;
		}
	}

	function applyWarehouse(id: string): void {
		const option = resolveWarehouseOption(id);
		if (!option) return;
		form.setWarehouse(option.value, option.name, option.code);
		availableCandidates = [];
		void loadCandidates(true);
	}

	function handleWarehouseSelection(value: string): void {
		if (!value) return;
		const option = resolveWarehouseOption(value);
		if (!option) return;
		if (form.items.length > 0 && value !== form.warehouseId) {
			pendingWarehouseId = value;
			isWarehouseDialogOpen = true;
			return;
		}
		applyWarehouse(value);
	}

	function confirmWarehouseChange(): void {
		if (pendingWarehouseId) applyWarehouse(pendingWarehouseId);
		pendingWarehouseId = null;
	}

	function handleRecorderSelection(value: string): void {
		const recorder = recorders.find((item) => item.id === value);
		if (recorder) form.setRecorder(recorder.id, recorder.name);
	}

	function handleMethodSelection(value: string): void {
		if (
			value === "FULL_COUNT" ||
			value === "CYCLE_COUNT" ||
			value === "SPOT_CHECK"
		) {
			form.method = value as StockOpnameMethod;
		}
	}

	function handleScopeCategory(value: string): void {
		form.scopeCategoryId = value;
		void loadCandidates(false);
	}

	function handleScopeBrand(value: string): void {
		form.scopeBrandId = value;
		void loadCandidates(false);
	}

	function handleLoadStockClick(): void {
		if (!form.warehouseId) {
			submitError = t("warehouse.opname.form.validation.warehouse");
			return;
		}
		if (form.items.length > 0) {
			isReloadDialogOpen = true;
			return;
		}
		void loadCandidates(true);
	}

	function handleAddCandidate(candidate: StockOpnameCandidate): void {
		form.addCandidate(candidate);
	}

	async function persist(completeAfterSave: boolean): Promise<void> {
		submitError = null;

		if (mode === "create" && savedDraftId) {
			await goto(`/inventory/stock-opname/${savedDraftId}/edit`);
			return;
		}

		const validation = form.validate(
			completeAfterSave ? "complete" : "draft",
		);
		if (validation) {
			submitError = validationMessage(validation);
			return;
		}

		form.isSubmitting = true;
		try {
			const formData = new FormData();
			formData.set("payload", JSON.stringify(form.toPayload()));
			formData.set("complete", completeAfterSave ? "true" : "false");

			const response = await fetch("?/save", {
				method: "POST",
				body: formData,
				headers: {
					accept: "application/json",
					"x-sveltekit-action": "true",
				},
			});

			const result = deserialize(await response.text());
			await applyAction(result);

			if (result.type === "failure") {
				const record = isRecord(result.data) ? result.data : null;
				submitError =
					record &&
					typeof record.message === "string" &&
					record.message.trim().length > 0
						? record.message
						: t("warehouse.opname.form.submitError");

				const savedId =
					record &&
					typeof record.savedId === "string" &&
					record.savedId.length > 0
						? record.savedId
						: null;
				if (savedId && mode === "create") {
					savedDraftId = savedId;
				}
			}
		} catch (error: unknown) {
			submitError =
				error instanceof ApiClientError
					? error.message
					: t("warehouse.opname.form.submitError");
		} finally {
			form.isSubmitting = false;
		}
	}

	function handleCompleteClick(): void {
		submitError = null;
		const validation = form.validate("complete");
		if (validation) {
			submitError = validationMessage(validation);
			return;
		}
		isCompleteDialogOpen = true;
	}

	async function bootstrap(): Promise<void> {
		isLoading = true;
		loadError = null;

		if (initialLoadError) {
			loadError = initialLoadError;
			isLoading = false;
			return;
		}

		try {
			if (isEdit) {
				if (!opnameId || !initialOpname) {
					loadError = t("warehouse.opname.detailPage.notFound");
					return;
				}
				if (initialOpname.status !== "DRAFT") {
					loadError = t("warehouse.opname.form.editDraftOnly");
					return;
				}
				form.loadFromRecord(initialOpname);
				availableCandidates = initialCandidates;
				return;
			}

			const currentUserName = getSessionUserDisplayName(page.data.user);
			const matchedRecorder =
				recorders.find(
					(recorder) => currentUserName && recorder.name === currentUserName,
				) ?? recorders[0];
			if (matchedRecorder) {
				form.setRecorder(matchedRecorder.id, matchedRecorder.name);
			}

			const firstWarehouse = warehouseOptions[0];
			if (firstWarehouse) {
				form.setWarehouse(
					firstWarehouse.value,
					firstWarehouse.name,
					firstWarehouse.code,
				);
				await loadCandidates(true);
			}
		} catch (error: unknown) {
			loadError =
				error instanceof ApiClientError
					? error.message
					: t("warehouse.opname.form.loadError");
		} finally {
			isLoading = false;
		}
	}

	onMount(() => {
		void bootstrap();
	});
</script>

<svelte:head>
	<title>{pageTitle} | Cronsyst</title>
</svelte:head>

<div class="space-y-6">
	<div class="flex flex-col gap-4 border-b border-border/60 pb-5 lg:flex-row lg:items-center lg:justify-between">
		<div class="flex items-start gap-3">
			<Button.Root
				variant="outline"
				size="icon"
				onclick={() => goto("/inventory/stock-opname")}
				class="mt-0.5 border-border bg-white text-muted-foreground shadow-xs hover:text-foreground dark:bg-card"
				aria-label={t("warehouse.opname.form.back")}
			>
				<ArrowLeftIcon class="size-4" />
			</Button.Root>
			<div>
				<h1 class="font-heading text-2xl font-bold tracking-tight text-foreground md:text-3xl">
					{pageTitle}
				</h1>
				<p class="mt-1.5 text-xs text-muted-foreground sm:text-sm">
					{t("warehouse.opname.form.subtitle")}
				</p>
			</div>
		</div>

		<div class="flex flex-wrap items-center gap-2">
			<Button.Root
				variant="outline"
				onclick={() => goto("/inventory/stock-opname")}
				disabled={form.isSubmitting}
				class="h-9.5 gap-1.5 rounded-lg border-border bg-white px-4 text-xs font-semibold text-foreground shadow-xs hover:bg-slate-50 dark:bg-card dark:hover:bg-muted"
			>
				{t("warehouse.opname.form.cancel")}
			</Button.Root>
			<Button.Root
				variant="outline"
				onclick={() => void persist(false)}
				disabled={!form.canSaveDraft || form.isSubmitting || hasSavedDraft}
				class="h-9.5 gap-1.5 rounded-lg border-border bg-white px-4 text-xs font-semibold text-foreground shadow-xs hover:bg-slate-50 dark:bg-card dark:hover:bg-muted"
			>
				{#if form.isSubmitting}
					<LoaderCircleIcon class="size-4 animate-spin" />
				{:else}
					<SaveIcon class="size-4" />
				{/if}
				{t("warehouse.opname.form.saveDraft")}
			</Button.Root>
			<Button.Root
				onclick={handleCompleteClick}
				disabled={!form.canComplete || form.isSubmitting || hasSavedDraft}
				class="h-9.5 gap-1.5 rounded-lg bg-primary px-4 text-xs font-semibold text-white shadow-sm hover:bg-primary/90"
			>
				{#if form.isSubmitting}
					<LoaderCircleIcon class="size-4 animate-spin" />
				{:else}
					<CheckCircle2Icon class="size-4" />
				{/if}
				{t("warehouse.opname.form.completeAudit")}
			</Button.Root>
		</div>
	</div>

	{#if isLoading}
		<Card.Root class="flex items-center justify-center gap-2 border border-border/80 bg-card p-12 text-xs text-muted-foreground shadow-xs">
			<LoaderCircleIcon class="size-4 animate-spin" />
			{t("warehouse.opname.form.loading")}
		</Card.Root>
	{:else if loadError}
		<Card.Root class="flex flex-col items-center justify-center gap-3 border border-border/80 bg-card p-10 text-center shadow-xs">
			<AlertCircleIcon class="size-8 text-destructive/70" />
			<p class="text-sm font-medium text-foreground">{loadError}</p>
			<Button.Root
				variant="outline"
				onclick={() => goto("/inventory/stock-opname")}
				class="h-9 gap-1.5 rounded-lg text-xs"
			>
				<ArrowLeftIcon class="size-4" />
				{t("warehouse.opname.form.back")}
			</Button.Root>
		</Card.Root>
	{:else}
		{#if submitError || hasSavedDraft}
			<div class="flex items-start gap-2.5 rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-xs text-destructive">
				<AlertCircleIcon class="mt-0.5 size-4 shrink-0" />
				<div class="space-y-1">
					{#if submitError}
						<p>{submitError}</p>
					{/if}
					{#if hasSavedDraft && savedDraftHref}
						<p class="flex flex-wrap items-center gap-1">
							<span>{t("warehouse.opname.statusDraft")}:</span>
							<a
								class="font-semibold underline underline-offset-2"
								href={savedDraftHref}
							>
								{savedDraftHref}
							</a>
						</p>
					{/if}
				</div>
			</div>
		{/if}

		<Card.Root class="border border-border/80 bg-card p-0 shadow-xs">
			<Card.Header class="border-b border-border/60 p-5">
				<div class="flex items-center gap-2">
					<div class="flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
						<ClipboardListIcon class="size-4.5" />
					</div>
					<div>
						<Card.Title class="font-heading text-base font-bold text-foreground">
							{t("warehouse.opname.form.sectionAudit")}
						</Card.Title>
						<Card.Description class="text-xs text-muted-foreground">
							{t("warehouse.opname.form.sectionAuditDesc")}
						</Card.Description>
					</div>
				</div>
			</Card.Header>
			<Card.Content class="grid gap-4 p-5 md:grid-cols-2 xl:grid-cols-3">
				<div class="space-y-1.5">
					<Label for="opname-warehouse" class="text-xs font-semibold text-foreground">
						{t("warehouse.opname.form.warehouse")} <span class="text-destructive">*</span>
					</Label>
					<Select.Root
						type="single"
						value={form.warehouseId}
						items={warehouseOptions}
						onValueChange={handleWarehouseSelection}
					>
						<Select.Trigger
							id="opname-warehouse"
							class="h-9.5 w-full rounded-lg border border-border bg-white px-3 text-xs text-foreground shadow-xs dark:bg-card"
						>
							<div class="flex min-w-0 items-center gap-2">
								<WarehouseIcon class="size-3.5 shrink-0 text-muted-foreground" />
								<Select.Value placeholder={t("warehouse.opname.form.warehousePlaceholder")} />
							</div>
						</Select.Trigger>
						<Select.Content>
							{#each warehouseOptions as option (option.value)}
								<Select.Item value={option.value} label={option.label}>{option.label}</Select.Item>
							{/each}
						</Select.Content>
					</Select.Root>
				</div>

				<div class="space-y-1.5">
					<Label for="opname-audit-date" class="text-xs font-semibold text-foreground">
						{t("warehouse.opname.form.auditDate")} <span class="text-destructive">*</span>
					</Label>
					<Input
						id="opname-audit-date"
						type="date"
						max={todayValue}
						bind:value={form.auditDate}
						class="h-9.5 w-full rounded-lg border border-border bg-white px-3 text-xs text-foreground shadow-xs dark:bg-card"
					/>
				</div>

				<div class="space-y-1.5">
					<Label for="opname-recorder" class="text-xs font-semibold text-foreground">
						{t("warehouse.opname.form.recorder")} <span class="text-destructive">*</span>
					</Label>
					<Select.Root
						type="single"
						value={form.recorderId}
						items={recorderItems}
						onValueChange={handleRecorderSelection}
					>
						<Select.Trigger
							id="opname-recorder"
							class="h-9.5 w-full rounded-lg border border-border bg-white px-3 text-xs text-foreground shadow-xs dark:bg-card"
						>
							<Select.Value placeholder={t("warehouse.opname.form.recorderPlaceholder")} />
						</Select.Trigger>
						<Select.Content>
							{#each recorderItems as option (option.value)}
								<Select.Item value={option.value} label={option.label}>{option.label}</Select.Item>
							{/each}
						</Select.Content>
					</Select.Root>
				</div>

				<div class="space-y-1.5">
					<Label for="opname-method" class="text-xs font-semibold text-foreground">
						{t("warehouse.opname.form.method")}
					</Label>
					<Select.Root
						type="single"
						value={form.method}
						items={methodItems}
						onValueChange={handleMethodSelection}
					>
						<Select.Trigger
							id="opname-method"
							class="h-9.5 w-full rounded-lg border border-border bg-white px-3 text-xs text-foreground shadow-xs dark:bg-card"
						>
							<Select.Value placeholder={t("warehouse.opname.form.method")} />
						</Select.Trigger>
						<Select.Content>
							{#each methodItems as option (option.value)}
								<Select.Item value={option.value} label={option.label}>{option.label}</Select.Item>
							{/each}
						</Select.Content>
					</Select.Root>
				</div>

				<div class="space-y-1.5">
					<Label for="opname-scope-category" class="text-xs font-semibold text-foreground">
						{t("warehouse.opname.form.scopeCategory")}
					</Label>
					<Select.Root
						type="single"
						value={form.scopeCategoryId}
						items={categoryItems}
						onValueChange={handleScopeCategory}
					>
						<Select.Trigger
							id="opname-scope-category"
							class="h-9.5 w-full rounded-lg border border-border bg-white px-3 text-xs text-foreground shadow-xs dark:bg-card"
						>
							<Select.Value placeholder={t("warehouse.opname.form.allCategories")} />
						</Select.Trigger>
						<Select.Content>
							{#each categoryItems as option (option.value)}
								<Select.Item value={option.value} label={option.label}>{option.label}</Select.Item>
							{/each}
						</Select.Content>
					</Select.Root>
				</div>

				<div class="space-y-1.5">
					<Label for="opname-scope-brand" class="text-xs font-semibold text-foreground">
						{t("warehouse.opname.form.scopeBrand")}
					</Label>
					<Select.Root
						type="single"
						value={form.scopeBrandId}
						items={brandItems}
						onValueChange={handleScopeBrand}
					>
						<Select.Trigger
							id="opname-scope-brand"
							class="h-9.5 w-full rounded-lg border border-border bg-white px-3 text-xs text-foreground shadow-xs dark:bg-card"
						>
							<Select.Value placeholder={t("warehouse.opname.form.allBrands")} />
						</Select.Trigger>
						<Select.Content>
							{#each brandItems as option (option.value)}
								<Select.Item value={option.value} label={option.label}>{option.label}</Select.Item>
							{/each}
						</Select.Content>
					</Select.Root>
				</div>

				<div class="space-y-1.5 md:col-span-2 xl:col-span-3">
					<div class="flex items-center justify-between">
						<Label for="opname-notes" class="text-xs font-semibold text-foreground">
							{t("warehouse.opname.form.notes")}
						</Label>
						<span class="text-[10px] text-muted-foreground">
							{t("warehouse.opname.form.notesCounter", { count: form.notes.length })}
						</span>
					</div>
					<Textarea
						id="opname-notes"
						bind:value={form.notes}
						maxlength={500}
						rows={3}
						placeholder={t("warehouse.opname.form.notesPlaceholder")}
						class="min-h-20 rounded-lg border border-border bg-white text-xs text-foreground shadow-xs dark:bg-card"
					/>
				</div>
			</Card.Content>
		</Card.Root>

		<Card.Root class="border border-border/80 bg-card p-0 shadow-xs">
			<Card.Header class="flex flex-col gap-3 border-b border-border/60 p-5 sm:flex-row sm:items-center sm:justify-between">
				<div>
					<Card.Title class="font-heading text-base font-bold text-foreground">
						{t("warehouse.opname.form.sectionItems")}
					</Card.Title>
					<Card.Description class="text-xs text-muted-foreground">
						{t("warehouse.opname.form.sectionItemsDesc")}
					</Card.Description>
				</div>
				<div class="flex flex-wrap items-center gap-2">
					<Button.Root
						type="button"
						variant="outline"
						size="sm"
						onclick={handleLoadStockClick}
						disabled={isCandidatesLoading}
						class="h-8 gap-1.5 border-border bg-white text-[11px] font-semibold text-foreground shadow-xs hover:bg-slate-50 dark:bg-card dark:hover:bg-muted"
					>
						{#if isCandidatesLoading}
							<LoaderCircleIcon class="size-3.5 animate-spin" />
						{:else}
							<RefreshCwIcon class="size-3.5" />
						{/if}
						{t("warehouse.opname.form.loadStock")}
					</Button.Root>
					<Button.Root
						type="button"
						variant="outline"
						size="sm"
						onclick={() => (isAddDialogOpen = true)}
						class="h-8 gap-1.5 border-border bg-white text-[11px] font-semibold text-foreground shadow-xs hover:bg-slate-50 dark:bg-card dark:hover:bg-muted"
					>
						<PlusIcon class="size-3.5" />
						{t("warehouse.opname.form.addVariant")}
					</Button.Root>
				</div>
			</Card.Header>
			<Card.Content class="p-5">
				<StockOpnameItemTable
					items={form.items}
					onCountedChange={(variantId, value) => form.setCountedQty(variantId, value)}
					onConditionChange={(variantId, value) => form.setCondition(variantId, value)}
					onNotesChange={(variantId, value) => form.setItemNotes(variantId, value)}
					onRemove={(variantId) => form.removeItem(variantId)}
					onMarkAllCounted={() => form.markAllCounted()}
				/>
			</Card.Content>
		</Card.Root>

		<div class="space-y-3">
			<div class="flex items-center justify-between">
				<div>
					<h2 class="font-heading text-base font-bold text-foreground">
						{t("warehouse.opname.form.sectionSummary")}
					</h2>
					<p class="text-xs text-muted-foreground">
						{t("warehouse.opname.form.sectionSummaryDesc")}
					</p>
				</div>
				<Badge
					variant="secondary"
					class="border-transparent bg-muted px-2.5 py-0.5 text-[10px] font-semibold text-muted-foreground"
				>
					{t("warehouse.opname.statusDraft")}
				</Badge>
			</div>
			<StockOpnameSummary
				totalVariants={form.totalVariants}
				totalSystemQty={form.totalSystemQty}
				totalCountedQty={form.totalCountedQty}
				totalDifference={form.totalDifference}
				discrepancyCount={form.discrepancyCount}
				adjustmentValue={form.adjustmentValue}
			/>
		</div>
	{/if}
</div>

<ConfirmDialog
	bind:open={isCompleteDialogOpen}
	variant="warning"
	title={t("warehouse.opname.form.completeConfirmTitle")}
	description={t("warehouse.opname.form.completeConfirmDesc")}
	confirmLabel={t("warehouse.opname.form.completeAudit")}
	loading={form.isSubmitting}
	onConfirm={() => persist(true)}
/>

<ConfirmDialog
	bind:open={isReloadDialogOpen}
	variant="warning"
	title={t("warehouse.opname.form.reloadConfirmTitle")}
	description={t("warehouse.opname.form.reloadConfirmDesc")}
	confirmLabel={t("warehouse.opname.form.loadStock")}
	onConfirm={() => loadCandidates(true)}
/>

<ConfirmDialog
	bind:open={isWarehouseDialogOpen}
	variant="warning"
	title={t("warehouse.opname.form.changeWarehouseTitle")}
	description={t("warehouse.opname.form.changeWarehouseDesc")}
	confirmLabel={t("warehouse.opname.form.changeWarehouseConfirm")}
	onConfirm={confirmWarehouseChange}
	onCancel={() => (pendingWarehouseId = null)}
/>

<Dialog.Root bind:open={isAddDialogOpen}>
	<Dialog.Content class="w-full max-w-lg rounded-xl border border-border/80 bg-card p-6 shadow-xl">
		<Dialog.Header class="border-b border-border/60 pb-3 text-left">
			<Dialog.Title class="font-heading text-base font-bold text-foreground">
				{t("warehouse.opname.form.addVariantTitle")}
			</Dialog.Title>
			<Dialog.Description class="text-xs text-muted-foreground">
				{t("warehouse.opname.form.addVariantDesc")}
			</Dialog.Description>
		</Dialog.Header>

		<div class="space-y-3 py-3">
			<div class="relative">
				<SearchIcon class="pointer-events-none absolute left-3 top-1/2 z-10 size-4 -translate-y-1/2 text-muted-foreground" />
				<Input
					type="text"
					bind:value={addSearch}
					placeholder={t("warehouse.opname.form.searchVariant")}
					class="h-9 w-full rounded-lg border border-border bg-white pl-9 pr-8 text-xs text-foreground shadow-xs dark:bg-card"
				/>
				{#if addSearch}
					<button
						type="button"
						onclick={() => (addSearch = "")}
						class="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
						aria-label={t("warehouse.opname.form.clearSearch")}
					>
						<XIcon class="size-3.5" />
					</button>
				{/if}
			</div>

			<div class="max-h-80 space-y-1.5 overflow-y-auto pr-1">
				{#each addCandidateResults as candidate (candidate.variantId)}
					<div class="flex items-center justify-between gap-3 rounded-lg border border-border/70 bg-muted/20 px-3 py-2">
						<div class="flex min-w-0 items-center gap-2.5">
							<div class="flex size-8 shrink-0 items-center justify-center rounded-md border border-border/70 bg-card">
								<PackageIcon class="size-3.5 text-muted-foreground/60" />
							</div>
							<div class="min-w-0">
								<p class="truncate text-xs font-semibold text-foreground">
									{candidate.productName}
								</p>
								<p class="truncate text-[10px] text-muted-foreground">
									{candidate.variantName} · {candidate.sku}
								</p>
							</div>
						</div>
						<Button.Root
							type="button"
							size="sm"
							variant="outline"
							onclick={() => handleAddCandidate(candidate)}
							class="h-7 shrink-0 gap-1 border-border bg-white px-2 text-[10px] font-semibold text-foreground shadow-xs dark:bg-card"
						>
							<PlusIcon class="size-3" />
							{t("warehouse.opname.form.addVariant")}
						</Button.Root>
					</div>
				{:else}
					<div class="flex flex-col items-center justify-center gap-2 py-8 text-center">
						<PackageIcon class="size-7 text-muted-foreground/40" />
						<p class="text-xs text-muted-foreground">
							{t("warehouse.opname.form.allAdded")}
						</p>
					</div>
				{/each}
			</div>
		</div>

		<Dialog.Footer class="flex items-center justify-end border-t border-border/60 pt-3">
			<Button.Root
				type="button"
				variant="outline"
				size="sm"
				onclick={() => (isAddDialogOpen = false)}
				class="text-xs"
			>
				{t("common.close")}
			</Button.Root>
		</Dialog.Footer>
	</Dialog.Content>
</Dialog.Root>



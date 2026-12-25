<script lang="ts">
	import * as Card from "$lib/components/ui/card/index.js";
	import * as Select from "$lib/components/ui/select/index.js";
	import * as Button from "$lib/components/ui/button/index.js";
	import { Input } from "$lib/components/ui/input/index.js";
	import { Label } from "$lib/components/ui/label/index.js";
	import { Switch } from "$lib/components/ui/switch/index.js";
	import { t } from "$lib/i18n/index.js";
	import { formatTransactionId } from "$lib/utils/format.js";
	import { getMasterState } from "$lib/state/master.svelte.js";
	import { applyAction, deserialize } from "$app/forms";
	import {
		DEFAULT_POS_SETTING_FORM,
		isValidTaxPercentage,
		mapDtoToForm,
		mapFormToPayload,
		type PosDateToken,
		type PosResetSchedule,
		type PosSettingDto,
		type PosSettingForm,
	} from "#lib/contracts/pos.ts";
	import type { PageProps } from "./$types";

	import CheckIcon from "@lucide/svelte/icons/check";
	import XIcon from "@lucide/svelte/icons/x";
	import RotateCcwIcon from "@lucide/svelte/icons/rotate-ccw";
	import ReceiptIcon from "@lucide/svelte/icons/receipt";
	import HashIcon from "@lucide/svelte/icons/hash";
	import SlidersHorizontalIcon from "@lucide/svelte/icons/sliders-horizontal";
	import CopyIcon from "@lucide/svelte/icons/copy";
	import CheckCheckIcon from "@lucide/svelte/icons/check-check";

	let { data }: PageProps = $props();

	const master = getMasterState();

	let form = $state<PosSettingForm>({ ...DEFAULT_POS_SETTING_FORM });
	let baseline = $state<string>(
		JSON.stringify(mapFormToPayload({ ...DEFAULT_POS_SETTING_FORM })),
	);

	const isLoading = false;
	let isSaving = $state(false);
	let isResetting = $state(false);
	let isCopied = $state(false);
	let defaultWarehouseSummary = $state<{ id: string; name: string } | null>(null);

	type ToastType = "success" | "error";
	let toast = $state<{ type: ToastType; message: string } | null>(null);
	let toastTimer: ReturnType<typeof setTimeout> | undefined;

	const warehouseOptions = $derived.by(() => {
		const options = master.activeWarehouses.map((warehouse) => ({
			value: warehouse.id,
			label: warehouse.name,
		}));
		const current = defaultWarehouseSummary;
		if (current && !options.some((option) => option.value === current.id)) {
			options.unshift({ value: current.id, label: current.name });
		}
		return options;
	});

	const dateTokenItems: { value: PosDateToken; label: string }[] = [
		{ value: "YYMMDD", label: t("pos.setting.dateTokenYymmdd") },
		{ value: "YYYYMMDD", label: t("pos.setting.dateTokenYyyymmdd") },
		{ value: "YYMM", label: t("pos.setting.dateTokenYymm") },
		{ value: "YYYYMM", label: t("pos.setting.dateTokenYyyymm") },
		{ value: "NONE", label: t("pos.setting.dateTokenNone") },
	];

	const sequenceDigitItems = [
		{ value: "4", label: t("pos.setting.sequenceDigits4") },
		{ value: "5", label: t("pos.setting.sequenceDigits5") },
		{ value: "6", label: t("pos.setting.sequenceDigits6") },
	];

	const separatorItems = $derived([
		{ value: "none", label: t("pos.setting.separatorNone") },
		{ value: "-", label: t("pos.setting.separatorDash") },
		{ value: "/", label: t("pos.setting.separatorSlash") },
	]);

	const resetScheduleItems: { value: PosResetSchedule; label: string }[] = [
		{ value: "DAILY", label: t("pos.setting.resetDaily") },
		{ value: "MONTHLY", label: t("pos.setting.resetMonthly") },
		{ value: "YEARLY", label: t("pos.setting.resetYearly") },
		{ value: "NEVER", label: t("pos.setting.resetNever") },
	];

	const previewId = $derived(
		formatTransactionId(
			{
				prefix: form.prefix,
				datePattern: form.dateToken,
				sequenceDigits: form.sequenceDigits,
				separator: form.separator,
			},
			1,
			new Date(),
		),
	);

	const isDirty = $derived(
		JSON.stringify(mapFormToPayload(form)) !== baseline,
	);

	const isTaxValid = $derived(isValidTaxPercentage(form.taxPercentage));
	const canSave = $derived(
		!isLoading &&
			!isSaving &&
			!isResetting &&
			isDirty &&
			isTaxValid &&
			form.prefix.trim().length > 0,
	);

	function showToast(type: ToastType, message: string) {
		if (toastTimer) clearTimeout(toastTimer);
		toast = { type, message };
		toastTimer = setTimeout(() => {
			toast = null;
			toastTimer = undefined;
		}, 3200);
	}

	function resolveErrorMessage(err: unknown, fallback: string): string {
		if (err instanceof Error && err.message.trim().length > 0) {
			return err.message;
		}
		return fallback;
	}

	function applySettings(dto: PosSettingDto) {
		const nextForm = mapDtoToForm(dto);
		form = nextForm;
		baseline = JSON.stringify(mapFormToPayload(nextForm));
		defaultWarehouseSummary = dto.defaultWarehouse
			? { id: dto.defaultWarehouse.id, name: dto.defaultWarehouse.name }
			: null;
	}

	let lastHydratedSettings: PosSettingDto | null = null;
	let lastLoadError: string | null = null;

	$effect(() => {
		const settings = data.settings;
		if (settings !== null && settings !== lastHydratedSettings) {
			lastHydratedSettings = settings;
			applySettings(settings);
		}
	});

	$effect(() => {
		const loadError = data.loadError;
		if (loadError !== null && loadError !== lastLoadError) {
			lastLoadError = loadError;
			showToast("error", loadError || t("pos.setting.loadFailed"));
		}
	});

	type PosSettingSubmitResult = {
		ok: boolean;
		settings: PosSettingDto | null;
		message: string | null;
	};

	function isRecord(value: unknown): value is Record<string, unknown> {
		return typeof value === "object" && value !== null && !Array.isArray(value);
	}

	async function submitPosSettingAction(
		actionName: string,
		formData: FormData,
	): Promise<PosSettingSubmitResult> {
		const response = await fetch(`?/${actionName}`, {
			method: "POST",
			headers: {
				accept: "application/json",
				"x-sveltekit-action": "true",
			},
			body: formData,
		});

		const result = deserialize(await response.text());
		await applyAction(result);

		if (result.type === "success") {
			const record = isRecord(result.data) ? result.data : null;
			const settingsRecord =
				record && isRecord(record.settings) ? record.settings : null;
			return {
				ok: true,
				settings: settingsRecord
					? (settingsRecord as unknown as PosSettingDto)
					: null,
				message: null,
			};
		}

		if (result.type === "failure") {
			const record = isRecord(result.data) ? result.data : null;
			const message =
				record && typeof record.message === "string" ? record.message : null;
			return { ok: false, settings: null, message };
		}

		return { ok: false, settings: null, message: null };
	}

	function handlePrefixInput(event: Event) {
		form.prefix = (event.currentTarget as HTMLInputElement).value
			.toUpperCase()
			.replace(/[^A-Z0-9]/g, "")
			.slice(0, 10);
	}

	function handleTaxInput(event: Event) {
		form.taxPercentage = (event.currentTarget as HTMLInputElement).value;
	}

	async function handleSave() {
		if (!canSave) return;
		isSaving = true;
		try {
			const formData = new FormData();
			formData.set("payload", JSON.stringify(mapFormToPayload(form)));
			const result = await submitPosSettingAction("save", formData);
			if (!result.ok) {
				showToast("error", result.message || t("pos.setting.saveFailed"));
				return;
			}
			if (result.settings) {
				applySettings(result.settings);
			}
			showToast("success", t("pos.setting.saveSuccess"));
		} catch (err) {
			showToast("error", resolveErrorMessage(err, t("pos.setting.saveFailed")));
		} finally {
			isSaving = false;
		}
	}

	async function handleReset() {
		if (isSaving || isResetting) return;
		isResetting = true;
		try {
			const result = await submitPosSettingAction("reset", new FormData());
			if (!result.ok) {
				showToast("error", result.message || t("pos.setting.resetFailed"));
				return;
			}
			if (result.settings) {
				applySettings(result.settings);
			}
			showToast("success", t("pos.setting.resetSuccess"));
		} catch (err) {
			showToast("error", resolveErrorMessage(err, t("pos.setting.resetFailed")));
		} finally {
			isResetting = false;
		}
	}

	async function handleCopyPreview() {
		try {
			await navigator.clipboard.writeText(previewId);
			isCopied = true;
			setTimeout(() => {
				isCopied = false;
			}, 2000);
		} catch {
			showToast("error", t("pos.setting.copyFailed"));
		}
	}
</script>

<svelte:head>
	<title>{t("pos.setting.title")} | Cronsyst</title>
</svelte:head>

<div class="space-y-6">
	<!-- Toast Message -->
	{#if toast}
		<div
			class="fixed bottom-6 right-6 z-50 flex items-center gap-2.5 rounded-xl border bg-background/95 px-4 py-3 text-xs font-medium shadow-lg backdrop-blur-md transition-all animate-in fade-in slide-in-from-bottom-3 {toast.type ===
			'success'
				? 'border-primary/20 text-foreground'
				: 'border-destructive/30 text-destructive'}"
		>
			<div
				class="flex size-5 items-center justify-center rounded-full {toast.type ===
				'success'
					? 'bg-primary/10 text-primary'
					: 'bg-destructive/10 text-destructive'}"
			>
				{#if toast.type === "success"}
					<CheckIcon class="size-3" />
				{:else}
					<XIcon class="size-3" />
				{/if}
			</div>
			<span>{toast.message}</span>
		</div>
	{/if}

	<!-- Header -->
	<div
		class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"
	>
		<div>
			<h1
				class="font-heading text-2xl font-bold tracking-tight text-foreground md:text-3xl"
			>
				{t("pos.setting.title")}
			</h1>
			<p class="text-xs sm:text-sm text-muted-foreground mt-1.5">
				{t("pos.setting.subtitle")}
			</p>
		</div>

		<div class="flex items-center gap-2.5">
			<Button.Root
				type="button"
				variant="outline"
				size="sm"
				onclick={handleReset}
				disabled={isLoading || isSaving || isResetting}
				class="h-9 px-3 gap-1.5 text-xs font-medium cursor-pointer"
			>
				<RotateCcwIcon class="size-3.5" />
				<span>
					{isResetting
						? t("pos.setting.resetting")
						: t("pos.setting.resetDefaults")}
				</span>
			</Button.Root>
			<Button.Root
				type="button"
				variant="default"
				size="sm"
				onclick={handleSave}
				disabled={!canSave}
				class="h-9 px-4 gap-1.5 text-xs font-semibold bg-primary text-white hover:bg-primary/90 cursor-pointer shadow-xs disabled:cursor-not-allowed"
			>
				<CheckIcon class="size-3.5" />
				<span>
					{isSaving ? t("pos.setting.saving") : t("pos.setting.saveBtn")}
				</span>
			</Button.Root>
		</div>
	</div>

	{#if isLoading}
		<div
			class="flex items-center gap-2 rounded-xl border border-border/70 bg-muted/30 px-4 py-3 text-xs text-muted-foreground"
		>
			<div
				class="size-4 animate-spin rounded-full border-2 border-primary border-t-transparent"
			></div>
			<span>{t("pos.setting.loading")}</span>
		</div>
	{/if}

	<!-- Live Preview Hero Banner -->
	<div
		class="p-5 rounded-2xl border border-primary/25 bg-primary/5 dark:bg-primary/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs"
	>
		<div class="space-y-1">
			<span
				class="text-[11px] font-semibold uppercase tracking-wider text-primary flex items-center gap-1.5"
			>
				<ReceiptIcon class="size-4" />
				{t("pos.setting.livePreview")}
			</span>
			<div class="flex items-center gap-3">
				<span
					class="font-mono text-2xl sm:text-3xl font-extrabold text-foreground tracking-wide break-all"
				>
					{previewId}
				</span>
				<Button.Root
					type="button"
					variant="ghost"
					size="icon-xs"
					onclick={handleCopyPreview}
					class="size-8 rounded-lg hover:bg-primary/15 text-primary cursor-pointer transition-colors"
					title={t("pos.setting.copySample")}
				>
					{#if isCopied}
						<CheckCheckIcon class="size-4 text-emerald-600" />
					{:else}
						<CopyIcon class="size-4" />
					{/if}
				</Button.Root>
			</div>
			<p class="text-xs text-muted-foreground">
				{t("pos.setting.previewHint")}
			</p>
		</div>

		<div
			class="rounded-xl border border-border/80 bg-background/80 p-3 sm:text-right shrink-0"
		>
			<span
				class="text-[10px] uppercase font-semibold text-muted-foreground block"
			>
				{t("pos.setting.resetFrequencyLabel")}
			</span>
			<span class="font-medium text-xs text-foreground capitalize">
				{form.resetSchedule.toLowerCase()}
			</span>
		</div>
	</div>

	<!-- Card 1: Transaction ID Format -->
	<Card.Root
		class="p-6 rounded-xl border border-border/80 bg-card shadow-xs space-y-5"
	>
		<div class="pb-3 border-b border-border/60">
			<h2
				class="font-heading text-sm font-bold text-foreground flex items-center gap-2"
			>
				<HashIcon class="size-4 text-primary" />
				<span>{t("pos.setting.formatTitle")}</span>
			</h2>
			<p class="text-xs text-muted-foreground mt-0.5">
				{t("pos.setting.formatDesc")}
			</p>
		</div>

		<div class="grid grid-cols-1 sm:grid-cols-2 gap-5 text-xs">
			<!-- Prefix -->
			<div class="space-y-1.5">
				<Label class="text-xs font-semibold text-foreground">
					{t("pos.setting.prefixLabel")}
				</Label>
				<Input
					type="text"
					value={form.prefix}
					oninput={handlePrefixInput}
					placeholder={t("pos.setting.prefixPlaceholder")}
					maxlength={10}
					class="h-9 text-xs font-mono uppercase"
				/>
				<span class="text-[10px] text-muted-foreground block">
					{t("pos.setting.prefixHint")}
				</span>
			</div>

			<!-- Date Token -->
			<div class="space-y-1.5">
				<Label class="text-xs font-semibold text-foreground">
					{t("pos.setting.datePatternLabel")}
				</Label>
				<Select.Root
					type="single"
					bind:value={form.dateToken}
					items={dateTokenItems}
				>
					<Select.Trigger
						class="h-9 w-full rounded-lg border border-border bg-card px-3 text-xs"
					>
						<Select.Value
							placeholder={t("pos.setting.datePatternLabel")}
						/>
					</Select.Trigger>
					<Select.Content>
						{#each dateTokenItems as opt}
							<Select.Item value={opt.value} label={opt.label}>
								{opt.label}
							</Select.Item>
						{/each}
					</Select.Content>
				</Select.Root>
				<span class="text-[10px] text-muted-foreground block">
					Dynamic date stamp embedded in the receipt code.
				</span>
			</div>

			<!-- Sequence Number Digits -->
			<div class="space-y-1.5">
				<Label class="text-xs font-semibold text-foreground">
					{t("pos.setting.sequenceDigitsLabel")}
				</Label>
				<Select.Root
					type="single"
					value={String(form.sequenceDigits)}
					onValueChange={(value) =>
						(form.sequenceDigits = Number(value) || 5)}
					items={sequenceDigitItems}
				>
					<Select.Trigger
						class="h-9 w-full rounded-lg border border-border bg-card px-3 text-xs"
					>
						<Select.Value
							placeholder={t("pos.setting.sequenceDigitsLabel")}
						/>
					</Select.Trigger>
					<Select.Content>
						{#each sequenceDigitItems as opt}
							<Select.Item value={opt.value} label={opt.label}>
								{opt.label}
							</Select.Item>
						{/each}
					</Select.Content>
				</Select.Root>
				<span class="text-[10px] text-muted-foreground block">
					Zero-padded sequence counter length.
				</span>
			</div>

			<!-- Separator -->
			<div class="space-y-1.5">
				<Label class="text-xs font-semibold text-foreground">
					{t("pos.setting.separatorLabel")}
				</Label>
				<Select.Root
					type="single"
					value={form.separator === "" ? "none" : form.separator}
					onValueChange={(value) =>
						(form.separator = !value || value === "none" ? "" : value)}
					items={separatorItems}
				>
					<Select.Trigger
						class="h-9 w-full rounded-lg border border-border bg-card px-3 text-xs"
					>
						<Select.Value
							placeholder={t("pos.setting.separatorLabel")}
						/>
					</Select.Trigger>
					<Select.Content>
						{#each separatorItems as opt}
							<Select.Item value={opt.value} label={opt.label}>
								{opt.label}
							</Select.Item>
						{/each}
					</Select.Content>
				</Select.Root>
				<span class="text-[10px] text-muted-foreground block">
					Delimiter separating prefix, date, and sequence.
				</span>
			</div>

			<!-- Counter Reset Schedule -->
			<div class="space-y-1.5 sm:col-span-2">
				<Label class="text-xs font-semibold text-foreground">
					{t("pos.setting.resetFrequencyLabel")}
				</Label>
				<Select.Root
					type="single"
					bind:value={form.resetSchedule}
					items={resetScheduleItems}
				>
					<Select.Trigger
						class="h-9 w-full rounded-lg border border-border bg-card px-3 text-xs"
					>
						<Select.Value
							placeholder={t("pos.setting.resetFrequencyLabel")}
						/>
					</Select.Trigger>
					<Select.Content>
						{#each resetScheduleItems as opt}
							<Select.Item value={opt.value} label={opt.label}>
								{opt.label}
							</Select.Item>
						{/each}
					</Select.Content>
				</Select.Root>
			</div>
		</div>
	</Card.Root>

	<!-- Card 2: Cashier & Register Preferences -->
	<Card.Root
		class="p-6 rounded-xl border border-border/80 bg-card shadow-xs space-y-5"
	>
		<div class="pb-3 border-b border-border/60">
			<h2
				class="font-heading text-sm font-bold text-foreground flex items-center gap-2"
			>
				<SlidersHorizontalIcon class="size-4 text-primary" />
				<span>{t("pos.setting.generalPrefTitle")}</span>
			</h2>
			<p class="text-xs text-muted-foreground mt-0.5">
				{t("pos.setting.generalPrefDesc")}
			</p>
		</div>

		<div class="space-y-4 text-xs">
			<div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
				<!-- Default POS Warehouse -->
				<div class="space-y-1.5">
					<Label class="text-xs font-semibold text-foreground">
						{t("pos.setting.defaultWarehouse")}
					</Label>
					<Select.Root
						type="single"
						bind:value={form.warehouseId}
						items={warehouseOptions}
					>
						<Select.Trigger
							class="h-9 w-full rounded-lg border border-border bg-card px-3 text-xs"
						>
							<Select.Value
								placeholder={t("pos.setting.defaultWarehouse")}
							/>
						</Select.Trigger>
						<Select.Content>
							{#if warehouseOptions.length === 0}
								<Select.Item value="__none__" label="—" disabled>
									—
								</Select.Item>
							{:else}
								{#each warehouseOptions as warehouse}
									<Select.Item
										value={warehouse.value}
										label={warehouse.label}
									>
										{warehouse.label}
									</Select.Item>
								{/each}
							{/if}
						</Select.Content>
					</Select.Root>
				</div>

				<!-- Default Tax / PPN -->
				<div class="space-y-1.5">
					<Label class="text-xs font-semibold text-foreground">
						{t("pos.setting.taxRate")}
					</Label>
					<div class="relative">
						<Input
							type="number"
							min="0"
							max="100"
							step="0.01"
							value={form.taxPercentage}
							oninput={handleTaxInput}
							aria-invalid={!isTaxValid}
							class="h-9 text-xs pr-8"
						/>
						<span
							class="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground text-xs pointer-events-none"
						>
							%
						</span>
					</div>
					{#if !isTaxValid}
						<span class="text-[10px] text-destructive block">
							{t("pos.setting.taxInvalid")}
						</span>
					{/if}
				</div>
			</div>

			<!-- Switch: Auto-print Receipt -->
			<div
				class="flex items-center justify-between gap-3 p-3.5 rounded-lg border border-border/70 bg-muted/20"
			>
				<div>
					<span class="text-xs font-semibold text-foreground block">
						{t("pos.setting.autoPrint")}
					</span>
					<span class="text-[11px] text-muted-foreground">
						{t("pos.setting.autoPrintDesc")}
					</span>
				</div>
				<Switch bind:checked={form.autoPrintReceipt} />
			</div>

			<!-- Switch: Allow Manual Discount -->
			<div
				class="flex items-center justify-between gap-3 p-3.5 rounded-lg border border-border/70 bg-muted/20"
			>
				<div>
					<span class="text-xs font-semibold text-foreground block">
						{t("pos.setting.allowDiscount")}
					</span>
					<span class="text-[11px] text-muted-foreground">
						{t("pos.setting.allowDiscountDesc")}
					</span>
				</div>
				<Switch bind:checked={form.allowManualItemDiscount} />
			</div>
		</div>
	</Card.Root>
</div>


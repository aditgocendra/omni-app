<script lang="ts">
	import { onDestroy, untrack } from 'svelte';
	import * as Popover from '#lib/components/ui/popover/index.ts';
	import {
		Card,
		CardContent,
		CardDescription,
		CardHeader,
		CardTitle
	} from '#lib/components/ui/card/index.ts';
	import { Input } from '#lib/components/ui/input/index.ts';
	import { Badge } from '#lib/components/ui/badge/index.ts';
	import { Button } from '#lib/components/ui/button/index.ts';
	import ShopeeBrandCombobox from './ShopeeBrandCombobox.svelte';
	import type { AttributeValueDraft } from './shopee-draft-state.ts';
	import type { ShopeeAttributeDefinition } from '#lib/types/product-copy.ts';
	import type { ShopeeAttributeValueSearchItem } from '#lib/types/product-copy.ts';

	type AttributeListEnvelope = {
		success: boolean;
		message?: string;
		data?: {
			categoryId: number;
			attributes: ShopeeAttributeDefinition[];
		};
	};

	type AttributeValueListEnvelope = {
		success: boolean;
		message?: string;
		data?: {
			values: ShopeeAttributeValueSearchItem[];
			cursor: number;
			hasNext: boolean;
		};
	};

	type AttributeOption = {
		valueId: number;
		name: string;
		valueUnit: string | null;
	};

	type SearchMode = 'server' | 'local';

	type Props = {
		targetStoreId: string | null;
		categoryId: string;
		brandId?: string;
		brandName?: string;
		attributes?: Record<number, AttributeValueDraft[]>;
		disabled?: boolean;
	};

	let {
		targetStoreId,
		categoryId,
		brandId = $bindable<string>(''),
		brandName = $bindable<string>(''),
		attributes = $bindable<Record<number, AttributeValueDraft[]>>({}),
		disabled = false
	}: Props = $props();

	let definitions = $state<ShopeeAttributeDefinition[]>([]);
	let isLoading = $state(false);
	let attributesError = $state<string | null>(null);
	const initialCategoryNumber = untrack(() => parsePositiveId(categoryId));
	let loadedCategoryId = initialCategoryNumber === null ? '' : String(initialCategoryNumber);

	let searchOpenId = $state<number | null>(null);
	let searchMode = $state<SearchMode>('server');
	let searchQuery = $state('');
	let searchResults = $state<ShopeeAttributeValueSearchItem[]>([]);
	let isSearching = $state(false);
	let searchError = $state<string | null>(null);
	let customText = $state('');
	let listOpenId = $state<number | null>(null);
	let searchResultCounts = $state<Record<number, number>>({});

	let requestId = 0;
	let controller: AbortController | null = null;
	let searchRequestId = 0;
	let searchController: AbortController | null = null;

	let hasCategory = $derived(parsePositiveId(categoryId) !== null);
	let hasStore = $derived(targetStoreId !== null && targetStoreId.trim() !== '');

	const EMPTY_OFFICIAL_VALUES_MESSAGE =
		'Daftar nilai resmi dari Shopee kosong untuk atribut ini. Silakan pilih kategori lain jika atribut ini wajib diisi.';

	function parsePositiveId(value: string): number | null {
		const trimmed = value.trim();
		if (trimmed === '' || !/^\d+$/.test(trimmed)) {
			return null;
		}
		const parsed = Number(trimmed);
		return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
	}

	function parseJsonSafely<T>(raw: string): T | null {
		if (raw.trim() === '') {
			return null;
		}
		try {
			return JSON.parse(raw) as T;
		} catch {
			return null;
		}
	}

	function attributeLabel(attr: ShopeeAttributeDefinition): string {
		const nameId = attr.nameId?.trim() ?? '';
		if (nameId !== '') {
			return nameId;
		}
		const name = attr.name.trim();
		return name !== '' ? name : `Atribut ${attr.attributeId}`;
	}

	function normalizedInputType(attr: ShopeeAttributeDefinition): string {
		return attr.inputType.toUpperCase();
	}

	function isMultipleAttribute(attr: ShopeeAttributeDefinition): boolean {
		return normalizedInputType(attr).includes('MULTIPLE');
	}

	function isMultipleSelectType(attr: ShopeeAttributeDefinition): boolean {
		const inputType = normalizedInputType(attr);
		return inputType === 'MULTIPLE_SELECT' || inputType === 'MULTIPLE_SELECT_COMBO_BOX';
	}

	function isDropdownType(attr: ShopeeAttributeDefinition): boolean {
		const inputType = normalizedInputType(attr);
		return (
			inputType === 'DROP_DOWN' ||
			inputType === 'SINGLE_DROP_DOWN' ||
			inputType === 'COMBO_BOX' ||
			inputType === 'SINGLE_COMBO_BOX' ||
			inputType === '1'
		);
	}


	function isComboBox(attr: ShopeeAttributeDefinition): boolean {
		return normalizedInputType(attr).includes('COMBO_BOX');
	}

	function isDropdownLike(attr: ShopeeAttributeDefinition): boolean {
		return isDropdownType(attr) || isMultipleSelectType(attr);
	}

	function hasNoOfficialDropdownValues(attr: ShopeeAttributeDefinition): boolean {
		if (!isDropdownLike(attr) || attr.values.length > 0) {
			return false;
		}
		if (!attr.supportSearchValue) {
			return true;
		}
		if (searchOpenId === attr.attributeId) {
			return !isSearching && searchError === null && searchResults.length === 0;
		}
		return searchResultCounts[attr.attributeId] === 0;
	}

	function dropdownHasOfficialOptions(attr: ShopeeAttributeDefinition): boolean {
		if (!isDropdownLike(attr)) {
			return true;
		}
		if (attr.values.length > 0) {
			return true;
		}
		if (!attr.supportSearchValue) {
			return false;
		}
		if (searchOpenId === attr.attributeId) {
			if (isSearching || searchError !== null) {
				return false;
			}
			return searchResults.length > 0;
		}
		const count = searchResultCounts[attr.attributeId];
		return typeof count === 'number' && count > 0;
	}

	function shouldRenderSearchPopover(attr: ShopeeAttributeDefinition): boolean {
		if (attr.supportSearchValue) {
			return true;
		}
		if (!isDropdownType(attr)) {
			return false;
		}
		return attr.values.length > 25;
	}

	function searchModeFor(attr: ShopeeAttributeDefinition): SearchMode {
		return attr.supportSearchValue ? 'server' : 'local';
	}

	function maxValues(attr: ShopeeAttributeDefinition): number | null {
		const max = attr.maxInputValueNumber;
		if (typeof max === 'number' && Number.isSafeInteger(max) && max > 0) {
			return max;
		}
		return null;
	}

	function inputValueType(attr: ShopeeAttributeDefinition): 'number' | 'date' | 'text' {
		const validationType = (attr.inputValidationType ?? '').toUpperCase();
		if (validationType.includes('INT') || validationType.includes('FLOAT')) {
			return 'number';
		}
		const dateFormatType = attr.dateFormatType?.trim() ?? '';
		if (dateFormatType !== '') {
			return 'date';
		}
		return 'text';
	}

	function hasUnits(attr: ShopeeAttributeDefinition): boolean {
		return attr.attributeUnitList.length > 0;
	}

	function firstDraft(attributeId: number): AttributeValueDraft | null {
		const list = attributes[attributeId];
		if (list === undefined || list.length === 0) {
			return null;
		}
		return list[0] ?? null;
	}

	function selectedValues(attributeId: number): AttributeValueDraft[] {
		return attributes[attributeId] ?? [];
	}

	function valueLabel(value: AttributeValueDraft): string {
		const name = value.originalValueName.trim();
		const unit = value.valueUnit.trim();
		return unit === '' ? name : `${name} (${unit})`;
	}

	function attributeValueKey(value: AttributeValueDraft, index: number): string {
		return `${value.valueId}-${value.originalValueName}-${value.valueUnit}-${index}`;
	}

	function optionLabel(option: AttributeOption): string {
		const unit = option.valueUnit?.trim() ?? '';
		return unit === '' ? option.name : `${option.name} (${unit})`;
	}

	function valueUnitFor(attr: ShopeeAttributeDefinition, valueId: number): string {
		const option = attr.values.find((entry) => entry.valueId === valueId);
		return option?.valueUnit?.trim() ?? '';
	}

	function searchResultLabel(
		attr: ShopeeAttributeDefinition,
		item: ShopeeAttributeValueSearchItem
	): string {
		const unit = valueUnitFor(attr, item.valueId);
		return unit === '' ? item.valueName : `${item.valueName} (${unit})`;
	}

	function isValueSelected(attributeId: number, valueId: number): boolean {
		return selectedValues(attributeId).some((entry) => entry.valueId === valueId);
	}

	function isMaxReached(attr: ShopeeAttributeDefinition): boolean {
		const max = maxValues(attr);
		return max !== null && selectedValues(attr.attributeId).length >= max;
	}

	function findDefinition(attributeId: number): ShopeeAttributeDefinition | null {
		return definitions.find((entry) => entry.attributeId === attributeId) ?? null;
	}

	function setSingleDraft(attributeId: number, draft: AttributeValueDraft | null): void {
		const next: Record<number, AttributeValueDraft[]> = { ...attributes };
		if (draft === null || draft.originalValueName.trim() === '') {
			delete next[attributeId];
		} else {
			next[attributeId] = [draft];
		}
		attributes = next;
	}

	function removeAttributeValue(attributeId: number, index: number): void {
		const nextList = selectedValues(attributeId).filter(
			(_, entryIndex) => entryIndex !== index
		);
		const next: Record<number, AttributeValueDraft[]> = { ...attributes };
		if (nextList.length === 0) {
			delete next[attributeId];
		} else {
			next[attributeId] = nextList;
		}
		attributes = next;
	}

	function findSelectedIndex(
		list: AttributeValueDraft[],
		valueId: number,
		name: string
	): number {
		return list.findIndex((entry) => {
			if (entry.valueId !== valueId) {
				return false;
			}
			return valueId !== 0 || entry.originalValueName === name;
		});
	}

	function addOrRemoveMultipleValue(
		attributeId: number,
		valueId: number,
		name: string,
		unit: string
	): void {
		const trimmedName = name.trim();
		if (trimmedName === '') {
			return;
		}
		const current = selectedValues(attributeId);
		const existingIndex = findSelectedIndex(current, valueId, trimmedName);
		const next: Record<number, AttributeValueDraft[]> = { ...attributes };
		if (existingIndex >= 0) {
			const nextList = current.filter((_, index) => index !== existingIndex);
			if (nextList.length === 0) {
				delete next[attributeId];
			} else {
				next[attributeId] = nextList;
			}
			attributes = next;
			return;
		}
		const definition = findDefinition(attributeId);
		if (definition !== null && isMaxReached(definition)) {
			return;
		}
		next[attributeId] = [
			...current,
			{ valueId, originalValueName: trimmedName, valueUnit: unit }
		];
		attributes = next;
	}

	function addCustomValue(attr: ShopeeAttributeDefinition): void {
		if (!isComboBox(attr) || !dropdownHasOfficialOptions(attr)) {
			return;
		}
		const name = customText.trim();
		if (name === '') {
			return;
		}
		const current = selectedValues(attr.attributeId);
		if (
			current.some(
				(entry) => entry.valueId === 0 && entry.originalValueName === name
			)
		) {
			customText = '';
			return;
		}
		const max = maxValues(attr);
		if (max !== null && current.length >= max) {
			return;
		}
		attributes = {
			...attributes,
			[attr.attributeId]: [
				...current,
				{ valueId: 0, originalValueName: name, valueUnit: '' }
			]
		};
		customText = '';
	}

	function handleTextInput(attr: ShopeeAttributeDefinition, rawValue: string): void {
		if (isDropdownLike(attr)) {
			return;
		}
		const current = firstDraft(attr.attributeId);
		setSingleDraft(attr.attributeId, {
			valueId: 0,
			originalValueName: rawValue,
			valueUnit: current?.valueUnit ?? ''
		});
	}

	function handleUnitChange(attr: ShopeeAttributeDefinition, unit: string): void {
		const current = firstDraft(attr.attributeId);
		if (current === null || current.originalValueName.trim() === '') {
			return;
		}
		setSingleDraft(attr.attributeId, { ...current, valueUnit: unit });
	}

	function handleSingleSelectChange(
		attr: ShopeeAttributeDefinition,
		rawValue: string
	): void {
		if (rawValue === '') {
			setSingleDraft(attr.attributeId, null);
			return;
		}
		const valueId = Number(rawValue);
		if (!Number.isSafeInteger(valueId)) {
			return;
		}
		const option = attr.values.find((entry) => entry.valueId === valueId);
		if (option === undefined) {
			return;
		}
		setSingleDraft(attr.attributeId, {
			valueId: option.valueId,
			originalValueName: option.name,
			valueUnit: option.valueUnit?.trim() ?? ''
		});
	}

	function singleSelectValue(attr: ShopeeAttributeDefinition): string {
		const current = firstDraft(attr.attributeId);
		if (current === null || current.valueId <= 0) {
			return '';
		}
		return attr.values.some((option) => option.valueId === current.valueId)
			? String(current.valueId)
			: '';
	}

	function singleCustomText(attr: ShopeeAttributeDefinition): string {
		const current = firstDraft(attr.attributeId);
		if (current === null || current.valueId !== 0) {
			return '';
		}
		return current.originalValueName;
	}

	function handleCustomSingleInput(
		attr: ShopeeAttributeDefinition,
		rawValue: string
	): void {
		if (!isComboBox(attr) || !dropdownHasOfficialOptions(attr)) {
			return;
		}
		const current = firstDraft(attr.attributeId);
		setSingleDraft(attr.attributeId, {
			valueId: 0,
			originalValueName: rawValue,
			valueUnit: current?.valueUnit ?? ''
		});
	}

	function searchTriggerLabel(attr: ShopeeAttributeDefinition): string {
		const selected = selectedValues(attr.attributeId);
		if (isMultipleAttribute(attr)) {
			return selected.length > 0 ? `${selected.length} nilai dipilih` : 'Pilih nilai...';
		}
		const first = selected[0];
		if (first === undefined) {
			return 'Pilih nilai...';
		}
		return valueLabel(first);
	}

	function handleSearchOpenChange(
		attr: ShopeeAttributeDefinition,
		nextOpen: boolean
	): void {
		if (nextOpen) {
			listOpenId = null;
			searchOpenId = attr.attributeId;
			searchMode = searchModeFor(attr);
			searchQuery = '';
			searchResults = [];
			searchError = null;
			isSearching = false;
			customText = '';
			return;
		}
		if (searchOpenId === attr.attributeId) {
			searchOpenId = null;
			searchQuery = '';
			searchResults = [];
			searchError = null;
			isSearching = false;
			customText = '';
		}
	}

	function handleListOpenChange(
		attr: ShopeeAttributeDefinition,
		nextOpen: boolean
	): void {
		if (nextOpen) {
			searchOpenId = null;
			listOpenId = attr.attributeId;
			customText = '';
			return;
		}
		if (listOpenId === attr.attributeId) {
			listOpenId = null;
			customText = '';
		}
	}

	function selectSearchResult(
		attr: ShopeeAttributeDefinition,
		item: ShopeeAttributeValueSearchItem
	): void {
		const unit = valueUnitFor(attr, item.valueId);
		if (isMultipleAttribute(attr)) {
			addOrRemoveMultipleValue(attr.attributeId, item.valueId, item.valueName, unit);
			return;
		}
		setSingleDraft(attr.attributeId, {
			valueId: item.valueId,
			originalValueName: item.valueName,
			valueUnit: unit
		});
		searchOpenId = null;
	}

	function toggleOption(attr: ShopeeAttributeDefinition, option: AttributeOption): void {
		addOrRemoveMultipleValue(
			attr.attributeId,
			option.valueId,
			option.name,
			option.valueUnit?.trim() ?? ''
		);
	}

	function retryAttributes(): void {
		void loadAttributes();
	}

	function retrySearch(): void {
		const openId = searchOpenId;
		const storeId = targetStoreId;
		if (openId === null || searchMode !== 'server' || storeId === null) {
			return;
		}
		const definition = findDefinition(openId);
		if (definition === null) {
			return;
		}
		searchController?.abort();
		const activeController = new AbortController();
		searchController = activeController;
		const currentRequestId = ++searchRequestId;
		isSearching = true;
		searchError = null;
		void loadAttributeValues(
			storeId,
			definition.attributeId,
			searchQuery,
			currentRequestId,
			activeController
		);
	}

	async function loadAttributes(): Promise<void> {
		const storeId = targetStoreId;
		const parsedCategoryId = parsePositiveId(categoryId);

		if (storeId === null || parsedCategoryId === null) {
			definitions = [];
			isLoading = false;
			attributesError = null;
			return;
		}

		const currentRequestId = ++requestId;
		controller?.abort();
		const activeController = new AbortController();
		controller = activeController;
		isLoading = true;
		attributesError = null;

		try {
			const params = new URLSearchParams({
				storeId,
				categoryId: String(parsedCategoryId)
			});
			const response = await fetch(
				`/api/product-copies/shopee/attributes?${params.toString()}`,
				{
					method: 'GET',
					headers: { Accept: 'application/json' },
					signal: activeController.signal
				}
			);
			const rawBody = await response.text();

			if (currentRequestId !== requestId) {
				return;
			}

			const payload = parseJsonSafely<AttributeListEnvelope>(rawBody);
			if (!response.ok || !payload?.success || !payload.data) {
				throw new Error(
					payload?.message || `Gagal memuat atribut (HTTP ${response.status}).`
				);
			}

			const responseCategoryId = String(payload.data.categoryId);
			const nextDefinitions = payload.data.attributes;

			if (loadedCategoryId !== '' && loadedCategoryId !== responseCategoryId) {
				const allowedIds = new Set(
					nextDefinitions.map((entry) => entry.attributeId)
				);
				const pruned: Record<number, AttributeValueDraft[]> = {};
				for (const [key, list] of Object.entries(attributes)) {
					const attributeId = Number(key);
					if (Number.isSafeInteger(attributeId) && allowedIds.has(attributeId)) {
						pruned[attributeId] = list;
					}
				}
				attributes = pruned;
			}

			loadedCategoryId = responseCategoryId;
			definitions = nextDefinitions;
		} catch (error) {
			if (activeController.signal.aborted || currentRequestId !== requestId) {
				return;
			}
			attributesError =
				error instanceof Error ? error.message : 'Gagal memuat atribut.';
		} finally {
			if (currentRequestId === requestId) {
				isLoading = false;
			}
		}
	}

	async function loadAttributeValues(
		storeId: string,
		attributeId: number,
		search: string,
		currentRequestId: number,
		activeController: AbortController
	): Promise<void> {
		try {
			const params = new URLSearchParams({
				storeId,
				attributeId: String(attributeId),
				search: search.trim(),
				cursor: '0',
				limit: '50'
			});
			const response = await fetch(
				`/api/product-copies/shopee/attribute-values?${params.toString()}`,
				{
					method: 'GET',
					headers: { Accept: 'application/json' },
					signal: activeController.signal
				}
			);
			const rawBody = await response.text();

			if (currentRequestId !== searchRequestId || activeController.signal.aborted) {
				return;
			}

			const payload = parseJsonSafely<AttributeValueListEnvelope>(rawBody);
			if (!response.ok || !payload?.success || !payload.data) {
				throw new Error(
					payload?.message ||
						`Gagal memuat nilai atribut (HTTP ${response.status}).`
				);
			}

			searchResults = payload.data.values;
			searchResultCounts = {
				...searchResultCounts,
				[attributeId]: payload.data.values.length
			};
		} catch (error) {
			if (activeController.signal.aborted || currentRequestId !== searchRequestId) {
				return;
			}
			searchError =
				error instanceof Error ? error.message : 'Gagal memuat nilai atribut.';
		} finally {
			if (currentRequestId === searchRequestId) {
				isSearching = false;
			}
		}
	}

	$effect(() => {
		const storeId = targetStoreId;
		const parsedCategoryId = parsePositiveId(categoryId);

		searchOpenId = null;
		listOpenId = null;
		searchQuery = '';
		searchResults = [];
		searchResultCounts = {};
		searchError = null;
		isSearching = false;
		customText = '';

		if (storeId === null || parsedCategoryId === null) {
			requestId += 1;
			controller?.abort();
			controller = null;
			definitions = [];
			isLoading = false;
			attributesError = null;
			return;
		}

		void loadAttributes();
	});

	$effect(() => {
		const openId = searchOpenId;
		const mode = searchMode;
		const query = searchQuery;
		const storeId = targetStoreId;
		const currentDefinitions = definitions;

		if (openId === null) {
			searchController?.abort();
			searchController = null;
			isSearching = false;
			searchError = null;
			return;
		}

		const definition =
			currentDefinitions.find((entry) => entry.attributeId === openId) ?? null;
		if (definition === null) {
			searchResults = [];
			isSearching = false;
			searchError = null;
			return;
		}

		if (mode === 'local') {
			searchController?.abort();
			searchController = null;
			const normalizedQuery = query.trim().toLowerCase();
			searchResults = definition.values
				.filter(
					(option) =>
						normalizedQuery === '' ||
						option.name.toLowerCase().includes(normalizedQuery)
				)
				.map((option) => ({ valueId: option.valueId, valueName: option.name }));
			isSearching = false;
			searchError = null;
			return;
		}

		if (storeId === null) {
			searchResults = [];
			isSearching = false;
			return;
		}

		searchController?.abort();
		const activeController = new AbortController();
		searchController = activeController;
		const currentRequestId = ++searchRequestId;
		isSearching = true;
		searchError = null;

		const timer = setTimeout(() => {
			void loadAttributeValues(
				storeId,
				definition.attributeId,
				query,
				currentRequestId,
				activeController
			);
		}, 300);

		return () => {
			clearTimeout(timer);
		};
	});

	onDestroy(() => {
		controller?.abort();
		searchController?.abort();
	});
</script>

{#snippet checkIcon()}
	<svg
		class="h-4 w-4 shrink-0"
		viewBox="0 0 24 24"
		fill="none"
		stroke="currentColor"
		stroke-width="2"
		aria-hidden="true"
	>
		<path d="m5 12 4 4L19 6" stroke-linecap="round" stroke-linejoin="round" />
	</svg>
{/snippet}

{#snippet checkboxMark(checked: boolean)}
	<span
		class={checked
			? 'flex h-4 w-4 shrink-0 items-center justify-center rounded-lg border border-primary bg-primary text-primary-foreground'
			: 'flex h-4 w-4 shrink-0 items-center justify-center rounded-lg border border-input bg-white dark:bg-card'}
	>
		{#if checked}
			<svg
				class="h-3 w-3"
				viewBox="0 0 24 24"
				fill="none"
				stroke="currentColor"
				stroke-width="2"
				aria-hidden="true"
			>
				<path d="m5 12 4 4L19 6" stroke-linecap="round" stroke-linejoin="round" />
			</svg>
		{/if}
	</span>
{/snippet}

{#snippet selectedChips(attr: ShopeeAttributeDefinition)}
	{#if selectedValues(attr.attributeId).length > 0}
		<div class="flex flex-wrap gap-1.5">
			{#each selectedValues(attr.attributeId) as value, index (attributeValueKey(value, index))}
				<span
					class="inline-flex max-w-full items-center gap-1 rounded-full border border-border bg-muted/60 py-0.5 pl-2.5 pr-1 text-xs text-foreground"
				>
					<span class="min-w-0 truncate">{valueLabel(value)}</span>
					<button
						type="button"
						class="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive disabled:cursor-not-allowed disabled:opacity-50"
						aria-label={`Hapus ${valueLabel(value)}`}
						disabled={disabled}
						onclick={() => removeAttributeValue(attr.attributeId, index)}
					>
						<svg
							class="h-3 w-3"
							viewBox="0 0 24 24"
							fill="none"
							stroke="currentColor"
							stroke-width="2"
							aria-hidden="true"
						>
							<path d="M18 6 6 18M6 6l12 12" stroke-linecap="round" stroke-linejoin="round" />
						</svg>
					</button>
				</span>
			{/each}
		</div>
	{/if}
{/snippet}

{#snippet customValueEditor(attr: ShopeeAttributeDefinition)}
	{#if dropdownHasOfficialOptions(attr)}
		<div class="border-t border-border p-2">
		<div class="flex items-center gap-2">
			<Input
				bind:value={customText}
				class="h-9"
				placeholder="Tambah nilai lain..."
				aria-label={`Tambah nilai lain ${attributeLabel(attr)}`}
				disabled={disabled}
				onkeydown={(event) => {
					if (event.key === 'Enter') {
						event.preventDefault();
						addCustomValue(attr);
					}
				}}
			/>
			<Button
				type="button"
				variant="outline"
				size="sm"
				disabled={disabled || customText.trim() === '' || isMaxReached(attr)}
				onclick={() => addCustomValue(attr)}
			>
				Tambah
			</Button>
		</div>
	</div>
	{/if}
{/snippet}

{#if !hasCategory}
	<Card>
		<CardContent class="py-10">
			<p class="text-center text-sm text-muted-foreground">
				Pilih kategori di bagian Informasi Produk untuk memuat merek dan atribut.
			</p>
		</CardContent>
	</Card>
{:else}
	<Card>
		<CardHeader>
			<CardTitle>Merek &amp; Atribut</CardTitle>
			<CardDescription>
				Data dimuat langsung dari Shopee berdasarkan kategori produk.
			</CardDescription>
		</CardHeader>
		<CardContent class="space-y-6">
			{#if !hasStore}
				<div class="rounded-lg border border-dashed border-border bg-muted/20 p-4">
					<p class="text-sm text-muted-foreground">
						Pilih toko tujuan terlebih dahulu untuk memuat merek dan atribut.
					</p>
				</div>
			{:else}
				<div class="space-y-1.5">
					<span class="text-sm font-medium text-foreground">Merek</span>
					<ShopeeBrandCombobox
						{targetStoreId}
						{categoryId}
						bind:brandId
						bind:brandName
						disabled={disabled}
					/>
				</div>

				{#if isLoading}
					<div class="space-y-3" role="status" aria-label="Memuat atribut Shopee">
						<div class="h-16 animate-pulse rounded-lg bg-muted"></div>
						<div class="h-16 animate-pulse rounded-lg bg-muted"></div>
					</div>
				{:else if attributesError}
					<div class="space-y-3 rounded-lg border border-destructive/30 bg-destructive/5 p-4">
						<p class="text-sm text-destructive" role="alert">{attributesError}</p>
						<Button type="button" variant="outline" size="sm" onclick={retryAttributes}>
							Coba Lagi
						</Button>
					</div>
				{:else if definitions.length === 0}
					<p class="text-sm text-muted-foreground">
						Kategori ini tidak memiliki atribut tambahan.
					</p>
				{:else}
					<div class="grid grid-cols-1 gap-4 md:grid-cols-2">
						{#each definitions as attr (attr.attributeId)}
							<div class="space-y-2">
								<div class="flex flex-wrap items-center gap-2">
									<span class="text-sm font-medium text-foreground">{attributeLabel(attr)}</span>
									{#if attr.isMandatory}
										<Badge variant="destructive" class="px-1.5 py-0 text-[10px]">Wajib</Badge>
									{/if}
								</div>

								{#if shouldRenderSearchPopover(attr)}
									{#if isMultipleAttribute(attr)}
										{@render selectedChips(attr)}
									{/if}
									<Popover.Root
										open={searchOpenId === attr.attributeId}
										onOpenChange={(nextOpen) => handleSearchOpenChange(attr, nextOpen)}
									>
										<Popover.Trigger
											type="button"
											class="flex h-9 w-full min-w-0 items-center justify-between gap-2 rounded-md border border-input bg-white px-3 py-1 text-left text-sm shadow-xs transition-[color,box-shadow] outline-none hover:bg-accent hover:text-accent-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-card"
											disabled={disabled}
											aria-label={`Pilih ${attributeLabel(attr)}`}
										>
											<span
												class={selectedValues(attr.attributeId).length > 0
													? 'min-w-0 flex-1 truncate text-foreground'
													: 'min-w-0 flex-1 truncate text-muted-foreground'}
											>
												{searchTriggerLabel(attr)}
											</span>
											<svg
												class="h-4 w-4 shrink-0 opacity-50"
												viewBox="0 0 24 24"
												fill="none"
												stroke="currentColor"
												stroke-width="2"
												aria-hidden="true"
											>
												<path d="m6 9 6 6 6-6" stroke-linecap="round" stroke-linejoin="round" />
											</svg>
										</Popover.Trigger>
										<Popover.Content
											class="w-80 max-w-[calc(100vw-2rem)] p-0"
											align="start"
											sideOffset={4}
										>
											<div class="border-b border-border p-2">
												<Input
													bind:value={searchQuery}
													class="h-9"
													placeholder="Cari nilai..."
													aria-label={`Cari nilai ${attributeLabel(attr)}`}
													disabled={disabled}
												/>
											</div>
											<div class="max-h-72 overflow-y-auto">
												{#if isSearching}
													<div
														class="space-y-2 p-3"
														role="status"
														aria-label="Memuat nilai atribut"
													>
														<div class="h-7 animate-pulse rounded-md bg-muted"></div>
														<div class="h-7 animate-pulse rounded-md bg-muted"></div>
														<div class="h-7 animate-pulse rounded-md bg-muted"></div>
													</div>
												{:else if searchError}
													<div class="space-y-3 p-3">
														<p class="text-sm text-destructive" role="alert">{searchError}</p>
														<Button
															type="button"
															variant="outline"
															size="sm"
															onclick={retrySearch}
														>
															Coba Lagi
														</Button>
													</div>
												{:else if searchResults.length === 0 && hasNoOfficialDropdownValues(attr)}
														<p class="p-3 text-sm text-amber-600 dark:text-amber-500" role="alert">
															{EMPTY_OFFICIAL_VALUES_MESSAGE}
														</p>
													{:else if searchResults.length === 0}
													<p class="p-3 text-sm text-muted-foreground">
														{searchQuery.trim() === ''
															? 'Tidak ada pilihan nilai.'
															: 'Nilai tidak ditemukan.'}
													</p>
												{:else}
													<div
														class="p-1"
														role="listbox"
														aria-label={`Nilai ${attributeLabel(attr)}`}
													>
														{#each searchResults as item (item.valueId)}
															{#if isMultipleAttribute(attr)}
																<button
																	type="button"
																	role="option"
																	aria-selected={isValueSelected(attr.attributeId, item.valueId)}
																	disabled={disabled ||
																		(!isValueSelected(attr.attributeId, item.valueId) &&
																			isMaxReached(attr))}
																	class={isValueSelected(attr.attributeId, item.valueId)
																		? 'flex w-full items-center gap-2 rounded-sm bg-accent px-2 py-1.5 text-left text-sm text-accent-foreground'
																		: 'flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-sm hover:bg-accent hover:text-accent-foreground disabled:pointer-events-none disabled:opacity-50'}
																	onclick={() => selectSearchResult(attr, item)}
																>
																	{@render checkboxMark(
																		isValueSelected(attr.attributeId, item.valueId)
																	)}
																	<span class="min-w-0 flex-1 truncate">
																		{searchResultLabel(attr, item)}
																	</span>
																</button>
															{:else}
																<button
																	type="button"
																	role="option"
																	aria-selected={isValueSelected(attr.attributeId, item.valueId)}
																	class={isValueSelected(attr.attributeId, item.valueId)
																		? 'flex w-full items-center justify-between gap-2 rounded-sm bg-accent px-2 py-1.5 text-left text-sm text-accent-foreground'
																		: 'flex w-full items-center justify-between gap-2 rounded-sm px-2 py-1.5 text-left text-sm hover:bg-accent hover:text-accent-foreground'}
																	onclick={() => selectSearchResult(attr, item)}
																>
																	<span class="min-w-0 flex-1 truncate">
																		{searchResultLabel(attr, item)}
																	</span>
																	{#if isValueSelected(attr.attributeId, item.valueId)}
																		{@render checkIcon()}
																	{/if}
																</button>
															{/if}
														{/each}
													</div>
												{/if}
												{#if isMultipleAttribute(attr) && isMaxReached(attr)}
													<p class="border-t border-border px-3 py-2 text-xs text-muted-foreground">
														Batas maksimal nilai tercapai.
													</p>
												{/if}
											</div>
											{#if isComboBox(attr) && isMultipleAttribute(attr)}
												{@render customValueEditor(attr)}
											{/if}
										</Popover.Content>
									</Popover.Root>
									{#if hasNoOfficialDropdownValues(attr) && searchOpenId !== attr.attributeId}
										<p
											class="text-xs text-amber-600 dark:text-amber-500"
											role="alert"
										>
											{EMPTY_OFFICIAL_VALUES_MESSAGE}
										</p>
									{/if}
									{#if isComboBox(attr) && !isMultipleAttribute(attr) && dropdownHasOfficialOptions(attr)}
										<Input
											value={singleCustomText(attr)}
											class="mt-2"
											placeholder="Atau ketik nilai lain..."
											aria-label={`Nilai lain ${attributeLabel(attr)}`}
											disabled={disabled}
											oninput={(event) =>
												handleCustomSingleInput(attr, event.currentTarget.value)}
										/>
									{/if}
									{#if isMultipleAttribute(attr) && maxValues(attr) !== null}
										<p class="text-xs text-muted-foreground">
											Maksimal {maxValues(attr)} nilai.
										</p>
									{/if}
								{:else if isMultipleSelectType(attr)}
									{@render selectedChips(attr)}
									<Popover.Root
										open={listOpenId === attr.attributeId}
										onOpenChange={(nextOpen) => handleListOpenChange(attr, nextOpen)}
									>
										<Popover.Trigger
											type="button"
											class="flex h-9 w-full min-w-0 items-center justify-between gap-2 rounded-md border border-input bg-white px-3 py-1 text-left text-sm shadow-xs transition-[color,box-shadow] outline-none hover:bg-accent hover:text-accent-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-card"
											disabled={disabled}
											aria-label={`Pilih ${attributeLabel(attr)}`}
										>
											<span
												class={selectedValues(attr.attributeId).length > 0
													? 'min-w-0 flex-1 truncate text-foreground'
													: 'min-w-0 flex-1 truncate text-muted-foreground'}
											>
												{selectedValues(attr.attributeId).length > 0
													? `${selectedValues(attr.attributeId).length} nilai dipilih`
													: 'Pilih nilai...'}
											</span>
											<svg
												class="h-4 w-4 shrink-0 opacity-50"
												viewBox="0 0 24 24"
												fill="none"
												stroke="currentColor"
												stroke-width="2"
												aria-hidden="true"
											>
												<path d="m6 9 6 6 6-6" stroke-linecap="round" stroke-linejoin="round" />
											</svg>
										</Popover.Trigger>
										<Popover.Content
											class="w-80 max-w-[calc(100vw-2rem)] p-0"
											align="start"
											sideOffset={4}
										>
											<div
												class="max-h-72 overflow-y-auto p-1"
												role="listbox"
												aria-multiselectable="true"
												aria-label={`Nilai ${attributeLabel(attr)}`}
											>
												{#if attr.values.length === 0 && hasNoOfficialDropdownValues(attr)}
														<p class="p-3 text-sm text-amber-600 dark:text-amber-500" role="alert">
															{EMPTY_OFFICIAL_VALUES_MESSAGE}
														</p>
													{:else if attr.values.length === 0}
													<p class="p-3 text-sm text-muted-foreground">
														Tidak ada pilihan nilai.
													</p>
												{:else}
													{#each attr.values as option (option.valueId)}
														<button
															type="button"
															role="option"
															aria-selected={isValueSelected(
																attr.attributeId,
																option.valueId
															)}
															disabled={disabled ||
																(!isValueSelected(attr.attributeId, option.valueId) &&
																	isMaxReached(attr))}
															class={isValueSelected(attr.attributeId, option.valueId)
																? 'flex w-full items-center gap-2 rounded-sm bg-accent px-2 py-1.5 text-left text-sm text-accent-foreground'
																: 'flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-sm hover:bg-accent hover:text-accent-foreground disabled:pointer-events-none disabled:opacity-50'}
															onclick={() => toggleOption(attr, option)}
														>
															{@render checkboxMark(
																isValueSelected(attr.attributeId, option.valueId)
															)}
															<span class="min-w-0 flex-1 truncate">
																{optionLabel(option)}
															</span>
														</button>
													{/each}
												{/if}
											</div>
											{#if isComboBox(attr)}
												{@render customValueEditor(attr)}
											{/if}
										</Popover.Content>
									</Popover.Root>
									{#if maxValues(attr) !== null}
										<p class="text-xs text-muted-foreground">
											Maksimal {maxValues(attr)} nilai.
										</p>
									{/if}
								{:else if isDropdownType(attr) && !dropdownHasOfficialOptions(attr)}
									<p class="text-sm text-amber-600 dark:text-amber-500" role="alert">
										{EMPTY_OFFICIAL_VALUES_MESSAGE}
									</p>
								{:else if isDropdownType(attr)}
									<div class="space-y-2">
										<select
											class="flex h-9 w-full min-w-0 rounded-md border border-input bg-white px-3 py-1 text-sm shadow-xs transition-[color,box-shadow] outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-card"
											value={singleSelectValue(attr)}
											disabled={disabled}
											aria-label={attributeLabel(attr)}
											onchange={(event) =>
												handleSingleSelectChange(attr, event.currentTarget.value)}
										>
											<option value="">Pilih...</option>
											{#each attr.values as option (option.valueId)}
												<option value={String(option.valueId)}>
													{optionLabel(option)}
												</option>
											{/each}
										</select>
										{#if isComboBox(attr)}
											<Input
												value={singleCustomText(attr)}
												placeholder="Atau ketik nilai lain..."
												aria-label={`Nilai lain ${attributeLabel(attr)}`}
												disabled={disabled}
												oninput={(event) =>
													handleCustomSingleInput(attr, event.currentTarget.value)}
											/>
										{/if}
									</div>
								{:else}
									<div class="flex flex-col gap-2 sm:flex-row">
										<Input
											type={inputValueType(attr)}
											value={firstDraft(attr.attributeId)?.originalValueName ?? ''}
											placeholder={attr.isMandatory ? 'Wajib diisi' : 'Opsional'}
											disabled={disabled}
											aria-label={attributeLabel(attr)}
											oninput={(event) =>
												handleTextInput(attr, event.currentTarget.value)}
										/>
										{#if hasUnits(attr)}
											<select
												class="flex h-9 w-full rounded-md border border-input bg-white px-3 py-1 text-sm shadow-xs transition-[color,box-shadow] outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-card sm:w-40"
												value={firstDraft(attr.attributeId)?.valueUnit ?? ''}
												disabled={disabled}
												aria-label={`Satuan ${attributeLabel(attr)}`}
												onchange={(event) =>
													handleUnitChange(attr, event.currentTarget.value)}
											>
												<option value="">Satuan</option>
												{#each attr.attributeUnitList as unit (unit)}
													<option value={unit}>{unit}</option>
												{/each}
											</select>
										{/if}
									</div>
								{/if}
							</div>
						{/each}
					</div>
				{/if}
			{/if}
		</CardContent>
	</Card>
{/if}

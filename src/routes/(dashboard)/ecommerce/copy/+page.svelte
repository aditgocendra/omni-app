<script lang="ts">
	import { onDestroy, untrack } from 'svelte';
	import * as Tabs from '#lib/components/ui/tabs/index.ts';
	import type { CopyChannel } from '#lib/types/product-copy.ts';
	import type { DraftToastOptions } from './draft-tab-utils.ts';
	import type { CopySelectionItem } from './source-tab-utils.ts';
	import type { PageData } from './$types';
	import CopiedTab from './CopiedTab.svelte';
	import CopyTargetDialog from './CopyTargetDialog.svelte';
	import DraftTab from './DraftTab.svelte';
	import ProductSourceTab from './ProductSourceTab.svelte';

	type CopyTab = 'Product' | 'Draft' | 'Copied';
	type ToastTone = 'success' | 'error' | 'info';
	type TabHandle = { refresh: (resetPage?: boolean) => Promise<void> };
	type OpenCopyPayload = { sourceType: CopyChannel; sourceStoreId: string | null; items: CopySelectionItem[] };
	type ToastState = { message: string; tone: ToastTone; href: string | null; label: string | null };

	const TABS: readonly CopyTab[] = ['Product', 'Draft', 'Copied'];
	const TAB_LABELS: Record<CopyTab, string> = { Product: 'Produk', Draft: 'Draft', Copied: 'Tersalin' };
	const TOAST_TONE_CLASS: Record<ToastTone, string> = {
		success: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700',
		error: 'border-destructive/40 bg-destructive/10 text-destructive',
		info: 'border-sky-500/40 bg-sky-500/10 text-sky-700'
	};
	const TOAST_DURATION_MS = 6000;

	let { data }: { data: PageData } = $props();

	let activeTab: CopyTab = $state(untrack(() => data.initialTab));
	let toast = $state<ToastState | null>(null);
	let toastTimer: ReturnType<typeof setTimeout> | null = null;
	let copyDialogOpen = $state(false);
	let copyPayload = $state<OpenCopyPayload | null>(null);
	let draftTab = $state<TabHandle | null>(null);
	let copiedTab = $state<TabHandle | null>(null);

	function selectTab(tab: CopyTab): void {
		if (activeTab === tab) return;
		activeTab = tab;
		if (typeof window === 'undefined') return;
		const url = new URL(window.location.href);
		url.searchParams.set('tab', tab);
		window.history.replaceState(null, '', url);
	}

	function isCopyTab(value: string): value is CopyTab {
		return (TABS as readonly string[]).includes(value);
	}

	function handleTabChange(value: string): void {
		if (!isCopyTab(value)) return;
		selectTab(value);
	}

	function clearToastTimer(): void {
		if (toastTimer === null) return;
		clearTimeout(toastTimer);
		toastTimer = null;
	}

	function showToast(message: string, options?: DraftToastOptions): void {
		toast = { message, tone: options?.tone ?? 'info', href: options?.href ?? null, label: options?.label ?? null };
		clearToastTimer();
		toastTimer = setTimeout(() => {
			toast = null;
			toastTimer = null;
		}, TOAST_DURATION_MS);
	}

	function dismissToast(): void {
		clearToastTimer();
		toast = null;
	}

	function handleOpenCopy(payload: OpenCopyPayload): void {
		copyPayload = payload;
		copyDialogOpen = true;
	}

	function handleCreated(createdIds: string[], targetChannel: CopyChannel): void {
		copyDialogOpen = false;
		const count = createdIds.length;
		const singleId = count === 1 ? (createdIds[0] ?? null) : null;
		const message = count === 1
			? `Draft ${targetChannel} berhasil dibuat.`
			: `${count} draft ${targetChannel} berhasil dibuat.`;
		showToast(
			message,
			singleId === null
				? { tone: 'success' }
				: { href: '/ecommerce/copy/drafts/' + singleId, label: 'Adjust Attributes', tone: 'success' }
		);
		selectTab('Draft');
		void draftTab?.refresh(true);
	}

	function handlePublished(): void {
		void copiedTab?.refresh(true);
	}

	onDestroy(() => {
		clearToastTimer();
	});
</script>

<div class="space-y-4">
	{#if data.loadError}
		<div role="alert" class="rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
			{data.loadError}
		</div>
	{/if}

	{#if toast}
		<div role="status" class="flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm {TOAST_TONE_CLASS[toast.tone]}">
			<div class="flex flex-wrap items-center gap-2">
				<span>{toast.message}</span>
				{#if toast.href !== null && toast.label !== null}
					<a href={toast.href} class="font-medium underline underline-offset-2">{toast.label}</a>
				{/if}
			</div>
			<button type="button" class="rounded-md border border-current px-2 py-1 text-xs font-medium hover:opacity-80" onclick={dismissToast}>Tutup</button>
		</div>
	{/if}

	<Tabs.Root value={activeTab} onValueChange={handleTabChange} class="gap-4">
		<Tabs.List class="grid w-full max-w-sm grid-cols-3 rounded-xl border border-border/80 bg-muted/60 p-1" 
		aria-label="Alur salin produk">
			{#each TABS as tab (tab)}
				<Tabs.Trigger class="rounded-lg text-xs font-semibold py-1.5" value={tab}>{TAB_LABELS[tab]}</Tabs.Trigger>
			{/each}
		</Tabs.List>

		<Tabs.Content value="Product" >
			<ProductSourceTab sources={data.sources} initialData={data.initialSourceProducts} onOpenCopy={handleOpenCopy} />
		</Tabs.Content>

		<Tabs.Content value="Draft" >
			<DraftTab bind:this={draftTab} sources={data.sources} initialData={data.initialDrafts} onPublished={handlePublished} onToast={showToast} />
		</Tabs.Content>

		<Tabs.Content value="Copied" >
			<CopiedTab bind:this={copiedTab} initialData={data.initialCopied} onToast={showToast} />
		</Tabs.Content>
	</Tabs.Root>
</div>

{#if copyPayload}
	<CopyTargetDialog
		bind:open={copyDialogOpen} sources={data.sources} sourceType={copyPayload.sourceType}
		sourceStoreId={copyPayload.sourceStoreId} items={copyPayload.items} onCreated={handleCreated}
	/>
{/if}

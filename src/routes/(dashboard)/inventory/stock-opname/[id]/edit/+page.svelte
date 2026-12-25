<script lang="ts">
	import { page } from "$app/state";
	import StockOpnameForm from "$lib/components/inventory/StockOpnameForm.svelte";
	import type { PageProps } from "./$types";

	let { data }: PageProps = $props();

	const opnameId = $derived(page.params.id ?? "");
</script>

<StockOpnameForm
	mode="edit"
	{opnameId}
	recorders={data.recorders}
	initialOpname={data.opname}
	initialCandidates={data.initialCandidates}
	initialLoadError={data.loadError}
/>

<script lang="ts">
	import StockOpnameForm from "$lib/components/inventory/StockOpnameForm.svelte";
	import type { PageProps } from "./$types";

	let { data }: PageProps = $props();
</script>

<StockOpnameForm
	mode="create"
	recorders={data.recorders}
	initialLoadError={data.loadError}
/>

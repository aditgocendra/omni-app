<script lang="ts">
	import { page } from "$app/state";
	import StockOpnameForm from "$lib/components/inventory/StockOpnameForm.svelte";

	const opnameId = $derived(page.params.id ?? "");
</script>

<StockOpnameForm mode="edit" {opnameId} />

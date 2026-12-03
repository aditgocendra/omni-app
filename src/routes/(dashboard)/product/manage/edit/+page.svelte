<script lang="ts">
	import { page } from "$app/state";
	import ProductForm from "$lib/components/product/ProductForm.svelte";

	const productId = $derived(page.url.searchParams.get("id") ?? undefined);
</script>

<ProductForm mode="edit" {productId} />

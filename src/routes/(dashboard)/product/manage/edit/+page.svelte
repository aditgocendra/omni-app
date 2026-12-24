<script lang="ts">
	import type { PageProps } from "./$types";
	import ProductForm from "$lib/components/product/ProductForm.svelte";

	let { data }: PageProps = $props();
</script>

<ProductForm mode="edit" productId={data.productId ?? undefined} initialProduct={data.product} initialLoadError={data.loadError} />

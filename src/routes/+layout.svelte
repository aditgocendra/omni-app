<script lang="ts">
	import "./layout.css";
	import { ModeWatcher } from "mode-watcher";
	import { page } from "$app/state";
	import { goto } from "$app/navigation";
	import { setMasterState } from "$lib/state/master.svelte.js";
	import { untrack } from "svelte";
	import type { LayoutProps } from "./$types";

	let { data, children }: LayoutProps = $props();

	const master = setMasterState(untrack(() => data.master));

	$effect(() => {
		master.sync(data.master);
	});

	// Guard: Determine if system startup is required
	const isSetupRequired = $derived(data?.isSetupRequired ?? false);
	const hasUser = $derived(Boolean(data?.user));

	// Guard: Determine if the current route is allowed to be rendered
	const isAllowed = $derived.by(() => {
		const pathname = page.url.pathname;

		if (isSetupRequired) {
			return pathname === "/startup";
		}

		if (pathname === "/startup") {
			return false;
		}

		if (!hasUser && pathname !== "/sign-in") {
			return false;
		}

		if (hasUser && pathname === "/sign-in") {
			return false;
		}

		return true;
	});

	// Evaluate client-side route redirects
	$effect(() => {
		const pathname = page.url.pathname;
		const setupRequired = isSetupRequired;

		if (setupRequired) {
			if (pathname !== "/startup") {
				goto("/startup");
			}
		} else {
			if (pathname === "/startup") {
				goto(hasUser ? "/" : "/sign-in");
			} else if (!hasUser && pathname !== "/sign-in") {
				goto("/sign-in");
			} else if (hasUser && pathname === "/sign-in") {
				goto("/");
			}
		}
	});
</script>

<svelte:head>
	<title>Cronsyst</title>
</svelte:head>

<ModeWatcher defaultMode="light" track={true} />

{#if isAllowed}
	{@render children()}
{/if}

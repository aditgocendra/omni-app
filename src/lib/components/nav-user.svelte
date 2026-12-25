<script lang="ts">
	import * as Avatar from "$lib/components/ui/avatar/index.js";
	import * as DropdownMenu from "$lib/components/ui/dropdown-menu/index.js";
	import * as Sidebar from "$lib/components/ui/sidebar/index.js";
	import { useSidebar } from "$lib/components/ui/sidebar/index.js";
	import BadgeCheckIcon from "@lucide/svelte/icons/badge-check";
	import BellIcon from "@lucide/svelte/icons/bell";
	import ChevronsUpDownIcon from "@lucide/svelte/icons/chevrons-up-down";
	import CreditCardIcon from "@lucide/svelte/icons/credit-card";
	import LogOutIcon from "@lucide/svelte/icons/log-out";
	import SparklesIcon from "@lucide/svelte/icons/sparkles";
	import { t } from "$lib/i18n/index.js";
	import { page } from "$app/state";
	import { goto, invalidateAll } from "$app/navigation";
	import {
		getSessionUserDisplayName,
		LEGACY_AUTH_STORAGE_KEYS,
	} from "#lib/contracts/auth.ts";

	let { user }: { user: { name: string; email: string; avatar: string } } =
		$props();
	const sidebar = useSidebar();

	const activeUser = $derived({
		name: getSessionUserDisplayName(page.data.user, user.name),
		email: page.data.user?.email || user.email,
		avatar: user.avatar,
	});
</script>

<Sidebar.Menu>
	<Sidebar.MenuItem>
		<DropdownMenu.Root>
			<DropdownMenu.Trigger>
				{#snippet child({ props }: { props: Record<string, unknown> })}
					<Sidebar.MenuButton
						size="lg"
						class="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
						{...props}
					>
						<Avatar.Root class="size-8 rounded-lg">
							<Avatar.Image src={activeUser.avatar} alt={activeUser.name} />
							<Avatar.Fallback class="rounded-lg"
								>CN</Avatar.Fallback
							>
						</Avatar.Root>
						<div
							class="grid flex-1 text-start text-sm leading-tight"
						>
							<span class="truncate font-medium">{activeUser.name}</span
							>
							<span class="truncate text-xs">{activeUser.email}</span>
						</div>
						<ChevronsUpDownIcon class="ms-auto size-4" />
					</Sidebar.MenuButton>
				{/snippet}
			</DropdownMenu.Trigger>
			<DropdownMenu.Content
				class="w-(--bits-dropdown-menu-anchor-width) min-w-56 rounded-lg"
				side={sidebar.isMobile ? "bottom" : "right"}
				align="end"
				sideOffset={4}
			>
				<DropdownMenu.Label class="p-0 font-normal">
					<div
						class="flex items-center gap-2 px-1 py-1.5 text-start text-sm"
					>
						<Avatar.Root class="size-8 rounded-lg">
							<Avatar.Image src={activeUser.avatar} alt={activeUser.name} />
							<Avatar.Fallback class="rounded-lg"
								>CN</Avatar.Fallback
							>
						</Avatar.Root>
						<div
							class="grid flex-1 text-start text-sm leading-tight"
						>
							<span class="truncate font-medium">{activeUser.name}</span
							>
							<span class="truncate text-xs">{activeUser.email}</span>
						</div>
					</div>
				</DropdownMenu.Label>

				<DropdownMenu.Separator />
				<DropdownMenu.Group>
					<DropdownMenu.Item>
						{#snippet child({ props }: { props: Record<string, unknown> })}
							<a href="/settings/account" class="flex items-center gap-2 w-full" {...props}>
								<BadgeCheckIcon class="size-4" />
								<span>{t("common.account")}</span>
							</a>
						{/snippet}
					</DropdownMenu.Item>
				</DropdownMenu.Group>
				<DropdownMenu.Separator />
				<DropdownMenu.Item
					class="gap-2 cursor-pointer text-destructive focus:text-destructive"
					onSelect={async () => {
						if (typeof localStorage !== "undefined") {
							for (const key of LEGACY_AUTH_STORAGE_KEYS) {
								localStorage.removeItem(key);
							}
						}
						try {
							await fetch("/api/auth/logout", {
								method: "POST",
								headers: { accept: "application/json" },
							});
						} catch {
							// abaikan
						}
						await invalidateAll();
						await goto("/sign-in");
					}}
				>
					<LogOutIcon class="size-4" />
					<span>{t("common.logout")}</span>
				</DropdownMenu.Item>
			</DropdownMenu.Content>
		</DropdownMenu.Root>
	</Sidebar.MenuItem>
</Sidebar.Menu>

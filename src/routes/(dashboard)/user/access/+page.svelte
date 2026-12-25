<script lang="ts">
	import * as Card from "$lib/components/ui/card/index.js";
	import * as Button from "$lib/components/ui/button/index.js";
	import * as Select from "$lib/components/ui/select/index.js";
	import * as Skeleton from "$lib/components/ui/skeleton/index.js";
	import { Badge } from "$lib/components/ui/badge/index.js";
	import { Switch } from "$lib/components/ui/switch/index.js";
	import { Input } from "$lib/components/ui/input/index.js";
	import { t } from "$lib/i18n/index.js";
	import { cn } from "$lib/utils.js";
	import { page } from "$app/state";
	import { applyAction, deserialize, type ActionResult } from "$app/forms";
	import type { PageProps } from "./$types";
	import type {
		RoleRecord,
		ModulePermissionGroup,
		PermissionAction,
		AccessMatrixData,
		RoleAccessDetailData,
	} from "#lib/contracts/rbac.ts";

	import KeyRoundIcon from "@lucide/svelte/icons/key-round";
	import ShieldAlertIcon from "@lucide/svelte/icons/shield-alert";
	import ShieldIcon from "@lucide/svelte/icons/shield";
	import SaveIcon from "@lucide/svelte/icons/save";
	import RotateCcwIcon from "@lucide/svelte/icons/rotate-ccw";
	import SearchIcon from "@lucide/svelte/icons/search";
	import CheckCheckIcon from "@lucide/svelte/icons/check-check";
	import CheckCircle2Icon from "@lucide/svelte/icons/check-circle-2";
	import AlertCircleIcon from "@lucide/svelte/icons/alert-circle";
	import LockIcon from "@lucide/svelte/icons/lock";
	import CheckIcon from "@lucide/svelte/icons/check";
	import XIcon from "@lucide/svelte/icons/x";
	import LoaderCircleIcon from "@lucide/svelte/icons/loader-circle";

	let { data }: PageProps = $props();

	// Live Matrix State from Backend
	let roles = $state<RoleRecord[]>([]);
	let moduleGroups = $state<ModulePermissionGroup[]>([]);
	let allPermissionCodes = $state<string[]>([]);
	let rolePermissions = $state<Record<string, string[]>>({});

	let isLoading = $state(true);
	let isSaving = $state(false);
	let isResetting = $state(false);
	let selectedRoleKey = $state<string>("super_admin");
	let searchQuery = $state("");
	let selectedModuleId = $state<string>("all");
	let toast = $state<{ message: string; type: "success" | "error" } | null>(
		null,
	);

	let lastHydratedMatrix: AccessMatrixData | null = null;
	let lastLoadError: string | null = null;

	function isRecord(value: unknown): value is Record<string, unknown> {
		return typeof value === "object" && value !== null && !Array.isArray(value);
	}

	function isStringArray(value: unknown): value is string[] {
		return (
			Array.isArray(value) &&
			value.every((item) => typeof item === "string")
		);
	}

	function showToast(message: string, type: "success" | "error" = "success") {
		toast = { message, type };
		setTimeout(() => {
			if (toast?.message === message) toast = null;
		}, 3500);
	}

	function mapBackendRoleToRecord(r: RoleAccessDetailData): RoleRecord {
		const d = new Date(r.createdAt);
		let formattedDate = "-";
		if (!isNaN(d.getTime())) {
			const day = String(d.getDate()).padStart(2, "0");
			const month = String(d.getMonth() + 1).padStart(2, "0");
			const year = d.getFullYear();
			formattedDate = `${day}/${month}/${year}`;
		}

		return {
			id: r.id,
			name: r.name,
			key: r.key,
			description: r.description || "",
			usersCount: r.usersCount ?? 0,
			status: r.status === "ACTIVE" ? "active" : "disable",
			isSystem: r.isSystem,
			createdAt: formattedDate,
			updatedAt: r.updatedAt ? new Date(r.updatedAt).toISOString() : undefined,
		};
	}

	// Show load error toast once per distinct error message
	$effect(() => {
		const loadError = data.loadError;
		if (!loadError || loadError === lastLoadError) return;
		lastLoadError = loadError;
		showToast(loadError, "error");
	});

	// Hydrate matrix state from server load data
	$effect(() => {
		const matrix = data.matrix;

		if (matrix && matrix !== lastHydratedMatrix) {
			lastHydratedMatrix = matrix;

			moduleGroups = matrix.modules;

			const mappedRoles = matrix.roles.map(mapBackendRoleToRecord);
			roles = mappedRoles;
			allPermissionCodes = matrix.allPermissionCodes;

			const permMap: Record<string, string[]> = {};
			for (const r of matrix.roles) {
				permMap[r.key] = [...r.permissionCodes];
			}
			rolePermissions = permMap;

			const paramRole = page.url.searchParams.get("role");
			if (paramRole && mappedRoles.some((r) => r.key === paramRole)) {
				selectedRoleKey = paramRole;
			} else if (
				mappedRoles.length > 0 &&
				!mappedRoles.some((r) => r.key === selectedRoleKey)
			) {
				selectedRoleKey = mappedRoles[0].key;
			}
		}

		isLoading = false;
	});

	// Synchronize URL query param changes if navigation occurs
	$effect(() => {
		const paramRole = page.url.searchParams.get("role");
		if (paramRole && roles.some((r) => r.key === paramRole)) {
			selectedRoleKey = paramRole;
		}
	});

	// Derived Active Role
	const activeRole = $derived(
		roles.find((r) => r.key === selectedRoleKey) || roles[0],
	);
	const isSuperAdmin = $derived(selectedRoleKey === "super_admin");

	// Role Select Options
	const roleSelectOptions = $derived(
		roles.map((r) => ({
			value: r.key,
			label: r.name,
		})),
	);

	// Permissions counts for active role
	const totalPermissionsCount = $derived(allPermissionCodes.length);
	const currentGrantedIds = $derived<string[]>(
		isSuperAdmin
			? [...allPermissionCodes]
			: rolePermissions[selectedRoleKey] || [],
	);
	const grantedCount = $derived(currentGrantedIds.length);
	const grantedPercentage = $derived(
		totalPermissionsCount > 0
			? Math.round((grantedCount / totalPermissionsCount) * 100)
			: 0,
	);

	// Filtered Module Permission Groups
	const filteredModuleGroups = $derived(
		moduleGroups
			.filter((group) => {
				if (selectedModuleId === "all") return true;
				return group.id === selectedModuleId;
			})
			.map((group) => {
				const query = searchQuery.trim().toLowerCase();
				if (!query) return group;

				const matchedPermissions = group.permissions.filter(
					(perm) =>
						perm.name.toLowerCase().includes(query) ||
						perm.description.toLowerCase().includes(query) ||
						perm.action.toLowerCase().includes(query) ||
						group.name.toLowerCase().includes(query) ||
						perm.id.toLowerCase().includes(query),
				);

				return {
					...group,
					permissions: matchedPermissions,
				};
			})
			.filter((group) => group.permissions.length > 0),
	);

	function isGranted(permissionCode: string): boolean {
		if (isSuperAdmin) return true;
		return currentGrantedIds.includes(permissionCode);
	}

	function togglePermission(permissionCode: string) {
		if (isSuperAdmin) return;

		const current = rolePermissions[selectedRoleKey] || [];
		if (current.includes(permissionCode)) {
			rolePermissions[selectedRoleKey] = current.filter(
				(code) => code !== permissionCode,
			);
		} else {
			rolePermissions[selectedRoleKey] = [...current, permissionCode];
		}
	}

	function handleGrantAll() {
		if (isSuperAdmin) return;
		rolePermissions[selectedRoleKey] = [...allPermissionCodes];
		showToast(t("user.access.grantAll"), "success");
	}

	function handleRevokeAll() {
		if (isSuperAdmin) return;
		rolePermissions[selectedRoleKey] = [];
		showToast(t("user.access.revokeAll"), "success");
	}

	type AccessActionOutcome =
		| { ok: true; detail: { permissionCodes: string[] } }
		| { ok: false; message: string };

	async function submitAccessAction(
		actionName: "resetPermissions" | "savePermissions",
		formData: FormData,
	): Promise<AccessActionOutcome> {
		const response = await fetch(`?/${actionName}`, {
			method: "POST",
			body: formData,
			headers: {
				accept: "application/json",
				"x-sveltekit-action": "true",
			},
		});

		const serialized = await response.text();
		let deserialized: unknown = null;
		try {
			deserialized = deserialize(serialized);
		} catch {
			return { ok: false, message: "Respons server tidak valid." };
		}

		const result = isRecord(deserialized) ? deserialized : null;
		if (!result) {
			return { ok: false, message: "Respons server tidak valid." };
		}

		const resultType = result.type;
		const isActionResult =
			resultType === "success" ||
			resultType === "failure" ||
			resultType === "redirect" ||
			resultType === "error";
		if (!isActionResult) {
			return { ok: false, message: "Respons server tidak valid." };
		}

		await applyAction(result as unknown as ActionResult);

		if (resultType !== "success") {
			const failureData = isRecord(result.data) ? result.data : null;
			const failureMessage =
				failureData &&
				typeof failureData.message === "string" &&
				failureData.message.trim().length > 0
					? failureData.message
					: "Gagal memproses permintaan.";
			return { ok: false, message: failureMessage };
		}

		const successData = isRecord(result.data) ? result.data : null;
		const detailRecord =
			successData && isRecord(successData.detail)
				? successData.detail
				: null;
		const permissionCodes =
			detailRecord && isStringArray(detailRecord.permissionCodes)
				? detailRecord.permissionCodes
				: null;

		if (!permissionCodes) {
			return {
				ok: false,
				message: "Respons detail hak akses tidak valid.",
			};
		}

		return { ok: true, detail: { permissionCodes } };
	}

	async function handleResetDefaults() {
		if (isSuperAdmin || isResetting || !activeRole) return;

		const roleKey = selectedRoleKey;
		const roleName = activeRole.name;
		const formData = new FormData();
		formData.set("roleId", activeRole.id);

		isResetting = true;
		try {
			const result = await submitAccessAction(
				"resetPermissions",
				formData,
			);

			if (result.ok) {
				rolePermissions[roleKey] = [...result.detail.permissionCodes];
				showToast(
					t("user.access.toastReset").replace("{role}", roleName),
					"success",
				);
			} else {
				showToast(result.message, "error");
			}
		} catch (err: unknown) {
			showToast(
				err instanceof Error && err.message.length > 0
					? err.message
					: "Gagal mengembalikan hak akses ke default.",
				"error",
			);
		} finally {
			isResetting = false;
		}
	}

	function toggleGroup(group: ModulePermissionGroup) {
		if (isSuperAdmin) return;

		const groupPermissionCodes = group.permissions.map(
			(p) => p.id,
		);
		const current = rolePermissions[selectedRoleKey] || [];
		const allInGroupGranted = groupPermissionCodes.every((code) =>
			current.includes(code),
		);

		if (allInGroupGranted) {
			rolePermissions[selectedRoleKey] = current.filter(
				(code) => !groupPermissionCodes.includes(code),
			);
		} else {
			const combined = Array.from(
				new Set([...current, ...groupPermissionCodes]),
			);
			rolePermissions[selectedRoleKey] = combined;
		}
	}

	async function handleSave() {
		if (isSuperAdmin || isSaving || !activeRole) return;

		const roleKey = selectedRoleKey;
		const roleName = activeRole.name;
		const granted = rolePermissions[roleKey] || [];

		const formData = new FormData();
		formData.set("roleId", activeRole.id);
		formData.set("permissionCodes", JSON.stringify(granted));

		isSaving = true;
		try {
			const result = await submitAccessAction(
				"savePermissions",
				formData,
			);

			if (result.ok) {
				rolePermissions[roleKey] = [...result.detail.permissionCodes];
				showToast(
					t("user.access.toastSaved").replace("{role}", roleName),
					"success",
				);
			} else {
				showToast(result.message, "error");
			}
		} catch (err: unknown) {
			showToast(
				err instanceof Error && err.message.length > 0
					? err.message
					: "Gagal menyimpan konfigurasi hak akses.",
				"error",
			);
		} finally {
			isSaving = false;
		}
	}

	function getActionBadge(action: PermissionAction) {
		switch (action) {
			case "view":
				return {
					label: t("user.access.actionView"),
					class: "bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-500/20",
				};
			case "create":
				return {
					label: t("user.access.actionCreate"),
					class: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20",
				};
			case "edit":
				return {
					label: t("user.access.actionEdit"),
					class: "bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20",
				};
			case "delete":
				return {
					label: t("user.access.actionDelete"),
					class: "bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/20",
				};
			case "manage":
				return {
					label: t("user.access.actionManage"),
					class: "bg-purple-500/10 text-purple-700 dark:text-purple-400 border-purple-500/20",
				};
			case "export":
				return {
					label: t("user.access.actionExport"),
					class: "bg-indigo-500/10 text-indigo-700 dark:text-indigo-400 border-indigo-500/20",
				};
			default:
				return {
					label: action,
					class: "bg-muted text-muted-foreground border-border",
				};
		}
	}
</script>

<svelte:head>
	<title>{t("user.access.title")} | OmniFlow</title>
</svelte:head>

<!-- Toast Notification -->
{#if toast}
	<div
		class="fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-xl bg-foreground px-4 py-3 text-xs font-semibold text-background shadow-xl animate-in slide-in-from-bottom-5 duration-200"
	>
		{#if toast.type === "error"}
			<AlertCircleIcon class="size-4 text-rose-400 shrink-0" />
		{:else}
			<CheckCircle2Icon class="size-4 text-emerald-400 shrink-0" />
		{/if}
		<span>{toast.message}</span>
	</div>
{/if}

<div class="space-y-6 w-full">
	<!-- Page Header -->
	<div
		class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-border/60"
	>
		<div>
			<h1
				class="font-heading text-2xl font-bold tracking-tight text-foreground flex items-center gap-2"
			>
				<KeyRoundIcon class="size-6 text-primary" />
				<span>{t("user.access.title")}</span>
			</h1>
			<p class="text-xs text-muted-foreground mt-1">
				{t("user.access.subtitle")}
			</p>
		</div>

		<div class="flex items-center gap-3">
			<Button.Root
				type="button"
				onclick={handleSave}
				disabled={isSaving || isSuperAdmin || isLoading}
				class="h-9 px-4 text-xs font-semibold bg-primary text-primary-foreground hover:bg-primary/90 cursor-pointer flex items-center gap-2 shadow-xs shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
			>
				{#if isSaving}
					<LoaderCircleIcon class="size-4 animate-spin" />
				{:else}
					<SaveIcon class="size-4" />
				{/if}
				<span>{t("user.access.savePermissions")}</span>
			</Button.Root>
		</div>
	</div>

	{#if isLoading}
		<!-- Loading Skeleton State -->
		<div class="space-y-6">
			<Card.Root class="border-border/70 shadow-2xs overflow-hidden">
				<Card.Header class="pb-3 border-b border-border/50 bg-muted/20">
					<div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
						<Skeleton.Root class="h-9 w-60 rounded-md" />
						<div class="flex items-center gap-1.5">
							<Skeleton.Root class="h-7 w-20 rounded-md" />
							<Skeleton.Root class="h-7 w-20 rounded-md" />
							<Skeleton.Root class="h-7 w-20 rounded-md" />
						</div>
					</div>
				</Card.Header>
				<Card.Content class="p-6 space-y-4">
					<Skeleton.Root class="h-20 w-full rounded-xl" />
				</Card.Content>
			</Card.Root>

			<div class="space-y-4">
				<Skeleton.Root class="h-44 w-full rounded-xl" />
				<Skeleton.Root class="h-44 w-full rounded-xl" />
			</div>
		</div>
	{:else}
		<!-- Active Role Selector Card & Metrics -->
		<Card.Root class="border-border/70 shadow-2xs overflow-hidden">
			<Card.Header class="pb-3 border-b border-border/50 bg-muted/20">
				<div
					class="flex flex-col lg:flex-row lg:items-center justify-between gap-4"
				>
					<!-- Role Switcher -->
					<div class="flex flex-col sm:flex-row sm:items-center gap-3">
						<span
							class="text-xs font-bold text-foreground uppercase tracking-wider shrink-0 flex items-center gap-1.5"
						>
							<ShieldIcon class="size-3.5 text-primary" />
							{t("user.access.selectRoleLabel")}:
						</span>
						<div class="w-full sm:w-80 shrink-0">
							<Select.Root
								type="single"
								bind:value={selectedRoleKey}
								items={roleSelectOptions}
							>
								<Select.Trigger
									class="h-9 w-full sm:w-50 shrink-0 text-xs font-medium bg-background justify-between"
								>
									<Select.Value class="truncate text-left" />
								</Select.Trigger>
								<Select.Content>
									{#each roleSelectOptions as opt}
										<Select.Item
											value={opt.value}
											label={opt.label}
										>
											{opt.label}
										</Select.Item>
									{/each}
								</Select.Content>
							</Select.Root>
						</div>
					</div>

					<!-- Role Quick Pills -->
					<div
						class="flex flex-wrap items-center gap-1.5 overflow-x-auto"
					>
						{#each roles as r}
							<button
								type="button"
								onclick={() => (selectedRoleKey = r.key)}
								class={cn(
									"px-2.5 py-1 rounded-md text-[11px] font-medium transition-all cursor-pointer border",
									selectedRoleKey === r.key
										? "bg-primary text-primary-foreground border-primary shadow-2xs"
										: "bg-background hover:bg-muted text-muted-foreground hover:text-foreground border-border",
								)}
							>
								{r.name}
							</button>
						{/each}
					</div>
				</div>
			</Card.Header>

			<Card.Content class="p-4 sm:p-6 space-y-4">
				{#if activeRole}
					<!-- Role Details Banner -->
					<div
						class="flex flex-col md:flex-row md:items-center justify-between gap-4 p-4 rounded-xl border border-border/80 bg-card"
					>
						<div class="space-y-1">
							<div class="flex items-center gap-2">
								<h2 class="text-base font-bold text-foreground">
									{activeRole.name}
								</h2>
								{#if activeRole.isSystem}
									<Badge
										variant="secondary"
										class="text-[10px] px-1.5 py-0 h-4 font-medium bg-primary/10 text-primary border-primary/20"
									>
										{t("user.role.badgeSystem")}
									</Badge>
								{:else}
									<Badge
										variant="outline"
										class="text-[10px] px-1.5 py-0 h-4 font-normal text-muted-foreground"
									>
										{t("user.role.badgeCustom")}
									</Badge>
								{/if}
								<code
									class="text-[11px] font-mono px-1.5 py-0.5 rounded bg-muted text-muted-foreground"
								>
									{activeRole.key}
								</code>
							</div>
							<p
								class="text-xs text-muted-foreground max-w-2xl leading-relaxed"
							>
								{activeRole.description}
							</p>
						</div>

						<!-- Permissions Status / Progress -->
						<div
							class="flex flex-col sm:items-end gap-1.5 shrink-0 min-w-48"
						>
							<div class="flex items-center gap-2">
								<span class="text-xs font-semibold text-foreground">
									{grantedCount} / {totalPermissionsCount}
								</span>
								<Badge
									class={cn(
										"text-[10px] font-bold px-2 py-0.5",
										grantedPercentage === 100
											? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30"
											: "bg-primary/10 text-primary border-primary/20",
									)}
								>
									{grantedPercentage}% Granted
								</Badge>
							</div>

							<!-- Visual Progress Bar -->
							<div
								class="w-full h-2 rounded-full bg-muted overflow-hidden"
							>
								<div
									class={cn(
										"h-full transition-all duration-300",
										grantedPercentage === 100
											? "bg-emerald-500"
											: "bg-primary",
									)}
									style="width: {grantedPercentage}%"
								></div>
							</div>
						</div>
					</div>
				{/if}

				<!-- Super Admin Unrestricted Alert -->
				{#if isSuperAdmin}
					<div
						class="flex items-start gap-3 p-4 rounded-xl border border-primary/20 bg-primary/5 text-foreground"
					>
						<LockIcon class="size-5 text-primary shrink-0 mt-0.5" />
						<div class="space-y-1">
							<h3 class="text-xs font-bold text-primary">
								{t("user.access.superAdminNoticeTitle")}
							</h3>
							<p
								class="text-xs text-muted-foreground leading-relaxed"
							>
								{t("user.access.superAdminNoticeDesc")}
							</p>
						</div>
					</div>
				{/if}
			</Card.Content>
		</Card.Root>

		<!-- Action & Filter Bar (full width) -->
		<Card.Root class="w-full space-y-3 border-border/70 shadow-2xs">
			<Card.Content
				class="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3"
			>
				<!-- Search & Module Filter -->
				<div
					class="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 flex-1"
				>
					<!-- Search Column - full width -->
					<div class="relative flex-1">
						<SearchIcon
							class="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground z-10"
						/>
						<Input
							type="text"
							role="searchbox"
							bind:value={searchQuery}
							placeholder={t("user.access.searchPermissions")}
							class="h-10 w-full rounded-lg border border-border/80 bg-white dark:bg-card pl-10 pr-9 text-xs sm:text-sm text-foreground placeholder:text-muted-foreground/70 focus:border-primary focus:outline-hidden focus:ring-1 focus:ring-primary focus-visible:border-primary focus-visible:ring-1 focus-visible:ring-primary shadow-xs transition-all [&::-webkit-search-cancel-button]:hidden [&::-webkit-search-decoration]:hidden"
						/>
						{#if searchQuery}
							<button
								type="button"
								onclick={() => (searchQuery = "")}
								class="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
								aria-label="Clear search"
							>
								<XIcon class="size-4" />
							</button>
						{/if}
					</div>

					<!-- Module Filter -->
					<div class="w-full sm:w-56 shrink-0">
						<Select.Root
							type="single"
							bind:value={selectedModuleId}
							items={[
								{
									value: "all",
									label: t("user.access.filterModule"),
								},
								...moduleGroups.map((g) => ({
									value: g.id,
									label: g.name,
								})),
							]}
						>
							<Select.Trigger
								class="h-10 w-full rounded-lg border border-border bg-white dark:bg-card px-3 text-xs font-medium text-foreground shadow-xs cursor-pointer hover:border-primary/50 hover:bg-slate-50 dark:hover:bg-muted/60 transition-colors justify-between"
							>
								<Select.Value
									placeholder={t("user.access.filterModule")}
									class="truncate text-left"
								/>
							</Select.Trigger>
							<Select.Content>
								<Select.Item
									value="all"
									label={t("user.access.filterModule")}
								>
									{t("user.access.filterModule")}
								</Select.Item>
								{#each moduleGroups as g}
									<Select.Item value={g.id} label={g.name}>
										{g.name}
									</Select.Item>
								{/each}
							</Select.Content>
						</Select.Root>
					</div>
				</div>

				<!-- Bulk Action Buttons -->
				<div class="flex flex-wrap items-center gap-2 shrink-0">
					<Button.Root
						variant="outline"
						size="sm"
						type="button"
						disabled={isSuperAdmin}
						onclick={handleGrantAll}
						class="h-10 px-3.5 text-xs font-medium rounded-lg border border-border bg-white dark:bg-card hover:bg-muted text-foreground flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shadow-xs transition-colors"
					>
						<CheckCheckIcon
							class="size-4 text-emerald-600 dark:text-emerald-400"
						/>
						<span>{t("user.access.grantAll")}</span>
					</Button.Root>

					<Button.Root
						variant="outline"
						size="sm"
						type="button"
						disabled={isSuperAdmin}
						onclick={handleRevokeAll}
						class="h-10 px-3.5 text-xs font-medium rounded-lg border border-border bg-white dark:bg-card hover:bg-muted text-foreground flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shadow-xs transition-colors"
					>
						<XIcon class="size-4 text-rose-600 dark:text-rose-400" />
						<span>{t("user.access.revokeAll")}</span>
					</Button.Root>

					<Button.Root
						variant="outline"
						size="sm"
						type="button"
						disabled={isSuperAdmin || isResetting}
						onclick={handleResetDefaults}
						class="h-10 px-3.5 text-xs font-medium rounded-lg border border-border bg-white dark:bg-card hover:bg-muted text-foreground flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shadow-xs transition-colors"
					>
						{#if isResetting}
							<LoaderCircleIcon class="size-4 animate-spin text-muted-foreground" />
						{:else}
							<RotateCcwIcon class="size-4 text-muted-foreground" />
						{/if}
						<span>{t("user.access.resetDefaults")}</span>
					</Button.Root>
				</div>
			</Card.Content>
		</Card.Root>

		<!-- Permissions Matrix by Module -->
		<div class="space-y-5">
			{#if filteredModuleGroups.length === 0}
				<Card.Root class="border-border/70 shadow-2xs">
					<Card.Content class="p-12 text-center">
						<div
							class="flex flex-col items-center justify-center gap-2"
						>
							<ShieldAlertIcon
								class="size-10 text-muted-foreground/40"
							/>
							<p class="text-sm font-semibold text-foreground">
								{t("user.access.emptyState")}
							</p>
							<Button.Root
								variant="outline"
								size="sm"
								onclick={() => {
									searchQuery = "";
									selectedModuleId = "all";
								}}
								class="text-xs h-8 mt-2 cursor-pointer"
							>
								{t("user.role.reset")}
							</Button.Root>
						</div>
					</Card.Content>
				</Card.Root>
			{:else}
				{#each filteredModuleGroups as group (group.id)}
					{const groupPermIds = $derived(group.permissions.map((p) => p.id))}
					{const groupEnabledCount = $derived(groupPermIds.filter((id) =>
						isGranted(id),
					).length)}
					{const isAllInGroupGranted =
						$derived(groupEnabledCount === group.permissions.length)}

					<Card.Root class="border-border/70 shadow-2xs overflow-hidden">
						<!-- Module Group Header -->
						<Card.Header
							class="pb-3 border-b border-border/50 bg-muted/30"
						>
							<div
								class="flex flex-col sm:flex-row sm:items-center justify-between gap-2"
							>
								<div class="space-y-0.5">
									<div class="flex items-center gap-2">
										<Card.Title
											class="text-sm font-bold text-foreground"
										>
											{group.name}
										</Card.Title>
										<Badge
											variant="outline"
											class="text-[10px] font-semibold bg-background"
										>
											{groupEnabledCount} / {group.permissions
												.length} active
										</Badge>
									</div>
									<Card.Description
										class="text-xs text-muted-foreground"
									>
										{group.description}
									</Card.Description>
								</div>

								<!-- Quick Group Toggle Button -->
								<Button.Root
									variant="ghost"
									size="sm"
									type="button"
									disabled={isSuperAdmin}
									onclick={() => toggleGroup(group)}
									class="h-8 px-2.5 text-xs font-medium cursor-pointer self-start sm:self-auto hover:bg-muted text-muted-foreground hover:text-foreground disabled:opacity-50"
								>
									{#if isAllInGroupGranted}
										<XIcon class="size-3 mr-1 text-rose-500" />
										<span>Revoke Module</span>
									{:else}
										<CheckIcon
											class="size-3 mr-1 text-emerald-500"
										/>
										<span>Grant Module</span>
									{/if}
								</Button.Root>
							</div>
						</Card.Header>

						<!-- Module Permission Items Grid -->
						<Card.Content class="p-4 sm:p-5">
							<div
								class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3"
							>
								{#each group.permissions as perm (perm.id)}
									{const granted = $derived(isGranted(perm.id))}
									{const badgeInfo = $derived(getActionBadge(perm.action))}

									<div
										class={cn(
											"flex items-start justify-between gap-3 p-3.5 rounded-lg border transition-all",
											granted
												? "border-primary/30 bg-primary/2 shadow-2xs"
												: "border-border/70 bg-card hover:border-border",
										)}
									>
										<div
											class="space-y-1.5 flex-1 min-w-0 pr-2"
										>
											<div
												class="flex items-center gap-2 flex-wrap"
											>
												<span
													class="text-xs font-semibold text-foreground leading-tight"
												>
													{perm.name}
												</span>
												<Badge
													class={cn(
														"text-[10px] px-1.5 py-0 h-4 font-medium border uppercase tracking-wider",
														badgeInfo.class,
													)}
												>
													{badgeInfo.label}
												</Badge>
											</div>
											<p
												class="text-[11px] text-muted-foreground leading-snug"
											>
												{perm.description}
											</p>
											<code
												class="text-[10px] font-mono text-muted-foreground/80 block"
											>
												{perm.id}
											</code>
										</div>

										<div class="pt-0.5 shrink-0">
											<Switch
												checked={granted}
												disabled={isSuperAdmin}
												onCheckedChange={() =>
													togglePermission(perm.id)}
												class="cursor-pointer data-[state=checked]:bg-primary"
											/>
										</div>
									</div>
								{/each}
							</div>
						</Card.Content>
					</Card.Root>
				{/each}
			{/if}
		</div>

		<!-- Bottom Action Bar -->
		<div class="flex items-center justify-between pt-2">
			<a
				href="/user/role"
				class="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
			>
				<ShieldIcon class="size-3.5" />
				<span>Back to Roles List</span>
			</a>

			<Button.Root
				type="button"
				onclick={handleSave}
				disabled={isSaving || isSuperAdmin}
				class="h-9 px-5 text-xs font-semibold bg-primary text-primary-foreground hover:bg-primary/90 cursor-pointer flex items-center gap-2 shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
			>
				{#if isSaving}
					<LoaderCircleIcon class="size-4 animate-spin" />
				{:else}
					<SaveIcon class="size-4" />
				{/if}
				<span>{t("user.access.savePermissions")}</span>
			</Button.Root>
		</div>
	{/if}
</div>

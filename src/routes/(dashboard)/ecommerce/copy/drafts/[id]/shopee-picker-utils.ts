import type { ShopeeCategoryNode, ShopeeLogisticsGroup } from '#lib/types/product-copy.ts';

export type SyncSelectedLogisticsResult = {
	selectedIds: number[];
	orphanIds: string[];
};

export function isLeafCategoryNode(node: ShopeeCategoryNode): boolean {
	return !node.children || node.children.length === 0;
}

function pickCategoryLabel(node: ShopeeCategoryNode, locale: string): string {
	return locale === 'id' && node.nameId ? node.nameId : node.name;
}

function findBreadcrumb(
	nodes: ShopeeCategoryNode[],
	targetId: string,
	locale: string,
	ancestors: string[]
): string | null {
	for (const node of nodes) {
		const label = pickCategoryLabel(node, locale);
		const path = [...ancestors, label];
		if (node.id === targetId) {
			return path.join(' > ');
		}
		if (node.children && node.children.length > 0) {
			const found = findBreadcrumb(node.children, targetId, locale, path);
			if (found !== null) {
				return found;
			}
		}
	}
	return null;
}

export function findCategoryBreadcrumbById(
	nodes: ShopeeCategoryNode[],
	targetId: string,
	locale: string = 'id'
): string | null {
	const normalizedTargetId = targetId.trim();
	if (normalizedTargetId.length === 0) {
		return null;
	}
	return findBreadcrumb(nodes, normalizedTargetId, locale, []);
}

export function formatMaxWeightGram(maxWeightGram: number | null): string | null {
	if (maxWeightGram === null || maxWeightGram <= 0) {
		return null;
	}
	return `maks ${maxWeightGram}gr`;
}

function parsePositiveSafeInteger(value: string): number | null {
	const trimmed = value.trim();
	if (!/^\d+$/.test(trimmed)) {
		return null;
	}
	const parsed = Number(trimmed);
	if (!Number.isSafeInteger(parsed) || parsed <= 0) {
		return null;
	}
	return parsed;
}

export function syncSelectedLogistics(
	groups: ShopeeLogisticsGroup[],
	existing: Array<{ logisticId: string; enabled: boolean }>
): SyncSelectedLogisticsResult {
	const knownGroupIds = new Set<number>();
	for (const group of groups) {
		knownGroupIds.add(group.logisticId);
	}

	const wantedIds = new Set<number>();
	const orphanIds: string[] = [];
	for (const entry of existing) {
		if (entry.enabled !== true) {
			continue;
		}
		const parsed = parsePositiveSafeInteger(entry.logisticId);
		if (parsed === null) {
			continue;
		}
		if (knownGroupIds.has(parsed)) {
			wantedIds.add(parsed);
		} else {
			const orphanId = String(parsed);
			if (!orphanIds.includes(orphanId)) {
				orphanIds.push(orphanId);
			}
		}
	}

	const selectedIds: number[] = [];
	for (const group of groups) {
		if (group.forceEnable || wantedIds.has(group.logisticId)) {
			selectedIds.push(group.logisticId);
		}
	}

	return { selectedIds, orphanIds };
}

export function toLogisticDraftList(
	groups: ShopeeLogisticsGroup[],
	selectedIds: Set<number>
): Array<{ logisticId: string; enabled: boolean }> {
	const drafts: Array<{ logisticId: string; enabled: boolean }> = [];
	for (const group of groups) {
		if (group.forceEnable || selectedIds.has(group.logisticId)) {
			drafts.push({ logisticId: String(group.logisticId), enabled: true });
		}
	}
	return drafts;
}

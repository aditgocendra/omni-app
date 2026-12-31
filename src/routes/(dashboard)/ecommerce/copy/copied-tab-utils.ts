import type { CopyItemStatus } from '#lib/types/product-copy.ts';

const COPY_ITEM_STATUSES = new Set<string>(['QUEUED', 'PROCESSING', 'SUCCESS', 'FAILED']);

export function isCopyItemStatus(value: string): value is CopyItemStatus {
	return COPY_ITEM_STATUSES.has(value);
}

export function copiedStatusClass(status: CopyItemStatus): string {
	switch (status) {
		case 'SUCCESS':
			return 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300';
		case 'FAILED':
			return 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300';
		case 'PROCESSING':
			return 'bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300';
		default:
			return 'bg-muted text-muted-foreground';
	}
}

export function buildCopiedQuery(params: {
	page: number;
	limit: number;
	status: 'ALL' | CopyItemStatus;
	search: string;
}): string {
	const query = new URLSearchParams();
	query.set('page', String(params.page));
	query.set('limit', String(params.limit));
	if (params.status !== 'ALL') {
		query.set('status', params.status);
	}
	const search = params.search.trim();
	if (search.length > 0) {
		query.set('search', search);
	}
	return query.toString();
}

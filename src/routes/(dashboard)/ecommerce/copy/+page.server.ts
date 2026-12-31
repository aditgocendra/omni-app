import { BAppError } from '#lib/server/hono-client.ts';
import {
	listCopiedItems,
	listCopySources,
	listDrafts,
	listSourceProducts
} from '#lib/server/services/product-copy.service.ts';
import type { PageServerLoad } from './$types';

type CopyTab = 'Product' | 'Draft' | 'Copied';

function normalizeTab(raw: string | null): CopyTab {
	if (raw === null) {
		return 'Product';
	}
	const normalized = raw.trim().toLowerCase();
	if (normalized === 'draft') {
		return 'Draft';
	}
	if (normalized === 'copied') {
		return 'Copied';
	}
	return 'Product';
}

export const load: PageServerLoad = async (event) => {
	const initialTab = normalizeTab(event.url.searchParams.get('tab'));

	try {
		const [sourcesResponse, initialSourceProducts, initialDrafts, initialCopied] =
			await Promise.all([
				listCopySources(event),
				listSourceProducts(event, { sourceType: 'INTERNAL', page: 1, limit: 10 }),
				listDrafts(event, { page: 1, limit: 10 }),
				listCopiedItems(event, { page: 1, limit: 10 })
			]);

		return {
			initialTab,
			sources: sourcesResponse.options,
			initialSourceProducts,
			initialDrafts,
			initialCopied,
			loadError: null
		};
	} catch (err) {
		if (err instanceof BAppError) {
			return {
				initialTab,
				sources: [],
				initialSourceProducts: null,
				initialDrafts: null,
				initialCopied: null,
				loadError: err.message
			};
		}
		throw err;
	}
};

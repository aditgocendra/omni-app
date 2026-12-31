import { fail, redirect, type RequestEvent } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { BAppError } from '#lib/server/hono-client.ts';
import {
	getDraftById,
	listCopySources,
	publishDrafts,
	updateDraft,
	type DraftItem,
	type PublishDraftsResponse,
	type SourceOption,
	type UpdateDraftBody
} from '#lib/server/services/product-copy.service.ts';
import {
	getMasterBrands,
	getMasterCategories,
	getMasterWarehouses
} from '#lib/server/services/master.service.ts';
import {
	parseCopyDraftId,
	parseDraftChannelAttributes,
	parsePublishDraftsBody,
	parseShopeeChannelAttributesForVariants,
	parseUpdateDraftBody
} from '#lib/server/validation/product-copy-form.ts';
import { isRecord, toFiniteNumber } from '#lib/server/validation/helpers.ts';
import type { Brand, Category, Warehouse } from '#lib/types/master.ts';

export type PublishReadiness = {
	ready: boolean;
	missingFields: string[];
	unsupportedChannel: boolean;
};

type DraftSaveBody = UpdateDraftBody & {
	channelAttributes?: Record<string, unknown>;
};

type PreparedDraftSave = { ok: true; body: DraftSaveBody } | { ok: false; message: string };

type DecodedPayload = { ok: true; data: unknown } | { ok: false; message: string };

type DraftPageLoadData = {
	draft: DraftItem | null;
	sources: SourceOption[];
	warehouses: Warehouse[];
	categories: Category[];
	brands: Brand[];
	readiness: PublishReadiness | null;
	loadError: string | null;
};

function hasText(value: string | null): boolean {
	return value !== null && value.trim().length > 0;
}

function computePublishReadiness(draft: DraftItem): PublishReadiness {
	if (draft.targetChannel === 'TOKOPEDIA' || draft.targetChannel === 'TIKTOK_SHOP') {
		return { ready: false, missingFields: [], unsupportedChannel: true };
	}

	const missingFields: string[] = [];
	const price = toFiniteNumber(draft.price);

	if (draft.targetChannel === 'INTERNAL') {
		if (!hasText(draft.title)) {
			missingFields.push('title');
		}
		if (!hasText(draft.targetWarehouseId)) {
			missingFields.push('targetWarehouseId');
		}
		if (!hasText(draft.targetCategoryId)) {
			missingFields.push('targetCategoryId');
		}
		if (price === null) {
			missingFields.push('price');
		}
		return { ready: missingFields.length === 0, missingFields, unsupportedChannel: false };
	}

	if (!hasText(draft.title)) {
		missingFields.push('title');
	}
	if (!hasText(draft.description)) {
		missingFields.push('description');
	}
	if (price === null || price <= 0) {
		missingFields.push('price');
	}
	if (draft.weightGram === null || draft.weightGram <= 0) {
		missingFields.push('weightGram');
	}
	if (draft.images.length < 1) {
		missingFields.push('images');
	}

	const shopeeAttributes = parseShopeeChannelAttributesForVariants(
		draft.channelAttributes,
		draft.variants.length
	);
	if (!shopeeAttributes.ok) {
		missingFields.push(`channelAttributes: ${shopeeAttributes.message}`);
	}

	return { ready: missingFields.length === 0, missingFields, unsupportedChannel: false };
}

function emptyLoadData(loadError: string): DraftPageLoadData {
	return {
		draft: null,
		sources: [],
		warehouses: [],
		categories: [],
		brands: [],
		readiness: null,
		loadError
	};
}

function decodePayloadField(raw: FormDataEntryValue | null): DecodedPayload {
	if (typeof raw !== 'string') {
		return { ok: false, message: 'Payload wajib dikirim sebagai teks JSON.' };
	}
	const trimmed = raw.trim();
	if (trimmed.length === 0) {
		return { ok: false, message: 'Payload tidak boleh kosong.' };
	}
	try {
		const parsed: unknown = JSON.parse(trimmed);
		return { ok: true, data: parsed };
	} catch {
		return { ok: false, message: 'Payload bukan JSON yang valid.' };
	}
}

function readConflictPolicyField(raw: FormDataEntryValue | null): unknown {
	if (raw === null) {
		return undefined;
	}
	if (typeof raw !== 'string') {
		return raw;
	}
	const trimmed = raw.trim();
	return trimmed.length === 0 ? undefined : trimmed;
}

async function prepareDraftUpdate(
	event: RequestEvent,
	id: string,
	payload: unknown
): Promise<PreparedDraftSave> {
	const parsedBody = parseUpdateDraftBody(payload);
	if (!parsedBody.ok) {
		return { ok: false, message: parsedBody.message };
	}

	const body: DraftSaveBody = { ...parsedBody.data };

	if (isRecord(payload) && payload.channelAttributes !== undefined) {
		const draft = await getDraftById(event, id);
		const attributes = parseDraftChannelAttributes(draft.targetChannel, payload.channelAttributes);
		if (!attributes.ok) {
			return { ok: false, message: attributes.message };
		}
		body.channelAttributes = attributes.data;
	}

	return { ok: true, body };
}

function describeReadinessFailure(draft: DraftItem, readiness: PublishReadiness): string {
	if (readiness.unsupportedChannel) {
		return `Publikasi ke ${draft.targetChannel} belum diimplementasikan (501).`;
	}
	if (readiness.missingFields.length === 0) {
		return 'Draft belum siap dipublikasikan.';
	}
	return `Draft belum siap dipublikasikan. Field belum lengkap atau tidak valid: ${readiness.missingFields.join(', ')}.`;
}

function extractPublishItemError(result: PublishDraftsResponse): string {
	for (const item of result.items) {
		if (item.errorMessage !== null && item.errorMessage.trim().length > 0) {
			return item.errorMessage;
		}
	}
	return 'Gagal mempublikasikan draft.';
}

export const load: PageServerLoad = async (event) => {
	const parsedId = parseCopyDraftId(event.params.id);
	if (!parsedId.ok) {
		return emptyLoadData(parsedId.message);
	}

	try {
		const [draft, sourceOptions] = await Promise.all([
			getDraftById(event, parsedId.data),
			listCopySources(event)
		]);

		let warehouses: Warehouse[] = [];
		let categories: Category[] = [];
		let brands: Brand[] = [];

		if (draft.targetChannel === 'INTERNAL') {
			const [warehouseList, categoryList, brandList] = await Promise.all([
				getMasterWarehouses(event),
				getMasterCategories(event),
				getMasterBrands(event)
			]);
			warehouses = warehouseList.filter((warehouse) => warehouse.isActive !== false);
			categories = categoryList;
			brands = brandList;
		}

		return {
			draft,
			sources: sourceOptions.options,
			warehouses,
			categories,
			brands,
			readiness: computePublishReadiness(draft),
			loadError: null
		};
	} catch (err) {
		if (err instanceof BAppError) {
			return emptyLoadData(err.message);
		}
		throw err;
	}
};

export const actions: Actions = {
	save: async (event) => {
		const parsedId = parseCopyDraftId(event.params.id);
		if (!parsedId.ok) {
			return fail(400, { action: 'save' as const, message: parsedId.message });
		}

		const formData = await event.request.formData();
		const decoded = decodePayloadField(formData.get('payload'));
		if (!decoded.ok) {
			return fail(400, { action: 'save' as const, message: decoded.message });
		}

		try {
			const prepared = await prepareDraftUpdate(event, parsedId.data, decoded.data);
			if (!prepared.ok) {
				return fail(400, { action: 'save' as const, message: prepared.message });
			}
			const updated = await updateDraft(event, parsedId.data, prepared.body);
			return {
				action: 'save' as const,
				draft: updated,
				readiness: computePublishReadiness(updated)
			};
		} catch (err) {
			if (err instanceof BAppError) {
				return fail(err.status, { action: 'save' as const, message: err.message });
			}
			throw err;
		}
	},

	publish: async (event) => {
		const parsedId = parseCopyDraftId(event.params.id);
		if (!parsedId.ok) {
			return fail(400, { action: 'publish' as const, message: parsedId.message });
		}

		const id = parsedId.data;
		const formData = await event.request.formData();
		const decoded = decodePayloadField(formData.get('payload'));
		if (!decoded.ok) {
			return fail(400, { action: 'publish' as const, message: decoded.message });
		}

		const parsedPublish = parsePublishDraftsBody({
			draftIds: [id],
			conflictPolicy: readConflictPolicyField(formData.get('conflictPolicy'))
		});
		if (!parsedPublish.ok) {
			return fail(400, { action: 'publish' as const, message: parsedPublish.message });
		}

		try {
			const prepared = await prepareDraftUpdate(event, id, decoded.data);
			if (!prepared.ok) {
				return fail(400, { action: 'publish' as const, message: prepared.message });
			}
			const updated = await updateDraft(event, id, prepared.body);
			const readiness = computePublishReadiness(updated);
			if (!readiness.ready || readiness.unsupportedChannel) {
				return fail(400, {
					action: 'publish' as const,
					message: describeReadinessFailure(updated, readiness),
					missingFields: readiness.missingFields
				});
			}

			const result = await publishDrafts(event, {
				draftIds: [id],
				conflictPolicy: parsedPublish.data.conflictPolicy
			});
			if (result.succeeded === 1) {
				throw redirect(303, '/ecommerce/copy?tab=copied');
			}
			return fail(400, {
				action: 'publish' as const,
				message: extractPublishItemError(result)
			});
		} catch (err) {
			if (err instanceof BAppError) {
				return fail(err.status, { action: 'publish' as const, message: err.message });
			}
			throw err;
		}
	}
};


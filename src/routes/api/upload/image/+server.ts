import type { RequestHandler } from './$types';
import { BAppError } from '#lib/server/hono-client.ts';
import type { UploadImageScope } from '#lib/contracts/product.ts';
import { uploadProductImage } from '#lib/server/services/product.service.ts';

export const POST: RequestHandler = async (event) => {
	const formData = await event.request.formData();

	const fileValue = formData.get('file');
	const scopeValue = formData.get('scope');
	const scope: UploadImageScope | null =
		scopeValue === 'gallery' || scopeValue === 'variants' ? scopeValue : null;

	if (!(fileValue instanceof File) || fileValue.size <= 0 || scope === null) {
		return Response.json(
			{ success: false, message: 'Valid image file and scope are required.' },
			{ status: 400 }
		);
	}

	const outbound = new FormData();
	outbound.append('file', fileValue);
	outbound.append('scope', scope);

	const productIdValue = formData.get('productId');
	const productId = typeof productIdValue === 'string' ? productIdValue.trim() : '';

	if (productId) {
		outbound.append('productId', productId);
	}

	try {
		const uploaded = await uploadProductImage(event, outbound);

		return Response.json({ success: true, message: 'OK', data: uploaded });
	} catch (err: unknown) {
		if (err instanceof BAppError) {
			return Response.json(
				{ success: false, message: err.message, errors: err.errors },
				{ status: err.status }
			);
		}

		return Response.json(
			{ success: false, message: 'Failed to upload image.' },
			{ status: 500 }
		);
	}
};

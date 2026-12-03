export const ALLOWED_IMAGE_MIME_TYPES = [
	"image/png",
	"image/jpeg",
	"image/webp",
] as const;

export const MAX_IMAGE_SIZE_BYTES = 1024 * 1024 * 1024; // 1024 MB

export type ImageValidationErrorCode = "INVALID_TYPE" | "FILE_TOO_LARGE" | "INVALID_RATIO" | "LOAD_ERROR";

export interface ImageValidationResult {
	valid: boolean;
	errorCode?: ImageValidationErrorCode;
	width?: number;
	height?: number;
}

export interface CompressImageOptions {
	maxDimension?: number;
	quality?: number;
}

/**
 * Checks whether the file's MIME type is PNG, JPG/JPEG, or WEBP.
 */
export function isAllowedImageType(file: File): boolean {
	const mime = file.type.trim().toLowerCase();
	if (mime === "image/jpg") return true;
	if ((ALLOWED_IMAGE_MIME_TYPES as readonly string[]).includes(mime)) {
		return true;
	}
	// Fallback check on filename extension when browser leaves file.type empty
	const ext = file.name.split(".").pop()?.toLowerCase();
	return ext === "png" || ext === "jpg" || ext === "jpeg" || ext === "webp";
}

/**
 * Validates file type (PNG/JPG/WEBP), max size (1024 MB), and 1:1 aspect ratio in the browser.
 */
export async function validateSquareImage(file: File): Promise<ImageValidationResult> {
	if (!isAllowedImageType(file)) {
		return { valid: false, errorCode: "INVALID_TYPE" };
	}

	if (file.size <= 0 || file.size > MAX_IMAGE_SIZE_BYTES) {
		return { valid: false, errorCode: "FILE_TOO_LARGE" };
	}

	return new Promise((resolve) => {
		const objectUrl = URL.createObjectURL(file);
		const img = new Image();

		img.onload = () => {
			const width = img.naturalWidth;
			const height = img.naturalHeight;
			URL.revokeObjectURL(objectUrl);

			if (width <= 0 || height <= 0) {
				resolve({ valid: false, errorCode: "LOAD_ERROR" });
				return;
			}

			// Enforce 1:1 square aspect ratio (allow 1% tolerance for rounding)
			const ratioDiff = Math.abs(width / height - 1);
			if (ratioDiff > 0.01) {
				resolve({ valid: false, errorCode: "INVALID_RATIO", width, height });
				return;
			}

			resolve({ valid: true, width, height });
		};

		img.onerror = () => {
			URL.revokeObjectURL(objectUrl);
			resolve({ valid: false, errorCode: "LOAD_ERROR" });
		};

		img.src = objectUrl;
	});
}

/**
 * Compresses and optionally resizes an image in the browser before uploading to b-app.
 * Outputs WebP (or JPEG fallback) to minimize payload size and server load.
 */
export async function compressImageInBrowser(
	file: File,
	options: CompressImageOptions = {},
): Promise<File> {
	const maxDimension = options.maxDimension ?? 1200;
	const quality = options.quality ?? 0.82;

	const objectUrl = URL.createObjectURL(file);
	try {
		const img = await new Promise<HTMLImageElement>((resolve, reject) => {
			const element = new Image();
			element.onload = () => resolve(element);
			element.onerror = () => reject(new Error("Failed to decode image for compression"));
			element.src = objectUrl;
		});

		let targetWidth = img.naturalWidth;
		let targetHeight = img.naturalHeight;

		if (targetWidth > maxDimension || targetHeight > maxDimension) {
			const scale = Math.min(maxDimension / targetWidth, maxDimension / targetHeight);
			targetWidth = Math.round(targetWidth * scale);
			targetHeight = Math.round(targetHeight * scale);
		}

		const canvas = document.createElement("canvas");
		canvas.width = targetWidth;
		canvas.height = targetHeight;

		const ctx = canvas.getContext("2d");
		if (!ctx) {
			return file;
		}

		ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

		const targetMime = "image/webp";
		const compressedBlob = await new Promise<Blob | null>((resolve) => {
			canvas.toBlob((blob) => resolve(blob), targetMime, quality);
		});

		if (!compressedBlob) {
			return file;
		}

		// Keep original if it is already smaller than compressed output and within dimension limit
		if (
			compressedBlob.size >= file.size &&
			img.naturalWidth <= maxDimension &&
			img.naturalHeight <= maxDimension
		) {
			return file;
		}

		const baseName = file.name.replace(/\.[^/.]+$/, "") || "image";
		const finalExt = compressedBlob.type === "image/webp" ? "webp" : "jpg";
		return new File([compressedBlob], `${baseName}.${finalExt}`, {
			type: compressedBlob.type || targetMime,
			lastModified: Date.now(),
		});
	} finally {
		URL.revokeObjectURL(objectUrl);
	}
}

export interface UploadedImageResult {
	imageId: string;
	url: string;
	key: string;
}

export type UploadImageScope = "gallery" | "variants";

export interface UploadImageOptions {
	productId?: string;
	scope?: UploadImageScope;
}

/**
 * Compresses image in the browser and uploads to b-app S3 endpoint.
 * Returns imageId, full public URL, and relative object key for database storage.
 */
export async function uploadImageToBackend(
	file: File,
	options: UploadImageOptions = {},
): Promise<UploadedImageResult> {
	const compressedFile = await compressImageInBrowser(file, {
		maxDimension: 1200,
		quality: 0.85,
	});

	const formData = new FormData();
	formData.append("file", compressedFile);
	formData.append("scope", options.scope ?? "gallery");

	if (options.productId) {
		formData.append("productId", options.productId);
	}

	const res = await fetch("/api/v1/upload/image", {
		method: "POST",
		body: formData,
	});

	const json = (await res.json().catch(() => ({}))) as {
		success?: boolean;
		message?: string;
		data?: {
			imageId?: string;
			url?: string;
			key?: string;
		};
	};

	if (!res.ok || !json.success || !json.data?.url || !json.data?.key || !json.data?.imageId) {
		throw new Error(json.message || "Failed to upload image");
	}

	return {
		imageId: json.data.imageId,
		url: json.data.url,
		key: json.data.key,
	};
}

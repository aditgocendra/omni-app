<script lang="ts">
	import LoaderCircle from "@lucide/svelte/icons/loader-circle";
	import Star from "@lucide/svelte/icons/star";
	import Trash2 from "@lucide/svelte/icons/trash-2";
	import UploadCloud from "@lucide/svelte/icons/upload-cloud";
	import X from "@lucide/svelte/icons/x";
	import { onDestroy, onMount } from "svelte";
	import type Dropzone from "dropzone";
	import type { DropzoneFile, DropzoneOptions } from "dropzone";
	import { isAllowedImageType, uploadImageToBackend } from "#lib/utils/image-upload.ts";
	import { Button } from "#lib/components/ui/button/index.ts";

	interface Props {
		images?: string[];
		maxImages?: number;
		disabled?: boolean;
	}

	let { images = $bindable<string[]>([]), maxImages = 9, disabled = false }: Props = $props();

	type DropzoneConstructor = new (
		element: HTMLElement | string,
		options?: DropzoneOptions,
	) => Dropzone;

	let dropzoneElement = $state<HTMLDivElement | undefined>(undefined);
	let dropzoneInstance: Dropzone | null = null;
	let dropzoneConstructor: DropzoneConstructor | null = null;
	let isDestroyed = false;
	let uploadingCount = $state(0);
	let errorMessage = $state("");

	function dismissError() {
		errorMessage = "";
	}

	async function handleUpload(file: File) {
		if (disabled) {
			return;
		}

		if (!isAllowedImageType(file)) {
			errorMessage = "Format gambar tidak didukung. Gunakan PNG, JPG, atau WEBP.";
			return;
		}

		if (images.length + uploadingCount >= maxImages) {
			errorMessage = `Maksimal ${maxImages} gambar telah tercapai. Hapus salah satu gambar untuk menambah gambar baru.`;
			return;
		}

		uploadingCount += 1;

		try {
			const result = await uploadImageToBackend(file, { scope: "gallery" });
			images = [...images, result.url];
		} catch (error) {
			const detail =
				error instanceof Error && error.message
					? error.message
					: "Terjadi kesalahan saat mengunggah gambar.";
			errorMessage = `Gagal mengunggah "${file.name}". ${detail}`;
		} finally {
			uploadingCount -= 1;
		}
	}

	function setAsMain(index: number) {
		if (disabled || index <= 0 || index >= images.length) {
			return;
		}

		const nextImages = [...images];
		const [selectedImage] = nextImages.splice(index, 1);
		if (!selectedImage) {
			return;
		}

		nextImages.unshift(selectedImage);
		images = nextImages;
	}

	function removeImage(index: number) {
		if (disabled || index < 0 || index >= images.length) {
			return;
		}

		images = images.filter((_, currentIndex) => currentIndex !== index);
	}

	function destroyDropzone() {
		if (!dropzoneInstance) {
			return;
		}

		try {
			dropzoneInstance.destroy();
		} catch (error) {
			console.error("Gagal membersihkan Dropzone:", error);
		} finally {
			dropzoneInstance = null;
		}
	}

	function attachDropzone() {
		if (!dropzoneConstructor || !dropzoneElement || dropzoneInstance) {
			return;
		}

		const dz = new dropzoneConstructor(dropzoneElement, {
			url: "#",
			autoProcessQueue: false,
			createImageThumbnails: false,
			previewsContainer: false,
			maxFilesize: 1024, // 1024 MB
			acceptedFiles: "image/png,image/jpeg,image/webp",
			clickable: true,
			uploadMultiple: true,
		});

		dz.on("addedfile", (file: File) => {
			void handleUpload(file);
			try {
				// Remove from Dropzone queue to prevent mock network upload
				dz.removeFile(file as unknown as DropzoneFile);
			} catch {
				// ignore
			}
		});

		dropzoneInstance = dz;
	}

	onMount(() => {
		void (async () => {
			try {
				const dropzoneModule = await import("dropzone");
				if (isDestroyed) {
					return;
				}
				dropzoneConstructor = dropzoneModule.default || dropzoneModule.Dropzone;
				attachDropzone();
			} catch (error) {
				console.error("Gagal memuat Dropzone:", error);
			}
		})();
	});

	onDestroy(() => {
		isDestroyed = true;
		destroyDropzone();
	});

	$effect(() => {
		if (dropzoneElement) {
			attachDropzone();
		} else {
			destroyDropzone();
		}
	});
</script>

<div class="space-y-3">
	<div class="flex items-start justify-between gap-3">
		<div>
			<p class="text-sm font-semibold text-slate-900">Gambar Produk</p>
			<p class="text-xs text-slate-500">PNG, JPG, atau WEBP. Maksimal {maxImages} gambar.</p>
		</div>
		<span
			class="shrink-0 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600"
		>
			{images.length}/{maxImages}
		</span>
	</div>

	{#if errorMessage}
		<div
			class="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
			role="alert"
		>
			<p class="min-w-0 flex-1">{errorMessage}</p>
			<Button
				type="button"
				variant="ghost"
				size="icon"
				class="size-6 shrink-0 rounded-md text-red-600 transition-colors hover:bg-red-100 hover:text-red-600"
				aria-label="Tutup pesan kesalahan"
				onclick={dismissError}
			>
				<X class="size-4" />
			</Button>
		</div>
	{/if}

	<div class="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
		{#each images as url, index}
			<div
				class="group relative aspect-square overflow-hidden rounded-xl border border-slate-200 bg-slate-100"
			>
				<img
					src={url}
					alt={`Gambar produk ${index + 1}`}
					class="h-full w-full object-cover"
					loading="lazy"
				/>

				{#if index === 0}
					<span
						class="absolute left-2 top-2 z-10 rounded-full bg-slate-900/85 px-2 py-0.5 text-[11px] font-semibold text-white"
					>
						Utama
					</span>
				{/if}

				{#if !disabled}
					<div
						class="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-950/55 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100"
					>
						<Button
							type="button"
							class="inline-flex items-center gap-1.5 rounded-lg bg-white/95 px-3 py-1.5 text-xs font-semibold text-slate-800 shadow-sm transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-50"
							disabled={index === 0}
							aria-label={index === 0
								? "Sudah menjadi gambar utama"
								: "Jadikan gambar utama"}
							onclick={() => setAsMain(index)}
						>
							<Star class="size-3.5" />
							Utama
						</Button>
						<Button
							type="button"
							class="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-red-700"
							aria-label={`Hapus gambar ${index + 1}`}
							onclick={() => removeImage(index)}
						>
							<Trash2 class="size-3.5" />
							Hapus
						</Button>
					</div>
				{/if}
			</div>
		{/each}

		{#if uploadingCount > 0}
			<div
				class="flex aspect-square flex-col items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 text-center text-slate-500"
			>
				<LoaderCircle class="size-6 animate-spin" />
				<span class="text-xs font-medium">Mengunggah {uploadingCount} gambar...</span>
			</div>
		{/if}

		{#if images.length < maxImages && !disabled}
			<div
				bind:this={dropzoneElement}
				class="flex aspect-square cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/70 px-3 text-center transition-colors hover:border-slate-400 hover:bg-slate-100"
			>
				<span
					class="flex size-10 items-center justify-center rounded-full bg-white text-slate-500 shadow-sm"
				>
					<UploadCloud class="size-5" />
				</span>
				<span class="text-xs font-semibold text-slate-700">Tarik dan lepas gambar</span>
				<span class="text-[11px] leading-snug text-slate-500">atau klik untuk memilih</span>
			</div>
		{/if}
	</div>
</div>


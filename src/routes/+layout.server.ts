import { error } from "@sveltejs/kit";
import type { LayoutServerLoad } from "./$types";
import type {
	Brand,
	Category,
	MasterData,
	Warehouse,
} from "$lib/types/master.js";

interface ApiListResponse<T> {
	success?: boolean;
	message?: string;
	data?: T[];
}

async function parseEndpoint<T>(
	res: Response,
	label: string,
): Promise<T[]> {
	if (!res.ok) {
		const errPayload = (await res.json().catch(() => null)) as {
			message?: string;
		} | null;
		throw error(
			res.status,
			errPayload?.message || `Failed to load ${label} (${res.status})`,
		);
	}

	const json = (await res.json()) as ApiListResponse<T>;
	if (!Array.isArray(json.data)) {
		throw error(502, `Invalid ${label} response format from server.`);
	}
	return json.data;
}

export const load: LayoutServerLoad = async ({ locals, fetch, depends }) => {
	depends("app:master-data");

	let master: MasterData = {
		categories: [],
		warehouses: [],
		brands: [],
	};

	if (locals.user && !locals.isSetupRequired) {
		const [catRes, whRes, brandRes] = await Promise.all([
			fetch("/api/v1/products/taxonomy/categories"),
			fetch("/api/v1/inventory/warehouses"),
			fetch("/api/v1/products/taxonomy/brands"),
		]);

		const [categories, warehouses, brands] = await Promise.all([
			parseEndpoint<Category>(catRes, "categories"),
			parseEndpoint<Warehouse>(whRes, "warehouses"),
			parseEndpoint<Brand>(brandRes, "brands"),
		]);

		master = {
			categories,
			warehouses,
			brands,
		};
	}

	return {
		user: locals.user,
		isSetupRequired: locals.isSetupRequired ?? false,
		master,
	};
};

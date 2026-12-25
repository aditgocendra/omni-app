import { error } from "@sveltejs/kit";
import type { LayoutServerLoad } from "./$types";
import { BAppError } from "#lib/server/hono-client.ts";
import {
	getMasterCategories,
	getMasterWarehouses,
	getMasterBrands,
} from "#lib/server/services/master.service.ts";
import type { MasterData } from "#lib/types/master.ts";

export const load: LayoutServerLoad = async (event) => {
	const { locals, depends } = event;
	depends("app:master-data");

	let master: MasterData = {
		categories: [],
		warehouses: [],
		brands: [],
	};

	if (locals.user && !locals.isSetupRequired) {
		try {
			const [categories, warehouses, brands] = await Promise.all([
				getMasterCategories(event),
				getMasterWarehouses(event),
				getMasterBrands(event),
			]);

			master = {
				categories,
				warehouses,
				brands,
			};
		} catch (err) {
			if (err instanceof BAppError) {
				throw error(err.status, err.message);
			}
			throw err;
		}
	}

	return {
		user: locals.user,
		isSetupRequired: locals.isSetupRequired ?? false,
		master,
	};
};

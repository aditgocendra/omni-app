import { getContext, setContext } from "svelte";
import type {
	Brand,
	Category,
	CategoryNode,
	MasterData,
	Warehouse,
} from "$lib/types/master.js";

const MASTER_STATE_KEY = Symbol("app:master-state");

function buildCategoryTree(categories: Category[]): CategoryNode[] {
	const nodeMap = new Map<string, CategoryNode>();
	for (const category of categories) {
		nodeMap.set(category.id, {
			...category,
			children: [],
		});
	}

	const roots: CategoryNode[] = [];
	for (const category of categories) {
		const node = nodeMap.get(category.id);
		if (!node) continue;
		if (category.parentId && nodeMap.has(category.parentId)) {
			nodeMap.get(category.parentId)?.children.push(node);
		} else {
			roots.push(node);
		}
	}

	return roots;
}

export class MasterState {
	categories = $state<Category[]>([]);
	warehouses = $state<Warehouse[]>([]);
	brands = $state<Brand[]>([]);

	readonly categoryTree = $derived.by<CategoryNode[]>(() =>
		buildCategoryTree(this.categories),
	);

	readonly activeWarehouses = $derived.by<Warehouse[]>(() =>
		this.warehouses.filter((w) => w.isActive !== false),
	);

	constructor(initial: MasterData) {
		this.sync(initial);
	}

	sync(data: MasterData): void {
		this.categories = data.categories;
		this.warehouses = data.warehouses;
		this.brands = data.brands;
	}

	addBrand(brand: Brand): void {
		if (this.brands.some((b) => b.id === brand.id)) return;
		this.brands = [...this.brands, brand];
	}

	addCategory(category: Category): void {
		if (this.categories.some((c) => c.id === category.id)) return;
		this.categories = [...this.categories, category];
	}

	addWarehouse(warehouse: Warehouse): void {
		if (this.warehouses.some((w) => w.id === warehouse.id)) return;
		this.warehouses = [...this.warehouses, warehouse];
	}
}

export function setMasterState(initial: MasterData): MasterState {
	const instance = new MasterState(initial);
	setContext(MASTER_STATE_KEY, instance);
	return instance;
}

export function getMasterState(): MasterState {
	const instance = getContext<MasterState | undefined>(MASTER_STATE_KEY);
	if (!instance) {
		throw new Error(
			"getMasterState() must be called within a component tree wrapped by the root +layout.svelte.",
		);
	}
	return instance;
}

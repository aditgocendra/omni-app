export interface Category {
	id: string;
	parentId: string | null;
	name: string;
	code?: string;
	slug?: string;
	description?: string | null;
	createdAt?: string;
	parent?: {
		id: string;
		code: string;
		name: string;
	} | null;
	_count?: {
		products?: number;
	};
}

export interface CategoryNode extends Category {
	children: CategoryNode[];
}

export interface Warehouse {
	id: string;
	code: string;
	name: string;
	isActive?: boolean;
	address?: string | null;
	userId?: string | null;
	user?: {
		id: string;
		username: string;
		fullName: string | null;
		email: string;
	} | null;
	createdAt?: string;
	_count?: {
		inventories?: number;
	};
}

export interface Brand {
	id: string;
	name: string;
	slug: string;
	createdAt?: string;
	_count?: {
		products?: number;
	};
}

export interface MasterData {
	categories: Category[];
	warehouses: Warehouse[];
	brands: Brand[];
}

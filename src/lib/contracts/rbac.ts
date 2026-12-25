export type RoleStatus = "active" | "disable";

export interface RoleRecord {
	id: string;
	name: string;
	key: string;
	description: string;
	usersCount: number;
	status: RoleStatus;
	isSystem?: boolean;
	createdAt: string;
	updatedAt?: string;
}

export type BackendRoleStatus = "ACTIVE" | "INACTIVE";

export interface RoleResponseData {
	id: string;
	key: string;
	name: string;
	description?: string | null;
	isSystem: boolean;
	status: BackendRoleStatus;
	usersCount?: number;
}

export type PermissionAction =
	| "view"
	| "create"
	| "edit"
	| "delete"
	| "manage"
	| "export";

export interface PermissionItem {
	id: string;
	name: string;
	description: string;
	action: PermissionAction;
}

export interface ModulePermissionGroup {
	id: string;
	name: string;
	description: string;
	permissions: PermissionItem[];
}

export interface PermissionData {
	id: string;
	code: string;
	name: string;
	module: string;
	action: string;
	description?: string | null;
}

export interface RoleDetailData extends RoleResponseData {
	permissions?: PermissionData[];
	permissionCodes?: string[];
	createdAt: string | Date;
	updatedAt: string | Date;
}

export interface RoleAccessDetailData extends RoleResponseData {
	permissionCodes: string[];
	createdAt: string | Date;
	updatedAt: string | Date;
}

export interface AccessMatrixData {
	modules: ModulePermissionGroup[];
	roles: RoleAccessDetailData[];
	allPermissionCodes: string[];
}

export type RoleOption = {
	id: string;
	name: string;
	key: string;
};

export type CreateRolePayload = {
	name: string;
	key: string;
	description: string;
	status: BackendRoleStatus;
};

export type UpdateRoleStatusPayload = {
	status: BackendRoleStatus;
};

export type UpdateRolePermissionsPayload = {
	permissionCodes: string[];
};

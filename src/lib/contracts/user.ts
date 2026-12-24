import type { RoleResponseData } from "#lib/contracts/rbac.ts";

export type UserStatus = "active" | "disable";

export interface UserRecord {
	id: string;
	name: string;
	email: string;
	role: string;
	status: UserStatus;
	createdAt: string;
	phone?: string;
	avatar?: string;
}

export interface BackendUser {
	id: string;
	email: string;
	username: string;
	fullName?: string | null;
	phoneNumber?: string | null;
	roleId?: string;
	role: UserRole;
	roleDetails?: RoleResponseData;
	permissions?: string[];
	status: BackendUserStatus;
	createdAt: string | Date;
	updatedAt: string | Date;
}

export type BackendUserStatus = "ACTIVE" | "INACTIVE" | "SUSPENDED";
export type UserRole = "SUPER_ADMIN" | "ADMIN" | "WAREHOUSE_ADMIN" | "CASHIER" | (string & {});

export interface UserPaginationData {
	total: number;
	page: number;
	limit: number;
	totalPages: number;
}

export interface UserListResponseData {
	items: BackendUser[];
	pagination: UserPaginationData;
}

export interface CreateUserRequestPayload {
	email: string;
	username?: string;
	fullName?: string;
	password: string;
	phoneNumber?: string;
	roleId?: string;
	role?: string;
	status?: BackendUserStatus;
}

export interface UpdateUserRequestPayload {
	fullName?: string;
	email?: string;
	username?: string;
	phoneNumber?: string;
	roleId?: string;
	role?: string;
	status?: BackendUserStatus;
}

export type GetUsersParams = {
	page?: number;
	limit?: number;
	search?: string;
	role?: string;
	sortBy?: "fullName" | "createdAt";
	sortOrder?: "asc" | "desc";
};

export type UpdateUserStatusPayload = {
	status: BackendUserStatus;
};

export type AdminResetPasswordPayload = {
	password: string;
};

export type BulkDeleteUsersPayload = {
	ids: string[];
};

export type BulkDeleteUsersResult = {
	deletedCount: number;
};

import type { SessionUser } from '#lib/contracts/api.ts';

export type StartupStatusData = {
	isSetupRequired: boolean;
	hasSuperAdmin: boolean;
	userCount: number;
};

export type LoginInput = {
	email: string;
	password: string;
};

export type RegisterSuperAdminInput = {
	fullName: string;
	username: string;
	email: string;
	phone: string;
	password: string;
};

export const LEGACY_AUTH_STORAGE_KEYS = [
	'cronsyst_access_token',
	'cronsyst_auth_user',
	'cronsyst_super_admin',
	'cronsyst_is_initialized'
] as const;

export function extractUnknownErrorMessage(err: unknown, fallback: string): string {
	if (err instanceof Error) {
		return err.message;
	}
	if (typeof err === 'string' && err.trim().length > 0) {
		return err;
	}
	return fallback;
}

export function getSessionUserDisplayName(
	user: SessionUser | null | undefined,
	fallback = ''
): string {
	return user?.fullName?.trim() || user?.username?.trim() || fallback;
}

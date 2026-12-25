import { parseJson, readNonEmptyFormString } from './helpers.ts';

export type UserAccessParseResult<T> =
	| { ok: true; value: T }
	| { ok: false; message: string };

function isStringArray(value: unknown): value is string[] {
	return Array.isArray(value) && value.every((item: unknown) => typeof item === 'string');
}

export function parseRoleId(formData: FormData): string | null {
	return readNonEmptyFormString(formData, 'roleId');
}

export function parsePermissionCodes(formData: FormData): UserAccessParseResult<string[]> {
	const raw = formData.get('permissionCodes');

	if (typeof raw !== 'string') {
		return { ok: false, message: 'Daftar permission tidak valid.' };
	}

	const parsed = parseJson(raw);

	if (!isStringArray(parsed)) {
		return { ok: false, message: 'Daftar permission tidak valid.' };
	}

	return { ok: true, value: parsed };
}
